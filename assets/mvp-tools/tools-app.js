(function () {
  "use strict";
  var lang = document.documentElement.lang.indexOf("en") === 0 ? "en" : "pt";
  var T = {
    pt: { results: "resultado(s)", none: "Nenhum título do catálogo protótipo combina com esses filtros. Afrouxe o tempo ou a escuridão máxima.", min: "min", ep: "por episódio (aprox.)", group: "grupo", comfort: "conforto", darkness: "escuridão", energy: "energia", origin: "Origem", language: "Idioma original", verify: "Verificar disponibilidade no seu país", checked: "Última verificação: verificação no app", notes: "Notas de conteúdo (sem spoiler)" },
    en: { results: "result(s)", none: "No title in the prototype catalogue matches these filters. Loosen the time or maximum darkness.", min: "min", ep: "per episode (approx.)", group: "group fit", comfort: "comfort", darkness: "darkness", energy: "energy", origin: "Origin", language: "Original language", verify: "Check availability in your country", checked: "Last checked: check in the app", notes: "Content notes (spoiler-free)" }
  }[lang];
  var form = document.getElementById("filters");
  if (!form || !window.MATCHAPP_TITLES) return;
  var out = document.getElementById("results");
  var count = document.getElementById("result-count");
  var mode = document.body.getAttribute("data-tool") || "hub";
  function val(id) { var el = document.getElementById(id); return el ? el.value : ""; }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function score(t) {
    var maxMin = Number(val("max-minutes") || 240);
    var energy = Number(val("energy") || 0);
    var s = t.groupFit * 8 + t.comfort * 5 - t.darkness * 2;
    if (mode === "time47") s += Math.max(0, 60 - Math.abs(maxMin - t.minutes));
    if (mode === "mom") s += t.comfort * 10 - t.darkness * 8;
    if (mode === "couple") s += t.groupFit * 12;
    if (mode === "spoiler") s += (6 - t.darkness) * 4;
    if (energy) s -= Math.abs(t.energy - energy) * 9;
    return s;
  }
  function matches(t) {
    var q = norm(val("query")), veto = norm(val("veto"));
    var hay = norm([t.title, t.originalTitle, t.type, t.country, t.languageLabel, t.moods.join(" "), t.spoilerSafeSynopsis].join(" "));
    if (q && hay.indexOf(q) === -1) return false;
    if (veto && hay.indexOf(veto) !== -1) return false;
    if (val("type") && t.type !== val("type")) return false;
    if (val("country") && t.country !== val("country")) return false;
    if (val("language") && t.language !== val("language")) return false;
    if (t.minutes > Number(val("max-minutes") || 240)) return false;
    if (t.darkness > Number(val("max-darkness") || 5)) return false;
    if (t.comfort < Number(val("min-comfort") || 1)) return false;
    return true;
  }
  function card(t) {
    var dna = Object.keys(t.dna).map(function (k) {
      return '<div>' + esc(k) + ' ' + t.dna[k] + '<div class="bar" aria-hidden="true"><i style="width:' + t.dna[k] + '%"></i></div></div>';
    }).join("");
    var dur = t.minutes + " " + T.min + (t.type === "Série" || t.type === "Series" ? " " + T.ep : "");
    return '<article class="card"><h3>' + esc(t.title) + ' <span class="meta">(' + t.year + ')</span></h3>' +
      '<p class="meta">' + esc(t.type) + ' · ' + dur + ' · ' + T.group + ' ' + t.groupFit + '/5 · ' + T.comfort + ' ' + t.comfort + '/5 · ' + T.darkness + ' ' + t.darkness + '/5 · ' + T.energy + ' ' + t.energy + '/5</p>' +
      '<p>' + esc(lang === "en" && t.synopsisEn ? t.synopsisEn : t.spoilerSafeSynopsis) + '</p>' +
      '<p>' + t.moods.map(function (m) { return '<span class="pill">' + esc(m) + '</span>'; }).join("") + '</p>' +
      '<p class="meta"><strong>' + T.notes + ':</strong> ' + esc(t.contentNotes.join(" · ")) + '</p>' +
      '<p class="meta">' + T.origin + ': ' + esc(lang === 'en' && t.countryEn ? t.countryEn : t.country) + ' · ' + T.language + ': ' + esc(lang === 'en' && t.languageLabelEn ? t.languageLabelEn : t.languageLabel) + '</p>' +
      '<div class="dna">' + dna + '</div>' +
      '<p class="availability"><strong>' + T.verify + '</strong> — ' + T.checked + ' <span data-checked-at=""></span></p></article>';
  }
  function render() {
    var list = window.MATCHAPP_TITLES.filter(matches).sort(function (a, b) { return score(b) - score(a); }).slice(0, 12);
    var minOut = document.getElementById("max-minutes-out");
    if (minOut) minOut.textContent = val("max-minutes");
    count.textContent = list.length + " " + T.results;
    out.innerHTML = list.length ? list.map(card).join("") : '<p class="notice">' + T.none + "</p>";
    try {
      var params = new URLSearchParams(new FormData(form));
      history.replaceState(null, "", location.pathname + "?" + params.toString());
    } catch (e) { /* file:// or old browser: filters still work */ }
  }
  // Restore shared filter links (?max-minutes=47&...)
  try {
    var params = new URLSearchParams(location.search);
    params.forEach(function (v, k) { if (k === "__proto__" || k === "constructor" || k === "prototype") return; var el = form.elements.namedItem(k); if (el) el.value = v; });
  } catch (e) { /* ignore */ }
  form.addEventListener("input", render);
  form.addEventListener("change", render);
  form.addEventListener("submit", function (e) { e.preventDefault(); render(); });
  var reset = document.getElementById("reset-filters");
  if (reset) reset.addEventListener("click", function () { form.reset(); render(); });
  render();
})();
