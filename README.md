# Melinda Sava – portfolio

Static personal site in English (`/`) and Swedish (`/sv/`), built with [Astro](https://astro.build) and hosted on GitHub Pages at https://mellyynda.github.io/portfolio/ (deployed by `.github/workflows/deploy.yml` on every push to `main`).

The previous version (React, 2021) lives on the `legacy-2021` branch and is still online at https://mellyynda-portfolio.surge.sh.

- All content lives in `src/data/content.ts` (one block per language).
- Themes: **Modern** (default, server-rendered as `data-theme="modern"` on `<html>`), **Retro** (no `data-theme`), **Easy to read** and, when enabled, **Custom (AI)**. The choice is saved in `localStorage` (`theme`) and applied before first paint by the script in `src/layouts/Base.astro`.
- SEO: per-language title/description, canonical + hreflang, Open Graph image, JSON-LD (`Person`, `ProfilePage`), `sitemap.xml`, `robots.txt`.
- GEO (AI answer engines): `public/llms.txt` summary, structured `Person` data, and AI crawlers allowed in `robots.txt`.

```sh
npm install
npm run dev      # local dev server
npm run build    # outputs dist/
```

When content changes, update `public/llms.txt` and the `lastmod` dates in `public/sitemap.xml` too.

## AI theme generator (optional)

Visitors can describe a look ("a calm ocean at dusk") and Claude picks a theme for the page. The Theme menu gets a **Generate a theme…** option and a fourth **Custom (AI)** theme.

- The Anthropic call runs in a Cloudflare Worker (`worker/`), never in the browser. The API key is a Worker secret.
- Claude returns design tokens only (colours, fonts from an allowlist, radius, shadow, background pattern), never CSS or HTML. The tokens are validated by `src/lib/themeTokens.ts` in the Worker and again in the browser, which also enforces WCAG AA contrast (adjusting or rejecting colours).
- The Worker limits CORS to `https://mellyynda.github.io` and localhost, caps prompt length and `max_tokens`, rate-limits per IP (burst limit plus an hourly limit) and has a global daily cap.
- The feature only appears when `PUBLIC_THEME_API_URL` is set at build time, so the site never shows a broken button.

### Run locally

```sh
cd worker && npm install
npm run dev:mock                                   # sample themes, no API key needed (http://localhost:8787/theme)
# or: cp .dev.vars.example .dev.vars, add your key, then npm run dev

# in the repo root, in another terminal
PUBLIC_THEME_API_URL=http://localhost:8787/theme npm run dev
```

In mock mode, a prompt containing `mock:incomplete` returns a theme with missing fields, so you can check that the Worker rejects it and the dialog shows an error. `npm test` in the repo root runs the token validation and contact form tests.

### First-visit teaser

About 2.5 seconds after the first page load, a small speech bubble under the Theme button invites visitors to try the generator (`src/components/AiTeaser.astro`). **Try it ✨** opens the generator directly. After the bubble is closed or used it never shows again (`localStorage` key `ai-teaser-seen`), and the Theme button keeps a small ✨ badge until the visitor generates a theme. It never shows to visitors who already have an AI theme, or when the generator is disabled.

**To edit the headlines**, change the `aiTeaser.headlines` list in `src/data/content.ts`, in both the `en` and `sv` blocks. Add or remove entries freely; one is picked at random on each visit. The button text and labels are next to it. To see the bubble again locally, run `localStorage.removeItem('ai-teaser-seen')` in the browser console and reload.

Clicking **Try it** sends an `ai-teaser-click` Umami event with the page language and the headline number only.

### Deploy the Worker

Needs a free Cloudflare account and an Anthropic API key.

```sh
cd worker
npx wrangler login
npx wrangler secret put ANTHROPIC_API_KEY          # paste the key when asked; it is never stored in the repo
npx wrangler deploy                                 # prints https://portfolio-theme.<subdomain>.workers.dev
```

The first deploy also creates the `RATE_KV` namespace for the rate limits. Limits, model and allowed origins are in `worker/wrangler.toml`.

Then enable it on the site: in GitHub, go to **Settings → Secrets and variables → Actions → Variables** and add `PUBLIC_THEME_API_URL` = `https://portfolio-theme.<subdomain>.workers.dev/theme`. The next deploy of `main` shows the feature. Delete the variable to hide it again.

**Set a spend limit:** in the [Anthropic Console](https://console.anthropic.com/settings/limits), set a low monthly spend limit for the workspace that owns the key (a few dollars is plenty for Claude Haiku), and consider a dedicated key for this Worker so you can revoke it on its own.

## Get in touch dialog

The **Get in touch** button opens a dialog (`src/components/ContactDialog.astro`) instead of a `mailto:` link. It has a short form (name, email, message), a **Copy email** button and a LinkedIn link. Without JavaScript the button jumps to the Contact section.

- The form posts to `POST /contact` on the same Worker (`worker/src/contact.ts`), which emails the message to you through [Resend](https://resend.com) (free tier). The visitor's address is set as **Reply-To**, so you can answer straight from your inbox.
- Spam protection: a hidden honeypot field, a minimum fill time, the same origin check as `/theme`, and separate rate limits (burst 3/min per IP, `CONTACT_HOURLY_LIMIT_PER_IP`, `CONTACT_DAILY_LIMIT_GLOBAL`). Bots that trip the honeypot get a fake success.
- Fields are validated and length-capped by `src/lib/contact.ts` in the browser and again in the Worker. Newlines are stripped from the name and email so nothing can be injected into email headers.
- Messages aren't stored anywhere except your inbox. A `contact-sent` Umami event is sent with the page language only.
- The form appears when `PUBLIC_CONTACT_API_URL` is set, or when `PUBLIC_THEME_API_URL` ends in `/theme` (the contact URL is derived from it). Otherwise the dialog shows only Copy email and LinkedIn.
- Strings are in `contactDialog` in `src/data/content.ts` (EN and SV). The recipient is `CONTACT_TO` in `worker/wrangler.toml`.

### Run locally

```sh
cd worker && npm run dev:mock                      # no email is sent; the Worker logs instead
# in the repo root, in another terminal
PUBLIC_THEME_API_URL=http://localhost:8787/theme npm run dev
```

In mock mode, a message containing `mock:fail` returns an error and `mock:rate` returns "too many requests", so you can check both states. The burst limit (3 sends a minute) also applies locally.

### Set up Resend

1. Create a free account at [resend.com](https://resend.com/signup) **with the address in `CONTACT_TO`** (`melinda.sava.td@gmail.com`). Without your own domain, Resend's test sender `onboarding@resend.dev` can only deliver to the account owner's address.
2. **API Keys → Create API Key**, permission **Sending access**. Copy the key (starts with `re_`).
3. Store it as a Worker secret and redeploy:

   ```sh
   cd worker
   npx wrangler secret put RESEND_API_KEY           # paste the key when asked; never commit it
   npx wrangler deploy
   ```

4. Nothing to change on GitHub if `PUBLIC_THEME_API_URL` is already set. Otherwise add the repository variable `PUBLIC_CONTACT_API_URL` = `https://portfolio-theme.<subdomain>.workers.dev/contact`.
5. Send yourself a test message from the live site and check your inbox (and the spam folder the first time).

To test real delivery locally, put `RESEND_API_KEY=re_...` in `worker/.dev.vars` and run `npm run dev` instead of `dev:mock`.

If you later get your own domain, verify it in Resend and set `CONTACT_FROM` (for example `Portfolio <hello@yourdomain.se>`) as a Worker var.

## Analytics (optional)

Page views and the `theme-generated` and `contact-sent` events are tracked with [Umami Cloud](https://umami.is) (free Hobby plan). Umami sets no cookies, stores nothing on the visitor’s device and collects no personal data, so no consent banner is needed. The footer says so in both languages.

- The script loads (`defer`) only in production builds when `PUBLIC_UMAMI_WEBSITE_ID` is set, and only reports from `mellyynda.github.io`. Without the variable nothing loads and the footer keeps saying "no tracking". `npm run dev` never tracks.
- `theme-generated` is sent after a theme is generated and applied, with the theme name and page language only. The visitor's prompt is never sent (see `src/lib/analytics.ts`).
- `contact-sent` is sent after a contact message is delivered, with the page language only. Names, emails and messages are never sent.

### Set up

1. Create a free account at [cloud.umami.is](https://cloud.umami.is/signup).
2. **Settings → Websites → Add website**: name `Portfolio`, domain `mellyynda.github.io`. Open the website's **Edit** page and copy the **Website ID** (a UUID).
3. In GitHub, go to **Settings → Secrets and variables → Actions → Variables** and add `PUBLIC_UMAMI_WEBSITE_ID` = the website ID. The next deploy of `main` turns it on. Delete the variable to turn it off.

Stats appear in the Umami dashboard under **Overview** (page views, `/portfolio/` vs `/portfolio/sv/`) and **Events** (`theme-generated`, with theme name and language as properties).

To test locally against a real or dummy ID (reports from localhost only when you override the domain):

```sh
PUBLIC_UMAMI_WEBSITE_ID=<id> PUBLIC_UMAMI_DOMAINS=localhost npm run build && npm run preview
```

`PUBLIC_UMAMI_SCRIPT_URL` overrides the script URL (default `https://cloud.umami.is/script.js`), for example for a self-hosted Umami.
