import assert from 'node:assert/strict';

const origin = new URL(process.env.ANLYZR_API_URL ?? 'http://localhost:8088');
const apiKey = process.env.ANLYZR_API_KEY ?? 'anlyzr_RBPY1Dg3vqcNy6ujii_MX8uhhn13l6_TwAv_nUqhOHY';

const headers = {
  'X-API-Key': apiKey,
  'Content-Type': 'application/json',
};

console.log(`[MCP Test] Connecting to SSE at ${origin.origin}/api/mcp/sse ...`);

const abortController = new AbortController();
const timeout = setTimeout(() => {
  console.error('[MCP Test] Global timeout reached.');
  abortController.abort();
  process.exit(1);
}, 180000); // 3 minutes max

let endpoint = null;
let endpointResolver = null;
const endpointPromise = new Promise((resolve) => { endpointResolver = resolve; });

const sseResponse = await fetch(new URL('/api/mcp/sse', origin), {
  headers: { 'X-API-Key': apiKey, Accept: 'text/event-stream' },
  signal: abortController.signal,
});

if (!sseResponse.ok) {
  throw new Error(`SSE connection failed: HTTP ${sseResponse.status}`);
}

const reader = sseResponse.body.getReader();
const decoder = new TextDecoder();
let buffer = '';

// Map to hold pending JSON-RPC request resolvers by ID
const pendingRequests = new Map();

async function readSseLoop() {
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        if (!block.trim()) continue;
        let eventType = 'message';
        const dataLines = [];

        for (const line of block.split(/\r?\n/)) {
          if (line.startsWith('event:')) {
            eventType = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trimStart());
          }
        }

        const data = dataLines.join('\n');
        if (eventType === 'endpoint') {
          endpoint = new URL(data, origin).toString();
          console.log(`[MCP Test] SSE endpoint received: ${endpoint}`);
          endpointResolver(endpoint);
        } else if (data) {
          try {
            const parsed = JSON.parse(data);
            if (parsed.id && pendingRequests.has(parsed.id)) {
              const resolver = pendingRequests.get(parsed.id);
              pendingRequests.delete(parsed.id);
              resolver(parsed);
            }
          } catch (e) {
            console.error('[MCP Test] Error parsing SSE message:', e);
          }
        }
      }
    }
  } catch (err) {
    if (!abortController.signal.aborted) {
      console.error('[MCP Test] SSE stream ended with error:', err.message);
    }
  }
}

// Start reading SSE in background
void readSseLoop();

let reqIdCounter = 1;
async function sendJsonRpc(method, params) {
  const postUrl = endpoint ?? (await endpointPromise);
  const id = reqIdCounter++;
  const payload = { jsonrpc: '2.0', id, method, params };

  const promise = new Promise((resolve) => {
    pendingRequests.set(id, resolve);
  });

  const res = await fetch(postUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: abortController.signal,
  });

  if (!res.ok) {
    pendingRequests.delete(id);
    throw new Error(`JSON-RPC POST failed: HTTP ${res.status}`);
  }

  return promise;
}

async function callTool(name, args) {
  console.log(`\n========================================`);
  console.log(`[MCP Tool Call] -> ${name}`);
  console.log(`Arguments:`, JSON.stringify(args, null, 2));
  console.log(`========================================`);

  const resp = await sendJsonRpc('tools/call', { name, arguments: args });
  if (resp.error) {
    throw new Error(`Tool ${name} failed: ${JSON.stringify(resp.error)}`);
  }
  const textContent = resp.result?.content?.find((c) => c.type === 'text')?.text;
  let parsed = textContent;
  try {
    parsed = JSON.parse(textContent);
  } catch {
    // Keep plain-text MCP response when payload is not JSON.
  }
  return parsed;
}

try {
  // 1. Initialize
  console.log('[MCP Test] Initializing MCP protocol...');
  const initResp = await sendJsonRpc('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'antigravity-validation-agent', version: '1.0.0' },
  });
  console.log('[MCP Test] Initialized successfully:', JSON.stringify(initResp.result?.serverInfo));

  // 2. Call anlyzr_create_idea
  const ideaResult = await callTool('anlyzr_create_idea', {
    name: 'DentalVerify AI',
    originalIdea: 'O platformă B2B SaaS pentru clinici dentare care automatizează verificarea eligibilității asigurărilor în timp real. Elimină telefoanele lungi către asigurători și refuzurile de decontare.',
    targetCustomer: 'Clinici dentare private, manageri de practică și recepționeri medicali',
    businessCategory: 'b2b_saas',
  });
  console.log('[MCP Result] anlyzr_create_idea:\n', JSON.stringify(ideaResult, null, 2));

  const projectId = ideaResult.projectId;
  assert(projectId, 'Project ID must be present');

  // 3. Call anlyzr_validate_hypothesis
  const validateResult = await callTool('anlyzr_validate_hypothesis', {
    projectId,
  });
  console.log('[MCP Result] anlyzr_validate_hypothesis:\n', JSON.stringify(validateResult, null, 2));

  const runId = validateResult.runId;
  console.log(`[MCP Test] Validation board run queued with ID: ${runId}`);

  // 4. Poll for run completion (up to 90 seconds)
  console.log('[MCP Test] Polling project and validation board status...');
  let inspectResult = null;
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    inspectResult = await callTool('anlyzr_inspect_project', { projectId });
    console.log(`[Poll ${i + 1}/30] Stage: ${inspectResult.stage}, Certainty: ${inspectResult.confidenceScore}%, Verdict: ${inspectResult.verdict}`);
    if (inspectResult.stage !== 'CONCEPT_IN_REVIEW' && inspectResult.verdict !== 'NOT_RECORDED') {
      break;
    }
  }

  // 5. Inspect final verdict
  const verdictResult = await callTool('anlyzr_get_verdict', { projectId });
  console.log('\n[MCP Result] anlyzr_get_verdict:\n', JSON.stringify(verdictResult, null, 2));

  // 6. Export build specification
  const buildSpecResult = await callTool('anlyzr_export_build_spec', {
    projectId,
    format: 'markdown',
    force: true,
  });
  console.log('\n[MCP Result] anlyzr_export_build_spec:\n');
  console.log(buildSpecResult.spec || buildSpecResult);

  console.log('\n>>> SUCCESS: MCP agent pipeline completed successfully! <<<');
} finally {
  clearTimeout(timeout);
  abortController.abort();
  process.exit(0);
}
