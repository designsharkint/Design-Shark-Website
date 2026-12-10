/** @typedef {{ name: string, domain: string, to: string }} FormSite */

const SITE_NAME = 'Design Shark International';
const SITE_DOMAIN = 'designsharknigeria.com';
// The alert recipient is a constant. It is never read from the request.
const SITE_TO = 'sallybawa@gmail.com';

export const SENDER_EMAIL = 'mailer@clientsender.inventrium.net';
export const SENDER_NAME = 'Design Shark International Website';
export const WARN_TO = 'support@inventrium.net';

/**
 * @param {string} host
 * @returns {FormSite}
 */
export function getFormSite(host) {
  const bare = String(host || '').trim().toLowerCase().replace(/:\d+$/, '');
  const domain = bare === SITE_DOMAIN || bare === `www.${SITE_DOMAIN}` ? SITE_DOMAIN : bare || SITE_DOMAIN;
  return { name: SITE_NAME, domain, to: SITE_TO };
}
