// Reise-Kacheln: Übersicht, Flug, Unterkunft, Aktivitäten, Wo ist, Stadt-Infos.
// Läuft im selben globalen Bereich wie index.html (S, fb, esc, sheet, render …), Aufruf erst zur Laufzeit.
// Persönliche Reisedaten (Namen, Buchungscodes, Adresse) stehen nur in Firestore (info.reise), nie im Repo.

window.RV = window.RV || {};
const RD = () => S.info?.reise || null;
const zwei = n => String(n).padStart(2, '0');
const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const datumKurz = d => `${WT[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`;
const zeitKurz = d => `${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
const initialen = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
function wieLange(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return 'gerade eben';
  if (m < 60) return `vor ${m} Min.`;
  const h = Math.round(m / 60);
  return h < 24 ? `vor ${h} Std.` : `vor ${Math.round(h / 24)} Tg.`;
}
function bis(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} Min.`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} Std. ${m % 60 ? (m % 60) + ' Min.' : ''}`.trim();
  return `${Math.ceil(m / 1440)} Tagen`;
}
function rKopf(titel, unter, zurueck = 'start') {
  return `<header class="r-kopf"><button class="zur" data-a="ansicht" data-v="${zurueck}"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>${esc(unter || S.info.name)}</button>${titel ? `<h1 class="r-h1">${esc(titel)}</h1>` : ''}</header>`;
}
const pfeil = '<svg class="r-pfeil" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';

/* ---------- Live-Daten ---------- */
function reiseOeffne(code) {
  S.akt = []; S.orte = []; S.spiele = [];
  K.marker = {};
  if (!code || !fb.db) return;
  const p = pfad(code);
  fb.unsub.push(fb.db.collection(`${p}/aktivitaeten`).onSnapshot(q => {
    S.akt = q.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.wann || '9').localeCompare(String(b.wann || '9')));
    render();
  }, () => {}));
  fb.unsub.push(fb.db.collection(`${p}/standorte`).onSnapshot(q => {
    S.orte = q.docs.map(d => ({ id: d.id, ...d.data() }));
    if (S.ansicht === 'woist' && K.map) { karteAktualisieren(); listeAktualisieren(); } else render();
  }, () => {}));
  fb.unsub.push(fb.db.collection(`${p}/spiele`).onSnapshot(q => {
    S.spiele = q.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.start || 0) - (a.start || 0));
    render();
  }, () => {}));
  if (ls.get('pf_teile_' + code, false)) standortStart();
}

/* ---------- Übersicht ---------- */
const stadtVon = () => RD()?.stadt || (landVon() === 'PL' && /krak/i.test(S.info?.name || '') ? 'krakau' : null);
function osmKachel(lat, lng, z = 15) {
  const n = 2 ** z, r = lat * Math.PI / 180;
  const x = Math.floor((lng + 180) / 360 * n), y = Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n);
  return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}
function flugStatus() {
  const f = RD()?.flug || [];
  if (!f.length) return null;
  const jetzt = Date.now(), h = RD().checkinStunden || 23;
  for (const x of f) {
    const ab = new Date(x.ab).getTime(), ci = ab - h * 3600e3;
    if (jetzt < ci) return { x, txt: `Check-in in ${bis(ci - jetzt)}`, sub: `${x.von} → ${x.nach} · ${datumKurz(new Date(x.ab))}` };
    if (jetzt < ab) return { x, txt: 'Check-in offen', sub: `${x.nr} · Abflug ${zeitKurz(new Date(x.ab))}`, offen: true };
  }
  return { x: f[f.length - 1], txt: 'Gelandet', sub: 'Alle Flüge vorbei' };
}
function finanzSub() {
  const id = ichId();
  let total = 0; for (const e of S.ein) total += e.betrag || 0;
  const v = id ? r2(saldi()[id] || 0) : 0;
  const s = !id ? '' : v > 0.009 ? `Du bekommst ${geld(v)}` : v < -0.009 ? `Du schuldest ${geld(-v)}` : 'Du bist quitt';
  return { total, s };
}
const WTL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const tagSchl = d => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
const uhrAus = (txt, d) => { const m = String(txt || '').match(/(\d{1,2})[:.](\d{2})/); if (!m) return null; const x = new Date(d); x.setHours(+m[1], +m[2], 0, 0); return x; };
// Reiseablauf: Flüge, Ein-/Auschecken und Programmpunkte nach Tag
function ablauf() {
  const rd = RD() || {}, f = rd.flug || [], u = rd.unterkunft, h = rd.checkinStunden || 23, ich = ichId(), ci = S.info.checkin || {}, p = [];
  f.forEach(x => {
    const ab = new Date(x.ab), cio = ab.getTime() - h * 3600e3, jetzt = Date.now(), drin = ich && ci[x.nr]?.[ich];
    const sub = drin ? 'Du bist eingecheckt' : jetzt < cio ? `Online-Check-in ab ${datumKurz(new Date(cio))} ${zeitKurz(new Date(cio))}` : jetzt < ab.getTime() ? 'Online-Check-in ist offen' : '';
    p.push({ d: ab, titel: `Flug ${x.nr} nach ${x.nachOrt || x.nach}`, sub, v: 'flug', heiss: !drin && jetzt >= cio && jetzt < ab.getTime() });
  });
  if (u && f.length) {
    const ein = uhrAus(u.checkin, new Date(f[0].an)), aus = uhrAus(u.checkout, new Date(f[f.length - 1].ab));
    const wo = (u.kurz || u.name || '').split(' · ')[0];
    if (ein) p.push({ d: ein, titel: `Einchecken ${u.typ || 'Unterkunft'}`, sub: wo, v: 'unterkunft' });
    if (aus) p.push({ d: aus, titel: 'Auschecken', sub: 'Gepäck mitnehmen', v: 'unterkunft' });
  }
  const ohne = [];
  for (const a of S.akt || []) {
    const st = a.status === 'gebucht' ? `gebucht${a.tickets ? ` · ${a.tickets} Ticket${a.tickets > 1 ? 's' : ''}` : ''}` : a.status === 'geplant' ? 'noch nicht gebucht' : 'Idee';
    const x = { titel: a.titel, sub: [a.ort, st].filter(Boolean).join(' · '), akt: a.id, mitZeit: (a.wann || '').length > 10 };
    if (a.wann) { x.d = new Date(a.wann.length > 10 ? a.wann : a.wann + 'T12:00'); p.push(x); } else ohne.push(x);
  }
  p.sort((a, b) => a.d - b.d);
  return { p, ohne };
}
function zeileAblauf(x, naechst) {
  const attr = x.akt ? `data-a="rv-akt" data-id="${x.akt}"` : `data-a="ansicht" data-v="${x.v}"`;
  const zeit = x.d && (x.akt ? x.mitZeit : true) ? zeitKurz(x.d) : '';
  return `<button class="b-zeile ${naechst ? 'naechst' : ''} ${x.heiss ? 'heiss' : ''}" ${attr}><span class="b-zeit">${zeit}</span><span class="b-was"><b>${esc(x.titel)}</b>${x.sub ? `<span>${esc(x.sub)}</span>` : ''}</span></button>`;
}
RV.start = function () {
  const rd = RD(), fin = finanzSub(), stadt = stadtVon(), f = rd?.flug || [];
  const offenS = (S.spiele || []).filter(g => g.status === 'laeuft').length;
  const von = f[0] ? new Date(f[0].ab) : null, bisD = f.length ? new Date(f[f.length - 1].an) : null;
  const zeitraum = von ? `${WT[von.getDay()]} ${von.getDate()}.${von.getMonth() === bisD.getMonth() ? '' : ' ' + MON[von.getMonth()]} – ${WT[bisD.getDay()]} ${bisD.getDate()}. ${MON[bisD.getMonth()]}` : '';
  const id = ichId(), v = id ? r2(saldi()[id] || 0) : 0;
  const saldo = !id || Math.abs(v) < 0.01 ? ['Finanzen', `${wg()} ${geld(fin.total)} total`] : v > 0 ? ['Du bekommst', `${wg()} ${geld(v)}`] : ['Du schuldest', `${wg()} ${geld(-v)}`];
  const { p, ohne } = ablauf(), jetzt = Date.now();
  const naechstI = p.findIndex(x => x.d.getTime() > jetzt - 2 * 3600e3);
  let tage = '', letzt = '';
  p.forEach((x, i) => {
    const k = tagSchl(x.d);
    if (k !== letzt) { tage += `<h2 class="b-tag ${x.d < new Date(new Date().toDateString()) ? 'vorbei' : ''}">${WTL[x.d.getDay()]} ${x.d.getDate()}.${x.d.getMonth() + 1}.</h2>`; letzt = k; }
    tage += zeileAblauf(x, i === naechstI);
  });
  if (ohne.length) tage += `<h2 class="b-tag">Noch ohne Datum</h2>${ohne.map(x => zeileAblauf(x)).join('')}`;
  const zeile = (v2, t, s) => `<button class="b-zeile" data-a="ansicht" data-v="${v2}"><span class="b-was"><b>${t}</b>${s ? `<span>${esc(s)}</span>` : ''}</span></button>`;
  return `<div class="wrap b-start ${istZu() ? 'zu' : ''}">${kopfHtml()}
    <p class="b-sub">${esc([zeitraum, personen().length + ' Personen'].filter(Boolean).join(' · '))}</p>
    <button class="b-saldo" data-a="ansicht" data-v="bar"><span>${saldo[0]}</span><b>${esc(saldo[1])}</b></button>
    <div class="b-knoepfe ${stadt && STADT[stadt] ? '' : 'zwei'}"><button data-a="ansicht" data-v="woist">Karte</button><button data-a="ansicht" data-v="games">Games${offenS ? ` <i>${offenS}</i>` : ''}</button>${stadt && STADT[stadt] ? '<button data-a="ansicht" data-v="infos">Infos</button>' : ''}</div>
    ${tage || `<div class="b-leer">${zeile('flug', 'Flug', 'Noch keine Flugdaten')}${zeile('unterkunft', 'Unterkunft', 'Noch leer')}</div>`}
    <div class="b-unten"><button data-a="rv-aktneu">+ Programmpunkt</button>${tage ? '<button data-a="ansicht" data-v="akt">Ganzes Programm</button>' : ''}</div>
  </div>`;
};

// Aufklapp-Abschnitt: Titel, rechts eine kurze Vorschau, Inhalt erst beim Antippen
const klappR = (titel, vorschau, inhalt, offen) => inhalt ? `<details class="r-klapp" ${offen ? 'open' : ''}><summary><b>${esc(titel)}</b><span>${esc(vorschau || '')}</span></summary><div class="r-klapp-in">${inhalt}</div></details>` : '';
const absaetze = a => (a || []).map(x => `<p>${esc(x)}</p>`).join('');

/* ---------- Flug ---------- */
RV.flug = function () {
  const rd = RD(), f = rd?.flug || [];
  if (!f.length) return `<div class="wrap">${rKopf('Flug')}<p class="text r-leer">Noch keine Flugdaten. Im Trip-Menü unter «Reisedaten» eintragen.</p></div>`;
  const h = rd.checkinStunden || 23, ich = ichId(), ci = S.info.checkin || {}, jetzt = Date.now();
  const fl = f.map((x, i) => {
    const ab = new Date(x.ab), an = new Date(x.an), cio = new Date(ab.getTime() - h * 3600e3);
    const dauer = Math.round((an - ab) / 60000), wer = Object.keys(ci[x.nr] || {}).filter(k => ci[x.nr][k]);
    const ichDrin = ich && ci[x.nr]?.[ich], offen = jetzt >= cio.getTime() && jetzt < ab.getTime();
    return `<section class="f-block">
      <h2 class="f-tag">${esc(x.richtung || (i ? 'Rückflug' : 'Hinflug'))} · ${esc(WTL[ab.getDay()])} ${ab.getDate()}.${ab.getMonth() + 1}.</h2>
      <div class="f-strecke"><div><b>${esc(zeitKurz(ab))}</b><span>${esc(x.vonOrt || x.von)} ${esc(x.von)}</span></div>
        <div class="f-dauer">${Math.floor(dauer / 60)} h ${zwei(dauer % 60)}</div>
        <div class="rechts"><b>${esc(zeitKurz(an))}</b><span>${esc(x.nachOrt || x.nach)} ${esc(x.nach)}</span></div></div>
      <p class="r-grau">${esc([x.nr, x.op, x.typ].filter(Boolean).join(' · '))}</p>
      <div class="f-ci ${offen && !ichDrin ? 'heiss' : ''}"><div><small>Online-Check-in</small><b>${offen ? 'jetzt offen' : jetzt >= ab.getTime() ? 'vorbei' : `ab ${esc(datumKurz(cio))} ${esc(zeitKurz(cio))}`}</b><small>${wer.length} von ${personen().length} eingecheckt</small></div>
        ${ich ? `<button class="chip ${ichDrin ? 'an' : ''}" data-a="rv-checkin" data-nr="${esc(x.nr)}">${ichDrin ? '✓ Eingecheckt' : 'Ich bin eingecheckt'}</button>` : ''}</div>
    </section>`;
  }).join('');
  const buch = (rd.buchungen || []).map(b => `<p><b class="r-code">${esc(b.code)}</b> ${(b.namen || []).map(esc).join(', ')}</p>`).join('');
  return `<div class="wrap">${rKopf('Flug')}${fl}
    <div class="r-klappen">
      ${klappR('Gepäck', rd.gepaeck?.[0] || '', (rd.tarif ? `<p class="r-grau">Tarif ${esc(rd.tarif)}</p>` : '') + absaetze(rd.gepaeck), true)}
      ${klappR('Buchungen', (rd.buchungen || []).map(b => b.code).join(', '), buch)}
      ${klappR('Gut zu wissen', rd.flugHinweise?.[0] || '', absaetze(rd.flugHinweise))}
    </div>
    ${(rd.flugLinks || []).map(l => `<a class="btn" href="${esc(l.u)}" target="_blank" rel="noopener">${esc(l.t)}</a>`).join('')}
  </div>`;
};

/* ---------- Unterkunft ---------- */
RV.unterkunft = function () {
  const u = RD()?.unterkunft;
  if (!u) return `<div class="wrap">${rKopf('Unterkunft')}<p class="text r-leer">Noch keine Unterkunft. Im Trip-Menü unter «Reisedaten» eintragen.</p></div>`;
  const n = (u.fotos || []).length;
  const fotos = (u.fotos || []).map(f => `<img src="${esc(f)}" alt="" loading="lazy" referrerpolicy="no-referrer">`).join('');
  const maps = u.lat ? `https://www.google.com/maps/search/?api=1&query=${u.lat},${u.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(u.adresse || '')}`;
  const adr = String(u.adresse || '').split(/,\s*/);
  const buchung = [u.code ? `<p>Bestätigungscode <b class="r-code">${esc(u.code)}</b></p>` : '', u.gebuchtVon ? `<p>Gebucht von ${esc(u.gebuchtVon)}</p>` : '', u.link ? `<p><a href="${esc(u.link)}" target="_blank" rel="noopener">Inserat ansehen ›</a></p>` : ''].join('');
  return `<div class="wrap">${rKopf('')}
    ${fotos ? `<div class="u-fotos"><div class="u-band" onscroll="this.nextElementSibling.textContent=Math.round(this.scrollLeft/this.clientWidth)+1+' / ${n}'">${fotos}</div><span>1 / ${n}</span></div>` : ''}
    <h1 class="r-h1">${esc(u.titel || (String(u.name || '').length > 30 ? (u.kurz || '').split(' · ')[0] || u.typ : u.name) || 'Unterkunft')}</h1>
    <p class="r-grau">${esc([u.typ, String(u.host || '').replace(/\s*\(.*\)/, '')].filter(Boolean).join(' · '))}</p>
    <div class="u-fakten"><div><small>Check-in</small><b>${esc(u.checkin || '–')}</b></div><div><small>Check-out</small><b>${esc(u.checkout || '–')}</b></div></div>
    <div class="u-adr"><button data-a="rv-kopiere" data-t="${esc(u.adresse || '')}">${adr.map(esc).join('<br>')}</button><a href="${maps}" target="_blank" rel="noopener">Karte ›</a></div>
    <div class="r-klappen">
      ${klappR('Wichtig zu wissen', '', absaetze(u.infos), true)}
      ${klappR('Schlafen', u.zimmer?.[0] || '', absaetze(u.zimmer))}
      ${klappR('Hausregeln', u.regeln?.[0] || '', absaetze(u.regeln))}
      ${klappR('Buchung', u.code || '', buchung)}
    </div>
  </div>`;
};

/* ---------- Aktivitäten ---------- */
const AKT_STATUS = { idee: 'Idee', geplant: 'Geplant', gebucht: 'Gebucht' };
RV.akt = function () {
  const akt = S.akt || [];
  const zeilen = akt.map(a => {
    const d = a.wann ? new Date(a.wann.length > 10 ? a.wann : a.wann + 'T12:00') : null;
    const st = a.status === 'gebucht' ? `gebucht${a.tickets ? ` · ${a.tickets} Ticket${a.tickets > 1 ? 's' : ''}` : ''}` : a.status === 'geplant' ? 'noch nicht gebucht' : 'Idee';
    return `<button class="b-zeile" data-a="rv-akt" data-id="${a.id}"><span class="b-zeit">${d ? `${WT[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.${a.wann.length > 10 ? '<br>' + zeitKurz(d) : ''}` : '–'}</span>
      <span class="b-was"><b>${esc(a.titel)}</b><span>${esc([a.ort, st].filter(Boolean).join(' · '))}</span></span></button>`;
  }).join('');
  return `<div class="wrap">${rKopf('Programm')}
    <div class="r-liste-z">${zeilen || '<p class="text r-leer">Noch nichts geplant.</p>'}</div>
    <button class="btn gelb" data-a="rv-aktneu">Programmpunkt eintragen</button></div>`;
};
function aktForm(a) {
  a = a || {};
  const tag = a.wann ? a.wann.slice(0, 10) : (RD()?.flug?.[0]?.ab || '').slice(0, 10);
  const zeit = a.wann && a.wann.length > 10 ? a.wann.slice(11, 16) : '';
  sheet(`${kopfS(a.id ? 'Programmpunkt' : 'Neuer Programmpunkt')}
    <span class="lab">Was</span><input class="feld" id="ak-titel" value="${esc(a.titel || '')}" placeholder="z. B. Salzmine Wieliczka" autocomplete="off">
    <div class="reihe r-zwei"><div><span class="lab">Tag</span><input class="feld" type="date" id="ak-tag" value="${esc(tag)}"></div><div><span class="lab">Zeit</span><input class="feld" type="time" id="ak-zeit" value="${esc(zeit)}"></div></div>
    <span class="lab">Wo / Treffpunkt</span><input class="feld" id="ak-ort" value="${esc(a.ort || '')}" autocomplete="off">
    <span class="lab">Notiz</span><textarea class="feld" id="ak-notiz" rows="4">${esc(a.notiz || '')}</textarea>
    <span class="lab">Stand</span><div class="chips" id="ak-status">${Object.entries(AKT_STATUS).map(([k, t]) => `<button class="chip ${(a.status || 'idee') === k ? 'an' : ''}" data-a="rv-akstatus" data-s="${k}">${t}</button>`).join('')}</div>
    ${a.id ? `<span class="lab">Tickets</span><div id="ak-tickets" class="r-tickets"><p class="r-grau">Tickets werden geladen …</p></div>
      <button class="btn" data-a="rv-ticketneu" data-id="${a.id}">Ticket hinzufügen (Foto oder PDF)</button>` : ''}
    <button class="btn gelb" data-a="rv-aksave" data-id="${a.id || ''}">Speichern</button>
    ${a.id ? `<button class="btn leise warn" data-a="rv-akweg" data-id="${a.id}">Programmpunkt löschen</button>` : ''}`);
  if (a.id) ticketsLaden(a.id);
}
async function ticketsLaden(id) {
  const box = $('#ak-tickets'); if (!box) return;
  try {
    const q = await fb.db.collection(`${pfad()}/tickets`).where('akt', '==', id).get();
    const t = q.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.zeit - b.zeit);
    if (!$('#ak-tickets')) return;
    box.innerHTML = t.length ? t.map(x => `<div class="r-ticket"><button data-a="rv-ticketzeig" data-id="${x.id}">${x.typ === 'pdf' ? 'PDF' : 'Bild'} · ${esc(x.name || 'Ticket')}</button><button class="r-weg" data-a="rv-ticketweg" data-id="${x.id}" data-akt="${id}" aria-label="Löschen">×</button></div>`).join('') : '<p class="r-grau">Noch keine Tickets.</p>';
    T_CACHE = Object.fromEntries(t.map(x => [x.id, x]));
  } catch (e) { box.innerHTML = '<p class="r-grau">Tickets nicht ladbar (Netz?).</p>'; }
}
let T_CACHE = {};
function aktSpeichern(id) {
  const titel = $('#ak-titel').value.trim(); if (!titel) return toast('Bitte sagen, was es ist');
  const tag = $('#ak-tag').value, zeit = $('#ak-zeit').value;
  const doc = { titel, wann: tag ? (zeit ? `${tag}T${zeit}` : tag) : '', ort: $('#ak-ort').value.trim(), notiz: $('#ak-notiz').value.trim(),
    status: $('#ak-status .chip.an')?.dataset.s || 'idee', geaendert: Date.now(), von: ichId() };
  const col = fb.db.collection(`${pfad()}/aktivitaeten`);
  (id ? col.doc(id).set(doc, { merge: true }) : col.add({ ...doc, erstellt: Date.now() })).catch(fehler);
  schliesse(); toast('Gespeichert');
}
function ticketWaehlen(aktId) {
  let inp = $('#t-datei');
  if (!inp) { inp = document.createElement('input'); inp.type = 'file'; inp.id = 't-datei'; inp.hidden = true; inp.accept = 'image/*,application/pdf'; document.body.appendChild(inp); }
  inp.onchange = async () => {
    const d = inp.files[0]; inp.value = ''; if (!d) return;
    try {
      let data, typ;
      if (d.type === 'application/pdf') {
        if (d.size > 700 * 1024) return toast('PDF zu gross (max. 700 KB). Bitte Screenshot vom Ticket nehmen.');
        data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(d); });
        typ = 'pdf';
      } else { data = await bildKlein(d, 1600); typ = 'bild'; }
      const name = prompt('Für wen / welches Ticket?', d.name.replace(/\.[^.]+$/, '')) ?? 'Ticket';
      toast('Ticket wird gespeichert …');
      await fb.db.collection(`${pfad()}/tickets`).add({ akt: aktId, name, typ, data, zeit: Date.now(), von: ichId() });
      await fb.db.doc(`${pfad()}/aktivitaeten/${aktId}`).update({ tickets: firebase.firestore.FieldValue.increment(1) });
      toast('Ticket gespeichert'); ticketsLaden(aktId);
    } catch (e) { fehler(e); }
  };
  inp.click();
}
function ticketZeigen(id) {
  const t = T_CACHE[id]; if (!t) return;
  const bytes = Uint8Array.from(atob(t.data), c => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: t.typ === 'pdf' ? 'application/pdf' : 'image/jpeg' }));
  if (t.typ === 'pdf') { window.open(url, '_blank'); return; }
  sheet(`${kopfS(esc(t.name || 'Ticket'))}<img class="r-ticketbild" src="${url}" alt="Ticket"><p class="r-grau">Tipp: Bildschirm hell stellen zum Scannen.</p>`);
}

/* ---------- Wo ist (Leaflet + OpenStreetMap) ---------- */
const K = { map: null, el: null, marker: {}, treff: null, home: null, watch: null, letzt: null, setzen: false, laed: null, erstesMal: true };
const teileAn = () => !!ls.get('pf_teile_' + S.code, false);
function abstand(a, b) { const R = 6371e3, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dg = (b.lng - a.lng) * r;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dg / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }
const meter = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
function standortStart() {
  if (K.watch != null || !navigator.geolocation) return;
  K.watch = navigator.geolocation.watchPosition(p => {
    const id = ichId(); if (!id || !S.code) return;
    const pos = { lat: p.coords.latitude, lng: p.coords.longitude }, jetzt = Date.now();
    K.ich = pos;
    if (K.letzt && jetzt - K.letzt.zeit < 20000 && abstand(K.letzt, pos) < 25) return;
    K.letzt = { ...pos, zeit: jetzt };
    fb.db.doc(`${pfad()}/standorte/${id}`).set({ ...pos, acc: Math.round(p.coords.accuracy || 0), zeit: jetzt, name: pname(id) }).catch(() => {});
  }, err => {
    if (err.code === 1) { ls.set('pf_teile_' + S.code, false); standortStop(); toast('Standort nicht erlaubt. In den Einstellungen für den Browser erlauben.'); render(); }
  }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 30000 });
}
function standortStop(loeschen) {
  if (K.watch != null) navigator.geolocation.clearWatch(K.watch);
  K.watch = null; K.letzt = null;
  if (loeschen && ichId()) fb.db.doc(`${pfad()}/standorte/${ichId()}`).delete().catch(() => {});
}
RV.woist = function () {
  const an = teileAn(), t = S.info.treffpunkt;
  return `<div class="wrap r-woist">${rKopf('Wo ist')}
    <div class="k-platz" id="k-platz"></div>
    <div class="k-knoepfe">
      <button class="chip ${an ? 'an' : ''}" data-a="rv-teilen">${an ? '● Standort wird geteilt' : 'Meinen Standort teilen'}</button>
      <button class="chip" data-a="rv-treffsetzen">${K.setzen ? 'Auf Karte tippen …' : 'Treffpunkt setzen'}</button>
      <button class="chip" data-a="rv-hiertreff">Hier treffen</button>
    </div>
    ${t ? `<div class="k-treff"><div><span class="ueber">Treffpunkt${t.von ? ' · ' + esc(pname(t.von)) : ''} · ${esc(wieLange(Date.now() - t.zeit))}</span><b>${esc(t.text || 'Treffpunkt')}</b></div>
      <a class="rand-knopf" href="https://www.google.com/maps/dir/?api=1&destination=${t.lat},${t.lng}&travelmode=walking" target="_blank" rel="noopener">Route</a>
      <button class="r-weg" data-a="rv-treffweg" aria-label="Treffpunkt löschen">×</button></div>` : ''}
    <div class="k-liste" id="k-liste">${listeHtml()}</div>
    <p class="r-grau k-hinweis">Geteilt wird nur, solange die App offen ist. Ausschalten löscht deinen Punkt für alle.</p>
  </div>`;
};
function listeHtml() {
  const jetzt = Date.now(), ich = ichId();
  const o = (S.orte || []).filter(x => jetzt - x.zeit < 24 * 3600e3).sort((a, b) => b.zeit - a.zeit);
  if (!o.length) return '<p class="r-grau">Noch niemand teilt seinen Standort.</p>';
  return o.map(x => `<button class="k-person ${jetzt - x.zeit > 15 * 60e3 ? 'alt' : ''}" data-a="rv-zeige" data-id="${x.id}">
    <span class="pin ${x.id === ich ? 'ich' : ''}">${esc(initialen(pname(x.id) !== '?' ? pname(x.id) : x.name))}</span>
    <b>${esc(pname(x.id) !== '?' ? pname(x.id) : x.name)}</b>
    <span>${K.ich && x.id !== ich ? meter(abstand(K.ich, x)) + ' · ' : ''}${esc(wieLange(jetzt - x.zeit))}</span></button>`).join('');
}
function listeAktualisieren() { const l = $('#k-liste'); if (l) l.innerHTML = listeHtml(); }
async function leafletLaden() {
  if (window.L) return;
  if (!K.laed) K.laed = (async () => {
    const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(c);
    await ladeSkript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js');
  })();
  await K.laed;
}
async function karteMontieren() {
  const platz = $('#k-platz'); if (!platz) return;
  if (!K.el) { K.el = document.createElement('div'); K.el.className = 'k-karte'; }
  platz.appendChild(K.el);
  if (!K.map) {
    platz.insertAdjacentHTML('beforeend', '<div class="k-lade">Karte wird geladen …</div>');
    try { await leafletLaden(); } catch (e) { platz.querySelector('.k-lade').textContent = 'Karte nicht ladbar (Netz?)'; return; }
    platz.querySelector('.k-lade')?.remove();
    const u = RD()?.unterkunft, start = u?.lat ? [u.lat, u.lng] : [50.0614, 19.9372];
    K.map = L.map(K.el, { zoomControl: false, attributionControl: true }).setView(start, 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(K.map);
    K.map.on('click', e => { if (K.setzen) treffSetzen(e.latlng.lat, e.latlng.lng); });
  }
  setTimeout(() => { K.map.invalidateSize(); karteAktualisieren(); }, 30);
}
const pinIcon = (txt, cls) => L.divIcon({ className: '', html: `<span class="pin ${cls}">${esc(txt)}</span>`, iconSize: [34, 34], iconAnchor: [17, 17] });
function karteAktualisieren() {
  if (!K.map || !window.L) return;
  const jetzt = Date.now(), ich = ichId(), gesehen = new Set(), punkte = [];
  for (const o of S.orte || []) {
    if (jetzt - o.zeit > 24 * 3600e3) continue;
    gesehen.add(o.id);
    const name = pname(o.id) !== '?' ? pname(o.id) : o.name, cls = (o.id === ich ? 'ich ' : '') + (jetzt - o.zeit > 15 * 60e3 ? 'alt' : '');
    if (K.marker[o.id]) { K.marker[o.id].setLatLng([o.lat, o.lng]).setIcon(pinIcon(initialen(name), cls)); }
    else K.marker[o.id] = L.marker([o.lat, o.lng], { icon: pinIcon(initialen(name), cls) }).addTo(K.map).bindPopup(esc(name));
    punkte.push([o.lat, o.lng]);
  }
  for (const id in K.marker) if (!gesehen.has(id)) { K.marker[id].remove(); delete K.marker[id]; }
  const u = RD()?.unterkunft;
  if (u?.lat && !K.home) K.home = L.marker([u.lat, u.lng], { icon: L.divIcon({ className: '', html: '<span class="pin haus"><svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9H4z"/></svg></span>', iconSize: [34, 34], iconAnchor: [17, 17] }) }).addTo(K.map).bindPopup(esc(u.kurz || u.name || 'Unterkunft'));
  const t = S.info.treffpunkt;
  if (K.treff) { K.treff.remove(); K.treff = null; }
  if (t) { K.treff = L.marker([t.lat, t.lng], { icon: L.divIcon({ className: '', html: '<span class="pin treff"><svg viewBox="0 0 24 24"><path d="M6 21V4h11l-2 4 2 4H6"/></svg></span>', iconSize: [34, 34], iconAnchor: [9, 32] }) }).addTo(K.map).bindPopup(esc(t.text || 'Treffpunkt')); punkte.push([t.lat, t.lng]); }
  if (K.erstesMal && punkte.length) { K.erstesMal = false; if (u?.lat) punkte.push([u.lat, u.lng]); K.map.fitBounds(punkte, { padding: [40, 40], maxZoom: 16 }); }
}
function treffSetzen(lat, lng) {
  K.setzen = false;
  const text = prompt('Wie heisst der Treffpunkt? (z. B. «Vor der Marienkirche»)', 'Treffpunkt');
  if (text === null) { render(); return; }
  infoRef().update({ treffpunkt: { lat, lng, text: text.trim() || 'Treffpunkt', von: ichId(), zeit: Date.now() } }).then(() => toast('Treffpunkt gesetzt')).catch(fehler);
}

/* ---------- Stadt-Infos ---------- */
const STADT = {
  krakau: {
    titel: 'Krakau-Infos', kurz: 'Notruf, Złoty, Polnisch, Tipps',
    notruf: [['112', 'Notruf (Polizei, Rettung, Feuerwehr)'], ['997', 'Polizei'], ['999', 'Rettung'], ['+41 800 24 7 365', 'EDA-Helpline (Schweiz), aus dem Ausland +41 58 465 33 33']],
    saetze: [['Dzień dobry', 'dschen dobre', 'Guten Tag'], ['Cześć', 'tschesch', 'Hallo / Tschüss'], ['Dziękuję', 'dschen-kuje', 'Danke'], ['Proszę', 'prosche', 'Bitte'],
      ['Piwo proszę', 'piwo prosche', 'Ein Bier, bitte'], ['Jeszcze jedno', 'jeschtsche jedno', 'Noch eins'], ['Na zdrowie!', 'na sdrowje', 'Prost!'],
      ['Rachunek proszę', 'rachunek prosche', 'Die Rechnung, bitte'], ['Ile kosztuje?', 'ile koschtuje', 'Was kostet das?'], ['Przepraszam', 'psche-praschamm', 'Entschuldigung'],
      ['Gdzie jest toaleta?', 'gdsche jest toaleta', 'Wo ist die Toilette?'], ['Tak / Nie', 'tak / nje', 'Ja / Nein'], ['Smacznego', 'smatschnego', 'En Guete']],
    geld: ['Bezahlt wird in Złoty (PLN). Karte geht fast überall.', 'Am Terminal immer in PLN zahlen, nie «in CHF umrechnen» wählen (schlechter Kurs).', 'Gelb-blaue Euronet-Automaten meiden, Bankautomaten (z. B. PKO BP, Pekao) nehmen.', 'Trinkgeld im Restaurant ca. 10 %. Achtung: «Dziękuję» beim Bezahlen heisst «stimmt so».'],
    regeln: ['Alkohol in der Öffentlichkeit (Strasse, Park, Planty) ist verboten, es gibt Bussen.', 'Ausweis immer dabeihaben (Bars, Auschwitz).', 'Leitungswasser ist trinkbar.', 'Im April ca. 5–15 °C, abends kühl: Jacke mitnehmen.'],
    unterwegs: ['Flughafen → Zentrum: Zug bis Kraków Główny ca. 20 Min., oder Bolt/Uber ca. 25 Min.', 'Bolt und Uber funktionieren, Bolt ist meist günstiger. Zu zehnt: 2× Bolt XL oder 3 normale.', 'Das Zentrum ist klein, fast alles ist zu Fuss erreichbar.'],
    tipps: [['Essen', ['Zapiekanki (Riesen-Baguette) am Plac Nowy in Kazimierz', 'Pierogi, z. B. Pierogarnia Krakowiacy', 'Bar mleczny (Milchbar): sehr günstig, typisch polnisch', 'Obwarzanek (Brezel-Ring) vom Strassenstand']],
      ['Trinken', ['Pijalnia Wódki i Piwa: günstige Shots und Bier, mehrere rund um den Rynek', 'Kazimierz: Bars rund um Plac Nowy (z. B. Alchemia, Mleczarnia)', 'Forum Przestrzenie: Bar am Fluss', 'Probieren: Żubrówka mit Apfelsaft («Szarlotka»), Wiśniówka (Kirschlikör)']],
      ['Anschauen', ['Rynek Główny mit Tuchhallen', 'Marienkirche: Trompeter (Hejnał) zu jeder vollen Stunde', 'Wawel: Burg, Kathedrale, Drachenhöhle', 'Kazimierz (jüdisches Viertel)', 'Schindler-Fabrik (Museum, Tickets vorher)', 'Salzmine Wieliczka (ca. 30 Min. ausserhalb, Führung)']]],
    wg: 'PLN'
  }
};
const ZL = { kurs: null, holt: false };
RV.infos = function () {
  const s = STADT[stadtVon()];
  if (!s) return `<div class="wrap">${rKopf('Infos')}<p class="text r-leer">Für diese Stadt gibt es noch keine Infos.</p></div>`;
  if (!ZL.kurs && !ZL.holt) { ZL.holt = true; holeWk('CHF', s.wg).then(r => { ZL.kurs = r; ZL.holt = false; if (S.ansicht === 'infos') render(); }); }
  const nr = s.notruf.slice(0, 3), eda = s.notruf[3];
  const kurzT = t => t.replace(/\s*\(.*\)/, '');
  const saetze = s.saetze.map(([p, a, d]) => `<div class="i-satz"><div><b>${esc(p)}</b><em>${esc(a)}</em></div><span>${esc(d)}</span></div>`).join('');
  return `<div class="wrap">${rKopf(s.titel.replace(/-Infos$/, ''))}
    <p class="r-grau">Was man vor Ort wissen muss</p>
    <div class="i-notruf">${nr.map(([n, t]) => `<a href="tel:${n.replace(/\s/g, '')}"><b>${esc(n)}</b><small>${esc(kurzT(t))}</small></a>`).join('')}</div>
    ${eda ? `<p class="i-eda">Helpline EDA (Schweiz) <a href="tel:${eda[0].replace(/\s/g, '')}">${esc(eda[0])}</a></p>` : ''}
    <div class="i-rechner"><label><input id="zl-pln" inputmode="decimal" placeholder="100"><span>zł</span></label><i>=</i><label><input id="zl-chf" inputmode="decimal" placeholder="${ZL.kurs ? geld(100 / ZL.kurs.r) : '…'}"><span>CHF</span></label></div>
    <p class="r-grau i-kurs">${ZL.kurs ? `Kurs heute: 1 CHF = ${ZL.kurs.r.toLocaleString('de-CH', { maximumFractionDigits: 3 })} zł` : 'Kurs wird geladen … (braucht Netz)'}</p>
    <div class="r-klappen">
      ${klappR('Polnisch für die Bar', '', saetze, true)}
      ${klappR('Geld', 'Immer in Złoty zahlen', absaetze(s.geld))}
      ${klappR('Gut zu wissen', 'Kein Alkohol auf der Strasse', absaetze(s.regeln))}
      ${klappR('Unterwegs', 'Bolt ist meist günstiger', absaetze(s.unterwegs))}
      ${s.tipps.map(([t, a]) => klappR(t, a[0].split(/[:,(]/)[0], absaetze(a))).join('')}
    </div>
  </div>`;
};
document.addEventListener('input', e => {
  if (!ZL.kurs) return;
  if (e.target.id === 'zl-pln') { const v = zahl(e.target.value); $('#zl-chf').value = e.target.value ? geld(v / ZL.kurs.r) : ''; }
  if (e.target.id === 'zl-chf') { const v = zahl(e.target.value); $('#zl-pln').value = e.target.value ? geld(v * ZL.kurs.r) : ''; }
});

/* ---------- Reisedaten (JSON) im Trip-Menü ---------- */
function reiseDatenSheet() {
  const r = RD() || {};
  sheet(`${kopfS('Reisedaten')}
    <p class="text">Flug, Unterkunft und Infos für die Reise-Kacheln (JSON). Nur für diesen Trip sichtbar.</p>
    <textarea class="feld r-json" id="rd-json" rows="14" spellcheck="false">${esc(JSON.stringify(r, null, 2))}</textarea>
    <button class="btn gelb" data-a="rv-rdsave">Speichern</button>`);
}
async function reiseDatenSpeichern() {
  let o; try { o = JSON.parse($('#rd-json').value || '{}'); } catch (e) { return toast('JSON fehlerhaft: ' + e.message); }
  const akt = Array.isArray(o.aktivitaeten) ? o.aktivitaeten : []; delete o.aktivitaeten;
  try {
    await infoRef().update({ reise: o });
    const da = new Set((S.akt || []).map(a => a.titel.toLowerCase()));
    for (const a of akt) if (a.titel && !da.has(a.titel.toLowerCase())) await fb.db.collection(`${pfad()}/aktivitaeten`).add({ status: 'idee', ...a, erstellt: Date.now(), von: ichId() });
    schliesse(); toast('Reisedaten gespeichert');
  } catch (e) { fehler(e); }
}

/* ---------- Klicks ---------- */
window.reiseKlick = function (a, el) {
  switch (a) {
    case 'rv-checkin': { const nr = el.dataset.nr, id = ichId(), an = S.info.checkin?.[nr]?.[id];
      infoRef().update({ [`checkin.${nr}.${id}`]: an ? firebase.firestore.FieldValue.delete() : true }).catch(fehler); return true; }
    case 'rv-kopiere': navigator.clipboard?.writeText(el.dataset.t).then(() => toast('Adresse kopiert'), () => toast(el.dataset.t)); return true;
    case 'rv-akt': { const x = (S.akt || []).find(y => y.id === el.dataset.id); if (x) aktForm(x); return true; }
    case 'rv-aktneu': aktForm(); return true;
    case 'rv-akstatus': el.parentNode.querySelectorAll('.chip').forEach(c => c.classList.toggle('an', c === el)); return true;
    case 'rv-aksave': aktSpeichern(el.dataset.id); return true;
    case 'rv-akweg': if (confirm('Aktivität mit allen Tickets löschen?')) { const id = el.dataset.id;
      fb.db.collection(`${pfad()}/tickets`).where('akt', '==', id).get().then(q => { const b = fb.db.batch(); q.docs.forEach(d => b.delete(d.ref)); b.delete(fb.db.doc(`${pfad()}/aktivitaeten/${id}`)); return b.commit(); }).catch(fehler);
      schliesse(); toast('Gelöscht'); } return true;
    case 'rv-ticketneu': ticketWaehlen(el.dataset.id); return true;
    case 'rv-ticketzeig': ticketZeigen(el.dataset.id); return true;
    case 'rv-ticketweg': if (confirm('Ticket löschen?')) { const akt = el.dataset.akt;
      fb.db.doc(`${pfad()}/tickets/${el.dataset.id}`).delete().then(() => fb.db.doc(`${pfad()}/aktivitaeten/${akt}`).update({ tickets: firebase.firestore.FieldValue.increment(-1) })).then(() => ticketsLaden(akt)).catch(fehler); } return true;
    case 'rv-teilen': {
      if (!ichId()) return werBischDu(), true;
      const an = !teileAn(); ls.set('pf_teile_' + S.code, an);
      if (an) { standortStart(); toast('Dein Standort wird geteilt'); } else { standortStop(true); toast('Teilen ausgeschaltet'); }
      render(); return true; }
    case 'rv-treffsetzen': K.setzen = !K.setzen; if (K.setzen) toast('Tippe auf die Karte, wo ihr euch trefft'); render(); return true;
    case 'rv-hiertreff': {
      if (!navigator.geolocation) return toast('Kein Standort verfügbar'), true;
      toast('Standort wird gesucht …');
      navigator.geolocation.getCurrentPosition(p => treffSetzen(p.coords.latitude, p.coords.longitude), () => toast('Standort nicht verfügbar'), { enableHighAccuracy: true, timeout: 15000 });
      return true; }
    case 'rv-treffweg': infoRef().update({ treffpunkt: firebase.firestore.FieldValue.delete() }).catch(fehler); return true;
    case 'rv-zeige': { const o = (S.orte || []).find(x => x.id === el.dataset.id); if (o && K.map) { K.map.flyTo([o.lat, o.lng], 17); K.marker[o.id]?.openPopup(); scrollTo({ top: 0, behavior: 'smooth' }); } return true; }
    case 'rv-reisedaten': reiseDatenSheet(); return true;
    case 'rv-rdsave': reiseDatenSpeichern(); return true;
  }
  return window.gamesKlick ? window.gamesKlick(a, el) : false;
};
// Nach jedem Neuzeichnen: Karte wieder einhängen (Leaflet-Element bleibt erhalten)
window.nachRender = function () { if (S.ansicht === 'woist') karteMontieren(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.code && teileAn()) { K.letzt = null; standortStart(); } });
