'use strict';

// Obre un GPX al navegador i en calcula les dades. El fitxer no s'envia enlloc:
// al mòbil només se'n desa el perfil, reduït, amb una clau per ruta.
const CLAU_GPX = 'aneto-gpx-';
const PAS = 20; // metres entre punts del perfil
const MIDA_MAX = 25e6; // bytes

class ErrorGpx extends Error {}

function metresEntre(a, b) {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r);
  return Math.hypot(x, (b.lat - a.lat) * r) * 6371000;
}

function llegeixGpx(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new ErrorGpx('Aquest fitxer no és un GPX vàlid.');
  const tots = (n) => [...doc.getElementsByTagNameNS('*', n)];
  let nodes = tots('trkpt');
  if (nodes.length < 2) nodes = tots('rtept');
  const punts = [];
  for (const n of nodes) {
    const lat = parseFloat(n.getAttribute('lat')); const lon = parseFloat(n.getAttribute('lon'));
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) continue;
    const e = [...n.children].find((c) => c.localName === 'ele');
    punts.push({ lat, lon, alt: e ? parseFloat(e.textContent) : NaN });
  }
  if (punts.length < 2) throw new ErrorGpx('Aquest GPX no porta cap track, només punts solts.');
  const amb = punts.filter((p) => Number.isFinite(p.alt)).length;
  if (amb < punts.length / 2) throw new ErrorGpx('Aquest GPX no porta altituds, i sense elles no es pot fer el perfil.');
  return punts;
}

// Perfil a intervals regulars i suavitzat (100 m), perquè el soroll del GPS no infli el desnivell
function perfilDe(punts) {
  const d = [0];
  for (let i = 1; i < punts.length; i++) d.push(d[i - 1] + metresEntre(punts[i - 1], punts[i]));
  const bons = punts.map((p, i) => [d[i], p.alt]).filter((p) => Number.isFinite(p[1]));
  const total = d[d.length - 1];
  if (total < 100) throw new ErrorGpx('El track d’aquest GPX és massa curt.');
  const pas = Math.max(PAS, total / 10000);
  const n = Math.max(2, Math.round(total / pas));
  const cru = []; let j = 0;
  for (let i = 0; i <= n; i++) {
    const x = total * i / n;
    while (j < bons.length - 2 && bons[j + 1][0] < x) j++;
    const [x0, a0] = bons[j]; const [x1, a1] = bons[Math.min(j + 1, bons.length - 1)];
    cru.push(x1 > x0 ? a0 + (a1 - a0) * Math.min(1, Math.max(0, (x - x0) / (x1 - x0))) : a0);
  }
  const alt = cru.map((_, i) => {
    const k = Math.min(2, i, cru.length - 1 - i); // finestra simètrica: no retalla els extrems
    const tros = cru.slice(i - k, i + k + 1);
    return tros.reduce((s, v) => s + v, 0) / tros.length;
  });
  return { total, alt };
}

function dadesDe({ total, alt }) {
  let puja = 0; let baixa = 0; let ref = alt[0];
  for (const a of alt) { // només compta canvis de 5 m o més
    if (a - ref >= 5) { puja += a - ref; ref = a; } else if (ref - a >= 5) { baixa += ref - a; ref = a; }
  }
  const pas = total / (alt.length - 1); const salt = Math.max(1, Math.round(200 / pas)); let dret = 0;
  for (let i = salt; i < alt.length; i++) dret = Math.max(dret, (alt[i] - alt[i - salt]) / (salt * pas));
  const v = puja / 350 + baixa / 1200; const h = total / 4500;
  return {
    km: total / 1000, puja, baixa, max: alt.reduce((a, b) => Math.max(a, b)), min: alt.reduce((a, b) => Math.min(a, b)),
    dret: Math.atan(dret) * 180 / Math.PI, hores: Math.max(v, h) + Math.min(v, h) / 2,
  };
}

function redueix({ total, alt }) {
  const n = Math.min(400, alt.length - 1);
  return { total, alt: Array.from({ length: n + 1 }, (_, i) => Math.round(alt[Math.round(i * (alt.length - 1) / n)])) };
}

const valid = (t) => t && typeof t.nom === 'string' && t.perfil?.total > 0 && Array.isArray(t.perfil.alt) && t.perfil.alt.length > 1
  && t.perfil.alt.every(Number.isFinite) && Object.values(t.dades ?? { x: NaN }).every(Number.isFinite);

// Munta el botó i el resultat dins de «caixa». «fitxa» són els metres de la ressenya.
function muntaGpx(caixa, id, fitxa) {
  let track = null; let marca = null;
  try { const t = JSON.parse(localStorage.getItem(CLAU_GPX + id)); if (valid(t)) track = t; } catch { /* sense dades o sense permís */ }

  caixa.innerHTML = `<h4>El teu GPX</h4><div class="resultat" hidden><p class="fitxer"></p><svg tabindex="0" role="img"></svg><p class="lectura nota"></p><dl></dl><p class="compara"></p>
    <p class="nota">El pendent és el de la traça, no el del vessant: no serveix per valorar el perill d’allaus. Les hores són una estimació sense parades.</p></div>
    <p class="fila-gpx"><button type="button" class="obre" id="obre-${id}">Obre un GPX</button><button type="button" class="treu" id="treu-${id}">Treu-lo</button></p>
    <input type="file" id="gpx-${id}" hidden aria-label="Fitxer GPX"><p class="error" role="alert"></p><p class="nota buit">En veuràs el perfil, el desnivell i el pendent. El fitxer no surt del teu mòbil.</p>`;
  const q = (s) => caixa.querySelector(s); const svg = q('svg');

  function dibuixa() {
    const w = svg.clientWidth; const h = svg.clientHeight;
    if (!track || !w) return;
    const { alt, total } = track.perfil; const { max, min } = track.dades;
    const X = (i) => i / (alt.length - 1) * w; const Y = (a) => h - 24 - (a - min) / Math.max(50, max - min) * (h - 52);
    const linia = alt.map((a, i) => `${X(i).toFixed(1)},${Y(a).toFixed(1)}`).join(' ');
    const cim = alt.indexOf(alt.reduce((a, b) => Math.max(a, b))); const cx = X(cim);
    const anc = cx < 40 ? 'start' : cx > w - 40 ? 'end' : 'middle';
    let s = `<polygon class="area" points="0,${h - 20} ${linia} ${w},${h - 20}"/><polyline class="ruta" points="${linia}"/>
      <text x="${cx}" y="${Y(alt[cim]) - 9}" text-anchor="${anc}">${milers(max)} m</text><text x="0" y="${h - 3}">0 km</text><text x="${w}" y="${h - 3}" text-anchor="end">${coma((total / 1000).toFixed(1))} km</text>`;
    if (marca != null) s += `<line x1="${X(marca)}" x2="${X(marca)}" y1="0" y2="${h - 20}"/><circle cx="${X(marca)}" cy="${Y(alt[marca])}" r="6"/>`;
    svg.innerHTML = s;
    q('.lectura').textContent = marca == null ? 'Toca el perfil per veure l’altitud a cada punt.' : `Km ${coma((total * marca / (alt.length - 1) / 1000).toFixed(1))}: ${milers(alt[marca])} m`;
  }

  function pinta() {
    q('.resultat').hidden = !track; q('.treu').hidden = !track; q('.buit').hidden = !!track;
    q('.obre').textContent = track ? 'Canvia’l' : 'Obre un GPX';
    if (!track) return;
    const d = track.dades;
    q('.fitxer').textContent = track.nom;
    svg.setAttribute('aria-label', `Perfil del track: de ${milers(d.min)} a ${milers(d.max)} metres`);
    q('dl').innerHTML = [['Distància', `${coma(d.km.toFixed(1))} km`], ['Pujada', `${milers(d.puja)} m`], ['Baixada', `${milers(d.baixa)} m`], ['Altitud', `${milers(d.min)}–${milers(d.max)} m`], ['Tram més dret (200 m)', `${Math.round(d.dret)}°`], ['En moviment', `${coma((Math.round(d.hores * 2) / 2).toFixed(1))} h`]]
      .map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    const dif = d.puja - fitxa;
    q('.compara').textContent = Math.abs(dif) <= fitxa * .15 ? `Quadra amb els ${milers(fitxa)} m de la fitxa.`
      : `El track fa ${milers(Math.abs(dif))} m ${dif > 0 ? 'més' : 'menys'} de pujada que la fitxa (${milers(fitxa)} m). Comprova que sigui la mateixa ruta i el mateix punt de sortida.`;
    dibuixa();
  }

  q('.obre').onclick = () => q('input').click();
  q('input').onchange = async (ev) => {
    const f = ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    q('.error').textContent = '';
    try {
      if (f.size > MIDA_MAX) throw new ErrorGpx('Aquest fitxer és massa gros per ser un GPX d’una ruta.');
      const p = perfilDe(llegeixGpx(await f.text()));
      track = { nom: f.name.slice(0, 80), perfil: redueix(p), dades: dadesDe(p) }; marca = null;
      pinta();
      try { localStorage.setItem(CLAU_GPX + id, JSON.stringify(track)); } catch { q('.error').textContent = 'El pots veure ara, però aquest navegador no deixa desar-lo.'; }
    } catch (err) {
      q('.error').textContent = err instanceof ErrorGpx ? err.message : 'No s’ha pogut llegir el fitxer.';
    }
  };
  q('.treu').onclick = () => {
    track = null; marca = null; q('.error').textContent = '';
    try { localStorage.removeItem(CLAU_GPX + id); } catch { /* no hi havia res desat */ }
    pinta(); q('.obre').focus();
  };
  const mou = (i) => { marca = Math.min(track.perfil.alt.length - 1, Math.max(0, i)); dibuixa(); };
  const toca = (ev) => { const r = svg.getBoundingClientRect(); mou(Math.round((ev.clientX - r.left) / r.width * (track.perfil.alt.length - 1))); };
  svg.onpointerdown = toca; svg.onpointermove = toca;
  svg.onkeydown = (ev) => {
    const pas = { ArrowLeft: -4, ArrowRight: 4 }[ev.key]; if (!pas) return;
    ev.preventDefault(); mou((marca ?? 0) + pas);
  };
  pinta();
  new ResizeObserver(dibuixa).observe(svg);
}
