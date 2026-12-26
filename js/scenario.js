// Scenografia: l'albero vero. Cielo, sole, nuvole, collina, tronce, rami,
// chioma, altalena, cartello e piccole creature. Tutto dietro le schede.

import { creaSvg } from './comune.js';
import { PASSO, LARGHEZZA, ALTEZZA } from './layout.js';

const VERDI = ['#7fb069', '#6a9d55', '#8fbe7a', '#5f9148', '#74a95c'];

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

  // Inviluppo delle righe: la sagoma deve contenere ogni scheda, quindi il
  // bordo di ogni riga copre anche le righe vicine.
  const grezze = new Map([...righe].map(([g, r]) => [g, { minX: r.minX, maxX: r.maxX }]));
  const env = new Map();
  for (const [g, r] of righe) {
    const q = { minX: r.minX, maxX: r.maxX };
    for (const v of [g - 1, g + 1]) {
      const vicina = grezze.get(v);
      if (!vicina) continue;
      q.minX = Math.min(q.minX, vicina.minX);
      q.maxX = Math.max(q.maxX, vicina.maxX);
    }
    env.set(g, q);
  }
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
  const margine = g => (g >= 8 ? 120 : 90 + (g <= 1 ? 90 : 0));
  for (const [g, q] of env) {
    q.minX -= margine(g);
    q.maxX += margine(g);
  }
  const estEnv = g => {
    const q = env.get(g) || { minX: troncoX - 300, maxX: troncoX + 300 };
    return [q.minX, q.maxX];
  };
  for (const [g, q] of env) {
    for (const v of [g - 1, g + 1]) {
      const vicina = env.get(v);
      if (!vicina) continue;
      q.minX = Math.min(q.minX, vicina.minX);
      q.maxX = Math.max(q.maxX, vicina.maxX);
    }
    q.minX -= margine(g);
    q.maxX += margine(g);
  }

  const b = layout.bounds;
  const x0 = b.x0 - 620, x1 = b.x1 + 620;
  const suoloY = b.y1 + 150;
  const y0 = b.y0 - 540, y1 = suoloY + 300;
  // Il tronce sale dal suolo fino al cuore della chioma.
  const cimaTronco = yRiga(6) + 70;

  const radice = creaSvg('g', { 'pointer-events': 'none' });

  // --- Cielo ---
  radice.append(creaSvg('defs', {},
    creaSvg('linearGradient', { id: 'cieloAlbero', x1: 0, y1: 0, x2: 0, y2: 1 },
      creaSvg('stop', { offset: '0', 'stop-color': '#bfe0f2' }),
      creaSvg('stop', { offset: '0.55', 'stop-color': '#dcebdf' }),
      creaSvg('stop', { offset: '1', 'stop-color': '#f2f3dd' }))));
  radice.append(creaSvg('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: 'url(#cieloAlbero)' }));

  // --- Sole sorridente ---
  const sole = creaSvg('g', { transform: `translate(${x0 + 340}, ${y0 + 240})` });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    sole.append(creaSvg('line', {
      x1: Math.cos(a) * 92, y1: Math.sin(a) * 92,
      x2: Math.cos(a) * 120, y2: Math.sin(a) * 120,
      stroke: '#f7c94b', 'stroke-width': 8, 'stroke-linecap': 'round',
    }));
  }
  sole.append(creaSvg('circle', { r: 74, fill: '#ffd66b', stroke: '#f5b942', 'stroke-width': 5 }));
  sole.append(creaSvg('circle', { cx: -23, cy: -14, r: 6.5, fill: '#8a5a33' }));
  sole.append(creaSvg('circle', { cx: 23, cy: -14, r: 6.5, fill: '#8a5a33' }));
  sole.append(creaSvg('path', { d: 'M -26 17 Q 0 41 26 17', stroke: '#8a5a33', 'stroke-width': 6, fill: 'none', 'stroke-linecap': 'round' }));
  radice.append(sole);

  // --- Nuvole ---
  const nuvola = (x, y, s) => {
    const g = creaSvg('g', { transform: `translate(${x}, ${y}) scale(${s})`, opacity: 0.92 });
    for (const [dx, dy, r] of [[-70, 8, 42], [0, -10, 56], [74, 6, 44], [10, 22, 48], [-38, 26, 40]]) {
      g.append(creaSvg('ellipse', { cx: dx, cy: dy, rx: r, ry: r * 0.72, fill: '#ffffff' }));
    }
    return g;
  };
  for (const [f, y, s] of [[0.12, 130, 1], [0.35, 250, 0.75], [0.58, 170, 0.95], [0.8, 300, 0.7], [0.94, 180, 0.9]]) {
    radice.append(nuvola(x0 + f * (x1 - x0), y0 + y, s));
  }

  // --- Uccellini in volo ---
  for (const [f, y, s] of [[0.25, 330, 0.9], [0.44, 390, 0.75], [0.66, 330, 0.85]]) {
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
  radice.append(creaSvg('rect', { x: x0, y: suoloY + 120, width: x1 - x0, height: y1 - suoloY - 120, fill: '#7fae5b' }));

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
        C ${troncoX - 180} ${cimaTronco + 240}, ${troncoX - 130} ${cimaTronco + 110}, ${troncoX - 108} ${cimaTronco}
        C ${troncoX - 44} ${cimaTronco - 28}, ${troncoX + 44} ${cimaTronco - 28}, ${troncoX + 108} ${cimaTronco}
        C ${troncoX + 130} ${cimaTronco + 110}, ${troncoX + 180} ${cimaTronco + 240}, ${troncoX + 190} ${suoloY + 30} Z`,
    fill: '#8a5a33',
  }));
  for (let i = 0; i < 6; i++) {
    const y = cimaTronco + 60 + i * ((suoloY - cimaTronco - 120) / 6);
    const x = troncoX + (i % 2 ? 24 : -30) + casuale(-12, 12);
    radice.append(creaSvg('path', {
      d: `M ${x} ${y} q ${casuale(-12, 12)} ${34} ${casuale(-7, 7)} ${72}`,
      stroke: '#6e4526', 'stroke-width': 5, fill: 'none', opacity: 0.55, 'stroke-linecap': 'round',
    }));
  }
  radice.append(creaSvg('ellipse', { cx: troncoX + 24, cy: cimaTronco + 210, rx: 12, ry: 20, fill: '#6e4526', opacity: 0.8 }));

  // --- Rami: dal tronce verso le due parti della chioma ---
  const braccio = verso => {
    const segno = verso === 'sx' ? -1 : 1;
    const fineX = verso === 'sx' ? x0 + 420 : x1 - 420;
    radice.append(creaSvg('path', {
      d: `M ${troncoX + segno * 36} ${cimaTronco}
          C ${troncoX + segno * 700} ${cimaTronco - 40}, ${troncoX + segno * 1500} ${yRiga(4) + 20}, ${fineX} ${yRiga(3) + 30}`,
      stroke: '#7a4e2c', 'stroke-width': 26, fill: 'none', 'stroke-linecap': 'round',
    }));
    for (let f = 0.15; f <= 0.9; f += 0.25) {
      const bx = troncoX + segno * (36 + f * (Math.abs(fineX - troncoX) - 36));
      const by = cimaTronco + f * ((yRiga(3) + 30) - cimaTronco) - 30;
      radice.append(creaSvg('path', {
        d: `M ${bx} ${by} C ${bx + segno * 30} ${by - 170}, ${bx + segno * 10} ${by - 280}, ${bx + segno * 70} ${yRiga(1) + 30}`,
        stroke: '#7a4e2c', 'stroke-width': 11, fill: 'none', 'stroke-linecap': 'round',
      }));
    }
  };
  braccio('sx');
  braccio('dx');

  // --- Chioma: fasce verdi per riga, poi bordo frondoso ---
  for (let g = gMax; g >= -1; g--) {
    if (!env.has(g)) continue;
    const [sx, dx] = estEnv(g);
    radice.append(creaSvg('rect', {
      x: sx, y: yRiga(g) - PASSO / 2 - 6, width: dx - sx, height: PASSO + 12, rx: 46,
      fill: VERDI[(g + 6) % VERDI.length],
    }));
  }

  // --- Altalena (davanti alle fasce, dietro le schede) ---
  const altX = troncoX + 620;
  const gAlt = creaSvg('g', { transform: `rotate(-4 ${altX} ${yRiga(8) - 20})` });
  gAlt.append(creaSvg('line', { x1: altX - 12, y1: yRiga(8) - 20, x2: altX + 10, y2: suoloY - 90, stroke: '#b98d4f', 'stroke-width': 4 }));
  gAlt.append(creaSvg('line', { x1: altX + 12, y1: yRiga(8) - 20, x2: altX + 32, y2: suoloY - 90, stroke: '#b98d4f', 'stroke-width': 4 }));
  gAlt.append(creaSvg('line', { x1: altX + 10, y1: suoloY - 90, x2: altX + 32, y2: suoloY - 90, stroke: '#8a5a33', 'stroke-width': 8, 'stroke-linecap': 'round' }));
  gAlt.append(creaSvg('circle', { cx: altX + 21, cy: suoloY - 52, r: 22, fill: 'none', stroke: '#2f2a26', 'stroke-width': 13 }));
  radice.append(gAlt);

  // --- Contorno frondoso: ciuffi lungo tutto il bordo della chioma ---
  const puntiBordo = [];
  for (let g = gMax; g >= -1; g--) puntiBordo.push({ x: estEnv(g)[0], y: yRiga(g) });
  puntiBordo.push({ x: troncoX - 200, y: yRiga(-1) - 120 });
  puntiBordo.push({ x: troncoX, y: yRiga(-1) - 190 });
  puntiBordo.push({ x: troncoX + 200, y: yRiga(-1) - 120 });
  for (let g = -1; g <= gMax; g++) puntiBordo.push({ x: estEnv(g)[1], y: yRiga(g) });
  // salita verso la cima e chiusura
  const densifica = (punti, passo = 230) => {
    const out = [];
    for (let i = 0; i < punti.length - 1; i++) {
      const a = punti[i], b = punti[i + 1];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.max(1, Math.round(d / passo));
      for (let j = 0; j < n; j++) {
        const t = j / n;
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    out.push(punti[punti.length - 1]);
    return out;
  };
  const bordoFitto = densifica([
    ...puntiBordo,
    { x: troncoX - 200, y: yRiga(-1) - 120 },
    { x: troncoX, y: yRiga(-1) - 190 },
    { x: troncoX + 200, y: yRiga(-1) - 120 },
    ...[...puntiBordo].reverse().map(q => ({ x: q.x, y: q.y })),
  ]);
  for (const p of bordoFitto) {
    radice.append(creaSvg('circle', { cx: p.x, cy: p.y, r: casuale(88, 128), fill: VERDI[Math.floor(rand() * VERDI.length)], opacity: 0.96 }));
    if (rand() < 0.55) radice.append(creaSvg('circle', { cx: p.x + casuale(-55, 55), cy: p.y + casuale(26, 66), r: casuale(62, 95), fill: VERDI[Math.floor(rand() * VERDI.length)], opacity: 0.92 }));
  }
  // creste sopra la cima
  for (let x = troncoX - 320; x <= troncoX + 320; x += 105) {
    radice.append(creaSvg('circle', { cx: x + casuale(-24, 24), cy: yRiga(-1) - 186 + casuale(-14, 14), r: casuale(56, 86), fill: VERDI[Math.floor(rand() * 3) + 1], opacity: 0.96 }));
  }
  // foglioline sparse dentro la chioma
  for (let i = 0; i < 55; i++) {
    const g = -1 + Math.floor(rand() * (gMax + 1));
    const [sx, dx] = estEnv(g);
    radice.append(creaSvg('circle', {
      cx: casuale(sx + 50, Math.max(sx + 50, dx - 50)), cy: yRiga(g) + casuale(-55, 65),
      r: casuale(20, 44), fill: VERDI[Math.floor(rand() * VERDI.length)], opacity: 0.5,
    }));
  }
  // gemme rosa vicino alle generazioni giovani
  for (const g of [-1, 0]) {
    const [sx, dx] = estEnv(g);
    for (let i = 0; i < 9; i++) {
      const x = casuale(sx, dx), y = yRiga(g) + casuale(-60, 24);
      radice.append(creaSvg('circle', { cx: x, cy: y, r: casuale(6, 11), fill: '#f2a7b8' }));
      radice.append(creaSvg('circle', { cx: x, cy: y, r: 2.8, fill: '#d96d84' }));
    }
  }

  // --- Cartello sul tronce ---
  const yCartello = yRiga(gMax) + 96;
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

  // --- Farfalla ---
  const farf = creaSvg('g', { transform: `translate(${troncoX - 880}, ${yRiga(1) - 120}) rotate(-12)` });
  farf.append(creaSvg('circle', { cx: -8, cy: -3, r: 9, fill: '#f2a7b8', opacity: 0.95 }));
  farf.append(creaSvg('circle', { cx: 8, cy: -3, r: 9, fill: '#f2a7b8', opacity: 0.95 }));
  farf.append(creaSvg('circle', { cx: -6, cy: 6, r: 5.5, fill: '#f6d1e0', opacity: 0.95 }));
  farf.append(creaSvg('circle', { cx: 6, cy: 6, r: 5.5, fill: '#f6d1e0', opacity: 0.95 }));
  farf.append(creaSvg('line', { x1: 0, y1: -10, x2: 0, y2: 8, stroke: '#5d564a', 'stroke-width': 3, 'stroke-linecap': 'round' }));
  radice.append(farf);

  // foglie che cadono
  for (let i = 0; i < 6; i++) {
    const g = 2 + Math.floor(rand() * 6);
    const [sx, dx] = estEnv(g);
    const x = casuale(sx - 80, dx + 80), y = yRiga(g) + casuale(50, 100);
    radice.append(creaSvg('ellipse', {
      cx: x, cy: y, rx: 9, ry: 5, fill: '#8fbe7a', opacity: 0.9,
      transform: `rotate(${casuale(-60, 60)} ${x} ${y})`,
    }));
  }

  return { elemento: radice, bounds: { x0, y0, x1, y1 } };
}
