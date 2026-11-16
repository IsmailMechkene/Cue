// Server-sent events parser for /v1/ask. Pure (unit-tested).

/**
 * Parses a text/event-stream body into {event, data} objects. `data` is JSON-decoded when it
 * parses, otherwise the raw string. Accepts any async iterable of Uint8Array or string chunks.
 * @param {AsyncIterable<Uint8Array | string>} body
 */
async function* readSse(body) {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of body) {
    buffer += (typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true })).replace(/\r\n/g, '\n');
    let end;
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      let event = 'message';
      const data = [];
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
      }
      if (!data.length) continue;
      const raw = data.join('\n');
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = raw;
      }
      yield { event, data: parsed };
    }
  }
}

module.exports = { readSse };
