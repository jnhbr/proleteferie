# Proleteferie

Einfache Trip-Abrechnung (wie Splitwise, nur simpler) für MST-Trips. Web-App für iPhone + Android.
Live: https://jnhbr.github.io/proleteferie/ · Repo: `jnhbr/proleteferie` (GitHub Pages, Branch `main`)

## Funktionen
- **Bar**: Kacheln Bier, Gin Tonic, Espresso Martini, Aperol Spritz (gross), Uber, Essen, Unterkunft (klein), «Etwas anderes» (breit)
- **Erfassen**: was genau (freiwillig) → Anzahl → Preis pro Stück/Total (letzter Stückpreis wird vorgeschlagen) → wer hat bezahlt → für wen (Standard alle, «Nur für mich» = nur Statistik)
- **Verlauf** (Quittung): jede Runde antippen → ändern/löschen
- **Abrechnung** (Quittung): Saldo, wenigste Zahlungen «wer → wem», abhaken, Trip abschliessen / wieder öffnen
- **Rangliste**: Trip-Getränk, Getränke pro Person, Usgä pro Person
- Währung pro Trip: CHF, EUR, GBP, USD direkt, alle übrigen (Intl, 159) unter «Mehr …» mit Suche; im Trip-Menü änderbar
- **Schneller erfassen**: Hinweis nach dem Eintragen mit «Rückgängig» und «Nochmals», «Dran wäre: …» (wer am meisten schuldet), Schnellwahl bei «Etwas anderes» aus früheren Einträgen
- **Ungleich teilen**: Anteile pro Person (bei Unterkunft «Nächte»), gespeichert als `anteile:{id:gewicht}`
- **Bierkapitän**: Biergrösse 0,33 / 0,5 l oder «Andere Menge» (Eingabe in l oder cl) (`groesse`, `liter`), Preis pro Grösse gemerkt (`preise.bier33cl`/`bier50cl`), eigene Liter-Rangliste
- **Abrechnung**: Text für die Gruppe (Teilen-Menü), bei Fremdwährung ≈ CHF (Frankfurter/EZB `api.frankfurter.dev/v1`, Tageskurs; beim Abschliessen fest in `kursCHF`)
- **Trip-Rückblick**: Bild 1080×1350 (Canvas) mit Trip-König, Lieblingsgetränk, Bierkapitän, teuerster Runde, Total; erscheint beim Abschliessen, sonst in der Rangliste
- **Verlauf**: Tag wechselt um 6 Uhr (Nacht zählt zum Abend); Offline-Hinweis oben
- **Rangliste** als aufklappbare Abschnitte (Trip-Getränk, Rangliste, Bierkapitän, Alle Getränke, Ausgaben); **Ausgaben** pro Kategorie mit Balken, auch auf der Abrechnungs-Quittung
- Plus-Saldo grün
- QR-Code im Teilen-Fenster (qrcode-generator von jsDelivr)
- Teilen per Link `?t=CODE` oder 6-stelligen Code; kein Login, man tippt auf seinen Namen
- **Rechnung fotografieren** (Knopf «Rechnung» neben «Etwas anderes»): Foto → Worker → Gemini liest Lokalname, Währung und Posten (übersetzt auf Deutsch, Kategorie Bier/Gin/Espresso/Aperol/Essen/Anderes, Bier-Menge) → Prüfliste: Lokal, Währung, wer bezahlt, pro Posten antippen wer ihn hatte (Standard alle), Beträge/Anzahl änderbar, Summenkontrolle gegen das Rechnungstotal → ein normaler Eintrag pro Posten (`rechnung:<id>`, `rechnungName`), Trinkgeld/Service als «Trinkgeld» gleich auf alle am Tisch. Knopf nur sichtbar, wenn `RECHNUNG_URL` in `config.js` gesetzt ist; lokal mit `?mock` (Muster-Rechnung, kein Worker nötig).
- **Rechnung im Verlauf**: alle Posten einer Rechnung als eine Zeile mit dem Lokalnamen; aufklappen zeigt Posten, Anteil pro Person, «Name ändern» und «Ganze Rechnung löschen» (mit Rückgängig).
- **Fremdwährung auf der Rechnung** (z. B. CHF-Rechnung im EUR-Trip): Umrechnung zum EZB-Tageskurs (frankfurter.dev), Eintrag behält `orig:{wg,betrag}` und `kurs:{r,datum,prov:true}`, Verlauf zeigt «(prov.)». Beim Trip-Abschluss (`kurseFixieren`) wird jeder solche Posten mit dem EZB-Kurs seines Rechnungstags fix gerechnet (`prov:false`); ohne Netz wird nicht abgeschlossen.
- **Ungleich teilen: Anteile oder Beträge**: bei «Beträge» Fixbetrag pro Person eintippen → Schloss, Rest gleich auf die Übrigen; Schloss antippen = wieder frei. Gespeichert als `teilung:'betrag'`, `anteile` = Beträge pro Person, `fix` = Personen mit Schloss.
- **Lokalname Pflicht** in der Rechnungs-Prüfliste (findet Gemini keinen, muss man ihn eintippen).
- **Start bei schlechtem Netz**: Firebase-SDK (gstatic, Version 10.12.0) liegt im Service-Worker-Cache; schlägt das Laden trotzdem fehl, zeigt die App «Verbindung wird aufgebaut …» und versucht es selbst wieder (2 s, 4 s … bis 30 s, sofort bei «online» oder wenn die App wieder in den Vordergrund kommt), plus Knopf «Jetzt nochmals». Bei SDK-Update die Version in `index.html` und `sw.js` gleich ändern.
- **Getränke-Katalog** (`katalog.js`, 40 Länder + Klassiker): bekannteste Biere und typische Drinks pro Land, Städte/Regionen zum Erkennen des Landes aus dem Trip-Namen («Krakau 2027» → Polen; sonst über die Währung). Land wählbar beim neuen Trip und im Trip-Menü (`info.land`), sonst automatisch geraten. **Kachel gedrückt halten** → Bier: «Aus <Land>» (6) + Klassiker (6); Gin/Espresso Martini/Aperol: je 6 ähnliche Drinks (z. B. Hugo, Sarti Spritz). Gezählt wird bei der Kachel, die Variante steht in `was` (Verlauf «3× Hugo», Rangliste «Aperol Spritz (3 Hugo)»), Preis pro Variante gemerkt (`preise['aperol:hugo']`). Beim Tippen im Formular erscheinen passende Vorschläge (ohne Akzente: «zy» → Żywiec).
- **Einheitliche Schreibweise:** Getippte oder vom Foto gelesene Namen werden dem Katalog zugeordnet (ohne Akzente, ein Tippfehler erlaubt: «Zywiec» → «Żywiec», «Guiness» → «Guinness»), damit Sorten in der Rangliste zusammen zählen (`kanon()`).
- **Kacheln pro Trip:** Im Trip-Menü wählbar, welche drei Drinks rechts vom Bier stehen (`info.kacheln`, z. B. `['a:Wodka','espresso','aperol']`). Eigene Kacheln ohne Bild zählen als «Anderes» mit diesem Namen.
- **Bilder für wählbare Kacheln** (`img/d/<name>.jpg`, Liste `DRINK_BILD` in `index.html`): seit 23.12.2026 Weisswein, Rotwein, Rosé, Prosecco, Champagner, Hugo, Lillet. Aufträge für alle 28 alkoholischen Klassiker in `design/_bauen/klassiker.tsv` (Gemini, Gmail-Konto; das Konto «Steht so in der Bibel» lehnt Alkohol ab). Rohbilder in `design/roh/klassiker/`, zuschneiden mit `sips -c 1112 896` + `sips -z 900 725`. Gratis-Kontingent reicht für ca. 8–10 Bilder pro Zeitfenster; Speichern-Dialog muss Jan bestätigen.
- **Länder-Bingo** in der Rangliste: welche der typischen Biere (8) und Drinks (6) des Landes die Gruppe schon probiert hat.
- **Kleine iPhones** (Höhe ≤ 700 px oder Breite ≤ 360 px): kleinere Schrift auf der Startseite.
- **Biersorten**: Sorte steht im Feld `was` (Formular «Sorte (freiwillig)» mit Knöpfen der bisherigen Sorten, Gemini schreibt sie kurz). Rangliste zeigt pro Person «3 Bier (2 Guinness, 1 Weizen)», «Alle Getränke» die Sorten unter Bier. Schreibweisen werden zusammengefasst (`sorteKey`: «Weizenbier» = «weizen»). Kachel bleibt eine.
- **Startseite** (Variante 2 aus 5, 23.12.2026, Screenshots in `design/varianten/`): Bier gross links über die ganze Höhe, Gin Tonic, Espresso Martini und Aperol rechts übereinander (passen sich der Bildschirmhöhe an), darunter eine Symbolzeile Uber · Essen · Unterkunft · Anderes · Rechnung (gelb). Kein Scrollen/Federn, getestet 375×667 und 393×852.

## Technik
- Eine Datei `index.html` (Vanilla JS), Texte auf Hochdeutsch (Schweizer Rechtschreibung), Design: Barkarte (schwarz, MST-Gelb #fff139) + Quittung (Papier, IBM Plex Mono)
- Daten: Firestore im Projekt **meine-r** unter `proleteferie/<code>/<info|eintraege|zahlungen>` (Kontingent für neue Firebase-Projekte voll).
  Regeln in `~/Desktop/Claude/Projekte/pflanzis/firestore.rules` (gilt für Rezepte + Pflanzis + Proleteferie, alle Blöcke behalten),
  deployen mit `firebase deploy --only firestore:rules --project meine-r` im Pflanzis-Ordner.
- Offline: Firestore-Persistenz (Einträge in der Bar ohne Netz werden später synchronisiert) + Service Worker `sw.js` (bei neuen Dateien Cache-Version erhöhen).
- Bilder: Higgsfield `nano_banana_pro`, Studiofoto auf Schwarz. Liste `design/_bauen/bilder.tsv`, erzeugen mit `design/_bauen/erzeugen.sh` (überspringt Fertiges), Originale in `design/roh/` (nicht im Repo), Web-Versionen in `img/` (sips -Z 900 bzw. 500, JPEG q72).
  Icon mit `design/_bauen/mst_monogramm.png` als Referenz.
- Uber, Unterkunft und Aperol (ohne Olive) am 23.12.2026 mit Gemini (Nano Banana, gratis, gemini.google.com → Werkzeug «Bild erstellen») erzeugt, gleicher Prompt-Stil; Gemini liefert 3:4 statt 4:5 → mit `sips -c` zuschneiden. Altes Aperol mit Olive in `design/roh/_backup/`.
- Fehlt ein Kachelbild, zeigt die Kachel nur den Namen.
- Lokal testen: `python3 -m http.server 8791`
- Worker `worker/` (Cloudflare, gratis): `rechnung.js` hält den Gemini-Schlüssel (Secret `GEMINI_KEY`, nie im Repo), erlaubt nur jnhbr.github.io + localhost:8791. Adresse `https://proleteferie-rechnung.jnhbr97.workers.dev` (Cloudflare-Konto jnhbr97, gleiches Konto wie `rezepte-ki`). Modell in `wrangler.toml` (`MODELL`, seit 23.12.2026 `gemini-3.5-flash-lite`; `gemini-2.5-flash` gibt es für neue Schlüssel nicht mehr), bei Überlastung (503) bis zu 4 Versuche. Gemini-Schlüssel aus AI Studio im Projekt **meine-r** (Kostenlose Stufe; für ein neues Projekt ist das Kontingent voll). Wrangler liegt lokal in `worker/node_modules` als **Version 3** (Wrangler 4 braucht Node ≥ 22, Mac hat Node 20): Deploy `cd worker && ./node_modules/.bin/wrangler deploy`, Schlüssel `./node_modules/.bin/wrangler secret put GEMINI_KEY`. Test von der Kommandozeile braucht eine Browser-User-Agent, sonst blockt Cloudflare (Fehler 1010). Google darf Eingaben der Gratisstufe auswerten.
