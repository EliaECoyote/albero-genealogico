// Strumenti per la gestione dell'albero.
//
//   node strumenti/albero.mjs controlla
//   node strumenti/albero.mjs stampa
//   node strumenti/albero.mjs cifra --pass "PAROLA"
//   node strumenti/albero.mjs decifra --pass "PAROLA" [--out FILE]
//
// La parola d'ordine si può anche passare con la variabile ALBERO_PASS,
// per non lasciarla nella cronologia del terminale.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { decifraTesto, cifraTesto } from '../js/comune.js';

const PERCORSO_DATI = 'privato/famiglia.json';
const PERCORSO_CIFRATO = 'dati/albero.enc';

const comando = process.argv[2];
const argomenti = process.argv.slice(3);
const opzione = nome => {
  const i = argomenti.indexOf(`--${nome}`);
  return i >= 0 ? argomenti[i + 1] : undefined;
};
const password = opzione('pass') || process.env.ALBERO_PASS;

function carica() {
  return JSON.parse(readFileSync(PERCORSO_DATI, 'utf8'));
}

function controlla(dati) {
  const errori = [];
  const visti = new Set();
  const ids = [];
  for (const p of dati.persone) {
    if (!p.id) { errori.push('una persona non ha id'); continue; }
    if (visti.has(p.id)) errori.push(`id duplicato: ${p.id}`);
    visti.add(p.id);
    ids.push(p.id);
  }
  for (const p of dati.persone) {
    for (const k of ['padre', 'madre', 'coniuge']) {
      if (p[k] && !visti.has(p[k])) errori.push(`${p.id}: ${k} "${p[k]}" non esiste`);
    }
    if (p.nascita?.data && !/^(\d{4}|\d{4}-\d{2}|\d{4}-\d{2}-\d{2})$/.test(p.nascita.data)) {
      errori.push(`${p.id}: data di nascita strana "${p.nascita.data}"`);
    }
    if (p.morte?.data && !/^(\d{4}|\d{4}-\d{2}|\d{4}-\d{2}-\d{2})$/.test(p.morte.data)) {
      errori.push(`${p.id}: data di morte strana "${p.morte.data}"`);
    }
    if (!p.nome && !p.note?.length) {
      errori.push(`${p.id}: senza nome e senza note (scrivi almeno una nota)`);
    }
  }
  // La radice deve esistere.
  if (dati.radice && !visti.has(dati.radice)) errori.push(`radice "${dati.radice}" non esiste`);
  // Il padre non può essere più giovane del figlio.
  const annoDi = p => Number((p.nascita?.data || '').slice(0, 4)) || null;
  for (const p of dati.persone) {
    for (const k of ['padre', 'madre']) {
      if (!p[k]) continue;
      const g = dati.persone.find(q => q.id === p[k]);
      const y1 = annoDi(g), y2 = annoDi(p);
      if (y1 != null && y2 != null && y1 >= y2) {
        errori.push(`${p.id}: ${k} ${g.id} nato/na nel ${y1}, non prima del figlio (${y2})`);
      }
    }
  }
  return errori;
}

function stampa(dati) {
  const per = new Map(dati.persone.map(p => [p.id, p]));
  const nome = p => p ? [p.nome || '(nome non noto)', p.cognome].filter(Boolean).join(' ') : '—';
  console.log(`${dati.titolo} — ${dati.sottotitolo} (${dati.persone.length} persone)`);
  for (const p of dati.persone) {
    const anni = [
      p.nascita ? `n. ${p.nascita.circa ? 'c. ' : ''}${p.nascita.data}` : null,
      p.morte ? (p.morte.disperso ? `disperso${p.morte.luogo ? ' in ' + p.morte.luogo : ''}` : `m. ${p.morte.data || '?'}`) : (p.deceduto ? '†' : null),
    ].filter(Boolean).join(', ');
    const rel = [p.padre && `f/o ${nome(per.get(p.padre))}`, p.madre && `f/a ${nome(per.get(p.madre))}`]
      .filter(Boolean).join(', ');
    console.log(`  ${p.id.padEnd(22)} ${nome(p).padEnd(30)} ${anni.padEnd(28)} ${rel}`);
  }
}

async function principale() {
  if (!comando || comando === 'aiuto') {
    console.log('Comandi: controlla, stampa, cifra --pass "PAROLA", decifra --pass "PAROLA" [--out FILE]');
    return;
  }
  if (comando === 'controlla') {
    if (!existsSync(PERCORSO_DATI)) {
      console.error(`Manca ${PERCORSO_DATI}.`);
      process.exit(1);
    }
    const errori = controlla(carica());
    if (errori.length) {
      for (const e of errori) console.error(`ERRORE: ${e}`);
      process.exit(1);
    }
    console.log('Tutto regolare.');
    return;
  }
  if (comando === 'stampa') {
    stampa(carica());
    return;
  }
  if (comando === 'cifra') {
    if (!password || password.length < 12) {
      console.error('Serve una parola d\u2019ordine di almeno 12 caratteri: cifra --pass "PAROLA" (o ALBERO_PASS).');
      process.exit(1);
    }
    const errori = controlla(carica());
    if (errori.length) {
      for (const e of errori) console.error(`ERRORE: ${e}`);
      console.error('Correggi gli errori prima di cifrare.');
      process.exit(1);
    }
    const bundle = await cifraTesto(readFileSync(PERCORSO_DATI, 'utf8'), password);
    writeFileSync(PERCORSO_CIFRATO, bundle + '\n');
    console.log(`Scritto ${PERCORSO_CIFRATO} (${bundle.length} caratteri).`);
    return;
  }
  if (comando === 'decifra') {
    if (!password) {
      console.error('Serve la parola d\u2019ordine: decifra --pass "PAROLA".');
      process.exit(1);
    }
    const bundle = readFileSync(PERCORSO_CIFRATO, 'utf8');
    const testo = await decifraTesto(bundle, password);
    const destinazione = opzione('out');
    if (destinazione) {
      writeFileSync(destinazione, testo + (testo.endsWith('\n') ? '' : '\n'));
      console.log(`Scritto ${destinazione}.`);
    } else {
      process.stdout.write(testo);
    }
    return;
  }
  console.error(`Comando non noto: ${comando}`);
  process.exit(1);
}

await principale();
