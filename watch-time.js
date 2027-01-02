/* A movie or one episode. Keep the budget separate from the pace preference. */
(function (w) {
    'use strict';
    const presets = [30, 60, 90, 120];
    function limit(value) {
        if (typeof value === 'string' && /^\d+$/.test(value.trim())) value = Number(value);
        return Number.isInteger(value) && value >= 1 && value <= 1440 ? value : null;
    }
    function minutes(value) {
        if (typeof value === 'string') {
            const raw = value.trim();
            if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;
            const [whole, fraction] = raw.split('.');
            value = Number(whole) + (/[1-9]/.test(fraction || '') ? 1 : 0);
        }
        return typeof value === 'number' && value > 0 && value <= 1440 ? Math.ceil(value) : null;
    }
    const films = new Set(['movie','film','short film','family movie','stand-up comedy special']);
    const episodes = new Set(['series','tv','limited series','telenovela','reality show','vertical micro-drama']);
    function kind(item) {
        const media = item?._tmdbKind || item?.media_kind || item?.kind;
        if (media) return media === 'tv' || media === 'movie' ? media : null;
        const cats = Array.isArray(item?.cats) ? item.cats.map(c => String(c).trim().toLowerCase()) : [];
        if (cats.some(c=>episodes.has(c))) return 'tv';
        return cats.some(c=>films.has(c)) ? 'movie' : null;
    }
    function fits(item, cap) {
        if (cap == null) return true;
        const n = minutes(item?.runtimeMinutes);
        return !!kind(item) && n !== null && limit(cap) !== null && n <= cap;
    }
    function detailFits(base, detail, cap) {
        if (cap == null) return true;
        return !!detail && detail.adult !== true && detail.kind === base.kind &&
            Number.isSafeInteger(base.tmdbId) && base.tmdbId > 0 &&
            Number(detail.tmdbId) === base.tmdbId && fits(detail, cap);
    }
    function apple(item) {
        const kind = item.kind === 'tv-episode' ? 'tv' :
            ['feature-movie','short-film'].includes(item.kind) ? 'movie' : null;
        const ms = item.trackTimeMillis;
        if (!kind || !Number.isSafeInteger(ms) || ms <= 0) return null;
        const runtimeMinutes = minutes(ms / 60000);
        return runtimeMinutes ? {runtimeMinutes, _tmdbKind:kind} : null;
    }

    // Metadata from another year, media type or remake must never fill a gap.
    // Keep this snapshot local to the run, including every recovery attempt.
    function catalog(entries, rows, cap) {
        if (cap == null) return entries;
        const normalise = w.MatchAppCatalogMedia?.normalise;
        const byKey = new Map();
        const key = (title, year, media) => JSON.stringify([title, Number(year), media]);
        for (const row of rows || []) {
            if (!row.normalized_title || !row.year || !['movie','tv'].includes(row.media_kind)) continue;
            const k = key(row.normalized_title, row.year, row.media_kind);
            byKey.set(k, byKey.has(k) ? null : row);
        }
        const pool = [];
        for (const item of entries) {
            const media = kind(item);
            if (!media) continue;
            const k = normalise && item.year && key(normalise(item.title), item.year, media);
            const row = byKey.get(k);
            if (row && item._tmdbId && Number(item._tmdbId) !== Number(row.tmdb_id)) continue;
            const direct = minutes(item.runtimeMinutes);
            const enriched = minutes(row?.runtime_minutes);
            // When two known lengths differ, use the longer one.
            const n = Math.max(direct || 0, enriched || 0);
            if (!n || n > cap) continue;
            const id = Number(row?.tmdb_id);
            if (!direct && (!Number.isSafeInteger(id) || id <= 0)) continue;
            const candidate = {...item, runtimeMinutes:n};
            if (enriched && Number.isSafeInteger(id) && id > 0) {
                candidate._tmdbId = id;
                candidate._tmdbKind = media;
                candidate._verifyWatchRuntime = true;
            }
            pool.push(candidate);
        }
        return pool;
    }

    const labels = {
        en: ['How much time do you have?', 'No limit', 'Up to', 'Custom', 'Maximum minutes',
             'Enter a whole number from 1 to 1440.', 'Cancel', 'Apply',
             'Movie or one episode (estimated). Titles without a known length are excluded.',
             'No verified match within {n} min. Choose a longer limit or No limit for other formats. No match was used.',
             'min per episode (estimated)'],
        pt: ['Quanto tempo você tem?', 'Sem limite', 'Até', 'Outro', 'Máximo em minutos',
             'Digite um número inteiro de 1 a 1440.', 'Cancelar', 'Aplicar',
             'Filme ou um episódio (estimativa). Títulos sem duração conhecida ficam de fora.',
             'Nenhum match verificado em até {n} min. Aumente o tempo ou escolha Sem limite para outros formatos. Nenhum match foi usado.',
             'min por episódio (estimativa)'],
        es: ['¿Cuánto tiempo tienes?', 'Sin límite', 'Hasta', 'Otro', 'Máximo en minutos',
             'Introduce un número entero entre 1 y 1440.', 'Cancelar', 'Aplicar',
             'Película o un episodio (estimación). Se excluyen títulos sin duración conocida.',
             'No hay un match verificado de hasta {n} min. Amplía el tiempo o elige Sin límite para otros formatos. No se usó ningún match.',
             'min por episodio (estimación)']
    };
    function copy() {
        const lang = String(w.MATCH_LANG || w.document?.documentElement?.lang || 'en').split(/[-_]/)[0];
        return labels[lang] || labels.en;
    }
    function summary(cap) { return cap ? copy()[2] + ' ' + cap + ' min' : copy()[1]; }
    function noMatch(cap) { return copy()[9].replace('{n}', String(cap)); }
    function resultText(item, cap) {
        return summary(cap) + ' · ' + minutes(item.runtimeMinutes) + ' ' + (kind(item) === 'tv' ? copy()[10] : 'min');
    }

    function mount(host, change) {
        if (!host) return null;
        const q = sel => host.querySelector(sel);
        const dialog = q('dialog'), form = q('form'), input = q('input'), error = q('[role=alert]');
        const buttons = Array.from(host.querySelectorAll('[data-budget]'));
        let selected = null;
        function render(value) {
            selected = limit(value);
            const t = copy();
            q('.watch-question').textContent = t[0];
            q('output').textContent = summary(selected);
            q('.watch-hint').textContent = selected ? t[8] : '';
            q('.watch-hint').hidden = !selected;
            for (const b of buttons) {
                const custom = b.dataset.budget === 'custom';
                const n = limit(b.dataset.budget);
                b.textContent = custom ? t[3] : (n ? n + ' min' : t[1]);
                b.setAttribute('aria-label', custom ? t[3] + ' · ' + t[4] : summary(n));
                b.setAttribute('aria-pressed', String(custom ? selected !== null && !presets.includes(selected) : selected === n));
            }
            q('label').textContent = t[4];
            q('.watch-help').textContent = t[5];
            q('[data-cancel]').textContent = t[6];
            q('[type=submit]').textContent = t[7];
            host.hidden = false;
        }
        for (const b of buttons) b.addEventListener('click', () => {
            if (b.dataset.budget !== 'custom') return change(limit(b.dataset.budget));
            input.value = selected == null ? '' : String(selected);
            error.textContent = '';
            input.removeAttribute('aria-invalid');
            dialog.showModal();
            input.focus();
            input.select();
        });
        q('[data-cancel]').addEventListener('click', () => dialog.close());
        input.addEventListener('input', () => { input.removeAttribute('aria-invalid'); error.textContent = ''; });
        form.addEventListener('submit', e => {
            e.preventDefault();
            const value = limit(input.value);
            if (value === null) {
                input.setAttribute('aria-invalid', 'true');
                error.textContent = copy()[5];
                input.focus();
                return;
            }
            dialog.close();
            change(value);
        });
        return render;
    }

    w.MatchAppWatchTime = Object.freeze({limit, minutes, fits, detailFits, apple, catalog, summary, noMatch, resultText, mount});
})(window);
