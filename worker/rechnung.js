// Proleteferie – Rechnung lesen (Cloudflare Worker)
// Nimmt ein Foto einer Restaurant-Rechnung entgegen und lässt es von Gemini auswerten.
// Der Gemini-Schlüssel liegt nur als Secret im Worker (wrangler secret put GEMINI_KEY), nie in der App.

const ERLAUBT = ['https://jnhbr.github.io', 'http://localhost:8791', 'http://127.0.0.1:8791'];
const KATS = ['bier', 'gin', 'espresso', 'aperol', 'essen', 'anders'];

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    ort: { type: 'STRING', description: 'Name des Restaurants/der Bar wie auf der Rechnung, schön geschrieben (z. B. «Trattoria da Gino»), ohne Adresse; leer, wenn nicht erkennbar' },
    waehrung: { type: 'STRING', description: 'ISO-Code der Währung auf der Rechnung, z. B. EUR, CHF, GBP' },
    total: { type: 'NUMBER', description: 'Endbetrag der Rechnung inkl. Service/Trinkgeld' },
    trinkgeld: { type: 'NUMBER', description: 'Summe aus Trinkgeld, Service, Coperto/Gedeck, Brot; 0 wenn keins' },
    posten: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          original: { type: 'STRING', description: 'Text genau wie auf der Rechnung' },
          was: { type: 'STRING', description: 'Kurz auf Deutsch mit Umlauten (ä, ö, ü), aber ss statt ß, ohne Mengenangabe, z. B. «Pizza Margherita», «Weisswein», «Mineralwasser», «Kaffee», beim Bier nur die Sorte kurz, z. B. «Guinness», «Weizen», «Hell», «Pils», «IPA», «Radler», «Dunkel», oder die Marke, wenn keine Sorte dasteht; ohne «Bier», «vom Fass» oder Menge; nichts erkennbar = «Bier»' },
          kat: { type: 'STRING', enum: KATS },
          getraenk: { type: 'BOOLEAN' },
          anzahl: { type: 'NUMBER' },
          betrag: { type: 'NUMBER', description: 'Zeilentotal (Anzahl × Stückpreis)' },
          liter: { type: 'NUMBER', description: 'Nur bei Bier: Menge pro Glas in Litern (0.33, 0.4, 0.5), sonst 0' }
        },
        required: ['original', 'was', 'kat', 'getraenk', 'anzahl', 'betrag']
      }
    }
  },
  required: ['ort', 'waehrung', 'total', 'trinkgeld', 'posten']
};

const AUFTRAG = `Du liest ein Foto einer Restaurant- oder Bar-Rechnung, in irgendeiner Sprache.
Gib jede bestellte Zeile als Posten zurück, übersetzt auf Deutsch (Schweizer Rechtschreibung: Umlaute ä/ö/ü normal schreiben, nur ß durch ss ersetzen).
Mengen wie 0,4 l, 1 l, 33 cl gehören nicht in was; beim Bier stehen sie in liter.
ort ist der Name des Lokals (meist ganz oben, oft in Grossbuchstaben): normal schreiben, z. B. «TRATTORIA DA GINO» → «Trattoria da Gino».
Kategorien: bier = jedes Bier; gin = Gin Tonic und Gin-Drinks (Gin Basil Smash, Negroni, Gin Fizz, Tom Collins, Gin Sour); espresso = Espresso Martini und ähnliche Martinis (Pornstar Martini, French Martini, Cosmopolitan, White Russian); aperol = Aperol Spritz und andere Spritz (Hugo, Sarti Spritz, Campari Spritz, Limoncello Spritz, Lillet Wild Berry). Bei gin/espresso/aperol steht in was der genaue Drink.
essen = alle Speisen (auch Dessert, Pommes, Snacks); anders = alles andere (Wein, Softdrinks, Kaffee, Wasser, Shots, Cocktails …).
getraenk = true für jedes Getränk, auch in der Kategorie anders.
Trinkgeld, Service, Coperto, Gedeck, Brot-Pauschale NICHT als Posten, sondern zusammen in trinkgeld.
Rabatte ziehst du vom betreffenden Posten ab. Zwischensummen, MwSt-Zeilen und Zahlungsarten ignorierst du.
Beträge als Zahlen mit Punkt als Dezimaltrenner. Erfinde nichts: Unleserliches lässt du weg.`;

function cors(origin) {
  const o = ERLAUBT.includes(origin) ? origin : ERLAUBT[0];
  return { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' };
}
const antwort = (daten, status, origin) =>
  new Response(JSON.stringify(daten), { status, headers: { 'Content-Type': 'application/json', ...cors(origin) } });

/* ---------- Sicherung: stündlich jeden geöffneten Trip aus Firestore in Cloudflare KV ----------
   KV-Schlüssel: trips = Liste der Codes · b:CODE:ISO-Zeit = Stand (8 Tage) · neu:CODE = neuester Stand (ohne Ablauf) · h:CODE = Prüfsumme */
// 6 Zeichen = Trip in Proleteferie, 16 und mehr = Sammlung von Proletegames
const istGames = code => code.length >= 16;
const SAMMLUNGEN = code => istGames(code) ? ['personen', 'spiele'] : ['info', 'eintraege', 'zahlungen', 'aktivitaeten', 'tickets', 'spiele'];
const fsBasis = (env, code) => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJEKT}/databases/(default)/documents/${istGames(code) ? 'proletegames' : 'proleteferie'}`;
async function fsListe(env, code, col) {
  const docs = []; let seite = '';
  do {
    const r = await fetch(`${fsBasis(env, code)}/${code}/${col}?pageSize=300&key=${env.FIREBASE_KEY}${seite ? '&pageToken=' + encodeURIComponent(seite) : ''}`);
    if (!r.ok) throw new Error(`${col}: ${r.status}`);
    const j = await r.json(); docs.push(...(j.documents || [])); seite = j.nextPageToken || '';
  } while (seite);
  return docs;
}
// Firestore liefert Map-Felder in wechselnder Reihenfolge: für den Vergleich Schlüssel sortieren, Zeitstempel weglassen
const sortiert = v => Array.isArray(v) ? v.map(sortiert) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortiert(v[k])])) : v;
const vergleichbar = daten => JSON.stringify(sortiert(Object.fromEntries(Object.entries(daten).map(([c, docs]) => [c, docs.map(d => ({ n: d.name, f: d.fields })).sort((x, y) => x.n < y.n ? -1 : 1)]))));
async function pruefsumme(text) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function sichereTrip(env, code) {
  const daten = {};
  for (const c of SAMMLUNGEN(code)) daten[c] = await fsListe(env, code, c);
  if (!(daten.info || daten.personen).length) return 'leer';
  const h = await pruefsumme(vergleichbar(daten));
  if (await env.BACKUP.get('h:' + code) === h) return 'unverändert';
  const zeit = new Date().toISOString().slice(0, 16), stand = JSON.stringify({ code, zeit, daten });
  await env.BACKUP.put(`b:${code}:${zeit}`, stand, { expirationTtl: 8 * 24 * 3600 });
  await env.BACKUP.put('neu:' + code, stand);
  await env.BACKUP.put('h:' + code, h);
  return 'gesichert ' + Object.entries(daten).map(([k, v]) => k + ' ' + v.length).join(', ');
}
async function sichereAlle(env) {
  const codes = JSON.parse(await env.BACKUP.get('trips') || '[]'), log = {};
  for (const c of codes) { try { log[c] = await sichereTrip(env, c); } catch (e) { log[c] = 'Fehler ' + e.message; } }
  await env.BACKUP.put('letzter-lauf', JSON.stringify({ zeit: new Date().toISOString(), log }));
  return log;
}
// Die App meldet jeden geöffneten Trip; aufgenommen wird nur, was es in Firestore wirklich gibt
async function merke(env, code) {
  if (!/^([A-Z0-9]{6}|[A-Za-z0-9]{16,40})$/.test(code || '')) return false;
  const codes = JSON.parse(await env.BACKUP.get('trips') || '[]');
  if (codes.includes(code)) return true;
  if (!(await fsListe(env, code, istGames(code) ? 'personen' : 'info').catch(() => [])).length) return false;
  codes.push(code); await env.BACKUP.put('trips', JSON.stringify(codes));
  return true;
}

export default {
  async scheduled(ev, env, ctx) { ctx.waitUntil(sichereAlle(env)); },
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    // Von Hand sichern (Wiederherstellen-Skript): nur mit dem geheimen Schlüssel
    if (new URL(req.url).pathname === '/sichern' && req.method === 'POST') {
      if (!env.SICHERUNG_SCHLUESSEL || req.headers.get('X-Schluessel') !== env.SICHERUNG_SCHLUESSEL) return new Response('Nein', { status: 403 });
      return new Response(JSON.stringify(await sichereAlle(env)), { headers: { 'Content-Type': 'application/json' } });
    }
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (req.method !== 'POST') return antwort({ fehler: 'Nur POST' }, 405, origin);
    if (!ERLAUBT.includes(origin)) return antwort({ fehler: 'Nicht erlaubt' }, 403, origin);
    if (new URL(req.url).pathname === '/merke') {
      let t; try { ({ t } = await req.json()); } catch { return antwort({ fehler: 'Ungültige Anfrage' }, 400, origin); }
      return antwort({ ok: await merke(env, t) }, 200, origin);
    }
    if (!env.GEMINI_KEY) return antwort({ fehler: 'Schlüssel fehlt im Worker' }, 500, origin);

    let bild, typ;
    try { ({ bild, typ } = await req.json()); } catch { return antwort({ fehler: 'Ungültige Anfrage' }, 400, origin); }
    if (typeof bild !== 'string' || bild.length < 1000 || bild.length > 6_000_000) return antwort({ fehler: 'Bild fehlt oder ist zu gross' }, 400, origin);

    const modell = env.MODELL || 'gemini-3.5-flash-lite';
    const anfrage = JSON.stringify({
      contents: [{ parts: [{ inline_data: { mime_type: typ || 'image/jpeg', data: bild } }, { text: AUFTRAG }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0 }
    });
    // Gemini ist zeitweise überlastet (503): bis zu 4 Versuche mit kurzer Pause
    let r;
    for (let versuch = 0; versuch < 4; versuch++) {
      if (versuch) await new Promise(ok => setTimeout(ok, 1500 * versuch));
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modell}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY }, body: anfrage
      });
      if (r.ok || ![500, 503, 504].includes(r.status)) break;
    }
    if (!r.ok) {
      const t = await r.text();
      const fehler = r.status === 429 ? 'Gratis-Kontingent im Moment aufgebraucht, bitte später nochmals'
        : r.status === 503 ? 'Gemini ist gerade überlastet, bitte gleich nochmals' : 'Gemini-Fehler ' + r.status;
      return antwort({ fehler, detail: t.slice(0, 300) }, 502, origin);
    }
    const j = await r.json();
    const text = j?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    try {
      const d = JSON.parse(text);
      d.posten = (d.posten || []).filter(p => p && p.betrag > 0).map(p => ({ ...p, kat: KATS.includes(p.kat) ? p.kat : 'anders', anzahl: p.anzahl > 0 ? p.anzahl : 1 }));
      return antwort(d, 200, origin);
    } catch {
      return antwort({ fehler: 'Rechnung nicht lesbar' }, 422, origin);
    }
  }
};
