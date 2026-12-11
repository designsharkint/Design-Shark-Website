import { saveBrevoContact, sendBrevoEmail } from './_lib/forms/brevo.js';
import { sendResendEmail } from './_lib/forms/resend.js';
import { handleContact } from './_lib/forms/handle.js';
import { clientIp } from './_lib/forms/ip.js';
import { createRateLimiter } from './_lib/forms/rate-limit.js';
import { WARN_TO, RESEND_FROM, getFormSite } from './_lib/forms/site.js';
import { verifyTurnstile } from './_lib/forms/turnstile.js';

// 5 enquiries per IP per hour, per instance. The durable layer is a Vercel Firewall rule.
const allow = createRateLimiter(5, 3_600_000);

const JSON_HEADERS = { 'content-type': 'application/json', 'cache-control': 'no-store' };

/** @param {string | undefined} value */
function listId(value) {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : 0;
}

/** @param {Request} request */
async function readBody(request) {
  const type = request.headers.get('content-type') ?? '';
  try {
    if (type.includes('application/x-www-form-urlencoded')) {
      return Object.fromEntries(new URLSearchParams(await request.text()));
    }
    return await request.json();
  } catch {
    return {};
  }
}

/** The public Turnstile site key, so the static page needs no build step. */
export async function GET() {
  return new Response(JSON.stringify({ siteKey: process.env.TURNSTILE_SITE_KEY ?? null }), { status: 200, headers: JSON_HEADERS });
}

/** @param {Request} request */
export async function POST(request) {
  const env = process.env;
  const apiKey = env.BREVO_API_KEY;
  const resendKey = env.RESEND_API_KEY;
  const site = getFormSite(request.headers.get('host') ?? '');

  const result = await handleContact(
    {
      host: request.headers.get('host') ?? '',
      origin: request.headers.get('origin'),
      ip: clientIp(request.headers),
      body: await readBody(request),
    },
    {
      verify: (token, ip) => verifyTurnstile(token, env.TURNSTILE_SECRET_KEY, ip),
      allow,
      send: (email) => sendBrevoEmail(email, apiKey),
      // Resend fallback — used automatically when Brevo is unconfigured or fails.
      // Sends to dshrkinternational@proton.me (or RESEND_TO if set).
      fallbackSend: resendKey
        ? (email) => {
            // Rewrite the sender so Resend accepts it (must be a verified sender).
            const resendEmail = {
              ...email,
              sender: { name: email.sender.name, email: env.RESEND_FROM || RESEND_FROM },
            };
            return sendResendEmail(resendEmail, resendKey);
          }
        : undefined,
      fallbackTo: env.RESEND_TO || 'dshrkinternational@proton.me',
      store: (contact) => saveBrevoContact({ ...contact, listIds: contact.listIds.filter((id) => id > 0) }, apiKey),
      listIds: { enquiries: listId(env.BREVO_LIST_ENQUIRIES_ID), unsent: listId(env.BREVO_LIST_UNSENT_ID) },
      warnTo: WARN_TO,
      testTo: env.FORM_ALERT_TEST_TO || undefined,
      testTag: env.FORM_ALERT_TEST_TAG || undefined,
    },
  );
  // Silent: site.to is unused on the Resend path, but referenced for parity with the original site config.
  void site;
  return new Response(JSON.stringify(result.body), { status: result.status, headers: JSON_HEADERS });
}
