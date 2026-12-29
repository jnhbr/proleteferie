// Games: Hose abe, Tschigg, Molotow, Schieber. Ein Spiel = ein Dokument in spiele/, live auf allen Handys.
// Zustand wird aus der Zugliste (zuege) berechnet; «Rückgängig» entfernt den letzten Zug.
// Züge werden mit arrayUnion angehängt (zwei Handys überschreiben sich nicht) und haben eine Nummer (id): doppelt gesendet zählt einmal.
// Die laufende Runde steht im Feld live {id, log}: jeder Tipp ist ein Eintrag im Log, alle Handys sehen und ergänzen dasselbe.

const G_TYP = {
  hose: { n: 'Hose abe', min: 2 },
  tschigg: { n: 'Tschigg', min: 2 },
  molotow: { n: 'Molotow', min: 3 },
  schieber: { n: 'Schieber', min: 4, max: 4 }
};
const G_STD = {
  hose: { leben: 3, schwimmen: true, bisEiner: false },
  tschigg: { leben: 3, striche: 2 },
  molotow: { ziel: 100 },
  schieber: { ziel: 2500, f: { rosen: 1, eicheln: 1, schellen: 2, schilten: 2, obenabe: 3, undenufe: 3, slalom: 3 }, slalom: false }
};
const G_MERK = typ => typ === 'schieber' ? 'pf_g2_schieber' : 'pf_g_' + typ;
const TRUMPF = [['rosen', 'Rosen'], ['eicheln', 'Eicheln'], ['schellen', 'Schellen'], ['schilten', 'Schilten'], ['obenabe', 'Obenabe'], ['undenufe', 'Undenufe']];
// Slalom (abwechselnd, beginnt obe oder une) nur, wenn in den Einstellungen eingeschaltet; ein gemeinsamer Faktor f.slalom
const trumpfListe = einst => einst.slalom ? [...TRUMPF, ['slalomobe', 'Slalom obe'], ['slalomune', 'Slalom une']] : TRUMPF;
// Bis 26.12.2026 hiess Rosen in der App fälschlich «Schaufeln»
const trumpfName = t => t === 'schaufeln' ? 'Rosen' : t === 'slalom' ? 'Slalom' : trumpfListe({ slalom: true }).find(x => x[0] === t)?.[1] || '';
const PFEIL = { obenabe: 'M0 9 L9 -1 H4 V-9 H-4 V-1 H-9Z', undenufe: 'M0 -9 L9 1 H4 V9 H-4 V1 H-9Z', slalomobe: 'M-5.5 9 L-.7 2 H-3.4 V-9 H-7.6 V2 H-10.3Z M5.5 -9 L10.3 -2 H7.6 V9 H3.4 V-2 H.7Z', slalomune: 'M-5.5 -9 L-.7 -2 H-3.4 V9 H-7.6 V-2 H-10.3Z M5.5 9 L10.3 2 H7.6 V-9 H3.4 V2 H.7Z' };
PFEIL.slalom = PFEIL.slalomobe;
const trumpfBild = t => PFEIL[t] ? `<svg class="tr-bild" viewBox="-11 -11 22 22" aria-hidden="true"><path d="${PFEIL[t]}"/></svg>` : `<img class="tr-bild" src="${window.GAMES_APP ? '../proleteferie/' : ''}img/jass/${t === 'schaufeln' ? 'rosen' : t}.webp?2" alt="">`;
const fVon = g => { const s = g.einst.f.slalom ?? 3; return { ...g.einst.f, rosen: g.einst.f.rosen ?? g.einst.f.schaufeln ?? 1, slalom: s, slalomobe: s, slalomune: s }; };
const WEIS = [20, 50, 100, 150, 200];
const MATCH_MOLOTOW = -26;
const spielVon = id => (S.spiele || []).find(g => g.id === id);
const gName = id => pname(id);
const gUid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const mz = n => (n < 0 ? '−' : '') + Math.abs(n);
const FW = () => firebase.firestore.FieldValue;

/* ---------- Zustand aus den Zügen ---------- */
// Korrektur einer alten Runde = eigener Zug {korr: Schlüssel, neu: {…}}, der letzte gilt; «zurück» nimmt sie wieder weg
const zugKey = z => (z.id || '') + '-' + z.zeit;
function zuegeVon(g) {
  const roh = zuegeRoh(g), neu = {}; roh.forEach(z => { if (z.korr) neu[z.korr] = z.neu; });
  return roh.filter(z => !z.korr).map(z => neu[zugKey(z)] ? { ...z, ...neu[zugKey(z)], korrigiert: true } : z);
}
function zuegeRoh(g) {
  const da = new Set();
  return (g.zuege || []).filter(z => { if (!z.id) return true; if (da.has(z.id)) return false; da.add(z.id); return true; });
}
const istRunde = z => !!(z.det || z.pkt);
const anzRunden = g => zuegeVon(g).filter(istRunde).length;
const erstDazu = g => new Set(zuegeVon(g).filter(z => z.dazu).map(z => z.dazu));
// Von Hand beendet (Zug mit ende): Molotow und Schieber werten den Stand, sonst gibt es keinen Verlierer
const vonHand = g => zuegeVon(g).some(z => z.ende);
function hoseZustand(g) {
  const e = g.einst, leben = {}, raus = [], spaeter = erstDazu(g);
  let schwimmt = null, schwimmenWeg = !e.schwimmen;
  g.spieler.forEach(p => { if (!spaeter.has(p)) leben[p] = e.leben; });
  for (const z of zuegeVon(g)) {
    if (z.dazu) { leben[z.dazu] = z.leben; continue; }
    const p = z.p; if (!p || raus.includes(p)) continue;
    if (schwimmt === p) { raus.push(p); schwimmt = null; continue; }
    leben[p]--;
    if (leben[p] <= 0) { if (!schwimmenWeg) { schwimmt = p; schwimmenWeg = true; } else raus.push(p); }
  }
  const aktiv = g.spieler.filter(p => !raus.includes(p));
  const fertig = (e.bisEiner ? aktiv.length <= 1 : raus.length >= 1) || vonHand(g);
  return { leben, raus, schwimmt, aktiv, fertig, verlierer: raus[0] ? [raus[0]] : [], gewinner: e.bisEiner && aktiv.length === 1 ? aktiv : [] };
}
// Tschigg (drei Einer in einer Runde) = Zug {tschigg: Person, an}: safe, bis der nächste Strich fällt
function tschiggZustand(g) {
  const e = g.einst, leben = {}, striche = {}, safe = new Set(), spaeter = erstDazu(g), dabei = g.spieler.filter(p => !spaeter.has(p));
  let runde = 1, verlierer = null;
  dabei.forEach(p => { leben[p] = e.leben; striche[p] = 0; });
  for (const z of zuegeVon(g)) {
    if (verlierer) break;
    if (z.dazu) { dabei.push(z.dazu); leben[z.dazu] = z.leben; striche[z.dazu] = z.striche || 0; continue; }
    if (z.tschigg) { if (z.an) safe.add(z.tschigg); else safe.delete(z.tschigg); continue; }
    if (!z.p || safe.has(z.p)) continue;
    leben[z.p]--;
    if (leben[z.p] <= 0) {
      striche[z.p]++; safe.clear();
      if (striche[z.p] >= e.striche) verlierer = z.p;
      else { runde++; dabei.forEach(p => leben[p] = e.leben); }
    }
  }
  return { leben, striche, safe, runde, fertig: !!verlierer || vonHand(g), verlierer: verlierer ? [verlierer] : [], gewinner: [] };
}
// Weis ist in ganzen Punkten gespeichert (w = Tisch plus, h = Hand minus), Kartenpunkte k schon durch 10
const wPlus = d => Math.round((d.w || 0) / 10) + (d.v || 0), wMinus = d => Math.round((d.h || 0) / 10);
const punkteVon = d => (d.k || 0) + wPlus(d) - wMinus(d);
const molotowPunkte = r => Object.fromEntries(Object.entries(r.det).map(([p, d]) => [p, punkteVon(d)]));
function molotowZustand(g) {
  const tot = {}, reihen = [], spaeter = erstDazu(g), nullen = {}, hand = {};
  g.spieler.forEach(p => { if (!spaeter.has(p)) tot[p] = 0; });
  for (const z of zuegeVon(g)) {
    if (z.dazu) { tot[z.dazu] = z.punkte || 0; reihen.push({ dazu: z.dazu, punkte: z.punkte || 0 }); }
    else if (z.det) {
      const r = molotowPunkte(z);
      for (const p in r) { tot[p] = (tot[p] || 0) + r[p]; if (z.det[p].nu) nullen[p] = (nullen[p] || 0) + 1; if (z.det[p].h) hand[p] = (hand[p] || 0) + z.det[p].h; }
      reihen.push({ det: z.det, r, key: zugKey(z), korrigiert: z.korrigiert });
    }
  }
  const max = Math.max(...Object.values(tot)), min = Math.min(...Object.values(tot));
  const fertig = max >= g.einst.ziel || vonHand(g), werten = fertig && reihen.some(x => x.det);
  return { tot, reihen, runden: reihen.filter(x => x.det), nullen, hand, fertig, verlierer: werten ? g.spieler.filter(p => tot[p] === max) : [], gewinner: werten ? g.spieler.filter(p => tot[p] === min) : [] };
}
// Teams aus der Sitzreihenfolge (Firestore kann keine Listen in Listen speichern)
const teamsVon = g => [g.spieler.slice(0, 2), g.spieler.slice(2, 4)];
const teamName = (g, i) => teamsVon(g)[i].map(gName).join(' & ');
function schieberZustand(g) {
  const f = fVon(g), tot = [0, 0], runden = [], hand = [0, 0];
  for (const z of zuegeVon(g)) {
    if (!z.pkt) continue;
    const m = f[z.trumpf] || 1, r = [0, 1].map(i => ((z.pkt[i] || 0) + (z.weis?.[i] || 0)) * m);
    [0, 1].forEach(i => hand[i] += z.weis?.[i] || 0);
    runden.push({ ...z, m, r, key: zugKey(z) }); tot[0] += r[0]; tot[1] += r[1];
  }
  const z = g.einst.ziel, sieg = tot[0] >= z || tot[1] >= z ? (tot[0] >= tot[1] ? 0 : 1) : null;
  const fertig = sieg !== null || vonHand(g), werten = fertig && runden.length > 0, s = sieg ?? (tot[0] >= tot[1] ? 0 : 1);
  return { tot, runden, hand, fertig, gewinner: werten ? teamsVon(g)[s] : [], verlierer: werten ? teamsVon(g)[1 - s] : [], siegTeam: werten ? s : null };
}
const ZUSTAND = { hose: hoseZustand, tschigg: tschiggZustand, molotow: molotowZustand, schieber: schieberZustand };
const zustand = g => ZUSTAND[g.typ](g);

/* ---------- Austeilen: wandert nach jeder Runde eins weiter. g.geber = {p, r}: p teilt in Runde r aus ---------- */
const sitz = g => g.typ === 'schieber' ? [0, 2, 1, 3].map(i => g.spieler[i]) : g.spieler;
function geberVon(g) {
  const s = sitz(g), n = s.length, b = g.geber || { p: s[0], r: 0 }, i = Math.max(0, s.indexOf(b.p));
  return s[(((i + anzRunden(g) - b.r) % n) + n) % n];
}

/* ---------- Speichern ----------
   Jeder Zug liegt zuerst im Ausgang (localStorage), bis die Datenbank ihn bestätigt. Verliert das Handy die Datenbank
   (iPhone nach dem Aufwecken), lädt die App sich selbst neu und reicht den Ausgang nach. */
const ausgang = () => ls.get('pf_ausgang', []);
const ausgangWeg = nr => ls.set('pf_ausgang', ausgang().filter(x => x.nr !== nr));
function lokal(id, patch) { window.gEigen?.(id); S.spiele = (S.spiele || []).map(x => x.id === id ? { ...x, ...patch } : x); render(); }
function statusUpd(neu) {
  const st = zustand(neu);
  return st.fertig ? { status: 'fertig', ende: neu.ende || Date.now(), ergebnis: { gewinner: st.gewinner, verlierer: st.verlierer } } : { status: 'laeuft', ende: null, ergebnis: null };
}
const fuerDb = u => Object.fromEntries(Object.entries(u).map(([k, v]) => [k, v === null ? FW().delete() : v]));
function schreibe(x, upd) {
  ls.set('pf_ausgang', [...ausgang().filter(y => y.nr !== x.nr), x]);
  const offen = () => ausgang().some(y => y.nr === x.nr);
  setTimeout(() => { if (offen()) render(); }, 3500);
  setTimeout(() => { if (offen() && navigator.onLine) try { fb.db.disableNetwork().then(() => fb.db.enableNetwork()).catch(() => {}); } catch (e) {} }, 8000);
  try { fb.db.doc(`${pfad(x.code)}/spiele/${x.spiel}`).update(upd).then(() => { ausgangWeg(x.nr); render(); }, e => schreibFehler(e, x)); }
  catch (e) { schreibFehler(e, x); }
}
function schreibFehler(e, x) {
  console.warn('Spiel speichern', e);
  if (['permission-denied', 'not-found', 'invalid-argument'].includes(e?.code)) { ausgangWeg(x.nr); return fehler(e); }
  if (e?.code === 'resource-exhausted') { toast('Datenbank ist gerade voll. Eingabe ist gesichert und wird nachgereicht'); return void setTimeout(nachreichen, 60000); }
  neuVerbinden();
}
function neuVerbinden() {
  let letzt = 0; try { letzt = +sessionStorage.getItem('pf_neu') || 0; } catch (e) {}
  if (Date.now() - letzt < 45000) { toast('Eingabe ist gesichert und wird nachgereicht'); return void setTimeout(() => neuVerbinden(), 46000); }
  try { sessionStorage.setItem('pf_neu', Date.now()); } catch (e) {}
  toast('Verbindung wird erneuert, nichts geht verloren'); setTimeout(() => location.reload(), 700);
}
window.gVerbindungWeg = e => { if (e?.code !== 'permission-denied') neuVerbinden(); };
// Was beim letzten Mal nicht ankam, nochmals senden (Nummern verhindern Doppeltes)
function nachreichen() {
  for (const x of ausgang()) {
    if (Date.now() - x.zeit > 12 * 3600e3) { ausgangWeg(x.nr); continue; }
    const g = x.code === S.code && spielVon(x.spiel); if (!g) continue;
    if (x.art === 'zug') { if ((g.zuege || []).some(z => z.id === x.z.id)) ausgangWeg(x.nr); else zugDazu(g, x.z); }
    else { const l = liveVon(g); ausgangWeg(x.nr); if (rundenId(g) === x.rid && !l?.log.some(e => e.i === x.e.i)) liveDazu(g, x.e); }
  }
}
function zugDazu(g, z) {
  z = { id: gUid(), zeit: Date.now(), ...z };
  const neu = { ...g, zuege: [...(g.zuege || []), z] }; if (z.dazu && !g.spieler.includes(z.dazu)) neu.spieler = [...g.spieler, z.dazu];
  const upd = statusUpd(neu), mehr = {};
  if (z.dazu) { mehr.geber = neu.geber = { p: geberVon(g), r: anzRunden(g) }; }
  schreibe({ nr: 'z' + g.id + z.id, art: 'zug', code: S.code, spiel: g.id, z, zeit: Date.now() },
    { zuege: FW().arrayUnion(z), geaendert: Date.now(), ...(z.dazu ? { spieler: FW().arrayUnion(z.dazu) } : {}), ...mehr, ...fuerDb(upd) });
  lokal(g.id, { ...neu, ...upd });
  if (upd.status === 'fertig' && g.status !== 'fertig') navigator.vibrate?.([30, 60, 30]);
}
function zugZurueck(g) {
  const z = zuegeRoh(g).pop(); if (!z) return;
  const weg = (g.zuege || []).filter(x => x === z || (z.id && x.id === z.id));
  const neu = { ...g, zuege: (g.zuege || []).filter(x => !weg.includes(x)) }; if (z.dazu) neu.spieler = g.spieler.filter(p => p !== z.dazu);
  const upd = statusUpd(neu); if (z.id) ausgangWeg('z' + g.id + z.id);
  fb.db.doc(`${pfad()}/spiele/${g.id}`).update({ zuege: FW().arrayRemove(...weg), geaendert: Date.now(), ...(z.dazu ? { spieler: FW().arrayRemove(z.dazu) } : {}), ...fuerDb(upd) }).catch(fehler);
  lokal(g.id, { ...neu, ...upd });
}
const spielRef = id => fb.db.doc(`${pfad()}/spiele/${id}`);
function spielFelder(g, felder) { spielRef(g.id).update({ ...felder, geaendert: Date.now() }).catch(fehler); lokal(g.id, felder); }

/* ---------- Laufende Runde (live) ---------- */
const rundenId = g => 'r' + anzRunden(g);
const liveVon = g => g.live && g.live.id === rundenId(g) ? g.live : null;
function liveStart(g) { if (!liveVon(g)) spielFelder(g, { live: { id: rundenId(g), log: [], start: Date.now() } }); }
function liveDazu(g, e) {
  e = { i: gUid(), von: ichId() || null, ...e };
  const da = liveVon(g), rid = rundenId(g), live = da ? { ...da, log: [...da.log, e] } : { id: rid, log: [e], start: Date.now() };
  schreibe({ nr: 'l' + e.i, art: 'live', code: S.code, spiel: g.id, rid, e, zeit: Date.now() }, da ? { 'live.log': FW().arrayUnion(e) } : { live });
  lokal(g.id, { live });
}
// Zurück: zuerst der eigene letzte Tipp, sonst der letzte überhaupt
function liveZurueck(g) {
  const l = liveVon(g); if (!l?.log.length) return;
  const e = [...l.log].reverse().find(x => x.von && x.von === ichId()) || l.log[l.log.length - 1];
  ausgangWeg('l' + e.i);
  spielRef(g.id).update({ 'live.log': FW().arrayRemove(e) }).catch(fehler);
  lokal(g.id, { live: { ...l, log: l.log.filter(x => x !== e) } });
}
const molotowLive = g => molotowStand(g.spieler, liveVon(g)?.log || []);
function molotowStand(spieler, log, basis) {
  const det = {}; let match = basis ? spieler.find(p => basis[p].m) || null : null; const warMatch = !!match;
  spieler.forEach(p => { const b = basis?.[p]; det[p] = { k: b && !warMatch ? b.k || 0 : null, w: b?.w || 0, h: b?.h || 0, v: b?.v || 0, nu: !!b?.nu && !warMatch }; });
  for (const e of log) {
    const d = det[e.p]; if (!d) continue;
    if (e.a === 'k') { d.k = e.n; d.nu = !!e.nu; match = null; }
    else if (e.a === 'm') match = e.p;
    else if (e.a === 'w') d.w += e.n * (e.d ? 2 : 1);
    else if (e.a === 'h') d.h += e.n;
    else if (e.a === 'v') d.v++;
    else if (e.a === 'w0') d.w = d.h = d.v = 0;
  }
  if (match) spieler.forEach(p => { det[p].k = p === match ? MATCH_MOLOTOW : 0; det[p].nu = false; if (p === match) det[p].m = true; });
  const offen = spieler.filter(p => det[p].k === null), summe = spieler.reduce((a, p) => a + (det[p].k || 0), 0);
  let rest = null;
  // Nur noch jemand ohne Punkte: 157 geteilt durch 10 ist 15 oder 16, je nachdem wie gerundet wurde
  if (!match && offen.length === 1) { const w = [15 - summe, 16 - summe].filter(n => n >= 0); rest = { p: offen[0], w: w.length ? w : [0] }; }
  // Gehen die Punkte schon auf (15 oder mehr), hatten alle ohne Eingabe wirklich null
  const nullen = !match && summe >= 15 ? offen : [];
  return { det, match, offen, summe, rest, nullen, fehlt: nullen.length ? 0 : offen.length };
}
// Marke der offenen Ansicht: Runde, im Schieber dazu die letzte Trumpfwahl
const rundeMarke = g => rundenId(g) + '|' + (g.typ === 'schieber' ? (liveVon(g)?.log || []).filter(e => e.a === 't').pop()?.i || '' : '');
function schieberLive(g) {
  const o = { trumpf: null, ansage: null, weis: [0, 0] };
  for (const e of liveVon(g)?.log || []) {
    if (e.a === 't') { o.trumpf = e.t; o.ansage = e.team; }
    else if (e.a === 'sw') o.weis[e.t] += e.n;
    else if (e.a === 's0') o.weis[e.t] = 0;
  }
  return o;
}

/* ---------- Ansichten ---------- */
// Dieselbe Datei läuft in Proleteferie (ein Trip) und in Proletegames (alle Spiele, window.GAMES_APP).
// Spiele aus den Ferien tragen dort trip + tripKey und sind nur zum Ansehen (abgleich.js schreibt sie).
const nurLesen = g => !!(window.GAMES_APP && g?.tripKey);
// Laufende Spiele sehen alle. Fertige zählen in Proletegames nur für die, die mitgespielt haben; im Trip zählt alles
const dabei = g => !window.GAMES_APP || g.spieler.includes(ichId());
const gewertet = () => (S.spiele || []).filter(dabei);
// Startseite Games: nur das aktuelle Spiel (rot umrandet), alles andere liegt zugeklappt in Ordnern
const zuletzt = g => g.geaendert || g.start || 0;
function jetztHtml(g) {
  const st = zustand(g), r = anzRunden(g), feld = (n, w, k = '') => `<span class="${k}"><i>${esc(n)}</i><em>${w}</em></span>`;
  const stand = g.typ === 'schieber' ? [0, 1].map(i => feld(teamName(g, i), mz(st.tot[i]))).join('')
    : g.typ === 'molotow' ? g.spieler.map(p => feld(gName(p), mz(st.tot[p] || 0))).join('')
    : g.spieler.map(p => feld(gName(p), st.raus?.includes(p) ? 'verloren' : st.schwimmt === p ? 'schwimmt' : st.safe?.has(p) ? 'safe' : `${Math.max(0, st.leben[p])} Leben`)).join('');
  const info = g.typ === 'hose' ? '' : g.typ === 'tschigg' ? `Runde ${st.runde}` : liveVon(g) ? `Runde ${r + 1} läuft` : r === 1 ? '1 Runde gespielt' : `${r} Runden gespielt`;
  return `<button class="g-zeile g-jetzt" data-a="g-oeffne" data-id="${g.id}"><span class="g-jkopf"><b>${esc(G_TYP[g.typ].n)}</b><u>${info}</u></span><span class="g-jstand ${g.typ === 'schieber' ? 'breit' : ''}">${stand}</span><span class="g-jweiter">Weiterspielen${pfeil}</span></button>`;
}
RV.games = function () {
  const laufen = (S.spiele || []).filter(g => g.status === 'laeuft').sort((a, b) => nurLesen(a) - nurLesen(b) || dabei(b) - dabei(a) || zuletzt(b) - zuletzt(a)), fertig = gewertet().filter(g => g.status === 'fertig');
  const jetzt = laufen.find(g => !nurLesen(g)), andere = laufen.filter(g => g !== jetzt), rang = gamesRangListe(), stat = gamesStatistik(), sp = n => n === 1 ? '1 Spiel' : `${n} Spiele`;
  const zeile = g => { const st = zustand(g);
    const txt = g.status === 'fertig' ? (st.verlierer.length ? 'Verloren: ' + st.verlierer.map(gName).join(', ') : 'Fertig') : g.spieler.map(gName).join(', ');
    return `<button class="g-zeile" data-a="g-oeffne" data-id="${g.id}"><b>${esc(G_TYP[g.typ].n)}</b><span>${nurLesen(g) ? `<em class="g-trip">${esc(g.trip)}</em> ` : ''}${esc(txt)}</span>${pfeil}</button>`; };
  const wahl = `<div class="g-wahl">${Object.entries(G_TYP).map(([k, t]) => `<button class="g-typ" data-a="g-neu" data-t="${k}"><b>${t.n}</b></button>`).join('')}</div>`;
  return `<div class="wrap">${window.GAMES_APP ? window.gamesAppKopf() : rKopf('Games')}
    ${window.gNamenOffen?.() || ''}
    <div class="abschnitt">${jetzt ? 'Aktuelles Spiel' : 'Neues Spiel'}</div>
    ${jetzt ? jetztHtml(jetzt) : wahl}
    <div class="r-klappen g-ordner">
      ${jetzt ? klapp('gs-neu', 'Neues Spiel', '', wahl) : ''}
      ${andere.length ? klapp('gs-offen', 'Weitere offene', sp(andere.length), andere.map(zeile).join('')) : ''}
      ${rang ? klapp('gs-rang', 'Rangliste', '', rang) : ''}
      ${stat ? klapp('gs-stat', 'Statistik', '', `<div class="g-fakt g-stat">${stat}</div>`) : ''}
      ${fertig.length ? klapp('gs-fertig', 'Gespielt', sp(fertig.length), fertig.map(zeile).join('')) : ''}
    </div><img class="beni" src="../proletegames/beni.webp?2" alt="" width="1170" height="1073" decoding="sync">
  </div>`;
};
RV.spiel = function () {
  const g = spielVon(S.spielId);
  if (!g) { S.ansicht = 'games'; return RV.games(); }
  const st = zustand(g), T = G_TYP[g.typ];
  if (st.fertig) { S.runde = false; S.wahl = false; S.mp = null; }
  // Ein anderes Handy hat gespeichert oder den Trumpf gewählt: diese Ansicht springt mit
  if ((S.runde || S.wahl) && S.rid !== rundeMarke(g)) { const nur = S.wahl && String(S.rid).split('|')[0] === rundenId(g); S.runde = S.wahl = false; S.mp = null; S.ansage = null; setTimeout(() => toast(nur ? 'Trumpf ist gewählt' : 'Runde ist gespeichert'), 0); }
  if (g.typ === 'molotow' && S.edit) return molotowRundeHtml(g, st);
  if (g.typ === 'molotow' && S.runde) return molotowRundeHtml(g, st);
  if (g.typ === 'schieber' && S.wahl) return schieberWahlHtml(g);
  const inhalt = { hose: hoseHtml, tschigg: tschiggHtml, molotow: molotowHtml, schieber: schieberHtml }[g.typ](g, st);
  const ende = st.fertig ? `<div class="g-ende"><span class="ueber">Spiel fertig</span>
      ${st.verlierer.length ? `<b>${esc(st.verlierer.map(gName).join(' & '))} ${st.verlierer.length > 1 ? 'haben' : 'hat'} verloren</b>` : ''}
      ${st.gewinner.length ? `<span>Gewonnen: ${esc(st.gewinner.map(gName).join(' & '))}</span>` : ''}
      ${st.verlierer.length || st.gewinner.length ? '' : '<span>Ohne Verlierer beendet</span>'}
      <button class="btn gelb" data-a="g-nochmals" data-id="${g.id}">Nochmals</button></div>` : '';
  const jass = g.typ === 'molotow' || g.typ === 'schieber', leise = (a, t, w = '') => `<button class="btn leise ${w}" data-a="${a}" data-id="${g.id}">${t}</button>`;
  return `<div class="wrap g-spiel g-${g.typ}">${rKopf(T.n, 'Games', 'games')}
    ${wartetHtml(g)}${ende}${inhalt}
    ${nurLesen(g) ? `<p class="g-wartet">Aus den Ferien «${esc(g.trip)}». Ändern geht in der Proleteferie-App.</p></div>` : `<div class="g-unten">
      <button class="btn g-undo" data-a="g-undo" data-id="${g.id}" ${(g.zuege || []).length ? '' : 'disabled'}>${rueckText(g, jass)}</button>
      ${!st.fertig && !T.max ? leise('g-dazu', 'Mitspieler dazu') : ''}
      ${!st.fertig && jass ? leise('g-reihe', g.typ === 'molotow' ? 'Reihenfolge' : 'Austeilen ändern') : ''}
      ${leise('g-mehr', 'Mehr …')}
    </div></div>`}`;
};
const rueckText = (g, jass) => { const z = zuegeRoh(g).pop(); return z?.korr ? 'Korrektur zurück' : z?.dazu ? 'Einstieg zurück' : z?.ende ? 'Weiterspielen' : jass ? 'Letzte Runde zurück' : 'Rückgängig'; };
// Erst zeigen, wenn etwas länger als 3 Sekunden hängt
const wartetHtml = g => ausgang().some(x => x.spiel === g.id && Date.now() - x.zeit > 3000) ? '<p class="g-wartet">Auf diesem Handy gesichert, wird übertragen, sobald das Netz da ist.</p>' : '';
const geberHtml = g => `<button class="g-geber" data-a="g-reihe" data-id="${g.id}"><span>Austeilen</span><b>${esc(gName(geberVon(g)))}</b></button>`;
const pips = (n, max) => `<span class="g-pips">${Array.from({ length: Math.max(n, max) }, (_, i) => `<i class="${i < n ? 'voll' : ''}"></i>`).join('')}</span>`;
function hoseHtml(g, st) {
  return `<p class="r-grau g-regel">${g.einst.leben} Leben${g.einst.schwimmen ? ', der Erste ohne Leben darf schwimmen' : ''}. Antippen = Leben weg.</p>
  <div class="g-spieler">${g.spieler.map(p => { const raus = st.raus.includes(p), sw = st.schwimmt === p;
    return `<button class="g-p ${raus ? 'raus' : ''} ${sw ? 'schwimmt' : ''}" data-a="g-leben" data-id="${g.id}" data-p="${p}" ${raus || st.fertig ? 'disabled' : ''}>
      <b>${esc(gName(p))}</b>${raus ? '<span class="g-tag rot">verloren</span>' : sw ? '<span class="g-tag gelb">schwimmt</span>' : pips(Math.max(0, st.leben[p]), g.einst.leben)}</button>`; }).join('')}</div>`;
}
function tschiggHtml(g, st) {
  const ohne = g.einst.striche <= 1;
  return `<p class="r-grau g-regel">${g.einst.leben} Leben${ohne ? ', ohne Striche: wer zuerst keine Leben hat, verliert' : `, bei ${g.einst.striche} Strichen verloren`}. Runde ${st.runde}.</p>
  <div class="g-spieler">${g.spieler.map(p => { const raus = st.verlierer.includes(p), safe = !st.fertig && st.safe.has(p);
    return `<div class="g-tz ${safe ? 'safe' : ''}"><button class="g-p ${raus ? 'raus' : ''}" data-a="g-leben" data-id="${g.id}" data-p="${p}" ${st.fertig || safe ? 'disabled' : ''}>
    <b>${esc(gName(p))}</b>${!ohne ? `<span class="g-striche">${'|'.repeat(st.striche[p])}</span>` : ''}${raus ? '<span class="g-tag rot">verloren</span>' : pips(Math.max(0, st.leben[p]), g.einst.leben)}</button>${st.fertig || nurLesen(g) ? '' : `<button class="g-tschiggb" data-a="g-tschigg" data-id="${g.id}" data-p="${p}" aria-pressed="${safe}">Tschigg</button>`}</div>`; }).join('')}</div>`;
}
// Kartenpunkte gross, Weis daneben: 10 (−5)
function punkteHtml(d) {
  const plus = wPlus(d), minus = wMinus(d);
  return `${d.nu ? '<em class="nu">0</em>' : d.k === null ? '–' : mz(d.k)}${minus ? `<i class="mi">(−${minus})</i>` : ''}${plus ? `<i class="pl">(+${plus})</i>` : ''}`;
}
const meiste = (o, namen) => { const m = Math.max(0, ...Object.values(o)); return m ? { m, wer: Object.keys(o).filter(k => o[k] === m).map(namen).join(' & ') } : null; };
function molotowHtml(g, st) {
  // Quer scrollt die Tabelle für sich: nach einer neuen Runde die neuste zeigen
  setTimeout(() => { const t = document.querySelector('.g-molotow>.g-tabelle'), k = g.id + st.reihen.length; if (t && S.gScroll !== k && t.scrollHeight > t.clientHeight) { t.scrollTop = t.scrollHeight; S.gScroll = k; } }, 0);
  const ziel = g.einst.ziel, max = Math.max(...Object.values(st.tot)), min = Math.min(...Object.values(st.tot));
  const live = !st.fertig && liveVon(g), L = live && molotowLive(g), geber = geberVon(g), hand = meiste(st.hand, gName);
  let nr = 0;
  const reihe = x => x.dazu ? `<div class="g-tr g-dazu"><span>+</span>${g.spieler.map(p => `<span>${p === x.dazu ? x.punkte : ''}</span>`).join('')}</div>`
    : `<button class="g-tr" data-a="g-korr" data-id="${g.id}" data-key="${x.key}" data-nr="${nr + 1}" aria-label="Runde ${nr + 1} korrigieren"><span>${++nr}${x.korrigiert ? '*' : ''}</span>${g.spieler.map(p => `<span>${x.det[p] ? punkteHtml(x.det[p]) : ''}</span>`).join('')}</button>`;
  const nullen = Object.entries(st.nullen).sort((a, b) => b[1] - a[1]);
  return `<div class="g-tabelle ${g.spieler.length > 5 ? 'viele' : ''}" style="--n:${g.spieler.length}">
    <div class="g-th"><span>#</span>${g.spieler.map(p => `<span class="${p === geber && !st.fertig ? 'geber' : ''}"><u>${esc(gName(p))}</u></span>`).join('')}</div>
    ${st.reihen.map(reihe).join('')}
    ${live ? `<div class="g-tr g-live"><span>${nr + 1}</span>${g.spieler.map(p => { const d = L.det[p]; return `<span>${d.k === null && !d.w && !d.h && !d.v ? '·' : punkteHtml(d)}</span>`; }).join('')}</div>` : ''}
    <div class="g-tr g-tot"><span>Σ</span>${g.spieler.map(p => `<span class="${st.tot[p] === max && max > 0 ? 'heiss' : ''} ${st.tot[p] === min && st.runden.length ? 'kuehl' : ''}">${mz(st.tot[p])}</span>`).join('')}</div>
    <div class="g-tr g-rest"><span></span>${g.spieler.map(p => `<span>${Math.max(0, ziel - st.tot[p])} bis ${ziel}</span>`).join('')}</div>
  </div>
  ${st.runden.length ? `<p class="g-tipp">Runde antippen, um sie zu korrigieren.${st.runden.some(x => x.korrigiert) ? ' * = korrigiert' : ''}</p>` : ''}
  ${st.fertig ? '' : `<button class="btn gelb" data-a="g-runde" data-id="${g.id}">${live ? `Runde ${nr + 1} läuft: öffnen` : 'Neue Runde'}</button>`}
  ${hand || nullen.length ? `<div class="g-fakt">${hand ? `<div><span>Am meisten von der Hand gewiesen</span><b>${esc(hand.wer)} · ${hand.m} Punkte</b></div>` : ''}
    ${nullen.length ? `<div><span>Nullrunden</span><b>${nullen.map(([p, n]) => `${esc(gName(p))} ${n}`).join(' · ')}</b></div>` : ''}</div>` : ''}`;
}
const rundeKopf = (titel, unter) => `<header class="kopf r-kopf"><button class="zurueck" data-a="g-rzu" aria-label="Zurück zur Übersicht"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
  <div class="trip"><span class="ueber">${esc(unter)}</span><span class="tname ohne">${esc(titel)}</span></div></header>`;
/* Laufende Runde: Namenskacheln füllen den Bildschirm, Antippen öffnet die Auswahl der Person */
function molotowRundeHtml(g, st) {
  const E = S.edit, wer = E ? E.spieler : g.spieler, L = E ? molotowStand(wer, E.log, E.basis) : molotowLive(g), geber = E ? null : geberVon(g), n = wer.length, log = E ? E.log.length : liveVon(g)?.log.length;
  const titel = E ? `Runde ${E.nr} korrigieren` : 'Runde ' + (st.runden.length + 1), tot = p => st.tot[p] - (E ? punkteVon(E.basis[p]) : 0) + punkteVon(L.det[p]), total = (p, leer) => `Total ${mz(st.tot[p])}${leer || (E && tot(p) === st.tot[p]) ? '' : ` → ${mz(tot(p))}`}`;
  const zurueck = `<button class="btn" data-a="g-lzurueck" data-id="${g.id}" ${log ? '' : 'disabled'}>Zurück</button>`;
  if (S.mp && L.det[S.mp]) {
    const p = S.mp, d = L.det[p], tw = (a, dd) => [...WEIS, 0].map(w => `<button data-a="g-lw" data-id="${g.id}" data-w="${a}" data-n="${w || 20}" ${dd ? 'data-d="1"' : ''}>${w ? '' : '<small>Stöck</small>'}${a === 'w' ? '+' : '−'}${(w || 20) / 10 * (dd ? 2 : 1)}</button>`);
    return `<div class="wrap g-spiel g-voll">${rundeKopf(gName(p), titel)}
      <div class="mp-jetzt"><span>${punkteHtml(d)}</span>${d.w || d.h || d.v ? `<button data-a="g-lw0" data-id="${g.id}">Weis löschen</button>` : ''}<small>${total(p)}</small></div>
      <span class="lab">Tischweis · plus</span><div class="mp-weis plus">${tw('w').join('')}</div>
      <span class="lab">Tischweis andere Farbe · doppelt</span><div class="mp-weis plus fuenf">${tw('w', 1).slice(0, 5).join('')}</div>
      <span class="lab">Handweis · minus</span><div class="mp-weis minus">${tw('h').join('')}</div>
      <span class="lab">Endpunkte</span>
      <div class="mp-zahlen">${Array.from({ length: 15 }, (_, i) => i + 1).map(k => `<button class="${d.k === k ? 'an' : ''}" data-a="g-lk" data-id="${g.id}" data-n="${k}">${k}</button>`).join('')}</div>
      <div class="mp-extra"><button class="${d.nu ? 'an' : ''}" data-a="g-lk" data-id="${g.id}" data-n="0" data-nu="1"><b>Null</b><small>wirklich 0</small></button>
        <button class="${d.k === 0 && !d.nu && !L.match ? 'an' : ''}" data-a="g-lk" data-id="${g.id}" data-n="0"><b>0</b><small>abgerundet</small></button>
        <button class="${d.m ? 'an' : ''}" data-a="g-lm" data-id="${g.id}"><b>Match</b><small>−26</small></button>
        <button data-a="g-lv" data-id="${g.id}"><b>+1</b><small>Vorgworfe</small></button></div>
      <div class="g-fuss">${zurueck}<button class="btn gelb" data-a="g-mpzu">Zu den Namen</button></div></div>`;
  }
  const R = L.rest, hinweis = !L.fehlt && !L.match && (L.summe < 15 || L.summe > 16) ? `Summe ist ${L.summe}, normal sind 15 oder 16` : L.nullen.length ? `Geht auf. Ohne Eingabe wirklich null: ${L.nullen.map(gName).join(', ')}` : '';
  return `<div class="wrap g-spiel g-voll">${rundeKopf(titel, 'Molotow')}${wartetHtml(g)}
    <div class="mk-gitter n${n}">${wer.map(p => { const d = L.det[p], leer = d.k === null && !d.w && !d.h && !d.v;
      return `<button class="mk ${p === geber ? 'geber' : ''} ${d.k !== null ? 'ok' : ''}" data-a="g-mp" data-p="${p}"><b>${esc(gName(p))}</b>
        <span class="mk-p">${leer ? '&nbsp;' : punkteHtml(d)}</span><small>${total(p, leer)}</small></button>`; }).join('')}</div>
    ${R ? `<div class="mk-rest"><span>Rest für <b>${esc(gName(R.p))}</b></span>${R.w.map(k => {
      const wort = R.w.length < 2 ? '' : k === R.w[0] ? 'abgerundet' : 'aufgerundet';
      return `<button data-a="g-lk" data-id="${g.id}" data-p="${R.p}" data-n="${k}"><b>${k}</b><small>${k === 0 ? 'abgerundet' : wort}</small></button>${k === 0 ? `<button data-a="g-lk" data-id="${g.id}" data-p="${R.p}" data-n="0" data-nu="1"><b>Null</b><small>wirklich 0</small></button>` : ''}`; }).join('')}</div>` : ''}
    ${hinweis ? `<p class="g-wartet">${esc(hinweis)}</p>` : ''}
    <div class="g-fuss">${zurueck}<button class="btn gelb" data-a="g-rundeok" data-id="${g.id}" ${L.fehlt || (E && !log) ? 'disabled' : ''}>${L.fehlt ? `Noch ${L.fehlt} offen` : E ? 'Korrektur speichern' : 'Speichern'}</button></div></div>`;
}
/* Jasstafel: oben 100er-Striche, Diagonale 50er-Kreuze, unten 20er-Striche, Rest als Zahl */
function kreide(seed) { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280 - .5; }; }
// Wie auf der echten Tafel Runde für Runde anschreiben: oben 100er-Striche, Mitte 50er (ein Strich = 50, zwei werden zum Kreuz = 100),
// unten 20er-Striche, Rest als Zahl
function tafelTeile(runden) {
  let n100 = 0, n50 = 0, n20 = 0, rest = 0;
  for (const p of runden) { n100 += Math.floor(p / 100); n50 += Math.floor(p % 100 / 50); n20 += Math.floor(p % 50 / 20); rest += p % 50 % 20; }
  n20 += Math.floor(rest / 20); rest %= 20;
  return { n100, n50, n20, rest };
}
function tafelHalb(total, name, y0, seed, runden) {
  const r = kreide(seed), j = v => (v + r() * 1.6).toFixed(1);
  const { n100, n50, n20, rest } = tafelTeile(runden && runden.reduce((a, b) => a + b, 0) === total ? runden : [total]);
  const L = 34, R = 330, T = y0 + 34, B = y0 + 118;
  let s = `<text x="16" y="${y0 + 18}" class="t-name">${esc(name)}</text><text x="${R}" y="${y0 + 18}" class="t-zahl" text-anchor="end">${total}</text>`;
  s += `<path class="t-linie" d="M${L} ${T} L${R} ${T} L${L} ${B} L${R} ${B}"/>`;
  const strich = (x, y, i) => { if ((i + 1) % 5 === 0) return `<path d="M${j(x - 33)} ${j(y + 7)} L${j(x + 3)} ${j(y - 9)}"/>`; return `<path d="M${j(x)} ${j(y - 11)} L${j(x)} ${j(y + 11)}"/>`; };
  let x = L + 8;
  for (let i = 0; i < n100; i++) { s += strich(x, T, i); x += (i + 1) % 5 === 0 ? 14 : 9; }
  const zeichen = Math.ceil(n50 / 2), schritt = Math.min(.08, .8 / Math.max(1, zeichen));
  for (let i = 0; i < zeichen; i++) { const t = .5 + (i - (zeichen - 1) / 2) * schritt, cx = R - (R - L) * t, cy = T + (B - T) * t, kreuz = 2 * i + 1 < n50;
    s += `<path d="M${j(cx - 7)} ${j(cy - 9)} L${j(cx + 7)} ${j(cy + 9)}${kreuz ? ` M${j(cx + 7)} ${j(cy - 9)} L${j(cx - 7)} ${j(cy + 9)}` : ''}"/>`; }
  x = L + 8;
  for (let i = 0; i < n20; i++) { s += strich(x, B, i); x += (i + 1) % 5 === 0 ? 14 : 9; }
  if (rest) s += `<text x="${R - 4}" y="${B + 26}" class="t-rest" text-anchor="end">${rest}</text>`;
  return s;
}
const schieberTafel = (g, st) => `<div class="g-rahmen"><svg class="g-tafel" viewBox="0 0 346 300" aria-label="Jasstafel"><g class="t-kreide">${tafelHalb(st.tot[0], teamName(g, 0), 0, 7 + st.runden.length, st.runden.map(x => x.r[0]))}<path class="t-mitte" d="M10 150 L336 150"/>${tafelHalb(st.tot[1], teamName(g, 1), 150, 31 + st.runden.length, st.runden.map(x => x.r[1]))}</g></svg></div>`;
function schieberHtml(g, st) {
  const tn = i => teamName(g, i), ziel = g.einst.ziel, L = schieberLive(g), hand = meiste(st.hand, i => tn(+i));
  const art = r => r.konter ? ' · Kontermatch' : r.match != null ? ' · Match' : '';
  const letzte = st.runden.map((r, i) => `<button class="g-sr" data-a="g-korr" data-id="${g.id}" data-key="${r.key}" data-nr="${i + 1}"><span>${trumpfBild(r.trumpf)}${esc(trumpfName(r.trumpf))} ×${r.m}${art(r)}${r.korrigiert ? ' *' : ''}</span><b>${r.r[0]}</b><b>${r.r[1]}</b></button>`).reverse().join('');
  const lauf = st.fertig ? '' : L.trumpf ? `<div class="g-lauf">${trumpfBild(L.trumpf)}<div><b>${trumpfName(L.trumpf)} ×${fVon(g)[L.trumpf]}</b><span>angesagt von ${esc(tn(L.ansage))}</span></div><button data-a="g-wahl" data-id="${g.id}">Ändern</button></div>
    <button class="btn gelb" data-a="g-runde" data-id="${g.id}">Weis und Punkte eintragen</button>` : `<button class="btn gelb" data-a="g-wahl" data-id="${g.id}">Neue Runde: Trumpf wählen</button>`;
  return `${st.fertig ? '' : geberHtml(g)}${schieberTafel(g, st)}
  <div class="g-stand"><div><span>${esc(tn(0))}</span><b>${st.tot[0]}</b><small>noch ${Math.max(0, ziel - st.tot[0])}</small></div><div><span>${esc(tn(1))}</span><b>${st.tot[1]}</b><small>noch ${Math.max(0, ziel - st.tot[1])}</small></div></div>
  ${lauf}
  ${hand ? `<div class="g-fakt"><div><span>Am meisten gewiesen</span><b>${esc(hand.wer)} · ${hand.m} Punkte</b></div></div>` : ''}
  ${letzte ? `<div class="abschnitt">Runden</div><p class="g-tipp">Runde antippen, um sie zu korrigieren.</p><div class="g-sr g-sr-kopf"><span>Trumpf</span><b>${esc(teamsVon(g)[0].map(p => initialen(gName(p))).join('/'))}</b><b>${esc(teamsVon(g)[1].map(p => initialen(gName(p))).join('/'))}</b></div>${letzte}` : ''}`;
}
// Ansagen darf, wer nach dem Geber sitzt (geschoben wird im gleichen Team)
function ansageTeam(g) { const s = sitz(g), v = s[(s.indexOf(geberVon(g)) + 1) % 4]; return teamsVon(g)[0].includes(v) ? 0 : 1; }
function schieberWahlHtml(g) {
  const L = schieberLive(g), team = S.ansage ?? L.ansage ?? ansageTeam(g), f = fVon(g);
  return `<div class="wrap g-spiel g-voll">${rundeKopf('Runde ' + (anzRunden(g) + 1), gName(geberVon(g)) + ' teilt aus')}
    <span class="lab">Wer sagt an?</span>
    <div class="seg">${[0, 1].map(i => `<button class="${team === i ? 'an' : ''}" data-a="g-ansage" data-t="${i}">${esc(teamName(g, i))}</button>`).join('')}</div>
    <div class="tw-gitter ${g.einst.slalom ? 'mit-slalom' : ''}">${trumpfListe(g.einst).map(([k, t]) => `<button class="tw ${L.trumpf === k ? 'an' : ''}" data-a="g-trumpf" data-id="${g.id}" data-t="${k}" data-team="${team}"><span class="tw-karte">${trumpfBild(k)}</span><b>${t}</b><small>×${f[k]}</small></button>`).join('')}</div></div>`;
}

/* ---------- Neues Spiel ---------- */
let GN = null;
// Proletegames kennt den ganzen MST: ich zuerst, dann wer zuletzt gespielt hat, dann alphabetisch
function spielerListe() {
  if (!window.GAMES_APP) return personen().map(p => p.id);
  const zul = {}; for (const g of S.spiele || []) g.spieler.forEach(p => zul[p] = Math.max(zul[p] || 0, zuletzt(g)));
  if (ichId()) zul[ichId()] = Infinity;
  return [...personen()].sort((a, b) => (zul[b.id] || 0) - (zul[a.id] || 0) || a.name.localeCompare(b.name, 'de')).map(p => p.id);
}
// Favoriten (nur Proletegames, window.gFav): angezeigt werden sie, die Gewählten und auf Wunsch alle
const favTeil = (liste, an, alle) => { const f = window.gFav?.(); return !f || alle ? liste : liste.filter(id => f.has(id) || an.includes(id)); };
const favChip = (liste, an, alle, akt) => { const rest = liste.length - favTeil(liste, an, false).length; return rest ? `<button class="chip g-neuname" data-a="${akt}">${alle ? 'Nur Favoriten' : `Alle anzeigen (+${rest})`}</button>` : ''; };
function neuSpielSheet(typ, vorlage) {
  const alle = personen().map(p => p.id), std = G_STD[typ], einst = JSON.parse(JSON.stringify(vorlage?.einst || ls.get(G_MERK(typ), null) || std));
  if (typ === 'schieber') einst.f = { ...std.f, ...fVon({ einst }) };
  const ich = ichId();
  GN = { typ, liste: spielerListe(), spieler: vorlage?.spieler ? [...vorlage.spieler] : (typ === 'schieber' || typ === 'molotow' ? [] : window.GAMES_APP ? (ich ? [ich] : []) : [...alle]), einst };
  gnZeichnen();
}
function gnZeichnen() {
  const T = G_TYP[GN.typ], e = GN.einst;
  const schritt = (k, wert, txt, min, max, d = 1) => `<div class="g-einst"><span>${txt}</span><div class="mini"><button data-a="g-st" data-k="${k}" data-d="${-d}" data-min="${min}" data-max="${max}">−</button><span>${wert}</span><button data-a="g-st" data-k="${k}" data-d="${d}" data-min="${min}" data-max="${max}">+</button></div></div>`;
  const schalter = (k, an, txt) => `<div class="g-einst"><span>${txt}</span><button class="chip ${an ? 'an' : ''}" data-a="g-sw" data-k="${k}">${an ? 'Ja' : 'Nein'}</button></div>`;
  let einst = '';
  if (GN.typ === 'hose') einst = schritt('leben', e.leben, 'Leben', 1, 9) + schalter('schwimmen', e.schwimmen, 'Einer darf schwimmen') + schalter('bisEiner', e.bisEiner, 'Weiterspielen, bis nur einer übrig ist');
  if (GN.typ === 'tschigg') einst = schritt('leben', e.leben, 'Leben', 1, 9) + schritt('striche', e.striche <= 1 ? 'ohne' : e.striche, 'Striche bis verloren', 1, 5);
  if (GN.typ === 'molotow') einst = schritt('ziel', e.ziel, 'Verloren ab', 10, 500, 10);
  if (GN.typ === 'schieber') einst = schritt('ziel', e.ziel, 'Ziel', 500, 5000, 500) + schalter('slalom', e.slalom, 'Slalom') + (e.slalom ? [...TRUMPF, ['slalom', 'Slalom']] : TRUMPF).map(([k, t]) => schritt('f.' + k, e.f[k] + '×', t, 1, 7)).join('');
  const nr = id => GN.spieler.indexOf(id);
  const teamTxt = GN.typ === 'schieber' && GN.spieler.length === 4 ? `<p class="hinweis">Team 1: <b>${esc(gName(GN.spieler[0]))} & ${esc(gName(GN.spieler[1]))}</b> · Team 2: <b>${esc(gName(GN.spieler[2]))} & ${esc(gName(GN.spieler[3]))}</b></p>` : GN.typ === 'schieber' ? '<p class="hinweis">Vier antippen: die ersten zwei sind Team 1, die nächsten zwei Team 2.</p>' : '';
  const box = S.sheet && S.sheet.dataset.typ === 'gneu' ? S.sheet.querySelector('.sheet') : sheet('', { typ: 'gneu' });
  box.innerHTML = `${kopfS(T.n)}
    <span class="lab">Wer spielt mit?${GN.typ === 'molotow' || GN.typ === 'schieber' ? ' (Reihenfolge wie am Tisch)' : ''}</span>
    <div class="chips">${favTeil(GN.liste, GN.spieler, GN.alle).map(id => personen().find(p => p.id === id)).filter(Boolean).map(p => `<button class="chip ${nr(p.id) >= 0 ? 'an' : ''}" data-a="g-wer" data-p="${p.id}">${nr(p.id) >= 0 && (GN.typ === 'schieber' || GN.typ === 'molotow') ? (nr(p.id) + 1) + ' · ' : ''}${esc(p.name)}</button>`).join('')}${favChip(GN.liste, GN.spieler, GN.alle, 'g-alle')}${window.GAMES_APP ? '<button class="chip g-neuname" data-a="g-neuname">+ Neuer Name</button>' : ''}</div>
    ${window.gFavKnopf?.() || ''}
    ${teamTxt}
    <span class="lab">Einstellungen</span>${einst}
    <button class="btn gelb" data-a="${GN.bearbeite ? 'g-einstok' : 'g-start'}">${GN.bearbeite ? 'Übernehmen' : 'Los'}</button>`;
}
function spielStarten() {
  const T = G_TYP[GN.typ];
  if (GN.spieler.length < T.min) return toast(`Mindestens ${T.min} Spieler`);
  if (T.max && GN.spieler.length !== T.max) return toast(`Genau ${T.max} Spieler`);
  ls.set(G_MERK(GN.typ), GN.einst);
  const doc = { typ: GN.typ, status: 'laeuft', start: Date.now(), spieler: GN.spieler, einst: GN.einst, zuege: [], von: ichId() || null };
  const ref = fb.db.collection(`${pfad()}/spiele`).doc();
  ref.set(doc).catch(fehler);
  S.spiele = [{ id: ref.id, ...doc }, ...(S.spiele || [])];
  schliesse(); spielOeffnen(ref.id); if (GN.typ === 'schieber') { S.wahl = true; S.rid = rundeMarke(spielVon(ref.id)); render(); }
}
function spielOeffnen(id) { if (spielVon(id)?.status === 'laeuft') ['neu', 'offen', 'rang', 'stat', 'fertig'].forEach(k => OFFEN.delete('gs-' + k)); S.spielId = id; S.ansicht = 'spiel'; S.runde = false; S.wahl = false; S.mp = null; S.ansage = null; S.edit = null; render(); scrollTo(0, 0); }

function mehrSheet(g) {
  const k = (a, t, w = '') => `<button class="btn ${w}" data-a="${a}" data-id="${g.id}">${t}</button>`;
  sheet(`${kopfS(G_TYP[g.typ].n)}${k('g-einst', 'Einstellungen')}${g.status === 'laeuft' ? k('g-beenden', 'Spiel beenden') : ''}${k('g-weg', 'Spiel löschen', 'warn')}`, { typ: 'gmehr' });
}

/* ---------- Mitspieler dazu, Reihenfolge ---------- */
let GD = null;
function dazuSheet(g) {
  const frei = personen().filter(p => !g.spieler.includes(p.id));
  if (!frei.length) return toast('Es spielen schon alle mit');
  GD = { id: g.id, liste: spielerListe().filter(id => !g.spieler.includes(id)), p: frei.length === 1 ? frei[0].id : null, punkte: 0, leben: g.einst.leben, striche: 0 }; gdZeichnen();
}
function gdZeichnen() {
  const g = spielVon(GD.id); if (!g) return schliesse();
  const st = zustand(g), box = S.sheet?.dataset.typ === 'gdazu' ? S.sheet.querySelector('.sheet') : sheet('', { typ: 'gdazu' });
  const schritt = (k, txt, min, max) => `<div class="g-einst"><span>${txt}</span><div class="mini"><button data-a="g-dst" data-k="${k}" data-n="${Math.max(min, GD[k] - 1)}">−</button><span>${GD[k]}</span><button data-a="g-dst" data-k="${k}" data-n="${Math.min(max, GD[k] + 1)}">+</button></div></div>`;
  let h = '';
  if (g.typ === 'molotow') { const t = Object.values(st.tot), schnitt = Math.round(t.reduce((a, b) => a + b, 0) / t.length);
    h = schritt('punkte', 'Startet mit Punkten', 0, g.einst.ziel - 1) + `<div class="chips" style="margin-top:10px">${[['Null', 0], ['Tiefster', Math.max(0, Math.min(...t))], ['Schnitt', Math.max(0, schnitt)], ['Höchster', Math.max(0, Math.max(...t))]].map(([n, v]) => `<button class="chip ${GD.punkte === v ? 'an' : ''}" data-a="g-dst" data-k="punkte" data-n="${v}">${n} ${v}</button>`).join('')}</div>`; }
  else h = schritt('leben', 'Startet mit Leben', 1, 9) + (g.typ === 'tschigg' && g.einst.striche > 1 ? schritt('striche', 'Startet mit Strichen', 0, g.einst.striche - 1) : '');
  box.innerHTML = `${kopfS('Mitspieler dazu')}
    <div class="chips">${favTeil(GD.liste, [GD.p], GD.alle).map(id => personen().find(p => p.id === id)).filter(Boolean).map(p => `<button class="chip ${GD.p === p.id ? 'an' : ''}" data-a="g-dwer" data-p="${p.id}">${esc(p.name)}</button>`).join('')}${favChip(GD.liste, [GD.p], GD.alle, 'g-dalle')}</div>
    <span class="lab">Handicap, wie abgemacht</span>${h}
    <button class="btn gelb" data-a="g-dok">Einsteigen</button>`;
}
let GO = null;
function reiheSheet(g) { GO = { id: g.id, s: [...sitz(g)], geber: geberVon(g), fest: g.typ === 'schieber' }; goZeichnen(); }
function goZeichnen() {
  const box = S.sheet?.dataset.typ === 'greihe' ? S.sheet.querySelector('.sheet') : sheet('', { typ: 'greihe' });
  box.innerHTML = `${kopfS(GO.fest ? 'Wer teilt aus?' : 'Reihenfolge')}
    <p class="hinweis">Name antippen = teilt jetzt aus.${GO.fest ? '' : ' Pfeile ändern die Reihenfolge am Tisch.'}</p>
    ${GO.s.map((p, i) => `<div class="go"><button class="go-n ${p === GO.geber ? 'geber' : ''}" data-a="g-ogeber" data-p="${p}"><b>${esc(gName(p))}</b>${p === GO.geber ? '<span>teilt aus</span>' : ''}</button>
      ${GO.fest ? '' : `<button class="go-p" data-a="g-oschieb" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'} aria-label="nach oben">▲</button><button class="go-p" data-a="g-oschieb" data-i="${i}" data-d="1" ${i < GO.s.length - 1 ? '' : 'disabled'} aria-label="nach unten">▼</button>`}</div>`).join('')}
    <button class="btn gelb" data-a="g-ook">Übernehmen</button>`;
}

/* ---------- Schieber: Punkte eintragen (Weis läuft live im Log der Runde) ---------- */
let GR = null;
function rundeSheet(g) { GR = { id: g.id, rid: rundenId(g), team: 0, pkt: '', match: null }; grZeichnen(); }
function grPunkte() {
  if (GR.match != null) return GR.match === 0 ? [257, 0] : [0, 257];
  if (GR.pkt === '') return [null, null];
  const v = Math.min(157, zahl(GR.pkt)); return GR.team === 0 ? [v, 157 - v] : [157 - v, v];
}
function grVorschau(g) { const L = GR.edit || schieberLive(g), pk = grPunkte(), m = fVon(g)[L.trumpf] || 1; return [0, 1].map(i => pk[i] == null ? '–' : (pk[i] + L.weis[i]) * m); }
function grZeichnen() {
  const g = spielVon(GR.id); if (!g) return;
  const box = S.sheet && S.sheet.dataset.typ === 'grunde' ? S.sheet.querySelector('.sheet') : sheet('', { typ: 'grunde' });
  const fokus = document.activeElement?.id, pos = document.activeElement?.selectionStart;
  const E = GR.edit, L = E || schieberLive(g), tn = i => esc(teamName(g, i)), v = grVorschau(g), konter = GR.match != null && L.ansage != null && GR.match !== L.ansage;
  const kopf = E ? `<div class="k-trumpf">${trumpfListe({ slalom: g.einst.slalom || /^slalom/.test(E.trumpf) }).map(([k, t]) => `<button class="${E.trumpf === k || (k === 'rosen' && E.trumpf === 'schaufeln') ? 'an' : ''}" data-a="g-ktrumpf" data-t="${k}">${trumpfBild(k)}<small>${t}</small></button>`).join('')}</div>
    <span class="lab">Wer hat angesagt?</span><div class="seg">${[0, 1].map(i => `<button class="${E.ansage === i ? 'an' : ''}" data-a="g-kansage" data-t="${i}">${tn(i)}</button>`).join('')}</div>`
    : `<div class="g-lauf">${trumpfBild(L.trumpf)}<div><b>${trumpfName(L.trumpf)} ×${fVon(g)[L.trumpf]}</b><span>angesagt von ${tn(L.ansage)}</span></div></div>`;
  const h = `${kopfS(E ? `Runde ${E.nr} korrigieren` : 'Weis und Punkte')}
    ${kopf}
    ${[0, 1].map(i => `<div class="g-weis"><span>Weis / Stöck ${tn(i)}${L.weis[i] ? ` <b>${L.weis[i]}</b> <button data-a="g-sweis0" data-i="${i}" aria-label="Weis zurücksetzen">×</button>` : ''}</span>
      ${WEIS.map(w => `<button data-a="g-sweis" data-i="${i}" data-w="${w}">+${w}</button>`).join('')}<button data-a="g-sweis" data-i="${i}" data-w="20">Stöck</button></div>`).join('')}
    <span class="lab">Punkte von</span>
    <div class="seg">${[0, 1].map(i => `<button class="${GR.team === i ? 'an' : ''}" data-a="g-team" data-t="${i}">${tn(i)}</button>`).join('')}</div>
    <div class="reihe"><input class="feld" id="gs-pkt" inputmode="numeric" placeholder="0–157" value="${esc(GR.pkt)}" ${GR.match != null ? 'disabled' : ''}><button class="chip ${GR.match != null ? 'an' : ''}" data-a="g-match">${konter ? 'Kontermatch' : 'Match'}</button></div>
    <p class="hinweis">Das andere Team bekommt automatisch den Rest auf 157. Match = 257.</p>
    <div class="g-vorschau">${[0, 1].map(i => `<div><span>${tn(i)}</span><b id="gs-v${i}">${v[i]}</b></div>`).join('')}</div>
    <button class="btn gelb" data-a="g-rundeok" data-id="${g.id}">${E ? 'Korrektur speichern' : 'Runde speichern'}</button>`;
  if (GR.h === h && box.firstChild) return; GR.h = h; box.innerHTML = h;
  if (fokus) { const el = document.getElementById(fokus); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} } }
}
// Tipp in der Kachelansicht: live für alle, in einer Korrektur nur auf diesem Handy bis zum Speichern
function tipp(g, e) { if (S.edit) { S.edit.log.push(e); render(); } else liveDazu(g, e); }
function korrStart(g, key, nr) {
  const z = zuegeVon(g).find(x => zugKey(x) === key); if (!z) return;
  if (g.typ === 'molotow') { S.edit = { key, nr, basis: z.det, spieler: g.spieler.filter(p => z.det[p]), log: [] }; S.mp = null; render(); scrollTo(0, 0); return; }
  GR = { id: g.id, team: z.match ?? 0, pkt: z.match != null ? '' : String(z.pkt[0]), match: z.match ?? null, edit: { key, nr, trumpf: z.trumpf, ansage: z.ansage ?? null, weis: [...(z.weis || [0, 0])] } };
  grZeichnen();
}
function rundeSpeichern(g) {
  if (!g) return;
  if (g.typ === 'molotow') {
    const E = S.edit, wer = E ? E.spieler : g.spieler, L = E ? molotowStand(wer, E.log, E.basis) : molotowLive(g); if (L.fehlt) return toast('Es fehlen noch Punkte');
    L.nullen.forEach(p => { L.det[p].k = 0; L.det[p].nu = true; });
    const det = {}; wer.forEach(p => { const d = L.det[p]; det[p] = { k: d.k, w: d.w, h: d.h, v: d.v, ...(d.nu ? { nu: true } : {}), ...(d.m ? { m: true } : {}) }; });
    if (E) { S.edit = null; S.mp = null; zugDazu(g, { korr: E.key, neu: { det } }); return toast(`Runde ${E.nr} korrigiert`); }
    S.runde = false; S.mp = null; zugDazu(g, { id: rundenId(g), det }); scrollTo(0, 0);
  } else {
    const E = GR.edit, L = E || schieberLive(g), pkt = grPunkte(); if (!L.trumpf) return toast('Welcher Trumpf?');
    if (pkt[0] == null) return toast('Wie viele Punkte?');
    const match = GR.match; schliesse(); GR = null; S.ansage = null;
    if (E) { zugDazu(g, { korr: E.key, neu: { trumpf: E.trumpf, ansage: E.ansage, pkt: pkt.map(Math.round), weis: E.weis, match, konter: match != null && E.ansage != null && match !== E.ansage } }); return toast(`Runde ${E.nr} korrigiert`); }
    zugDazu(g, { id: rundenId(g), trumpf: L.trumpf, ansage: L.ansage, pkt: pkt.map(Math.round), weis: L.weis, match, ...(match != null && match !== L.ansage ? { konter: true } : {}) });
  }
  toast('Runde gespeichert');
}
document.addEventListener('input', e => {
  if (!GR || e.target.id !== 'gs-pkt') return;
  GR.pkt = e.target.value.replace(/[^0-9]/g, ''); GR.h = null;
  const g = spielVon(GR.id); if (g) grVorschau(g).forEach((v, i) => { const b = $('#gs-v' + i); if (b) b.textContent = v; });
});

/* ---------- Kontermatch: Konfetti auf allen Handys, die das Spiel offen haben ---------- */
const KON = {};
function konterPruefen(g) {
  const z = zuegeVon(g).filter(istRunde).pop(), k = z ? z.id + '-' + z.zeit : '';
  if (KON[g.id] !== undefined && KON[g.id] !== k && z?.konter) konfetti('Kontermatch!', teamName(g, z.match));
  KON[g.id] = k;
}
function konfetti(titel, unter) {
  document.querySelector('.konfetti')?.remove();
  const o = document.createElement('div'); o.className = 'konfetti'; o.innerHTML = `<canvas></canvas><div><b>${esc(titel)}</b><span>${esc(unter)}</span></div>`; document.body.appendChild(o);
  const c = o.firstChild, x = c.getContext('2d'), d = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; c.width = W * d; c.height = H * d; x.scale(d, d);
  const F = ['#fff139', '#c9442f', '#f2efe6', '#1f7fc0', '#2e8b3e'], ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const t = Array.from({ length: ruhig ? 0 : 170 }, (_, i) => ({ x: i % 2 ? W : 0, y: H * .75, vx: (i % 2 ? -1 : 1) * (2 + Math.random() * 9), vy: -(9 + Math.random() * 12), r: Math.random() * 6, dr: (Math.random() - .5) * .4, b: 6 + Math.random() * 7, f: F[i % F.length] }));
  navigator.vibrate?.([40, 60, 40, 60, 120]);
  const start = performance.now(), ende = 4200;
  o.addEventListener('click', () => o.remove()); setTimeout(() => o.remove(), ende);
  let letzt = start; (function bild(jetzt) {
    if (!o.isConnected) return; const s = Math.min(3, (jetzt - letzt) / 16.7); letzt = jetzt; x.clearRect(0, 0, W, H);
    for (const p of t) { p.vy += .32 * s; p.vx *= .99; p.x += p.vx * s; p.y += p.vy * s; p.r += p.dr * s; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.f; x.fillRect(-p.b / 2, -p.b / 4, p.b, p.b / 2); x.restore(); }
    requestAnimationFrame(bild);
  })(start);
}

/* ---------- Bildschirm wach halten, solange ein laufendes Spiel offen ist (höchstens 30 Min. ohne Bewegung) ---------- */
let wach = null, wachLaeuft = false, wachSeit = Date.now(), wachStand = 0;
async function wachHalten() {
  const g = S.ansicht === 'spiel' && spielVon(S.spielId); if (g && g.geaendert !== wachStand) { wachStand = g.geaendert; wachSeit = Date.now(); }
  const soll = !!g && g.status === 'laeuft' && !document.hidden && Date.now() - wachSeit < 30 * 60e3;
  if (!soll) { const w = wach; wach = null; w?.release().catch(() => {}); return; }
  if (wach || wachLaeuft || !navigator.wakeLock) return;
  wachLaeuft = true;
  try { const w = await navigator.wakeLock.request('screen'); wach = w; w.addEventListener('release', () => { if (wach === w) wach = null; }); } catch (e) {}
  wachLaeuft = false; if (S.ansicht !== 'spiel') wachHalten();
}
window.gWach = wachHalten;
setInterval(wachHalten, 60000);
document.addEventListener('visibilitychange', () => { wachSeit = Date.now(); wachHalten(); });
document.addEventListener('click', () => { wachSeit = Date.now(); wachHalten(); });

/* ---------- Haken in index.html / reise.js ---------- */
// Nicht neu zeichnen, solange ein Finger auf dem Bildschirm ist: sonst verschluckt ein Live-Update den Tipp
let druckSeit = 0, druckWartet = false;
const druckLos = () => { druckSeit = 0; if (druckWartet) { druckWartet = false; setTimeout(render, 60); } };
document.addEventListener('pointerdown', () => { druckSeit = Date.now(); }, true);
document.addEventListener('pointerup', druckLos, true); document.addEventListener('pointercancel', druckLos, true);
window.gWarte = () => { if (S.ansicht !== 'spiel' || !druckSeit || Date.now() - druckSeit > 1500 || !document.querySelector('.g-spiel')) return false; druckWartet = true; return true; };
window.gNachRender = function () {
  if (S.ansicht !== 'spiel') return; const g = spielVon(S.spielId); if (!g) return;
  if (g.typ === 'schieber') { konterPruefen(g); if (GR && S.sheet?.dataset.typ === 'grunde') { if (GR.edit || (schieberLive(g).trumpf && GR.rid === rundenId(g))) grZeichnen(); else { schliesse(); GR = null; } } }
};
// Nach dem ersten Laden: offenes Spiel wieder zeigen (nach automatischem Neuladen), Ausgang nachreichen
window.gGeladen = function () {
  let z = null; try { z = JSON.parse(sessionStorage.getItem('pf_spiel') || 'null'); sessionStorage.removeItem('pf_spiel'); } catch (e) {}
  if (z && z.code === S.code && S.ansicht === (window.GAMES_APP ? 'games' : 'start') && spielVon(z.id) && Date.now() - z.zeit < 60000) { spielOeffnen(z.id); S.runde = z.runde; S.rid = rundeMarke(spielVon(z.id)); render(); }
  nachreichen();
};
addEventListener('pagehide', () => { try { if (S.ansicht === 'spiel') sessionStorage.setItem('pf_spiel', JSON.stringify({ code: S.code, id: S.spielId, runde: !!S.runde, zeit: Date.now() })); } catch (e) {} });

/* ---------- Rangliste ---------- */
// Über alle Spiele des Trips (in Proletegames: alle, bei denen ich dabei war), auch laufende. Im Schieber zählt ein Match für beide im Team
function gamesStatistik() {
  const nullen = {}, hand = {}, weis = {}, match = {}, konter = {}, dazu = (o, p, n) => { if (n) o[p] = (o[p] || 0) + n; };
  for (const g of gewertet()) {
    if (g.typ === 'molotow') for (const z of zuegeVon(g)) for (const p in z.det || {}) { const d = z.det[p]; dazu(nullen, p, d.nu ? 1 : 0); dazu(hand, p, d.h); dazu(match, p, d.m ? 1 : 0); }
    if (g.typ === 'schieber') for (const z of zuegeVon(g)) if (z.pkt) teamsVon(g).forEach((t, i) => t.forEach(p => { dazu(weis, p, z.weis?.[i]); if (z.match === i) dazu(z.konter ? konter : match, p, 1); }));
  }
  return [['Nullrunden im Molotow', nullen], ['Von der Hand gewiesen im Molotow', hand, 'P.'], ['Weis im Schieber, als Team', weis, 'P.'], ['Match', match], ['Kontermatch', konter]].map(([t, o, e]) => {
    const l = Object.entries(o).sort((a, b) => b[1] - a[1]); if (!l.length) return '';
    return `<div><span>${t}</span><b>${l.slice(0, 5).map(([p, n]) => `<em class="${n === l[0][1] ? 'erst' : ''}">${esc(gName(p))} ${n}${e ? ' ' + e : ''}</em>`).join('')}</b></div>`; }).join('');
}
function gamesRangInhalt() { const r = gamesRangListe(), s = gamesStatistik(); return r + (s ? `<div class="g-fakt g-stat">${s}</div>` : ''); }
function gamesRangListe() {
  const fertig = gewertet().filter(g => g.status === 'fertig' && g.ergebnis);
  if (!fertig.length) return '';
  const p = {};
  const an = (id, k, typ) => { p[id] = p[id] || { s: 0, n: 0, t: {} }; p[id][k]++; const t = p[id].t[typ] = p[id].t[typ] || { s: 0, n: 0 }; t[k]++; };
  for (const g of fertig) { (g.ergebnis.gewinner || []).forEach(id => an(id, 's', g.typ)); (g.ergebnis.verlierer || []).forEach(id => an(id, 'n', g.typ)); }
  return Object.entries(p).sort((a, b) => (b[1].s - b[1].n) - (a[1].s - a[1].n) || b[1].s - a[1].s).map(([id, v], i) => `<div class="rang"><span class="rn">${i + 1}</span><span class="rname">${esc(gName(id))}</span><span class="rwert">${v.s}:${v.n}</span>
    <span class="rdetail">${Object.entries(v.t).map(([t, x]) => `${G_TYP[t].n} ${x.s} gewonnen, ${x.n} verloren`).join(' · ')}</span></div>`).join('') + `<p class="r-grau">Gewonnen : verloren. Bei Hose abe und Tschigg zählt nur, wer verliert.${window.GAMES_APP ? ' Gezählt sind die Spiele, bei denen du dabei warst.' : ''}</p>`;
}
window.gamesRang = () => { const i = gamesRangInhalt(); return i ? klapp('games', 'Games', (n => n === 1 ? '1 Spiel' : `${n} Spiele`)((S.spiele || []).length), i) : ''; };

/* Gedrückt halten auf einem Spiel in der Liste: beenden (wenn es läuft) oder löschen, beides mit Rückgängig */
window.gSpielLoeschFrage = function (id, nurEnde) {
  const g = spielVon(id); if (!g || nurLesen(g)) return;
  const st = zustand(g), wer = g.spieler.map(gName).join(', ');
  if (g.status === 'laeuft') return sheet(`${kopfS(esc(G_TYP[g.typ].n))}
    <div class="loesch-was"><span style="margin:0">${esc(wer)}</span></div>
    <button class="btn gelb" data-a="g-endeja" data-id="${id}">Spiel beenden</button>
    <p class="hinweis">${zustand({ ...g, zuege: [...(g.zuege || []), { ende: true, zeit: 0 }] }).verlierer.length ? `Der aktuelle Stand zählt.${liveVon(g) ? ' Die angefangene Runde zählt nicht.' : ''}` : 'Endet ohne Verlierer, zählt nicht in der Rangliste.'}</p>
    ${nurEnde ? '' : `<button class="btn warn" data-a="g-wegja" data-id="${id}">Spiel löschen</button>`}
    <button class="btn leise" data-a="zu" style="margin-top:6px">Abbrechen</button>`, { typ: 'loesch' });
  sheet(`${kopfS('Spiel löschen?')}
    <div class="loesch-was"><b>${esc(G_TYP[g.typ].n)}</b><span>${esc(wer)}${g.status === 'fertig' ? ' · zählt dann nicht mehr in der Rangliste' : ` · ${(g.zuege || []).length} Schritte gespielt`}</span></div>
    <button class="btn warn" data-a="g-wegja" data-id="${id}">Löschen</button>
    <button class="btn leise" data-a="zu" style="margin-top:6px">Abbrechen</button>`, { typ: 'loesch' });
};

/* ---------- Klicks ---------- */
window.gamesKlick = function (a, el) {
  const g = el.dataset.id ? spielVon(el.dataset.id) : null;
  if (nurLesen(g) && a !== 'g-oeffne' && a !== 'g-nochmals') return toast('Ändern geht in der Proleteferie-App'), true;
  switch (a) {
    case 'g-neu': neuSpielSheet(el.dataset.t); return true;
    case 'g-oeffne': spielOeffnen(el.dataset.id); return true;
    case 'g-alle': GN.alle = !GN.alle; gnZeichnen(); return true;
    case 'g-dalle': GD.alle = !GD.alle; gdZeichnen(); return true;
    case 'g-wer': { if (GN.bearbeite) return toast('Dazunehmen geht im Spiel über «Mitspieler dazu»'), true; const p = el.dataset.p, i = GN.spieler.indexOf(p); if (i >= 0) GN.spieler.splice(i, 1); else GN.spieler.push(p); gnZeichnen(); return true; }
    case 'g-st': { const k = el.dataset.k, d = +el.dataset.d, min = +el.dataset.min, max = +el.dataset.max;
      if (k.startsWith('f.')) { const t = k.slice(2); GN.einst.f[t] = Math.min(max, Math.max(min, GN.einst.f[t] + d)); }
      else GN.einst[k] = Math.min(max, Math.max(min, GN.einst[k] + d));
      gnZeichnen(); return true; }
    case 'g-sw': GN.einst[el.dataset.k] = !GN.einst[el.dataset.k]; gnZeichnen(); return true;
    case 'g-start': spielStarten(); return true;
    case 'g-leben': if (g) { zugDazu(g, { p: el.dataset.p }); navigator.vibrate?.(12); } return true;
    case 'g-tschigg': if (g) { const p = el.dataset.p; zugDazu(g, { tschigg: p, an: !zustand(g).safe.has(p) }); navigator.vibrate?.(12); } return true;
    case 'g-undo': if (g && g.zuege?.length) { zugZurueck(g); toast('Letzter Schritt rückgängig'); } return true;
    case 'g-beenden': if (g) window.gSpielLoeschFrage(g.id, true); return true;
    case 'g-endeja': { schliesse(); if (!g || g.status !== 'laeuft') return true; S.runde = S.wahl = false; S.mp = S.edit = null; zugDazu(g, { ende: true });
      toast('Spiel beendet', [['Weiterspielen', () => { const x = spielVon(g.id); if (x && zuegeRoh(x).pop()?.ende) zugZurueck(x); }]]); return true; }
    case 'g-nochmals': if (g) neuSpielSheet(g.typ, g); return true;
    case 'g-einst': if (g) { neuSpielSheet(g.typ, g); GN.bearbeite = g.id; gnZeichnen(); } return true;
    case 'g-einstok': { const alt = spielVon(GN.bearbeite); if (alt) { const upd = statusUpd({ ...alt, einst: GN.einst }); spielRef(alt.id).update({ einst: GN.einst, geaendert: Date.now(), ...fuerDb(upd) }).catch(fehler); lokal(alt.id, { einst: GN.einst, ...upd }); } schliesse(); return true; }
    case 'g-weg': if (g && confirm('Spiel löschen? Es zählt dann nicht mehr in der Rangliste.')) { schliesse(); spielRef(g.id).delete().catch(fehler); window.gGeloescht?.(g.id); S.ansicht = 'games'; render(); } return true;
    case 'g-wegja': { schliesse(); if (!g) return true; const { id: _, ...daten } = g, ref = spielRef(g.id);
      Object.keys(daten).forEach(k => daten[k] == null && delete daten[k]);
      ref.delete().catch(fehler); window.gGeloescht?.(g.id);
      toast('Spiel gelöscht', [['Rückgängig', () => { ref.set(daten).catch(fehler); window.gEigen?.(g.id); toast('Wiederhergestellt'); }]]); return true; }
    case 'g-runde': if (g) { if (g.typ === 'molotow') { S.runde = true; S.rid = rundeMarke(g); S.mp = null; liveStart(g); render(); scrollTo(0, 0); } else rundeSheet(g); } return true;
    case 'g-rzu': if (S.mp) S.mp = null; else if (S.edit) { if (!S.edit.log.length || confirm('Korrektur verwerfen?')) S.edit = null; } else { S.runde = false; S.wahl = false; } render(); return true;
    case 'g-mp': S.mp = el.dataset.p; render(); return true;
    case 'g-mpzu': S.mp = null; render(); return true;
    case 'g-lk': if (g) { const p = el.dataset.p || S.mp; S.mp = null; tipp(g, { a: 'k', p, n: +el.dataset.n, ...(el.dataset.nu ? { nu: true } : {}) }); } return true;
    case 'g-lm': if (g) { const p = S.mp; S.mp = null; tipp(g, { a: 'm', p }); } return true;
    case 'g-lw': if (g) { const p = S.mp; S.mp = null; tipp(g, { a: el.dataset.w, p, n: +el.dataset.n, ...(el.dataset.d ? { d: true } : {}) }); } return true;
    case 'g-lv': if (g) { const p = S.mp; S.mp = null; tipp(g, { a: 'v', p }); } return true;
    case 'g-lw0': if (g) tipp(g, { a: 'w0', p: S.mp }); return true;
    case 'g-korr': if (g) korrStart(g, el.dataset.key, +el.dataset.nr); return true;
    case 'g-lzurueck': if (g) { if (S.edit) { S.edit.log.pop(); render(); } else liveZurueck(g); } return true;
    case 'g-dazu': if (g) dazuSheet(g); return true;
    case 'g-dwer': GD.p = el.dataset.p; gdZeichnen(); return true;
    case 'g-dst': GD[el.dataset.k] = +el.dataset.n; gdZeichnen(); return true;
    case 'g-dok': { const s = spielVon(GD.id); if (!GD.p) return toast('Wer steigt ein?'), true; schliesse(); if (!s || s.spieler.includes(GD.p)) return true;
      zugDazu(s, { dazu: GD.p, ...(s.typ === 'molotow' ? { punkte: GD.punkte } : { leben: GD.leben, ...(s.typ === 'tschigg' ? { striche: GD.striche } : {}) }) }); toast(gName(GD.p) + ' ist dabei'); return true; }
    case 'g-mehr': if (g) mehrSheet(g); return true;
    case 'g-reihe': if (g) reiheSheet(g); return true;
    case 'g-ogeber': GO.geber = el.dataset.p; goZeichnen(); return true;
    case 'g-oschieb': { const i = +el.dataset.i, j = i + +el.dataset.d; [GO.s[i], GO.s[j]] = [GO.s[j], GO.s[i]]; goZeichnen(); return true; }
    case 'g-ook': { const s = spielVon(GO.id); schliesse(); if (s) { const neu = GO.s.filter(p => s.spieler.includes(p)); s.spieler.forEach(p => neu.includes(p) || neu.push(p)); spielFelder(s, { ...(GO.fest ? {} : { spieler: neu }), geber: { p: GO.geber, r: anzRunden(s) } }); } return true; }
    case 'g-wahl': S.wahl = true; if (g) S.rid = rundeMarke(g); S.ansage = null; render(); scrollTo(0, 0); return true;
    case 'g-ansage': S.ansage = +el.dataset.t; render(); return true;
    case 'g-trumpf': if (g) { S.wahl = false; liveDazu(g, { a: 't', t: el.dataset.t, team: +el.dataset.team }); } return true;
    case 'g-team': GR.team = +el.dataset.t; if (GR.match != null) GR.match = GR.team; grZeichnen(); return true;
    case 'g-match': GR.match = GR.match != null ? null : GR.team; grZeichnen(); return true;
    case 'g-sweis': if (GR.edit) { GR.edit.weis[+el.dataset.i] += +el.dataset.w; grZeichnen(); return true; } liveDazu(spielVon(GR.id), { a: 'sw', t: +el.dataset.i, n: +el.dataset.w }); return true;
    case 'g-sweis0': if (GR.edit) { GR.edit.weis[+el.dataset.i] = 0; grZeichnen(); return true; } liveDazu(spielVon(GR.id), { a: 's0', t: +el.dataset.i }); return true;
    case 'g-ktrumpf': GR.edit.trumpf = el.dataset.t; grZeichnen(); return true;
    case 'g-kansage': GR.edit.ansage = +el.dataset.t; grZeichnen(); return true;
    case 'g-rundeok': rundeSpeichern(g); return true;
  }
  return false;
};

/* ---------- Vom linken Rand nach innen wischen = Zurück-Pfeil (beide Apps) ----------
   Ist ein Fenster offen, schliesst die Geste es. Auf der Startseite ohne Pfeil passiert nichts. */
{
  let w = null, zeichen = null;
  const ziel = () => S.sheet ? S.sheet.querySelector('.s-zu') : document.querySelector('#app .zurueck');
  const alsApp = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const reicht = () => w.dx > 70 && w.dx > Math.abs(w.dy) * 1.5;
  const weg = () => { w = null; zeichen?.remove(); zeichen = null; document.removeEventListener('touchmove', zieht); };
  function zieht(e) {
    if (!w) return; if (e.touches.length !== 1) return weg();
    const t = e.touches[0]; w.dx = t.clientX - w.x; w.dy = t.clientY - w.y;
    if (!w.quer) { if (Math.abs(w.dx) < 8 && Math.abs(w.dy) < 8) return; if (w.dx < Math.abs(w.dy)) return weg(); w.quer = true; halteStop();
      zeichen = document.createElement('div'); zeichen.className = 'wisch'; zeichen.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>'; zeichen.style.top = w.y + 'px'; document.body.appendChild(zeichen); }
    if (e.cancelable) e.preventDefault();
    zeichen.style.transform = `translate(${Math.min(70, Math.max(0, w.dx)) - 48}px,-50%)`; zeichen.classList.toggle('an', reicht());
  }
  document.addEventListener('touchstart', e => {
    if (w) weg(); const t = e.touches[0];
    if (e.touches.length !== 1 || t.clientX > 28 || !ziel() || e.target.closest('input[type=range]')) return;
    // Im Browser (nicht vom Home-Bildschirm) würde Safari sonst die Seite verlassen
    if (!alsApp && t.clientX <= 14 && e.cancelable) e.preventDefault();
    w = { x: t.clientX, y: t.clientY, dx: 0, dy: 0, quer: false }; document.addEventListener('touchmove', zieht, { passive: false });
  }, { passive: false });
  document.addEventListener('touchend', () => { const los = w?.quer && reicht(); weg(); if (los) ziel()?.click(); });
  document.addEventListener('touchcancel', weg);
}
