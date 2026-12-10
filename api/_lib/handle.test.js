import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleApply } from './handle.js';

const LISTS = { enquiries: 21, unsent: 22 };

function makeDeps(over = {}) {
  const sent = [];
  const stored = [];
  const { delivered = true, stored: storeOk = true, ...rest } = over;
  const deps = {
    verify: async () => true,
    allow: () => true,
    send: async (e) => {
      sent.push(e);
      // The first call is the alert; later calls are warnings and succeed.
      return { delivered: sent.length === 1 ? delivered : true };
    },
    store: async (c) => {
      stored.push(c);
      return storeOk;
    },
    listIds: LISTS,
    warnTo: 'support@inventrium.net',
    ...rest,
  };
  return { deps, sent, stored };
}

const body = {
  path: 'sample',
  making: 'Linen shirts',
  pieces: '40',
  deadline: 'March',
  fabric: 'Linen',
  name: 'Ann Obi',
  location: 'Lekki',
  contact: 'ann@x.com',
  turnstileToken: 'tok',
};
const input = { host: 'designsharknigeria.com', origin: 'https://designsharknigeria.com', ip: '1.2.3.4', body };

test('happy path', async () => {
  const { deps, sent, stored } = makeDeps();
  const res = await handleApply(input, deps);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true, delivered: true });
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, [{ email: 'sallybawa@gmail.com' }]);
  assert.equal(sent[0].subject, '[designsharknigeria.com] New design brief from Ann Obi');
  assert.match(sent[0].textContent, /What do you need\?: Sample sprint/);
  assert.match(sent[0].textContent, /What are you making\?: Linen shirts/);
  assert.match(sent[0].textContent, /Email or WhatsApp: ann@x\.com/);
  assert.equal(stored.length, 1);
  assert.deepEqual(stored[0].listIds, [21]);
  assert.match(stored[0].extId, /^ds-\d{4}-\d{2}-\d{2}T.+-[a-z0-9]{6}$/);
  const a = stored[0].attributes;
  assert.equal(a.SITE, 'designsharknigeria.com');
  assert.equal(a.FORM_NAME, 'apply-page');
  assert.match(String(a.SUBMITTED_AT), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(a.FIRSTNAME, 'Ann Obi');
  assert.equal(a.PATH, 'Sample sprint');
  assert.equal(a.MAKING, 'Linen shirts');
  assert.equal(a.PIECES, '40');
  assert.equal(a.DEADLINE, 'March');
  assert.equal(a.FABRIC, 'Linen');
  assert.equal(a.LOCATION, 'Lekki');
  assert.equal(a.CONTACT, 'ann@x.com');
  assert.equal(a.DELIVERED, true);
  assert.equal(a.IS_TEST, false);
});

test('brevo 401', async () => {
  const { deps, sent, stored } = makeDeps({ delivered: false });
  const res = await handleApply(input, deps);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true, delivered: false });
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[1].to, [{ email: 'support@inventrium.net' }]);
  assert.equal(sent[1].subject, '[designsharknigeria.com] Form alert NOT delivered');
  assert.deepEqual(stored[0].listIds, [21, 22]);
  assert.equal(stored[0].attributes.DELIVERED, false);
});

test('total failure', async () => {
  const { deps } = makeDeps({ delivered: false, stored: false });
  const res = await handleApply(input, deps);
  assert.equal(res.status, 502);
  assert.equal(res.body.ok, false);
  assert.equal(res.body.error, "Sorry, we couldn't send your message. Please email us at sallybawa@gmail.com.");
});

test('turnstile fails', async () => {
  const { deps, sent, stored } = makeDeps({ verify: async () => false });
  const res = await handleApply(input, deps);
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Please complete the check and try again.');
  assert.equal(sent.length, 0);
  assert.equal(stored.length, 0);
});

test('honeypot', async () => {
  const { deps, sent, stored } = makeDeps();
  const res = await handleApply({ ...input, body: { ...body, 'bot-field': 'x' } }, deps);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true });
  assert.equal(sent.length, 0);
  assert.equal(stored.length, 0);
});

test('cross-site', async () => {
  const { deps, sent } = makeDeps();
  const res = await handleApply({ ...input, origin: 'https://evil.example' }, deps);
  assert.equal(res.status, 403);
  assert.equal(sent.length, 0);
});

test('rate limited', async () => {
  const { deps, sent } = makeDeps({ allow: () => false });
  const res = await handleApply(input, deps);
  assert.equal(res.status, 429);
  assert.equal(res.body.error, 'Please try again later.');
  assert.equal(sent.length, 0);
});

test('bad contact', async () => {
  const { deps, sent, stored } = makeDeps();
  const res = await handleApply({ ...input, body: { ...body, contact: 'x' } }, deps);
  assert.equal(res.status, 400);
  assert.match(res.body.error, /Email or WhatsApp/);
  assert.equal(sent.length, 0);
  assert.equal(stored.length, 0);
});

test('test override', async () => {
  const { deps, sent, stored } = makeDeps({ delivered: false, testTo: 'support@inventrium.net', testTag: '[t] ' });
  const res = await handleApply({ ...input, host: 'localhost:4321', origin: 'http://localhost:4321' }, deps);
  assert.equal(res.status, 200);
  assert.equal(sent.length, 2);
  for (const e of sent) {
    assert.deepEqual(e.to, [{ email: 'support@inventrium.net' }]);
    assert.ok(e.subject.startsWith('[t] '), e.subject);
  }
  assert.ok(sent[0].subject.startsWith('[t] [localhost] '));
  assert.equal(stored[0].attributes.IS_TEST, true);
});

test('whatsapp contact', async () => {
  const { deps, sent, stored } = makeDeps();
  const res = await handleApply({ ...input, body: { ...body, contact: '0912 235 6353' } }, deps);
  assert.equal(res.status, 200);
  assert.equal(sent[0].replyTo, undefined);
  assert.match(sent[0].textContent, /Email or WhatsApp: 0912 235 6353/);
  assert.equal('email' in stored[0], false);
  assert.equal(stored[0].attributes.CONTACT, '0912 235 6353');
});

test('email contact', async () => {
  const { deps, sent, stored } = makeDeps();
  await handleApply(input, deps);
  assert.deepEqual(sent[0].replyTo, { email: 'ann@x.com' });
  // The email is an attribute, never the contact's identifier.
  assert.equal('email' in stored[0], false);
  assert.equal(stored[0].attributes.CONTACT, 'ann@x.com');
});

test('missing making', async () => {
  const { deps, sent } = makeDeps();
  const res = await handleApply({ ...input, body: { ...body, making: '   ' } }, deps);
  assert.equal(res.status, 400);
  assert.match(res.body.error, /What are you making\?/);
  assert.equal(sent.length, 0);
});

test('second submission from same email creates a separate contact', async () => {
  const { deps, stored } = makeDeps();
  await handleApply(input, deps);
  await handleApply(input, deps);
  assert.equal(stored.length, 2);
  assert.notEqual(stored[0].extId, stored[1].extId);
  for (const c of stored) assert.equal('email' in c, false);
});

test('missing path defaults to founding', async () => {
  const { deps, stored } = makeDeps();
  await handleApply({ ...input, body: { ...body, path: undefined } }, deps);
  assert.equal(stored[0].attributes.PATH, 'Founding slot');
});

test('unknown path is refused', async () => {
  const { deps, sent, stored } = makeDeps();
  const res = await handleApply({ ...input, body: { ...body, path: 'x' } }, deps);
  assert.equal(res.status, 400);
  assert.match(res.body.error, /What do you need\?/);
  assert.equal(sent.length, 0);
  assert.equal(stored.length, 0);
});
