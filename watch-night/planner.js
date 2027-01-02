(() => {
  'use strict';

  const form = document.getElementById('watch-plan');
  const field = name => form.elements.namedItem(name);
  const result = document.getElementById('plan-result');
  const matchLink = document.getElementById('plan-match');
  const share = document.getElementById('share-plan');
  const manualLink = document.getElementById('share-url');
  const status = document.getElementById('share-status');
  const languageLink = document.getElementById('planner-language');
  const strings = JSON.parse(document.getElementById('planner-strings').textContent);
  const locale = document.documentElement.lang;
  const number = new Intl.NumberFormat(locale);
  const clock = new Intl.DateTimeFormat(locale, {
    hour: '2-digit', minute: '2-digit', timeZone: 'UTC'
  });
  const day = 24 * 60;

  function timeValue(text) {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text)) return NaN;
    const [hour, minute] = text.split(':').map(Number);
    return hour * 60 + minute;
  }

  function clockInput(minutes) {
    return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, '0')).join(':');
  }

  function integer(text, min, max) {
    if (!/^\d{1,4}$/.test(text)) return NaN;
    const value = Number(text);
    return value >= min && value <= max ? value : NaN;
  }

  function readPlan() {
    const start = timeValue(field('start').value);
    const end = timeValue(field('end').value);
    const buffer = integer(field('buffer').value, 0, 240);
    const runtime = integer(field('runtime').value, 1, 600);
    const mode = field('mode').value;
    if (![start, end, buffer, runtime].every(Number.isFinite) || !['film', 'episodes'].includes(mode)) {
      return { error: 'invalid' };
    }
    if (start === end) return { error: 'sameTime' };
    const windowMinutes = (end - start + day) % day;
    if (buffer > windowMinutes) return { error: 'bufferTooLong' };
    return { start, end, buffer, runtime, mode, minutes: windowMinutes - buffer };
  }

  function planHash(plan) {
    return 'p=' + [plan.start, plan.end, plan.buffer, plan.runtime, Number(plan.mode === 'episodes')].join('.');
  }

  function clockLabel(minutes) {
    const date = new Date(Date.UTC(2000, 0, 1, 0, minutes));
    const offset = minutes < 0 ? strings.previousDay : minutes >= day ? strings.nextDay : '';
    return clock.format(date) + (offset ? ' ' + offset : '');
  }

  function updateMatchLink(minutes) {
    if (!matchLink) return;
    matchLink.hidden = !(minutes > 0);
    if (matchLink.hidden) {
      matchLink.removeAttribute('href');
      return;
    }
    // Pass just the available viewing budget. Never send clock times or share parameters.
    const query = new URLSearchParams();
    if (locale === 'pt-BR') query.set('lang', locale);
    query.set('minutes', String(minutes));
    matchLink.href = '/?' + query + '#matcher';
    matchLink.textContent = matchLink.dataset.label.replace('{minutes}', number.format(minutes));
  }

  function render() {
    manualLink.hidden = true;
    status.textContent = '';
    const plan = readPlan();
    updateMatchLink(plan.minutes);
    share.disabled = Boolean(plan.error);
    languageLink.hash = plan.error ? '' : planHash(plan);
    if (plan.error) {
      result.textContent = strings[plan.error];
      return;
    }
    const { start, buffer, runtime, mode, minutes } = plan;
    const episodes = mode === 'episodes';
    const count = episodes ? Math.floor(minutes / runtime) : 1;
    const remaining = minutes - count * runtime;
    const end = start + buffer + count * runtime;
    const finish = clockLabel(end);
    // Subtract the full movie and all breaks from the cutoff, including across midnight.
    const latest = clockLabel(start + minutes - runtime);
    const values = { minutes, runtime, buffer, count, remaining: Math.max(0, remaining), over: Math.max(0, runtime - minutes) };
    const template = episodes ? (count ? strings.episodes : strings.noneFit) :
      (remaining >= 0 ? strings.filmFits : strings.filmOver);
    const parts = template.replace(/\{(minutes|runtime|buffer|count|remaining|over|latest)\}/g,
      (_, key) => key === 'latest' ? latest : number.format(values[key])).split('{finish}');
    result.textContent = parts[0];
    if (parts.length > 1) {
      const time = document.createElement('strong');
      time.textContent = finish;
      result.append(time, parts[1]);
    }
  }

  // Shared fragments contain only five bounded numbers, never personal or account data.
  function restore() {
    const match = /^#p=(\d{1,4})\.(\d{1,4})\.(\d{1,3})\.(\d{1,3})\.([01])$/.exec(location.hash);
    if (!match) return;
    const [start, end, buffer, runtime, mode] = match.slice(1).map(Number);
    if (start >= day || end >= day || start === end || buffer > 240 ||
        runtime < 1 || runtime > 600 || buffer > (end - start + day) % day) return;
    field('start').value = clockInput(start);
    field('end').value = clockInput(end);
    field('buffer').value = String(buffer);
    field('runtime').value = String(runtime);
    field('mode').value = mode ? 'episodes' : 'film';
  }

  share.addEventListener('click', async () => {
    const plan = readPlan();
    if (plan.error) return;
    const url = new URL(location.pathname, location.origin);
    url.hash = planHash(plan);
    status.textContent = '';
    manualLink.hidden = true;
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url: url.href });
        status.textContent = strings.shared;
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(url.href);
        status.textContent = strings.copied;
        return;
      } catch { /* Some WebViews require copying manually. */ }
    }
    manualLink.value = url.href;
    manualLink.hidden = false;
    manualLink.focus();
    manualLink.select();
    status.textContent = strings.copyManually;
  });

  document.getElementById('start-now')?.addEventListener('click', () => {
    const now = new Date();
    field('start').value = clockInput(now.getHours() * 60 + now.getMinutes());
    render();
  });
  form.addEventListener('input', render);
  form.addEventListener('submit', event => {
    event.preventDefault();
    render();
  });
  document.querySelectorAll('.wn-examples a[href^="#p="]').forEach(example => {
    example.addEventListener('click', event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (location.hash !== example.hash) history.replaceState(null, '', example.hash);
      restore();
      render();
      field('start').focus();
    });
  });
  window.addEventListener('hashchange', () => { restore(); render(); });
  restore();
  render();
})();
