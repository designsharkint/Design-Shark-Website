import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleContact } from './handle.js';

const LISTS = { enquiries: 21, unsent: 22 };

function makeDeps(over = {}) {
  const sent = [];
  const stored = [];
  const fbSent = [];
  const { delivered = true, stored: storeOk = true, fbDelivered, ...rest } = over;
  const deps = {
    verify: async () => true,
    allow: () => true,
    send: async (e) => {
      sent.push(e);
      // Every call uses the configured `delivered` value (covers alert + warning).
      return { delivered };
    },
    store: async (c) => {
      stored.push(c);
      return storeOk;
    },
    fallbackSend: async (e) => {
      fbSent.push(e);
      return { delivered: fbDelivered !== undefined ? fbDelivered : true };
    },
    fallbackTo: 'dshrkinternational@proton.me',
    listIds: LISTS,
    warnTo: 'support@inventrium.net',
    ...rest,
  };
  return { deps, sent, stored, fbSent };
}

const body = {
  audience: 'partner',
  name: 'Ann Obi',
  contact: 'ann@x.com',
  message: 'We would like to talk about co-developing factory capacity.',
  turnstileToken: 'tok',
};
const input = { host: 'designsharkinternational.com', origin: 'https://designsharkinternational.com', ip: '1.2.3.4', body };

test('happy path: Brevo succeeds, no fallback used, provider=brevo', async () => {
  const { deps, sent, stored, fbSent } = makeDeps();
  const res = await handleContact(input, deps);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true, delivered: true, provider: 'brevo' });
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, [{ email: 'sallybawa@gmail.com' }]);
  assert.equal(sent[0].subject, '[designsharkinternational.com] New partner enquiry from Ann Obi');
  assert.match(sent[0].textContent, /I am a: Investor or partner/);
  assert.match(sent[0].textContent, /Email or WhatsApp: ann@x\.com/);
  assert.match(sent[0].textContent, /Message: We would like to talk/);
  assert.deepEqual(sent[0].replyTo, { email: 'ann@x.com' });
  assert.equal(stored.length, 1);
  assert.deepEqual(stored[0].listIds, [21]);
  assert.match(stored[0].extId, /^dsi-\d{4}-\d{2}-\d{2}T.+-[a-z0-9]{6}$/);
  assert.equal('email' in stored[0], false);
  const a = stored[0].attributes;
  assert.equal(a.SITE, 'designsharkinternational.com');
  assert.equal(a.FORM_NAME, 'company-contact');
  assert.match(String(a.SUBMITTED_AT), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(a.FIRSTNAME, 'Ann Obi');
  assert.equal(a.PATH, 'Investor or partner');
  assert.match(a.MAKING, /co-developing/);
  assert.equal(a.CONTACT, 'ann@x.com');
  assert.equal(a.DELIVERED, true);
  assert.equal(a.IS_TEST, false);
  assert.equal(fbSent.length, 0);
});

test('Brevo fails -> Resend fallback succeeds, provider=resend, rewrites "to" to fallback', async () => {
  const { deps, sent, stored, fbSent } = makeDeps({ delivered: false, fbDelivered: true });
  const res = await handleContact(input, deps);
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.delivered, true);
  assert.equal(res.body.provider, 'resend');
  assert.equal(sent.length, 1); // only the Brevo attempt
  assert.equal(fbSent.length, 1);
  assert.deepEqual(fbSent[0].to, [{ email: 'dshrkinternational@proton.me' }]);
  assert.equal(stored[0].attributes.DELIVERED, true);
});

test('Both Brevo and Resend fail and store fails -> 502 with public email', async () => {
  const { deps } = makeDeps({ delivered: false, fbDelivered: false, stored: false });
  const res = await handleContact(input, deps);
  assert.equal(res.status, 502);
  assert.equal(res.body.ok, false);
  assert.equal(res.body.error, "Sorry, we couldn't send your message. Please email us at info@designsharkinternational.com.");
});

test('alert not delivered and no fallback configured: contact goes to unsent list, support is warned', async () => {
  const { deps, sent, stored } = makeDeps({ delivered: false, fallbackSend: undefined });
  const res = await handleContact(input, deps);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true, delivered: false, provider: 'none' });
  assert.equal(sent.length, 2); // alert + warning both go through Brevo
  assert.deepEqual(sent[1].to, [{ email: 'support@inventrium.net' }]);
  assert.equal(sent[1].subject, '[designsharkinternational.com] Form alert NOT delivered');
  assert.deepEqual(stored[0].listIds, [21, 22]);
  assert.equal(stored[0].attributes.DELIVERED, false);
});

test('turnstile fails', async () => {
  const { deps, sent, stored } = makeDeps({ verify: async () => false });
  const res = await handleContact(input, deps);
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Please complete the check and try again.');
  assert.equal(sent.length, 0);
  assert.equal(stored.length, 0);
});

test('honeypot', async () => {
  const { deps, sent, stored } = makeDeps();
  const res = await handleContact({ ...input, body: { ...body, 'bot-field': 'x' } }, deps);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true });
  assert.equal(sent.length, 0);
  assert.equal(stored.length, 0);
});

test('cross-site', async () => {
  const { deps, sent } = makeDeps();
  const res = await handleContact({ ...input, origin: 'https://evil.example' }, deps);
  assert.equal(res.status, 403);
  assert.equal(sent.length, 0);
});

test('rate limited', async () => {
  const { deps, sent } = makeDeps({ allow: () => false });
  const res = await handleContact(input, deps);
  assert.equal(res.status, 429);
  assert.equal(res.body.error, 'Please try again later.');
  assert.equal(sent.length, 0);
});

test('bad contact', async () => {
  const { deps, sent, stored } = makeDeps();
  const res = await handleContact({ ...input, body: { ...body, contact: 'x' } }, deps);
  assert.equal(res.status, 400);
  assert.match(res.body.error, /Email or WhatsApp/);
  assert.equal(sent.length, 0);
  assert.equal(stored.length, 0);
});

test('message over the limit is refused', async () => {
  const { deps, sent } = makeDeps();
  const res = await handleContact({ ...input, body: { ...body, message: 'a'.repeat(1501) } }, deps);
  assert.equal(res.status, 400);
  assert.match(res.body.error, /under 1500 characters/);
  assert.equal(sent.length, 0);
});

test('missing audience defaults to other, with a plain subject', async () => {
  const { deps, sent, stored } = makeDeps();
  await handleContact({ ...input, body: { ...body, audience: undefined } }, deps);
  assert.equal(stored[0].attributes.PATH, 'Something else');
  assert.equal(sent[0].subject, '[designsharkinternational.com] New enquiry from Ann Obi');
});

test('unknown audience is refused', async () => {
  const { deps, sent, stored } = makeDeps();
  const res = await handleContact({ ...input, body: { ...body, audience: 'x' } }, deps);
  assert.equal(res.status, 400);
  assert.match(res.body.error, /I am a/);
  assert.equal(sent.length, 0);
  assert.equal(stored.length, 0);
});

test('whatsapp contact has no reply-to and is never the identifier', async () => {
  const { deps, sent, stored } = makeDeps();
  const res = await handleContact({ ...input, body: { ...body, contact: '0912 235 6353' } }, deps);
  assert.equal(res.status, 200);
  assert.equal(sent[0].replyTo, undefined);
  assert.equal('email' in stored[0], false);
  assert.equal(stored[0].attributes.CONTACT, '0912 235 6353');
});

test('two enquiries from the same email are two separate contacts', async () => {
  const { deps, stored } = makeDeps();
  await handleContact(input, deps);
  await handleContact(input, deps);
  assert.equal(stored.length, 2);
  assert.notEqual(stored[0].extId, stored[1].extId);
});

test('test override redirects every email and tags the contact', async () => {
  // Primary Brevo fails AND fallback fails so the warning email is also sent,
  // exercising both providers' test-redirect path.
  const { deps, sent, fbSent, stored } = makeDeps({
    delivered: false, fbDelivered: false, testTo: 'support@inventrium.net', testTag: '[t] '
  });
  const res = await handleContact({ ...input, host: 'localhost:4321', origin: 'http://localhost:4321' }, deps);
  assert.equal(res.status, 200);
  // Alert + warning both via Brevo (both fail), alert + warning both via Resend (both fail)
  assert.equal(sent.length, 2);
  assert.equal(fbSent.length, 2);
  for (const e of sent) {
    assert.deepEqual(e.to, [{ email: 'support@inventrium.net' }]);
    assert.ok(e.subject.startsWith('[t] '), e.subject);
  }
  for (const e of fbSent) {
    assert.deepEqual(e.to, [{ email: 'support@inventrium.net' }]);
    assert.ok(e.subject.startsWith('[t] '), e.subject);
  }
  assert.ok(sent[0].subject.startsWith('[t] [localhost] '));
  assert.equal(stored[0].attributes.IS_TEST, true);
});
