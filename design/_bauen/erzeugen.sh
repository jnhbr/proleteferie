#!/bin/bash
# Proleteferie-Bilder: ./erzeugen.sh  (fertige PNG werden übersprungen)
H=~/.npm-global/bin/higgsfield; S="$(cd "$(dirname "$0")" && pwd)"; Z="$S/../roh"
base="Studio product photograph on a pure black seamless background, single hard spotlight from above-left, crisp white rim light, deep black shadows, shot on a medium format camera with an 80mm lens, true-to-life textures, subject centered with generous black space around, minimal composition, no people, no hands, no readable text, no logos, no labels, not CGI, not illustrated. Subject:"
cd "$Z"; : > "$S/log.txt"
lines=(); while IFS= read -r l; do lines+=("$l"); done < "$S/bilder.tsv"
n=${#lines[@]}; i=0
while [ $i -lt $n ]; do
  for e in "${lines[@]:$i:4}"; do IFS='|' read k ar t <<< "$e"
    [ -s "$k.png" ] && continue
    ref=(); [ "$k" = icon ] && ref=(--image-references "$S/mst_monogramm.png")
    ( U=$($H generate create nano_banana_pro --prompt "$base $t" --aspect-ratio $ar "${ref[@]}" --wait 2>&1 | grep -o 'https://[^ ]*' | tail -1)
      if [ -n "$U" ]; then curl -sL -o "$k.png" "$U"; echo "OK $k" >> "$S/log.txt"; else echo "FEHLER $k" >> "$S/log.txt"; fi ) &
  done
  wait
  i=$((i+4))
done
echo FERTIG >> "$S/log.txt"
