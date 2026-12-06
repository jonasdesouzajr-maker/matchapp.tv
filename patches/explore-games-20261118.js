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
  var section = document.createElement('section');
  section.className = 'explore-publisher';
  section.setAttribute('aria-labelledby', 'explore-publisher-title');
  section.innerHTML = '<div class="explore-publisher-heading"><h2 id="explore-publisher-title">More from Adv_Dev_Ops by Jonas Junior</h2><a href="https://play.google.com/store/apps/developer?id=Adv_Dev_Ops+by+Jonas+Junior" target="_blank" rel="noopener noreferrer">View all apps on Google Play</a></div>';
  var wrap = document.createElement('div');
  wrap.id = 'ma-explore-games';
  wrap.className = 'explore-games';
  wrap.innerHTML = '<a class="explore-game-card" href="https://play.google.com/store/apps/details?id=com.reelforge.cinemaclash" target="_blank" rel="noopener noreferrer" aria-label="Download ReelForge: Cinema Clash 3D on Google Play"><img src="/reelforge/email/reelforge_icon.jpg" width="72" height="72" alt=""><h3>ReelForge: Cinema Clash 3D <span class="badge">Google Play</span></h3><p>Choose your hero and take on a cinematic 3D adventure across 15 chapters and 150 stages.</p></a><a class="explore-game-card" href="https://play.google.com/store/apps/details?id=com.jonas.luminamatch" target="_blank" rel="noopener noreferrer" aria-label="Download MEMORUNA: Animal Memory Game on Google Play"><img src="/assets/brand/memoruna-icon.webp" width="72" height="72" alt=""><h3>MEMORUNA <span class="badge">Google Play</span></h3><p>Find matching animal pairs in the woodland memory game by Jonas Junior.</p></a>';
  section.appendChild(wrap);
  var hero = main.querySelector('.ref-explore-hero');
  if (hero) hero.insertAdjacentElement('afterend', section);
  else main.prepend(section);
})();
