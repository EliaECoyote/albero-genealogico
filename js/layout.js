// Layout dell'albero: una scheda per persona, coppie affiancate, figli sotto.

export const LARGHEZZA = 128;
export const ALTEZZA = 80;
export const GAP_COPPIA = 14;
export const GAP_FRATELLI = 26;
export const GAP_RADICI = 84;
export const RIGA = 176;

// Raggruppa i fratelli sotto la stessa coppia di genitori.
function famiglie(modello) {
  const per = new Map(modello.dati.persone.map(p => [p.id, p]));
  const mappa = new Map();
  const prendi = chiave => {
    if (!mappa.has(chiave)) mappa.set(chiave, { chiave, genitori: [], figli: [] });
    return mappa.get(chiave);
  };
  const indice = new Map(modello.dati.persone.map((p, i) => [p.id, i]));

  for (const p of modello.dati.persone) {
    // Un figlio senza padre (o senza madre) entra nella famiglia della coppia del genitore che ha.
    let pa = p.padre, ma = p.madre;
    if (!pa && ma) { const g = per.get(ma); if (g && g.coniuge) pa = g.coniuge; }
    if (!ma && pa) { const g = per.get(pa); if (g && g.coniuge) ma = g.coniuge; }
    if (pa || ma) {
      const f = prendi([pa, ma].filter(Boolean).sort().join('+'));
      if (!f.genitori.length) f.genitori = [pa, ma].filter(Boolean);
      f.figli.push(p.id);
    }
    if (p.coniuge) {
      const chiave = [p.id, p.coniuge].sort().join('+');
      const f = prendi(chiave);
      if (!f.genitori.length) f.genitori = [p.id, p.coniuge];
    }
  }
  for (const f of mappa.values()) {
    f.figli.sort((a, b) => {
      const ya = modello.annoDi(modello.per.get(a));
      const yb = modello.annoDi(modello.per.get(b));
      if (ya == null && yb == null) return indice.get(a) - indice.get(b);
      if (ya == null) return 1;
      if (yb == null) return -1;
      return ya - yb || indice.get(a) - indice.get(b);
    });
  }
  return mappa;
}

export function calcolaLayout(modello, radiceId) {
  const fam = famiglie(modello);
  const per = modello.per;

  const unitaDi = new Map();   // persona -> famiglia in cui è genitore
  const origineDi = new Map(); // persona -> famiglia in cui è figlio
  for (const f of fam.values()) {
    for (const g of f.genitori) if (!unitaDi.has(g)) unitaDi.set(g, f);
    for (const c of f.figli) if (!origineDi.has(c)) origineDi.set(c, f);
  }
  const sopra = f => {
    for (const g of f.genitori) if (origineDi.has(g)) return origineDi.get(g);
    return null;
  };
  for (const f of fam.values()) f.sopra = sopra(f);

  // Generazioni: la radice è la riga più in basso.
  const gen = new Map([[radiceId, 0]]);
  const coda = [radiceId];
  while (coda.length) {
    const id = coda.shift();
    const g = gen.get(id);
    const p = per.get(id);
    const visita = (nodoId, dg) => {
      if (nodoId && !gen.has(nodoId)) { gen.set(nodoId, g + dg); coda.push(nodoId); }
    };
    visita(p.padre, 1); visita(p.madre, 1); visita(p.coniuge, 0);
    for (const c of modello.figliDi.get(id) || []) visita(c, -1);
  }
  const maxGen = Math.max(...gen.values());

  // Larghezze, dal basso verso l'alto.
  const larghezzaCoppia = f => f.genitori.length * LARGHEZZA + (f.genitori.length - 1) * GAP_COPPIA;
  const misura = f => {
    if (f.larghezza != null) return f.larghezza;
    let figli = 0, quanti = 0;
    for (const c of f.figli) {
      const u = unitaDi.get(c);
      if (u && u.sopra === f) figli += misura(u);
      else if (!u) figli += LARGHEZZA;
      else continue; // figlio disegnato altrove: solo collegamento
      quanti++;
    }
    f.larghezzaFigli = quanti ? figli + (quanti - 1) * GAP_FRATELLI : 0;
    f.larghezza = Math.max(larghezzaCoppia(f), f.larghezzaFigli);
    return f.larghezza;
  };

  // Posizioni.
  const posizioni = new Map();
  const ingressi = []; // famiglia di origine -> famiglia in cui il figlio e' disegnato
  const gruppoDi = new Map(); // scheda -> gruppo (famiglia radice) in cui e' disegnata
  const posiziona = (f, x0, profondo = 0, gruppo = f) => {
    if (profondo > 100) return;
    const w = f.larghezza;
    const wCoppia = larghezzaCoppia(f);
    const xCoppia = x0 + (w - wCoppia) / 2;
    const yCoppia = gen.get(f.genitori[0]) * RIGA; // l'albero sale: antenati in basso
    // Una persona con due famiglie si disegna una sola volta, nella sua famiglia principale.
    const qui = f.genitori.filter(g => unitaDi.get(g) === f);
    qui.forEach((g, i) => {
      posizioni.set(g, { x: xCoppia + i * (LARGHEZZA + GAP_COPPIA), y: yCoppia });
      gruppoDi.set(g, gruppo);
    });
    // Ordine dei figli nella fascia: il piu' carico di discendenti al
    // centro, chi non ha figli ai bordi. La generazione resta densa in
    // mezzo e si sfuma verso l'esterno.
    const daPorre = [];
    for (const c of f.figli) {
      const u = unitaDi.get(c);
      if (u && u.sopra === f) daPorre.push({ c, u, peso: u.larghezza });
      else if (u) ingressi.push({ da: f, a: u });
      else daPorre.push({ c, u: null, peso: LARGHEZZA });
    }
    const sequenza = [];
    daPorre.sort((a, b) => b.peso - a.peso);
    for (let i = 0; i < daPorre.length; i++) {
      if (i % 2 === 0) sequenza.push(daPorre[i]);
      else sequenza.unshift(daPorre[i]);
    }
    let x = x0 + (w - f.larghezzaFigli) / 2;
    for (const { c, u } of sequenza) {
      if (u) {
        posiziona(u, x, profondo + 1, gruppo);
        x += u.larghezza + GAP_FRATELLI;
      } else {
        const yc = gen.get(c) * RIGA;
        posizioni.set(c, { x, y: yc });
        gruppoDi.set(c, gruppo);
        x += LARGHEZZA + GAP_FRATELLI;
      }
    }
  };

  const radici = [...fam.values()].filter(f => !f.sopra)
    .sort((a, b) => indiceDi(a) - indiceDi(b));
  function indiceDi(f) {
    return Math.min(...f.genitori.map(g => modello.dati.persone.findIndex(p => p.id === g)));
  }

  let x = 0;
  const bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const r of radici) {
    misura(r);
    posiziona(r, x, 0, r);
    x += r.larghezza + GAP_RADICI;
  }

  // I gruppi laterali (famiglie dei suoceri, secondi rami) si avvicinano
  // alla famiglia in cui entrano sposandosi: niente curve che attraversano
  // tutto il disegno. Ogni gruppo scivola in orizzontale fino al primo
  // posto libero vicino alla sua ancora.
  const principale = radici.reduce((a, b) => (b.larghezza > a.larghezza ? b : a));
  const gruppoDellaFam = fam => (fam.genitori && fam.genitori.length ? gruppoDi.get(fam.genitori[0]) : undefined);
  const sospesoVerso = new Map();
  for (const ing of ingressi) sospesoVerso.set(ing.da, ing.a);
  const laterali = radici.filter(r => r !== principale);
  for (let giro = 0; giro < 3; giro++) {
    for (const r of laterali) {
      const ids = [...gruppoDi.entries()].filter(([, g]) => g === r).map(([id]) => id);
      if (!ids.length) continue;
      // ancora: la famiglia in cui il gruppo entra, o un coniuge disegnato altrove
      let anchorX = null;
      for (const [da, a] of sospesoVerso) {
        if (gruppoDellaFam(da) === r && gruppoDellaFam(a) !== r) {
          const g = a.genitori.filter(q => posizioni.has(q));
          if (g.length) anchorX = g.reduce((s2, q) => s2 + posizioni.get(q).x + LARGHEZZA / 2, 0) / g.length;
          break;
        }
      }
      if (anchorX == null) {
        for (const g of r.genitori) {
          if (gruppoDi.get(g) !== r && posizioni.has(g)) { anchorX = posizioni.get(g).x + LARGHEZZA / 2; break; }
        }
      }
      if (anchorX == null) continue;
      const miePos = ids.map(id => posizioni.get(id));
      const minX = Math.min(...miePos.map(p => p.x)), maxX = Math.max(...miePos.map(p => p.x)) + LARGHEZZA;
      const centro = (minX + maxX) / 2;
      if (Math.abs(centro - anchorX) < 30) continue;
      // rettangoli d'ingombro degli altri gruppi, per riga
      const perY = new Map();
      for (const [id, p] of posizioni) {
        if (gruppoDi.get(id) === r) continue;
        if (!perY.has(p.y)) perY.set(p.y, []);
        perY.get(p.y).push(p.x);
      }
      const libero = dx => {
        for (const p of miePos) {
          const nx = p.x + dx;
          for (const ox of perY.get(p.y) || []) {
            if (Math.abs(nx - ox) < LARGHEZZA + 14) return false;
          }
        }
        return true;
      };
      const base = anchorX - centro;
      const dir = base >= 0 ? 1 : -1;
      const passo = 26;
      let sposta = null;
      for (let k = 0; k < 1400 && sposta == null; k++) {
        for (const dx of [base + k * passo * dir, base - k * passo * dir]) {
          if (libero(dx)) { sposta = dx; break; }
        }
      }
      if (sposta == null || Math.abs(sposta) < 30) continue;
      for (const id of ids) posizioni.get(id).x += sposta;
    }
  }

  // Compattazione: nelle fasce poco dense (le generazioni giovani) restano
  // vuoti enormi sopra le famiglie numerose. Ogni vuoto piu' largo di un
  // respiro si riduce; le coppie non si separano mai.
  const SOGLIA_VUOTO = 180;
  const bande = new Map();
  for (const id of posizioni.keys()) {
    const y = posizioni.get(id).y;
    if (!bande.has(y)) bande.set(y, []);
    bande.get(y).push(id);
  }
  for (const [y, ids] of bande) {
    const inUnita = new Set();
    const unita = [];
    for (const id of [...ids].sort((a, b) => posizioni.get(a).x - posizioni.get(b).x)) {
      if (inUnita.has(id)) continue;
      const coniuge = modello.per.get(id).coniuge;
      const coppia = coniuge && posizioni.has(coniuge) && posizioni.get(coniuge).y === y && !inUnita.has(coniuge);
      if (coppia) { unita.push([id, coniuge]); inUnita.add(id); inUnita.add(coniuge); }
      else { unita.push([id]); inUnita.add(id); }
    }
    for (let i = 1; i < unita.length; i++) {
      const finePrecedente = Math.max(...unita[i - 1].map(q => posizioni.get(q).x)) + LARGHEZZA;
      const inizio = Math.min(...unita[i].map(q => posizioni.get(q).x));
      const vuoto = inizio - finePrecedente;
      if (vuoto > SOGLIA_VUOTO) {
        for (const q of unita[i]) posizioni.get(q).x -= vuoto - SOGLIA_VUOTO;
      }
    }
  }

  // Recentra ogni banda sull'asse dell'albero (il centro della banda piu'
  // larga): la sagoma diventa un rombo compatto, non fasce spostate a caso.
  let asse = 0, spanMax = -1;
  for (const [y, ids] of bande) {
    const xs = ids.map(id => posizioni.get(id).x);
    const span = Math.max(...xs) - Math.min(...xs);
    if (span > spanMax) {
      spanMax = span;
      asse = (Math.min(...xs) + Math.max(...xs) + LARGHEZZA) / 2;
    }
  }
  for (const [y, ids] of bande) {
    const xs = ids.map(id => posizioni.get(id).x);
    const centro = (Math.min(...xs) + Math.max(...xs) + LARGHEZZA) / 2;
    const sposta = asse - centro;
    if (Math.abs(sposta) < 2) continue;
    for (const id of ids) posizioni.get(id).x += sposta;
  }

  // I fili si ricavano dalle posizioni finali: i coniugi in orizzontale,
  // i genitori sotto i figli, la freccia entra nella scheda del figlio.
  // Il centro di partenza e' la coppia dei genitori; se il figlio ha un solo
  // genitore noto, parte da quella scheda: il disegno non afferma un padre
  // che non risulta dai dati.
  const collegamenti = [];
  const coppieViste = new Set();
  const centroDi = id => {
    const p = posizioni.get(id);
    const coniuge = modello.per.get(id).coniuge;
    if (coniuge && posizioni.has(coniuge) && posizioni.get(coniuge).y === p.y) {
      const q = posizioni.get(coniuge);
      return (Math.min(p.x, q.x) + Math.max(p.x, q.x)) / 2 + LARGHEZZA / 2;
    }
    return p.x + LARGHEZZA / 2;
  };
  for (const [id, p] of posizioni) {
    const persona = modello.per.get(id);
    if (persona.coniuge && posizioni.has(persona.coniuge)) {
      const chiave = [id, persona.coniuge].sort().join('+');
      if (!coppieViste.has(chiave)) {
        coppieViste.add(chiave);
        const q = posizioni.get(persona.coniuge);
        const [sx, dx] = p.x < q.x ? [p, q] : [q, p];
        collegamenti.push({ tipo: 'coniuge', x1: sx.x + LARGHEZZA, y1: p.y + ALTEZZA / 2, x2: dx.x, y2: p.y + ALTEZZA / 2 });
      }
    }
    const genitori = [persona.padre, persona.madre].filter(g => g && posizioni.has(g));
    if (!genitori.length) continue;
    const x1 = genitori.length === 2 ? (posizioni.get(genitori[0]).x + posizioni.get(genitori[1]).x) / 2 + LARGHEZZA / 2 : posizioni.get(genitori[0]).x + LARGHEZZA / 2;
    collegamenti.push({ tipo: 'figlio', x1, y1: posizioni.get(genitori[0]).y, x2: centroDi(id), y2: p.y + ALTEZZA });
  }

  for (const { x, y } of posizioni.values()) {
    bounds.x0 = Math.min(bounds.x0, x);
    bounds.y0 = Math.min(bounds.y0, y);
    bounds.x1 = Math.max(bounds.x1, x + LARGHEZZA);
    bounds.y1 = Math.max(bounds.y1, y + ALTEZZA);
  }

  return { posizioni, collegamenti, bounds, gen };
}

// Vista locale: il mondo di una persona (antenati, fratelli, discendenti).
export function layoutVista(modello, focusId) {
  const per = modello.per;
  const figliDi = modello.figliDi;
  const dentro = new Set([focusId]);

  const coGenitori = (a, b) => (figliDi.get(a) || []).some(f => (figliDi.get(b) || []).includes(f));

  // Antenati: tre generazioni, con coppie complete.
  let livello = [focusId];
  for (let n = 1; n <= 3; n++) {
    const nuovi = [];
    for (const id of livello) {
      const p = per.get(id);
      for (const g of [p.padre, p.madre]) if (g && !dentro.has(g)) { dentro.add(g); nuovi.push(g); }
    }
    for (const id of nuovi) {
      const c = per.get(id).coniuge;
      if (c && !dentro.has(c) && coGenitori(id, c)) dentro.add(c);
    }
    livello = nuovi;
  }

  // Discendenti: due generazioni. Troppi nipoti: si fermano ai figli.
  livello = [focusId];
  for (let n = 1; n <= 2; n++) {
    const nuovi = [];
    for (const id of livello) for (const f of figliDi.get(id) || []) if (!dentro.has(f)) { dentro.add(f); nuovi.push(f); }
    if (n === 1) for (const id of nuovi) { const c = per.get(id).coniuge; if (c && !dentro.has(c)) dentro.add(c); }
    if (n === 2 && nuovi.length > 14) { for (const id of nuovi) dentro.delete(id); break; }
    livello = nuovi;
  }

  // Fratelli del focus e suo coniuge.
  const foc = per.get(focusId);
  for (const g of [foc.padre, foc.madre]) {
    if (!g) continue;
    for (const f of figliDi.get(g) || []) if (f !== focusId) dentro.add(f);
  }
  if (foc.coniuge) dentro.add(foc.coniuge);

  // Generazione relativa: il focus è la riga 0.
  const gen = new Map([[focusId, 0]]);
  const coda = [focusId];
  while (coda.length) {
    const id = coda.shift();
    const g = gen.get(id);
    const p = per.get(id);
    const visita = (nid, dg) => {
      if (nid && dentro.has(nid) && !gen.has(nid)) { gen.set(nid, g + dg); coda.push(nid); }
    };
    visita(p.padre, -1); visita(p.madre, -1); visita(p.coniuge, 0);
    for (const k of ['padre', 'madre']) {
      if (!p[k]) continue;
      for (const f of figliDi.get(p[k]) || []) visita(f, 0);
    }
    for (const f of figliDi.get(id) || []) visita(f, 1);
  }

  const perRiga = new Map();
  for (const id of dentro) {
    let g = gen.get(id);
    if (g == null) g = 0;
    g = Math.max(-3, Math.min(3, g));
    if (!perRiga.has(g)) perRiga.set(g, []);
    perRiga.get(g).push(id);
  }

  const GAP = 24;
  const yDi = g => (g + 3) * RIGA; // gen -3 in alto, il focus al centro, i discendenti sotto
  const posizioni = new Map();
  const centroDi = new Map(); // id -> centro x

  const raggruppaCoppie = lista => {
    const unita = [], presi = new Set();
    for (const id of lista) {
      if (presi.has(id)) continue;
      const p = per.get(id);
      if (p.coniuge && lista.includes(p.coniuge) && !presi.has(p.coniuge)) {
        unita.push([id, p.coniuge]); presi.add(id); presi.add(p.coniuge);
      } else { unita.push([id]); presi.add(id); }
    }
    return unita;
  };
  const annoUnita = u => {
    const anno = modello.annoDi(per.get(u[0]));
    return anno == null ? 99999 : anno;
  };
  const disponiRiga = (g, unita, centratura) => {
    let x = 0;
    const piazzate = [];
    for (const u of unita) {
      const w = u.length * LARGHEZZA + (u.length - 1) * GAP_COPPIA;
      piazzate.push({ u, x, w });
      u.forEach((id, i) => { posizioni.set(id, { x: x + i * (LARGHEZZA + GAP_COPPIA), y: yDi(g) }); centroDi.set(id, x + i * (LARGHEZZA + GAP_COPPIA) + LARGHEZZA / 2); });
      x += w + GAP;
    }
    if (centratura != null) {
      const sposta = centratura - centraturaAttuale(piazzate, u => u);
      for (const { u } of piazzate) u.forEach(id => {
        const q = posizioni.get(id); q.x += sposta; centroDi.set(id, q.x + LARGHEZZA / 2);
      });
    }
    return piazzate;
  };
  const centraturaAttuale = piazzate => {
    let s = 0, n = 0;
    for (const { u } of piazzate) for (const id of u) { s += centroDi.get(id); n++; }
    return n ? s / n : 0;
  };

  // Riga 0: fratelli e focus, centrati sulla persona focus.
  const riga0 = perRiga.get(0) || [focusId];
  const unita0 = raggruppaCoppie(riga0);
  unita0.sort((a, b) => annoUnita(a) - annoUnita(b));
  let x0 = 0;
  const posizioneUnita = [];
  for (const u of unita0) {
    const w = u.length * LARGHEZZA + (u.length - 1) * GAP_COPPIA;
    posizioneUnita.push({ u, x: x0, w });
    u.forEach((id, i) => { posizioni.set(id, { x: x0 + i * (LARGHEZZA + GAP_COPPIA), y: yDi(0) }); centroDi.set(id, x0 + i * (LARGHEZZA + GAP_COPPIA) + LARGHEZZA / 2); });
    x0 += w + GAP;
  }
  const unitaFocus = posizioneUnita.find(q => q.u.includes(focusId));
  const offsetFocus = unitaFocus.u.indexOf(focusId) * (LARGHEZZA + GAP_COPPIA);
  const sposta0 = -(unitaFocus.x + offsetFocus + LARGHEZZA / 2);
  for (const { u } of posizioneUnita) u.forEach(id => {
    const q = posizioni.get(id); q.x += sposta0; centroDi.set(id, q.x + LARGHEZZA / 2);
  });

  const anchorDi = new Map();
  const calcolaAncore = (riga, direzione) => {
    for (const id of riga) {
      const p = per.get(id);
      let bersagli = [];
      if (direzione === 'su') {
        for (const k of ['padre', 'madre']) if (p[k] && centroDi.has(p[k])) bersagli.push(centroDi.get(p[k]));
      } else {
        for (const f of figliDi.get(id) || []) if (centroDi.has(f)) bersagli.push(centroDi.get(f));
      }
      anchorDi.set(id, bersagli.length ? bersagli.reduce((s, v) => s + v, 0) / bersagli.length : null);
    }
  };
  // Righe verso l'alto e verso il basso: ogni unità si centra sulla sua ancora
  // (il centro dei figli per gli antenati, dei genitori per i discendenti),
  // spingendosi in avanti solo quando si sovrappone a un'altra unità.
  const larghezzaUnita = u => u.length * LARGHEZZA + (u.length - 1) * GAP_COPPIA;
  const disponiRigaAncorate = g => {
    const riga = perRiga.get(g) || [];
    if (!riga.length) return;
    calcolaAncore(riga, g < 0 ? 'giu' : 'su');
    const unita = raggruppaCoppie(riga);
    const anchorDiUnita = u => {
      const valori = u.map(id => anchorDi.get(id)).filter(v => v != null);
      return valori.length ? valori.reduce((s, v) => s + v, 0) / valori.length : null;
    };
    const ordinate = unita.map(u => ({ u, a: anchorDiUnita(u) }))
      .sort((p, q) => (p.a ?? annoUnita(p.u) * 4) - (q.a ?? annoUnita(q.u) * 4));
    const xDi = new Map();
    let prevEnd = -Infinity;
    for (const { u, a } of ordinate) {
      let x = a != null ? a - larghezzaUnita(u) / 2 : null;
      if (x == null || x < prevEnd + GAP) x = Number.isFinite(prevEnd) ? prevEnd + GAP : 0;
      xDi.set(u, x);
      prevEnd = x + larghezzaUnita(u);
    }
    for (const { u } of ordinate) {
      const ux = xDi.get(u);
      u.forEach((id, i) => {
        posizioni.set(id, { x: ux + i * (LARGHEZZA + GAP_COPPIA), y: yDi(g) });
        centroDi.set(id, ux + i * (LARGHEZZA + GAP_COPPIA) + LARGHEZZA / 2);
      });
    }
  };
  for (const g of [1, 2]) disponiRigaAncorate(g);
  for (const g of [-1, -2, -3]) disponiRigaAncorate(g);

  // Collegamenti.
  const collegamenti = [];
  const coniugiVisti = new Set();
  for (const id of dentro) {
    const p = per.get(id), pc = posizioni.get(id);
    if (!pc) continue;
    if (p.coniuge && dentro.has(p.coniuge)) {
      const chiave = [id, p.coniuge].sort().join('+');
      if (!coniugiVisti.has(chiave)) {
        coniugiVisti.add(chiave);
        const q = posizioni.get(p.coniuge);
        const [sx, dx] = pc.x < q.x ? [pc, q] : [q, pc];
        collegamenti.push({ tipo: 'coniuge', x1: sx.x + LARGHEZZA, y1: pc.y + ALTEZZA / 2, x2: dx.x, y2: pc.y + ALTEZZA / 2 });
      }
    }
    for (const k of ['padre', 'madre']) {
      const g = p[k];
      if (!g || !dentro.has(g)) continue;
      const gp = posizioni.get(g);
      if (!gp) continue;
      const altro = k === 'padre' ? p.madre : p.padre;
      let x1 = gp.x + LARGHEZZA / 2;
      if (altro && dentro.has(altro) && posizioni.has(altro)) {
        const ap = posizioni.get(altro);
        x1 = (Math.min(gp.x, ap.x) + Math.max(gp.x, ap.x) + LARGHEZZA) / 2;
      }
      collegamenti.push({ tipo: 'figlio', x1, y1: gp.y + ALTEZZA, x2: pc.x + LARGHEZZA / 2, y2: pc.y });
    }
  }

  const bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const { x, y } of posizioni.values()) {
    bounds.x0 = Math.min(bounds.x0, x); bounds.y0 = Math.min(bounds.y0, y);
    bounds.x1 = Math.max(bounds.x1, x + LARGHEZZA); bounds.y1 = Math.max(bounds.y1, y + ALTEZZA);
  }
  const righe = [];
  for (const g of [-3, -2, -1, 0, 1, 2, 3]) if (perRiga.has(g)) righe.push({ gen: g, y: yDi(g) });

  return { posizioni, collegamenti, bounds, gen, righe };
}


// Layout "poster": le generazioni formano la chioma di un albero.
// La generazione piu giovane sta in cima (le gemme), il capostitite in basso
// accanto al tronce. Ogni riga e' giustificata sulla larghezza della chioma
// a quella altezza, cosi le persone disegnano la sagoma dell'albero.
export const PASSO = 112;

export function layoutPoster(modello, radiceId) {
  const base = calcolaLayout(modello, radiceId);
  const per = modello.per;
  const maxGen = Math.max(...base.gen.values());

  // persone per generazione, nell'ordine del layout precedente
  // (che tiene le famiglie vicine fra loro)
  const righe = new Map();
  for (const [id, p] of base.posizioni) {
    const g = base.gen.get(id) ?? 0;
    if (!righe.has(g)) righe.set(g, []);
    righe.get(g).push({ id, x: p.x });
  }
  for (const lista of righe.values()) lista.sort((a, b) => a.x - b.x);

  const raggruppaCoppie = ids => {
    const unita = [], presi = new Set();
    for (const { id } of ids) {
      if (presi.has(id)) continue;
      const coniuge = per.get(id).coniuge;
      const presente = ids.some(q => q.id === coniuge);
      if (coniuge && presente && !presi.has(coniuge)) {
        const coppia = ids.find(q => q.id === coniuge);
        unita.push([{ id }, coppia].sort((a, b) => a.x - b.x).map(q => q.id));
        presi.add(id); presi.add(coniuge);
      } else { unita.push([id]); presi.add(id); }
    }
    return unita;
  };

  // larghezza della riga: il contenuto piu un respiro fisso.
  // Le righe con poche persone (il tronce) restano strette, quelle con molte
  // (la chioma) si allargano: la forma dell'albero nasce dai dati.
  const larghezzaChioma = g => {
    const lista = righe.get(g) || [];
    const unita = raggruppaCoppie(lista);
    const naturale = unita.reduce((s, u) => s + u.length * LARGHEZZA, 0) + (unita.length - 1) * 24;
    return { larghezza: naturale + 240, unita };
  };

  // Posizionamento con ancoraggio: due passate alternate in cui ogni gruppo
  // di famiglia si centra sotto i suoi genitori e sopra i suoi figli.
  const posizioni = new Map();
  const centro = new Map();
  const y = g => (maxGen - g) * PASSO;

  // stato iniziale: ordine del layout precedente
  for (const [g, lista] of righe.entries()) {
    for (const q of lista) {
      posizioni.set(q.id, { x: q.x, y: y(g) });
      centro.set(q.id, q.x + LARGHEZZA / 2);
    }
  }

  const figliDiretti = id => (modello.figliDi.get(id) || []).filter(f => posizioni.has(f));

  const disponiRiga = (g, tipoAncora) => {
    const unita = raggruppaCoppie(righe.get(g) || []);
    const ancoraDi = u => {
      const valori = [];
      for (const id of u) {
        const p = per.get(id);
        if (tipoAncora === 'genitori') {
          for (const k of ['padre', 'madre']) {
            if (p[k] && centro.has(p[k])) valori.push(centro.get(p[k]));
          }
        } else {
          for (const f of figliDiretti(id)) valori.push(centro.get(f));
        }
      }
      return valori.length ? valori.reduce((s, v) => s + v, 0) / valori.length : null;
    };
    const w = u => u.length * LARGHEZZA + (u.length - 1) * GAP_COPPIA;
    const ordinate = unita.map(u => ({ u, a: ancoraDi(u) }))
      .sort((p, q) => (p.a ?? centro.get(p.u[0])) - (q.a ?? centro.get(q.u[0])));
    // posizione obiettivo: centrata sull'ancora; poi spazzata anti-sovrapposizione
    const obiettivo = new Map();
    for (const { u, a } of ordinate) obiettivo.set(u, a != null ? a - w(u) / 2 : centro.get(u[0]) - w(u) / 2);
    let fine = -Infinity;
    for (const { u } of ordinate) {
      let x = obiettivo.get(u);
      if (x < fine + 24) x = fine + 24;
      obiettivo.set(u, x);
      fine = x + w(u);
    }
    for (const { u } of ordinate) {
      u.forEach((id, i) => {
        posizioni.set(id, { x: obiettivo.get(u) + i * (LARGHEZZA + GAP_COPPIA), y: y(g) });
        centro.set(id, obiettivo.get(u) + i * (LARGHEZZA + GAP_COPPIA) + LARGHEZZA / 2);
      });
    }
  };

  for (let giro = 0; giro < 3; giro++) {
    for (let g = 0; g <= maxGen; g++) disponiRiga(g, 'genitori');
    for (let g = maxGen; g >= 0; g--) disponiRiga(g, 'figli');
  }
  // collegamenti: genitori sotto, figli sopra; coniugi accanto
  const collegamenti = [];
  const coniugiVisti = new Set();
  for (const [id, p] of posizioni) {
    const persona = per.get(id);
    const qui = posizioni.get(id);
    if (persona.coniuge && posizioni.has(persona.coniuge)) {
      const chiave = [id, persona.coniuge].sort().join('+');
      if (!coniugiVisti.has(chiave)) {
        coniugiVisti.add(chiave);
        const q = posizioni.get(persona.coniuge);
        const [sx, dx] = qui.x < q.x ? [qui, q] : [q, qui];
        collegamenti.push({ tipo: 'coniuge', x1: sx.x + LARGHEZZA, y1: qui.y + ALTEZZA / 2, x2: dx.x, y2: qui.y + ALTEZZA / 2 });
      }
    }
    for (const k of ['padre', 'madre']) {
      const genitore = persona[k];
      if (!genitore || !posizioni.has(genitore)) continue;
      const gp = posizioni.get(genitore);
      collegamenti.push({ tipo: 'figlio', x1: gp.x + LARGHEZZA / 2, y1: gp.y + ALTEZZA, x2: qui.x + LARGHEZZA / 2, y2: qui.y });
    }
  }

  const bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const { x, y } of posizioni.values()) {
    bounds.x0 = Math.min(bounds.x0, x); bounds.y0 = Math.min(bounds.y0, y);
    bounds.x1 = Math.max(bounds.x1, x + LARGHEZZA); bounds.y1 = Math.max(bounds.y1, y + ALTEZZA);
  }
  return { posizioni, collegamenti, bounds, gen: base.gen };
}
