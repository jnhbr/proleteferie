# Proleteferie – Konzept (Stand 21.12.2026)

Einfache Splitwise-Variante für MST-Trips. Web-App (PWA, iPhone + Android), Link oder Code zum Mitmachen.

## Technik
- GitHub Pages: Repo `jnhbr/proleteferie` → jnhbr.github.io/proleteferie
- Daten: Firebase-Projekt **meine-r**, eigener Bereich `proleteferie/…`; gemeinsame `firestore.rules` in `Projekte/pflanzis/` erweitern, alle bestehenden Blöcke behalten
- Kein Login: Namen antippen, das Handy merkt sich, wer man ist; neue Leute fügen sich selbst hinzu

## Ablauf
- Start: aktiver Trip → Kacheln. Kein Trip → «Neuen Trip starten» oder «Code eingeben»
- Trip: Name, Währung pro Trip (CHF/EUR/…, ohne Umrechnung), Link + Code zum Teilen
- Abschliessen: alle dürfen, mit Rückfrage; wieder öffnen möglich; danach Archiv (nur lesen)

## Kacheln (Startseite)
1. Gross 2×2 mit Higgsfield-Foto: **Bier, Gin Tonic, Espresso Martini, Aperol Spritz**
2. Fest, kleiner: **Uber, Essen, Unterkunft** (mit Foto)
3. Breiter Knopf unten: **Etwas anderes** (freier Name)

## Runde erfassen («einer zahlt die Runde»)
Kachel → Anzahl → Preis pro Stück oder Total → wer hat bezahlt → für wen (Standard alle, abwählbar)
- Optionales Feld «Was genau?» bei allen Kacheln (z. B. «Quöllfrisch», «Pizza Napoli»)
- «Nur für mich»: selbst gekauft, zählt nur für die Statistik, keine Schulden
- Letzter Stückpreis pro Getränk und Trip wird vorgeschlagen

## Weitere Funktionen
- Verlauf: jede Runde bearbeiten / löschen
- Abrechnung: möglichst wenige Zahlungen «wer → wem», Zahlungen abhaken bis alles grün
- Rangliste/Statistik: Getränke pro Person, Trip-Sieger-Getränk, Total pro Person

## Design
- MST-Farben: Schwarz, Gelb #fff139, Weiss. Kein KI-Look
- Startseite «Barkarte»: tiefschwarz, Fotos ohne Rahmen, grosse schmale Versalien, Gelb nur für Beträge + Hauptknopf
- Verlauf + Abrechnung im «Quittung»-Look: Thermopapier-Weiss, Schreibmaschinen-Zahlen, gezackter Rand
- Texte auf Hochdeutsch (seit 21.12.2026, vorher Mundart)
- Bilder (Higgsfield, je 1 Variante, vor Einbau zeigen): Studiofoto auf Schwarz, gleiches Licht für alle 7 Kacheln
- Icon: Bierglas von der Seite, MST-Monogramm (ohne Wappen/Hunde) scheint durchs Bier; `~/Desktop/MST/Logo/MST/MST_neg.svg` als Referenzbild mitgeben, Buchstaben prüfen
