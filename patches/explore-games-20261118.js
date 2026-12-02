/* Add MEMORUNA and Reels Forge cards under Explore. Skip if already present. */
(function () {
  'use strict';
  if (!/\/explore(\.html)?\/?$/.test(location.pathname)) return;
  if (document.getElementById('ma-explore-games')) return;
  var main = document.getElementById('explore-main');
  if (!main) return;
  var wrap = document.createElement('div');
  wrap.id = 'ma-explore-games';
  wrap.className = 'explore-games';
  wrap.innerHTML = '<a class="explore-game-card" href="https://play.google.com/store/apps/details?id=com.jonas.luminamatch"><img src="/assets/brand/memoruna-icon.webp" width="72" height="72" alt=""><h3>MEMORUNA <span class="badge">Google Play</span></h3><p>Find matching pairs in the official Android memory game by Jonas Junior.</p></a><article class="explore-game-card"><img src="/reelforge/email/reelforge_icon.jpg" width="72" height="72" alt=""><h3>Reels Forge <span class="badge">Coming soon</span></h3><p>A cinema-themed game by Jonas Junior.</p></article>';
  var hero = main.querySelector('.ref-explore-hero');
  if (hero) hero.insertAdjacentElement('afterend', wrap);
  else main.prepend(wrap);
})();
