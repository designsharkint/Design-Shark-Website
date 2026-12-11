import { randomBytes } from 'node:crypto';
import { buildAlertEmail, buildWarningEmail, isEmail } from './alert.js';
import { PUBLIC_EMAIL, getFormSite } from './site.js';

export const MESSAGES = {
  turnstile: 'Please complete the check and try again.',
  spam: 'Please try again later.',
  total: `Sorry, we couldn't send your message. Please email us at ${PUBLIC_EMAIL}.`,
  forbidden: 'Forbidden.',
};

export const AUDIENCE_LABELS = {
  designer: 'Designer or brand',
  partner: 'Investor or partner',
  institution: 'Institution',
  other: 'Something else',
};

// Used in the alert subject: "New designer enquiry from Ann". Empty for "other".
const AUDIENCE_SUBJECT = { designer: 'designer', partner: 'partner', institution: 'institution', other: '' };

export const LABELS = {
  audience: 'I am a',
  name: 'Name',
  contact: 'Email or WhatsApp',
  message: 'Message',
};

/** [field, min, max] in form order. */
const RULES = [
  ['name', 1, 120],
  ['contact', 3, 254],
  ['message', 1, 1500],
];

/**
 * @typedef {{ audience: 'designer' | 'partner' | 'institution' | 'other', name: string, contact: string, message: string }} ContactFields
 */

/**
 * @param {unknown} body
 * @returns {{ ok: true, fields: ContactFields } | { ok: false, error: string }}
 */
export function validateContact(body) {
  const raw = body && typeof body === 'object' ? /** @type {Record<string, unknown>} */ (body) : {};
  /** @type {Record<string, string>} */
  const out = {};

  const audienceRaw = typeof raw.audience === 'string' ? raw.audience.trim() : '';
  const audience = audienceRaw === '' ? 'other' : audienceRaw;
  if (!Object.hasOwn(AUDIENCE_LABELS, audience)) return { ok: false, error: `Please choose: ${LABELS.audience}` };
  out.audience = audience;

  for (const [key, min, max] of RULES) {
    const value = typeof raw[key] === 'string' ? raw[key].trim() : '';
    const label = LABELS[key];
    if (value.length < min) {
      return { ok: false, error: min > 1 ? `Please enter a valid ${label}.` : `Please fill in: ${label}` };
    }
    if (value.length > max) return { ok: false, error: `Please keep "${label}" under ${max} characters.` };
    out[key] = value;
  }
  return { ok: true, fields: /** @type {ContactFields} */ (out) };
}

/**
 * @param {string | null | undefined} origin
 * @param {string} host
 */
export function sameOrigin(origin, host) {
  if (!origin) return true; // Non-browser clients send no Origin; Turnstile still gates them.
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// 6 lowercase base-36 characters from a cryptographic source.
function randomId() {
  return Array.from(randomBytes(6), (b) => (b % 36).toString(36)).join('');
}

/**
 * @typedef {{
 *   verify: (token?: string, ip?: string) => Promise<boolean>,
 *   allow: (ip: string) => boolean,
 *   send: (e: import('./alert.js').BrevoEmail) => Promise<{ delivered: boolean }>,
 *   store: (c: import('./brevo.js').BrevoContact) => Promise<boolean>,
 *   listIds: { enquiries: number, unsent: number },
 *   warnTo: string,
 *   testTo?: string,
 *   testTag?: string,
 *   fallbackSend?: (e: import('./alert.js').BrevoEmail) => Promise<{ delivered: boolean, error?: string }>,
 *   fallbackTo?: string,
 * }} ContactDeps
 */

/**
 * @param {{ host: string, origin?: string | null, ip?: string, body: unknown }} input
 * @param {ContactDeps} deps
 * @returns {Promise<{ status: 200 | 400 | 403 | 429 | 502, body: { ok: boolean, delivered?: boolean, provider?: string, error?: string } }>}
 */
export async function handleContact(input, deps) {
  if (!sameOrigin(input.origin, input.host)) {
    return { status: 403, body: { ok: false, error: MESSAGES.forbidden } };
  }

  const raw = input.body && typeof input.body === 'object' ? /** @type {Record<string, unknown>} */ (input.body) : {};

  // Honeypot: a bot filled the hidden field. Pretend it worked.
  if (typeof raw['bot-field'] === 'string' && raw['bot-field'].trim() !== '') {
    return { status: 200, body: { ok: true } };
  }

  const token = typeof raw.turnstileToken === 'string' ? raw.turnstileToken : undefined;
  if (!(await deps.verify(token, input.ip))) {
    return { status: 400, body: { ok: false, error: MESSAGES.turnstile } };
  }

  if (!deps.allow(input.ip || 'unknown')) {
    return { status: 429, body: { ok: false, error: MESSAGES.spam } };
  }

  const v = validateContact(raw);
  if (!v.ok) return { status: 400, body: { ok: false, error: v.error } };
  const f = v.fields;
  const audienceLabel = AUDIENCE_LABELS[f.audience];

  const site = getFormSite(input.host);
  const isTest = Boolean(deps.testTo);
  const fields = [
    { label: LABELS.audience, value: audienceLabel },
    { label: LABELS.name, value: f.name },
    { label: LABELS.contact, value: f.contact },
    { label: LABELS.message, value: f.message },
  ];

  const subjectKind = AUDIENCE_SUBJECT[f.audience];
  const alert = buildAlertEmail({
    site,
    formName: subjectKind ? `${subjectKind} enquiry` : 'enquiry',
    visitorName: f.name,
    fields,
    replyTo: isEmail(f.contact) ? f.contact : undefined,
    to: deps.testTo ?? site.to,
    tag: deps.testTag,
  });

  // --- Send: try primary (Brevo), then fall back to Resend → dshrkinternational@proton.me ---
  let delivered = false;
  let provider = 'none';
  let primaryError = null;

  const primary = await deps.send(alert);
  if (primary.delivered) {
    delivered = true;
    provider = 'brevo';
  } else {
    primaryError = primary.error || 'unknown';
    if (deps.fallbackSend) {
      // Re-target to the fallback receiver for the Resend path
      const fallbackAlert = /** @type {import('./alert.js').BrevoEmail} */ (JSON.parse(JSON.stringify(alert)));
      fallbackAlert.to = [{ email: deps.testTo ?? deps.fallbackTo ?? 'dshrkinternational@proton.me' }];
      const fb = await deps.fallbackSend(fallbackAlert);
      if (fb.delivered) {
        delivered = true;
        provider = 'resend';
      } else {
        primaryError = primaryError + ' | resend: ' + (fb.error || 'unknown');
      }
    }
  }

  const now = new Date();
  // One contact per enquiry, keyed only by ext_id. The visitor's email or number is the
  // CONTACT attribute, never the identifier, so nobody can overwrite another contact.
  // Attribute names reuse ones the Brevo account already has (from the production-site form):
  // PATH holds the audience and MAKING holds the message, so no new attributes are needed.
  const stored = await deps.store({
    extId: `dsi-${now.toISOString()}-${randomId()}`,
    attributes: {
      SITE: site.domain,
      FORM_NAME: 'company-contact',
      // Brevo date attributes take YYYY-MM-DD; the full time is in the ext_id.
      SUBMITTED_AT: now.toISOString().slice(0, 10),
      FIRSTNAME: f.name,
      PATH: audienceLabel,
      MAKING: f.message,
      CONTACT: f.contact,
      DELIVERED: delivered,
      IS_TEST: isTest,
    },
    listIds: delivered ? [deps.listIds.enquiries] : [deps.listIds.enquiries, deps.listIds.unsent],
  });

  if (!delivered) {
    const warn = buildWarningEmail({ site, fields, to: deps.testTo ?? deps.warnTo, tag: deps.testTag });
    // Try the fallback for the warning email too, so the team still hears about it.
    const warnPrimary = await deps.send(warn);
    if (!warnPrimary.delivered && deps.fallbackSend) {
      const warnFb = /** @type {import('./alert.js').BrevoEmail} */ (JSON.parse(JSON.stringify(warn)));
      warnFb.to = [{ email: deps.testTo ?? deps.fallbackTo ?? 'dshrkinternational@proton.me' }];
      await deps.fallbackSend(warnFb);
    }
  }

  if (delivered || stored) {
    return { status: 200, body: { ok: true, delivered, provider } };
  }
  return { status: 502, body: { ok: false, error: MESSAGES.total } };
}
