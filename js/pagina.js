// Pagina principale: blocco password, albero-scena, interazioni.

import { sel, crea, creaSvg, decifraTesto } from './comune.js';
import { creaModello, scheda, nomeCompleto, cerca } from './modello.js';
import { calcolaLayout, LARGHEZZA, ALTEZZA } from './layout.js';

const stato = {
  modello: null,
  layout: null,
  vista: { k: 1, x: 0, y: 0 },
  selezione: null,
  bordi: new Map(),
  animazione: null,
};

avvia();

async function avvia() {
  let bundle;
  try {
    const risposta = await fetch('dati/albero.enc', { cache: 'no-store' });
    if (!risposta.ok) throw new Error(risposta.status);
    bundle = (await risposta.text()).trim();
  } catch {
    sel('#porta').classList.remove('nascosto');
    sel('#errore-porta').textContent = 'I dati non sono ancora pubblicati. Torna più tardi.';
    return;
  }

  const salvata = localStorage.getItem('albero-pass');
  if (salvata) {
    try { apri(await decifraTesto(bundle, salvata)); return; } catch (e) { console.error('apri (salvata) fallito:', e); localStorage.removeItem('albero-pass'); }
  }

  sel('#modulo-porta').addEventListener('submit', async evento => {
    evento.preventDefault();
    const password = sel('#password').value;
    if (!password) return;
    sel('#bottone-porta').disabled = true;
    sel('#errore-porta').textContent = '';
    try {
      const testo = await decifraTesto(bundle, password);
      if (sel('#ricordami').checked) localStorage.setItem('albero-pass', password);
      apri(testo);
    } catch (e) {
      console.error('apri fallito:', e);
      sel('#errore-porta').textContent = 'Password sbagliata. Riprova.';
      sel('#bottone-porta').disabled = false;
    }
  });
}

function apri(testoJson) {
  let dati;
  try { dati = JSON.parse(testoJson); } catch {
    sel('#errore-porta').textContent = 'I dati decifrati non sono validi.';
    return;
  }

  sel('#porta').classList.add('nascosto');
  document.body.classList.add('sbloccato');

  stato.modello = creaModello(dati);
  stato.layout = calcolaLayout(stato.modello, dati.radice);
  stato.radice = dati.radice;

  sel('#titolo').textContent = dati.titolo || 'Albero genealogico';
  sel('#sottotitolo').textContent = dati.sottotitolo || '';
  document.title = dati.titolo || 'Albero genealogico';
  if (dati.aggiornato) sel('#aggiornato').textContent = `Aggiornato al ${dati.aggiornato}`;

  collegaInterazioni();
  disegna();
  inquadra(false);
  // Vista di benvenuto: tutto il grafico, nitido.
  const rett = sel('#campo').getBoundingClientRect();
  const k2 = Math.min(0.55, (rett.height - 130) / (stato.layout.bounds.y1 - stato.layout.bounds.y0));
  vola({
    k: k2,
    x: rett.width / 2 - (stato.layout.bounds.x0 + (stato.layout.bounds.x1 - stato.layout.bounds.x0) / 2) * k2,
    y: 70 + (rett.height - 130 - (stato.layout.bounds.y1 - stato.layout.bounds.y0) * k2) / 2 - stato.layout.bounds.y0 * k2,
  }, 900);
}

// ---------- Disegno ----------

function disegna() {
  const { posizioni, collegamenti, bounds } = stato.layout;
  const tela = sel('#tela');
  tela.innerHTML = '';

  stato.vistaBounds = bounds;

  const svg = creaSvg('svg', {
    classe: 'fili',
    x: bounds.x0, y: bounds.y0,
    width: bounds.x1 - bounds.x0, height: bounds.y1 - bounds.y0,
    viewBox: `${bounds.x0} ${bounds.y0} ${bounds.x1 - bounds.x0} ${bounds.y1 - bounds.y0}`,
    style: `left:${bounds.x0}px;top:${bounds.y0}px`,
  });

  svg.append(creaSvg('defs', {},
    creaSvg('marker', { id: 'punta', viewBox: '0 0 10 10', refX: 10, refY: 5, markerWidth: 10, markerHeight: 10, markerUnits: 'userSpaceOnUse', orient: 'auto' },
      creaSvg('path', { d: 'M 0 0 L 10 5 L 0 10 z', classe: 'punta' })),
    creaSvg('marker', { id: 'punta-sospeso', viewBox: '0 0 10 10', refX: 10, refY: 5, markerWidth: 10, markerHeight: 10, markerUnits: 'userSpaceOnUse', orient: 'auto' },
      creaSvg('path', { d: 'M 0 0 L 10 5 L 0 10 z', classe: 'punta sospeso' }))));

  const filoDi = new Map();
  const aggiungi = (id, el) => {
    if (!id) return;
    if (!filoDi.has(id)) filoDi.set(id, []);
    filoDi.get(id).push(el);
  };
  const elementiFilo = [];
  collegamenti.forEach((c, i) => {
    const el = filo(c);
    elementiFilo[i] = el;
    svg.append(el);
    if (c.tipo === 'coniuge') {
      aggiungi(personaAPunto(c.x1, c.y1, posizioni), el);
      aggiungi(personaAPunto(c.x2, c.y2, posizioni), el);
    }
  });
  stato.bordi = filoDi;
  stato.elementiFilo = elementiFilo;
  stato.collegamenti = collegamenti;
  stato.memoLinea = new Map();
  tela.append(svg);

  stato.carteDi = new Map();
  for (const [id, pos] of posizioni) {
    const p = stato.modello.per.get(id);
    const el = schedaVisiva(p, pos);
    stato.carteDi.set(id, el);
    tela.append(el);
  }
}

function personaAPunto(x, y, posizioni) {
  for (const [id, p] of posizioni) {
    if (x >= p.x - 2 && x <= p.x + LARGHEZZA + 2 && y >= p.y - 2 && y <= p.y + ALTEZZA + 2) return id;
  }
  return null;
}

function filo(c) {
  if (c.tipo === 'coniuge') {
    return creaSvg('line', { x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2, classe: 'filo coniuge' });
  }
  const my = (c.y1 + c.y2) / 2;
  const fine = c.y2 < c.y1 ? c.y2 + 3 : c.y2 - 3; // la punta sfiora il bordo della scheda
  const classe = c.tipo === 'sospeso' ? 'filo sospeso' : 'filo';
  const punta = c.tipo === 'sospeso' ? 'url(#punta-sospeso)' : 'url(#punta)';
  return creaSvg('path', {
    d: `M ${c.x1} ${c.y1} C ${c.x1} ${my}, ${c.x2} ${my}, ${c.x2} ${fine}`,
    classe,
    'marker-end': punta,
  });
}

function dateBrevi(p) {
  const nasc = p.nascita ? `${p.nascita.circa ? 'c. ' : ''}${(p.nascita.data || '').slice(0, 4)}` : '';
  let morte = '';
  if (p.morte) {
    morte = p.morte.disperso ? 'disperso' : (p.morte.data ? `† ${p.morte.data.slice(0, 4)}` : `†${p.morte.luogo ? ' ' + p.morte.luogo : ''}`);
  } else if (p.deceduto) morte = '†';
  return morte ? `${nasc} – ${morte}` : nasc;
}

function schedaVisiva(p, pos) {
  const s = scheda(p);
  const el = crea('div', {
    classe: `persona ${p.sesso === 'F' ? 'donna' : 'uomo'}${p.da_verificare ? ' incerto' : ''}`,
    'data-id': p.id,
    style: `left:${pos.x}px;top:${pos.y}px;width:${LARGHEZZA}px;height:${ALTEZZA}px`,
  });
  el.append(
    crea('div', { classe: 'avatar', testo: iniziali(p) }),
    crea('div', { classe: 'testo' },
      crea('div', { classe: 'nome', testo: s.nome }),
      crea('div', { classe: 'anni', testo: dateBrevi(p) })),
  );
  if (p.da_verificare) el.append(crea('div', { classe: 'punto', testo: '?', title: 'Informazione da verificare' }));
  return el;
}

function iniziali(p) {
  return ((p.nome || '')[0] || (p.cognome || '')[0] || '·').toUpperCase();
}

// ---------- Videocamera ----------

function applica() {
  const v = stato.vista;
  sel('#tela').style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.k})`;
}

function vola(bersaglio, durata = 420) {
  if (stato.animazione) cancelAnimationFrame(stato.animazione);
  const partenza = { ...stato.vista };
  const t0 = performance.now();
  const passo = adesso => {
    const t = Math.min(1, (adesso - t0) / durata);
    const e = 1 - Math.pow(1 - t, 3);
    for (const k of ['k', 'x', 'y']) stato.vista[k] = partenza[k] + (bersaglio[k] - partenza[k]) * e;
    applica();
    if (t < 1) stato.animazione = requestAnimationFrame(passo);
    else stato.animazione = null;
  };
  stato.animazione = requestAnimationFrame(passo);
}

function zoomDa(cx, cy, fattore) {
  const v = stato.vista;
  const k2 = limita(v.k * fattore);
  const rett = sel('#campo').getBoundingClientRect();
  const px = cx - rett.left, py = cy - rett.top;
  vola({ k: k2, x: px - ((px - v.x) * k2) / v.k, y: py - ((py - v.y) * k2) / v.k }, 160);
}

// Zoom col mouse: si applica subito, senza animazione, cosi' la rotella
// resta fluida e non sfarfalla a ogni tacca.
function zoomSubito(cx, cy, fattore) {
  if (stato.animazione) { cancelAnimationFrame(stato.animazione); stato.animazione = null; }
  const v = stato.vista;
  const k2 = limita(v.k * fattore);
  const rett = sel('#campo').getBoundingClientRect();
  const px = cx - rett.left, py = cy - rett.top;
  v.x = px - ((px - v.x) * k2) / v.k;
  v.y = py - ((py - v.y) * k2) / v.k;
  v.k = k2;
  applica();
}

function zoomCentro(fattore) {
  const rett = sel('#campo').getBoundingClientRect();
  zoomDa(rett.left + rett.width / 2, rett.top + rett.height / 2, fattore);
}

function limita(k) {
  return Math.min(2.5, Math.max(0.05, k));
}

// Inquadra tutto: albero, cielo e prato dentro lo schermo.
function inquadra(animato = true) {
  const rett = sel('#campo').getBoundingClientRect();
  const b = stato.vistaBounds;
  const k = limita(Math.min((rett.width - 24) / (b.x1 - b.x0), (rett.height - 24) / (b.y1 - b.y0)));
  const bersaglio = {
    k,
    x: (rett.width - (b.x1 - b.x0) * k) / 2 - b.x0 * k,
    y: (rett.height - (b.y1 - b.y0) * k) / 2 - b.y0 * k,
  };
  if (animato) vola(bersaglio); else { stato.vista = bersaglio; applica(); }
}

// Porta una persona al centro dello schermo.
function vai(id) {
  const pos = stato.layout.posizioni.get(id);
  if (!pos) return;
  const rett = sel('#campo').getBoundingClientRect();
  const k2 = Math.max(stato.vista.k, 0.75);
  vola({
    k: k2,
    x: rett.width / 2 - (pos.x + LARGHEZZA / 2) * k2,
    y: rett.height / 2 - (pos.y + ALTEZZA / 2) * k2,
  });
  apriScheda(id);
}

// ---------- Interazioni ----------

// La stirpe di una persona: tutti gli antenati sopra, tutti i
// discendenti sotto, e i fili che li legano. Fratelli e zii esclusi:
// solo la linea diretta.
function stirpeDi(id) {
  if (stato.memoLinea && stato.memoLinea.has(id)) return stato.memoLinea.get(id);
  const ids = new Set([id]);
  ids.add(id);
  let coda = [id];
  while (coda.length) {
    const p = stato.modello.per.get(coda.pop());
    for (const g of [p.padre, p.madre]) {
      if (g && !ids.has(g)) { ids.add(g); coda.push(g); }
    }
  }
  coda = [id];
  while (coda.length) {
    for (const f of stato.modello.figliDi.get(coda.pop()) || []) {
      if (!ids.has(f)) { ids.add(f); coda.push(f); }
    }
  }
  const els = [];
  (stato.collegamenti || []).forEach((c, i) => {
    if (c.tipo === 'figlio' && ids.has(c.figlio)) els.push(stato.elementiFilo[i]);
  });
  const stirpe = { els, ids };
  if (stato.memoLinea) stato.memoLinea.set(id, stirpe);
  return stirpe;
}

function collegaInterazioni() {
  const campo = sel('#campo');
  const tela = sel('#tela');

  const puntatori = new Map();
  let ultimo = null;
  let pinch = null;
  let trascinato = false;

  campo.addEventListener('pointerdown', evento => {
    if (evento.target.closest('.persona')) return;
    campo.setPointerCapture(evento.pointerId);
    puntatori.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    ultimo = { x: evento.clientX, y: evento.clientY };
    if (puntatori.size === 2) inizialiPinch();
  });
  campo.addEventListener('pointermove', evento => {
    if (!puntatori.has(evento.pointerId)) return;
    puntatori.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    if (puntatori.size === 2) { muoviPinch(); return; }
    const v = stato.vista;
    if (ultimo) {
      const dx = evento.clientX - ultimo.x, dy = evento.clientY - ultimo.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) trascinato = true;
      v.x += dx; v.y += dy;
      applica();
    }
    ultimo = { x: evento.clientX, y: evento.clientY };
  });
  const rilascia = evento => {
    puntatori.delete(evento.pointerId);
    if (puntatori.size === 0) ultimo = null;
    if (puntatori.size < 2) pinch = null;
  };
  campo.addEventListener('pointerup', rilascia);
  campo.addEventListener('pointercancel', rilascia);

  function inizialiPinch() {
    const [a, b] = [...puntatori.values()];
    pinch = { d: distanza(a, b), k: stato.vista.k, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }
  function muoviPinch() {
    const [a, b] = [...puntatori.values()];
    const d = distanza(a, b);
    const v = stato.vista;
    const k2 = limita(pinch.k * (d / pinch.d));
    const rett = campo.getBoundingClientRect();
    const px = pinch.cx - rett.left, py = pinch.cy - rett.top;
    v.x = px - ((px - v.x) * k2) / v.k;
    v.y = py - ((py - v.y) * k2) / v.k;
    v.k = k2;
    applica();
  }

  campo.addEventListener('wheel', evento => {
    evento.preventDefault();
    const passo = 120;
    const scala = evento.deltaMode === 1 ? 16 : 1;
    const delta = Math.max(-passo, Math.min(passo, evento.deltaY * scala));
    zoomSubito(evento.clientX, evento.clientY, Math.exp(-delta * 0.001));
  }, { passive: false });

  tela.addEventListener('pointerover', evento => {
    const carta = evento.target.closest('.persona');
    if (!carta) return;
    mostraTooltip(carta.dataset.id, evento);
    for (const el of stato.bordi.get(carta.dataset.id) || []) el.classList.add('attiva');
    const stirpe = stirpeDi(carta.dataset.id);
    for (const el of stirpe.els) el.classList.add('linea');
    for (const q of stirpe.ids) stato.carteDi.get(q)?.classList.add('stirpe');
  });
  tela.addEventListener('pointermove', evento => {
    if (sel('#tooltip').classList.contains('visibile')) posizionaTooltip(evento);
  });
  tela.addEventListener('pointerout', evento => {
    if (!evento.relatedTarget?.closest?.('.persona')) nascondiTooltip();
    document.querySelectorAll('.filo.attiva').forEach(e => e.classList.remove('attiva'));
    document.querySelectorAll('.filo.linea').forEach(e => e.classList.remove('linea'));
    document.querySelectorAll('.persona.stirpe').forEach(e => e.classList.remove('stirpe'));
  });

  tela.addEventListener('click', evento => {
    const carta = evento.target.closest('.persona');
    if (carta && !trascinato) apriScheda(carta.dataset.id);
  });
  tela.addEventListener('dblclick', evento => {
    const carta = evento.target.closest('.persona');
    if (carta) vai(carta.dataset.id);
  });

  sel('#piu').addEventListener('click', () => zoomCentro(1.25));
  sel('#meno').addEventListener('click', () => zoomCentro(1 / 1.25));
  sel('#adatta').addEventListener('click', () => inquadra(true));

  sel('#ricerca').addEventListener('input', evento => mostraRisultati(evento.target.value));
  sel('#ricerca').addEventListener('keydown', evento => {
    if (evento.key === 'Enter') {
      const prima = sel('#risultati .risultato');
      if (prima) { vai(prima.dataset.id); sel('#ricerca').value = ''; sel('#risultati').innerHTML = ''; }
    }
    if (evento.key === 'Escape') sel('#risultati').innerHTML = '';
  });
  document.addEventListener('click', evento => {
    if (!evento.target.closest('#cerca-box')) sel('#risultati').innerHTML = '';
  });
  sel('#chiudi-scheda').addEventListener('click', () => {
    sel('#pannello').classList.remove('aperto');
    stato.selezione = null;
    evidenzia();
  });

  document.addEventListener('keydown', evento => {
    if (evento.target.matches('input, textarea')) return;
    if (evento.key === 'Escape') sel('#pannello').classList.remove('aperto');
    if (evento.key === '+' || evento.key === '=') zoomCentro(1.25);
    if (evento.key === '-') zoomCentro(1 / 1.25);
    if (evento.key === '0') inquadra(true);
  });

  sel('#corpo-scheda').addEventListener('click', evento => {
    const relazione = evento.target.closest('.relazione');
    if (relazione) vai(relazione.dataset.id);
  });

  setTimeout(() => sel('#suggerimento')?.classList.add('sparisce'), 9000);
  tela.addEventListener('click', () => sel('#suggerimento')?.classList.add('sparisce'), { once: true });
}

function distanza(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// ---------- Tooltip ----------

function mostraTooltip(id, evento) {
  const p = stato.modello.per.get(id);
  const s = scheda(p);
  const el = sel('#tooltip');
  el.innerHTML = '';
  const righe = [
    crea('div', { classe: 'tt-nome', testo: s.nome }),
    s.vita ? crea('div', { classe: 'tt-vita', testo: s.vita }) : null,
  ];
  for (const nota of s.note.slice(0, 2)) righe.push(crea('div', { classe: 'tt-nota', testo: nota }));
  if (s.note.length > 2 || s.verifiche.length) righe.push(crea('div', { classe: 'tt-altro', testo: 'Clicca per i dettagli' }));
  el.append(...righe.filter(Boolean));
  el.classList.add('visibile');
  posizionaTooltip(evento);
  evidenzia(id);
}

function posizionaTooltip(evento) {
  const el = sel('#tooltip');
  const margine = 14;
  let x = evento.clientX + margine;
  let y = evento.clientY + margine;
  const r = el.getBoundingClientRect();
  if (x + r.width > innerWidth - 8) x = evento.clientX - r.width - margine;
  if (y + r.height > innerHeight - 8) y = evento.clientY - r.height - margine;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
}

function nascondiTooltip() {
  sel('#tooltip').classList.remove('visibile');
  evidenzia(stato.selezione);
}

// ---------- Scheda laterale ----------

function apriScheda(id) {
  const p = stato.modello.per.get(id);
  const s = scheda(p);
  stato.selezione = id;
  const corpo = sel('#corpo-scheda');
  corpo.innerHTML = '';
  corpo.append(crea('h2', { testo: s.nome }));
  if (s.vita) corpo.append(crea('p', { classe: 'vita', testo: s.vita }));
  for (const nota of s.note) corpo.append(crea('p', { classe: 'nota', testo: nota }));
  for (const v of s.verifiche) corpo.append(crea('p', { classe: 'verifica', testo: `Da verificare: ${v}` }));

  const fatti = new Set();
  for (const { tipo, persona, persone } of stato.modello.relativi(p)) {
    if (tipo === 'padre' || tipo === 'madre') {
      if (fatti.has('genitori')) continue;
      fatti.add('genitori');
      const lista = [p.padre, p.madre].filter(Boolean).map(x => stato.modello.per.get(x));
      corpo.append(rigaPersone('Genitori', lista));
      continue;
    }
    const titolo = tipo === 'coniuge' ? 'Coniuge' : tipo === 'fratelli' ? 'Fratelli e sorelle' : 'Figli';
    if (fatti.has(titolo)) continue;
    fatti.add(titolo);
    corpo.append(rigaPersone(titolo, persone || [persona]));
  }
  sel('#pannello').classList.add('aperto');
  evidenzia(id);
}

function rigaPersone(titolo, lista) {
  if (!lista || !lista.length) return document.createComment('');
  const blocco = crea('div', { classe: 'relazioni' });
  blocco.append(crea('h3', { testo: titolo }));
  for (const q of lista) {
    blocco.append(crea('button', {
      classe: 'relazione',
      'data-id': q.id,
      testo: `${nomeCompleto(q)}${stato.modello.annoDi(q) ? ` (${stato.modello.annoDi(q)})` : ''}`,
    }));
  }
  return blocco;
}

function evidenzia(id) {
  document.querySelectorAll('.persona.selezionata').forEach(e => e.classList.remove('selezionata'));
  const bersaglio = id && document.querySelector(`.persona[data-id="${id}"]`);
  if (bersaglio) bersaglio.classList.add('selezionata');
}

// ---------- Ricerca ----------

function mostraRisultati(testo) {
  const scatola = sel('#risultati');
  scatola.innerHTML = '';
  for (const p of cerca(stato.modello, testo).slice(0, 8)) {
    const s = scheda(p);
    scatola.append(crea('button', {
      classe: 'risultato',
      'data-id': p.id,
    },
      crea('span', { classe: 'ris-nome', testo: s.nome }),
      crea('span', { classe: 'ris-info', testo: dateBrevi(p) }),
    ));
  }
  scatola.onclick = evento => {
    const b = evento.target.closest('.risultato');
    if (!b) return;
    vai(b.dataset.id);
    sel('#ricerca').value = '';
    scatola.innerHTML = '';
  };
}
