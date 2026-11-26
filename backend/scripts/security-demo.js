/* eslint-disable no-console */
/**
 * DEMO for the ASD video: auth + security behaviour, one request per line.
 *   npm run demo:security   (API must be running)
 * Shows 401 (no token), 403 (wrong role), 403 (another user's booking),
 * 400 (validation), security headers, and 429 (login rate limit).
 */
const API = process.env.API_URL || 'http://localhost:4000/api/v1';

async function call(label, path, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie && { cookie }) },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  console.log(`\n${label}\n  ${method} ${path} -> ${res.status}\n  ${text.slice(0, 220)}`);
  return res;
}

async function main() {
  const login = await call('Login as Alice (USER)', '/auth/login', {
    method: 'POST', body: { email: 'alice@demo.com', password: 'Password@123' },
  });
  console.log('  Set-Cookie:', login.headers.getSetCookie().map((c) => c.replace(/=[^;]{20,}/, '=<token>')).join('\n              '));
  const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

  await call('1) No token -> 401', '/bookings/me');
  await call('2) USER calling an ADMIN route -> 403', '/admin/users', { cookie });
  await call("3) Alice reading another user's booking -> 403 (ownership check)", '/bookings/7', { cookie });
  await call('4) Invalid body -> 400 with field errors', '/bookings', {
    method: 'POST', cookie, body: { eventId: 'abc', seatIds: [] },
  });
  await call('5) Unknown route -> 404 in the same error format', '/nope');

  const h = await fetch(`${API}/health`);
  console.log('\n6) Security headers set by helmet:');
  for (const k of ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'x-powered-by']) {
    console.log(`  ${k}: ${h.headers.get(k) ?? '(not sent)'}`);
  }

  console.log('\n7) Brute-forcing login -> 429 after the limit:');
  for (let i = 1; i <= 7; i += 1) {
    const r = await fetch(`${API}/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'alice@demo.com', password: `wrong${i}` }),
    });
    console.log(`  attempt ${i}: ${r.status} ${r.status === 429 ? (await r.text()) : ''}`);
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
