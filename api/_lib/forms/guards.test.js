import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyTurnstile } from './turnstile.js';
import { createRateLimiter } from './rate-limit.js';
import { clientIp } from './ip.js';

function stubFetch(result, calls) {
  return async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (result === 'reject') throw new Error('unreachable');
    return new Response(JSON.stringify(result), { status: 200 });
  };
}

test('verifyTurnstile: missing token fails without calling Cloudflare', async () => {
  const calls = [];
  assert.equal(await verifyTurnstile(undefined, 's', '1.2.3.4', stubFetch({ success: true }, calls)), false);
  assert.equal(calls.length, 0);
});

test('verifyTurnstile: missing secret fails', async () => {
  assert.equal(await verifyTurnstile('t', undefined, '1.2.3.4', stubFetch({ success: true }, [])), false);
});

test('verifyTurnstile: unreachable siteverify fails closed', async () => {
  assert.equal(await verifyTurnstile('t', 's', '1.2.3.4', stubFetch('reject', [])), false);
});

test('verifyTurnstile: success true passes and sends form data', async () => {
  const calls = [];
  assert.equal(await verifyTurnstile('t', 's', '1.2.3.4', stubFetch({ success: true }, calls)), true);
  assert.equal(calls[0].url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(calls[0].init.method, 'POST');
  const body = calls[0].init.body;
  assert.equal(body.get('secret'), 's');
  assert.equal(body.get('response'), 't');
  assert.equal(body.get('remoteip'), '1.2.3.4');
});

test('verifyTurnstile: success false fails', async () => {
  assert.equal(await verifyTurnstile('t', 's', undefined, stubFetch({ success: false }, [])), false);
});

test('rate limit', () => {
  let now = 1_000;
  const allow = createRateLimiter(5, 3_600_000, () => now);
  for (let i = 1; i <= 5; i++) assert.equal(allow('a'), true, `call ${i}`);
  assert.equal(allow('a'), false);
  assert.equal(allow('b'), true);
  now += 3_600_001;
  assert.equal(allow('a'), true);
});

test('clientIp prefers x-real-ip over a spoofed x-forwarded-for', () => {
  const h = new Headers({ 'x-real-ip': '203.0.113.9', 'x-forwarded-for': '6.6.6.6, 203.0.113.9' });
  assert.equal(clientIp(h), '203.0.113.9');
});

test('clientIp falls back to the last x-forwarded-for entry, not the spoofable first', () => {
  assert.equal(clientIp(new Headers({ 'x-forwarded-for': '6.6.6.6, 10.0.0.1 , 203.0.113.9' })), '203.0.113.9');
});

test('clientIp is undefined with no headers', () => {
  assert.equal(clientIp(new Headers()), undefined);
});
