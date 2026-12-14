# December 2026 MatchApp Ai organic discovery

Data checked December 14. The most recent published [Netflix country file](https://www.netflix.com/tudum/top10/data/all-weeks-countries.tsv) at the check was the week ending December 6, 2026. Filter to that week and `weekly_rank=1`; group by `country_iso2`; compare Films and TV separately; use `season_title` for TV when populated. The 1,860 rows cover 93 markets with exactly 10 results per category. Of the 82 named markets in the website's service directory, 68 overlap and 14 do not. These are separate from Play availability. No substitute geography or all-service chart is implied.

## Content decisions

| Page or intent | Short phrase | Natural long-tail question | Evidence / limitation |
| --- | --- | --- | --- |
| Brazil | filmes e séries em alta | Qual foi o filme mais assistido na Netflix no Brasil em dezembro de 2026? | Netflix snapshot only; the article states the exact period. |
| Brazil | Rio 2 | Preciso ver Rio antes de Rio 2? | The two films occupied the first two slots in this Brazil snapshot. |
| US / English | Netflix movies by country | Which animated Mario movie comes first? | US weekly chart; not current local availability. |
| All | what to watch together / filme a dois | How do two people choose one movie from services they already have? | Existing Match Together browser flow; do not promise Android TV. |
| Existing planner | movie end time calculator / hora que o filme termina | What time will the movie end if I add a break? | Search Console Nov 15–Dec 12: US exact English phrase 4 clicks / 53 impressions. Do not rewrite the planner to chase a short-term ranking spike. |

Search Console compares 38 US clicks, 5 BR clicks, 0 PT clicks and 0 SG clicks over Nov 15–Dec 12 across the site. Query reporting is partial. Neither these counts nor a Netflix rank are market-wide search volume. This edition is deliberately two edited pages rather than a page per country, with crawlable country rows, reciprocal language links and honest period/scope labels.

## Android and Play copy, for review only

Use /android/ as the web bridge; no app binary, Play submission or listing change in this patch. Do not send listing updates for MatchApp Ai while the TV submission is pending. Later compare existing listing impressions, Install clicks and completed acquisitions separately.

- EN default: “Find a movie or series by mood and see where to watch in your country.”
- PT-BR default: “Ache filmes e séries pelo seu humor e veja onde assistir no Brasil.”
- EN Choose Together: “Find a movie to watch together and see which services offer it.”
- PT-BR Escolher a dois: “Escolha um filme para ver a dois e confira onde ele está disponível.”
- ES LATAM: “Encuentra películas y series según tu ánimo y consulta dónde verlas.”
- EN Australia / US: keep neutral wording; do not infer current availability from these charts.
- Keep external-provider and specific title names out of generic Play metadata. Don't create new listings until existing ones have meaningful data.

Compare settled Search Console clicks and impressions on the new guides by country after Google crawls them. Report named visitor actions separately: useful first matches on web, and Play acquisitions from the Android bridge. Do not credit a store click as an install or an impression as a useful match.

Separate same-day movie signal: nine additional directory markets (AL, BA, DZ, GH, IQ, ME, MK, NA, TN) returned a local Apple movie-store feed, with update timestamps on December 14 at 13:01–13:03 UTC. The guide labels it separately. Prime Video also displayed a local No. 1 title in Puerto Rico on December 14. Across the three differently labeled sources, 78/82 directory markets have a movie signal; TV remains 68/82. Andorra, China, Ethiopia and Libya had no sufficiently verified home-viewing source in this pass. Keep failed lookups empty and never substitute a default-country feed.

### Drafts for the seven existing custom listings (not submitted)

| Existing listing | Suggested short description | Search intent for longer copy |
| --- | --- | --- |
| Watch tonight | Find a movie or series for tonight, then check where to watch it. | what to watch tonight on streaming services I already have |
| Choose together | Compare two people's tastes and choose a movie to watch together. | movie picker for couples with different tastes |
| K-drama and anime | Discover anime and K-dramas by mood and find where to watch. | find a new anime or Korean series by mood and streaming service |
| Brazil | Ache filmes e séries pelo seu humor e veja onde assistir no Brasil. | que filme ver hoje com os streamings que já assino |
| US | Find movies and shows for your mood and check where to watch in the US. | find a movie by mood across my US streaming subscriptions |
| Australia | Pick a film for tonight and check where to watch it in Australia. | what to stream tonight on services available in Australia |
| LATAM | Elige una película o serie y consulta dónde verla en tu país. | qué ver esta noche según mi estado de ánimo y mis servicios |

Reuse the current titles and approved assets. Verify each exact listing's language, targeting, accepted characters and current description before applying anything. Keep comparative rankings on the website rather than implying Netflix or Apple partnerships in Play copy.
