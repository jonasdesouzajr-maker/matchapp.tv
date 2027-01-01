/* ============================================================
   MATCHAPP — MULTI-SELECT CRITERIA

   WHAT CHANGED AND WHY

   Every field in the match form was a native <select>: exactly one answer per
   criterion. That is the wrong shape for the question being asked. "Netflix or
   Max", "funny or cozy", "a movie or a K-drama" are all ordinary ways to feel
   about an evening, and a single-choice control forces the user to throw away
   most of what they actually meant before the matcher ever sees it.

   Each field is now a set of toggleable chips. Tick as many as apply; the
   matcher treats the set as "any of these is acceptable" and intersects across
   fields. Ticking nothing means no constraint on that field, which is exactly
   what "Any / Surprise Me" used to mean.

   WHY THE <select> ELEMENTS ARE STILL HERE

   They are kept in the DOM, hidden, and kept in sync with the first ticked
   value. Roughly twenty places across app.js, together.js and discover.js read
   `document.getElementById('q-platform').value` and similar. Rewriting all of
   them to understand arrays would have been a large, risky change for no user
   benefit; keeping the select as a compatibility mirror means every one of
   those call sites keeps working unchanged while the matcher reads the full
   set through window.getMatchCriteria().

   The selects also remain the single source of truth for the OPTIONS
   themselves — labels, grouping and translation all still live in the HTML and
   are handled by i18n.js exactly as before. This file reads them and renders
   chips; it never hardcodes a label. That is why chips re-render on
   matchapp:langchange rather than carrying their own copy of the strings.
   ============================================================ */

(function () {
    'use strict';

    const FIELDS = [
        { id: 'q-category', key: 'cat',    collapseAfter: 8 },
        { id: 'q-platform', key: 'plat',   collapseAfter: 8 },
        { id: 'q-genre',    key: 'genre',  collapseAfter: 10 },
        { id: 'q-mood',     key: 'mood',   collapseAfter: 12 },
        { id: 'q-vibe',     key: 'vibe',   collapseAfter: 11 },
        { id: 'q-decade',   key: 'decade', collapseAfter: 6 },
        { id: 'q-rating',   key: 'rating', collapseAfter: 12 }
    ];

    const STORE_KEY = 'match_criteria_v1';
    const TOPIC_QUICK = [
        {id:'surprise',cat:[],en:'🎲 Surprise Me',pt:'🎲 Surpreenda-me',es:'🎲 Sorpréndeme'},
        {id:'screen',cat:['movie','series','telenovela'],en:'🎬 Movies & TV',pt:'🎬 Filmes e séries',es:'🎬 Cine y series'},
        {id:'youtube',cat:['YouTube channel'],en:'▶ YouTube Shows',pt:'▶ Vídeos YouTube',es:'▶ Vídeos YouTube'},
        {id:'cooking',cat:['Cooking & Recipes'],en:'🍳 Cooking',pt:'🍳 Culinária',es:'🍳 Cocina'},
        {id:'spotify',cat:['Spotify playlist'],en:'🎵 Spotify Playlists',pt:'🎵 Playlists Spotify',es:'🎵 Listas Spotify'}
    ];
    function focusGroup(cats) {
        return window.MatchAppTopicFocus?.TOPICS?.[cats?.[0]] || 'screen';
    }
    function normalizeCategories(preferred) {
        if(window.MatchAppTopicFocus)state.cat=window.MatchAppTopicFocus.normalizeSelection(state.cat,preferred);
    }
    function resetIncompatibleFilters(oldGroup,newGroup) {
        if(oldGroup===newGroup)return;
        // TMDB-only genre/era checks must not silently empty an audio or recipe request.
        ['plat','genre','rating','decade'].forEach(k=>{state[k]=[];});
        // Keep mood and pace when switching: they remain deliberate preferences.
    }

    /* Categories that only ever match when explicitly ticked. Mirrors the
       inverse of SURPRISE_ME_CATEGORIES in app.js. Used purely to mark the
       chip in the UI — the actual gating is enforced by the matcher, never by
       this file, so a mismatch here can only ever be cosmetic. */
    const OPT_IN_MARKED = new Set([
        'News', 'Sports', 'Classical Music', 'Gospel & Faith',
        'podcast', 'Spotify playlist', 'Spotify single', 'music album',
        'audiobook', 'YouTube Shorts', 'documentary', 'Cooking & Recipes',
        'Fitness & Wellness', 'Music & Concerts', 'music artist', 'Apple Music playlist'
    ]);

    // A budget belongs to this viewing session. Restore only on an explicit same-criteria retry.
    let maxMinutes = null, renderBudget;
    const state = Object.create(null);
    FIELDS.forEach(f => { state[f.key] = []; });

    function load() {
        try {
            const raw = localStorage.getItem(STORE_KEY);
            if (!raw) return;
            const saved = JSON.parse(raw);
            FIELDS.forEach(f => {
                if (Array.isArray(saved[f.key])) state[f.key] = saved[f.key].filter(v => typeof v === 'string');
            });
        } catch (e) { /* corrupt or unavailable storage is not a reason to break the form */ }
    }

    function save() {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
    }

    /* The public read. Returns plain arrays; an empty array means "no
       constraint on this field". app.js normalises whatever it is given, so
       this shape and the old single-string shape are both valid inputs. */
    window.getMatchCriteria = function () {
        const out = Object.create(null);
        FIELDS.forEach(f => { out[f.key] = state[f.key].slice(); });
        if (maxMinutes !== null) out.maxMinutes = maxMinutes;
        return out;
    };

    /* Programmatic set — used by the "match again with the same criteria"
       path and by anything that wants to preselect the form (a deep link, a
       saved preset, the Together flow). */
    window.setMatchCriteria = function (patch) {
        if (!patch) return;
        if ('maxMinutes' in patch && renderBudget) maxMinutes = window.MatchAppWatchTime.limit(patch.maxMinutes);
        const before=focusGroup(state.cat);
        // When a deep link provides category AND platform in one patch, clear
        // only stale filters first; never erase the platform explicitly supplied.
        if ('cat' in patch) {
            const v = patch.cat;
            state.cat = (Array.isArray(v) ? v : [v])
                .map(x => String(x || '').trim())
                .filter(x => x && x !== 'any');
            normalizeCategories();
            resetIncompatibleFilters(before,focusGroup(state.cat));
        }
        FIELDS.forEach(f => {
            if (f.key === 'cat' || !(f.key in patch)) return;
            const v = patch[f.key];
            state[f.key] = (Array.isArray(v) ? v : [v])
                .map(x => String(x || '').trim())
                .filter(x => x && x !== 'any');
        });
        normalizeCategories();
        reconcileConflicts();
        save();
        renderAll();
    };

    /* Keep the hidden native select pointing at the first ticked value so the
       existing `.value` readers see something sensible rather than a stale
       choice. With nothing ticked it returns to the 'any' sentinel. */
    function syncSelect(sel, key) {
        const first = state[key][0];
        const has = first && Array.prototype.some.call(sel.options, o => o.value === first);
        const next = has ? first : 'any';
        const signature = JSON.stringify(state[key]);
        if (sel.value === next && sel.__criteriaSync === signature) return;
        sel.__criteriaSync = signature;
        sel.value = next;
        // Anything listening for a change on these selects (the platform hint
        // under the Platform field, for one) has to hear about it.
        sel.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // A removed option must not survive in saved state as an invisible filter.
    // Reconcile in field order: category changes can rebuild platform options.
    function reconcileField(sel, key) {
        const allowed = new Set(Array.from(sel.options, option => option.value));
        const next = [...new Set(state[key].filter(value => value !== 'any' && allowed.has(value)))];
        const changed = next.length !== state[key].length || next.some((value, i) => value !== state[key][i]);
        state[key] = next;
        return changed;
    }

    function reconcileConflicts() {
        // Previously saved or programmatically set opposing selections cannot
        // remain invisible and override a visible Comfort selection.
        const moods=[];
        for(const mood of state.mood) {
            if (!window.matchPolicy?.incompatible(mood,{mood:moods,genre:[]})) moods.push(mood);
        }
        state.mood=moods;
        state.genre=state.genre.filter(genre=>!window.matchPolicy?.incompatible(genre,{mood:moods,genre:[]}));
    }

    function compatible(key, value) {
        if (typeof window.criteriaCompatible === 'function') return window.criteriaCompatible(key, value, state);
        return !['mood','genre'].includes(key) || !window.matchPolicy?.incompatible(value, state);
    }

    function toggle(key, value, sel) {
        const list = state[key];
        const at = list.indexOf(value), before=focusGroup(state.cat);
        if (at >= 0) list.splice(at, 1); else if (compatible(key, value)) list.push(value);
        if(key==='cat'){
            normalizeCategories(at < 0 ? value : undefined);
            resetIncompatibleFilters(before,focusGroup(state.cat));
        }
        save();
        syncSelect(sel, key);
        renderAll();
        document.dispatchEvent(new CustomEvent('matchapp:criteriachange', { detail: window.getMatchCriteria() }));
    }

    function clearField(key, sel) {
        state[key] = [];
        save();
        syncSelect(sel, key);
        renderAll();
        document.dispatchEvent(new CustomEvent('matchapp:criteriachange', { detail: window.getMatchCriteria() }));
    }

    /* Reads the option list straight off the select, preserving optgroup
       structure so long lists stay navigable. */
    function optionModel(sel) {
        const groups = [];
        let loose = null;
        Array.prototype.forEach.call(sel.children, node => {
            if (node.tagName === 'OPTGROUP') {
                groups.push({
                    label: /^pt\b/i.test(window.MATCH_LANG||'') ? ({
                        'Free / Ad-Supported':'Grátis com anúncios','Global Giants':'Plataformas globais',
                        'Vertical Micro-Drama Apps':'Minidramas verticais','Brazil':'Brasil',
                        'Regional & Local':'Regionais e locais','Faith & Gospel':'Fé e gospel','Audio':'Áudio'
                    }[node.label] || node.label) : node.label,
                    options: Array.prototype.map.call(node.children, o => ({ value: o.value, label: o.textContent.trim() }))
                });
            } else if (node.tagName === 'OPTION') {
                if (node.value === 'any') return;  // the "any" sentinel is the Clear chip
                if (!loose) { loose = { label: '', options: [] }; groups.unshift(loose); }
                loose.options.push({ value: node.value, label: node.textContent.trim() });
            }
        });
        return groups;
    }

    function anyLabel(sel) {
        const opt = Array.prototype.find.call(sel.options, o => o.value === 'any');
        return opt ? opt.textContent.trim() : 'Any';
    }

    function fieldLabel(label) {
        if (!label) return '';
        const copy = label.cloneNode(true);
        copy.querySelectorAll('.crit-count').forEach(badge => badge.remove());
        return copy.textContent.trim();
    }

    function setFieldOpen(wrap, open) {
        // Keep one choice panel open so several expanded lists cannot bury
        // the match action. This changes presentation only, never selections.
        if (open) wrap.closest('#questionnaire-box')?.querySelectorAll('.crit-open').forEach(other => {
            if (other !== wrap) setFieldOpen(other, false);
        });
        wrap.classList.toggle('crit-open', open);
        wrap.querySelector('.crit-toggle')?.setAttribute('aria-expanded', String(open));
        const panel = wrap.querySelector('.crit-chips');
        if (panel) panel.hidden = !open;
    }

    function renderField(sel, key) {
        const host = sel.parentElement.querySelector('.crit-chips');
        if (!host) return;

        const picked = state[key];
        const expanded = host.dataset.expanded === '1';
        const field = FIELDS.find(f => f.key === key);
        const groups = optionModel(sel);

        // Flatten for the collapse count, but keep group boundaries so an
        // expanded long list still reads as organised rather than as 30 loose
        // chips in a heap.
        let shown = 0;
        const limit = expanded ? Infinity : (field ? field.collapseAfter : 10);
        let total = 0;
        groups.forEach(g => { total += g.options.length; });

        const parts = [];

        // The Clear chip. Active precisely when nothing else is — so the
        // control always shows one lit state and the user can always get back
        // to "no opinion" in one tap.
        parts.push(
            '<button type="button" class="crit-chip crit-any' + (picked.length ? '' : ' is-on') + '" ' +
            'data-clear="1" aria-pressed="' + (picked.length ? 'false' : 'true') + '">' +
            escapeHtml(anyLabel(sel)) + '</button>'
        );

        groups.forEach(g => {
            const visible = [];
            g.options.forEach(o => {
                const on = picked.includes(o.value);
                // A ticked chip is ALWAYS rendered, even past the collapse
                // limit. Hiding something the user has selected behind a
                // "show more" is how a form silently lies about its own state.
                // A disabled conflicting option must remain visible as the
                // reason a Comfort selection cannot produce a Thriller.
                const blocked = !compatible(key, o.value);
                if (on || blocked || shown < limit) {
                    if (!on && !blocked) shown++;
                    visible.push(o);
                }
            });
            if (!visible.length) return;
            if (g.label) parts.push('<span class="crit-group">' + escapeHtml(g.label) + '</span>');
            visible.forEach(o => {
                const on = picked.includes(o.value);
                const optIn = OPT_IN_MARKED.has(o.value);
                parts.push(
                    '<button type="button" class="crit-chip' + (on ? ' is-on' : '') + (optIn ? ' crit-optin' : '') + '" ' +
                    'data-value="' + escapeHtml(o.value) + '" aria-pressed="' + (on ? 'true' : 'false') + '"' +
                    (!compatible(key, o.value) && !on ? ' disabled aria-disabled="true"' : (optIn ? ' title="Only ever matches when you tick it — never shows up in a Surprise Me draw."' : '')) +
                    '>' + escapeHtml(o.label) + '</button>'
                );
            });
        });

        if (total > (field ? field.collapseAfter : 10)) {
            parts.push(
                '<button type="button" class="crit-chip crit-more" data-toggle-more="1">' +
                (expanded ? tr('crit.less', 'Show less')
                          : tr('crit.more', 'Show all') + ' (' + total + ')') +
                '</button>'
            );
        }

        const markup = parts.join('');
        // Keep unaffected lists, their focus and scroll position intact. Rebuilding
        // all seven lists also woke every page-wide mutation observer on each tap.
        if (host.__criteriaMarkup !== markup) {
            const active = host.contains(document.activeElement) ? document.activeElement?.dataset.value : null;
            host.innerHTML = markup;
            host.__criteriaMarkup = markup;
            if (active) Array.from(host.querySelectorAll('[data-value]')).find(b => b.dataset.value === active)?.focus({preventScroll:true});
        }

        const count = sel.parentElement.querySelector('.crit-count');
        if (count) {
            count.textContent = picked.length ? picked.length : '';
            count.style.display = picked.length ? 'inline-flex' : 'none';
        }

        // Keep the collapsed row's summary honest — a field that is folded
        // shut still has to say what is ticked inside it, or the user has to
        // open all six to find out what they chose. Names come from the same
        // label lookup the chips use, so a translation change can't desync it.
        const summary = sel.parentElement.querySelector('.crit-toggle-summary');
        if (summary) {
            if (!picked.length) {
                summary.textContent = tr('crit.anyLabel', 'Any');
                summary.classList.add('is-empty');
            } else {
                const names = picked.map(v => {
                    const opt = Array.from(sel.options).find(o => o.value === v);
                    return opt ? opt.textContent.trim() : v;
                });
                summary.textContent = names.join(', ');
                summary.classList.remove('is-empty');
            }
        }
    }

    // i18n.js returns an empty string for a key it has no entry for — not the
    // key itself — so a `t(key) !== key` guard silently resolves to "" and the
    // chip renders as a bare "+" with no label. Treat anything falsy or equal
    // to the key as a miss and fall back.
    function tr(key, fallback) {
        if (typeof window.t !== 'function') return fallback;
        const v = window.t(key);
        return (v && v !== key) ? v : fallback;
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function mountField(f) {
        const sel = document.getElementById(f.id);
        if (!sel || sel.dataset.critMounted === '1') return;

        const wrap = sel.parentElement;
        if (!wrap) return;

        sel.dataset.critMounted = '1';
        sel.classList.add('crit-native');
        // Hidden rather than removed — see the header note on why the native
        // select has to stay readable by the rest of the app.
        sel.setAttribute('aria-hidden', 'true');
        sel.tabIndex = -1;

        // A counter badge next to the field label, so a collapsed field still
        // tells you how many things are ticked inside it.
        const label = wrap.querySelector('label');
        if (label && !label.querySelector('.crit-count')) {
            const badge = document.createElement('span');
            badge.className = 'crit-count';
            badge.style.display = 'none';
            label.appendChild(badge);
        }

        const host = document.createElement('div');
        host.className = 'crit-chips';
        host.setAttribute('role', 'group');
        if (label) host.setAttribute('aria-label', fieldLabel(label));
        sel.insertAdjacentElement('afterend', host);

        // COLLAPSE THE FIELD ITSELF.
        // Six fields with twenty-plus chips each is well over a hundred
        // buttons stacked down the page — the form reads as a wall, and the
        // Match button ends up far below the fold. Each field now collapses
        // to a single row showing what is ticked, and opens on tap to choose.
        // The chips are unchanged underneath, so selection behaviour, the
        // "+N more" expander and the counter badge all keep working.
        // A distinct icon per field. With six rows collapsed to one line each,
        // an icon lets the eye find the row it wants by shape instead of
        // reading six labels top to bottom every time.
        const FIELD_ICONS = {
            'q-category': '🎬', 'q-platform': '📺', 'q-genre': '🎭', 'q-mood': '💫',
            'q-vibe': '⚡', 'q-decade': '🕰️', 'q-rating': '🔞'
        };

        if (label && !wrap.querySelector('.crit-toggle')) {
            const toggleBtn = document.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.className = 'crit-toggle';
            toggleBtn.setAttribute('aria-expanded', 'false');
            host.id = sel.id + '-choices';
            toggleBtn.setAttribute('aria-controls', host.id);
            host.hidden = true;

            const labelText = fieldLabel(label);
            label.style.display = 'none';

            function addTogglePart(className, text, decorative = false) {
                const part = document.createElement('span');
                part.className = className;
                part.textContent = text;
                if (decorative) part.setAttribute('aria-hidden', 'true');
                toggleBtn.appendChild(part);
            }
            addTogglePart('crit-toggle-icon', FIELD_ICONS[sel.id] || '•', true);
            addTogglePart('crit-toggle-label', labelText);
            addTogglePart('crit-toggle-summary', '');
            addTogglePart('crit-toggle-chevron', '⌄', true);

            wrap.insertBefore(toggleBtn, label);
            wrap.classList.add('crit-collapsible');

            toggleBtn.addEventListener('click', () => {
                setFieldOpen(wrap, !wrap.classList.contains('crit-open'));
            });
        }

        host.addEventListener('click', (ev) => {
            const btn = ev.target.closest('button');
            if (!btn) return;
            ev.preventDefault();
            if (btn.dataset.toggleMore) {
                host.dataset.expanded = host.dataset.expanded === '1' ? '0' : '1';
                renderField(sel, f.key);
                return;
            }
            if (btn.dataset.clear) { clearField(f.key, sel); return; }
            if (btn.dataset.value != null && !ev.isTrusted) { toggle(f.key, btn.dataset.value, sel); return; }
            if (btn.dataset.value != null) {
                // Real taps only (scripted clicks above stay synchronous): instant selected look, then the real toggle after the next paint.
                // toggle() still decides the final state; the forced re-render below
                // replaces this optimistic class if the pick was rejected.
                const on = !btn.classList.contains('is-on');
                btn.classList.toggle('is-on', on);
                btn.setAttribute('aria-pressed', on ? 'true' : 'false');
                const value = btn.dataset.value;
                let done = false;
                const run = () => { if (done) return; done = true; host.__criteriaMarkup = ''; toggle(f.key, value, sel); };
                if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(run, 0));
                setTimeout(run, 120);
            }
        });

        if (reconcileField(sel, f.key)) save();
        reconcileConflicts();
        renderField(sel, f.key);
        syncSelect(sel, f.key);
    }

    function renderAll() {
        const old=JSON.stringify(state);
        normalizeCategories();
        reconcileConflicts();
        let changed = JSON.stringify(state)!==old;
        FIELDS.forEach(f => {
            const sel = document.getElementById(f.id);
            if (sel && sel.dataset.critMounted === '1') {
                const label=sel.parentElement.querySelector('label'),heading=sel.parentElement.querySelector('.crit-toggle-label');
                if(label&&heading)heading.textContent=fieldLabel(label);
                const group=sel.parentElement.querySelector('.crit-chips');if(label&&group)group.setAttribute('aria-label',fieldLabel(label));
                changed = reconcileField(sel, f.key) || changed;
                Array.from(sel.options).forEach(o=>{if(o.value!=='any')o.disabled=!state[f.key].includes(o.value)&&!compatible(f.key, o.value);});
                renderField(sel, f.key); syncSelect(sel, f.key);
            }
        });
        renderBudget?.(maxMinutes);
        if (changed) save();
        syncTopicQuick();
    }

    function quickLabel(row){
        const lang=String(window.MATCH_LANG||document.documentElement.lang||'en').toLowerCase();
        return lang.startsWith('pt')?row.pt:lang.startsWith('es')?row.es:row.en;
    }
    function syncTopicQuick() {
        const host=document.getElementById('matchapp-topic-shortcuts');
        if(!host)return;
        const selected=state.cat;
        let active=false;
        host.querySelectorAll('button[data-topic]').forEach(btn=>{
            const preset=TOPIC_QUICK.find(row=>row.id===btn.dataset.topic);
            const on=!!preset && selected.length===preset.cat.length &&
                selected.every(x=>preset.cat.includes(x));
            if(on)active=true;
            btn.setAttribute('aria-pressed',on?'true':'false');
            btn.classList.toggle('is-active',on);
            if(preset)btn.textContent=quickLabel(preset);
        });
        const detail=document.getElementById('matchapp-topic-description');
        if(detail){
            if(!selected.length)detail.textContent=tr('topic.surprise',
              'Surprise Me finds movies, TV series, telenovelas or curated entertainment YouTube channels. Cooking, fitness, music and podcasts appear only when you select them.');
            else if(selected.includes('Cooking & Recipes'))detail.textContent=tr('topic.cooking',
              'Cooking only: discover cooking videos and trusted recipe channels, not unrelated movies or playlists.');
            else if(selected.includes('Spotify playlist'))detail.textContent=tr('topic.spotify',
              'Music only: find Spotify playlists that match your selected mood and preferences.');
            else if(selected.includes('YouTube channel'))detail.textContent=tr('topic.youtube',
              'Entertainment YouTube channels only. Choose Cooking or another topic for specialist tutorials.');
            else detail.textContent=tr('topic.selected','Only content matching your selected category is considered.');
        }
        const more=host.querySelector('[data-topic-more]');
        if(more){more.textContent='＋ '+tr('topic.more','All topics & formats');more.classList.toggle('is-active',!active&&!!selected.length);
            more.setAttribute('aria-pressed',(!active&&!!selected.length)?'true':'false');}
    }
    function mountTopicQuick(){
        const form=document.getElementById('questionnaire-box');
        if(!form||document.getElementById('matchapp-topic-shortcuts'))return;
        const primary=form.querySelector('.q-grid--primary');
        if(!primary)return;
        const host=document.createElement('div');
        host.className='matchapp-topic-shortcuts';
        host.id='matchapp-topic-shortcuts';
        host.setAttribute('role','group');
        host.setAttribute('aria-label','Choose what you want MatchApp to find');
        TOPIC_QUICK.forEach(row=>{
            const btn=document.createElement('button');
            btn.type='button';btn.dataset.topic=row.id;btn.className='matchapp-topic-choice';
            btn.textContent=quickLabel(row);
            btn.addEventListener('click',()=>{
                window.setMatchCriteria({cat:row.cat});
                document.dispatchEvent(new CustomEvent('matchapp:criteriachange',
                  {detail:window.getMatchCriteria()}));
            });
            host.appendChild(btn);
        });
        const more=document.createElement('button');
        more.type='button';more.className='matchapp-topic-choice';more.dataset.topicMore='1';
        more.textContent='＋ '+tr('topic.more','All topics & formats');
        more.setAttribute('aria-pressed','false');
        more.addEventListener('click',()=>{
            const native=document.getElementById('q-category'),wrap=native?.parentElement;
            if(!wrap)return;
            setFieldOpen(wrap, true);
            const chips=wrap.querySelector('.crit-chips');
            if(chips){chips.dataset.expanded='1';renderField(native,'cat');}
            window.MatchAppActivatedScroll?.toStart(wrap,{behavior:'auto'}) ?? wrap.scrollIntoView({behavior:'auto',block:'start'});
        });
        host.appendChild(more);
        const desc=document.getElementById('matchapp-topic-description')||document.createElement('p');
        desc.id='matchapp-topic-description';desc.className='matchapp-topic-description';
        desc.setAttribute('aria-live','polite');
        primary.parentElement.insertBefore(host,primary);
        host.insertAdjacentElement('afterend',desc);
        syncTopicQuick();
    }

    function init() {
        load();
        renderBudget = window.MatchAppWatchTime?.mount(document.getElementById('watch-budget'), value => {
            maxMinutes = value;
            renderBudget(value);
            window.clearMatchRecovery?.();
            document.dispatchEvent(new CustomEvent('matchapp:criteriachange', {detail:window.getMatchCriteria()}));
        });
    const rematch = new URLSearchParams(location.search).get('rematch');
    if (rematch === 'new') FIELDS.forEach(f => { state[f.key]=[]; });
    if (rematch === 'same') {
        try { const previous=JSON.parse(localStorage.getItem('match_rematch_criteria') || '{}');
            FIELDS.forEach(f=>{if(Array.isArray(previous[f.key]))state[f.key]=previous[f.key];});
            if (renderBudget) maxMinutes = window.MatchAppWatchTime.limit(previous.maxMinutes);
        } catch (_) {}
    }
    if (rematch) { const form=document.getElementById('questionnaire-box');if(form){form.style.display='block';if(window.MatchAppScrollGate?.canAutoScroll?.())window.MatchAppActivatedScroll?.toStart(form,{initial:true}) ?? form.scrollIntoView({behavior:'auto',block:'start'});} }
        normalizeCategories();
        reconcileConflicts();
        FIELDS.forEach(mountField);
        mountTopicQuick();
        renderAll();
    }

    // Home loads this after the complete form and app.js. Mount immediately
    // rather than waiting for every later unrelated script to download. Early
    // taps must reach the same multi-choice controls used after a warm load.
    if (document.getElementById('q-category') || document.readyState !== 'loading') init();
    else document.addEventListener('DOMContentLoaded', init, {once:true});

    // Labels live in the HTML and are translated in place by i18n.js, so the
    // only correct response to a language change is to re-read them.
    document.addEventListener('matchapp:langchange', renderAll);
    document.addEventListener('matchapp:optionspruned', renderAll);
})();
