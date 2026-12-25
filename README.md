# Albero genealogico

Un albero della famiglia, in italiano, che si consulta nel browser.
Il sito è statico: lo si può pubblicare su GitHub Pages senza server.

## Come funziona

La pagina mostra tutte le persone note, disposte per generazione.
Passando sopra una persona appare un riepilogo con la parentela
("zia", "bisnonno" e così via) rispetto alla persona al centro dell'albero.
Con un clic si apre la scheda completa: date, note di famiglia e legami.
La casella "Cerca una persona" porta direttamente alla scheda.

Le schede si spostano con il mouse (o con un dito) e si ingrandiscono
con la rotella, con i due tasti + e − o con un pizzico sullo schermo.

## Riservatezza

I dati della famiglia non sono in chiaro nel repository.
Il file `dati/albero.enc` contiene i dati cifrati (AES-256-GCM).
Chi apre il sito deve digitare la parola d'ordine scelta dalla famiglia.
I dati in chiaro restano sul computer di chi cura l'albero,
nella cartella `privato/` che git non pubblica.

## Come aggiornare l'albero

1. Modifica `privato/famiglia.json` sul tuo computer.
2. Controlla i dati:

   ```
   node strumenti/albero.mjs controlla
   ```

3. Cifra i dati con la parola d'ordine della famiglia (almeno 12 caratteri):

   ```
   node strumenti/albero.mjs cifra --pass "PAROLA D'ORDINE"
   ```

   Meglio ancora, per non lasciare la parola nella cronologia del terminale:

   ```
   ALBERO_PASS="PAROLA D'ORDINE" node strumenti/albero.mjs cifra
   ```

4. Pubblica la modifica con un commit e un push.
   Chi ha già sbloccato il sito una volta lo vede subito aggiornato.

Per rivedere i dati in chiaro da un altro computer:

```
node strumenti/albero.mjs decifra --pass "PAROLA" --out privato/famiglia.json
```

Serve Node.js versione 20 o successiva. Nessun pacchetto da installare.

## Formato dei dati

Ogni persona è un oggetto con queste chiavi:

| Chiave | Significato |
| --- | --- |
| `id` | nome corto unico, per esempio `ruggero` |
| `nome`, `cognome` | vuoti se non noti: la scheda lo dice |
| `sesso` | `M` o `F` |
| `padre`, `madre` | `id` dei genitori, se noti |
| `coniuge` | `id` del coniuge |
| `nascita.data` | `1950`, `1950-11` o `1950-11-14` |
| `nascita.circa` | `true` se la data è approssimativa |
| `morte.data`, `morte.luogo` | se noti; `morte.disperso: true` per i dispersi |
| `deceduto` | `true` se non c'è la data ma la persona non c'è più |
| `note` | elenco di frasi libere, mostrate in tooltip e scheda |
| `da_verificare` | elenco di dubbi: la scheda prende il bordo tratteggiato |

La chiave `radice` dice da chi si conta la parentela.

## Struttura del progetto

```
index.html            pagina
stile.css             stile
js/comune.js          crittografia e piccoli aiuti
js/modello.js         dati, schede, parentela, ricerca
js/layout.js          disposizione delle schede per generazioni
js/pagina.js          blocco password, disegno, interazioni
strumenti/albero.mjs  comandi di controllo e di cifratura
privato/              dati in chiaro (non pubblicati)
dati/albero.enc       dati cifrati (pubblicati)
```
