/** @typedef {{ name: string, domain: string, to: string }} FormSite */

const SITE_NAME = 'Design Shark International';
const SITE_DOMAIN = 'designsharkinternational.com';
// The primary alert recipient (Brevo path). It is never read from the request.
const SITE_TO = 'sallybawa@gmail.com';

// Fallback receiver used by the Resend path when Brevo is unavailable
// or when RESEND_API_KEY is set but BREVO_API_KEY is not. Requested by the client.
const FALLBACK_TO = 'dshrkinternational@proton.me';

export const SENDER_EMAIL = 'mailer@clientsender.inventrium.net';
export const SENDER_NAME = 'Design Shark International Website';
export const WARN_TO = 'support@inventrium.net';
export const PUBLIC_EMAIL = 'info@designsharkinternational.com';

// Optional Resend sender. On the free Resend plan, you must use the email you
// signed up with until your domain is verified. So we default FALLBACK_TO for both.
export const RESEND_FROM = process.env.RESEND_FROM || FALLBACK_TO;

/**
 * @param {string} host
 * @returns {FormSite}
 */
export function getFormSite(host) {
  const bare = String(host || '').trim().toLowerCase().replace(/:\d+$/, '');
  const domain = bare === SITE_DOMAIN || bare === `www.${SITE_DOMAIN}` ? SITE_DOMAIN : bare || SITE_DOMAIN;
  return { name: SITE_NAME, domain, to: SITE_TO };
}
