import assert from 'node:assert/strict';

const origin = new URL(process.argv[2] ?? 'http://localhost:8088');
assert(['localhost', '127.0.0.1'].includes(origin.hostname), 'Run this through the private localhost tunnel.');
assert.equal(origin.pathname, '/');
assert(!origin.username && !origin.password && !origin.search && !origin.hash);

async function request(path, method = 'GET', body) {
  return fetch(new URL(path, origin), {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
    redirect: 'error',
  });
}

const page = await request('/');
assert.equal(page.status, 200, 'Frontend must load.');
assert.match(await page.text(), /<html/i);
const capabilities = await request('/api/capabilities');
assert.equal(capabilities.status, 200);
assert.deepEqual(await capabilities.json(), { billingEnabled: false, registrationEnabled: false, emailFlowsEnabled: false });
assert.equal((await request('/api/projects')).status, 401, 'Projects must require authentication.');
assert.equal((await request('/api/auth/register', 'POST', {
  name: 'Readiness check', email: 'readiness@example.invalid', password: 'dummy-check-only-password',
})).status, 403, 'Public registration must be closed.');
assert.equal((await request('/api/auth/forgot-password', 'POST', { email: 'readiness@example.invalid' })).status, 503);
assert.equal((await request('/api/auth/reset-password', 'POST', { token: 'dummy-check-token', password: 'dummy-check-only-password' })).status, 503);
assert.equal((await request('/api/subscription/webhook', 'POST', {
  id: `readiness-${crypto.randomUUID()}`, type: 'checkout.session.completed',
  data: { object: { client_reference_id: 'nonexistent-readiness-user', metadata: { tier: 'team' } } },
})).status, 503, 'Unsigned billing events must be disabled.');
console.log('Private frontend/API checks passed; no AI calls, emails or payments were requested.');
