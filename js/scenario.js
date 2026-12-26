// Scenografia: l'albero vero. Il tronce sorge sotto il capostitite, i rami
// abbracciano la famiglia da entrambi i lati e la chioma corona tutto in alto.
// Tutto e' disegnato FUORI dall'area delle schede: mai dietro, mai nascosto.

import { creaSvg } from './comune.js';
import { PASSO, LARGHEZZA, ALTEZZA } from './layout.js';

const VERDI = ['#7fb069', '#6a9d55', '#8fbe7a', '#5f9148', '#74a95c'];
const VERDI_SCURE = ['#5f9148', '#527d3d', '#63945a'];

// Generatore pseudo-casuale con seme fisso: la scena non cambia mai.
function mulberry32(seme) {
  return function () {
    seme |= 0; seme = seme + 0x6D2B79F5 | 0;
    let t = Math.imul(seme ^ seme >>> 15, 1 | seme);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function disegnaScenario(modello, layout, radiceId) {
  const rand = mulberry32(20261226);
  const casuale = (a, b) => a + rand() * (b - a);

  // Righe per generazione: estensione orizzontale e centro.
  const righe = new Map();
  for (const [id, p] of layout.posizioni) {
    const g = layout.gen.get(id) ?? 0;
    if (!righe.has(g)) righe.set(g, { minX: Infinity, maxX: -Infinity, y: g * PASSO + ALTEZZA / 2 });
    const r = righe.get(g);
    r.minX = Math.min(r.minX, p.x);
    r.maxX = Math.max(r.maxX, p.x + LARGHEZZA);
  }

  const gMax = Math.max(...righe.keys());
  const yRiga = g => (righe.get(g) ? righe.get(g).y : g * PASSO + ALTEZZA / 2);

  // Inviluppo delle righe: il bordo esterno dell'area occupata dalle schede.
  const env = new Map();
  for (const [g, r] of righe) env.set(g, { minX: r.minX, maxX: r.maxX });
  for (const [g, q] of env) {
    for (const v of [g - 1, g + 1]) {
      const vicina = env.get(v);
      if (!vicina) continue;
      q.minX = Math.min(q.minX, vicina.minX);
      q.maxX = Math.max(q.maxX, vicina.maxX);
    }
  }

  const b = layout.bounds;
  const suoloY = b.y1 + 200;
  const y0 = b.y0 - 560, y1 = suoloY + 320;
  const x0 = Math.min(b.x0 - 720, ...[...env.values()].map(q => q.minX - 720));
  const x1 = Math.max(b.x1 + 720, ...[...env.values()].map(q => q.maxX + 720));

  // Il tronce sorge sotto l'antenato piu remoto della persona radice.
  let antenatoId = radiceId, genAntenato = 0;
  {
    const coda = [[radiceId, 0]];
    const visti = new Set([radiceId]);
    while (coda.length) {
      const [id, g] = coda.shift();
      if (g > genAntenato) { genAntenato = g; antenatoId = id; }
      const p = modello.per.get(id);
      for (const k of ['padre', 'madre']) {
        if (p[k] && !visti.has(p[k])) { visti.add(p[k]); coda.push([p[k], g + 1]); }
      }
    }
  }
  const schedaAntenato = layout.posizioni.get(antenatoId);
  const troncoX = schedaAntenato.x + LARGHEZZA / 2;
  const baseTronco = suoloY + 40;
  const cimaTronco = Math.min(yRiga(gMax) - 60, suoloY - 150);

  // Il contorno dell'albero: profili sinistro e destro delle generazioni,
  // sollevati di poco fuori dall'area delle schede.
  const distanza = g => 320 + (g <= 1 ? 160 : 80); // la chioma corona ben fuori dall'area delle schede
  const profiloSinistro = [], profiloDestro = [];
  for (let g = gMax; g >= -1; g--) {
    if (!env.has(g)) continue;
    const q = env.get(g);
    profiloSinistro.push({ x: q.minX - distanza(g), y: yRiga(g) });
    profiloDestro.push({ x: q.maxX + distanza(g), y: yRiga(g) });
  }
  const cima = Math.min(...profiloSinistro.map(p => p.y)) - 340;

  // Smussa il contorno con punti intermedi.
  const densifica = (punti, passo = 260) => {
    const out = [];
    for (let i = 0; i < punti.length - 1; i++) {
      const a = punti[i], bb = punti[i + 1];
      const d = Math.hypot(bb.x - a.x, bb.y - a.y);
      const n = Math.max(1, Math.round(d / passo));
      for (let j = 0; j < n; j++) {
        const t = j / n;
        out.push({ x: a.x + (bb.x - a.x) * t, y: a.y + (bb.y - a.y) * t });
      }
    }
    out.push(punti[punti.length - 1]);
    return out;
  };

  // Il bordo frondoso: sinistro dal basso verso l'alto, cima, destro dall'alto verso il basso.
  const anello = densifica([
    ...profiloSinistro,
    { x: troncoX - 420, y: cima + 90 },
    { x: troncoX, y: cima - 40 },
    { x: troncoX + 420, y: cima + 90 },
    ...[...profiloDestro].reverse(),
    { x: troncoX + 260, y: yRiga(gMax) + 260 },
    { x: troncoX - 260, y: yRiga(gMax) + 260 },
  ], 240);

  const radice = creaSvg('g', { 'pointer-events': 'none' });

  // --- Cielo ---
  radice.append(creaSvg('defs', {},
    creaSvg('linearGradient', { id: 'cieloAlbero', x1: 0, y1: 0, x2: 0, y2: 1 },
      creaSvg('stop', { offset: '0', 'stop-color': '#bfe0f2' }),
      creaSvg('stop', { offset: '0.55', 'stop-color': '#dcebdf' }),
      creaSvg('stop', { offset: '1', 'stop-color': '#f2f3dd' }))));
  radice.append(creaSvg('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: 'url(#cieloAlbero)' }));

  // --- Sole sorridente ---
  const sole = creaSvg('g', { transform: `translate(${x0 + 330}, ${y0 + 230})` });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    sole.append(creaSvg('line', {
      x1: Math.cos(a) * 88, y1: Math.sin(a) * 88,
      x2: Math.cos(a) * 116, y2: Math.sin(a) * 116,
      stroke: '#f7c94b', 'stroke-width': 8, 'stroke-linecap': 'round',
    }));
  }
  sole.append(creaSvg('circle', { r: 70, fill: '#ffd66b', stroke: '#f5b942', 'stroke-width': 5 }));
  sole.append(creaSvg('circle', { cx: -21, cy: -13, r: 6, fill: '#8a5a33' }));
  sole.append(creaSvg('circle', { cx: 21, cy: -13, r: 6, fill: '#8a5a33' }));
  sole.append(creaSvg('path', { d: 'M -24 16 Q 0 38 24 16', stroke: '#8a5a33', 'stroke-width': 5.5, fill: 'none', 'stroke-linecap': 'round' }));
  radice.append(sole);

  // --- Nuvole ---
  const nuvola = (x, y, s) => {
    const g = creaSvg('g', { transform: `translate(${x}, ${y}) scale(${s})`, opacity: 0.92 });
    for (const [dx, dy, r] of [[-70, 8, 42], [0, -10, 56], [74, 6, 44], [10, 22, 48], [-38, 26, 40]]) {
      g.append(creaSvg('ellipse', { cx: dx, cy: dy, rx: r, ry: r * 0.72, fill: '#ffffff' }));
    }
    return g;
  };
  for (const [f, y, s] of [[0.12, 110, 1], [0.35, 230, 0.75], [0.58, 150, 0.95], [0.8, 280, 0.7], [0.94, 160, 0.9]]) {
    radice.append(nuvola(x0 + f * (x1 - x0), y0 + y, s));
  }

  // --- Uccellini in volo ---
  for (const [f, y, s] of [[0.25, 300, 0.9], [0.44, 360, 0.75], [0.66, 300, 0.85]]) {
    const x = x0 + f * (x1 - x0);
    radice.append(creaSvg('path', {
      d: `M ${x} ${y} q ${14 * s} ${-16 * s} ${28 * s} 0 q ${14 * s} ${-16 * s} ${28 * s} 0`,
      stroke: '#5d564a', 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round',
    }));
  }

  // --- Collina e prato ---
  radice.append(creaSvg('path', {
    d: `M ${x0} ${suoloY + 50} C ${x0 + (x1 - x0) * 0.25} ${suoloY - 24}, ${x0 + (x1 - x0) * 0.6} ${suoloY + 70}, ${x1} ${suoloY + 10} L ${x1} ${y1} L ${x0} ${y1} Z`,
    fill: '#94c46f',
  }));
  radice.append(creaSvg('rect', { x: x0, y: suoloY + 110, width: x1 - x0, height: y1 - suoloY - 110, fill: '#7fae5b' }));

  // --- Radici ---
  for (const [dx, dy, w] of [[-260, 100, 20], [-150, 50, 24], [0, 80, 22], [160, 50, 24], [270, 95, 20]]) {
    radice.append(creaSvg('path', {
      d: `M ${troncoX + dx * 0.25} ${suoloY + 16} C ${troncoX + dx * 0.5} ${suoloY + 42}, ${troncoX + dx * 0.8} ${suoloY + 52}, ${troncoX + dx} ${suoloY + dy}`,
      stroke: '#6e4526', 'stroke-width': w, fill: 'none', 'stroke-linecap': 'round',
    }));
  }

  // --- Tronce ---
  radice.append(creaSvg('path', {
    d: `M ${troncoX - 190} ${suoloY + 30}
        C ${troncoX - 180} ${baseTronco - 40}, ${troncoX - 130} ${baseTronco - 120}, ${troncoX - 108} ${baseTronco - 190}
        C ${troncoX - 44} ${baseTronco - 218}, ${troncoX + 44} ${baseTronco - 218}, ${troncoX + 108} ${baseTronco - 190}
        C ${troncoX + 130} ${baseTronco - 120}, ${troncoX + 180} ${baseTronco - 40}, ${troncoX + 190} ${suoloY + 30} Z`,
    fill: '#8a5a33',
  }));
  for (let i = 0; i < 5; i++) {
    const y = baseTronco - 60 + i * ((suoloY - baseTronco + 60) / 5);
    const x = troncoX + (i % 2 ? 24 : -30) + casuale(-12, 12);
    radice.append(creaSvg('path', {
      d: `M ${x} ${y} q ${casuale(-12, 12)} ${34} ${casuale(-7, 7)} ${72}`,
      stroke: '#6e4526', 'stroke-width': 5, fill: 'none', opacity: 0.55, 'stroke-linecap': 'round',
    }));
  }
  radice.append(creaSvg('ellipse', { cx: troncoX + 24, cy: baseTronco - 60, rx: 12, ry: 20, fill: '#6e4526', opacity: 0.8 }));

  // --- Rami: dal tronce, due braccia che abbracciano la famiglia lungo i lati ---
  const braccio = (verso, puntiRami) => {
    const segno = verso === 'sx' ? -1 : 1;
    const lungo = densifica(puntiRami, 300);
    let d = `M ${troncoX + segno * 120} ${baseTronco - 190}`;
    for (let i = 1; i < lungo.length; i++) {
      const mx = (lungo[i - 1].x + lungo[i].x) / 2, my = (lungo[i - 1].y + lungo[i].y) / 2;
      d += ` Q ${lungo[i - 1].x} ${lungo[i - 1].y} ${mx} ${my}`;
    }
    radice.append(creaSvg('path', {
      d, stroke: '#7a4e2c', 'stroke-width': 30, fill: 'none', 'stroke-linecap': 'round',
    }));
    // rametti verso le schede
    for (let i = 2; i < lungo.length - 1; i += 2) {
      const dentro = verso === 'sx' ? 1 : -1;
      radice.append(creaSvg('path', {
        d: `M ${lungo[i].x} ${lungo[i].y} q ${dentro * 46} ${-30} ${dentro * 60} ${-84}`,
        stroke: '#7a4e2c', 'stroke-width': 10, fill: 'none', 'stroke-linecap': 'round',
      }));
    }
  };
  const profiloSinistroFitto = densifica(profiloSinistro, 300).map(p => ({ x: p.x - 60, y: p.y }));
  const profiloDestroFitto = densifica(profiloDestro, 300).map(p => ({ x: p.x + 60, y: p.y }));
  braccio('sx', profiloSinistroFitto);
  braccio('dx', profiloDestroFitto);

  // --- Chioma: ciuffi di foglie lungo tutto il bordo, in due strati ---
  const ciuffo = (x, y, r, palette, opacita) => {
    radice.append(creaSvg('circle', { cx: x, cy: y, r, fill: palette[Math.floor(rand() * palette.length)], opacity: opacita }));
  };
  const stratoScuro = anello.map(p => ({ x: p.x + casuale(-40, 40), y: p.y + casuale(-40, 40), r: casuale(140, 200) }));
  for (const p of stratoScuro) ciuffo(p.x, p.y, p.r, VERDI_SCURE, 0.97);
  for (const p of anello) ciuffo(p.x, p.y, casuale(105, 160), VERDI, 0.96);
  // creste sulla cima e ciuffi extra agli angoli
  for (const p of [anello[0], anello[anello.length - 1]]) {
    for (const [dx, dy, r] of [[-90, -60, 100], [0, -90, 120], [90, -60, 100]]) {
      ciuffo(p.x + dx, p.y + dy, r, VERDI, 0.95);
    }
  }
  const cimaX = anello.map(p => p.y).reduce((s, v) => Math.min(s, v), Infinity);
  for (const p of anello) {
    if (p.y <= cimaX + 90) {
      ciuffo(p.x + casuale(-40, 40), p.y - casuale(60, 120), casuale(70, 110), VERDI, 0.95);
    }
  }
  // gemme rosa: le gemme dell'albero, vicino alle generazioni giovani
  for (const p of anello.slice(0, Math.floor(anello.length / 3))) {
    if (rand() < 0.55) {
      radice.append(creaSvg('circle', { cx: p.x + casuale(-70, 70), cy: p.y - casuale(30, 80), r: casuale(7, 12), fill: '#f2a7b8' }));
      radice.append(creaSvg('circle', { cx: p.x + casuale(-70, 70), cy: p.y - casuale(30, 80), r: 3, fill: '#d96d84' }));
    }
  }

  // --- Cartello sul tronce ---
  const yCartello = baseTronco - 60;
  const cartello = creaSvg('g', { transform: `rotate(-2 ${troncoX} ${yCartello + 36})` });
  cartello.append(creaSvg('rect', { x: troncoX - 128, y: yCartello, width: 256, height: 74, rx: 9, fill: '#a26f3f', stroke: '#7a4e2c', 'stroke-width': 4 }));
  cartello.append(creaSvg('circle', { cx: troncoX - 106, cy: yCartello + 14, r: 3.5, fill: '#5c3a20' }));
  cartello.append(creaSvg('circle', { cx: troncoX + 106, cy: yCartello + 14, r: 3.5, fill: '#5c3a20' }));
  const t1 = creaSvg('text', { x: troncoX, y: yCartello + 32, 'text-anchor': 'middle', 'font-size': 24, fill: '#f7ecd7', 'font-family': 'Fraunces, Georgia, serif' });
  t1.textContent = 'Famiglia';
  const t2 = creaSvg('text', { x: troncoX, y: yCartello + 62, 'text-anchor': 'middle', 'font-size': 24, fill: '#f7ecd7', 'font-family': 'Fraunces, Georgia, serif' });
  t2.textContent = 'Camposilvan';
  cartello.append(t1, t2);
  radice.append(cartello);

  // --- Uccellino sul cartello ---
  const uccellino = creaSvg('g', { transform: `translate(${troncoX + 96}, ${yCartello - 8})` });
  uccellino.append(creaSvg('ellipse', { cx: 0, cy: 0, rx: 13, ry: 10, fill: '#d98e5f' }));
  uccellino.append(creaSvg('circle', { cx: 11, cy: -7, r: 6.5, fill: '#d98e5f' }));
  uccellino.append(creaSvg('path', { d: 'M 16 -7 l 7 2.5 l -7 2.5 z', fill: '#f0b429' }));
  uccellino.append(creaSvg('path', { d: 'M -11 -2 l -8 -3 l 2.5 6.5 z', fill: '#b97548' }));
  uccellino.append(creaSvg('circle', { cx: 12.5, cy: -9, r: 1.7, fill: '#3a322a' }));
  uccellino.append(creaSvg('line', { x1: -2, y1: 9, x2: -2, y2: 13, stroke: '#8a5a33', 'stroke-width': 2 }));
  uccellino.append(creaSvg('line', { x1: 3, y1: 9, x2: 3, y2: 13, stroke: '#8a5a33', 'stroke-width': 2 }));
  radice.append(uccellino);

  // --- Prato: fili d'erba, fiorellini, funghi, lumaca ---
  for (let x = x0 + 120; x < x1 - 120; x += 300) {
    if (Math.abs(x - troncoX) < 180) continue;
    radice.append(creaSvg('path', {
      d: `M ${x} ${suoloY + 46} q -7 -22 -12 -28 M ${x + 5} ${suoloY + 46} q 2 -25 5 -32 M ${x + 10} ${suoloY + 46} q 8 -20 15 -25`,
      stroke: '#527d3d', 'stroke-width': 3.5, fill: 'none', 'stroke-linecap': 'round',
    }));
  }
  const petali = ['#f6d1e0', '#f9e3a0', '#ffffff', '#f2a7b8'];
  for (let x = x0 + 380; x < x1 - 380; x += 640) {
    if (Math.abs(x - troncoX) < 240) continue;
    const colore = petali[Math.floor(rand() * petali.length)];
    const fiore = creaSvg('g', { transform: `translate(${x}, ${suoloY + 30})` });
    fiore.append(creaSvg('line', { x1: 0, y1: 0, x2: 0, y2: -22, stroke: '#527d3d', 'stroke-width': 3.5 }));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      fiore.append(creaSvg('circle', { cx: Math.cos(a) * 7.5, cy: -22 + Math.sin(a) * 7.5, r: 5.5, fill: colore }));
    }
    fiore.append(creaSvg('circle', { cy: -22, r: 4, fill: '#f0b429' }));
    radice.append(fiore);
  }
  const fungo = creaSvg('g', { transform: `translate(${troncoX + 280}, ${suoloY + 42})` });
  fungo.append(creaSvg('rect', { x: -6, y: -13, width: 12, height: 15, rx: 3.5, fill: '#f3e6cf' }));
  fungo.append(creaSvg('path', { d: 'M -18 -11 Q 0 -36 18 -11 Z', fill: '#d95f4c' }));
  fungo.append(creaSvg('circle', { cx: -6, cy: -19, r: 3, fill: '#fff' }));
  fungo.append(creaSvg('circle', { cx: 6, cy: -22, r: 2.5, fill: '#fff' }));
  radice.append(fungo);
  const lumaca = creaSvg('g', { transform: `translate(${troncoX - 350}, ${suoloY + 52})` });
  lumaca.append(creaSvg('circle', { cx: 0, cy: -11, r: 12, fill: '#d9a05b', stroke: '#8a5a33', 'stroke-width': 2.5 }));
  lumaca.append(creaSvg('path', { d: 'M 0 -11 m -5.5 0 a 5.5 5.5 0 1 1 11 0 a 5.5 5.5 0 1 1 -11 0', fill: 'none', stroke: '#8a5a33', 'stroke-width': 2 }));
  lumaca.append(creaSvg('path', { d: 'M -11 -6 Q 5 -1 18 -6 L 18 0 Q 3 5 -11 0 Z', fill: '#b8c48a' }));
  lumaca.append(creaSvg('line', { x1: 16, y1: -6, x2: 19, y2: -14, stroke: '#8a9a5b', 'stroke-width': 2 }));
  radice.append(lumaca);

  // --- Farfalla e foglie che cadono, accanto alla chioma ---
  const farf = creaSvg('g', { transform: `translate(${profiloSinistroFitto[2].x - 60}, ${profiloSinistroFitto[2].y - 60}) rotate(-12)` });
  farf.append(creaSvg('circle', { cx: -8, cy: -3, r: 9, fill: '#f2a7b8', opacity: 0.95 }));
  farf.append(creaSvg('circle', { cx: 8, cy: -3, r: 9, fill: '#f2a7b8', opacity: 0.95 }));
  farf.append(creaSvg('circle', { cx: -6, cy: 6, r: 5.5, fill: '#f6d1e0', opacity: 0.95 }));
  farf.append(creaSvg('circle', { cx: 6, cy: 6, r: 5.5, fill: '#f6d1e0', opacity: 0.95 }));
  farf.append(creaSvg('line', { x1: 0, y1: -10, x2: 0, y2: 8, stroke: '#5d564a', 'stroke-width': 3, 'stroke-linecap': 'round' }));
  radice.append(farf);
  for (let i = 0; i < 6; i++) {
    const p = anello[Math.floor(rand() * anello.length)];
    radice.append(creaSvg('ellipse', {
      cx: p.x + casuale(-140, 140), cy: p.y + casuale(-40, 140), rx: 9, ry: 5,
      fill: '#8fbe7a', opacity: 0.9, transform: `rotate(${casuale(-60, 60)} ${p.x} ${p.y})`,
    }));
  }

  return { elemento: radice, bounds: { x0, y0, x1, y1 } };
}
