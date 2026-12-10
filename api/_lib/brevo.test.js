import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveBrevoContact, sendBrevoEmail } from './brevo.js';

function stubFetch(status, calls) {
  return async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (status === 'reject') throw new Error('network down');
    return new Response(status === 204 ? null : '{}', { status });
  };
}

const email = {
  sender: { name: 'Design Shark International Website', email: 'mailer@clientsender.inventrium.net' },
  to: [{ email: 'sallybawa@gmail.com' }],
  subject: 's',
  htmlContent: '<p>h</p>',
  textContent: 'h',
};

test('posts to Brevo', async () => {
  const calls = [];
  assert.deepEqual(await sendBrevoEmail(email, 'k', stubFetch(201, calls)), { delivered: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['api-key'], 'k');
  assert.deepEqual(JSON.parse(calls[0].init.body), email);
});

test('401 is not delivered', async () => {
  const result = await sendBrevoEmail(email, 'k', stubFetch(401, []));
  assert.equal(result.delivered, false);
  assert.match(result.error ?? '', /401/);
});

test('missing key', async () => {
  const calls = [];
  assert.deepEqual(await sendBrevoEmail(email, undefined, stubFetch(201, calls)), { delivered: false, error: 'BREVO_API_KEY not set' });
  assert.equal(calls.length, 0);
});

test('network error', async () => {
  assert.equal((await sendBrevoEmail(email, 'k', stubFetch('reject', []))).delivered, false);
});

test('saves contact', async () => {
  const contact = { extId: 'ds-1', attributes: { SITE: 'designsharknigeria.com', CONTACT: 'ann@x.com' }, listIds: [11, 12] };
  const calls = [];
  assert.equal(await saveBrevoContact(contact, 'k', stubFetch(201, calls)), true);
  assert.equal(calls[0].url, 'https://api.brevo.com/v3/contacts');
  assert.equal(calls[0].init.method, 'POST');
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body.listIds, [11, 12]);
  assert.equal(body.ext_id, 'ds-1');
  assert.equal(await saveBrevoContact(contact, 'k', stubFetch(400, [])), false);
  assert.equal(await saveBrevoContact(contact, 'k', stubFetch('reject', [])), false);
  assert.equal(await saveBrevoContact(contact, undefined, stubFetch(201, [])), false);
});

test('contact without email', async () => {
  // Even if a caller passes an email, it is never the identifier and nothing is updated.
  const calls = [];
  await saveBrevoContact({ email: 'ann@x.com', extId: 'ds-2', attributes: { CONTACT: 'ann@x.com' }, listIds: [11] }, 'k', stubFetch(201, calls));
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.ext_id, 'ds-2');
  assert.equal('email' in body, false);
  assert.equal('updateEnabled' in body, false);
  assert.equal(body.attributes.CONTACT, 'ann@x.com');
});
