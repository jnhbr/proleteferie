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
- **Reise-Übersicht** (seit 24.12.2026, `reise.js` + `reise.css`): App startet mit Kacheln Finanzen (gross, öffnet die Bar), Flug, Unterkunft, Aktivitäten, Wo ist, Games, Stadt-Infos. Raster-Knopf links in der Bar-Navigation führt zurück.
- **Reisedaten** (Trip-Menü → «Reisedaten (Flug, Unterkunft)»): JSON nur in Firestore `info.reise`, nie im Repo (Namen, Buchungscodes, Adresse). Felder: `stadt`, `checkinStunden`, `tarif`, `flug[]` (nr, von, nach, vonOrt, nachOrt, ab/an ISO mit Zeitzone, op, typ), `gepaeck[]`, `flugHinweise[]`, `flugLinks[{t,u}]`, `buchungen[{code,namen}]`, `unterkunft{typ,name,kurz,adresse,lat,lng,checkin,checkout,host,code,gebuchtVon,link,fotos[],infos[],zimmer[],regeln[]}`, optional `aktivitaeten[]` (werden nach Titel ohne Doppel angelegt).
- **Flug**: Bordkarten-Look, Check-in-Countdown, pro Person «Ich bin eingecheckt» (`info.checkin.<flugnr>.<personId>`).
- **Aktivitäten** (`aktivitaeten`): Titel, Tag/Zeit, Ort, Notiz, Status Idee/Geplant/Gebucht; Tickets als Foto oder PDF (≤ 700 KB) in `tickets` (base64).
- **Wo ist**: Leaflet 1.9.4 + OpenStreetMap (dunkel gefiltert), Unterkunft als Haus, Standort teilen freiwillig (`standorte/<personId>`, nur solange die App offen ist, alle 20 s / 25 m, Ausschalten löscht), Treffpunkt per Kartentipp oder «Hier treffen» (`info.treffpunkt`) mit Fussweg-Link.
- **Games** (`games.js`, Sammlung `spiele`, live auf allen Geräten): Hose abe (Leben, Schwimmen, «bis einer übrig»), Tschigg (Leben, Striche oder ohne; Knopf «Tschigg» pro Person bei drei Einern: grün = safe, bis der nächste Strich fällt, Zug `{tschigg, an}`), Molotow (genaue Punkte oder schon durch 10, letzter automatisch, Weis/Tischweis/Stöck, Vorgworfe +1, Ziel änderbar, manuell beenden), Schieber (Kreide-Jasstafel, Ziel 2500, Faktoren, Match 257, Rest auf 157, Weis/Stöck). Spieler und Einstellungen pro Spiel, Rückgängig, Rangliste Games auch in der Rangliste.
- **Stadt-Infos** (nur wenn `reise.stadt` gesetzt oder Polen + «Krak…»): Notruf, Złoty-Rechner (EZB-Kurs), Polnisch mit Aussprache, Geld, Regeln, Verkehr, Tipps. Weitere Städte in `STADT` in `reise.js`.

## Technik
- Eine Datei `index.html` (Vanilla JS), Texte auf Hochdeutsch (Schweizer Rechtschreibung), Design: Barkarte (schwarz, MST-Gelb #fff139) + Quittung (Papier, IBM Plex Mono)
- Daten: Firestore im Projekt **meine-r** unter `proleteferie/<code>/<info|eintraege|zahlungen|aktivitaeten|tickets|standorte|spiele>` (Kontingent für neue Firebase-Projekte voll).
  Regeln in `~/Desktop/Claude/Projekte/pflanzis/firestore.rules` (gilt für Rezepte + Pflanzis + Proleteferie, alle Blöcke behalten),
  deployen mit `firebase deploy --only firestore:rules --project meine-r` im Pflanzis-Ordner.
- Offline: Firestore-Persistenz (Einträge in der Bar ohne Netz werden später synchronisiert) + Service Worker `sw.js` (bei neuen Dateien Cache-Version erhöhen).
- Bilder: Higgsfield `nano_banana_pro`, Studiofoto auf Schwarz. Liste `design/_bauen/bilder.tsv`, erzeugen mit `design/_bauen/erzeugen.sh` (überspringt Fertiges), Originale in `design/roh/` (nicht im Repo), Web-Versionen in `img/` (sips -Z 900 bzw. 500, JPEG q72).
  Icon mit `design/_bauen/mst_monogramm.png` als Referenz.
- Uber, Unterkunft und Aperol (ohne Olive) am 23.12.2026 mit Gemini (Nano Banana, gratis, gemini.google.com → Werkzeug «Bild erstellen») erzeugt, gleicher Prompt-Stil; Gemini liefert 3:4 statt 4:5 → mit `sips -c` zuschneiden. Altes Aperol mit Olive in `design/roh/_backup/`.
- Fehlt ein Kachelbild, zeigt die Kachel nur den Namen.
- Lokal testen: `python3 -m http.server 8791`
- Worker `worker/` (Cloudflare, gratis): `rechnung.js` hält den Gemini-Schlüssel (Secret `GEMINI_KEY`, nie im Repo), erlaubt nur jnhbr.github.io + localhost:8791. Adresse `https://proleteferie-rechnung.jnhbr97.workers.dev` (Cloudflare-Konto jnhbr97, gleiches Konto wie `rezepte-ki`). Modell in `wrangler.toml` (`MODELL`, seit 23.12.2026 `gemini-3.5-flash-lite`; `gemini-2.5-flash` gibt es für neue Schlüssel nicht mehr), bei Überlastung (503) bis zu 4 Versuche. Gemini-Schlüssel aus AI Studio im Projekt **meine-r** (Kostenlose Stufe; für ein neues Projekt ist das Kontingent voll). Wrangler liegt lokal in `worker/node_modules` als **Version 3** (Wrangler 4 braucht Node ≥ 22, Mac hat Node 20): Deploy `cd worker && ./node_modules/.bin/wrangler deploy`, Schlüssel `./node_modules/.bin/wrangler secret put GEMINI_KEY`. Test von der Kommandozeile braucht eine Browser-User-Agent, sonst blockt Cloudflare (Fehler 1010). Google darf Eingaben der Gratisstufe auswerten.

## Bildnachweis Startseite (Wikimedia Commons)

- `img/flug.jpg`: «HB-JCC Swiss A220 EGCC», CC BY 4.0
- `img/auschwitz.jpg`: «Auschwitz - The Gate of Death» (Flickr 10900546855), CC BY 2.0
- `img/jass.jpg`: «Deutschweizer Jasskarten gefächert», CC BY-SA 4.0
- `img/geld.jpg`: «Makro (monety)», CC0, und «Swiss Franc Currency - Switzerland Money», CC BY 2.0

## Rechnung: wer hatte welches Getränk

Bei Getränken auf einer fotografierten Rechnung wird pro Person gezählt (Name pro Glas antippen). Das Geld folgt den Gläsern (`anteile`). Nicht verteilte Getränke werden mit `offen: true` (und Zwischenstand `trinker`) gespeichert: Geld gleich auf alle am Tisch, in der Statistik zählen sie für niemanden. Nachtragen über das Band «Getränke ohne Person» in der Bar oder die rote Zeile im Verlauf.

## Sicherung (seit 24.12.2026)

Der Worker (`worker/rechnung.js`) sichert stündlich (Minute 7, UTC) jeden Trip, der einmal in der App geöffnet wurde (`/merke`), aus Firestore in Cloudflare KV «BACKUP»: `b:CODE:Zeit` 8 Tage, `neu:CODE` = neuester Stand ohne Ablauf. Unveränderte Trips werden nicht neu geschrieben. Ansehen und zurückspielen mit `node worker/sicherung.mjs` (Hilfe ohne Angabe): `liste CODE`, `zeige CODE`, `jetzt`, `zurueck CODE ZEIT [--wirklich] [--genau]`. Vor jedem Zurückspielen wird der jetzige Stand gesichert. Der Schlüssel für `/sichern` liegt nur lokal in `worker/.sicherung-schluessel` (gitignored) und als Worker-Secret.

## Games
- Vom linken Rand nach innen wischen = Zurück-Pfeil, bei offenem Fenster Schliessen (Ende von `games.js`, gilt für beide Apps).
- Laufendes Spiel gedrückt halten: «Spiel beenden» (Zug `{ende:true}`, `vonHand`) oder löschen. Molotow/Schieber werten den Stand, Hose abe/Tschigg enden ohne Verlierer; ohne gespielte Runde gibt es nie eine Wertung.
- **Proletegames** (`../proletegames/`, eigene App mit Gesamtstatistik) lädt `games.js`, `reise.css`, `config.js` und die Jasssymbole von hier. Bei Änderungen daran beide `sw.js` erhöhen und beide Apps testen. Der Abgleich steht in `abgleich.js`, Beschreibung im README von Proletegames. `?emu` auf localhost nutzt die lokale Testdatenbank.
- Startseite Games (seit 27.12.2026): oben nur das aktuelle Spiel (das zuletzt bewegte laufende, rot umrandet, mit Zwischenstand), darunter zugeklappte Ordner Neues Spiel, Weitere offene, Rangliste, Statistik, Gespielt (alle). Läuft nichts, stehen oben direkt die vier Spiele. Beim Öffnen eines laufenden Spiels klappen die Ordner wieder zu.
- Gedrückt halten auf einem Spiel in der Liste: löschen (mit Rückgängig).
- Hose abe / Tschigg passen mit 10 Spielern ohne Scrollen auf den Bildschirm.
- Molotow (seit 26.12.2026): Übersicht = Tabelle mit fixen Namen, «Neue Runde» = Namenskacheln über den ganzen Bildschirm, Name antippen = Auswahl, jeder Tipp (Weis oder Punkte) gilt sofort und führt zurück zu den Kacheln. Punkte immer durch 10. Handweis/Handstöck minus (`h`), Tischweis/Tischstöck plus (`w`), Tischweis in nicht angespielter Farbe doppelt, höchstens +20 (Knöpfe +4, +10, +20). Match = −26 für die Person, andere 0. Echte Null (`nu`) zählt als Nullrunde, abgerundete 0 und 0 durch Match nicht. Fehlt noch eine Person, fragt die App den Rest auf 15 oder 16 ab. Ab Summe 15 darf gespeichert werden: wer keine Eingabe hat, bekommt eine echte Null. Quer: grosse Tabelle links, Knöpfe rechts.
- Laufende Runde live: Feld `live` = `{id:'r<Nr>', log:[…]}`, jeder Tipp ein `arrayUnion`. Alle Handys tippen mit, «Zurück» nimmt den eigenen letzten Tipp weg. `live` mit anderer Nummer wird ignoriert.
- Züge haben eine `id` und werden mit `arrayUnion` angehängt (doppelt gesendet zählt einmal). Bis zur Bestätigung liegen sie im Ausgang (`localStorage pf_ausgang`). Meldet die Datenbank einen Fehler (iPhone nach dem Aufwecken), lädt die App sich neu, öffnet dasselbe Spiel und reicht nach.
- Alte Runde korrigieren: Runde in der Tabelle/Liste antippen. Gespeichert als eigener Zug `{korr:"<id>-<zeit>", neu:{…}}`, der die Runde beim Rechnen ersetzt; «Korrektur zurück» entfernt ihn.
- Offene Rundenansichten springen zur Übersicht, sobald ein anderes Handy speichert oder den Trumpf wählt (`S.rid`, `rundeMarke`). Bildschirm bleibt im laufenden Spiel wach (Wake Lock, höchstens 30 Min. ohne Bewegung).
- «Mehr …» unter dem Spiel: Einstellungen, Spiel beenden, Spiel löschen. Rangliste Games zeigt zusätzlich die Statistik über alle Spiele (`gamesStatistik`): Nullrunden, Handweis, Weis im Schieber, Match, Kontermatch.
- Austeilen: `geber = {p, r}`, wandert pro Runde nach Sitzreihenfolge, rot umrandet, änderbar. Mitspieler dazu: Zug `{dazu, punkte|leben, striche}` mit Handicap (nicht im Schieber).
- Schieber: zuerst Trumpf wählen (Bilder `img/jass/`, aus den Karten der Library), dann Weis und Punkte. Faktoren Rosen 1, Eicheln 1, Schellen 2, Schilten 2, Obenabe/Undenufe 3. Slalom (×3) ist eine Option in den Einstellungen, standardmässig aus; bei der Trumpfwahl «Slalom obe» oder «Slalom une» (womit man beginnt). Kontermatch (Match des Teams, das nicht angesagt hat) = 257 mit Konfetti auf allen offenen Handys. Alte Runden mit `schaufeln` heissen Rosen und rechnen unverändert.
