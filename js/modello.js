// Modello dei dati: parsing, schede di dettaglio, parentela, ricerca.

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
  'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

function anno(testo) {
  const m = /(\d{4})/.exec(testo || '');
  return m ? Number(m[1]) : null;
}

function dataLeggibile(testo) {
  if (!testo) return '';
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(testo);
  if (m) return `${Number(m[3])} ${MESI[Number(m[2]) - 1]} ${m[1]}`;
  m = /^(\d{4})-(\d{2})$/.exec(testo);
  if (m) return `${MESI[Number(m[2]) - 1]} ${m[1]}`;
  return testo;
}

export function nomeCompleto(p) {
  const nome = p.nome || (p.sesso === 'F' ? 'Cognome non noto' : 'Nome non noto');
  return (nome + ' ' + (p.cognome || '')).trim();
}

function voce(p) {
  return p.sesso === 'F'
    ? { nato: 'nata', morto: 'morta', gen: 'donna', di: 'della' }
    : { nato: 'nato', morto: 'morto', gen: 'uomo', di: 'del' };
}

function testoNascita(p) {
  if (!p.nascita) return '';
  const circa = p.nascita.circa ? 'circa ' : '';
  const quando = dataLeggibile(p.nascita.data);
  return `${voce(p).nato} ${circa}${quando ? 'il ' + quando : 'in anno non noto'}`;
}

function testoMorte(p) {
  const m = p.morte;
  if (m) {
    const v = voce(p);
    if (m.disperso) return `${v.morto} in guerra, disperso${m.luogo ? ' in ' + m.luogo : ''}`;
    const quando = m.data ? `il ${dataLeggibile(m.data)}` : '';
    const dove = m.luogo ? `a ${m.luogo}` : '';
    const pezzi = [quando, dove].filter(Boolean).join(' ');
    return pezzi ? `${v.morto} ${pezzi}` : `${v.morto} in guerra`;
  }
  if (p.deceduto) return 'non è più tra noi';
  return '';
}

// Riepilogo per la scheda e per il tooltip.
export function scheda(p) {
  return {
    nome: nomeCompleto(p),
    vita: [testoNascita(p), testoMorte(p)].filter(Boolean).join('. '),
    note: p.note || [],
    verifiche: p.da_verificare || [],
  };
}

export function creaModello(dati) {
  const per = new Map(dati.persone.map(p => [p.id, p]));
  const figliDi = new Map();
  for (const p of dati.persone) {
    for (const k of ['padre', 'madre']) {
      if (!p[k]) continue;
      if (!per.has(p[k])) throw new Error(`${p.id}: ${k} "${p[k]}" non esiste`);
      if (!figliDi.has(p[k])) figliDi.set(p[k], []);
      figliDi.get(p[k]).push(p.id);
    }
  }
  const fratelliDi = p => {
    const insieme = new Set();
    for (const k of ['padre', 'madre']) {
      if (!p[k]) continue;
      for (const f of figliDi.get(p[k]) || []) if (f !== p.id) insieme.add(f);
    }
    return [...insieme].map(id => per.get(id));
  };
  const ordina = lista => {
    const conAnno = lista.filter(q => anno((q.nascita || {}).data) != null)
      .sort((a, b) => anno((a.nascita || {}).data) - anno((b.nascita || {}).data));
    return [...conAnno, ...lista.filter(q => anno((q.nascita || {}).data) == null)];
  };
  return {
    dati, per, figliDi,
    annoDi: p => anno((p.nascita || {}).data || ''),
    coniugeDi: p => (p.coniuge ? per.get(p.coniuge) : null),
    fratelliDi,
    scheda,
    nomeCompleto,
    relativi: p => {
      const lista = [];
      for (const k of ['padre', 'madre']) if (p[k]) lista.push({ tipo: k, persona: per.get(p[k]) });
      if (p.coniuge) lista.push({ tipo: 'coniuge', persona: per.get(p.coniuge) });
      lista.push({ tipo: 'fratelli', persone: ordina(fratelliDi(p)) });
      lista.push({ tipo: 'figli', persone: ordina((figliDi.get(p.id) || []).map(id => per.get(id))) });
      return lista;
    },
  };
}

// Parentela rispetto alla radice: etichette in italiano per ogni persona.
export function parentela(modello, radiceId) {
  const per = modello.per;
  const info = new Map();
  const coda = [{ id: radiceId, passi: [] }];
  const visti = new Set([radiceId]);

  while (coda.length) {
    const { id, passi } = coda.shift();
    if (id !== radiceId) info.set(id, etichetta(passi, per.get(id), n => per.get(n)));
    const p = per.get(id);

    const sviluppa = (nodoId, passo) => {
      if (nodoId && !visti.has(nodoId)) {
        visti.add(nodoId);
        coda.push({ id: nodoId, passi: [...passi, { id, passo }] });
      }
    };
    sviluppa(p.padre, 'su');
    sviluppa(p.madre, 'su');
    for (const k of ['padre', 'madre']) {
      if (!p[k]) continue;
      for (const f of modello.figliDi.get(p[k]) || []) sviluppa(f, 'lat');
    }
    if (p.coniuge) sviluppa(p.coniuge, 'con');
    for (const f of modello.figliDi.get(id) || []) sviluppa(f, 'giu');
  }
  return info;
}

function etichetta(passi, persona, risolvi) {
  if (passi.length && passi[passi.length - 1].passo === 'con') {
    const vicino = baseEtichetta(passi.slice(0, -1).map(x => x.passo), risolvi(passi[passi.length - 1].id));
    const femminile = /^(madre|nonna|bisnonna|zia|cugina|sorella|nipote|pronipote|coniuge della)/.test(vicino);
    return `coniuge ${femminile ? 'della' : 'del'} ${vicino}`;
  }
  return baseEtichetta(passi.map(x => x.passo), persona);
}

function baseEtichetta(passi, persona) {
  const v = voce(persona);
  const g = v.gen;
  let su = 0, giu = 0, lat = 0;
  for (const passo of passi) {
    if (passo === 'su') { if (giu || lat) break; su++; }
    else if (passo === 'lat') { if (giu) break; lat++; }
    else if (passo === 'giu') giu++;
  }
  if (su && !lat && !giu) {
    if (su === 1) return g === 'donna' ? 'madre' : 'padre';
    if (su === 2) return g === 'donna' ? 'nonna' : 'nonno';
    if (su === 3) return g === 'donna' ? 'bisnonna' : 'bisnonno';
    return 'avo';
  }
  if (!su && !lat && giu) {
    if (giu === 1) return g === 'donna' ? 'figlia' : 'figlio';
    if (giu === 2) return 'nipote';
    if (giu === 3) return 'pronipote';
    return 'discendente';
  }
  if (lat && giu === 0) {
    if (su === 0) return g === 'donna' ? 'sorella' : 'fratello';
    if (su === 1) return g === 'donna' ? 'zia' : 'zio';
    return g === 'donna' ? 'prozia' : 'prozio';
  }
  if (su === 1 && lat && giu) return g === 'donna' ? 'cugina' : 'cugino';
  return 'parente';
}

export function cerca(modello, testo) {
  const q = testo.trim().toLowerCase();
  if (!q) return [];
  const parole = q.split(/\s+/);
  const risultati = [];
  for (const p of modello.dati.persone) {
    const bersaglio = nomeCompleto(p).toLowerCase();
    if (!parole.every(w => bersaglio.includes(w))) continue;
    const inizia = bersaglio.startsWith(parole[0]) ||
      bersaglio.split(' ').some(parola => parole.some(w => parola.startsWith(w)));
    const punti = (inizia ? 2 : 0) + (modello.annoDi(p) != null ? 1 : 0);
    risultati.push({ persona: p, punti });
  }
  return risultati.sort((a, b) => b.punti - a.punti).map(r => r.persona);
}
