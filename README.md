[![MatchApp Ai](share-preview-2026.jpg)](https://matchapp.tv/)

# MatchApp Ai

[![Pages](https://github.com/jonasdesouzajr-maker/matchapp.tv/actions/workflows/pages-deploy.yml/badge.svg?branch=main)](https://github.com/jonasdesouzajr-maker/matchapp.tv/actions/workflows/pages-deploy.yml) [![CodeQL](https://github.com/jonasdesouzajr-maker/matchapp.tv/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/jonasdesouzajr-maker/matchapp.tv/actions/workflows/codeql.yml)

[Meet Jonas Junior](https://matchapp.tv/founder/) · [Choose a film together](https://matchapp.tv/together.html) · [Report a security concern](.github/SECURITY.md)

## Local checks

Use Node.js 24 and run `npm ci`, `npm run build`, `npm test` and `npm run audit:site` from the repository root. Check the resulting diff before committing. For a content release, update the sitemap with `node tools/update-sitemap.js` before running the audits. Read [the repository guide](AGENTS.md) for the rules that protect matching, advertising and localized pages.

MatchApp is an AI entertainment concierge for finding movies, series, K-dramas, anime, novelas, micro-dramas, podcasts, music and other supported entertainment based on a user's explicit mood and criteria.

The production site is **https://matchapp.tv**. The legacy `matchapp.cc` domain is retained only for migration/redirect purposes.

**Try MatchApp Ai:** [open the live discovery app](https://matchapp.tv/?utm_source=github&utm_medium=referral&utm_campaign=repo_readme) · [plan a movie night](https://matchapp.tv/watch-night/?utm_source=github&utm_medium=referral&utm_campaign=repo_readme) · [search where to watch](https://matchapp.tv/where-to-watch/?utm_source=github&utm_medium=referral&utm_campaign=repo_readme) · [RSS picks](https://matchapp.tv/feed.xml)

## ✨ Core Features

* **Exact matching:** explicit user-selected criteria remain requirements; the matcher never silently swaps them for unrelated content.
* **Never-dead-end recovery:** duplicate/history pressure is recovered without violating explicit criteria; Kids Mode keeps hard age and safety boundaries.
* **AI Concierge:** Ask AI shares the included daily allowance with Matches, while paid Ask AI credits and Extra Matches remain separate top-ups.
* **Current included daily allowance:** Guest **3**, Registered **5**, VIP **10**, Business **50**.
* **Where to Watch:** verified title identity and regional provider/cinema information are used when available, with safe fallbacks when availability is unknown.
* **Kids Mode:** curated independent Kids catalog with conservative safety rules and age-band enforcement.
* **Match Together / Friends:** private collaborative matching flows for registered users.
* **Authentication and entitlements:** Supabase Auth/Postgres enforce account state, quota and paid entitlements server-side for signed-in users.
* **Payments:** Stripe checkout/webhook fulfillment only grants entitlements after verified payment confirmation.
* **Monetization:** Eligible browser pages use consent-aware Adsterra placements. See [the advertising contract](ADSENSE_LOCK.md) for publisher exclusions and the legacy AdSense anchors.

## 🛠️ Tech Stack

* **Frontend:** Vanilla HTML, CSS and JavaScript.
* **Backend/Auth:** Supabase (Postgres, Auth and Edge Functions).
* **Production hosting:** GitHub Pages behind Cloudflare. The [Pages deployment workflow](.github/workflows/pages-deploy.yml) publishes and verifies production.
* **Payments:** Stripe.
* **Entertainment metadata:** TMDB and reviewed MatchApp catalog data.

## 🚀 Quota / Top-up Model

1. Included AI actions are consumed first: **3 Guest / 5 Registered / 10 VIP / 50 Business per day**.
2. An included AI action may be one Match or one Ask AI request.
3. Once the included allowance is exhausted, **Extra Matches** extend Matches only.
4. **Ask AI credits** extend Ask AI only.
5. Share rewards can grant bonus Matches under the server-enforced reward limits.
6. Signed-in quota enforcement is server-side; anonymous usage is necessarily browser-local because there is no authenticated identity to meter.

## 📱 Android

The `android-studio/` project contains the website's legacy WebView shells:

* `:app` → standard MatchApp experience.
* `:kidsapp` → Kids-only experience.

Both render the live production site. The current native Android and Android TV app is distributed through [Google Play](https://play.google.com/store/apps/details?id=com.jonas.papercup).

The [MatchApp Ai companion](https://github.com/jonasdesouzajr-maker/matchapp-ai) is maintained in its own repository.
