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

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (req.method !== 'POST') return antwort({ fehler: 'Nur POST' }, 405, origin);
    if (!ERLAUBT.includes(origin)) return antwort({ fehler: 'Nicht erlaubt' }, 403, origin);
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
