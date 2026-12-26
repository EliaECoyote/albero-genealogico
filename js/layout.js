// Layout dell'albero: una scheda per persona, coppie affiancate, figli sotto.

export const LARGHEZZA = 176;
export const ALTEZZA = 104;
export const GAP_COPPIA = 16;
export const GAP_FRATELLI = 30;
export const GAP_RADICI = 84;
export const RIGA = 198;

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
  const collegamenti = [];
  const posiziona = (f, x0, profondo = 0) => {
    if (profondo > 100) return;
    const w = f.larghezza;
    const wCoppia = larghezzaCoppia(f);
    const xCoppia = x0 + (w - wCoppia) / 2;
    const yCoppia = (maxGen - gen.get(f.genitori[0])) * RIGA;
    // Una persona con due famiglie si disegna una sola volta, nella sua famiglia principale.
    const qui = f.genitori.filter(g => unitaDi.get(g) === f);
    qui.forEach((g, i) => {
      posizioni.set(g, { x: xCoppia + i * (LARGHEZZA + GAP_COPPIA), y: yCoppia });
    });
    if (qui.length === 2) {
      const y = yCoppia + ALTEZZA / 2;
      collegamenti.push({ tipo: 'coniuge', x1: xCoppia + LARGHEZZA, y1: y, x2: xCoppia + LARGHEZZA + GAP_COPPIA, y2: y });
    }
    const centroCoppia = qui.length
      ? (posizioni.get(qui[0]).x + posizioni.get(qui[qui.length - 1]).x + LARGHEZZA) / 2
      : xCoppia + wCoppia / 2;
    let x = x0 + (w - f.larghezzaFigli) / 2;
    for (const c of f.figli) {
      const u = unitaDi.get(c);
      if (u && u.sopra === f) {
        posiziona(u, x, profondo + 1);
        x += u.larghezza + GAP_FRATELLI;
      } else if (u) {
        collegamenti.push({ tipo: 'sospeso', daFamiglia: f, aFamiglia: u });
      } else {
        const yc = (maxGen - gen.get(c)) * RIGA;
        posizioni.set(c, { x, y: yc });
        x += LARGHEZZA + GAP_FRATELLI;
      }
    }
    // Collegamenti dalla coppia ai figli diretti.
    for (const c of f.figli) {
      const u = unitaDi.get(c);
      const yc = (maxGen - gen.get(c)) * RIGA;
      if (!u) {
        const pc = posizioni.get(c);
        collegamenti.push({ tipo: 'figlio', x1: centroCoppia, y1: yCoppia + ALTEZZA, x2: pc.x + LARGHEZZA / 2, y2: yc });
      } else if (u.sopra === f) {
        const pu = posizioni.get(u.genitori[0]);
        const pu2 = posizioni.get(u.genitori[u.genitori.length - 1]);
        const centro = (pu.x + pu2.x + LARGHEZZA) / 2;
        collegamenti.push({ tipo: 'figlio', x1: centroCoppia, y1: yCoppia + ALTEZZA, x2: centro, y2: yc });
      }
    }
  };

  const radici = [...fam.values()].filter(f => !f.sopra)
    .sort((a, b) => indiceDi(a) - indiceDi(b));
  function indiceDi(f) {
    return Math.min(...f.genitori.map(g => modello.dati.persone.findIndex(p => p.id === g)));
  }

  let x = 0;
  const bounds = { x0: 0, y0: 0, x1: 0, y1: 0 };
  for (const r of radici) {
    misura(r);
    posiziona(r, x);
    x += r.larghezza + GAP_RADICI;
  }

  // Sospesi: collegamento dalla famiglia di origine alla famiglia della persona.
  const pendenti = collegamenti.filter(c => c.tipo === 'sospeso' && c.daFamiglia);
  for (const c of pendenti) {
    const f = c.daFamiglia, u = c.aFamiglia;
    const centro = f => {
      const p1 = posizioni.get(f.genitori[0]);
      const p2 = posizioni.get(f.genitori[f.genitori.length - 1]);
      return { x: (p1.x + p2.x + LARGHEZZA) / 2, y: p1.y };
    };
    const da = centro(f), a = centro(u);
    Object.assign(c, { x1: da.x, y1: da.y + ALTEZZA, x2: a.x, y2: a.y });
  }

  for (const { x, y } of posizioni.values()) {
    bounds.x0 = Math.min(bounds.x0, x);
    bounds.y0 = Math.min(bounds.y0, y);
    bounds.x1 = Math.max(bounds.x1, x + LARGHEZZA);
    bounds.y1 = Math.max(bounds.y1, y + ALTEZZA);
  }

  return { posizioni, collegamenti, bounds, gen };
}
