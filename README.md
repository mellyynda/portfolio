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

In mock mode, a prompt containing `mock:incomplete` returns a theme with missing fields, so you can check that the Worker rejects it and the dialog shows an error. `npm test` in the repo root runs the token validation tests.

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

## Analytics (optional)

Page views and a `theme-generated` event are tracked with [Umami Cloud](https://umami.is) (free Hobby plan). Umami sets no cookies, stores nothing on the visitor’s device and collects no personal data, so no consent banner is needed. The footer says so in both languages.

- The script loads (`defer`) only in production builds when `PUBLIC_UMAMI_WEBSITE_ID` is set, and only reports from `mellyynda.github.io`. Without the variable nothing loads and the footer keeps saying "no tracking". `npm run dev` never tracks.
- `theme-generated` is sent after a theme is generated and applied, with the theme name and page language only. The visitor's prompt is never sent (see `src/lib/analytics.ts`).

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
