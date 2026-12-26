// Scenografia: l'albero vero. Cielo, sole, nuvole, collina, tronce, rami,
// chioma, altalena, cartello e piccole creature. Tutto dietro le schede.

import { creaSvg } from './comune.js';
import { RIGA, ALTEZZA } from './layout.js';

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
    if (!righe.has(g)) righe.set(g, { minX: Infinity, maxX: -Infinity, y: g * RIGA + ALTEZZA / 2 });
    const r = righe.get(g);
    r.minX = Math.min(r.minX, p.x);
    r.maxX = Math.max(r.maxX, p.x + 176);
  }

  const gMax = Math.max(...righe.keys());
  // Il tronce sorge sotto l'antenato più remoto della persona radice.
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
  const troncoX = schedaAntenato.x + 88;
  const yRiga = g => (righe.get(g) ? righe.get(g).y : g * RIGA + ALTEZZA / 2);

  // Inviluppo convesso delle righe: la chioma si restringe solo verso la
  // cima e verso il tronce, senza zigzag fra una generazione e l'altra.
  const env = new Map();
  for (const [g, r] of righe) env.set(g, { minX: r.minX, maxX: r.maxX });
  // La sagoma deve CONTENERE ogni scheda: il bordo di ogni riga si allarga
  // fino a coprire anche le righe vicine (niente buchi di cielo fra le carte).
  const margine = g => (g >= 9 ? 120 : g >= 7 ? 190 : 230 + (g <= 2 ? 90 : 0));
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
  const estEnv = g => {
    const q = env.get(g) || { minX: troncoX - 300, maxX: troncoX + 300 };
    return [q.minX - margine(g), q.maxX + margine(g)];
  };

  const b = layout.bounds;
  const x0 = b.x0 - 780, x1 = b.x1 + 780;
  const suoloY = b.y1 + 170;
  const y0 = b.y0 - 640, y1 = suoloY + 330;
  const cimaTronco = yRiga(5) - 30;
  const yBraccia = yRiga(4) + 60;
  const yCartello = yRiga(8) + 40;

  const radice = creaSvg('g', { 'pointer-events': 'none' });

  // --- Cielo ---
  radice.append(creaSvg('defs', {},
    creaSvg('linearGradient', { id: 'cieloAlbero', x1: 0, y1: 0, x2: 0, y2: 1 },
      creaSvg('stop', { offset: '0', 'stop-color': '#bfe0f2' }),
      creaSvg('stop', { offset: '0.55', 'stop-color': '#dcebdf' }),
      creaSvg('stop', { offset: '1', 'stop-color': '#f2f3dd' }))));
  radice.append(creaSvg('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: 'url(#cieloAlbero)' }));

  // --- Sole sorridente ---
  const sole = creaSvg('g', { transform: `translate(${x0 + 470}, ${y0 + 300})` });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    sole.append(creaSvg('line', {
      x1: Math.cos(a) * 118, y1: Math.sin(a) * 118,
      x2: Math.cos(a) * 152, y2: Math.sin(a) * 152,
      stroke: '#f7c94b', 'stroke-width': 9, 'stroke-linecap': 'round',
    }));
  }
  sole.append(creaSvg('circle', { r: 96, fill: '#ffd66b', stroke: '#f5b942', 'stroke-width': 6 }));
  sole.append(creaSvg('circle', { cx: -30, cy: -18, r: 8, fill: '#8a5a33' }));
  sole.append(creaSvg('circle', { cx: 30, cy: -18, r: 8, fill: '#8a5a33' }));
  sole.append(creaSvg('path', { d: 'M -34 22 Q 0 52 34 22', stroke: '#8a5a33', 'stroke-width': 7, fill: 'none', 'stroke-linecap': 'round' }));
  radice.append(sole);

  // --- Nuvole ---
  const nuvola = (x, y, s) => {
    const g = creaSvg('g', { transform: `translate(${x}, ${y}) scale(${s})`, opacity: 0.92 });
    for (const [dx, dy, r] of [[-70, 8, 42], [0, -10, 56], [74, 6, 44], [10, 22, 48], [-38, 26, 40]]) {
      g.append(creaSvg('ellipse', { cx: dx, cy: dy, rx: r, ry: r * 0.72, fill: '#ffffff' }));
    }
    return g;
  };
  for (const [f, y, s] of [[0.13, 200, 1.15], [0.34, 380, 0.85], [0.55, 250, 1.05], [0.76, 420, 0.8], [0.93, 260, 1.1]]) {
    radice.append(nuvola(x0 + f * (x1 - x0), y0 + y, s));
  }

  // --- Uccellini in volo ---
  for (const [f, y, s] of [[0.28, 470, 1], [0.47, 540, 0.8], [0.68, 460, 0.9]]) {
    const x = x0 + f * (x1 - x0);
    radice.append(creaSvg('path', {
      d: `M ${x} ${y} q ${14 * s} ${-16 * s} ${28 * s} 0 q ${14 * s} ${-16 * s} ${28 * s} 0`,
      stroke: '#5d564a', 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round',
    }));
  }

  // --- Collina e prato ---
  radice.append(creaSvg('path', {
    d: `M ${x0} ${suoloY + 60} C ${x0 + (x1 - x0) * 0.25} ${suoloY - 30}, ${x0 + (x1 - x0) * 0.6} ${suoloY + 90}, ${x1} ${suoloY + 10} L ${x1} ${y1} L ${x0} ${y1} Z`,
    fill: '#94c46f',
  }));
  radice.append(creaSvg('rect', { x: x0, y: suoloY + 150, width: x1 - x0, height: y1 - suoloY - 150, fill: '#7fae5b' }));

  // --- Radici ---
  for (const [dx, dy, w] of [[-560, 150, 34], [-300, 70, 42], [0, 110, 40], [320, 70, 42], [580, 145, 34]]) {
    radice.append(creaSvg('path', {
      d: `M ${troncoX + dx * 0.25} ${suoloY + 20} C ${troncoX + dx * 0.5} ${suoloY + 50}, ${troncoX + dx * 0.8} ${suoloY + 60}, ${troncoX + dx} ${suoloY + dy}`,
      stroke: '#6e4526', 'stroke-width': w, fill: 'none', 'stroke-linecap': 'round',
    }));
  }

  // --- Tronce ---
  radice.append(creaSvg('path', {
    d: `M ${troncoX - 320} ${suoloY + 50}
        C ${troncoX - 300} ${cimaTronco + 360}, ${troncoX - 230} ${cimaTronco + 160}, ${troncoX - 190} ${cimaTronco}
        C ${troncoX - 75} ${cimaTronco - 40}, ${troncoX + 75} ${cimaTronco - 40}, ${troncoX + 190} ${cimaTronco}
        C ${troncoX + 230} ${cimaTronco + 160}, ${troncoX + 300} ${cimaTronco + 360}, ${troncoX + 320} ${suoloY + 50} Z`,
    fill: '#8a5a33',
  }));
  for (let i = 0; i < 7; i++) {
    const y = cimaTronco + 80 + i * ((suoloY - cimaTronco - 160) / 7);
    const x = troncoX + (i % 2 ? 30 : -38) + casuale(-16, 16);
    radice.append(creaSvg('path', {
      d: `M ${x} ${y} q ${casuale(-14, 14)} ${40} ${casuale(-8, 8)} ${86}`,
      stroke: '#6e4526', 'stroke-width': 6, fill: 'none', opacity: 0.55, 'stroke-linecap': 'round',
    }));
  }
  radice.append(creaSvg('ellipse', { cx: troncoX + 30, cy: cimaTronco + 300, rx: 15, ry: 24, fill: '#6e4526', opacity: 0.8 }));

  // --- Braccia orizzontali e rametti verso la chioma ---
  const braccio = verso => {
    const segno = verso === 'sx' ? -1 : 1;
    const fineX = verso === 'sx' ? x0 + 460 : x1 - 460;
    radice.append(creaSvg('path', {
      d: `M ${troncoX + segno * 46} ${cimaTronco + 30}
          C ${troncoX + segno * 1300} ${yBraccia - 90}, ${troncoX + segno * 3200} ${yBraccia - 60}, ${fineX} ${yRiga(3) + 40}`,
      stroke: '#7a4e2c', 'stroke-width': 36, fill: 'none', 'stroke-linecap': 'round',
    }));
    for (let f = 0.12; f <= 0.95; f += 0.22) {
      const bx = troncoX + segno * (46 + f * (Math.abs(fineX - troncoX) - 46));
      const by = cimaTronco + 30 + f * ((yRiga(3) + 40) - (cimaTronco + 30)) - 70;
      radice.append(creaSvg('path', {
        d: `M ${bx} ${by} C ${bx + segno * 40} ${by - 260}, ${bx + segno * 20} ${by - 420}, ${bx + segno * 90} ${yRiga(1) - 40}`,
        stroke: '#7a4e2c', 'stroke-width': 14, fill: 'none', 'stroke-linecap': 'round',
      }));
    }
  };
  braccio('sx');
  braccio('dx');
  for (const segno of [-1, 1]) {
    for (const [f, h] of [[0.3, yRiga(2)], [0.62, yRiga(1) + 60]]) {
      const bx = troncoX + segno * f * (x1 - x0) * 0.5;
      radice.append(creaSvg('path', {
        d: `M ${bx} ${yBraccia + 10} C ${bx + segno * 60} ${(yBraccia + h) / 2}, ${bx - segno * 60} ${h - 160}, ${bx} ${h}`,
        stroke: '#7a4e2c', 'stroke-width': 15, fill: 'none', 'stroke-linecap': 'round',
      }));
    }
  }

  // --- Altalena ---
  const altX = troncoX + 900;
  const gAlt = creaSvg('g', { transform: `rotate(-4 ${altX} ${yBraccia - 40})` });
  gAlt.append(creaSvg('line', { x1: altX - 15, y1: yBraccia - 40, x2: altX + 14, y2: suoloY - 120, stroke: '#b98d4f', 'stroke-width': 5 }));
  gAlt.append(creaSvg('line', { x1: altX + 15, y1: yBraccia - 40, x2: altX + 40, y2: suoloY - 120, stroke: '#b98d4f', 'stroke-width': 5 }));
  gAlt.append(creaSvg('line', { x1: altX + 14, y1: suoloY - 120, x2: altX + 40, y2: suoloY - 120, stroke: '#8a5a33', 'stroke-width': 9, 'stroke-linecap': 'round' }));
  gAlt.append(creaSvg('circle', { cx: altX + 27, cy: suoloY - 66, r: 27, fill: 'none', stroke: '#2f2a26', 'stroke-width': 15 }));
  radice.append(gAlt);

  // --- Chioma: una sola sagoma liscia che avvolge tutte le schede ---
  const profiloSinistro = [], profiloDestro = [];
  for (let g = gMax; g >= -1; g--) {
    const [sx, dx] = estEnv(g);
    profiloSinistro.push({ x: sx, y: yRiga(g) + ALTEZZA / 2 });
    profiloDestro.push({ x: dx, y: yRiga(g) + ALTEZZA / 2 });
  }
  profiloDestro.reverse();

  const puntiChioma = [
    ...profiloSinistro,
    { x: troncoX - 240, y: yRiga(-1) - 150 },
    { x: troncoX - 90, y: yRiga(-1) - 250 },
    { x: troncoX + 90, y: yRiga(-1) - 250 },
    { x: troncoX + 240, y: yRiga(-1) - 150 },
    ...profiloDestro,
    { x: troncoX + 150, y: yRiga(gMax) + 60 },
    { x: troncoX - 150, y: yRiga(gMax) + 60 },
  ];
  // Densifica il contorno: un ciuffo ogni ~240 pixel, per un bordo frondoso.
  const densifica = punti => {
    const out = [];
    for (let i = 0; i < punti.length - 1; i++) {
      const a = punti[i], b = punti[i + 1];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.max(1, Math.round(d / 240));
      for (let j = 0; j < n; j++) {
        const t = j / n;
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    out.push(punti[punti.length - 1]);
    return out;
  };
  const percorso = punti => {
    let d = `M ${punti[0].x} ${punti[0].y}`;
    for (let i = 1; i < punti.length - 1; i++) {
      const mx = (punti[i].x + punti[i + 1].x) / 2, my = (punti[i].y + punti[i + 1].y) / 2;
      d += ` Q ${punti[i].x} ${punti[i].y} ${mx} ${my}`;
    }
    d += ` L ${punti[punti.length - 1].x} ${punti[punti.length - 1].y} Z`;
    return d;
  };
  // fasce verdi per riga: garantiscono la copertura dietro le schede
  for (let g = -1; g <= gMax; g++) {
    if (!env.has(g)) continue;
    const [sx, dx] = estEnv(g);
    radice.append(creaSvg('rect', {
      x: sx, y: yRiga(g) - 115, width: dx - sx, height: RIGA + 34, rx: 70,
      fill: '#7fb069', opacity: 1,
    }));
  }
  const puntiFitti = densifica(puntiChioma);
  radice.append(creaSvg('path', { d: percorso(puntiFitti), fill: '#8db572' }));

  const centroY = puntiChioma.reduce((s, p) => s + p.y, 0) / puntiChioma.length;
  const interno = puntiFitti.map(p => ({
    x: troncoX + (p.x - troncoX) * 0.86,
    y: centroY + (p.y - centroY) * 0.88,
  }));
  radice.append(creaSvg('path', { d: percorso(interno), fill: '#a4c487', opacity: 0.85 }));

  // --- Bordatura di ciuffi lungo tutta la sagoma ---
  for (const p of puntiFitti) {
    radice.append(creaSvg('circle', { cx: p.x, cy: p.y, r: casuale(120, 175), fill: VERDI[Math.floor(rand() * VERDI.length)], opacity: 0.96 }));
    if (rand() < 0.6) radice.append(creaSvg('circle', { cx: p.x + casuale(-70, 70), cy: p.y + casuale(30, 80), r: casuale(85, 125), fill: VERDI[Math.floor(rand() * VERDI.length)], opacity: 0.92 }));
  }
  for (let x = troncoX - 420; x <= troncoX + 420; x += 130) {
    radice.append(creaSvg('circle', { cx: x + casuale(-30, 30), cy: yRiga(-1) - 236 + casuale(-16, 16), r: casuale(70, 110), fill: VERDI[Math.floor(rand() * 3) + 1], opacity: 0.96 }));
  }
  // foglioline sparse dentro la chioma
  for (let i = 0; i < 70; i++) {
    const g = -1 + Math.floor(rand() * (gMax + 1));
    const [sx, dx] = estEnv(g);
    radice.append(creaSvg('circle', {
      cx: casuale(sx + 60, Math.max(sx + 60, dx - 60)), cy: yRiga(g) + casuale(-70, 80),
      r: casuale(26, 58), fill: VERDI[Math.floor(rand() * VERDI.length)], opacity: 0.5,
    }));
  }
  // gemme rosa vicino alle generazioni giovani
  for (const g of [-1, 0]) {
    const [sx, dx] = estEnv(g);
    for (let i = 0; i < 9; i++) {
      const x = casuale(sx, dx), y = yRiga(g) + casuale(-80, 30);
      radice.append(creaSvg('circle', { cx: x, cy: y, r: casuale(7, 13), fill: '#f2a7b8' }));
      radice.append(creaSvg('circle', { cx: x, cy: y, r: 3.2, fill: '#d96d84' }));
    }
  }

  // --- Cartello sul tronce ---
  const cartello = creaSvg('g', { transform: `rotate(-2 ${troncoX} ${yCartello + 44})` });
  cartello.append(creaSvg('rect', { x: troncoX - 158, y: yCartello, width: 400, height: 116, rx: 12, fill: '#a26f3f', stroke: '#7a4e2c', 'stroke-width': 5 }));
  cartello.append(creaSvg('circle', { cx: troncoX - 132, cy: yCartello + 18, r: 4, fill: '#5c3a20' }));
  cartello.append(creaSvg('circle', { cx: troncoX + 132, cy: yCartello + 18, r: 4, fill: '#5c3a20' }));
  const t1 = creaSvg('text', { x: troncoX, y: yCartello + 46, 'text-anchor': 'middle', 'font-size': 38, fill: '#f7ecd7', 'font-family': 'Fraunces, Georgia, serif' });
  t1.textContent = 'Famiglia';
  const t2 = creaSvg('text', { x: troncoX, y: yCartello + 90, 'text-anchor': 'middle', 'font-size': 38, fill: '#f7ecd7', 'font-family': 'Fraunces, Georgia, serif' });
  t2.textContent = 'Camposilvan';
  cartello.append(t1, t2);
  radice.append(cartello);

  // --- Uccellino sul cartello ---
  const uccellino = creaSvg('g', { transform: `translate(${troncoX + 118}, ${yCartello - 10})` });
  uccellino.append(creaSvg('ellipse', { cx: 0, cy: 0, rx: 16, ry: 12, fill: '#d98e5f' }));
  uccellino.append(creaSvg('circle', { cx: 13, cy: -9, r: 8, fill: '#d98e5f' }));
  uccellino.append(creaSvg('path', { d: 'M 20 -9 l 8 3 l -8 3 z', fill: '#f0b429' }));
  uccellino.append(creaSvg('path', { d: 'M -14 -2 l -10 -4 l 3 8 z', fill: '#b97548' }));
  uccellino.append(creaSvg('circle', { cx: 15, cy: -11, r: 2, fill: '#3a322a' }));
  uccellino.append(creaSvg('line', { x1: -3, y1: 11, x2: -3, y2: 16, stroke: '#8a5a33', 'stroke-width': 2.5 }));
  uccellino.append(creaSvg('line', { x1: 4, y1: 11, x2: 4, y2: 16, stroke: '#8a5a33', 'stroke-width': 2.5 }));
  radice.append(uccellino);

  // --- Prato: fili d'erba, fiorellini, funghi, lumaca ---
  for (let x = x0 + 160; x < x1 - 160; x += 430) {
    if (Math.abs(x - troncoX) < 220) continue;
    radice.append(creaSvg('path', {
      d: `M ${x} ${suoloY + 60} q -8 -26 -14 -34 M ${x + 6} ${suoloY + 60} q 2 -30 6 -38 M ${x + 12} ${suoloY + 60} q 10 -24 18 -30`,
      stroke: '#527d3d', 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round',
    }));
  }
  const petali = ['#f6d1e0', '#f9e3a0', '#ffffff', '#f2a7b8'];
  for (let x = x0 + 500; x < x1 - 500; x += 940) {
    if (Math.abs(x - troncoX) < 300) continue;
    const colore = petali[Math.floor(rand() * petali.length)];
    const fiore = creaSvg('g', { transform: `translate(${x}, ${suoloY + 34})` });
    fiore.append(creaSvg('line', { x1: 0, y1: 0, x2: 0, y2: -26, stroke: '#527d3d', 'stroke-width': 4 }));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      fiore.append(creaSvg('circle', { cx: Math.cos(a) * 9, cy: -26 + Math.sin(a) * 9, r: 6.5, fill: colore }));
    }
    fiore.append(creaSvg('circle', { cy: -26, r: 4.5, fill: '#f0b429' }));
    radice.append(fiore);
  }
  const fungo = creaSvg('g', { transform: `translate(${troncoX + 360}, ${suoloY + 52})` });
  fungo.append(creaSvg('rect', { x: -7, y: -16, width: 14, height: 18, rx: 4, fill: '#f3e6cf' }));
  fungo.append(creaSvg('path', { d: 'M -22 -14 Q 0 -44 22 -14 Z', fill: '#d95f4c' }));
  fungo.append(creaSvg('circle', { cx: -8, cy: -24, r: 3.5, fill: '#fff' }));
  fungo.append(creaSvg('circle', { cx: 7, cy: -27, r: 3, fill: '#fff' }));
  radice.append(fungo);
  const lumaca = creaSvg('g', { transform: `translate(${troncoX - 430}, ${suoloY + 66})` });
  lumaca.append(creaSvg('circle', { cx: 0, cy: -14, r: 15, fill: '#d9a05b', stroke: '#8a5a33', 'stroke-width': 3 }));
  lumaca.append(creaSvg('path', { d: 'M 0 -14 m -7 0 a 7 7 0 1 1 14 0 a 7 7 0 1 1 -14 0', fill: 'none', stroke: '#8a5a33', 'stroke-width': 2.5 }));
  lumaca.append(creaSvg('path', { d: 'M -14 -8 Q 6 -2 22 -8 L 22 0 Q 4 6 -14 0 Z', fill: '#b8c48a' }));
  lumaca.append(creaSvg('line', { x1: 20, y1: -8, x2: 24, y2: -18, stroke: '#8a9a5b', 'stroke-width': 2.5 }));
  radice.append(lumaca);

  // --- Farfalla ---
  const farf = creaSvg('g', { transform: `translate(${troncoX - 1150}, ${yRiga(1) - 170}) rotate(-12)` });
  farf.append(creaSvg('circle', { cx: -10, cy: -4, r: 11, fill: '#f2a7b8', opacity: 0.95 }));
  farf.append(creaSvg('circle', { cx: 10, cy: -4, r: 11, fill: '#f2a7b8', opacity: 0.95 }));
  farf.append(creaSvg('circle', { cx: -7, cy: 8, r: 7, fill: '#f6d1e0', opacity: 0.95 }));
  farf.append(creaSvg('circle', { cx: 7, cy: 8, r: 7, fill: '#f6d1e0', opacity: 0.95 }));
  farf.append(creaSvg('line', { x1: 0, y1: -12, x2: 0, y2: 10, stroke: '#5d564a', 'stroke-width': 3.5, 'stroke-linecap': 'round' }));
  radice.append(farf);

  // foglie che cadono
  for (let i = 0; i < 6; i++) {
    const g = 3 + Math.floor(rand() * 5);
    const [sx, dx] = estEnv(g);
    const x = casuale(sx - 100, dx + 100), y = yRiga(g) + casuale(60, 120);
    radice.append(creaSvg('ellipse', {
      cx: x, cy: y, rx: 10, ry: 5.5, fill: '#8fbe7a', opacity: 0.9,
      transform: `rotate(${casuale(-60, 60)} ${x} ${y})`,
    }));
  }

  return { elemento: radice, bounds: { x0, y0, x1, y1 } };
}
