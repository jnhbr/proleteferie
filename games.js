// Games: Hose abe, Tschigg, Molotow, Schieber. Ein Spiel = ein Dokument in spiele/, live auf allen Handys.
// Zustand wird aus der Zugliste (zuege) berechnet; «Rückgängig» entfernt den letzten Zug.

const G_TYP = {
  hose: { n: 'Hose abe', kurz: '3 Leben, einer darf schwimmen', min: 2 },
  tschigg: { n: 'Tschigg', kurz: '3 Leben, 2 Striche', min: 2 },
  molotow: { n: 'Molotow', kurz: 'Jeder für sich, wenig ist gut', min: 3 },
  schieber: { n: 'Schieber', kurz: 'Jasstafel, 2 gegen 2', min: 4, max: 4 }
};
const G_STD = {
  hose: { leben: 3, schwimmen: true, bisEiner: false },
  tschigg: { leben: 3, striche: 2 },
  molotow: { ziel: 100 },
  schieber: { ziel: 2500, f: { eicheln: 1, schellen: 1, schilten: 2, schaufeln: 2, obenabe: 3, undenufe: 3 } }
};
const TRUMPF = [['eicheln', 'Eicheln'], ['schellen', 'Schellen'], ['schilten', 'Schilten'], ['schaufeln', 'Schaufeln'], ['obenabe', 'Obenabe'], ['undenufe', 'Undenufe']];
const WEIS = [20, 50, 100, 150, 200];
const spielRef = id => fb.db.doc(`${pfad()}/spiele/${id}`);
const spielVon = id => (S.spiele || []).find(g => g.id === id);
const gName = id => pname(id);
const zehner = raw => Math.round(raw / 10);

/* ---------- Zustand aus den Zügen ---------- */
function hoseZustand(g) {
  const e = g.einst, leben = {}, raus = [];
  let schwimmt = null, schwimmenWeg = !e.schwimmen;
  g.spieler.forEach(p => leben[p] = e.leben);
  for (const z of g.zuege || []) {
    const p = z.p; if (raus.includes(p)) continue;
    if (schwimmt === p) { raus.push(p); schwimmt = null; continue; }
    leben[p]--;
    if (leben[p] <= 0) { if (!schwimmenWeg) { schwimmt = p; schwimmenWeg = true; } else raus.push(p); }
  }
  const aktiv = g.spieler.filter(p => !raus.includes(p));
  const fertig = e.bisEiner ? aktiv.length <= 1 : raus.length >= 1;
  return { leben, raus, schwimmt, aktiv, fertig, verlierer: raus[0] ? [raus[0]] : [], gewinner: e.bisEiner && aktiv.length === 1 ? aktiv : [] };
}
function tschiggZustand(g) {
  const e = g.einst, leben = {}, striche = {};
  let runde = 1, verlierer = null;
  g.spieler.forEach(p => { leben[p] = e.leben; striche[p] = 0; });
  for (const z of g.zuege || []) {
    if (verlierer) break;
    leben[z.p]--;
    if (leben[z.p] <= 0) {
      striche[z.p]++;
      if (striche[z.p] >= e.striche) verlierer = z.p;
      else { runde++; g.spieler.forEach(p => leben[p] = e.leben); }
    }
  }
  return { leben, striche, runde, fertig: !!verlierer, verlierer: verlierer ? [verlierer] : [], gewinner: [] };
}
const molotowPunkte = r => { const o = {}; for (const p in r.det) { const d = r.det[p]; o[p] = (d.k || 0) + Math.round((d.w || 0) / 10) - Math.round((d.h || 0) / 10) + (d.v || 0); } return o; };
function molotowZustand(g) {
  const tot = {}; g.spieler.forEach(p => tot[p] = 0);
  const runden = (g.zuege || []).filter(z => z.det).map(molotowPunkte);
  runden.forEach(r => { for (const p in r) tot[p] = (tot[p] || 0) + r[p]; });
  const max = Math.max(...Object.values(tot)), min = Math.min(...Object.values(tot));
  const ueber = max >= g.einst.ziel, ende = (g.zuege || []).some(z => z.ende);
  const fertig = ueber || ende;
  return { tot, runden, fertig, verlierer: fertig ? g.spieler.filter(p => tot[p] === max) : [], gewinner: fertig ? g.spieler.filter(p => tot[p] === min) : [] };
}
// Teams aus der Sitzreihenfolge (Firestore kann keine Listen in Listen speichern)
const teamsVon = g => [g.spieler.slice(0, 2), g.spieler.slice(2, 4)];
function schieberZustand(g) {
  const f = g.einst.f, tot = [0, 0], runden = [];
  for (const z of g.zuege || []) {
    if (!z.pkt) continue;
    const m = f[z.trumpf] || 1, r = [0, 1].map(i => ((z.pkt[i] || 0) + (z.weis?.[i] || 0)) * m);
    runden.push({ ...z, m, r }); tot[0] += r[0]; tot[1] += r[1];
  }
  const z = g.einst.ziel, sieg = tot[0] >= z || tot[1] >= z ? (tot[0] >= tot[1] ? 0 : 1) : null;
  const ende = (g.zuege || []).some(x => x.ende);
  const fertig = sieg !== null || ende, s = sieg ?? (tot[0] >= tot[1] ? 0 : 1);
  return { tot, runden, fertig, gewinner: fertig ? teamsVon(g)[s] : [], verlierer: fertig ? teamsVon(g)[1 - s] : [], siegTeam: fertig ? s : null };
}
const ZUSTAND = { hose: hoseZustand, tschigg: tschiggZustand, molotow: molotowZustand, schieber: schieberZustand };
const zustand = g => ZUSTAND[g.typ](g);

function zuegeSetzen(g, zuege) {
  const neu = { ...g, zuege }, st = zustand(neu);
  const upd = { zuege, status: st.fertig ? 'fertig' : 'laeuft', geaendert: Date.now() };
  if (st.fertig) { upd.ende = Date.now(); upd.ergebnis = { gewinner: st.gewinner, verlierer: st.verlierer }; }
  else { upd.ende = firebase.firestore.FieldValue.delete(); upd.ergebnis = firebase.firestore.FieldValue.delete(); }
  spielRef(g.id).update(upd).catch(fehler);
  if (st.fertig && g.status !== 'fertig') navigator.vibrate?.([30, 60, 30]);
}

/* ---------- Ansichten ---------- */
RV.games = function () {
  const laufen = (S.spiele || []).filter(g => g.status === 'laeuft'), fertig = (S.spiele || []).filter(g => g.status === 'fertig').slice(0, 12);
  const zeile = g => { const st = zustand(g);
    const txt = g.status === 'fertig' ? (st.verlierer.length ? 'Verloren: ' + st.verlierer.map(gName).join(', ') : 'Fertig') : g.spieler.map(gName).join(', ');
    return `<button class="g-zeile" data-a="g-oeffne" data-id="${g.id}"><b>${esc(G_TYP[g.typ].n)}</b><span>${esc(txt)}</span>${pfeil}</button>`; };
  return `<div class="wrap">${rKopf('Games')}
    <div class="abschnitt">Neues Spiel</div>
    <div class="g-wahl">${Object.entries(G_TYP).map(([k, t]) => `<button class="g-typ" data-a="g-neu" data-t="${k}"><b>${t.n}</b><span>${t.kurz}</span></button>`).join('')}</div>
    ${laufen.length ? `<div class="abschnitt">Läuft gerade</div>${laufen.map(zeile).join('')}` : ''}
    ${gamesRangInhalt() ? `<div class="abschnitt">Rangliste Games</div>${gamesRangInhalt()}` : ''}
    ${fertig.length ? `<div class="abschnitt">Gespielt</div>${fertig.map(zeile).join('')}` : ''}
  </div>`;
};
RV.spiel = function () {
  const g = spielVon(S.spielId);
  if (!g) { S.ansicht = 'games'; return RV.games(); }
  const st = zustand(g), T = G_TYP[g.typ];
  const inhalt = { hose: hoseHtml, tschigg: tschiggHtml, molotow: molotowHtml, schieber: schieberHtml }[g.typ](g, st);
  const ende = st.fertig ? `<div class="g-ende"><span class="ueber">Spiel fertig</span>
      ${st.verlierer.length ? `<b>${esc(st.verlierer.map(gName).join(' & '))} ${st.verlierer.length > 1 ? 'haben' : 'hat'} verloren</b>` : ''}
      ${st.gewinner.length ? `<span>Gewonnen: ${esc(st.gewinner.map(gName).join(' & '))}</span>` : ''}
      <button class="btn gelb" data-a="g-nochmals" data-id="${g.id}">Nochmals</button></div>` : '';
  return `<div class="wrap g-spiel g-${g.typ}">${rKopf(T.n, 'Games', 'games')}
    ${ende}${inhalt}
    <div class="g-unten">
      <button class="btn g-undo" data-a="g-undo" data-id="${g.id}" ${(g.zuege || []).length ? '' : 'disabled'}>Rückgängig</button>
      ${!st.fertig && (g.typ === 'molotow' || g.typ === 'schieber') ? `<button class="btn leise" data-a="g-beenden" data-id="${g.id}">Spiel jetzt beenden</button>` : ''}
      <button class="btn leise" data-a="g-einst" data-id="${g.id}">Einstellungen</button>
      <button class="btn leise warn" data-a="g-weg" data-id="${g.id}">Spiel löschen</button>
    </div></div>`;
};
const pips = (n, max) => `<span class="g-pips">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'voll' : ''}"></i>`).join('')}</span>`;
function hoseHtml(g, st) {
  return `<p class="r-grau g-regel">${g.einst.leben} Leben${g.einst.schwimmen ? ', der Erste ohne Leben darf schwimmen' : ''}. Antippen = Leben weg.</p>
  <div class="g-spieler">${g.spieler.map(p => { const raus = st.raus.includes(p), sw = st.schwimmt === p;
    return `<button class="g-p ${raus ? 'raus' : ''} ${sw ? 'schwimmt' : ''}" data-a="g-leben" data-id="${g.id}" data-p="${p}" ${raus || st.fertig ? 'disabled' : ''}>
      <b>${esc(gName(p))}</b>${raus ? '<span class="g-tag rot">verloren</span>' : sw ? '<span class="g-tag gelb">schwimmt</span>' : pips(Math.max(0, st.leben[p]), g.einst.leben)}</button>`; }).join('')}</div>`;
}
function tschiggHtml(g, st) {
  const ohne = g.einst.striche <= 1;
  return `<p class="r-grau g-regel">${g.einst.leben} Leben${ohne ? ', ohne Striche: wer zuerst keine Leben hat, verliert' : `, bei ${g.einst.striche} Strichen verloren`}. Runde ${st.runde}.</p>
  <div class="g-spieler">${g.spieler.map(p => { const raus = st.verlierer.includes(p);
    return `<button class="g-p ${raus ? 'raus' : ''}" data-a="g-leben" data-id="${g.id}" data-p="${p}" ${st.fertig ? 'disabled' : ''}>
    <b>${esc(gName(p))}</b>${!ohne ? `<span class="g-striche">${'|'.repeat(st.striche[p])}</span>` : ''}${raus ? '<span class="g-tag rot">verloren</span>' : pips(Math.max(0, st.leben[p]), g.einst.leben)}</button>`; }).join('')}</div>`;
}
function molotowHtml(g, st) {
  // Quer scrollt die Tabelle für sich: neueste Runden zeigen
  setTimeout(() => { const t = document.querySelector('.g-molotow>.g-tabelle'); if (t && t.scrollHeight > t.clientHeight) t.scrollTop = t.scrollHeight; }, 0);
  const ziel = g.einst.ziel, max = Math.max(...Object.values(st.tot)), min = Math.min(...Object.values(st.tot));
  return `<p class="r-grau g-regel">Punkte durch 10. Wer zuerst ${ziel} hat, verliert. Wenig ist gut. Handy quer drehen = grosse Tabelle.</p>
  <div class="g-tabelle" style="--n:${g.spieler.length}">
    <div class="g-th"><span>#</span>${g.spieler.map(p => `<span>${esc(gName(p))}</span>`).join('')}</div>
    ${st.runden.map((r, i) => `<div class="g-tr"><span>${i + 1}</span>${g.spieler.map(p => `<span>${r[p] ?? ''}</span>`).join('')}</div>`).join('')}
    <div class="g-tr g-tot"><span>Σ</span>${g.spieler.map(p => `<span class="${st.tot[p] === max && max > 0 ? 'heiss' : ''} ${st.tot[p] === min && st.runden.length ? 'kuehl' : ''}">${st.tot[p]}</span>`).join('')}</div>
    <div class="g-tr g-rest"><span></span>${g.spieler.map(p => `<span>${Math.max(0, ziel - st.tot[p])} bis ${ziel}</span>`).join('')}</div>
  </div>
  ${st.fertig ? '' : `<button class="btn gelb" data-a="g-runde" data-id="${g.id}">Runde eintragen</button>`}`;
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
function schieberHtml(g, st) {
  const tn = i => teamsVon(g)[i].map(gName).join(' & '), ziel = g.einst.ziel;
  const svg = `<svg class="g-tafel" viewBox="0 0 346 300" aria-label="Jasstafel"><g class="t-kreide">${tafelHalb(st.tot[0], tn(0), 0, 7 + st.runden.length, st.runden.map(x => x.r[0]))}<path class="t-mitte" d="M10 150 L336 150"/>${tafelHalb(st.tot[1], tn(1), 150, 31 + st.runden.length, st.runden.map(x => x.r[1]))}</g></svg>`;
  const letzte = st.runden.slice(-6).reverse().map(r => `<div class="g-sr"><span>${esc(TRUMPF.find(t => t[0] === r.trumpf)?.[1] || '')} ×${r.m}${r.match != null ? ' · Match' : ''}</span><b>${r.r[0]}</b><b>${r.r[1]}</b></div>`).join('');
  return `<div class="g-rahmen">${svg}</div>
  <div class="g-stand"><div><span>${esc(tn(0))}</span><b>${st.tot[0]}</b><small>noch ${Math.max(0, ziel - st.tot[0])}</small></div><div><span>${esc(tn(1))}</span><b>${st.tot[1]}</b><small>noch ${Math.max(0, ziel - st.tot[1])}</small></div></div>
  ${st.fertig ? '' : `<button class="btn gelb" data-a="g-runde" data-id="${g.id}">Runde eintragen</button>`}
  ${letzte ? `<div class="abschnitt">Letzte Runden</div><div class="g-sr g-sr-kopf"><span>Trumpf</span><b>${esc(teamsVon(g)[0].map(p => initialen(gName(p))).join('/'))}</b><b>${esc(teamsVon(g)[1].map(p => initialen(gName(p))).join('/'))}</b></div>${letzte}` : ''}`;
}

/* ---------- Neues Spiel ---------- */
let GN = null;
function neuSpielSheet(typ, vorlage) {
  const alle = personen().map(p => p.id);
  GN = { typ, spieler: vorlage?.spieler ? [...vorlage.spieler] : (typ === 'schieber' || typ === 'molotow' ? [] : [...alle]),
    einst: JSON.parse(JSON.stringify(vorlage?.einst || ls.get('pf_g_' + typ, null) || G_STD[typ])) };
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
  if (GN.typ === 'schieber') einst = schritt('ziel', e.ziel, 'Ziel', 500, 5000, 500) + TRUMPF.map(([k, t]) => schritt('f.' + k, e.f[k] + '×', t, 1, 7)).join('');
  const nr = id => GN.spieler.indexOf(id);
  const teamTxt = GN.typ === 'schieber' && GN.spieler.length === 4 ? `<p class="hinweis">Team 1: <b>${esc(gName(GN.spieler[0]))} & ${esc(gName(GN.spieler[1]))}</b> · Team 2: <b>${esc(gName(GN.spieler[2]))} & ${esc(gName(GN.spieler[3]))}</b></p>` : GN.typ === 'schieber' ? '<p class="hinweis">Vier antippen: die ersten zwei sind Team 1, die nächsten zwei Team 2.</p>' : '';
  const box = S.sheet && S.sheet.dataset.typ === 'gneu' ? S.sheet.querySelector('.sheet') : sheet('', { typ: 'gneu' });
  box.innerHTML = `${kopfS(T.n)}
    <span class="lab">Wer spielt mit?${GN.typ === 'molotow' || GN.typ === 'schieber' ? ' (Reihenfolge wie am Tisch)' : ''}</span>
    <div class="chips">${personen().map(p => `<button class="chip ${nr(p.id) >= 0 ? 'an' : ''}" data-a="g-wer" data-p="${p.id}">${nr(p.id) >= 0 && (GN.typ === 'schieber' || GN.typ === 'molotow') ? (nr(p.id) + 1) + ' · ' : ''}${esc(p.name)}</button>`).join('')}</div>
    ${teamTxt}
    <span class="lab">Einstellungen</span>${einst}
    <button class="btn gelb" data-a="${GN.bearbeite ? 'g-einstok' : 'g-start'}">${GN.bearbeite ? 'Übernehmen' : 'Los'}</button>`;
}
function spielStarten() {
  const T = G_TYP[GN.typ];
  if (GN.spieler.length < T.min) return toast(`Mindestens ${T.min} Spieler`);
  if (T.max && GN.spieler.length !== T.max) return toast(`Genau ${T.max} Spieler`);
  ls.set('pf_g_' + GN.typ, GN.einst);
  const doc = { typ: GN.typ, status: 'laeuft', start: Date.now(), spieler: GN.spieler, einst: GN.einst, zuege: [], von: ichId() };
  const ref = fb.db.collection(`${pfad()}/spiele`).doc();
  ref.set(doc).catch(fehler);
  S.spiele = [{ id: ref.id, ...doc }, ...(S.spiele || [])];
  schliesse(); S.spielId = ref.id; S.ansicht = 'spiel'; render(); scrollTo(0, 0);
}

/* ---------- Runde eintragen ---------- */
let GR = null;
function rundeSheet(g) {
  if (g.typ === 'molotow') GR = { g, modus: ls.get('pf_g_modus2', 'zehner'), det: Object.fromEntries(g.spieler.map(p => [p, { k: '', w: 0, h: 0, v: 0 }])) };
  else GR = { g, trumpf: null, team: 0, pkt: '', match: null, weis: [0, 0] };
  grZeichnen();
}
function molotowRechne() {
  // Leeres Feld = 0 Punkte. «Schon durch 10»: grössere Zahlen als 16 sind doch genaue Punkte
  const wert = p => { const t = GR.det[p].k; if (t === '') return 0; const v = zahl(t); return GR.modus === 'zehner' && v > 16 ? zehner(v) : v; };
  const k = p => GR.modus === 'genau' ? zehner(wert(p)) : wert(p);
  return { auto: null, k };
}
function grZeichnen() {
  const g = GR.g, box = S.sheet && S.sheet.dataset.typ === 'grunde' ? S.sheet.querySelector('.sheet') : sheet('', { typ: 'grunde' });
  const fokus = document.activeElement?.id, pos = document.activeElement?.selectionStart;
  if (g.typ === 'molotow') {
    const { auto, k } = molotowRechne(), wz = w => GR.modus === 'zehner' ? w / 10 : w;
    box.innerHTML = `${kopfS('Runde ' + (molotowZustand(g).runden.length + 1))}
      <div class="seg"><button class="${GR.modus === 'genau' ? 'an' : ''}" data-a="g-modus" data-m="genau">Genaue Punkte</button><button class="${GR.modus === 'zehner' ? 'an' : ''}" data-a="g-modus" data-m="zehner">Schon durch 10</button></div>
      <p class="hinweis">${GR.modus === 'genau' ? 'Z. B. 43 → 4. Leer = 0 Punkte. Weis von der Hand zählt minus.' : 'Z. B. 4 für 43 Punkte. Weis auch in Zehnern (Stöck = 2), von der Hand minus. Leer = 0 Punkte.'}</p>
      ${g.spieler.map(p => { const d = GR.det[p], tot = k(p) + Math.round(d.w / 10) - Math.round(d.h / 10) + d.v;
        return `<div class="g-ein">
          <div class="g-ein-kopf"><b>${esc(gName(p))}</b><span class="g-ein-tot" id="gt-${p}">${tot < 0 ? '−' : '+'}${Math.abs(tot)}</span></div>
          <div class="g-ein-zeile"><input class="feld" id="gm-${p}" inputmode="numeric" placeholder="0" value="${esc(d.k)}" data-p="${p}">
            <button class="chip ${d.v ? 'an' : ''}" data-a="g-vorg" data-p="${p}">Vorgworfe${d.v ? ' +' + d.v : ''}</button>${d.v ? `<button class="g-null" data-a="g-vorg0" data-p="${p}" aria-label="Vorgworfe zurück">×</button>` : ''}</div>
          <div class="g-weis"><span>Tischweis / Stöck · plus${d.w ? ` <b>+${wz(d.w)}</b> <button data-a="g-weis0" data-p="${p}">×</button>` : ''}</span>
            ${WEIS.map(w => `<button data-a="g-weis" data-p="${p}" data-w="${w}">+${wz(w)}</button>`).join('')}<button data-a="g-weis" data-p="${p}" data-w="20">Stöck</button></div>
          <div class="g-weis g-hand"><span>Weis von der Hand · minus${d.h ? ` <b>−${wz(d.h)}</b> <button data-a="g-hand0" data-p="${p}">×</button>` : ''}</span>
            ${WEIS.map(w => `<button data-a="g-hand" data-p="${p}" data-w="${w}">−${wz(w)}</button>`).join('')}</div>
        </div>`; }).join('')}
      <button class="btn gelb" data-a="g-rundeok">Runde speichern</button>`;
  } else {
    const f = g.einst.f, tn = i => teamsVon(g)[i].map(gName).join(' & ');
    const pk = GR.match != null ? [GR.match === 0 ? 257 : 0, GR.match === 1 ? 257 : 0] : (() => { const v = Math.min(157, zahl(GR.pkt)); return GR.pkt === '' ? [null, null] : GR.team === 0 ? [v, 157 - v] : [157 - v, v]; })();
    const m = GR.trumpf ? f[GR.trumpf] : 1;
    const vor = i => pk[i] == null ? '–' : ((pk[i] + GR.weis[i]) * m);
    box.innerHTML = `${kopfS('Runde eintragen')}
      <span class="lab">Trumpf</span>
      <div class="chips g-trumpf">${TRUMPF.map(([k, t]) => `<button class="chip ${GR.trumpf === k ? 'an' : ''}" data-a="g-trumpf" data-t="${k}">${t} ×${f[k]}</button>`).join('')}</div>
      <span class="lab">Punkte von</span>
      <div class="seg"><button class="${GR.team === 0 ? 'an' : ''}" data-a="g-team" data-t="0">${esc(tn(0))}</button><button class="${GR.team === 1 ? 'an' : ''}" data-a="g-team" data-t="1">${esc(tn(1))}</button></div>
      <div class="reihe"><input class="feld" id="gs-pkt" inputmode="numeric" placeholder="0–157" value="${esc(GR.pkt)}" ${GR.match != null ? 'disabled' : ''}><button class="chip ${GR.match != null ? 'an' : ''}" data-a="g-match">Match</button></div>
      <p class="hinweis">Das andere Team bekommt automatisch den Rest auf 157. Match = 257.</p>
      ${[0, 1].map(i => `<div class="g-weis"><span>Weis / Stöck ${esc(tn(i))}${GR.weis[i] ? ` <b>${GR.weis[i]}</b> <button data-a="g-sweis0" data-i="${i}">×</button>` : ''}</span>
        ${WEIS.map(w => `<button data-a="g-sweis" data-i="${i}" data-w="${w}">+${w}</button>`).join('')}<button data-a="g-sweis" data-i="${i}" data-w="20">Stöck</button></div>`).join('')}
      <div class="g-vorschau"><div><span>${esc(tn(0))}</span><b id="gs-v0">${vor(0)}</b></div><div><span>${esc(tn(1))}</span><b id="gs-v1">${vor(1)}</b></div></div>
      <button class="btn gelb" data-a="g-rundeok">Runde speichern</button>`;
  }
  if (fokus) { const el = document.getElementById(fokus); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} } }
}
function grTeil() {
  const g = GR.g;
  if (g.typ === 'molotow') {
    const { auto, k } = molotowRechne();
    for (const p of g.spieler) {
      const d = GR.det[p], inp = $('#gm-' + p), t = $('#gt-' + p);
      if (inp) inp.placeholder = '0';
      if (t) { const n = k(p) + Math.round(d.w / 10) - Math.round(d.h / 10) + d.v; t.textContent = (n < 0 ? '−' : '+') + Math.abs(n); }
    }
  } else {
    const m = GR.trumpf ? g.einst.f[GR.trumpf] : 1, v = Math.min(157, zahl(GR.pkt));
    const pk = GR.pkt === '' ? [null, null] : GR.team === 0 ? [v, 157 - v] : [157 - v, v];
    [0, 1].forEach(i => { const b = $('#gs-v' + i); if (b) b.textContent = pk[i] == null ? '–' : (pk[i] + GR.weis[i]) * m; });
  }
}
function rundeSpeichern() {
  const g = spielVon(GR.g.id) || GR.g;
  if (g.typ === 'molotow') {
    const { auto, k } = molotowRechne();
    const det = {}; g.spieler.forEach(p => { det[p] = { k: k(p), w: GR.det[p].w, h: GR.det[p].h, v: GR.det[p].v }; });
    ls.set('pf_g_modus2', GR.modus);
    zuegeSetzen(g, [...(g.zuege || []), { det, zeit: Date.now() }]);
  } else {
    if (!GR.trumpf) return toast('Welcher Trumpf?');
    let pkt;
    if (GR.match != null) pkt = [GR.match === 0 ? 257 : 0, GR.match === 1 ? 257 : 0];
    else { if (GR.pkt === '') return toast('Wie viele Punkte?'); const v = Math.min(157, Math.max(0, Math.round(zahl(GR.pkt)))); pkt = GR.team === 0 ? [v, 157 - v] : [157 - v, v]; }
    zuegeSetzen(g, [...(g.zuege || []), { trumpf: GR.trumpf, pkt, weis: GR.weis, match: GR.match, zeit: Date.now() }]);
  }
  schliesse(); GR = null;
}
document.addEventListener('input', e => {
  if (!GR) return;
  if (e.target.id?.startsWith('gm-')) { GR.det[e.target.dataset.p].k = e.target.value.replace(/[^0-9]/g, ''); grTeil(); }
  if (e.target.id === 'gs-pkt') { GR.pkt = e.target.value.replace(/[^0-9]/g, ''); grTeil(); }
});

/* ---------- Rangliste ---------- */
function gamesRangInhalt() {
  const fertig = (S.spiele || []).filter(g => g.status === 'fertig' && g.ergebnis);
  if (!fertig.length) return '';
  const p = {};
  const an = (id, k, typ) => { p[id] = p[id] || { s: 0, n: 0, t: {} }; p[id][k]++; const t = p[id].t[typ] = p[id].t[typ] || { s: 0, n: 0 }; t[k]++; };
  for (const g of fertig) { (g.ergebnis.gewinner || []).forEach(id => an(id, 's', g.typ)); (g.ergebnis.verlierer || []).forEach(id => an(id, 'n', g.typ)); }
  return Object.entries(p).sort((a, b) => (b[1].s - b[1].n) - (a[1].s - a[1].n) || b[1].s - a[1].s).map(([id, v], i) => `<div class="rang"><span class="rn">${i + 1}</span><span class="rname">${esc(gName(id))}</span><span class="rwert">${v.s}:${v.n}</span>
    <span class="rdetail">${Object.entries(v.t).map(([t, x]) => `${G_TYP[t].n} ${x.s} gewonnen, ${x.n} verloren`).join(' · ')}</span></div>`).join('') + '<p class="r-grau">Gewonnen : verloren. Bei Hose abe und Tschigg zählt nur, wer verliert.</p>';
}
window.gamesRang = () => { const i = gamesRangInhalt(); return i ? klapp('games', 'Games', `${(S.spiele || []).filter(g => g.status === 'fertig').length} Spiele`, i) : ''; };

/* Gedrückt halten auf einem Spiel in der Liste: löschen (mit Rückgängig) */
window.gSpielLoeschFrage = function (id) {
  const g = spielVon(id); if (!g) return;
  const st = zustand(g), wer = g.spieler.map(gName).join(', ');
  sheet(`${kopfS('Spiel löschen?')}
    <div class="loesch-was"><b>${esc(G_TYP[g.typ].n)}</b><span>${esc(wer)}${g.status === 'fertig' ? ' · zählt dann nicht mehr in der Rangliste' : ` · ${(g.zuege || []).length} Schritte gespielt`}</span></div>
    <button class="btn warn" data-a="g-wegja" data-id="${id}">Löschen</button>
    <button class="btn leise" data-a="zu" style="margin-top:6px">Abbrechen</button>`, { typ: 'loesch' });
};

/* ---------- Klicks ---------- */
window.gamesKlick = function (a, el) {
  const g = el.dataset.id ? spielVon(el.dataset.id) : null;
  switch (a) {
    case 'g-neu': neuSpielSheet(el.dataset.t); return true;
    case 'g-oeffne': S.spielId = el.dataset.id; S.ansicht = 'spiel'; render(); scrollTo(0, 0); return true;
    case 'g-wer': { if (GN.bearbeite) return toast('Mitspieler bei «Nochmals» neu wählen'), true; const p = el.dataset.p, i = GN.spieler.indexOf(p); if (i >= 0) GN.spieler.splice(i, 1); else GN.spieler.push(p); gnZeichnen(); return true; }
    case 'g-st': { const k = el.dataset.k, d = +el.dataset.d, min = +el.dataset.min, max = +el.dataset.max;
      if (k.startsWith('f.')) { const t = k.slice(2); GN.einst.f[t] = Math.min(max, Math.max(min, GN.einst.f[t] + d)); }
      else GN.einst[k] = Math.min(max, Math.max(min, GN.einst[k] + d));
      gnZeichnen(); return true; }
    case 'g-sw': GN.einst[el.dataset.k] = !GN.einst[el.dataset.k]; gnZeichnen(); return true;
    case 'g-start': spielStarten(); return true;
    case 'g-leben': if (g) { zuegeSetzen(g, [...(g.zuege || []), { p: el.dataset.p, zeit: Date.now() }]); navigator.vibrate?.(12); } return true;
    case 'g-undo': if (g && g.zuege?.length) { zuegeSetzen(g, g.zuege.slice(0, -1)); toast('Letzter Schritt rückgängig'); } return true;
    case 'g-beenden': if (g && confirm('Spiel jetzt beenden und werten?')) zuegeSetzen(g, [...(g.zuege || []), { ende: true, zeit: Date.now() }]); return true;
    case 'g-nochmals': if (g) neuSpielSheet(g.typ, g); return true;
    case 'g-einst': if (g) { GN = { typ: g.typ, spieler: [...g.spieler], einst: JSON.parse(JSON.stringify(g.einst)), bearbeite: g.id }; gnZeichnen(); } return true;
    case 'g-einstok': { const alt = spielVon(GN.bearbeite); if (alt) { const upd = { ...alt, einst: GN.einst }; spielRef(alt.id).update({ einst: GN.einst }).then(() => zuegeSetzen(upd, alt.zuege || [])).catch(fehler); } schliesse(); return true; }
    case 'g-weg': if (g && confirm('Spiel löschen? Es zählt dann nicht mehr in der Rangliste.')) { spielRef(g.id).delete().catch(fehler); S.ansicht = 'games'; render(); } return true;
    case 'g-wegja': { schliesse(); if (!g) return true; const { id: _, ...daten } = g, ref = spielRef(g.id);
      ref.delete().catch(fehler);
      toast('Spiel gelöscht', [['Rückgängig', () => { ref.set(daten).catch(fehler); toast('Wiederhergestellt'); }]]); return true; }
    case 'g-runde': if (g) rundeSheet(g); return true;
    case 'g-modus': GR.modus = el.dataset.m; grZeichnen(); return true;
    case 'g-vorg': GR.det[el.dataset.p].v++; grZeichnen(); return true;
    case 'g-weis': GR.det[el.dataset.p].w += +el.dataset.w; grZeichnen(); return true;
    case 'g-weis0': GR.det[el.dataset.p].w = 0; grZeichnen(); return true;
    case 'g-hand': GR.det[el.dataset.p].h += +el.dataset.w; grZeichnen(); return true;
    case 'g-hand0': GR.det[el.dataset.p].h = 0; grZeichnen(); return true;
    case 'g-vorg0': GR.det[el.dataset.p].v = 0; grZeichnen(); return true;
    case 'g-trumpf': GR.trumpf = el.dataset.t; grZeichnen(); return true;
    case 'g-team': GR.team = +el.dataset.t; if (GR.match != null) GR.match = GR.team; grZeichnen(); return true;
    case 'g-match': GR.match = GR.match != null ? null : GR.team; grZeichnen(); return true;
    case 'g-sweis': GR.weis[+el.dataset.i] += +el.dataset.w; grZeichnen(); return true;
    case 'g-sweis0': GR.weis[+el.dataset.i] = 0; grZeichnen(); return true;
    case 'g-rundeok': rundeSpeichern(); return true;
  }
  return false;
};
