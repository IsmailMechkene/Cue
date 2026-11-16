import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { readSse } = require('../electron/sse.cjs');

async function collect(chunks: string[]) {
  async function* body() {
    for (const c of chunks) yield new TextEncoder().encode(c);
  }
  const out: unknown[] = [];
  for await (const e of readSse(body())) out.push(e);
  return out;
}

describe('readSse', () => {
  it('parses named JSON events', async () => {
    const events = await collect([
      'event: say\ndata: {"text":"Click "}\n\n',
      'event: answer\ndata: {"say":"Click File.","target":null}\n\n',
    ]);
    expect(events).toEqual([
      { event: 'say', data: { text: 'Click ' } },
      { event: 'answer', data: { say: 'Click File.', target: null } },
    ]);
  });

  it('reassembles events split across chunks and CRLF line endings', async () => {
    const events = await collect(['event: sa', 'y\r\ndata: {"te', 'xt":"hi"}\r\n', '\r\n']);
    expect(events).toEqual([{ event: 'say', data: { text: 'hi' } }]);
  });

  it('defaults the event name, keeps non-JSON data as text, skips comments', async () => {
    const events = await collect([': keep-alive\n\n', 'data: plain words\n\n']);
    expect(events).toEqual([{ event: 'message', data: 'plain words' }]);
  });

  it('joins multi-line data', async () => {
    const events = await collect(['data: {"a":\ndata: 1}\n\n']);
    expect(events).toEqual([{ event: 'message', data: { a: 1 } }]);
  });
});
