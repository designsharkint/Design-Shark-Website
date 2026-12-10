const BREVO_EMAIL_URL = 'https://api.brevo.com/v3/smtp/email';
const BREVO_CONTACTS_URL = 'https://api.brevo.com/v3/contacts';
const TIMEOUT_MS = 10_000;

/**
 * One contact per submission, keyed only by a unique ext_id. The visitor's contact
 * (email or WhatsApp) is a plain attribute (CONTACT), never the contact's identifier,
 * and the call never updates an existing contact, so a visitor cannot overwrite
 * anyone else's record.
 * @typedef {{ extId: string, attributes: Record<string, string | number | boolean>, listIds: number[] }} BrevoContact
 */

/** @param {string} apiKey */
function headers(apiKey) {
  return { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' };
}

/**
 * Sends one transactional email. Never throws.
 * @param {import('./alert.js').BrevoEmail} email
 * @param {string | undefined} apiKey
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<{ delivered: boolean, error?: string }>}
 */
export async function sendBrevoEmail(email, apiKey, fetchImpl = fetch) {
  if (!apiKey) return { delivered: false, error: 'BREVO_API_KEY not set' };
  try {
    const res = await fetchImpl(BREVO_EMAIL_URL, {
      method: 'POST',
      headers: headers(apiKey),
      body: JSON.stringify(email),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return { delivered: true };
    return { delivered: false, error: `Brevo send failed with status ${res.status}` };
  } catch (err) {
    return { delivered: false, error: `Brevo send failed: ${err instanceof Error ? err.message : String(err)}` };
  }
}

/**
 * Creates one new Brevo contact as the stored copy. Never throws.
 * @param {BrevoContact} contact
 * @param {string | undefined} apiKey
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<boolean>}
 */
export async function saveBrevoContact(contact, apiKey, fetchImpl = fetch) {
  if (!apiKey) return false;
  const body = { ext_id: contact.extId, attributes: contact.attributes, listIds: contact.listIds };
  try {
    const res = await fetchImpl(BREVO_CONTACTS_URL, {
      method: 'POST',
      headers: headers(apiKey),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res.status === 201 || res.status === 204;
  } catch {
    return false;
  }
}
