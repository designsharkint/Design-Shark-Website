import { randomBytes } from 'node:crypto';
import { buildAlertEmail, buildWarningEmail, isEmail } from './alert.js';
import { getFormSite } from './site.js';

export const MESSAGES = {
  turnstile: 'Please complete the check and try again.',
  spam: 'Please try again later.',
  total: "Sorry, we couldn't send your message. Please email us at sallybawa@gmail.com.",
  forbidden: 'Forbidden.',
};

export const PATH_LABELS = {
  founding: 'Founding slot',
  sample: 'Sample sprint',
  batch: 'Batch production',
};

export const LABELS = {
  path: 'What do you need?',
  making: 'What are you making?',
  pieces: 'How many pieces?',
  deadline: 'When do you need it?',
  fabric: 'Fabric',
  name: 'Name',
  location: 'Location',
  contact: 'Email or WhatsApp',
};

/** [field, min, max] in form order. min 0 means optional. */
const RULES = [
  ['making', 1, 200],
  ['pieces', 1, 50],
  ['deadline', 0, 100],
  ['fabric', 0, 100],
  ['name', 1, 120],
  ['location', 1, 120],
  ['contact', 3, 254],
];

/**
 * @typedef {{ path: 'founding' | 'sample' | 'batch', making: string, pieces: string, deadline: string, fabric: string, name: string, location: string, contact: string }} ApplyFields
 */

/**
 * @param {unknown} body
 * @returns {{ ok: true, fields: ApplyFields } | { ok: false, error: string }}
 */
export function validateApply(body) {
  const raw = body && typeof body === 'object' ? /** @type {Record<string, unknown>} */ (body) : {};
  /** @type {Record<string, string>} */
  const out = {};

  const pathRaw = typeof raw.path === 'string' ? raw.path.trim() : '';
  const path = pathRaw === '' ? 'founding' : pathRaw;
  if (!Object.hasOwn(PATH_LABELS, path)) return { ok: false, error: `Please choose: ${LABELS.path}` };
  out.path = path;

  for (const [key, min, max] of RULES) {
    const value = typeof raw[key] === 'string' ? raw[key].trim() : '';
    const label = LABELS[key];
    if (value.length < min) {
      return { ok: false, error: min > 1 ? `Please enter a valid ${label}.` : `Please fill in: ${label}` };
    }
    if (value.length > max) return { ok: false, error: `Please keep "${label}" under ${max} characters.` };
    out[key] = value;
  }
  return { ok: true, fields: /** @type {ApplyFields} */ (out) };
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
 * }} ApplyDeps
 */

/**
 * @param {{ host: string, origin?: string | null, ip?: string, body: unknown }} input
 * @param {ApplyDeps} deps
 * @returns {Promise<{ status: 200 | 400 | 403 | 429 | 502, body: { ok: boolean, delivered?: boolean, error?: string } }>}
 */
export async function handleApply(input, deps) {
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

  const v = validateApply(raw);
  if (!v.ok) return { status: 400, body: { ok: false, error: v.error } };
  const f = v.fields;
  const pathLabel = PATH_LABELS[f.path];

  const site = getFormSite(input.host);
  const isTest = Boolean(deps.testTo);
  const fields = [
    { label: LABELS.path, value: pathLabel },
    { label: LABELS.making, value: f.making },
    { label: LABELS.pieces, value: f.pieces },
    { label: LABELS.deadline, value: f.deadline || 'Not given' },
    { label: LABELS.fabric, value: f.fabric || 'Not given' },
    { label: LABELS.name, value: f.name },
    { label: LABELS.location, value: f.location },
    { label: LABELS.contact, value: f.contact },
  ];

  const alert = buildAlertEmail({
    site,
    formName: 'design brief',
    visitorName: f.name,
    fields,
    replyTo: isEmail(f.contact) ? f.contact : undefined,
    to: deps.testTo ?? site.to,
    tag: deps.testTag,
  });
  const { delivered } = await deps.send(alert);

  const now = new Date();
  // One contact per brief, keyed only by ext_id. The visitor's email or number is the
  // CONTACT attribute, never the identifier, so nobody can overwrite another contact.
  const stored = await deps.store({
    extId: `ds-${now.toISOString()}-${randomId()}`,
    attributes: {
      SITE: site.domain,
      FORM_NAME: 'apply-page',
      // Brevo date attributes take YYYY-MM-DD; the full time is in the ext_id.
      SUBMITTED_AT: now.toISOString().slice(0, 10),
      FIRSTNAME: f.name,
      PATH: pathLabel,
      MAKING: f.making,
      PIECES: f.pieces,
      DEADLINE: f.deadline,
      FABRIC: f.fabric,
      LOCATION: f.location,
      CONTACT: f.contact,
      DELIVERED: delivered,
      IS_TEST: isTest,
    },
    listIds: delivered ? [deps.listIds.enquiries] : [deps.listIds.enquiries, deps.listIds.unsent],
  });

  if (!delivered) {
    await deps.send(buildWarningEmail({ site, fields, to: deps.testTo ?? deps.warnTo, tag: deps.testTag }));
  }

  if (delivered || stored) return { status: 200, body: { ok: true, delivered } };
  return { status: 502, body: { ok: false, error: MESSAGES.total } };
}
