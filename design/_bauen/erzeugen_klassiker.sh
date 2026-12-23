#!/bin/bash
# Kachelbilder Klassiker-Drinks mit Higgsfield: ./erzeugen_klassiker.sh
# Liest klassiker.tsv (Name|datei|Motiv), überspringt Bilder, die schon in img/d/ liegen,
# speichert Rohbilder in design/roh/klassiker/ und legt zugeschnittene 725×900-JPGs in img/d/.
H=~/.npm-global/bin/higgsfield; S="$(cd "$(dirname "$0")" && pwd)"; R="$S/../roh/klassiker"; Z="$S/../../img/d"
mkdir -p "$R" "$Z"; : > "$S/log_klassiker.txt"
base="Studio product photograph on a pure black seamless background, single hard spotlight from above-left, crisp white rim light, deep black shadows, shot on a medium format camera with an 80mm lens, true-to-life textures, subject centered with generous black space around, minimal composition, no people, no hands, no readable text, no logos, no labels, not CGI, not illustrated. Subject:"
lines=(); while IFS= read -r l; do lines+=("$l"); done < "$S/klassiker.tsv"
n=${#lines[@]}; i=0
while [ $i -lt $n ]; do
  for e in "${lines[@]:$i:4}"; do IFS='|' read name k t <<< "$e"
    [ -s "$Z/$k.jpg" ] && continue
    ( U=$($H generate create nano_banana_pro --prompt "$base $t" --aspect-ratio 4:5 --wait 2>&1 | grep -o 'https://[^ ]*' | tail -1)
      if [ -n "$U" ]; then curl -sL -o "$R/$k.png" "$U" && sips -s format jpeg -s formatOptions 80 -z 900 725 "$R/$k.png" --out "$Z/$k.jpg" >/dev/null && echo "OK $k" >> "$S/log_klassiker.txt"
      else echo "FEHLER $k" >> "$S/log_klassiker.txt"; fi ) &
  done
  wait; i=$((i+4))
done
echo FERTIG >> "$S/log_klassiker.txt"
echo "Danach: Namen in DRINK_BILD (index.html) ergänzen, sw.js-Version erhöhen, pushen."
