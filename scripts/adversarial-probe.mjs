import https from 'node:https';
import http from 'node:http';

const TUNNEL_URL = 'https://wood-cardiovascular-habitat-loan.trycloudflare.com';
const LOCAL_URL = 'http://127.0.0.1:8080';

function request(url, options) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const client = parsed.protocol === 'https:' ? https : http;
    const reqOptions = {
      ...options,
      servername: parsed.hostname,
    };
    const req = client.request(parsed, reqOptions, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () =>
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body,
        })
      );
    });
    req.on('error', reject);
    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

const tests = [
  // -------------------------------------------------------------
  // 1. ADVERSARIAL CORS PROBING
  // -------------------------------------------------------------
  {
    category: 'CORS',
    name: 'Reject evil-attacker.com on preflight OPTIONS',
    url: `${TUNNEL_URL}/api/auth/login`,
    options: {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://evil-attacker.com',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    },
    validate: (res) =>
      res.statusCode === 403 &&
      !res.headers['access-control-allow-origin'] &&
      res.body.includes('Invalid CORS request'),
  },
  {
    category: 'CORS',
    name: 'Reject not-vercel.app on preflight OPTIONS',
    url: `${TUNNEL_URL}/api/auth/login`,
    options: {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://not-vercel.app',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    },
    validate: (res) =>
      res.statusCode === 403 &&
      !res.headers['access-control-allow-origin'] &&
      res.body.includes('Invalid CORS request'),
  },
  {
    category: 'CORS',
    name: 'Reject subdomain suffix spoof (attacker.trycloudflare.com.evil.com)',
    url: `${TUNNEL_URL}/api/auth/login`,
    options: {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://attacker.trycloudflare.com.evil.com',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    },
    validate: (res) =>
      res.statusCode === 403 &&
      !res.headers['access-control-allow-origin'],
  },
  {
    category: 'CORS',
    name: 'Reject origin suffix spoof (greenitbm.vercel.app.attacker.com)',
    url: `${TUNNEL_URL}/api/auth/login`,
    options: {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://greenitbm.vercel.app.attacker.com',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    },
    validate: (res) =>
      res.statusCode === 403 &&
      !res.headers['access-control-allow-origin'],
  },
  {
    category: 'CORS',
    name: 'Reject substring spoof (evilvercel.app)',
    url: `${TUNNEL_URL}/api/auth/login`,
    options: {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://evilvercel.app',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    },
    validate: (res) =>
      res.statusCode === 403 &&
      !res.headers['access-control-allow-origin'],
  },
  {
    category: 'CORS',
    name: 'Reject Origin: null on preflight OPTIONS',
    url: `${TUNNEL_URL}/api/auth/login`,
    options: {
      method: 'OPTIONS',
      headers: {
        Origin: 'null',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    },
    validate: (res) =>
      res.statusCode === 403 &&
      !res.headers['access-control-allow-origin'],
  },
  {
    category: 'CORS',
    name: 'Reject unauthorized origin on simple GET /actuator/health',
    url: `${TUNNEL_URL}/actuator/health`,
    options: {
      method: 'GET',
      headers: {
        Origin: 'https://evil-attacker.com',
      },
    },
    validate: (res) =>
      res.statusCode === 403 &&
      !res.headers['access-control-allow-origin'],
  },
  {
    category: 'CORS',
    name: 'Disallowed preflight method TRACE fails closed (403, no ACAO)',
    url: `${TUNNEL_URL}/api/auth/login`,
    options: {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://greenitbm.vercel.app',
        'Access-Control-Request-Method': 'TRACE',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    },
    validate: (res) =>
      res.statusCode === 403 &&
      !res.headers['access-control-allow-origin'],
  },
  {
    category: 'CORS',
    name: 'Disallowed preflight method CONNECT fails closed (403, no ACAO)',
    url: `${TUNNEL_URL}/api/auth/login`,
    options: {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://greenitbm.vercel.app',
        'Access-Control-Request-Method': 'CONNECT',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    },
    validate: (res) =>
      res.statusCode === 403 &&
      !res.headers['access-control-allow-origin'],
  },
  {
    category: 'CORS',
    name: 'Invalid preflight method INVALID_METHOD fails closed (403, no ACAO)',
    url: `${TUNNEL_URL}/api/auth/login`,
    options: {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://greenitbm.vercel.app',
        'Access-Control-Request-Method': 'INVALID_METHOD',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    },
    validate: (res) =>
      res.statusCode === 403 &&
      !res.headers['access-control-allow-origin'],
  },
  {
    category: 'CORS Control',
    name: 'Authorized origin greenitbm.vercel.app succeeds (200 with credentials)',
    url: `${TUNNEL_URL}/api/auth/login`,
    options: {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://greenitbm.vercel.app',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    },
    validate: (res) =>
      res.statusCode === 200 &&
      res.headers['access-control-allow-origin'] === 'https://greenitbm.vercel.app' &&
      res.headers['access-control-allow-credentials'] === 'true',
  },
  {
    category: 'CORS Control',
    name: 'Authorized tunnel origin succeeds (200 with credentials)',
    url: `${TUNNEL_URL}/api/auth/login`,
    options: {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://preview-subdomain.trycloudflare.com',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    },
    validate: (res) =>
      res.statusCode === 200 &&
      res.headers['access-control-allow-origin'] === 'https://preview-subdomain.trycloudflare.com' &&
      res.headers['access-control-allow-credentials'] === 'true',
  },

  // -------------------------------------------------------------
  // 2. HOST HEADER SECURITY PROBING
  // -------------------------------------------------------------
  {
    category: 'Host Header',
    name: 'Spoofed Host evil-attacker.com rejected at Cloudflare edge (403)',
    url: `${TUNNEL_URL}/actuator/health`,
    options: {
      method: 'GET',
      headers: {
        Host: 'evil-attacker.com',
      },
    },
    validate: (res) => res.statusCode === 403,
  },
  {
    category: 'Host Header',
    name: 'Spoofed Host evil-attacker.com rejected by HostDomainRoutingFilter (404 unlinked)',
    url: `${LOCAL_URL}/api/projects`,
    options: {
      method: 'GET',
      headers: {
        Host: 'evil-attacker.com',
      },
    },
    validate: (res) =>
      res.statusCode === 404 &&
      res.body.includes('Domain is not connected to an active Anlyzr landing page') &&
      res.body.includes('"status":"unlinked"'),
  },
  {
    category: 'Host Header',
    name: 'Spoofed Host with port evil-attacker.com:8080 stripped and rejected (404 unlinked)',
    url: `${LOCAL_URL}/api/projects`,
    options: {
      method: 'GET',
      headers: {
        Host: 'evil-attacker.com:8080',
      },
    },
    validate: (res) =>
      res.statusCode === 404 &&
      res.body.includes('Domain is not connected to an active Anlyzr landing page') &&
      res.body.includes('"status":"unlinked"'),
  },
  {
    category: 'Host Header',
    name: 'Suffix spoof attacker.trycloudflare.com.evil.com rejected (404 unlinked)',
    url: `${LOCAL_URL}/api/projects`,
    options: {
      method: 'GET',
      headers: {
        Host: 'attacker.trycloudflare.com.evil.com',
      },
    },
    validate: (res) =>
      res.statusCode === 404 &&
      res.body.includes('Domain is not connected to an active Anlyzr landing page'),
  },
  {
    category: 'Host Header',
    name: 'Suffix spoof evil.vercel.app.attacker.com rejected (404 unlinked)',
    url: `${LOCAL_URL}/api/projects`,
    options: {
      method: 'GET',
      headers: {
        Host: 'evil.vercel.app.attacker.com',
      },
    },
    validate: (res) =>
      res.statusCode === 404 &&
      res.body.includes('Domain is not connected to an active Anlyzr landing page'),
  },
  {
    category: 'Host Isolation',
    name: 'Verified custom domain blocked from internal /api/projects (404)',
    url: `${LOCAL_URL}/api/projects`,
    options: {
      method: 'GET',
      headers: {
        Host: 'val-1789543218255.enterprise-pilot.com',
      },
    },
    validate: (res) =>
      res.statusCode === 404 &&
      res.body.includes('Endpoint not accessible on custom domain'),
  },
  {
    category: 'Host Isolation',
    name: 'Verified custom domain blocked from internal /api/auth/login (404)',
    url: `${LOCAL_URL}/api/auth/login`,
    options: {
      method: 'POST',
      headers: {
        Host: 'val-1789543218255.enterprise-pilot.com',
      },
    },
    validate: (res) =>
      res.statusCode === 404 &&
      res.body.includes('Endpoint not accessible on custom domain'),
  },

  // -------------------------------------------------------------
  // 3. PROTECTED ENDPOINT ACCESS WITHOUT AUTHENTICATION
  // -------------------------------------------------------------
  {
    category: 'Authentication',
    name: 'Unauthenticated GET /api/projects returns 401 Unauthorized',
    url: `${TUNNEL_URL}/api/projects`,
    options: { method: 'GET' },
    validate: (res) => res.statusCode === 401 && res.body.length === 0,
  },
  {
    category: 'Authentication',
    name: 'Unauthenticated POST /api/projects returns 401 Unauthorized',
    url: `${TUNNEL_URL}/api/projects`,
    options: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Unauthorized Intrusion' }),
    },
    validate: (res) => res.statusCode === 401 && res.body.length === 0,
  },
  {
    category: 'Authentication',
    name: 'Unauthenticated GET /api/projects/123/research returns 401',
    url: `${TUNNEL_URL}/api/projects/123/research`,
    options: { method: 'GET' },
    validate: (res) => res.statusCode === 401 && res.body.length === 0,
  },
  {
    category: 'Authentication',
    name: 'Unauthenticated GET /api/projects/{realId} returns 401',
    url: `${TUNNEL_URL}/api/projects/9df4d214-fb97-422b-a3ed-29cc0e83f1bd`,
    options: { method: 'GET' },
    validate: (res) => res.statusCode === 401 && res.body.length === 0,
  },
  {
    category: 'Authentication',
    name: 'Unauthenticated GET /api/custom-domain returns 401',
    url: `${TUNNEL_URL}/api/custom-domain`,
    options: { method: 'GET' },
    validate: (res) => res.statusCode === 401,
  },
  {
    category: 'Authentication',
    name: 'Unauthenticated GET /api/subscription/current returns 401',
    url: `${TUNNEL_URL}/api/subscription/current`,
    options: { method: 'GET' },
    validate: (res) => res.statusCode === 401,
  },
  {
    category: 'Authentication',
    name: 'Unauthenticated GET /api/mcp/sse returns 401',
    url: `${TUNNEL_URL}/api/mcp/sse`,
    options: { method: 'GET' },
    validate: (res) => res.statusCode === 401,
  },
  {
    category: 'Authentication',
    name: 'Bogus Bearer token on /api/projects returns 401',
    url: `${TUNNEL_URL}/api/projects`,
    options: {
      method: 'GET',
      headers: { Authorization: 'Bearer random_invalid_token' },
    },
    validate: (res) => res.statusCode === 401,
  },
  {
    category: 'Authentication',
    name: 'Forged signature HMAC JWT returns 401',
    url: `${TUNNEL_URL}/api/projects`,
    options: {
      method: 'GET',
      headers: {
        Authorization:
          'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.t-IDcSemACt8x4iTMCda8Yhe3iZaWbvV5XKSTbuAn0M',
      },
    },
    validate: (res) => res.statusCode === 401,
  },
  {
    category: 'Authentication',
    name: 'Basic auth attempt on JWT endpoint returns 401',
    url: `${TUNNEL_URL}/api/projects`,
    options: {
      method: 'GET',
      headers: { Authorization: 'Basic dXNlcjpwYXNz' },
    },
    validate: (res) => res.statusCode === 401,
  },
  {
    category: 'Authentication',
    name: 'URL query parameter token injection (?apiKey=...) returns 401',
    url: `${TUNNEL_URL}/api/projects?apiKey=bypass_attempt`,
    options: { method: 'GET' },
    validate: (res) => res.statusCode === 401,
  },
];

async function main() {
  console.log('================================================================');
  console.log('    ADVERSARIAL INGRESS PROBE HARNESS (teamwork_preview_challenger_m4_1)');
  console.log(`    Tunnel URL: ${TUNNEL_URL}`);
  console.log(`    Local URL:  ${LOCAL_URL}`);
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  for (let i = 0; i < tests.length; i++) {
    const t = tests[i];
    try {
      const res = await request(t.url, t.options);
      const isOk = t.validate(res);
      if (isOk) {
        console.log(`[PASS] #${i + 1} [${t.category}] ${t.name} (HTTP ${res.statusCode})`);
        passed++;
      } else {
        console.error(`[FAIL] #${i + 1} [${t.category}] ${t.name} (HTTP ${res.statusCode})`);
        console.error(`       Headers:`, JSON.stringify(res.headers));
        console.error(`       Body snippet: ${res.body.slice(0, 160)}`);
        failed++;
      }
    } catch (err) {
      console.error(`[ERROR] #${i + 1} [${t.category}] ${t.name}: ${err.message}`);
      failed++;
    }
  }

  console.log('\n================================================================');
  console.log(`PROBE RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${tests.length})`);
  console.log('================================================================');

  process.exit(failed > 0 ? 1 : 0);
}

main();
