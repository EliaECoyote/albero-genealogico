# Family tree

A family tree that you read in the browser. The interface is in Italian,
made for the family. The site is static: it runs on GitHub Pages with no
server.

## How it works

The page shows the whole tree in one picture. It grows bottom-up, like a
real tree: the founding couple sits at the base, each generation rises
above, and the youngest are at the top. Families stay together: couples
side by side, their children above them, grandchildren above those.
Within each generation the largest families sit at the center and the
childless relatives trim the edges, so the silhouette is a compact
diamond.

To move around:

- drag to pan, mouse wheel or pinch to zoom, the ⤢ button fits the whole
  tree on screen, + and − zoom by steps;
- hover a person for a quick summary: dates and family notes appear next
  to the cursor, and the lines to their parents and children light up;
- click a person to open their full card in the side panel: dates, notes,
  and clickable relatives (parents, spouse, siblings, children);
- double-click a person, or press "⌖ Centra qui" in the card, to bring
  them to the center of the screen;
- the search box finds anyone by name and jumps to their card.

## Privacy

The family data is never in the clear in this repository. The file
`dati/albero.enc` holds the data encrypted with AES-256-GCM, with the key
derived from the family passphrase (PBKDF2, 600k iterations). Anyone can
open the site, but they see a password prompt and nothing else. The clear
data stays on the computer of whoever maintains the tree, in the
`privato/` folder, which git never publishes.

Whoever ticks "Ricordami su questo dispositivo" stores the passphrase in
that browser, so they only type it once.

## How to update the tree

1. Edit `privato/famiglia.json` on your computer.
2. Check the data:

   ```
   node strumenti/albero.mjs controlla
   ```

3. Encrypt the data with the family passphrase (at least 12 characters):

   ```
   node strumenti/albero.mjs cifra --pass "PASSPHRASE"
   ```

   Better, to keep the passphrase out of the shell history:

   ```
   ALBERO_PASS="PASSPHRASE" node strumenti/albero.mjs cifra
   ```

4. Commit and push. Anyone who unlocked the site before sees the update
   right away.

To recover the clear data on another computer:

```
node strumenti/albero.mjs decifra --pass "PASSPHRASE" --out privato/famiglia.json
```

You need Node.js 20 or later. No packages to install.

## Data format

Each person is an object with these keys:

| Key | Meaning |
| --- | --- |
| `id` | unique short name, e.g. `ruggero` |
| `nome`, `cognome` | first and last name, empty if unknown: the card says so |
| `sesso` | `M` or `F` |
| `padre`, `madre` | `id` of the parents, when known |
| `coniuge` | `id` of the spouse |
| `nascita.data` | `1950`, `1950-11` or `1950-11-14` |
| `nascita.circa` | `true` if the date is approximate |
| `morte.data`, `morte.luogo` | when known; `morte.disperso: true` for the missing |
| `deceduto` | `true` when there is no date but the person is gone |
| `note` | free-form sentences, shown in tooltip and card |
| `da_verificare` | list of doubts: the card gets a dashed border |

The `radice` key says whose point of view the tree is drawn from.

## Project structure

```
index.html            page
stile.css             styles
js/comune.js          crypto helpers and small utilities
js/modello.js         data model, cards, kinship, search
js/layout.js          tree placement, bottom-up
js/pagina.js          password gate, drawing, interactions
strumenti/albero.mjs  check and encrypt commands
privato/              clear data (never published)
dati/albero.enc       encrypted data (published)
```
