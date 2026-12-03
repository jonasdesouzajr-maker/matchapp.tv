/* Layout force via script — overrides grid after load */
(function () {
  'use strict';
  if (/^\/(kids|private-voice|oauth)(\/|$)/.test(location.pathname)) return;
  function force() {
    var container = document.querySelector('section.container');
    if (container) {
      container.style.setProperty('display', 'flex', 'important');
      container.style.setProperty('flex-direction', 'column', 'important');
      var browserHome = document.documentElement.classList.contains('ma-plain-browser') && document.body.classList.contains('page-home');
      container.style.setProperty('gap', browserHome ? 'clamp(12px, 1.5vw, 16px)' : '32px', 'important');
    }
    document.body.style.setProperty('padding-bottom', '180px', 'important');
    var halloween = document.getElementById('ma-halloween-promo');
    if (halloween) {
      halloween.style.setProperty('margin-bottom', '48px', 'important');
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', force);
  } else {
    force();
  }
  setTimeout(force, 500);
  setTimeout(force, 1500);
})();
