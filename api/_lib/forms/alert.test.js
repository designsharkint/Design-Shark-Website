import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAlertEmail, buildWarningEmail, isEmail } from './alert.js';
import { getFormSite } from './site.js';

const site = getFormSite('designsharkinternational.com');
const fields = [
  { label: 'Name', value: 'Ann Obi' },
  { label: 'Email or WhatsApp', value: 'ann@x.com' },
];

test('subject names the site', () => {
  const email = buildAlertEmail({ site, formName: 'design brief', visitorName: 'Ann Obi', fields, replyTo: 'ann@x.com', to: site.to });
  assert.equal(email.subject, '[designsharkinternational.com] New design brief from Ann Obi');
  assert.deepEqual(email.sender, { name: 'Design Shark International Website', email: 'mailer@clientsender.inventrium.net' });
  assert.deepEqual(email.to, [{ email: 'sallybawa@gmail.com' }]);
  assert.deepEqual(email.replyTo, { email: 'ann@x.com' });
});

test('escapes html and strips newlines', () => {
  const name = '<b>Ann</b>\r\nBcc: x@y.com';
  const email = buildAlertEmail({ site, formName: 'design brief', visitorName: name, fields: [{ label: 'Name', value: name }], to: site.to });
  assert.doesNotMatch(email.subject, /[\r\n]/);
  assert.match(email.htmlContent, /&lt;b&gt;/);
  assert.doesNotMatch(email.htmlContent, /<b>Ann/);
});

test('body starts with site name and domain', () => {
  const email = buildAlertEmail({ site, formName: 'design brief', visitorName: 'Ann', fields, to: site.to });
  assert.ok(email.textContent.startsWith('Design Shark International (designsharkinternational.com)'));
  assert.match(email.textContent, /Email or WhatsApp: ann@x\.com/);
});

test('tag prefixes subject', () => {
  const email = buildAlertEmail({ site, formName: 'design brief', visitorName: 'Ann', fields, to: site.to, tag: '[t] ' });
  assert.ok(email.subject.startsWith('[t] [designsharkinternational.com]'));
});

test('warning subject', () => {
  const email = buildWarningEmail({ site, fields, to: 'support@inventrium.net' });
  assert.equal(email.subject, '[designsharkinternational.com] Form alert NOT delivered');
  assert.deepEqual(email.to, [{ email: 'support@inventrium.net' }]);
});

test('getFormSite', () => {
  assert.deepEqual(getFormSite('www.designsharkinternational.com'), {
    name: 'Design Shark International',
    domain: 'designsharkinternational.com',
    to: 'sallybawa@gmail.com',
  });
  assert.equal(getFormSite('localhost:4321').domain, 'localhost');
  assert.equal(getFormSite('localhost:4321').to, 'sallybawa@gmail.com');
});

test('isEmail', () => {
  assert.equal(isEmail('ann@x.com'), true);
  assert.equal(isEmail('0912 235 6353'), false);
  assert.equal(isEmail('+2349122356353'), false);
  assert.equal(isEmail('a@b'), false);
});
