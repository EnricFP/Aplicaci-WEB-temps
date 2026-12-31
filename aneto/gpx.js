'use strict';

// Mapa i perfil de cada ruta. Hi surt el traçat orientatiu de tracats.js o, si
// l'usuari obre un GPX, el seu track. El fitxer no s'envia enlloc:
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
  const cru = []; const linia = []; let j = 0; let t = 0;
  for (let i = 0; i <= n; i++) {
    const x = total * i / n;
    while (t < d.length - 2 && d[t + 1] < x) t++;
    const f = d[t + 1] > d[t] ? Math.min(1, (x - d[t]) / (d[t + 1] - d[t])) : 0;
    linia.push([punts[t].lat + (punts[t + 1].lat - punts[t].lat) * f, punts[t].lon + (punts[t + 1].lon - punts[t].lon) * f]);
    while (j < bons.length - 2 && bons[j + 1][0] < x) j++;
    const [x0, a0] = bons[j]; const [x1, a1] = bons[Math.min(j + 1, bons.length - 1)];
    cru.push(x1 > x0 ? a0 + (a1 - a0) * Math.min(1, Math.max(0, (x - x0) / (x1 - x0))) : a0);
  }
  const alt = cru.map((_, i) => {
    const k = Math.min(2, i, cru.length - 1 - i); // finestra simètrica: no retalla els extrems
    const tros = cru.slice(i - k, i + k + 1);
    return tros.reduce((s, v) => s + v, 0) / tros.length;
  });
  return { total, alt, linia };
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

function redueix({ total, alt, linia }) {
  const n = Math.min(400, alt.length - 1);
  const quins = Array.from({ length: n + 1 }, (_, i) => Math.round(i * (alt.length - 1) / n));
  return { total, alt: quins.map((i) => Math.round(alt[i])), linia: quins.map((i) => linia[i].map((v) => Math.round(v * 1e5) / 1e5)) };
}

const valid = (t) => t && typeof t.nom === 'string' && t.perfil?.total > 0 && Array.isArray(t.perfil.alt) && t.perfil.alt.length > 1
  && t.perfil.alt.every(Number.isFinite) && Object.values(t.dades ?? { x: NaN }).every(Number.isFinite)
  && t.perfil.linia?.length === t.perfil.alt.length && t.perfil.linia.every((p) => p.length === 2 && p.every(Number.isFinite));

// GPX oberts, per ruta. Compartits entre la fitxa i la setmana.
const gpxs = {};
function gpxDe(id) {
  if (!(id in gpxs)) {
    gpxs[id] = null;
    try { const t = JSON.parse(localStorage.getItem(CLAU_GPX + id)); if (valid(t)) gpxs[id] = t; } catch { /* sense dades o sense permís */ }
  }
  return gpxs[id];
}

// Rutes que comparteixen mapa, i avisos propis
const TRACAT_DE = { carlitpla: 'carlit' };
const AVISOS = {
  carlit: 'Dibuixat només fins als estanys (2.350 m): més amunt el relleu disponible no reflecteix els pendents reals.',
  finestrelles: 'El mapa mostra l’opció per la carena; la ressenya puja per la coma sud.',
  aneto: 'Passa pel Portillón Inferior. La línia bona a la glacera canvia cada any: pregunteu-la al refugi.',
};
AVISOS.carlitpla = AVISOS.carlit;

// Munta el mapa i el perfil dins de «caixa». Amb «fitxa» també hi ha els botons del GPX.
function muntaMapa(caixa, id, { fitxa }) {
  const tracat = TRACATS[TRACAT_DE[id] ?? id];
  const base = tracat && { nom: '', perfil: { total: tracat.km * 1000, alt: tracat.alt, linia: tracat.linia } };
  if (base) base.dades = dadesDe(base.perfil);
  const metres = RUTES[id]?.m ?? 1665;
  let track; let marca = null; let mapa = null; let capes = null; let punt = null;
  const fi = new AbortController();

  caixa.innerHTML = `<div class="resultat"><div class="marc"><div class="barra-mapa"><p class="fitxer"></p><button type="button" class="amplia">Amplia</button></div><div class="mapa"></div>
      <div class="sota"><p class="lectura" aria-live="polite"></p><svg tabindex="0" role="img"></svg></div></div>
      <p class="pendents nota"><i style="background:#f7cd46"></i>30–35°<i style="background:#f08228"></i>35–40°<i style="background:#d63232"></i>40–45°<i style="background:#8c3ca0"></i>més de 45°</p>
      <p class="error mapa-error" role="status"></p><p class="nota avis-mapa"></p><dl></dl><p class="compara"></p></div>
    ${fitxa ? `<p class="fila-gpx"><button type="button" class="obre" id="obre-${id}">Obre un GPX</button><button type="button" class="treu" id="treu-${id}">Treu-lo</button></p>
    <input type="file" id="gpx-${id}" hidden aria-label="Fitxer GPX"><p class="error gpx-error" role="alert"></p><p class="nota buit">Si obres el GPX d’una ressenya, el veuràs aquí amb el desnivell i el pendent. El fitxer no surt del teu mòbil.</p>` : ''}`;
  const q = (s) => caixa.querySelector(s); const svg = q('svg');

  function perfilSvg() {
    const w = svg.clientWidth; const h = svg.clientHeight;
    if (!track || !w) return;
    const { alt, total } = track.perfil; const { max, min } = track.dades;
    const X = (i) => i / (alt.length - 1) * w; const Y = (a) => h - 24 - (a - min) / Math.max(50, max - min) * (h - 48);
    const linia = alt.map((a, i) => `${X(i).toFixed(1)},${Y(a).toFixed(1)}`).join(' ');
    const cim = alt.indexOf(alt.reduce((a, b) => Math.max(a, b))); const cx = X(cim);
    const anc = cx < 40 ? 'start' : cx > w - 40 ? 'end' : 'middle';
    let s = `<polygon class="area" points="0,${h - 20} ${linia} ${w},${h - 20}"/><polyline class="ruta" points="${linia}"/>
      <text x="${cx}" y="${Y(alt[cim]) - 9}" text-anchor="${anc}">${milers(max)} m</text><text x="0" y="${h - 3}">0 km</text><text x="${w}" y="${h - 3}" text-anchor="end">${coma((total / 1000).toFixed(1))} km</text>`;
    if (marca != null) s += `<line x1="${X(marca)}" x2="${X(marca)}" y1="0" y2="${h - 20}"/><circle cx="${X(marca)}" cy="${Y(alt[marca])}" r="6"/>`;
    svg.innerHTML = s;
    q('.lectura').textContent = marca == null ? 'Toca el perfil o la línia per veure cada punt.' : `Km ${coma((total * marca / (alt.length - 1) / 1000).toFixed(1))}: ${milers(alt[marca])} m, +${milers(alt[marca] - alt[0])} m des de la sortida`;
    if (!mapa) return;
    if (marca == null) punt?.remove(); else punt = (punt ?? L.circleMarker([0, 0], { radius: 8, color: '#fff', weight: 3, fillColor: '#0f2350', fillOpacity: 1, interactive: false })).setLatLng(track.perfil.linia[marca]).addTo(mapa);
  }
  const mou = (i) => { marca = Math.min(track.perfil.alt.length - 1, Math.max(0, i)); perfilSvg(); };

  function creaMapa() {
    if (mapa || !track || !q('.mapa').clientWidth || typeof L === 'undefined') return;
    // Al mòbil un dit desplaça la pàgina i dos mouen el mapa; ampliat, n'hi ha prou amb un
    mapa = L.map(q('.mapa'), { dragging: !L.Browser.mobile, scrollWheelZoom: false, zoomSnap: 0.25, minZoom: 9, maxZoom: 17 });
    mapa.attributionControl.setPrefix(false);
    mapa.setView(track.perfil.linia[0], 13);
    const topo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: '© OpenStreetMap, SRTM | © OpenTopoMap (CC-BY-SA)' });
    if (tracat) {
      const relleu = L.imageOverlay(`mapes/${TRACAT_DE[id] ?? id}.webp`, tracat.marc, { attribution: '© OpenStreetMap', alt: '' }).addTo(mapa);
      L.control.layers({ Relleu: relleu, 'Topogràfic en línia': topo }).addTo(mapa);
      let falla = 0;
      topo.on('loading', () => { falla = 0; q('.mapa-error').textContent = ''; });
      topo.on('tileerror', () => { if (++falla === 3) { q('.mapa-error').textContent = 'No es pot carregar el mapa en línia. Torna a «Relleu».'; } });
      relleu.on('add', () => { q('.mapa-error').textContent = ''; });
    } else topo.addTo(mapa);
    L.control.scale({ imperial: false }).addTo(mapa);
    pintaCapes();
  }

  function pintaCapes() {
    if (!mapa) return;
    capes?.remove(); punt?.remove(); punt = null; capes = L.layerGroup().addTo(mapa);
    const { linia } = track.perfil;
    L.polyline(linia, { color: '#fff', weight: 8, opacity: .8, interactive: false }).addTo(capes);
    const l = L.polyline(linia, { color: '#d6127e', weight: 4 }).addTo(capes);
    l.on('click mousemove', (ev) => {
      let millor = 0; let dist = Infinity;
      linia.forEach((p, i) => { const d = (p[0] - ev.latlng.lat) ** 2 + ((p[1] - ev.latlng.lng) * .74) ** 2; if (d < dist) { dist = d; millor = i; } });
      mou(millor);
    });
    const etiqueta = (p, text, classe) => L.marker(p, { interactive: false, keyboard: false, icon: L.divIcon({ className: `lloc-mapa ${classe}`, html: esc(text), iconSize: null }) }).addTo(capes);
    for (const [nom, lat, lon, coll] of tracat?.llocs ?? []) etiqueta([lat, lon], nom.split(' / ')[0], coll ? 'coll' : 'cim');
    L.circleMarker(linia[0], { radius: 7, color: '#fff', weight: 3, fillColor: '#1746a2', fillOpacity: 1, interactive: false }).addTo(capes);
    etiqueta(linia[0], 'Sortida', 'sortida');
    mapa.fitBounds(L.latLngBounds(linia), { padding: [28, 28], animate: false });
  }

  function pinta() {
    const meu = gpxDe(id); track = meu ?? base ?? null; marca = null;
    q('.resultat').hidden = !track;
    if (fitxa) { q('.treu').hidden = !meu; q('.buit').hidden = !!meu; q('.obre').textContent = meu ? 'Canvia el GPX' : 'Obre un GPX'; }
    if (!track) return;
    const d = track.dades;
    q('.fitxer').textContent = meu ? meu.nom : 'Traçat orientatiu, només la pujada';
    q('.pendents').hidden = !tracat;
    svg.setAttribute('aria-label', `Perfil: de ${milers(d.min)} a ${milers(d.max)} metres en ${coma(d.km.toFixed(1))} quilòmetres`);
    q('.avis-mapa').textContent = meu ? 'El pendent de sota és el de la traça, no el del vessant. Les hores són una estimació sense parades.'
      : `${AVISOS[id] ?? ''} Traçat calculat amb el relleu, no gravat a la muntanya: serveix per fer-vos una idea, no per seguir-lo. Els colors no hi mostren tots els pendents perillosos.`.trim();
    q('dl').hidden = !meu; q('.compara').hidden = !meu;
    if (meu) {
      q('dl').innerHTML = [['Distància', `${coma(d.km.toFixed(1))} km`], ['Pujada', `${milers(d.puja)} m`], ['Baixada', `${milers(d.baixa)} m`], ['Altitud', `${milers(d.min)}–${milers(d.max)} m`], ['Tram més dret (200 m)', `${Math.round(d.dret)}°`], ['En moviment', `${coma((Math.round(d.hores * 2) / 2).toFixed(1))} h`]]
        .map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
      const dif = d.puja - metres;
      q('.compara').textContent = Math.abs(dif) <= metres * .15 ? `Quadra amb els ${milers(metres)} m de la fitxa.`
        : `El track fa ${milers(Math.abs(dif))} m ${dif > 0 ? 'més' : 'menys'} de pujada que la fitxa (${milers(metres)} m). Comprova que sigui la mateixa ruta i el mateix punt de sortida.`;
    }
    creaMapa(); pintaCapes(); perfilSvg();
  }

  function amplia(si) {
    const m = q('.marc'); m.classList.toggle('gran', si); document.body.classList.toggle('mapa-obert', si);
    q('.amplia').textContent = si ? 'Tanca' : 'Amplia';
    if (!mapa) return;
    if (L.Browser.mobile) mapa.dragging[si ? 'enable' : 'disable']();
    mapa.scrollWheelZoom[si ? 'enable' : 'disable']();
    mapa.invalidateSize({ animate: false }); mapa.fitBounds(L.latLngBounds(track.perfil.linia), { padding: [28, 28], animate: false });
  }
  const gran = () => q('.marc').classList.contains('gran');
  q('.amplia').onclick = () => amplia(!gran());
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && gran()) amplia(false); }, { signal: fi.signal });
  document.addEventListener('gpx', (ev) => { if (ev.detail === id) pinta(); }, { signal: fi.signal });

  if (fitxa) {
    const canvia = (t) => { gpxs[id] = t; document.dispatchEvent(new CustomEvent('gpx', { detail: id })); };
    const error = q('.gpx-error');
    q('.obre').onclick = () => q('input[type=file]').click();
    q('input[type=file]').onchange = async (ev) => {
      const f = ev.target.files[0]; ev.target.value = '';
      if (!f) return;
      error.textContent = '';
      try {
        if (f.size > MIDA_MAX) throw new ErrorGpx('Aquest fitxer és massa gros per ser un GPX d’una ruta.');
        const p = perfilDe(llegeixGpx(await f.text()));
        const t = { nom: f.name.slice(0, 80), perfil: redueix(p), dades: dadesDe(p) };
        canvia(t);
        try { localStorage.setItem(CLAU_GPX + id, JSON.stringify(t)); } catch { error.textContent = 'El pots veure ara, però aquest navegador no deixa desar-lo.'; }
      } catch (err) {
        error.textContent = err instanceof ErrorGpx ? err.message : 'No s’ha pogut llegir el fitxer.';
      }
    };
    q('.treu').onclick = () => {
      error.textContent = '';
      try { localStorage.removeItem(CLAU_GPX + id); } catch { /* no hi havia res desat */ }
      canvia(null); q('.obre').focus();
    };
  }
  const toca = (ev) => { const r = svg.getBoundingClientRect(); mou(Math.round((ev.clientX - r.left) / r.width * (track.perfil.alt.length - 1))); };
  svg.onpointerdown = toca; svg.onpointermove = toca;
  svg.onkeydown = (ev) => {
    const pas = { ArrowLeft: -4, ArrowRight: 4 }[ev.key]; if (!pas) return;
    ev.preventDefault(); mou((marca ?? 0) + pas);
  };
  pinta();
  const obs = new ResizeObserver(() => { creaMapa(); mapa?.invalidateSize({ animate: false }); perfilSvg(); });
  obs.observe(svg); obs.observe(q('.mapa'));
  return { treu() { if (gran()) amplia(false); fi.abort(); obs.disconnect(); mapa?.remove(); } };
}
