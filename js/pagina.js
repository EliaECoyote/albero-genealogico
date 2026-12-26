// Pagina principale: blocco password, viste dell'albero, interazioni.

import { sel, crea, creaSvg, decifraTesto } from './comune.js';
import { creaModello, scheda, nomeCompleto, cerca } from './modello.js';
import { calcolaLayout, layoutVista, LARGHEZZA, ALTEZZA } from './layout.js';

const stato = {
  modello: null,
  completa: null,   // layout dell'albero intero (per la minimappa e la vista completa)
  layout: null,     // layout in uso
  righe: null,
  modo: 'famiglia', // 'famiglia' | 'completa'
  focus: null,
  radice: null,
  vista: { k: 1, x: 0, y: 0 },
  selezione: null,
  bordi: new Map(),
  animazione: null,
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
}

function apri(testoJson, bundle) {
  let dati;
  try { dati = JSON.parse(testoJson); } catch { mostraErrorePorta('I dati decifrati non sono validi.'); return; }

  sel('#porta').classList.add('nascosto');
  document.body.classList.add('sbloccato');

  stato.modello = creaModello(dati);
  stato.radice = dati.radice;
  stato.completa = calcolaLayout(stato.modello, dati.radice);
  stato.focus = dati.radice;

  sel('#titolo').textContent = dati.titolo || 'Albero genealogico';
  sel('#sottotitolo').textContent = dati.sottotitolo || '';
  document.title = dati.titolo || 'Albero genealogico';
  if (dati.aggiornato) sel('#aggiornato').textContent = `Aggiornato al ${dati.aggiornato}`;

  collegaInterazioni();
  ridisegna(false);
}

// ---------- Disegno ----------

function ridisegna(conDissolvenza = true) {
  const fai = () => {
    stato.layout = stato.modo === 'famiglia'
      ? layoutVista(stato.modello, stato.focus)
      : stato.completa;
    stato.righe = stato.modo === 'famiglia' ? stato.layout.righe : null;
    disegna();
    inquadra();
    disegnaMinimappa();
    sel('#focus-nome').textContent = stato.modo === 'famiglia'
      ? 'Famiglia di ' + nomeCompleto(stato.modello.per.get(stato.focus))
      : 'Albero completo';
    sel('#modo').textContent = stato.modo === 'famiglia' ? 'Vista completa' : 'Vista famiglia';
    sel('#modo').classList.toggle('attivo', stato.modo === 'completa');
  };
  const tela = sel('#tela');
  if (!conDissolvenza) { fai(); return; }
  tela.style.opacity = '0';
  setTimeout(() => { fai(); tela.style.opacity = '1'; }, 170);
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

  // Fili, associati alle persone per l'accensione al passaggio del mouse.
  const filoDi = new Map();
  const aggiungi = (id, el) => {
    if (!id) return;
    if (!filoDi.has(id)) filoDi.set(id, []);
    filoDi.get(id).push(el);
  };
  const coniugiVisti = new Set();
  for (const c of collegamenti) {
    const el = filo(c, bounds);
    svg.append(el);
    if (c.tipo === 'coniuge') continue;
    const idBasso = personaAPunto(c.x2, c.y2, posizioni);
    const idAlto = personaAPunto(c.x1, c.y1, posizioni);
    aggiungi(idBasso, el);
    aggiungi(idAlto, el);
  }
  stato.bordi = filoDi;
  tela.append(svg);

  // Linee guida delle generazioni (solo vista famiglia).
  if (stato.modo === 'famiglia' && stato.righe) {
    for (const r of stato.righe) {
      tela.append(crea('div', {
        classe: 'guida',
        style: `left:${bounds.x0 - 96}px;top:${r.y - 24}px`,
        testo: r.gen === 0 ? 'centro' : `generazione ${r.gen > 0 ? '+' : ''}${r.gen}`,
      }));
    }
  }

  for (const [id, pos] of posizioni) {
    const p = stato.modello.per.get(id);
    const el = schedaVisiva(p, pos);
    if (id === stato.focus && stato.modo === 'famiglia') el.classList.add('centrale');
    tela.append(el);
  }
}

function personaAPunto(x, y, posizioni) {
  for (const [id, p] of posizioni) {
    if (x >= p.x - 2 && x <= p.x + LARGHEZZA + 2 && y >= p.y - 2 && y <= p.y + ALTEZZA + 2) return id;
  }
  return null;
}

function filo(c, bounds) {
  if (c.tipo === 'coniuge') {
    return creaSvg('line', { x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2, classe: 'filo coniuge' });
  }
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

// ---------- Videocamera ----------

function applica() {
  const v = stato.vista;
  sel('#tela').style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.k})`;
  disegnaMinimappa();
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

function zoomCentro(fattore) {
  const rett = sel('#campo').getBoundingClientRect();
  zoomDa(rett.left + rett.width / 2, rett.top + rett.height / 2, fattore);
}

function limita(k) {
  return Math.min(2.5, Math.max(0.15, k));
}

// Inquadra il layout corrente: vicino nella vista famiglia, tutto nella vista completa.
function inquadra(animato = false) {
  const { bounds, posizioni } = stato.layout;
  const rett = sel('#campo').getBoundingClientRect();
  let k, x, y;
  if (stato.modo === 'famiglia') {
    // larghezza della riga del focus
    const foc = posizioni.get(stato.focus);
    let sx = foc.x, dx = foc.x + LARGHEZZA;
    const g0 = 0;
    for (const [id, p] of posizioni) {
      if (stato.layout.gen.get(id) !== 0) continue;
      sx = Math.min(sx, p.x); dx = Math.max(dx, p.x + LARGHEZZA);
    }
    const larghezzaRiga = dx - sx;
    k = limita(Math.min(1.15, (rett.width - 60) / larghezzaRiga));
    const centroX = (sx + dx) / 2;
    x = rett.width / 2 - centroX * k;
    y = rett.height * 0.42 - (foc.y + ALTEZZA / 2) * k;
  } else {
    k = limita(Math.min((rett.width - 40) / (bounds.x1 - bounds.x0), (rett.height - 40) / (bounds.y1 - bounds.y0)));
    x = (rett.width - (bounds.x1 - bounds.x0) * k) / 2 - bounds.x0 * k;
    y = (rett.height - (bounds.y1 - bounds.y0) * k) / 2 - bounds.y0 * k;
  }
  const bersaglio = { k, x, y };
  if (animato) vola(bersaglio); else { stato.vista = bersaglio; applica(); }
}

// ---------- Interazioni ----------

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
    zoomDa(evento.clientX, evento.clientY, evento.deltaY < 0 ? 1.12 : 1 / 1.12);
  }, { passive: false });

  // Hover: tooltip e fili accesi
  tela.addEventListener('pointerover', evento => {
    const carta = evento.target.closest('.persona');
    if (!carta) return;
    mostraTooltip(carta.dataset.id, evento);
    for (const el of stato.bordi.get(carta.dataset.id) || []) el.classList.add('attiva');
  });
  tela.addEventListener('pointermove', evento => {
    if (sel('#tooltip').classList.contains('visibile')) posizionaTooltip(evento);
  });
  tela.addEventListener('pointerout', evento => {
    if (!evento.relatedTarget?.closest?.('.persona')) nascondiTooltip();
    document.querySelectorAll('.filo.attiva').forEach(e => e.classList.remove('attiva'));
  });

  // Clic: apre la scheda. Doppio clic: rende centrale la persona.
  tela.addEventListener('click', evento => {
    const carta = evento.target.closest('.persona');
    if (carta && !trascinato) apriScheda(carta.dataset.id);
  });
  tela.addEventListener('dblclick', evento => {
    const carta = evento.target.closest('.persona');
    if (carta) focalizza(carta.dataset.id);
  });

  sel('#piu').addEventListener('click', () => zoomCentro(1.25));
  sel('#meno').addEventListener('click', () => zoomCentro(1 / 1.25));
  sel('#adatta').addEventListener('click', () => inquadra(true));
  sel('#modo').addEventListener('click', () => cambiaModo());

  sel('#ricerca').addEventListener('input', evento => mostraRisultati(evento.target.value));
  sel('#ricerca').addEventListener('keydown', evento => {
    if (evento.key === 'Enter') {
      const prima = sel('#risultati .risultato');
      if (prima) { focalizza(prima.dataset.id, { apriScheda: true }); sel('#ricerca').value = ''; sel('#risultati').innerHTML = ''; }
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

  // Tastiera: frecce per muoversi fra le persone, invio per la scheda.
  document.addEventListener('keydown', evento => {
    if (evento.target.matches('input, textarea')) return;
    if (evento.key === 'Escape') { sel('#pannello').classList.remove('aperto'); return; }
    if (stato.modo !== 'famiglia') return;
    const p = stato.modello.per.get(stato.focus);
    const pos = stato.layout.posizioni;
    const centroFoc = pos.get(stato.focus);
    const piuVicino = lista => {
      const validi = lista.filter(Boolean);
      if (!validi.length) return null;
      validi.sort((a, b) => Math.abs(pos.get(a).x - centroFoc.x) - Math.abs(pos.get(b).x - centroFoc.x));
      return validi[0];
    };
    let bersaglio = null;
    if (evento.key === 'ArrowUp') bersaglio = piuVicino([p.padre, p.madre]);
    if (evento.key === 'ArrowDown') bersaglio = piuVicino(stato.modello.figliDi.get(stato.focus) || []);
    if (evento.key === 'ArrowLeft' || evento.key === 'ArrowRight') {
      const fratelli = new Set();
      for (const g of [p.padre, p.madre]) {
        if (!g) continue;
        for (const f of stato.modello.figliDi.get(g) || []) fratelli.add(f);
      }
      const lista = [...fratelli, stato.focus];
      lista.sort((a, b) => (stato.modello.annoDi(stato.modello.per.get(a)) ?? 99999) - (stato.modello.annoDi(stato.modello.per.get(b)) ?? 99999));
      const i = lista.indexOf(stato.focus);
      bersaglio = lista[Math.max(0, Math.min(lista.length - 1, i + (evento.key === 'ArrowRight' ? 1 : -1)))];
    }
    if (evento.key === 'Enter') apriScheda(stato.focus);
    if (evento.key === '+' || evento.key === '=') zoomCentro(1.25);
    if (evento.key === '-') zoomCentro(1 / 1.25);
    if (evento.key === '0') inquadra(true);
    if (bersaglio) { evento.preventDefault(); focalizza(bersaglio); }
  });

  // Pannello: "rendi centrale" e spostamento fra persone
  sel('#corpo-scheda').addEventListener('click', evento => {
    const bottone = evento.target.closest('.bottone-centra');
    if (bottone) focalizza(bottone.dataset.id, { apriScheda: true });
    const relazione = evento.target.closest('.relazione');
    if (relazione) focalizza(relazione.dataset.id, { apriScheda: true });
  });

  // Minimappa
  const mini = sel('#minimappa');
  let miniTrascina = false;
  const puntoLayout = evento => {
    const r = mini.getBoundingClientRect();
    const b = stato.completa.bounds;
    const fx = (evento.clientX - r.left) / r.width;
    const fy = (evento.clientY - r.top) / r.height;
    return { x: b.x0 + fx * (b.x1 - b.x0), y: b.y0 + fy * (b.y1 - b.y0) };
  };
  const centroSu = punto => {
    const v = stato.vista;
    vola({ k: v.k, x: campo.offsetWidth / 2 - punto.x * v.k, y: campo.offsetHeight / 2 - punto.y * v.k }, 250);
  };
  mini.addEventListener('pointerdown', evento => {
    if (stato.modo !== 'completa') { cambiaModo('completa'); }
    miniTrascina = true;
    centroSu(puntoLayout(evento));
  });
  window.addEventListener('pointermove', evento => {
    if (!miniTrascina) return;
    centroSu(puntoLayout(evento));
  });
  window.addEventListener('pointerup', () => { miniTrascina = false; });

  // Suggerimento: sparisce al primo clic
  setTimeout(() => sel('#suggerimento')?.classList.add('sparisce'), 9000);
  tela.addEventListener('click', () => sel('#suggerimento')?.classList.add('sparisce'), { once: true });
}

function distanza(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function cambiaModo(modo) {
  stato.modo = modo || (stato.modo === 'famiglia' ? 'completa' : 'famiglia');
  if (stato.modo === 'famiglia' && !stato.focus) stato.focus = stato.radice;
  ridisegna();
}

// Rende centrale una persona (vista famiglia) o ci vola sopra (vista completa).
function focalizza(id, opzioni = {}) {
  if (stato.modo === 'completa') {
    const pos = stato.completa.posizioni.get(id);
    if (!pos) return;
    const rett = sel('#campo').getBoundingClientRect();
    vola({
      k: Math.max(stato.vista.k, 0.9),
      x: rett.width / 2 - (pos.x + LARGHEZZA / 2) * stato.vista.k,
      y: rett.height / 2 - (pos.y + ALTEZZA / 2) * stato.vista.k,
    });
    if (opzioni.apriScheda) apriScheda(id);
    evidenzia(id);
    return;
  }
  stato.focus = id;
  ridisegna();
  if (opzioni.apriScheda) apriScheda(id);
  else { stato.selezione = id; evidenzia(id); }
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
  corpo.append(
    crea('button', { classe: 'bottone-centra', 'data-id': id, testo: '⌖ Rendi centrale' }),
    crea('h2', { testo: s.nome }),
  );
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
    focalizza(b.dataset.id, { apriScheda: true });
    sel('#ricerca').value = '';
    scatola.innerHTML = '';
  };
}

// ---------- Minimappa ----------

function disegnaMinimappa() {
  const telaMini = sel('#minimappa');
  if (!telaMini || !stato.completa) return;
  const ctx = telaMini.getContext('2d');
  const W = telaMini.width, H = telaMini.height;
  ctx.clearRect(0, 0, W, H);
  const b = stato.completa.bounds;
  const sx = (W - 16) / (b.x1 - b.x0);
  const sy = (H - 16) / (b.y1 - b.y0);
  const s = Math.min(sx, sy);
  const ox = (W - (b.x1 - b.x0) * s) / 2, oy = (H - (b.y1 - b.y0) * s) / 2;
  const X = x => ox + (x - b.x0) * s;
  const Y = y => oy + (y - b.y0) * s;
  for (const [id, p] of stato.completa.posizioni) {
    const per = stato.modello.per.get(id);
    ctx.fillStyle = per.sesso === 'F' ? 'rgba(169,96,102,.75)' : 'rgba(76,113,145,.75)';
    if (id === stato.focus && stato.modo === 'famiglia') ctx.fillStyle = '#c9a24b';
    ctx.fillRect(X(p.x), Y(p.y), Math.max(2, LARGHEZZA * s), Math.max(3, ALTEZZA * s));
  }
  if (stato.modo === 'completa') {
    const v = stato.vista;
    const campo = sel('#campo').getBoundingClientRect();
    ctx.strokeStyle = '#c9a24b';
    ctx.lineWidth = 2;
    ctx.strokeRect(X(-v.x / v.k), Y(-v.y / v.k), (campo.width / v.k) * s, (campo.height / v.k) * s);
  }
}
