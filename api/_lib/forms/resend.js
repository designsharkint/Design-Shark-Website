/**
 * Resend fallback email provider.
 * Used when Brevo is not configured or the Brevo call fails.
 * Sends to dshrkinternational@proton.me (the requested fallback receiver).
 *
 * Docs: https://resend.com/docs/api-reference/emails/send-email
 * API key env: RESEND_API_KEY
 * Receiver env: RESEND_TO (defaults to dshrkinternational@proton.me)
 * Sender env:   RESEND_FROM (must be a verified sender on your Resend account.
 *                On the free plan, you can only send to your own account email
 *                until your domain is verified. Use the same address as RESEND_TO
 *                to test, or verify designsharkinternational.com in Resend.)
 */

const RESEND_URL = 'https://api.resend.com/emails';
const TIMEOUT_MS = 10_000;

const DEFAULT_TO = 'dshrkinternational@proton.me';

/** @param {string} apiKey */
function headers(apiKey) {
  return { Authorization: 'Bearer ' + apiKey, 'content-type': 'application/json', accept: 'application/json' };
}

/**
 * Sends one transactional email via Resend. Never throws.
 * @param {import('./alert.js').BrevoEmail} email
 * @param {string | undefined} apiKey
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<{ delivered: boolean, error?: string }>}
 */
export async function sendResendEmail(email, apiKey, fetchImpl = fetch) {
  if (!apiKey) return { delivered: false, error: 'RESEND_API_KEY not set' };
  try {
    const res = await fetchImpl(RESEND_URL, {
      method: 'POST',
      headers: headers(apiKey),
      body: JSON.stringify({
        from: email.sender.email,
        to: email.to.map(function (t) { return t.email; }),
        reply_to: email.replyTo ? email.replyTo.email : undefined,
        subject: email.subject,
        html: email.htmlContent,
        text: email.textContent,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return { delivered: true };
    const body = await res.json().catch(function () { return {}; });
    return { delivered: false, error: 'Resend send failed with status ' + res.status + (body && body.message ? ': ' + body.message : '') };
  } catch (err) {
    return { delivered: false, error: 'Resend send failed: ' + (err instanceof Error ? err.message : String(err)) };
  }
}
