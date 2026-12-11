import { SENDER_EMAIL, SENDER_NAME } from './site.js';

/**
 * @typedef {{ sender: { name: string, email: string }, to: { email: string }[], replyTo?: { email: string }, subject: string, htmlContent: string, textContent: string }} BrevoEmail
 * @typedef {{ label: string, value: string }} AlertField
 * @typedef {import('./site.js').FormSite} FormSite
 */

const SUBJECT_VALUE_MAX = 120;

/** @param {string} value */
export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** @param {string} value */
export function isEmail(value) {
  const v = String(value || '').trim();
  return v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

// Subjects are a header: no line breaks, and a sane length.
/** @param {string} value */
function subjectValue(value) {
  return String(value).replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, SUBJECT_VALUE_MAX);
}

/**
 * @param {string} intro
 * @param {FormSite} site
 * @param {AlertField[]} fields
 */
function renderBody(intro, site, fields) {
  const heading = `${site.name} (${site.domain})`;
  const rows = fields
    .map(
      (f) =>
        `<tr><td style="padding:6px 12px;vertical-align:top;font-weight:bold;white-space:nowrap">${escapeHtml(f.label)}</td>` +
        `<td style="padding:6px 12px;white-space:pre-wrap">${escapeHtml(f.value)}</td></tr>`,
    )
    .join('');
  const htmlContent =
    `<p><strong>${escapeHtml(heading)}</strong></p>` +
    `<p>${escapeHtml(intro)}</p>` +
    `<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">${rows}</table>`;
  const textContent = [heading, '', intro, '', ...fields.map((f) => `${f.label}: ${f.value}`)].join('\n');
  return { htmlContent, textContent };
}

/**
 * @param {{ site: FormSite, formName: string, visitorName: string, fields: AlertField[], replyTo?: string, to: string, tag?: string }} input
 * @returns {BrevoEmail}
 */
export function buildAlertEmail({ site, formName, visitorName, fields, replyTo, to, tag }) {
  const subject = `${tag ?? ''}[${site.domain}] New ${subjectValue(formName)} from ${subjectValue(visitorName)}`;
  return {
    sender: { name: SENDER_NAME, email: SENDER_EMAIL },
    to: [{ email: to }],
    ...(replyTo ? { replyTo: { email: replyTo } } : {}),
    subject,
    ...renderBody(`New ${formName} from the website.`, site, fields),
  };
}

/**
 * @param {{ site: FormSite, fields: AlertField[], to: string, tag?: string }} input
 * @returns {BrevoEmail}
 */
export function buildWarningEmail({ site, fields, to, tag }) {
  return {
    sender: { name: SENDER_NAME, email: SENDER_EMAIL },
    to: [{ email: to }],
    subject: `${tag ?? ''}[${site.domain}] Form alert NOT delivered`,
    ...renderBody(
      `A form alert to ${site.to} was NOT delivered. The submission is kept in Brevo, in the "Unsent enquiries" list. Please forward it by hand.`,
      site,
      fields,
    ),
  };
}
