# DunoDex

Ein digitales Sammelalbum für Energy-Dosen. Barcode scannen, Dose in der Schablone fotografieren, Pack aufreißen und eine Sammelkarte mit dem eigenen Foto und einer zufälligen Rarität bekommen. Nebenbei führt die App Buch über das getrunkene Koffein.

**Live:** [dunodex.de](https://dunodex.de)

![Pack, Karte, Album und Statistik](docs/bilder.png)

## Was die App kann

- **Scannen:** Barcode-Leser direkt im Browser. Unbekannte Barcodes lernt die App von ihren Nutzern.
- **Packs:** zwei pro Tag, fünf Raritäten, dazu ein Pechschutz nach fünf gewöhnlichen Karten in Folge.
- **Karten:** fortlaufend nummeriert, kippbar und mit einem Schimmer in der Farbe der Rarität. Wer eine Karte als Erster zieht, wird „First Owner“.
- **Verschmelzen:** fünf gleiche Karten ergeben eine der nächsten Rarität.
- **Koffein:** Tagesbalken, Statistik und Nachtragen.
- **Installierbar:** startet auch ohne Netz. Scans warten auf dem Gerät und werden später übertragen.

## Wie sie gebaut ist

| Bereich | Technik |
|---|---|
| App | TypeScript ohne Framework, Vite, SVG für Karten und Packs |
| Barcode | [zxing-wasm](https://github.com/Sec-ant/zxing-wasm), läuft komplett im Browser |
| Server | Node.js mit den eingebauten Modulen `node:http` und `node:sqlite`, keine weiteren Pakete |
| Betrieb | Debian, Caddy (HTTPS), systemd |

```mermaid
flowchart LR
  App["App im Browser"] -->|Scans, Packs, Karten| Server["Node.js + SQLite"]
  App -->|Fotos, direkt| Drive["Google Drive des Nutzers"]
  Server -->|Anmeldung, kurzlebige Schlüssel| Google
```

### Entscheidungen, die mir wichtig waren

- **Fotos landen nie auf dem Server.** Der Browser lädt sie direkt in das Google Drive des Nutzers. Die App darf dort nur Dateien sehen, die sie selbst angelegt hat.
- **Der Server würfelt.** Raritäten, Nummern und Tageslimit entstehen nur dort, die App zeigt das Ergebnis an.
- **Wenig Daten.** Von Google kommt nur eine Kennung, weder Name noch E-Mail-Adresse. Der Drive-Zugang liegt verschlüsselt in der Datenbank.
- **Wenige Abhängigkeiten.** Zur Laufzeit gibt es genau eine: den Barcode-Leser.
- **Updates ohne Störung.** Neue Fassungen übernimmt die App beim Öffnen, aber nie mitten im Scannen.

### Aufbau

| Ordner | Inhalt |
|---|---|
| `src` | App |
| `server` | Schnittstelle, Spielregeln, Anmeldung, Sortenliste |
| `server/deploy` | Konfiguration und Skripte für den Server |
| `shared` | Regeln und Typen, die App und Server gemeinsam nutzen |
| `tests` | Automatische Tests für Regeln, Anmeldung und Foto-Abgleich |

## Ausprobieren

Braucht Node.js ab Version 22.13.

```bash
npm install
npm run dev
npm test
```

`npm run dev` startet App und Server zusammen, ohne Google-Anmeldung und mit eigener Datenbank im Ordner `data`. Für das Handy im selben WLAN gibt es `npm run handy`.

## Hinweise

DunoDex ist ein privates, inoffizielles Fanprojekt ohne Verbindung zu Monster Energy. Sortennamen dienen nur als Produktbezeichnung.

Die Barcodes in `server/sorten.json` stammen größtenteils aus [Open Food Facts](https://world.openfoodfacts.org) und stehen unter der [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

Der Code ist zum Ansehen gedacht. Alle Rechte liegen bei Jannek Haserick.
