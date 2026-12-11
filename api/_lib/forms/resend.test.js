import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendResendEmail } from './resend.js';

function stubFetch(status, calls) {
  return async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (status === 'reject') throw new Error('network down');
    return new Response(status === 200 ? '{"id":"abc"}' : '{"message":"bad"}', {
      status,
      headers: { 'content-type': 'application/json' }
    });
  };
}

const email = {
  sender: { name: 'Design Shark International Website', email: 'onboarding@resend.dev' },
  to: [{ email: 'dshrkinternational@proton.me' }],
  subject: 's',
  htmlContent: '<p>h</p>',
  textContent: 'h',
};

test('posts to Resend', async () => {
  const calls = [];
  const r = await sendResendEmail(email, 're_k', stubFetch(200, calls));
  assert.deepEqual(r, { delivered: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer re_k');
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.from, 'onboarding@resend.dev');
  assert.deepEqual(body.to, ['dshrkinternational@proton.me']);
  assert.equal(body.subject, 's');
  assert.equal(body.html, '<p>h</p>');
  assert.equal(body.text, 'h');
});

test('401 is not delivered', async () => {
  const r = await sendResendEmail(email, 're_k', stubFetch(401, []));
  assert.equal(r.delivered, false);
  assert.match(r.error ?? '', /401/);
});

test('missing key', async () => {
  const calls = [];
  const r = await sendResendEmail(email, undefined, stubFetch(200, calls));
  assert.deepEqual(r, { delivered: false, error: 'RESEND_API_KEY not set' });
  assert.equal(calls.length, 0);
});

test('network error', async () => {
  const r = await sendResendEmail(email, 're_k', stubFetch('reject', []));
  assert.equal(r.delivered, false);
  assert.match(r.error ?? '', /network down/);
});

test('reply_to is included when present', async () => {
  const calls = [];
  const e = { ...email, replyTo: { email: 'visitor@example.com' } };
  await sendResendEmail(e, 're_k', stubFetch(200, calls));
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.reply_to, 'visitor@example.com');
});
