/* Use the displayed local clock and runtimes only. No account, tracking or AI requests. */
(() => {
  'use strict';
  const planner = document.querySelector('[data-watch-plan]');
  if (!planner) return;

  const start = planner.querySelector('input[type="time"]');
  const pair = planner.querySelector('input[type="checkbox"]');
  const cards = [...document.querySelectorAll('[data-minutes]')];
  const update = () => {
    const valid = /^([01]\d|2[0-3]):[0-5]\d$/.test(start.value);
    const [hour, minute] = start.value.split(':').map(Number);
    for (const card of cards) {
      const duration = Number(pair?.checked ? card.dataset.pair : card.dataset.minutes);
      const total = hour * 60 + minute + duration;
      const output = card.querySelector('output');
      const time = [Math.floor(total / 60) % 24, total % 60]
        .map(value => String(value).padStart(2, '0')).join(':');
      output.textContent = valid ? time + (total >= 1440 ? ' ' + planner.dataset.tomorrow : '') : '—';
    }
  };
  planner.hidden = false;
  document.querySelectorAll('[data-schedule]').forEach(item => { item.hidden = false; });
  start.addEventListener('input', update);
  start.addEventListener('change', update);
  pair?.addEventListener('change', update);
  window.addEventListener('pageshow', update);
  update();
})();
