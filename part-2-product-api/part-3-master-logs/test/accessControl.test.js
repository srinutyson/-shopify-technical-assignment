import test from 'node:test';
import assert from 'node:assert/strict';
import { hasProxyClientHeaders, isLocalDirectRequest } from '../src/accessControl.js';

function request({ remoteAddress = '127.0.0.1', host = '127.0.0.1:3001', headers = {} } = {}) {
  const normalized = Object.fromEntries(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
  return {
    socket: { remoteAddress },
    headers: { host, ...normalized },
    get(name) { return this.headers[name.toLowerCase()] ?? null; }
  };
}

test('allows direct localhost browser requests', () => {
  assert.equal(isLocalDirectRequest(request()), true);
  assert.equal(isLocalDirectRequest(request({ host: 'localhost:3001' })), true);
});

test('rejects requests forwarded by Cloudflare Tunnel even when TCP peer is loopback', () => {
  const proxied = request({ headers: { 'cf-connecting-ip': '203.0.113.10', 'x-forwarded-for': '203.0.113.10' } });
  assert.equal(hasProxyClientHeaders(proxied), true);
  assert.equal(isLocalDirectRequest(proxied), false);
});

test('rejects non-loopback TCP peers and non-loopback Host values', () => {
  assert.equal(isLocalDirectRequest(request({ remoteAddress: '198.51.100.2' })), false);
  assert.equal(isLocalDirectRequest(request({ host: 'public.example.com' })), false);
});
