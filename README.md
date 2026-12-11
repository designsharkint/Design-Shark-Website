# Design Shark International: company site

Static overview site with GSAP/Lenis motion (design language adopted from concretemanagement.ch), an inline admin editor (Muyi10-inspired) and one Vercel function (`/api/contact`) for the enquiry form. This is the designsharknigeria.com site: small-batch production, Mezer and the company overview in one page.

## What is in this build

- **`index.html`** — the single page, in the concretemanagement.ch visual language, matching the production site: dark hero with masked headline and image ribbon, preloader, blurred header, rolling-text nav, fill-on-hover pills, ruled rows, image cards.
- **`assets/css/styles.css`** — design system (palette, type scale, components, admin mode styles).
- **`assets/js/main.js`** — all motion is GSAP (preloader, hero reveal, scroll reveals, ribbon, pill and nav hovers, mobile menu) with Lenis for smooth scrolling and anchor navigation, plus the contact form. There are no CSS transitions or keyframes.
- **`assets/js/admin.js`** — inline content editor. Open `?admin=1`, enter PIN (default `designshark`), toggle **Edit mode**, click any text to change it. Save to localStorage, export/import JSON, change PIN (double-click the "Admin" label).
- **`api/contact.js`** + **`api/_lib/forms/*`** — form handler. Cloudflare Turnstile + honeypot + same-origin + per-IP rate limit + Brevo (primary) with **Resend fallback to `dshrkinternational@proton.me`** when Brevo is missing or fails.
- **`scripts/dev.mjs`** — local dev server (no `vercel dev` needed). Serves the static site and routes `/api/contact` to the function.

## Form delivery chain

The form tries providers in order until one delivers:

1. **Brevo** (transactional email + Brevo contact list) — needs `BREVO_API_KEY`.
2. **Resend** — needs `RESEND_API_KEY`. Sends to `dshrkinternational@proton.me` (or `RESEND_TO`). The sender is `RESEND_FROM` (defaults to the same address; on the Resend free plan you must use the email you signed up with until your domain is verified).
3. If both fail, the visitor sees the public fallback message with a `mailto:` link.

The contact is always stored in Brevo when `BREVO_API_KEY` is set. If neither provider delivers, the contact is filed in the Brevo "Unsent enquiries" list and a warning email is sent to `support@inventrium.net`.

## Admin mode (Muyi10-inspired)

The site has no CMS, but you can edit every `[data-ed]` element inline:

1. Visit `https://yoursite.com/?admin=1` (or `#admin`).
2. Enter the PIN. Default is `designshark`. Change it from the admin bar: **double-click the "Admin" label**.
3. Click **Edit mode** (or press `Ctrl+Shift+E`).
4. Click any text with a dashed outline to edit it. Headings, paragraphs, list items, founder names, board roles — all editable.
5. **Save** (`Ctrl+Shift+S`) — writes to `localStorage` under `dsi-content-v1`.
6. **Export JSON** — download the current edits as `design-shark-content-YYYY-MM-DD.json`.
7. **Import JSON** — paste JSON or upload a file to merge edits.
8. **Clear all** — wipes localStorage and reloads.
9. **Lock** — signs out of admin mode for this tab.

Edits are stored locally in the browser, so this is a per-device editor. To publish edits site-wide, export the JSON and commit it to the repo, or wire `applySavedEdits()` to fetch from a hosted JSON file. The data structure is stable: every editable element gets a `data-ed-key` attribute (a CSS-path key) and its `innerHTML` is saved.

## Deploy (Vercel)

1. Push this folder as its own repo and import it in Vercel. No build step.
2. Add the environment variables from `.env.example` (Production and Preview). At minimum, set `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, and either `BREVO_API_KEY` or `RESEND_API_KEY`.
3. In Cloudflare > Turnstile, add this site's domains to the widget's hostnames (`designsharknigeria.com`, `www.designsharknigeria.com`, and your `*.vercel.app` preview host).
4. Add the domain in Vercel > Settings > Domains.
5. Add a Vercel Firewall rate-limit rule on `/api/contact` (the in-code limiter is per instance only).
6. Submit a test enquiry on the live site and confirm the alert email arrives (Brevo first, Resend as fallback to `dshrkinternational@proton.me`).

## Local

```sh
cp .env.example .env.local   # fill in
node scripts/dev.mjs         # http://localhost:4321
npm test
```

Open `http://localhost:4321/?admin=1` to test the admin editor.

## Brevo attributes this form writes

`SITE`, `FORM_NAME`, `SUBMITTED_AT` (date), `FIRSTNAME`, `PATH` (the audience), `MAKING` (the message), `CONTACT`, `DELIVERED` (boolean), `IS_TEST` (boolean). These are the same attributes the production-site form already uses, so on the same Brevo account nothing new needs creating. On a different account, create them first.

## Edit these before launch

- **Alert recipient (Brevo):** `SITE_TO` in `api/_lib/forms/site.js` (currently `sallybawa@gmail.com`).
- **Fallback recipient (Resend):** `FALLBACK_TO` in `api/_lib/forms/site.js` (currently `dshrkinternational@proton.me`).
- **Admin PIN:** change from the default `designshark` once unlocked (double-click "Admin" in the bar).
- **Logo:** loaded as an inline SVG in the nav. Replace the `<svg>` in `index.html` `.nav-logo-mark` with the real logo.
- **Images:** the factory and presentation sections use stylised SVG placeholders (`.ph`). Drop real photos into `assets/img/` and point the `<img src>` at them.


## Contact details on the page

Email: `info@designsharknigeria.com`. No phone number is shown; a floating WhatsApp button opens a chat with +2347034170518 (edit the `wa.me` link on `#wa` in `index.html`).

## Team photos

Place `wole-akande.jpg`, `sally-julcit-bawa.jpg` and `design-shark-fashion-designer-search-pos.jpg` in `assets/img/`. File names are case-sensitive on Vercel. If a team photo is missing, the page shows the person's initials instead of a broken image.
