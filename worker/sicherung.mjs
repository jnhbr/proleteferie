// Proleteferie – Sicherungen ansehen und zurückspielen
// Die Sicherungen macht der Worker stündlich (Cloudflare KV «BACKUP», 8 Tage pro Stand, neuester Stand bleibt immer).
//
//   node worker/sicherung.mjs liste ABC234              alle Stände eines Trips
//   node worker/sicherung.mjs zeige ABC234 [ZEIT|neu]   was in einem Stand steckt
//   node worker/sicherung.mjs jetzt                     sofort sichern (alle Trips)
//   node worker/sicherung.mjs zurueck ABC234 ZEIT       nur anzeigen, was passieren würde
//   node worker/sicherung.mjs zurueck ABC234 ZEIT --wirklich [--genau]
//        --wirklich  schreibt die Einträge des Stands zurück (vorher wird der jetzige Stand gesichert)
//        --genau     löscht zusätzlich, was nach dem Stand dazugekommen ist
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORKER = 'https://proleteferie-rechnung.jnhbr97.workers.dev';
const KEY = readFileSync(join(HIER, 'wrangler.toml'), 'utf8').match(/FIREBASE_KEY = "([^"]+)"/)[1];
const FS = 'https://firestore.googleapis.com/v1/';
const [befehl, code, zeit] = process.argv.slice(2), flags = new Set(process.argv.slice(2).filter(a => a.startsWith('--')));

const kv = (...a) => execFileSync('npx', ['wrangler', 'kv', 'key', ...a, '--binding', 'BACKUP'], { cwd: HIER, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
const staende = c => JSON.parse(kv('list', '--prefix', `b:${c}:`)).map(k => k.name.split(':').slice(2).join(':')).sort();
const lade = (c, z) => JSON.parse(kv('get', !z || z === 'neu' ? `neu:${c}` : `b:${c}:${z}`));
const sortiert = v => Array.isArray(v) ? v.map(sortiert) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortiert(v[k])])) : v;
const gleich = (a, b) => JSON.stringify(sortiert(a)) === JSON.stringify(sortiert(b));
const zaehle = d => Object.entries(d).map(([k, v]) => `${k} ${v.length}`).join(', ');
async function jetzt() {
  const r = await fetch(WORKER + '/sichern', { method: 'POST', headers: { 'X-Schluessel': readFileSync(join(HIER, '.sicherung-schluessel'), 'utf8').trim() } });
  if (!r.ok) throw new Error('Sichern fehlgeschlagen: ' + r.status);
  return r.json();
}
async function aktuell(c, col) {
  const docs = []; let seite = '';
  do {
    const r = await fetch(`${FS}projects/meine-r/databases/(default)/documents/${c.length >= 16 ? 'proletegames' : 'proleteferie'}/${c}/${col}?pageSize=300&key=${KEY}${seite ? '&pageToken=' + encodeURIComponent(seite) : ''}`);
    const j = await r.json(); docs.push(...(j.documents || [])); seite = j.nextPageToken || '';
  } while (seite);
  return docs;
}

if (!befehl) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport')[0]); process.exit(0); }
if (befehl === 'jetzt') console.log(await jetzt());
else if (!/^([A-Z0-9]{6}|[A-Za-z0-9]{16,40})$/.test(code || '')) { console.error('Trip-Code fehlt (6 Zeichen, ohne Bindestrich, z. B. ABC234) oder Proletegames-Code'); process.exit(1); }
else if (befehl === 'liste') { const s = staende(code); console.log(s.length ? s.join('\n') : 'Keine Stände (älter als 8 Tage? dann «zeige CODE neu»)'); }
else if (befehl === 'zeige') { const b = lade(code, zeit); console.log(`Stand ${b.zeit} UTC: ${zaehle(b.daten)}`); }
else if (befehl === 'zurueck') {
  if (!zeit) { console.error('Welcher Stand? «liste CODE» zeigt sie.'); process.exit(1); }
  const b = lade(code, zeit);
  console.log(`Stand ${b.zeit} UTC: ${zaehle(b.daten)}`);
  const schreiben = [], loeschen = [];
  for (const [col, docs] of Object.entries(b.daten)) {
    const jetztDa = await aktuell(code, col), imStand = new Set(docs.map(d => d.name));
    for (const d of docs) { const j = jetztDa.find(x => x.name === d.name); if (!j || !gleich(j.fields, d.fields)) schreiben.push(d); }
    for (const j of jetztDa) if (!imStand.has(j.name)) loeschen.push(j);
  }
  console.log(`Zurückschreiben (fehlt oder verändert): ${schreiben.length}`);
  console.log(`Seit dem Stand dazugekommen: ${loeschen.length}${flags.has('--genau') ? ' → werden gelöscht' : ' → bleiben (mit --genau löschen)'}`);
  if (!flags.has('--wirklich')) { console.log('Nur angezeigt. Mit --wirklich ausführen.'); process.exit(0); }
  console.log('Sichere zuerst den jetzigen Stand …', await jetzt());
  for (const d of schreiben) {
    const r = await fetch(`${FS}${d.name}?key=${KEY}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: d.fields }) });
    if (!r.ok) console.error('Fehler', d.name.split('/').slice(-2).join('/'), r.status);
  }
  if (flags.has('--genau')) for (const d of loeschen) await fetch(`${FS}${d.name}?key=${KEY}`, { method: 'DELETE' });
  console.log('Fertig.');
}
else console.error('Unbekannt. Ohne Angabe starten für die Hilfe.');
