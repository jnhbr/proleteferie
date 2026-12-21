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
- Teilen per Link `?t=CODE` oder 6-stelligen Code; kein Login, man tippt auf seinen Namen

## Technik
- Eine Datei `index.html` (Vanilla JS), Texte auf Hochdeutsch (Schweizer Rechtschreibung), Design: Barkarte (schwarz, MST-Gelb #fff139) + Quittung (Papier, IBM Plex Mono)
- Daten: Firestore im Projekt **meine-r** unter `proleteferie/<code>/<info|eintraege|zahlungen>` (Kontingent für neue Firebase-Projekte voll).
  Regeln in `~/Desktop/Claude/Projekte/pflanzis/firestore.rules` (gilt für Rezepte + Pflanzis + Proleteferie, alle Blöcke behalten),
  deployen mit `firebase deploy --only firestore:rules --project meine-r` im Pflanzis-Ordner.
- Offline: Firestore-Persistenz (Einträge in der Bar ohne Netz werden später synchronisiert) + Service Worker `sw.js` (bei neuen Dateien Cache-Version erhöhen).
- Bilder: Higgsfield `nano_banana_pro`, Studiofoto auf Schwarz. Liste `design/_bauen/bilder.tsv`, erzeugen mit `design/_bauen/erzeugen.sh` (überspringt Fertiges), Originale in `design/roh/` (nicht im Repo), Web-Versionen in `img/` (sips -Z 900 bzw. 500, JPEG q72).
  Icon mit `design/_bauen/mst_monogramm.png` als Referenz.
- Fehlt ein Kachelbild (`img/uber.jpg`, `img/unterkunft.jpg`), zeigt die Kachel nur den Namen.
- Lokal testen: `python3 -m http.server 8791`
