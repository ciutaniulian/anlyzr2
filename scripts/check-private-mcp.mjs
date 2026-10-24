import assert from 'node:assert/strict';

const origin = new URL(process.argv[2] ?? 'http://localhost:8088');
assert(['localhost', '127.0.0.1'].includes(origin.hostname), 'Use the private localhost tunnel.');
assert(process.env.ANLYZR_API_KEY, 'Set a scoped read-only ANLYZR_API_KEY in the process environment.');
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 10000);
const headers = { Authorization: `Bearer ${process.env.ANLYZR_API_KEY}` };
let reader;
try {
  const response = await fetch(new URL('/api/mcp/sse', origin), { headers, signal: controller.signal });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/event-stream/);
  reader = response.body.getReader();
  let buffered = '';
  let endpoint;
  const decoder = new TextDecoder();
  while (!endpoint) {
    const chunk = await reader.read();
    assert(!chunk.done, 'SSE closed before advertising an endpoint.');
    buffered += decoder.decode(chunk.value, { stream: true });
    endpoint = buffered.match(/data:\s*(\/api\/mcp\/messages\?sessionId=[^\s]+)/)?.[1];
  }
  const message = await fetch(new URL(endpoint, origin), {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, signal: controller.signal,
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {
      protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'private-readiness-check', version: '1' },
    } }),
  });
  assert.equal(message.status, 202);
  while (!buffered.includes('serverInfo')) {
    const chunk = await reader.read();
    assert(!chunk.done, 'SSE closed before initialization response.');
    buffered += decoder.decode(chunk.value, { stream: true });
  }
  assert.match(buffered, /"id":1/);
  console.log('Authenticated MCP SSE initialization passed through the private proxy; no AI tool executed.');
} finally {
  clearTimeout(timeout);
  controller.abort();
  if (reader) await reader.cancel().catch(() => {});
}
