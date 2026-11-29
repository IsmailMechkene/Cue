import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';

const require = createRequire(import.meta.url);

// guide.cjs talks to Electron, the sidecar and the server; swap those for fakes in the require
// cache, then drive it with the real cursor state machine.
type Answer = Record<string, unknown>;

function setup() {
  const sidecarEvents = new EventEmitter();
  const fakes = {
    electron: { screen: { getCursorScreenPoint: () => ({ x: 500, y: 400 }) } },
    sidecar: { on: (e: string, fn: (...a: unknown[]) => void) => sidecarEvents.on(e, fn), notify: vi.fn() },
    api: { ask: vi.fn<(req: Answer) => Promise<Answer>>() },
    audio: { speak: vi.fn(), cancelSpeech: vi.fn() },
    coords: {
      toPhysical: (r: unknown) => r,
      hit: (p: { x: number; y: number }, r: { x: number; y: number; width: number; height: number }) =>
        p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height,
    },
    overlay: { isOverBubble: vi.fn(() => false) },
  };
  const paths: Record<string, unknown> = {
    electron: fakes.electron,
    '../electron/sidecar.cjs': fakes.sidecar,
    '../electron/api.cjs': fakes.api,
    '../electron/audio.cjs': fakes.audio,
    '../electron/coords.cjs': fakes.coords,
    '../electron/overlay.cjs': fakes.overlay,
  };
  for (const [p, exports] of Object.entries(paths)) {
    const id = require.resolve(p);
    require.cache[id] = { id, filename: id, loaded: true, exports } as NodeJS.Module;
  }
  delete require.cache[require.resolve('../electron/guide.cjs')];
  const { createGuide } = require('../electron/guide.cjs');
  const { createCursorMachine } = require('../electron/state.cjs');

  const cursor = createCursorMachine();
  const pipelineEvents = new EventEmitter();
  const RECT = (id: string) => ({ x: 100, y: 100, width: 80, height: 30, id });
  const pipeline = {
    takeSnapshot: vi.fn(async () => ({ elements: [] })),
    resolveTarget: vi.fn(async (t: { element_id?: string } | null) => (t?.element_id ? RECT(t.element_id) : null)),
    on: (e: string, fn: (...a: unknown[]) => void) => pipelineEvents.on(e, fn),
    cancel: vi.fn(),
  };
  const guide = createGuide({ cursor, pipeline });
  const start = (steps: Answer[]) =>
    pipelineEvents.emit('guide', { question: 'Export as PDF', app: 'Writer', steps, snapshot: { elements: [], pid: 4242 } });
  const click = (x: number, y: number) => sidecarEvents.emit('click', { x, y, button: 'left' });
  const key = () => sidecarEvents.emit('key', {});
  return { fakes, cursor, guide, start, click, key, pipeline };
}

const STEPS = [
  { say: 'Open File.', target: { element_id: 'e1' } },
  { say: 'Click Export.', target: null },
  { say: 'Choose PDF.', target: null },
];
const ready = (id: string | null, say = '') => ({ say, target: id ? { element_id: id } : null, guide_status: 'ready', irreversible: false, steps: [] });
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('guide', () => {
  it('points at step 1 from the original snapshot, then advances on a click inside it', async () => {
    const { cursor, start, click, fakes } = setup();
    start(STEPS);
    await flush();
    expect(cursor.get()).toMatchObject({ state: 'guide', caption: 'Open File.', target: { id: 'e1' }, park: { x: 518, y: 416 } });

    fakes.api.ask.mockResolvedValueOnce(ready('e2'));
    click(120, 110);
    await vi.advanceTimersByTimeAsync(800);
    await flush();
    expect(cursor.get()).toMatchObject({ caption: 'Click Export.', target: { id: 'e2' }, step: { index: 1, total: 3 } });
    expect(fakes.api.ask.mock.calls[0][0]).toMatchObject({ guide: { index: 1 } });
  });

  it('skips a step the screen shows is already done', async () => {
    const { cursor, start, click, fakes } = setup();
    start(STEPS);
    await flush();
    fakes.api.ask.mockResolvedValueOnce({ say: '', target: null, guide_status: 'done', steps: [] }).mockResolvedValueOnce(ready('e3'));
    click(120, 110);
    await vi.advanceTimersByTimeAsync(800);
    await flush();
    expect(cursor.get()).toMatchObject({ caption: 'Choose PDF.', target: { id: 'e3' }, step: { index: 2 } });
  });

  it('looks again after a click outside the target, but not after a click on its own bubble', async () => {
    const { start, click, fakes } = setup();
    start(STEPS);
    await flush();

    fakes.overlay.isOverBubble.mockReturnValueOnce(true);
    click(900, 900);
    await vi.advanceTimersByTimeAsync(800);
    expect(fakes.api.ask).not.toHaveBeenCalled();

    fakes.api.ask.mockResolvedValueOnce(ready('e1'));
    click(900, 900);
    await vi.advanceTimersByTimeAsync(800);
    await flush();
    expect(fakes.api.ask).toHaveBeenCalledTimes(1);
    expect(fakes.api.ask.mock.calls[0][0]).toMatchObject({ guide: { index: 0 } });
  });

  it('re-plans from the current screen when the user goes off track', async () => {
    const { cursor, start, click, fakes } = setup();
    start(STEPS);
    await flush();
    fakes.api.ask
      .mockResolvedValueOnce({ say: 'This is Paint.', target: null, guide_status: 'off_track', steps: [] })
      .mockResolvedValueOnce({
        say: 'Two clicks.',
        target: { element_id: 'e7' },
        steps: [
          { say: 'Switch to Writer.', target: { element_id: 'e7' } },
          { say: 'Open File.', target: null },
        ],
      });
    click(900, 900);
    await vi.advanceTimersByTimeAsync(800);
    await flush();
    await flush();
    expect(fakes.api.ask.mock.calls[1][0]).not.toHaveProperty('guide');
    expect(cursor.get()).toMatchObject({ caption: 'Switch to Writer.', target: { id: 'e7' }, step: { index: 0, total: 2 } });
  });

  it('stops re-planning after two tries and says so', async () => {
    const { cursor, start, click, fakes } = setup();
    start(STEPS);
    await flush();
    const off = { say: '', target: null, guide_status: 'off_track', steps: [] };
    const plan = { say: 'Plan', target: null, steps: [{ say: 'A.', target: null }, { say: 'B.', target: null }] };
    // Every look comes back off track; every re-plan gives a fresh plan that also fails.
    fakes.api.ask.mockImplementation(async (req) => (req.guide ? off : plan));
    click(900, 900);
    for (let i = 0; i < 6; i++) {
      await vi.advanceTimersByTimeAsync(2000);
      await flush();
    }
    expect(cursor.get().hint).toMatch(/doesn't match/);
    expect(fakes.api.ask.mock.calls.filter(([r]) => !r.guide)).toHaveLength(2);
  });

  it('parks the bubble with a hint when the step has no target, and keeps it still', async () => {
    const { cursor, start, fakes, click } = setup();
    fakes.api.ask.mockResolvedValue(ready(null, 'Scroll down to the Export section.'));
    start([{ say: 'Open File.', target: null }, ...STEPS.slice(1)]);
    await flush();
    await flush();
    const snap = cursor.get();
    expect(snap.target).toBeUndefined();
    expect(snap.park).toEqual({ x: 518, y: 416 });
    expect(snap.hint).toBe('Scroll down to the Export section.');
    click(5, 5);
    await vi.advanceTimersByTimeAsync(2000);
    await flush();
    expect(cursor.get().park).toEqual({ x: 518, y: 416 });
  });

  it('checks again after a while without progress', async () => {
    const { start, fakes } = setup();
    start(STEPS);
    await flush();
    fakes.api.ask.mockResolvedValue(ready('e1'));
    await vi.advanceTimersByTimeAsync(15500);
    await flush();
    expect(fakes.api.ask).toHaveBeenCalledTimes(1);
  });

  it('Next moves on even without a target; Stop ends the guide', async () => {
    const { cursor, start, guide, fakes } = setup();
    fakes.api.ask.mockResolvedValue(ready(null));
    start(STEPS);
    await flush();
    guide.action('next');
    await flush();
    expect(cursor.get().step).toMatchObject({ index: 1 });
    guide.action('stop');
    expect(cursor.get().state).toBe('idle');
  });

  it('looks again once typing pauses, using the guide app and naming it', async () => {
    const { start, key, fakes, pipeline } = setup();
    start(STEPS);
    await flush();
    fakes.api.ask.mockResolvedValue(ready('e1'));
    key();
    await vi.advanceTimersByTimeAsync(600);
    key(); // still typing: the timer restarts
    await vi.advanceTimersByTimeAsync(1000);
    expect(fakes.api.ask).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    await flush();
    expect(fakes.api.ask).toHaveBeenCalledTimes(1);
    expect(pipeline.takeSnapshot).toHaveBeenLastCalledWith({ preferPid: 4242 });
    expect(fakes.api.ask.mock.calls[0][0]).toMatchObject({ app: 'Writer', guide: { index: 0 } });
  });

  it('re-plans for the original app', async () => {
    const { start, click, fakes } = setup();
    start(STEPS);
    await flush();
    fakes.api.ask.mockResolvedValueOnce({ say: '', target: null, guide_status: 'off_track', steps: [] }).mockResolvedValueOnce({ say: 'x', target: null, steps: [] });
    click(900, 900);
    await vi.advanceTimersByTimeAsync(800);
    await flush();
    await flush();
    expect(fakes.api.ask.mock.calls[1][0]).toMatchObject({ app: 'Writer' });
    expect(fakes.api.ask.mock.calls[1][0]).not.toHaveProperty('guide');
  });

  it('drops a hint that only repeats the step', async () => {
    const { cursor, start, fakes } = setup();
    fakes.api.ask.mockResolvedValue(ready(null, 'Press Ctrl+comma to open the Settings dialog.'));
    start([{ say: 'Press Ctrl+comma to open Settings.', target: null }, ...STEPS.slice(1)]);
    await flush();
    await flush();
    expect(cursor.get().hint).toMatch(/can't see it yet/);
  });
});

describe('guide: between steps', () => {
  it('rings a step whose label is on the fresh screen before the server answers', async () => {
    const { cursor, start, click, fakes, pipeline } = setup();
    start(STEPS);
    await flush();
    pipeline.takeSnapshot.mockResolvedValueOnce({
      elements: [
        { id: 'e5', name: 'Export...', role: 'MenuItem' },
        { id: 'e6', name: 'Exit', role: 'MenuItem' },
      ],
    } as never);
    let answer: (a: Answer) => void = () => {};
    fakes.api.ask.mockReturnValueOnce(new Promise((r) => (answer = r)));
    click(120, 110);
    await vi.advanceTimersByTimeAsync(500);
    await flush();
    expect(cursor.get()).toMatchObject({ caption: 'Click Export.', target: { id: 'e5' }, step: { index: 1 } });
    expect(fakes.audio.speak).toHaveBeenLastCalledWith('Click Export.');

    answer(ready('e9')); // the server knows better: the ring moves
    await flush();
    expect(cursor.get().target).toMatchObject({ id: 'e9' });
  });

  it('looks once more soon when the first look of a step finds nothing', async () => {
    const { cursor, start, click, fakes } = setup();
    start(STEPS);
    await flush();
    fakes.api.ask.mockResolvedValueOnce(ready(null)).mockResolvedValueOnce(ready('e2'));
    click(120, 110);
    await vi.advanceTimersByTimeAsync(500);
    await flush();
    expect(cursor.get().target).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1100);
    await flush();
    expect(fakes.api.ask).toHaveBeenCalledTimes(2);
    expect(cursor.get().target).toMatchObject({ id: 'e2' });
  });
});

describe('matchStep', () => {
  const { matchStep } = require('../electron/stepMatch.cjs');
  const el = (id: string, name: string, role = 'MenuItem', enabled = true) => ({ id, name, role, enabled });

  it('takes the one clickable control the step names, by its longest label', () => {
    expect(matchStep('Click Save As in the File menu.', [el('e1', 'Save'), el('e2', 'Save &As...'), el('e3', 'File', 'MenuItem')])).toBe('e2');
    expect(matchStep('Click Font.', [el('e1', 'Font…'), el('e2', 'Fonts', 'Text')])).toBe('e1');
  });

  it('gives up when it is not sure', () => {
    expect(matchStep('Click Close.', [el('e1', 'Close'), el('e2', 'Close')])).toBeNull(); // two of them
    expect(matchStep('Click Copy or Edit.', [el('e1', 'Copy'), el('e2', 'Edit')])).toBeNull(); // two labels
    expect(matchStep('Click Export.', [el('e1', 'Export', 'MenuItem', false)])).toBeNull(); // disabled
    expect(matchStep('Click Exporter.', [el('e1', 'Export')])).toBeNull(); // not a whole word
    expect(matchStep('Click Export.', [el('e1', 'Export', 'Text')])).toBeNull(); // not clickable
    expect(matchStep('Click Export.', [])).toBeNull();
  });
});

describe('repeats', () => {
  it('spots hints that restate the step', () => {
    setup(); // installs the fakes guide.cjs needs
    const { repeats } = require('../electron/guide.cjs');
    expect(repeats('Press Ctrl+comma to open the Settings dialog.', 'Press Ctrl+comma to open Settings.')).toBe(true);
    expect(repeats('Scroll down to the Export section.', 'Click Export.')).toBe(false);
    expect(repeats('', 'Click Export.')).toBe(true);
  });
});
