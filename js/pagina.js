// Pagina principale: blocco password, disegno dell'albero, interazioni.

import { sel, crea, creaSvg, decifraTesto } from './comune.js';
import { creaModello, scheda, nomeCompleto, parentela, cerca } from './modello.js';
import { calcolaLayout, LARGHEZZA, ALTEZZA } from './layout.js';

const stato = {
  modello: null,
  parentela: null,
  layout: null,
  radice: null,
  vista: { k: 1, x: 0, y: 0 },
  selezione: null,
};

avvia();

async function avvia() {
  const porta = sel('#porta');
  let bundle;
  try {
    const risposta = await fetch('dati/albero.enc', { cache: 'no-store' });
    if (!risposta.ok) throw new Error(risposta.status);
    bundle = (await risposta.text()).trim();
  } catch {
    mostraErrorePorta('I dati non sono ancora pubblicati. Torna più tardi.');
    return;
  }

  const salvata = localStorage.getItem('albero-pass');
  if (salvata) {
    try { apri(await decifraTesto(bundle, salvata), bundle); return; } catch { localStorage.removeItem('albero-pass'); }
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
      apri(testo, bundle);
    } catch {
      sel('#errore-porta').textContent = 'Password sbagliata. Riprova.';
      sel('#bottone-porta').disabled = false;
    }
  });
}

function mostraErrorePorta(testo) {
  sel('#porta').classList.remove('nascosto');
  sel('#errore-porta').textContent = testo;
  sel('.caricamento')?.remove();
}

function apri(testoJson, bundle) {
  let dati;
  try { dati = JSON.parse(testoJson); } catch { mostraErrorePorta('I dati decifrati non sono validi.'); return; }

  sel('#porta').classList.add('nascosto');
  document.body.classList.add('sbloccato');

  stato.modello = creaModello(dati);
  stato.radice = dati.radice;
  stato.parentela = parentela(stato.modello, dati.radice);
  stato.layout = calcolaLayout(stato.modello, dati.radice);

  sel('#titolo').textContent = dati.titolo || 'Albero genealogico';
  sel('#sottotitolo').textContent = dati.sottotitolo || '';
  document.title = dati.titolo || 'Albero genealogico';
  if (dati.aggiornato) sel('#aggiornato').textContent = `Aggiornato al ${dati.aggiornato}`;

  disegna();
  collegaInterazioni();
  adatta();
}

function disegna() {
  const { posizioni, collegamenti, bounds } = stato.layout;
  const tela = sel('#tela');
  tela.innerHTML = '';
  const larghezza = bounds.x1 - bounds.x0;
  const altezza = bounds.y1 - bounds.y0;

  const svg = creaSvg('svg', {
    classe: 'fili',
    width: larghezza, height: altezza,
    viewBox: `${bounds.x0} ${bounds.y0} ${larghezza} ${altezza}`,
  });
  svg.append(creaSvg('defs', {},
    creaSvg('marker', { id: 'punta', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6.5, markerHeight: 6.5, orient: 'auto' },
      creaSvg('path', { d: 'M 0 0 L 10 5 L 0 10 z', classe: 'punta' })),
    creaSvg('marker', { id: 'punta-sospeso', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6.5, markerHeight: 6.5, orient: 'auto' },
      creaSvg('path', { d: 'M 0 0 L 10 5 L 0 10 z', classe: 'punta sospeso' }))));
  for (const c of collegamenti) svg.append(filo(c));
  tela.append(svg);

  for (const [id, pos] of posizioni) {
    const p = stato.modello.per.get(id);
    tela.append(schedaVisiva(p, pos));
  }
}

function filo(c) {
  if (c.tipo === 'coniuge') {
    return creaSvg('line', { x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2, classe: 'filo coniuge' });
  }
  // Figli e sospesi: curva verticale dal genitore al figlio.
  const mx = (c.x1 + c.x2) / 2;
  const my = (c.y1 + c.y2) / 2;
  const classe = c.tipo === 'sospeso' ? 'filo sospeso' : 'filo';
  const punta = c.tipo === 'sospeso' ? 'url(#punta-sospeso)' : 'url(#punta)';
  return creaSvg('path', {
    d: `M ${c.x1} ${c.y1} C ${c.x1} ${my}, ${c.x2} ${my}, ${c.x2} ${c.y2}`,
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

// ---------- Interazioni ----------

function collegaInterazioni() {
  const campo = sel('#campo');
  const tela = sel('#tela');

  // Trascina per spostare, rotella per ingrandire, due dita per lo zoom.
  const puntatori = new Map();
  let ultimo = null;
  campo.addEventListener('pointerdown', evento => {
    if (evento.target.closest('.persona')) { ultimo = null; return; }
    campo.setPointerCapture(evento.pointerId);
    puntatori.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    if (puntatori.size === 2) inizialiPinch();
  });
  campo.addEventListener('pointermove', evento => {
    if (!puntatori.has(evento.pointerId)) return;
    puntatori.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    if (puntatori.size === 2) { muoviPinch(); return; }
    if (puntatori.size === 1 && ultimo !== null) {
      const v = stato.vista;
      v.x += evento.clientX - ultimo.x;
      v.y += evento.clientY - ultimo.y;
      ultimo = { x: evento.clientX, y: evento.clientY };
      applica();
    } else {
      ultimo = { x: evento.clientX, y: evento.clientY };
    }
  });
  const rilascia = evento => {
    puntatori.delete(evento.pointerId);
    if (puntatori.size === 0) ultimo = null;
    if (puntatori.size < 2) pinch = null;
  };
  campo.addEventListener('pointerup', rilascia);
  campo.addEventListener('pointercancel', rilascia);

  let pinch = null;
  function inizialiPinch() {
    const [a, b] = [...puntatori.values()];
    pinch = { d: distanza(a, b), k: stato.vista.k };
  }
  function muoviPinch() {
    const [a, b] = [...puntatori.values()];
    const d = distanza(a, b);
    const v = stato.vista;
    const k2 = limita(pinch.k * (d / pinch.d));
    v.x *= k2 / v.k; v.y *= k2 / v.k; v.k = k2;
    applica();
  }
  campo.addEventListener('wheel', evento => {
    evento.preventDefault();
    zoomDa(evento.clientX, evento.clientY, evento.deltaY < 0 ? 1.12 : 1 / 1.12);
  }, { passive: false });

  tela.addEventListener('pointerover', evento => {
    const carta = evento.target.closest('.persona');
    if (carta) mostraTooltip(carta.dataset.id, evento);
  });
  tela.addEventListener('pointermove', evento => {
    if (sel('#tooltip').classList.contains('visibile')) posizionaTooltip(evento);
  });
  tela.addEventListener('pointerout', evento => {
    if (!evento.relatedTarget?.closest?.('.persona')) nascondiTooltip();
  });
  tela.addEventListener('click', evento => {
    const carta = evento.target.closest('.persona');
    if (carta && !trascinato) apriScheda(carta.dataset.id);
  });
  let trascinato = false;
  campo.addEventListener('pointerdown', () => { trascinato = false; });
  campo.addEventListener('pointermove', evento => {
    if (puntatori.size >= 1 && Math.abs(evento.movementX) + Math.abs(evento.movementY) > 2) trascinato = true;
  });

  sel('#piu').addEventListener('click', () => zoomCentro(1.25));
  sel('#meno').addEventListener('click', () => zoomCentro(1 / 1.25));
  sel('#adatta').addEventListener('click', adatta);
  sel('#ricerca').addEventListener('input', evento => mostraRisultati(evento.target.value));
  sel('#ricerca').addEventListener('keydown', evento => {
    if (evento.key === 'Enter') {
      const prima = sel('#risultati .risultato');
      if (prima) { vai(prima.dataset.id); sel('#risultati').innerHTML = ''; }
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
}

function distanza(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function limita(k) {
  return Math.min(2.5, Math.max(0.2, k));
}

function applica() {
  const v = stato.vista;
  sel('#tela').style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.k})`;
}

function zoomDa(cx, cy, fattore) {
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

function adatta() {
  const { bounds } = stato.layout;
  const rett = sel('#campo').getBoundingClientRect();
  const k = limita(Math.min(
    (rett.width - 40) / (bounds.x1 - bounds.x0),
    (rett.height - 40) / (bounds.y1 - bounds.y0),
  ));
  stato.vista = {
    k,
    x: (rett.width - (bounds.x1 - bounds.x0) * k) / 2 - bounds.x0 * k,
    y: (rett.height - (bounds.y1 - bounds.y0) * k) / 2 - bounds.y0 * k,
  };
  applica();
}

function vai(id) {
  const pos = stato.layout.posizioni.get(id);
  if (!pos) return;
  const rett = sel('#campo').getBoundingClientRect();
  const v = stato.vista;
  v.k = Math.max(v.k, 0.9);
  v.x = rett.width / 2 - (pos.x + LARGHEZZA / 2) * v.k;
  v.y = rett.height / 2 - (pos.y + ALTEZZA / 2) * v.k;
  applica();
  apriScheda(id);
}

// ---------- Tooltip ----------

function mostraTooltip(id, evento) {
  const p = stato.modello.per.get(id);
  const s = scheda(p);
  const el = sel('#tooltip');
  el.innerHTML = '';
  const righe = [
    crea('div', { classe: 'tt-nome', testo: s.nome }),
    crea('div', { classe: 'tt-parentela', testo: etichettaParentela(id) }),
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

function etichettaParentela(id) {
  if (id === stato.radice) return '';
  const e = stato.parentela.get(id);
  if (!e) return '';
  const radice = stato.modello.per.get(stato.radice);
  const t = `${e} di ${radice.nome || nomeCompleto(radice)}`;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// ---------- Scheda laterale ----------

function apriScheda(id) {
  const p = stato.modello.per.get(id);
  const s = scheda(p);
  stato.selezione = id;
  const pan = sel('#pannello');
  const corpo = sel('#corpo-scheda');
  corpo.innerHTML = '';
  corpo.append(crea('h2', { testo: s.nome }));
  const chip = etichettaParentela(id);
  if (chip) corpo.append(crea('div', { classe: 'chip', testo: chip }));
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
    const lista = persone || [persona];
    corpo.append(rigaPersone(titolo, lista));
  }
  pan.classList.add('aperto');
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
      onclick: () => vai(q.id),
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
      onclick: () => { vai(p.id); sel('#ricerca').value = ''; scatola.innerHTML = ''; },
    },
      crea('span', { classe: 'ris-nome', testo: s.nome }),
      crea('span', { classe: 'ris-info', testo: `${dateBrevi(p)}${etichettaParentela(p.id) ? ' · ' + etichettaParentela(p.id) : ''}` }),
    ));
  }
}
