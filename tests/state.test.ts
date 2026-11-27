import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createCursorMachine, TRANSITIONS } = require('../electron/state.cjs');

describe('cursor state machine', () => {
  it('walks the core loop and emits each snapshot with a rising seq', () => {
    const seen: string[] = [];
    const m = createCursorMachine((s: { state: string; seq: number }) => seen.push(s.state + '#' + s.seq));
    m.to('listening');
    m.to('thinking', { transcript: 'export this' });
    m.to('pointing', { caption: 'Click Export', target: { x: 1, y: 2, width: 3, height: 4 } });
    m.to('idle');
    expect(seen).toEqual(['listening#1', 'thinking#2', 'pointing#3', 'idle#4']);
  });

  it('replaces per-state data on each move', () => {
    const m = createCursorMachine();
    m.to('thinking', { transcript: 'q', app: 'Excel' });
    const s = m.to('speaking', { caption: 'hi' });
    expect(s).toEqual({ state: 'speaking', caption: 'hi', seq: 2 });
  });

  it('patch merges data without changing state', () => {
    const m = createCursorMachine();
    m.to('listening');
    const s = m.patch({ transcript: 'how do' });
    expect(s.state).toBe('listening');
    expect(s.transcript).toBe('how do');
    expect(s.seq).toBe(2);
  });

  it('rejects moves the table does not list', () => {
    const m = createCursorMachine();
    expect(() => m.to('pointing')).toThrow(/idle → pointing/);
    expect(() => m.to('nope')).toThrow(/unknown/);
    expect(m.get().state).toBe('idle');
  });

  it('lets talking and dictating interrupt every busy state', () => {
    for (const from of ['thinking', 'speaking', 'pointing', 'notFound', 'guide']) {
      expect(TRANSITIONS[from]).toContain('listening');
      expect(TRANSITIONS[from]).toContain('dictating');
    }
    expect(TRANSITIONS.listening).toContain('dictating');
    expect(TRANSITIONS.dictating).toContain('listening');
  });

  it('dictation ends in idle, or notFound when it fails', () => {
    const m = createCursorMachine();
    m.to('dictating');
    m.patch({ transcript: 'hello' });
    expect(m.to('idle').state).toBe('idle');
    m.to('dictating');
    expect(m.to('notFound', { caption: "I didn't catch that." }).state).toBe('notFound');
  });

  it('reset returns to idle from anywhere and drops data', () => {
    const onChange = vi.fn();
    const m = createCursorMachine(onChange);
    m.to('thinking', { transcript: 'x' });
    m.to('guide', { step: { index: 0, total: 2 } });
    expect(m.reset()).toEqual({ state: 'idle', seq: 3 });
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('can() matches to()', () => {
    const m = createCursorMachine();
    expect(m.can('idle')).toBe(true);
    expect(m.can('listening')).toBe(true);
    expect(m.can('notFound')).toBe(false);
  });
});
