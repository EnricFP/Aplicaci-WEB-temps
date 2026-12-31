'use strict';

const URL_APP = 'https://enricfp.github.io/Aplicaci-WEB-temps/aneto/';
const CLAU = 'aneto-v1';
const INICI = [2027, 0, 4]; // dilluns de la primera setmana
const DATES = ['2027-05-01', '2027-05-08', '2027-05-15', '2027-05-22', '2027-05-29'];
const DATA_PER_DEFECTE = '2027-05-15';

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const milers = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');

/* ---------- Pla ---------- */

// Sessions d'entre setmana per fase. {n} són minuts, ajustats al nivell.
const FASES = {
  adaptacio: {
    nom: 'Adaptació', text: 'Agafar el ritme sense fer-se mal. Has de poder parlar mentre entrenes.',
    forca: {
      gim: 'Escalfa 10 min. 3 × 12 de sentadilla, pes mort lleuger, pujada a calaix i bessons. 3 planxes de 30 s.',
      correr: 'Escalfa 10 min. 6 pujades de 30 s a ritme viu, baixant caminant. A casa: 3 × 12 sentadilles i 3 planxes de 30 s.',
    },
    motor: { gim: '{35} min suaus de cinta amb pendent, el·líptica o escales.', correr: '{35} min de córrer suau. Si cal, alterna-ho amb caminar.' },
  },
  base: {
    nom: 'Base', text: 'Hores suaus i força. És el que permet pujar moltes hores seguides.',
    forca: {
      gim: 'Escalfa 10 min. 4 × 8 de sentadilla i pes mort, 3 × 10 per cama de gambada i pujada a calaix. Planxa lateral 3 × 30 s.',
      correr: 'Escalfa 15 min. 8 pujades d’1 min fortes, baixant al trot. A casa: 3 × 10 gambades per cama i planxes.',
    },
    motor: { gim: '{50} min de cinta al 10–15 % de pendent, caminant de pressa i sense agafar-te.', correr: '{50} min suaus, millor per camí i amb desnivell.' },
  },
  forca: {
    nom: 'Força i ritme', text: 'Pugem la intensitat: aguantar un ritme de pujada exigent i protegir els quàdriceps a la baixada.',
    forca: {
      gim: 'Escalfa 10 min. 4 × 6 de sentadilla pesada, 4 × 8 de pes mort, 3 × 8 per cama de baixada lenta de calaix (3 s). Abdominals 10 min.',
      correr: 'Escalfa 15 min. 6 pujades de 2 min fortes i baixades controlades. A casa: 3 × 8 baixades lentes de graó per cama.',
    },
    motor: { gim: 'Escalfa 10 min. 4 × 8 min forts a cinta amb pendent o escales, amb 3 min suaus entremig.', correr: 'Escalfa 15 min. 4 × 8 min a ritme fort però sostingut, amb 3 min de trot entremig.' },
  },
  especific: {
    nom: 'Específic Aneto', text: 'Tot s’assembla al dia del cim: motxilla, sortir d’hora i pujades llargues.',
    forca: {
      gim: 'Escalfa 10 min. 3 × 6 de sentadilla, 3 × 12 per cama de pujada a calaix amb motxilla de 8 kg, 3 × 40 s de sentadilla a la paret.',
      correr: 'Escalfa 15 min. 5 pujades de 3 min fortes, baixant al trot. A casa: 3 × 40 s de sentadilla a la paret.',
    },
    motor: { gim: '{60} min de cinta al 15 % o escales amb motxilla de 6–8 kg.', correr: '{60} min per muntanya amb pujades llargues. Camina-les de pressa.' },
  },
  suau: {
    nom: 'Setmana suau', text: 'Menys volum per assimilar la feina. No la saltis ni la compensis.',
    forca: { gim: '2 × 10 de cada exercici habitual, amb menys pes. 15 min d’estiraments.', correr: '{25} min suaus i 4 progressions de 20 s.' },
    motor: { gim: '{30} min suaus a la màquina que vulguis.', correr: '{30} min molt suaus.' },
  },
  afinar: {
    nom: 'Afinar', text: 'La feina ja està feta. Ara toca dormir, menjar bé i arribar-hi descansats.',
    forca: { gim: '2 × 6 de sentadilla i calaix sense arribar a cansar-te. Mobilitat.', correr: '{25} min suaus i 4 pujades de 20 s.' },
    motor: { gim: '{30} min suaus amb 3 × 2 min vius.', correr: '{30} min suaus amb 3 × 2 min vius.' },
  },
};
const LLIURE = { gim: '{30} min suaus: bici, natació o mobilitat.', correr: '{30} min molt suaus, o caminar.' };

// m: metres del cap de setmana, sempre 700 o més. ruta2: la del diumenge, si són dos dies.
const S = (id, fase, ruta, m, titol, prova, ruta2) => ({ id, fase, ruta, m, titol, prova, ruta2 });
const BASE = [
  S('s1', 'adaptacio', 'cambraesp', 700, 'Primera foqueja', 'Regleu fixacions i pells. Cerca amb DVA a l’aparcament, tothom.'),
  S('s2', 'adaptacio', 'einavall', 735, 'Ritme còmode', 'Pugeu a un ritme que us deixi parlar. Voltes maria en pendent suau.'),
  S('s3', 'adaptacio', 'campcardos', 720, 'Primera vall llarga', 'Beure i menjar cada 30–45 min. Llegiu el butlletí junts abans de sortir.'),
  S('s4', 'suau', 'cambraesp', 700, 'Sortida còmoda i DVA', 'Sense pressa. Rescat complet amb cronòmetre: cercar, sondejar i palejar.'),
  S('s5', 'base', 'comador', 830, 'Guanyar alçada', 'Fins al coll de 2.750 m, sense el tram rocós. Voltes maria netes a banda i banda.'),
  S('s6', 'base', 'portella', 1000, 'Primers mil metres', 'Dia de fons. Ganivetes: poseu-les abans de necessitar-les.'),
  S('s7', 'base', 'puigmal', 1080, 'Primer cim gran', 'Apunteu quants metres per hora feu. L’objectiu són 300–350 m/h.'),
  S('s8', 'suau', 'campcardos', 720, 'Sortida còmoda i grampons', 'Caminar amb grampons i autodetenció amb piolet, en pendent curt i segur.'),
  S('s9', 'forca', 'petitperic', 1000, 'Cim nou al Capcir', 'Mireu si pugeu més de pressa que al Puigmal amb les mateixes sensacions.'),
  S('s10', 'forca', 'einapic', 1200, 'Dia llarg a Eina', 'Més de 17 km. Practiqueu orientació amb mapa i GPS.'),
  S('s11', 'forca', 'comador', 1565, 'Dos dies seguits', 'Dissabte 830 m i diumenge 735 m. Aprendre a pujar cansats.', 'einavall'),
  S('s12', 'suau', 'einavall', 735, 'Sortida còmoda i corda', 'Encordar-se, caminar encordats i nus de vuit. Millor amb un guia.'),
  S('s13', 'especific', 'puigmal', 1780, 'Cap de setmana gran', 'Dissabte 1.080 m i diumenge 700 m suaus. Tota la motxilla de l’Aneto.', 'cambraesp'),
  S('s14', 'especific', 'puigpedros', 1400, 'Puigpedrós', 'En un dia, sortint a trenc d’alba, o en dos amb nit a la vall.'),
  S('s15', 'suau', 'comador', 830, 'Sortida còmoda en neu primavera', 'Baixar bé en neu tova. Reviseu pells, cantells i grampons.'),
  S('s16', 'especific', 'finestrelles', 1230, 'Assaig general', 'Sortida de nit amb frontal i motxilla de l’Aneto. Si falta neu a baix, esquís a l’esquena.'),
  S('s17', 'especific', 'petitperic', 1830, 'Últim cap de setmana fort', 'Dissabte 1.000 m i diumenge 830 m. Decidiu si aneu a l’Aneto sols o amb guia.', 'comador'),
  S('s18', 'afinar', 'comador', 830, 'Última sortida, sense cansar-se', 'Molt suau. Proveu el material definitiu i mireu les condicions de l’Aneto.'),
  S('s19', 'afinar', null, 1665, 'Aneto, 3.404 m', 'Dissabte a La Renclusa. Diumenge, cim i baixada amb esquís.'),
];
const EXTRA1 = S('e1', 'forca', 'puigmalllo', 940, 'Consolidar el ritme', 'Ritme constant, amb parades de menys de 10 min.');
const EXTRA2 = S('e2', 'especific', 'negre', 1310, 'Un dia més llarg', 'Més de 20 km. Sortida de matinada.');

const dataDe = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
const sumaDies = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const diesEntre = (a, b) => Math.round((b - a) / 864e5);
const inici = new Date(...INICI);

// Les setmanes surten del pla de 19; si la data s'avança o s'endarrereix,
// se'n treuen o se n'afegeixen al mig, mai a l'adaptació ni al final.
function plaPer(data) {
  const n = Math.floor(diesEntre(inici, dataDe(data)) / 7) + 1;
  let p = BASE.slice();
  if (n <= 18) p = p.filter((s) => s.id !== 's9');
  if (n <= 17) p = p.filter((s) => s.id !== 's6');
  const despres = (id, s) => p.splice(p.findIndex((x) => x.id === id) + 1, 0, s);
  if (n >= 20) despres('s10', EXTRA1);
  if (n >= 21) despres('s15', EXTRA2);
  return p;
}

/* ---------- Estat ---------- */

const nou = () => ({ id: Math.random().toString(36).slice(2, 10), nom: '', nivell: 1, data: DATA_PER_DEFECTE, fets: {}, metres: {}, mode: {}, checks: {}, altres: {} });
let e = nou();
try { e = { ...e, ...JSON.parse(localStorage.getItem(CLAU)) }; } catch { /* sense dades o sense permís */ }
if (!DATES.includes(e.data)) e.data = DATA_PER_DEFECTE;

let avisat = false;
function desa() {
  try { localStorage.setItem(CLAU, JSON.stringify(e)); } catch {
    if (!avisat) diu('Aquest navegador no deixa desar el progrés. Obre l’app en una pestanya normal.');
    avisat = true;
  }
}

let rellotge;
function diu(text) {
  $('toast').textContent = text;
  clearTimeout(rellotge);
  rellotge = setTimeout(() => { $('toast').textContent = ''; }, 5000);
}

let pla = plaPer(e.data);
const setmanaActual = () => {
  const i = Math.floor(diesEntre(inici, avui()) / 7);
  return Math.max(0, Math.min(pla.length - 1, i));
};
function avui() { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
let vista = setmanaActual();

// Progrés: 2 sessions i 1 sortida per setmana. L'opcional i l'Aneto no compten.
function resum(p) {
  const setm = plaPer(p.data).filter((s) => s.id !== 's19');
  let fets = 0; let metres = 0;
  for (const s of setm) {
    for (const t of ['f', 'm', 'x']) if (p.fets[s.id + t]) fets++;
    if (p.fets[`${s.id}x`]) metres += p.metres[s.id] ?? s.m;
  }
  return { fets, total: setm.length * 3, part: fets / (setm.length * 3), metres, cim: !!p.fets.s19x };
}

const jo = () => ({ id: e.id, nom: e.nom || 'Tu', data: e.data, fets: e.fets, metres: e.metres, jo: true });
const tots = () => [jo(), ...Object.values(e.altres)];

/* ---------- Perfil de la muntanya ---------- */

const LLOCS = [
  [0, 1750, 'Llanos', 1], [.2, 1900], [.36, 2140, 'La Renclusa', 1], [.5, 2520], [.64, 2850], [.78, 3196, 'Coll de Coronas', 0], [.88, 3380], [.92, 3404, 'Aneto', 1],
];
function perfil() {
  const svg = $('perfil'); const w = svg.clientWidth; const h = svg.clientHeight;
  if (!w) return;
  const marge = Math.max(w * .05, 16);
  const X = (t) => marge + t * (w - marge);
  const Y = (a) => h - 62 - ((a - 1750) / 1654) * (h - (w < 700 ? 212 : 150));
  const pts = LLOCS.map(([t, a]) => [X(t), Y(a)]);
  const linia = pts.map((p) => p.join()).join(' ');
  const [cx, cy] = pts[7];
  let s = `<polygon class="mont" points="0,${h} 0,${pts[0][1] - 4} ${linia} ${w},${cy + (w - cx) * .9} ${w},${h}"/>`;
  s += `<polygon class="ombra" points="${cx},${cy} ${w},${cy + (w - cx) * .9} ${w},${h} ${cx + (w - cx) * .4},${h} ${cx - 8},${cy + h * .3}"/>`;
  s += `<polyline class="ruta" points="${linia}"/>`;
  LLOCS.forEach(([, a, nom, mobil], i) => {
    if (!nom || (w < 700 && !mobil)) return;
    const [x, y] = pts[i]; const fi = nom === 'Aneto';
    const lx = i ? x + (fi ? -6 : 6) : x;
    s += `<text class="lloc" x="${lx}" y="${y + (fi ? 44 : 28)}" text-anchor="${fi ? 'middle' : 'start'}">${nom}</text><text class="alt" x="${lx}" y="${y + (fi ? 61 : 45)}" text-anchor="${fi ? 'middle' : 'start'}">${milers(a)} m</text>`;
  });
  // Cada persona, al punt de la ruta que li toca pel seu progrés
  const usats = [];
  for (const p of tots()) {
    const r = resum(p); const t = (r.cim ? 1 : r.part * .97) * .92;
    let i = 0; while (i < LLOCS.length - 2 && LLOCS[i + 1][0] < t) i++;
    const [t0, a0] = LLOCS[i]; const [t1, a1] = LLOCS[i + 1];
    // Qui va a prop d'un altre s'apila a sobre seu, perquè els noms no es trepitgin
    const px = X(t); let g = usats.find((u) => Math.abs(u.x - px) < 60);
    if (!g) { g = { x: px, y: Y(a0 + (a1 - a0) * (t - t0) / (t1 - t0)), n: 0 }; usats.push(g); }
    const y = g.y - 22 * g.n++; const esq = g.x > 130;
    s += `<circle class="punt ${p.jo ? 'jo' : ''}" cx="${g.x}" cy="${y}" r="8"/><text class="nom" x="${g.x + (esq ? -13 : 12)}" y="${y - (esq ? 0 : 8)}" text-anchor="${esq ? 'end' : 'start'}">${esc(p.nom)}</text>`;
  }
  svg.innerHTML = s;
}

/* ---------- Vistes ---------- */

const curt = new Intl.DateTimeFormat('ca', { day: 'numeric', month: 'short' });
const llarg = new Intl.DateTimeFormat('ca', { day: 'numeric', month: 'long' });
const capSetmana = (iso) => { const d = dataDe(iso); return `${d.getDate()}–${llarg.format(sumaDies(d, 1))}`; };
const coma = (n) => String(n).replace('.', ',');
const hores = ([a, b]) => `${coma(a)}–${coma(b)}`;
// 30–60 g d'hidrats i uns 0,5 l d'aigua per hora de moviment
const racio = ([, h]) => `${Math.round(h * 3) * 10}–${Math.round(h * 6) * 10} g d’hidrats i ${coma(Math.round(h) / 2)} l d’aigua`;
const minuts = (t) => t.replace(/\{(\d+)\}/g, (_, n) => Math.round(n * e.nivell / 5) * 5);

function pintaCap() {
  const dies = diesEntre(avui(), sumaDies(dataDe(e.data), 1));
  const falta = dies > 13 ? `falten ${Math.floor(dies / 7)} setmanes` : dies > 1 ? `falten ${dies} dies` : dies === 1 ? 'demà, cim' : dies === 0 ? 'avui, cim' : 'ja ha passat';
  $('compte').textContent = `${capSetmana(e.data)}: ${falta}`;
}

function pintaSetmana() {
  const s = pla[vista]; const f = FASES[s.fase]; const dl = sumaDies(inici, vista * 7); const cim = s.id === 's19';
  $('s-titol').textContent = `Setmana ${vista + 1} de ${pla.length}`;
  $('s-dates').textContent = `${curt.format(dl)} – ${curt.format(sumaDies(dl, 6))}${vista === 0 && avui() < inici ? ', comencem dilluns 4' : ''}`;
  $('s-fase').innerHTML = `<strong>${f.nom}.</strong> ${f.text}`;
  $('enrere').disabled = !vista; $('endavant').disabled = vista === pla.length - 1;
  const sessio = (t, dia, titol, cont) => {
    const k = s.id + t; const mode = e.mode[k] ?? e.mode[t] ?? 'gim';
    return `<li><input type="checkbox" id="c-${k}" data-k="${k}" ${e.fets[k] ? 'checked' : ''}><div><span class="dia">${dia}</span><label for="c-${k}">${titol}</label>
      <div class="tria" role="group" aria-label="Gimnàs o córrer"><button type="button" id="g-${k}" data-t="${t}" data-m="gim" aria-pressed="${mode === 'gim'}">Gimnàs</button><button type="button" id="r-${k}" data-t="${t}" data-m="correr" aria-pressed="${mode === 'correr'}">Córrer</button></div>
      <p>${minuts(cont[mode])}</p></div></li>`;
  };
  pintaMapes();
  const r = RUTES[s.ruta]; const k = `${s.id}x`;
  $('sessions').innerHTML = sessio('f', 'Dimarts', 'Força', f.forca) + sessio('o', 'Dimecres, opcional', 'Rodar suau', LLIURE) + sessio('m', 'Dijous', 'Motor', f.motor)
    + `<li class="sortida"><input type="checkbox" id="c-${k}" data-k="${k}" ${e.fets[k] ? 'checked' : ''}><div><span class="dia">Cap de setmana, ${curt.format(sumaDies(dl, 5))}</span><label for="c-${k}">${s.titol}</label><p class="metres">+${milers(s.m)} m</p>
      ${[s.ruta, s.ruta2].filter(Boolean).map((x) => `<p><strong>${RUTES[x].nom}.</strong> ${milers(RUTES[x].m)} m, ${hores(RUTES[x].h)} hores. Cotxe: ${RUTES[x].cotxe.toLowerCase()}.</p>`).join('')}<p>${s.prova}</p>
      ${r ? `${vista < 4 ? '<p>Si algú va just, gireu abans: el que compta és sortir.</p>' : ''}<p class="tria">${[s.ruta, s.ruta2].filter(Boolean).map((x, i) => `<button type="button" id="veure${i}" data-ruta="${x}">Com és${s.ruta2 ? `: ${i ? 'diumenge' : 'dissabte'}` : ' la ruta i tracks'}</button>`).join('')}</p><p class="nota">Calculeu uns ${racio(r.h)}${s.ruta2 ? ' el dissabte' : ''}. <a href="#menjar">Què menjar</a></p>` : '<p class="nota"><a href="#menjar">Què menjar els dos dies</a></p>'}
      ${e.fets[k] && !cim ? `<div class="real"><label for="metres">Metres que has pujat</label><input id="metres" type="number" inputmode="numeric" min="0" max="6000" step="10" value="${Number(e.metres[s.id] ?? s.m)}"></div>` : ''}
      ${r ? '<p class="nota">Si el perill d’allaus és 3 o més, feu un itinerari balisat d’estació (pla B, a Sortides).</p>' : '<p><a href="#cim">Horari, material i criteris de mitja volta</a></p>'}</div></li>`;
}

// El mapa de la setmana només es torna a muntar quan canvia la ruta
let mapes = []; let mapesDe = '';
function pintaMapes() {
  const s = pla[vista]; const ids = s.ruta ? [s.ruta, s.ruta2].filter(Boolean) : ['aneto'];
  if (mapesDe === ids.join()) return;
  for (const m of mapes) m.treu();
  mapesDe = ids.join();
  $('mapa-setmana').innerHTML = ids.map((x) => `<h3>${ids.length > 1 ? (x === s.ruta ? 'Dissabte: ' : 'Diumenge: ') : ''}${RUTES[x]?.nom ?? 'Llanos del Hospital – Aneto'}</h3><div class="gpx"></div>`).join('');
  mapes = [...$('mapa-setmana').querySelectorAll('.gpx')].map((c, i) => muntaMapa(c, ids[i], { fitxa: false }));
}

function pintaPla() {
  $('data').innerHTML = DATES.map((d) => `<option value="${d}" ${d === e.data ? 'selected' : ''}>${capSetmana(d)}${d === DATA_PER_DEFECTE ? ' (recomanat)' : ''}</option>`).join('');
  const ara = avui() >= inici ? setmanaActual() : -1; let fase = '';
  $('calendari').innerHTML = pla.map((s, i) => {
    const nom = s.fase === 'suau' ? fase : FASES[s.fase].nom;
    const cap = nom !== fase ? `<li class="fase">${nom}</li>` : ''; fase = nom;
    const n = ['f', 'm', 'x'].filter((t) => e.fets[s.id + t]).length;
    return `${cap}<li><button type="button" data-i="${i}" class="${s.fase === 'suau' ? 'suau' : ''} ${s.id === 's19' ? 'final' : ''} ${i === ara ? 'ara' : ''}"><span>${curt.format(sumaDies(inici, i * 7 + 5))}</span><span>${s.titol} · ${milers(s.m)} m<span class="barra" style="width:${s.m / 18.3}%"></span></span><span class="fets">${n} de 3</span></button></li>`;
  }).join('');
}

function pintaGrup() {
  $('membres').innerHTML = tots().map((p) => {
    const r = resum(p);
    return `<li><div><strong>${esc(p.nom)}</strong>${p.jo && e.nom ? ' (tu)' : ''}<br><span class="nota">${r.cim ? 'Aneto fet! ' : ''}${r.fets} de ${r.total} entrenaments, ${milers(r.metres)} m pujats${p.data !== e.data ? `. Té una altra data: ${capSetmana(p.data)}` : ''}${p.quan ? `. Rebut el ${curt.format(new Date(p.quan))}` : ''}</span></div>${p.jo ? '<span></span>' : `<button type="button" data-treu="${esc(p.id)}" aria-label="Treu ${esc(p.nom)}">Treu</button>`}<div class="pista"><span style="width:${r.part * 100}%"></span></div></li>`;
  }).join('') + (Object.keys(e.altres).length ? '' : '<li><span class="nota">Encara no hi ha ningú més. Envia el teu enllaç i demana’ls el seu.</span></li>');
}

const LLISTES = {
  apunt: ['He fet 1.200 m o més en un dia i l’endemà estava bé', 'He fet dos dies seguits de muntanya', 'Faig voltes maria segures en pendent de 30–35°', 'Baixo amb control en neu dura i en neu tova', 'Camino amb grampons i piolet i sé fer autodetenció', 'He practicat el rescat amb DVA aquest hivern', 'Hi ha qui sap portar una corda en glacera i en cresta'],
  gestions: ['Reservar La Renclusa per a tot el grup, com més aviat millor', 'Reservar un segon cap de setmana per si fa mal temps', 'Assegurança o llicència federativa que cobreixi el rescat', 'Preguntar si la pista de La Besurta és oberta (tanca a l’hivern)', 'Trucar al refugi la setmana abans: neu, glacera i línia', 'Contractar guia, si cal'],
  'mat-jo': ['Esquís, botes, pells i ganivetes', 'DVA amb piles noves, pala i sonda', 'Grampons ajustats a la bota i piolet', 'Casc i arnès', 'Frontal amb bateria', 'Ulleres de sol i de torb, crema solar', 'Jaqueta, plomes i dos parells de guants', '2–3 litres d’aigua i menjar per a 10 hores', 'Llençol de sac i targeta de federat'],
  'mat-grup': ['Fogonet, gas i olla per fondre neu', 'Cordes i material de rescat en glacera', 'Cintes i mosquetons per al pas de Mahoma', 'Farmaciola i manta tèrmica', 'GPS o mòbil amb mapa offline i bateria externa', 'Mapa i brúixola', 'Eines i recanvis: fixació, cola, brides, cinta'],
};
for (const [id, items] of Object.entries(LLISTES)) {
  $(id).innerHTML = items.map((t, i) => `<li><label><input type="checkbox" id="${id}-${i}" data-check="${id}-${i}" ${e.checks[`${id}-${i}`] ? 'checked' : ''}><span>${t}</span></label></li>`).join('');
}
const llistaWebs = (webs) => `<ul class="webs">${webs.map(([n, u, q]) => `<li><a href="${u}">${n}</a><span class="nota">${q}</span></li>`).join('')}</ul>`;
const alPla = new Set([...BASE, EXTRA1, EXTRA2].flatMap((s) => [s.ruta, s.ruta2]));
const grups = [['Al pla', (id, r) => alPla.has(id)], ['Alternatives', (id, r) => !alPla.has(id) && !r.plaB], ['Pla B, per a dies de perill d’allaus', (id, r) => r.plaB]];
const fitxa = ([id, r]) => `<details id="ruta-${id}"><summary><span class="metres">${milers(r.m)} m</span><span><strong>${r.nom}</strong><br><span class="nota">${r.nivell} · ${hores(r.h)} h · cotxe: ${r.cotxe.toLowerCase()}</span></span></summary>
  <dl><div><dt>Pujada</dt><dd>${milers(r.m)} m</dd></div><div><dt>Durada total</dt><dd>${hores(r.h)} h${r.calculat ? ' (càlcul nostre)' : ''}</dd></div>${r.km ? `<div><dt>Distància</dt><dd>${r.km}</dd></div>` : ''}<div><dt>Dificultat</dt><dd>${r.esqui}</dd></div></dl>
  <div class="gpx" data-gpx="${id}"></div>
  <h4>Com és</h4><ol class="com">${r.com.map((c) => `<li>${c}</li>`).join('')}</ol>
  <h4>Arribar-hi amb cotxe: ${r.cotxe.toLowerCase()}</h4><p>${r.arribar}</p>
  <h4>Compte amb</h4><p>${r.perill}</p>
  <h4>Tracks i ressenyes</h4>${llistaWebs(r.webs)}</details>`;
$('rutes').innerHTML = grups.map(([nom, es]) => `<h3>${nom}</h3>${Object.entries(RUTES).filter(([id, r]) => es(id, r)).sort((x, y) => x[1].m - y[1].m).map(fitxa).join('')}`).join('');
$('webs-aneto').innerHTML = llistaWebs(WEBS_ANETO);
for (const c of document.querySelectorAll('[data-gpx]')) muntaMapa(c, c.dataset.gpx, { fitxa: true });

// Grams per quilo i dia: hidrats [mín., màx.] segons el dia
const DIES = [['Descans', 3, 5, 'Dilluns i divendres al migdia'], ['Entrenament', 5, 7, 'Dimarts, dimecres i dijous'], ['Vigília i sortida', 6, 8, 'Divendres al vespre, dissabte i diumenge']];
function pintaMenjar() {
  const kg = Number(e.pes) || 70;
  $('pes').value = kg;
  $('dosis').innerHTML = DIES.map(([n, a, b, q]) => `<li><strong>${n}</strong><span class="metres">${a * kg}–${b * kg} g</span><span class="nota">d’hidrats al dia. ${q}</span></li>`).join('')
    + `<li><strong>Cada dia</strong><span class="metres">${Math.round(1.4 * kg)}–${Math.round(1.8 * kg)} g</span><span class="nota">de proteïna, repartida en 4 àpats de 20–30 g</span></li>`;
}
$('pes').onchange = (ev) => {
  const kg = Math.round(Number(ev.target.value));
  if (kg >= 35 && kg <= 160) { e.pes = kg; desa(); } else diu('Escriu un pes entre 35 i 160 kg.');
  pintaMenjar();
};
const pintaRacio = () => { const h = Math.min(14, Math.max(1, Number($('hores').value) || 6)); $('racio').textContent = racio([h, h]); };
$('hores').oninput = pintaRacio;
pintaMenjar(); pintaRacio();

function pinta() { pintaCap(); pintaSetmana(); pintaPla(); pintaGrup(); perfil(); }

/* ---------- Compartir ---------- */

const valids = new Set([...BASE, EXTRA1, EXTRA2].flatMap((s) => ['f', 'o', 'm', 'x'].map((t) => s.id + t)));
function codifica() {
  const fets = Object.keys(e.fets).filter((k) => e.fets[k]);
  const text = JSON.stringify([1, e.id, e.nom, e.data, fets.join(' '), e.metres]);
  return btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function descodifica(text) {
  const codi = text.trim().split('p=').pop().trim();
  const bin = atob(codi.replace(/-/g, '+').replace(/_/g, '/'));
  const [v, id, nom, data, fets, metres] = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  if (v !== 1 || !/^[a-z0-9]{1,12}$/.test(id) || !DATES.includes(data) || !nom) throw new Error('codi');
  const p = { id, nom: String(nom).slice(0, 20), data, fets: {}, metres: {}, quan: Date.now() };
  for (const k of String(fets).split(' ')) if (valids.has(k)) p.fets[k] = 1;
  for (const [k, m] of Object.entries(metres || {})) if (valids.has(`${k}x`) && m >= 0 && m <= 6000) p.metres[k] = Number(m);
  return p;
}
function afegeix(text) {
  let p;
  try { p = descodifica(text); } catch { diu('Aquest enllaç no és vàlid. Demana que te’l tornin a enviar sencer.'); return false; }
  if (p.id === e.id) { diu('Aquest és el teu propi enllaç.'); return true; }
  const hiEra = p.id in e.altres;
  if (!e.nom && !Object.keys(e.fets).length && !Object.keys(e.altres).length) { e.data = p.data; pla = plaPer(e.data); vista = setmanaActual(); }
  e.altres[p.id] = p; desa(); pinta();
  diu(hiEra ? `Progrés de ${p.nom} actualitzat.` : `${p.nom} ja és al teu grup.`);
  return true;
}

/* ---------- Temps ---------- */

const CIMS = [['Carlit', 42.57, 1.932, 2921], ['Puigmal', 42.383, 2.117, 2910], ['Coll de Pimorent', 42.558, 1.81, 1920], ['Aneto', 42.631, 0.657, 3404]];
async function temps() {
  const cos = $('temps');
  cos.textContent = 'Carregant la previsió…';
  try {
    const u = new URL('https://api.open-meteo.com/v1/forecast');
    u.search = new URLSearchParams({
      latitude: CIMS.map((c) => c[1]).join(), longitude: CIMS.map((c) => c[2]).join(), elevation: CIMS.map((c) => c[3]).join(),
      daily: 'temperature_2m_max,temperature_2m_min,snowfall_sum,wind_gusts_10m_max', hourly: 'freezing_level_height', timezone: 'Europe/Madrid', forecast_days: 8,
    });
    const res = await fetch(u, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(res.status);
    const dades = await res.json();
    cos.innerHTML = CIMS.map((c, i) => {
      const { daily: d, hourly: hr } = dades[i];
      const dies = d.time.map((t, j) => [dataDe(t), j]).filter(([dt]) => [0, 6].includes(dt.getDay())).slice(0, 2);
      const n = (v) => (v == null ? '–' : Math.round(v));
      return `<div class="cimt"><div><strong>${c[0]}</strong>${milers(c[3])} m</div>${dies.map(([dt, j]) => {
        const iso = hr.freezing_level_height[j * 24 + 12];
        return `<div><strong>${dt.getDay() ? 'ds.' : 'dg.'} ${dt.getDate()}</strong>${n(d.temperature_2m_min[j])}° / ${n(d.temperature_2m_max[j])}°<br>Ràfegues ${n(d.wind_gusts_10m_max[j])} km/h<br>Neu ${n(d.snowfall_sum[j])} cm<br>Isoterma 0°: ${iso == null ? '–' : `${milers(iso / 100) }00 m`}</div>`;
      }).join('')}</div>`;
    }).join('');
  } catch {
    cos.innerHTML = '<p>No s’ha pogut carregar la previsió. <button type="button" id="torna">Torna-ho a provar</button></p>';
    $('torna').onclick = temps;
  }
}

/* ---------- Esdeveniments ---------- */

const VISTES = ['setmana', 'pla', 'sortides', 'menjar', 'grup', 'cim'];
function ruta(primera) {
  if (location.hash.startsWith('#p=')) {
    afegeix(location.hash);
    history.replaceState(null, '', '#grup');
  }
  const v = VISTES.find((x) => `#${x}` === location.hash) ?? 'setmana';
  for (const x of VISTES) $(`v-${x}`).hidden = x !== v;
  for (const a of document.querySelectorAll('nav a')) a.toggleAttribute('aria-current', a.hash === `#${v}`);
  $('alta').hidden = !!e.nom;
  if (!primera) { const n = document.querySelector('nav'); if (scrollY > n.previousElementSibling.offsetHeight) scrollTo(0, n.previousElementSibling.offsetHeight); }
}
addEventListener('hashchange', () => ruta());

function mou(i) { vista = i; pintaSetmana(); }
$('enrere').onclick = () => mou(vista - 1);
$('endavant').onclick = () => mou(vista + 1);

$('sessions').addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.id === 'metres') {
    const m = Math.min(6000, Math.max(0, Math.round(Number(t.value))));
    if (t.value === '' || Number.isNaN(m)) delete e.metres[pla[vista].id]; else e.metres[pla[vista].id] = m;
  } else if (t.checked) e.fets[t.dataset.k] = 1; else delete e.fets[t.dataset.k];
  desa(); pinta(); $(t.id)?.focus();
});
// La tria d'una setmana queda fixada i passa a ser la de defecte de les següents
$('sessions').addEventListener('click', (ev) => {
  const r = ev.target.dataset.ruta;
  if (r) {
    location.hash = 'sortides';
    setTimeout(() => { const d = $(`ruta-${r}`); d.open = true; d.scrollIntoView(); d.firstElementChild.focus({ preventScroll: true }); }, 60);
    return;
  }
  const b = ev.target.closest('[data-m]'); if (!b) return;
  e.mode[pla[vista].id + b.dataset.t] = e.mode[b.dataset.t] = b.dataset.m;
  desa(); pintaSetmana(); $(b.id).focus();
});
$('calendari').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-i]'); if (!b) return;
  mou(Number(b.dataset.i)); location.hash = 'setmana';
});
$('data').onchange = (ev) => {
  e.data = ev.target.value; pla = plaPer(e.data); vista = setmanaActual(); desa(); pinta();
  diu('Data canviada al teu mòbil. Avisa el grup perquè tothom la canviï.');
};
document.addEventListener('change', (ev) => {
  const k = ev.target.dataset?.check; if (!k) return;
  if (ev.target.checked) e.checks[k] = 1; else delete e.checks[k];
  desa();
});
$('alta').onsubmit = (ev) => {
  ev.preventDefault();
  const nom = $('nom').value.trim(); if (!nom) return;
  e.nom = nom; e.nivell = Number($('nivell').value); desa(); $('alta').hidden = true; pinta();
};
$('edita').onclick = () => {
  $('nom').value = e.nom; $('nivell').value = String(e.nivell);
  location.hash = 'setmana';
  setTimeout(() => { $('alta').hidden = false; $('nom').focus(); });
};
$('importa').onsubmit = (ev) => { ev.preventDefault(); if (afegeix($('codi').value)) $('codi').value = ''; };
$('membres').addEventListener('click', (ev) => {
  const id = ev.target.dataset.treu; if (!id) return;
  const { nom } = e.altres[id]; delete e.altres[id]; desa(); pinta(); diu(`${nom} ja no surt al teu grup.`);
});
$('comparteix').onclick = async () => {
  if (!e.nom) { location.hash = 'setmana'; diu('Primer posa el teu nom.'); return; }
  const url = `${URL_APP}#p=${codifica()}`;
  $('enllac').value = url; $('enllac').hidden = false;
  if (navigator.share) {
    try { await navigator.share({ title: 'Aneto amb esquís', text: `Progrés de ${e.nom}`, url }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); diu('Enllaç copiat. Enganxa’l al grup.'); } catch { $('enllac').select(); diu('Copia l’enllaç del requadre.'); }
};

pinta(); ruta(true); temps();
new ResizeObserver(perfil).observe($('perfil'));
