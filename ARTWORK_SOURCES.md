# Artwork accuracy and recovery

- AHS 13: the official Disney Latin America season 13 press-kit poster, verified September 13, 2026. Source: https://prensa.disneylatino.com/press-kit/american-horror-story-13 and its Disney-hosted Lumiere PNG. The spotlight no longer replaces season artwork with general-series imagery.
- Kids: first lookup is the secure TMDB proxy with exact title, original year and content type checks. `kids/artwork.json` is a reviewed-identity backup from TMDB, TVMaze or Apple artwork. `tools/update-kids-artwork.js` records the provider. Unmatched works retain their original, deterministic title-specific local SVG; no unrelated poster is substituted.
- General matching: retain the title/year/type checks for TMDB, iTunes and TVMaze. Ambiguous high-risk titles keep their conservative original cover rather than borrowing another title’s image. Original fallback illustrations classify both the title and synopsis.

The layout scales to an 8K screen; this does not imply that a provider’s poster source has an 8K native resolution.

## Original artwork — 2026-09-14

Generated with the built-in image generator, then exported as progressive JPEGs without changing the art. These are original editorial illustrations, not official posters or confirmed actor likenesses.

- `marido-bilionario-original.jpg`: Brazilian romance about a wife discovering her husband’s hidden billionaire identity. Prompt: cinematic portrait 2:3; original fictional Brazilian adult wife in emerald dress with wedding ring, husband in midnight suit, São Paulo penthouse skyline, hidden identity and tenderness, emerald/gold; readable Portuguese title “A Vida Secreta do Meu MARIDO BILIONÁRIO”; MatchApp.tv original-art credit; no real actors, studio logos, nudity or invented dates.
- `asian-games-2026.jpg`: portrait editorial sports festival illustration, anonymous athletes, Nagoya castle and stadium, indigo/red/gold, title Asian Games Aichi–Nagoya 2026, dates 19 September–4 October 2026, original-art credit. Official dates/broadcast source: https://oca.asia/news/6751-tbs-television-comes-on-board-as-official-broadcaster-for-aichi-nagoya-2026-asian-games.html
- `azerbaijan-gp-2026.jpg`: portrait editorial fictional logo-free racing car at Baku’s old-town walls and Flame Towers, teal/amber/graphite, title Azerbaijan Grand Prix 2026, dates 24–26 September, original-art credit. Official race schedule: https://www.formula1.com/en/racing/2026/azerbaijan
- `worlds-2026.jpg`: portrait editorial esports arena with an original abstract trophy and New York skyline, cobalt/magenta/silver; title League of Legends Worlds 2026, dates 15 October–14 November, original-art credit. Official calendar: https://lolesports.com/en-GB/leagues/worlds ; organizer news: https://lolesports.com/en-US/news/season-start-2026-lol-esports

Event poster prompts requested detailed original art, high contrast, safe text margins, no mockup border, no organizer logos, real performers or invented streaming claims. Official organizer artwork links are available from the source pages; MatchApp uses these original local posters for reliable, title-specific display.

### Branded poster background and Roku collection

The decorative collage uses eight individually verified TMDB poster records, with a small MatchApp badge placed in a corner through CSS. Original poster text is not overprinted. The collage is omitted from Kids pages. Offline original covers are only used if a verified poster cannot load. TMDB metadata is used through the secure Supabase proxy; MatchApp is not endorsed or certified by TMDB.

The Roku collection links to official Roku or producer viewing guides. The live Rich Eisen Show was deliberately excluded because its current official destination has moved to ESPN/Disney+. Regional access is documented from [Roku Support](https://support.roku.com/en-gb/article/get-the-roku-channel). The layout reference was the public Globoplay login flow; MatchApp artwork, branding, spacing, animation and themes are its own.

### TMDB attribution mark

The adult About page uses the unmodified **Alt short (blue)** SVG from [TMDB’s official logo catalogue](https://www.themoviedb.org/about/logos-attribution). Its [source SVG](https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg) has SHA-256 `8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c`. This records the credit asset’s provenance. TMDB publishes its [separate conditions for API, data and image use](https://developer.themoviedb.org/docs/faq).

### Tokyo International Film Festival guide

`assets/events/tokyo-film-festival-2026.svg` is an original MatchApp Ai typographic cover with a fictional skyline and abstract projector beams. The browser card, guide and link previews use its 1024 × 1536 JPEG export. The festival name, dates and city identify the event and come from the [festival’s outline](https://2026.tiff-jp.net/en/tiff/outline.html). The artwork was drawn specifically for this guide, independently of the organizer’s poster, logos and photographs.


## Browser rights remediation — 2026-11-05

The owner authorized replacing unverified third-party material. Browser news now renders the five original `assets/news/topics/*.svg` topic illustrations with localized Illustration labels instead of publisher photographs. Source URLs, frozen records and publication dates remain unchanged. Publisher photo URLs retained in passive data attributes are used only by the existing native presentation; they are not browser image sources. Archived news social previews use the owned MatchApp Ai preview, not publisher images. Future news templates enforce the same policy without running the paused refresh.

Browser decorative walls now use the eight existing original `covers/*.svg` designs documented above. Their dimensions, chunking, scroll behavior, Kids exclusion and share guard are preserved. Native wall source-art behavior is unchanged. This supersedes the earlier decorative-wall paragraph for web browsers only.

This remediation is NOT a site-wide commercial-license grant: matching still uses TMDB-derived metadata and selected title artwork; its separate commercial licensing remains unresolved. Do not claim that removing decorative and news imagery clears TMDB API usage, all title art, or every third-party media permission. Keep the publisher review hold in place.


## Vakinha campaign link — December 3, 2026

- Asset: `assets/brand/vakinha-official.svg`.
- Source: the inline Vakinha logo on the official campaign page, https://www.vakinha.com.br/vaquinha/pagar-servico-para-criar-aplicativos (campaign 6483115), retrieved December 3, 2026.
- The original SVG paths, colors and proportions are preserved. The asset identifies the platform hosting the owner-provided support campaign; it does not imply a partnership or endorsement.
- The browser Home support card links to the exact campaign URL supplied by the owner. It does not collect payments, alter account entitlements or replace the existing PayPal support flow.

## Browser Home Google Play badge — December 3, 2026

- Asset: `assets/brand/google-play-badge-en.png`, the unmodified 646 × 250 English badge from Google's official distribution URL: https://play.google.com/intl/en_us/badges/static/images/badges/en_badge_web_generic.png .
- Verified source and local asset SHA-256: `f72611e2df8e88204009fd896d05d5e8e83c77009c63943bbffa169559934849` (4,904 bytes).
- The persistent browser Home invitation uses the existing approved MatchApp icon and links to the verified listing https://play.google.com/store/apps/details?id=com.jonas.papercup . Its accessible download label follows the selected language; the official badge artwork remains unchanged.


## AHS13 editorial promotion — December 12, 2026

The static Home spotlight and `/featured/american-horror-story-13/` use the existing original `assets/news/topics/entertainment.svg` clapperboard/camera illustration, unchanged. Both presentations label it “Illustration · MatchApp Ai”; the existing illustration-label helper supplies the selected language. The image is a generic MatchApp editorial illustration, not official American Horror Story artwork. The Home hydration function requests this same original image instead of restoring the press-kit poster.

The article's social cards use the existing owner-approved 1200×630 `share-preview-2026.jpg`, with content-derived revision stamping through `tools/sync-social-previews.cjs`. The generic illustration is not assigned as `TVSeason.image` or as a studio logo. The pre-existing incorrect `productionCompany.logo` poster reference has been removed.

The official trailer/source links, selected-title catalog mappings and original poster files are unchanged. This targeted promotion cleanup does not establish rights to those separate catalog assets, provide TMDB commercial authorization, or identify Google's unreported copyright trigger.

The Android homepage strip also uses the unchanged [official Brazilian Portuguese Google Play badge](https://play.google.com/intl/pt-BR/badges/static/images/badges/pt-br_badge_web_generic.png) in `assets/brand/google-play-badge-pt-br.png`. The decorative `play-banner-popcorn.svg` is original to MatchApp Ai and does not modify either official badge or the existing app icon.
