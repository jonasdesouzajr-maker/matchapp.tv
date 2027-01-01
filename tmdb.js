/* ============================================================
   MATCHAPP — TMDB COVERS & METADATA

   WHY THIS EXISTS

   Covers came from iTunes and TVMaze. Both are free and neither was built for
   this: iTunes indexes what Apple SELLS, so anything Apple never carried —
   most novelas, a lot of K-drama, most non-US series — simply is not there,
   and TVMaze's singlesearch returns its best guess for almost any string and
   essentially never comes back empty. That combination is exactly how a
   telenovela ended up wearing an unrelated show's poster.

   TMDB is the canonical open database for film and television. It has the
   novelas, the dramas and the anime, it exposes a real year and a real type to
   disambiguate against, and its artwork is the artwork everyone else uses.

   WHERE THE KEY IS

   Not here. The v4 token is a credential and anything in browser JavaScript is
   public, so it lives in Supabase Edge Function secrets and this file talks to
   tmdb-proxy. That also gets us edge caching, so the same cover is not fetched
   again for every visitor who draws the same title.

   VERIFIED DETAIL LOOKUPS

   Streaming availability is attached only after exact TMDB identity verification.

   Search establishes an exact numeric TMDB identity first. Only after that,
   tmdbDetails may request source genres, official preview media, theatrical
   dates and regional provider data supplied by TMDB/JustWatch. No provider is
   inferred from a fuzzy title search or from an AI-generated platform name.
   ============================================================ */

(function () {
    'use strict';

    const CACHE = Object.create(null);
    const EMPTY_UNTIL = Object.create(null), EMPTY_TTL = 75000;
    function hasCached(key) {
        if (!(key in CACHE)) return false;
        if (EMPTY_UNTIL[key] && Date.now() >= EMPTY_UNTIL[key]) {
            delete CACHE[key]; delete EMPTY_UNTIL[key]; return false;
        }
        return true;
    }
    function cacheAnswer(key, value, empty) {
        CACHE[key] = value;
        // A confirmed source miss needs only a short cooldown, not a blank
        // title/details panel for the rest of the visit after source recovery.
        if (empty) EMPTY_UNTIL[key] = Date.now() + EMPTY_TTL;
        else delete EMPTY_UNTIL[key];
    }
    // Share a browser-side budget between covers and localized captions.
    // The server's independent rate limit remains authoritative.
    const requests = [], pendingRequests = new Map();
    let activeRequests = 0, requestTimer;
    // Same calendar-minute window as the server. Keep only a counter and a
    // background cooldown so a reload or second tab cannot restart a full batch.
    const BACKGROUND_BUDGET = 44, PRIORITY_BUDGET = 56;
    const budgetKey = 'matchapp:tmdb:minute:v1';
    let minute = -1, count = 0, paused = false;
    function syncBudget() {
        const now = Math.floor(Date.now() / 60000);
        if (minute !== now) { minute = now; count = 0; paused = false; }
        try {
            const saved = JSON.parse(window.localStorage.getItem(budgetKey));
            if (saved && saved.minute === now && Number.isInteger(saved.count) &&
                saved.count >= 0 && saved.count <= PRIORITY_BUDGET) {
                count = Math.max(count, saved.count);
                paused = paused || saved.paused === true;
            }
        } catch { /* Storage may be disabled. The in-memory limit still applies. */ }
    }
    function saveBudget() {
        try { window.localStorage.setItem(budgetKey, JSON.stringify({minute, count, paused})); }
        catch { /* Keep the in-memory budget. */ }
    }
    function pumpRequests() {
        while (activeRequests < 4 && requests.length) {
            syncBudget();
            const job = requests[0];
            if (job.priority ? count >= PRIORITY_BUDGET : paused || count >= BACKGROUND_BUDGET) {
                if (!requestTimer) requestTimer = setTimeout(() => {
                    requestTimer = null;
                    pumpRequests();
                }, Math.max(1, (minute + 1) * 60000 + 250 - Date.now()));
                return;
            }
            const {body,resolve,key} = requests.shift();
            const started = minute;
            activeRequests++; count++; saveBudget();
            Promise.resolve().then(() => window.supabaseClient.functions.invoke('tmdb-proxy',{body}))
                .catch(() => ({data:null,error:true})).then(result => {
                    // Another device on the same network can exhaust the bucket.
                    // Pause queued artwork until reset, preserving explicit Match retries.
                    if (result?.error?.context?.status === 429 && !job.priority && (requests.length || activeRequests > 1)) {
                        syncBudget();
                        if (minute === started) { paused = true; saveBudget(); }
                    }
                    activeRequests--; pendingRequests.delete(key);
                    resolve(result);
                    pumpRequests();
                });
        }
    }
    window.requestTMDB = (body, opts) => {
        const priority = !!(opts && opts.priority);
        const key=JSON.stringify(body);
        if(pendingRequests.has(key)){
            // Already queued as a background request: promote it for the Match.
            const at=priority?requests.findIndex(job=>job.key===key):-1;
            if(at>=0){const [job]=requests.splice(at,1);job.priority=true;requests.unshift(job);pumpRequests();}
            return pendingRequests.get(key);
        }
        const p=new Promise(resolve=>{const job={body,resolve,key,priority};if(priority)requests.unshift(job);else requests.push(job);});
        pendingRequests.set(key,p);pumpRequests();return p;
    };
    // Match lookups retry a busy or unreachable source (429, 5xx, network)
    // twice with a short backoff. A 4xx answer is final and is not retried.
    const transientError = error => { const status = error && error.context && error.context.status; return !status || status === 429 || status >= 500; };
    async function requestForMatch(body) {
        let res = await window.requestTMDB(body, {priority:true});
        for (let attempt = 1; res && res.error && transientError(res.error) && attempt <= 2; attempt++) {
            const retryAfter = Number(res.error.context?.headers?.get?.('Retry-After')) || 0;
            await new Promise(resolve => setTimeout(resolve, Math.min(4000, retryAfter ? retryAfter * 1000 : 900 * attempt)));
            res = await window.requestTMDB(body, {priority:true});
        }
        return res || {data:null,error:true};
    }

    // Maps MatchApp's catalogue categories onto TMDB's two indexes. Passing the
    // right one is the single biggest accuracy win available: searching a
    // series against the film index is how a show ends up with a film's poster.
    function kindForCats(cats) {
        if (!Array.isArray(cats) || !cats.length) return '';
        const joined = cats.join(' ').toLowerCase();
        // Animated films may also carry the broad anime category.
        if (cats.some(c => /^(movie|short film)$/i.test(c))) return 'movie';
        // Anything episodic.
        if (/series|drama|novela|telenovela|dizi|anime|reality|documentary series/.test(joined)) return 'tv';
        if (/movie|film|cinema|bollywood|nollywood/.test(joined)) return 'movie';
        return '';
    }
    window.tmdbKindForCats = kindForCats;

    // TMDB has no useful notion of a podcast, a playlist or a YouTube channel,
    // so asking it about one can only return something unrelated that happens
    // to share a word. Skip outright rather than search and then reject.
    function isSearchable(cats) {
        if (!Array.isArray(cats) || !cats.length) return true;
        const joined = cats.join(' ').toLowerCase();
        return !/youtube|podcast|playlist|album|single|audiobook|music/.test(joined);
    }
    window.tmdbIsSearchable = isSearchable;

    /**
     * Searches TMDB and returns the best-scoring record, or null.
     * Applies MatchApp's OWN relevance and explicit-content guards on top of
     * TMDB's — the existing checks in app.js stay authoritative, because they
     * are the ones that were hardened against the real failures we have seen.
     */
    window.tmdbLookup = async function (title, hints) {
        if (!title || !window.supabaseClient) return null;
        hints = hints || {};
        if (!isSearchable(hints.cats)) return null;

        const kind = hints.kind || kindForCats(hints.cats);
        // The curated shelf retains its historical short name for exclusions.
        // Resolve only this verified 2023 film; never accept a fuzzy sequel.
        const rebelMoonAlias = title === 'Rebel Moon' && Number(hints.year) === 2023 && kind === 'movie';
        const lookupTitle = rebelMoonAlias ? 'Rebel Moon - Part One: A Child of Fire' : title;
        // Kids verifies English catalogue names independently of the UI language.
        const locales = {en:'en-US', 'pt-BR':'pt-BR', es:'es-ES', fr:'fr-FR', de:'de-DE', it:'it-IT', tr:'tr-TR', ru:'ru-RU', ar:'ar-SA', hi:'hi-IN', id:'id-ID', ja:'ja-JP', ko:'ko-KR', zh:'zh-CN', "zh-TW": "zh-TW"};
        const lang = hints.lang === 'en-US' ? 'en-US' : (locales[window.MATCH_LANG] || 'en-US');
        const cacheKey = `${title}::${hints.year || ''}::${kind}::${lang}`;
        if (hasCached(cacheKey)) return CACHE[cacheKey];

        let best = null;
        try {
            const lookupBody = {
                    query: lookupTitle,
                    year: hints.year || '',
                    kind: kind || '',
                    lang: 'en-US'
            };
            const { data, error } = hints.priority ? await requestForMatch(lookupBody) : await window.requestTMDB(lookupBody);
            // A failed request is not an answer: never cache it, or one busy
            // minute would blank this title for the rest of the visit.
            if (error || !data || !Array.isArray(data.results)) return null;

            let scored = data.results
                .filter(r => !rebelMoonAlias || r.tmdbId === 848326)
                .map(r => ({ r, score: scoreCandidate(lookupTitle, hints, r) }))
                .filter(x => x.score > 0)
                .sort((a, b) => b.score - a.score);

            best = scored.length ? {...scored[0].r,overviewLang:'en'} : null;
            // Establish identity first, then request the same TMDB record in the
            // selected locale. A translated name must never identify a different work.
            if (best && lang !== 'en-US' && Number.isSafeInteger(best.tmdbId) && ['tv','movie'].includes(best.kind)) {
                const original = best;
                const translated = await window.requestTMDB({tmdb_id: best.tmdbId, kind: best.kind, lang});
                const r = translated.data?.results?.[0];
                if (!translated.error && r && r.tmdbId === original.tmdbId && r.kind === original.kind &&
                    r.originalTitle === original.originalTitle && r.year === original.year && r.adult !== true) {
                    best = {...original, ...r, overviewLang:lang, poster:r.poster || original.poster};
                }
            }
        } catch (e) {
            return null;
        }

        cacheAnswer(cacheKey, best, !best);
        return best;
    };

    /**
     * Broad source-backed discovery used only when the curated exact shelf is
     * empty. The server returns real TMDB identities; the caller must still
     * verify details against every selected MatchApp criterion before use.
     */
    window.tmdbDiscover = async function (criteria, opts) {
        if (!window.supabaseClient) return [];
        criteria = criteria || {};
        const key='discover::'+JSON.stringify(criteria);
        if (hasCached(key)) return CACHE[key];
        let out=[];
        try {
            const body={discover:criteria,lang:'en-US'};
            const {data,error}=opts&&opts.priority?await requestForMatch(body):await window.requestTMDB(body);
            // Only a real answer is cached. Caching a failure used to make every
            // later Match with the same choices fail instantly for the whole visit.
            if(error||!Array.isArray(data?.results))return [];
            out=data.results.filter(r=>r&&Number.isSafeInteger(r.tmdbId)&&['movie','tv'].includes(r.kind)&&r.adult!==true);
            Object.defineProperty(out,'sourcePages',{value:{total:Math.max(0,Number(data.total_pages)||0),start:Math.max(1,Number(data.page_start)||1),count:Math.max(1,Number(data.pages)||1)}});
        } catch (_) { return []; }
        // An empty success can mask a transient upstream outage. Let the
        // next user Match retry rather than poisoning the entire browser tab.
        if(out.length)cacheAnswer(key,out,false);
        return out;
    };

    /**
     * Scores a candidate. Returns 0 to reject outright.
     *
     * Artwork requires an exact normalized title, the requested media type
     * and the known release year. Fuzzy discovery relevance is not proof that
     * another catalogue result depicts the same work.
     */
    function scoreCandidate(query, hints, r) {
        if (!r || !r.poster || !Number.isSafeInteger(r.tmdbId) || r.tmdbId <= 0 || !['movie','tv'].includes(r.kind)) return 0;
        if (r.adult === true) return 0;
        const expectedKind = hints.kind || kindForCats(hints.cats);
        if (expectedKind && r.kind !== expectedKind) return 0;
        const artwork = [r.poster, r.posterLarge, r.posterOriginal].filter(Boolean);
        if (artwork.some(url => typeof url !== 'string' || !/^https:\/\/image\.tmdb\.org\/t\/p\/(?:w[0-9]+|original)\/[A-Za-z0-9_.-]+$/.test(url))) return 0;

        const names = [r.title, r.originalTitle].filter(Boolean);
        const identity = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
        const relevant = names.some(n => identity(n) === identity(query));
        if (!relevant) return 0;

        // TMDB's adult flag describes the work. Synopsis keywords cannot do
        // that: the verified Beauty in Black synopsis mentions a stripper,
        // which previously rejected this legitimate Netflix drama and sent
        // its cover through unrelated music searches. Kids applies its own
        // reviewed title/age allowlist after this identity check.

        let score = 10;

        // An exact title match is far stronger evidence than a fuzzy one.
        if (names.some(n => n.toLowerCase() === String(query).toLowerCase())) score += 40;

        // A known catalogue year must agree, allowing one year for regional
        // release differences. Popularity cannot rescue a different edition.
        if (hints.year) {
            if (!/^\d{4}$/.test(String(r.year || ''))) return 0;
            const diff = Math.abs(parseInt(r.year, 10) - parseInt(hints.year, 10));
            if (diff === 0) score += 30;
            else if (diff <= 1) score += 12;
            else return 0;
        }

        // Popularity as a tie-break only — never enough on its own to
        // outweigh an exact title or a matching year.
        score += Math.min(10, (r.popularity || 0) / 50);

        return score;
    }

    /**
     * Loads verified detail data only after tmdbLookup established the exact
     * numeric identity. Used for real genres, official preview and regional
     * viewing/theatrical metadata on titles not pre-ingested yet.
     */
    window.tmdbDetails = async function (tmdbId, kind, opts) {
        if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0 || !['movie','tv'].includes(kind) || !window.supabaseClient) return null;
        const cacheKey = `details::${tmdbId}::${kind}`;
        if (hasCached(cacheKey)) return CACHE[cacheKey];
        let out = null;
        try {
            const body = { tmdb_id: tmdbId, kind, lang: 'en-US', details: true };
            const { data, error } = opts && opts.priority ? await requestForMatch(body) : await window.requestTMDB(body);
            if (error) return null; // not an answer: do not cache
            const r = data?.results?.[0];
            if (r && r.tmdbId === tmdbId && r.kind === kind && r.adult !== true) out = r;
        } catch (_) { return null; }
        cacheAnswer(cacheKey, out, !out);
        return out;
    };

    /** Cover URL only — the common case, and what getRealCoverImage wants. */
    window.tmdbCover = async function (title, hints) {
        const r = await window.tmdbLookup(title, hints);
        return r ? (r.posterLarge || r.poster) : null;
    };

    function safeRelatedPoster(url) {
        return typeof url === 'string' && /^https:\/\/image\.tmdb\.org\/t\/p\/(?:w[0-9]+|original)\/[A-Za-z0-9_.-]+$/.test(url);
    }

    /**
     * Same-director and similar titles for an already-verified TMDB identity.
     * Never used to identify a work — only to suggest more once identity is known.
     */
    window.tmdbRelated = async function (tmdbId, kind) {
        const empty = { director: null, related: [] };
        if (!Number.isSafeInteger(tmdbId) || tmdbId <= 0 || !['movie', 'tv'].includes(kind) || !window.supabaseClient) return empty;
        const locales = {en:'en-US', 'pt-BR':'pt-BR', es:'es-ES', fr:'fr-FR', de:'de-DE', it:'it-IT', tr:'tr-TR', ru:'ru-RU', ar:'ar-SA', hi:'hi-IN', id:'id-ID', ja:'ja-JP', ko:'ko-KR', zh:'zh-CN', "zh-TW": "zh-TW"};
        const lang = locales[window.MATCH_LANG] || 'en-US';
        const cacheKey = `related::${tmdbId}::${kind}::${lang}`;
        if (hasCached(cacheKey)) return CACHE[cacheKey];
        let out = empty;
        try {
            const { data, error } = await window.requestTMDB({ tmdb_id: tmdbId, kind, lang, related: true });
            if (error || !data) return empty;
            const director = data.director && Number.isSafeInteger(data.director.id) && data.director.id > 0
                ? { id: data.director.id, name: String(data.director.name || '') }
                : null;
            const related = (Array.isArray(data.related) ? data.related : [])
                .filter(r => r && Number.isSafeInteger(r.tmdbId) && r.tmdbId > 0 && r.tmdbId !== tmdbId)
                .filter(r => ['movie', 'tv'].includes(r.kind) && r.adult !== true && r.title)
                .filter(r => safeRelatedPoster(r.poster || r.posterLarge))
                .slice(0, 8)
                .map(r => ({
                    tmdbId: r.tmdbId,
                    kind: r.kind,
                    title: String(r.title),
                    originalTitle: String(r.originalTitle || r.title),
                    year: r.year || '',
                    overview: typeof r.overview === 'string' ? r.overview : '',
                    poster: r.posterLarge || r.poster,
                    why: r.why === 'director' ? 'director' : 'idea',
                    directorName: director && r.why === 'director' ? director.name : ''
                }));
            out = { director, related };
        } catch (e) {
            return empty;
        }
        cacheAnswer(cacheKey, out, !out.director && !out.related.length);
        return out;
    };
})();
