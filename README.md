[![Two viewers share a remote as the sun sets over Rio de Janeiro](docs/images/movie-night-rio.webp)](https://matchapp.tv/together.html)

# MatchApp Ai

**What can we both watch tonight?** One person wants a comedy. The other has a streaming subscription and an age limit in mind. Match Together checks each title against both sets of choices, then shows the same pick on both screens.

[Try Match Together](https://matchapp.tv/together.html) · [Explore solo](https://matchapp.tv/) · [Guia em português](docs/match-together.pt-BR.md) · [Android & TV](https://play.google.com/store/apps/details?id=com.jonas.papercup)

[![Website validation](https://github.com/jonasdesouzajr-maker/matchapp.tv/actions/workflows/site-validation.yml/badge.svg?branch=main)](https://github.com/jonasdesouzajr-maker/matchapp.tv/actions/workflows/site-validation.yml) [![Pages](https://github.com/jonasdesouzajr-maker/matchapp.tv/actions/workflows/pages-deploy.yml/badge.svg?branch=main)](https://github.com/jonasdesouzajr-maker/matchapp.tv/actions/workflows/pages-deploy.yml) [![CodeQL](https://github.com/jonasdesouzajr-maker/matchapp.tv/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/jonasdesouzajr-maker/matchapp.tv/actions/workflows/codeql.yml)

## Follow one recommendation

The most important line in [the classic session resolver](together.js) is the call to `participants.every(…)`. A title can enter the shortlist only if it fits **each person**. A disagreement in the summary of shared preferences never cancels an individual requirement.

| Step | What happens | Read the code |
| --- | --- | --- |
| 1 · Collect | A signed-in host creates a session and shares its link. The guest submits a second set of preferences. | [Session UI](together.html) · [Session logic](together.js) |
| 2 · Filter | The browser checks each candidate against each viewer’s choices, regional availability and exclusions. | [Matching policy](matching-policy.js) |
| 3 · Rank | The ranker can select an ID from a shortlist of up to 20. If there’s no usable ranking, the browser can still use an eligible candidate. | [AI ranking](match-ai-rank.js) |
| 4 · Agree | The host verifies the title and reserves it. The first result saved for the session wins. Both devices read that result. | [Resolution and polling](together.js) · [Database migrations](supabase/migrations) |

**What if nothing fits?** The classic flow asks the viewers to change their choices. A request for a fresh title can also lose a race to another session. [The regression tests](tests/together-matching-reliability-20261018.test.cjs) show why a losing session must never display a speculative pick.

## Run the same checks

Use Node.js 24 and npm. From a clean checkout, run the focused test first. It uses local catalog fixtures and simulated sessions.

```sh
npm ci --ignore-scripts
node --test tests/together-matching-reliability-20261018.test.cjs
```

For the full website checks, run the following commands. The build synchronizes social preview references, so review the final diff.

```sh
npm run build
npm test
npm run audit:site
node tools/check-content-rotation.js
git diff --stat
```

## Where the pieces live

| Area | Entry points |
| --- | --- |
| Find something to watch | [Home](index.html) · [Discovery](discover.js) · [Title details](title-experience.js) · [Where to watch](https://matchapp.tv/where-to-watch/) |
| Talk with Jonas | [Browser assistant](jonas/jonas.js) · [Speech](supabase/functions/jonas-speech) · [Discovery](discover.html) |
| Accounts and billing | [Supabase functions](supabase/functions) · [Schema history](supabase/migrations) · [Activity sync](activity-cloud-bridge.js) |
| Kids and family | [Kids experience](kids/) · [Age and source checks](tests/kids-source-rated.test.cjs) |
| Publish the website | [Validation](.github/workflows/site-validation.yml) · [Staging](tools/stage-pages.cjs) · [GitHub Pages](.github/workflows/pages-deploy.yml) · [Live checks](.github/workflows/release-smoke.yml) |

The public site uses HTML, CSS and JavaScript, with Supabase for authentication, Postgres and server functions. Public URLs follow the checkout’s directory structure. GitHub Pages serves [matchapp.tv](https://matchapp.tv/) behind Cloudflare. The deployment writes its [commit ID](https://matchapp.tv/deployment-sha.txt) before the live checks run.

The [separate companion](https://github.com/jonasdesouzajr-maker/matchapp-ai) has a React web app and a local Python version. Both demonstrate Jonas and Aureya with curated replies. The browser assistant above is part of this site. The [older WebView projects](android-studio/) are retained for compatibility. The current native Android and TV source is private.

[Jonas Junior · Rio de Janeiro](https://matchapp.tv/founder/) · [Development guide](AGENTS.md) · [Advertising rules](ADSENSE_LOCK.md) · [Report a security concern privately](.github/SECURITY.md)
