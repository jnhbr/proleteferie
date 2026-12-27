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
  return `<header class="kopf r-kopf"><button class="zurueck" data-a="ansicht" data-v="${zurueck}" aria-label="Zurück"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
  <div class="trip"><span class="ueber">${esc(unter || S.info.name)}</span><span class="tname ohne">${esc(titel)}</span></div></header>`;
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
  let spieleNeu = true;
  fb.unsub.push(fb.db.collection(`${p}/spiele`).onSnapshot(q => {
    S.spiele = q.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.start || 0) - (a.start || 0));
    render();
    if (spieleNeu && (q.size || !q.metadata.fromCache)) { spieleNeu = false; setTimeout(() => S.code === code && window.gGeladen?.(), 0); }
  }, e => window.gVerbindungWeg?.(e)));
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
RV.start = function () {
  const rd = RD(), u = rd?.unterkunft, st = flugStatus(), fin = finanzSub(), stadt = stadtVon();
  const offenS = (S.spiele || []).filter(g => g.status === 'laeuft');
  const teilen = (S.orte || []).filter(o => Date.now() - (o.zeit || 0) < 15 * 60e3).length;
  const kart = u?.lat ? osmKachel(u.lat, u.lng) : null;
  const akt = S.akt || [];
  const naechste = akt.find(a => a.wann && new Date(a.wann).getTime() > Date.now() - 6 * 3600e3);
  const kach = (v, titel, sub, extra = '', cls = '') => `<button class="r-kachel ${cls}" data-a="ansicht" data-v="${v}">${extra}<span class="kn">${titel}</span>${sub ? `<span class="r-sub">${sub}</span>` : ''}</button>`;
  return `<div class="wrap uebersicht ${istZu() ? 'zu' : ''}">${kopfHtml()}
  <div class="r-gitter">
    ${kach('bar', 'Finanzen', `${esc(wg())} ${geld(fin.total)} total${fin.s ? ' · ' + esc(fin.s) : ''}`, '<img src="img/bier.jpg" alt="">', 'gross bild')}
    ${kach('flug', st ? `${esc(st.x.von)} <i>→</i> ${esc(st.x.nach)}` : 'Flug', st ? `<b>${esc(st.txt)}</b>` : 'Noch keine Flugdaten', '<img src="img/flug.jpg" alt="">', 'bild flugbild' + (st?.offen ? ' heiss' : ''))}
    ${kach('unterkunft', 'Unterkunft', u ? esc(u.kurz || u.name || '') : 'Noch leer', u?.fotos?.[0] ? `<img src="${esc(u.fotos[0])}" alt="" referrerpolicy="no-referrer">` : '', u?.fotos?.[0] ? 'bild' : 'typo')}
    ${kach('akt', 'Aktivitäten', naechste ? `${esc(datumKurz(new Date(naechste.wann)))} ${esc(naechste.titel)}` : akt.length ? `${akt.length} eingetragen` : 'Noch nichts geplant', '<img src="img/auschwitz.jpg" alt="">', 'bild')}
    ${kach('woist', 'Wo ist', teilen ? `${teilen} teilen ihren Standort` : (S.info.treffpunkt ? 'Treffpunkt gesetzt' : 'Karte & Treffpunkt'), kart ? `<img class="r-karte" src="${kart}" alt="">` : '', kart ? 'bild karte' : 'typo')}
    ${kach('games', 'Games', offenS.length ? `<b>${offenS.length} läuft</b>` : 'Hose abe · Tschigg · Jass', '<img src="img/jass.jpg" alt="">', 'bild' + (stadt && STADT[stadt] ? '' : ' breit'))}
    ${stadt && STADT[stadt] ? kach('infos', esc(STADT[stadt].titel), esc(STADT[stadt].kurz), '<img src="img/geld.jpg" alt="">', 'bild') : ''}
  </div></div>`;
};

/* ---------- Flug ---------- */
RV.flug = function () {
  const rd = RD(), f = rd?.flug || [];
  if (!f.length) return `<div class="wrap">${rKopf('Flug')}<p class="text r-leer">Noch keine Flugdaten. Im Trip-Menü unter «Reisedaten» eintragen.</p></div>`;
  const st = flugStatus(), h = rd.checkinStunden || 23, ich = ichId(), ci = S.info.checkin || {};
  const fl = f.map((x, i) => {
    const ab = new Date(x.ab), an = new Date(x.an), cio = new Date(ab.getTime() - h * 3600e3);
    const dauer = Math.round((an - ab) / 60000), wer = Object.keys(ci[x.nr] || {}).filter(k => ci[x.nr][k]);
    const ichDrin = ich && ci[x.nr]?.[ich];
    return `<section class="r-flug">
      <div class="r-flug-kopf"><span>${esc(x.richtung || (i ? 'Rückflug' : 'Hinflug'))}</span><span>${esc(x.nr)} · ${esc(datumKurz(ab))}</span></div>
      <div class="r-strecke"><div><b>${esc(x.von)}</b><span>${esc(zeitKurz(ab))}</span><small>${esc(x.vonOrt || '')}</small></div>
        <div class="r-linie"><span>${Math.floor(dauer / 60)} h ${zwei(dauer % 60)}</span></div>
        <div><b>${esc(x.nach)}</b><span>${esc(zeitKurz(an))}</span><small>${esc(x.nachOrt || '')}</small></div></div>
      <div class="r-flug-info">${esc([x.op && 'Durchgeführt von ' + x.op, x.typ].filter(Boolean).join(' · '))}</div>
      <div class="r-ci"><span>Check-in ab <b>${esc(datumKurz(cio))} ${esc(zeitKurz(cio))}</b></span><span>${wer.length}/${personen().length} eingecheckt</span></div>
      ${ich ? `<button class="chip ${ichDrin ? 'an' : ''} r-ci-knopf" data-a="rv-checkin" data-nr="${esc(x.nr)}">${ichDrin ? '✓ Ich bin eingecheckt' : 'Ich bin eingecheckt'}</button>` : ''}
    </section>`;
  }).join('');
  const buch = (rd.buchungen || []).map(b => `<div class="r-buchung"><b>${esc(b.code)}</b><span>${(b.namen || []).map(esc).join(', ')}</span></div>`).join('');
  return `<div class="wrap">${rKopf('Flug')}
    ${st ? `<div class="r-countdown ${st.offen ? 'heiss' : ''}"><b>${esc(st.txt)}</b><span>${esc(st.sub)}</span></div>` : ''}
    ${fl}
    ${rd.gepaeck?.length ? `<div class="abschnitt">Was ist dabei${rd.tarif ? ' · ' + esc(rd.tarif) : ''}</div><ul class="r-liste">${rd.gepaeck.map(g => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}
    ${buch ? `<div class="abschnitt">Buchungen</div>${buch}` : ''}
    ${rd.flugHinweise?.length ? `<div class="abschnitt">Gut zu wissen</div><ul class="r-liste">${rd.flugHinweise.map(g => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}
    ${(rd.flugLinks || []).map(l => `<a class="btn" href="${esc(l.u)}" target="_blank" rel="noopener">${esc(l.t)}</a>`).join('')}
  </div>`;
};

/* ---------- Unterkunft ---------- */
RV.unterkunft = function () {
  const u = RD()?.unterkunft;
  if (!u) return `<div class="wrap">${rKopf('Unterkunft')}<p class="text r-leer">Noch keine Unterkunft. Im Trip-Menü unter «Reisedaten» eintragen.</p></div>`;
  const fotos = (u.fotos || []).map(f => `<img src="${esc(f)}" alt="" loading="lazy" referrerpolicy="no-referrer">`).join('');
  const maps = u.lat ? `https://www.google.com/maps/search/?api=1&query=${u.lat},${u.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(u.adresse || '')}`;
  const li = a => `<ul class="r-liste">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const buchung = [u.code ? `<p class="r-zeile2">Bestätigungscode <b>${esc(u.code)}</b></p>` : '', u.gebuchtVon ? `<p class="r-zeile2">Gebucht von <b>${esc(u.gebuchtVon)}</b></p>` : '',
    u.link ? `<a class="btn" href="${esc(u.link)}" target="_blank" rel="noopener">Inserat ansehen</a>` : ''].join('');
  return `<div class="wrap">${rKopf(u.typ || 'Unterkunft')}
    ${fotos ? `<div class="r-fotos">${fotos}</div>` : ''}
    <h2 class="r-titel">${esc(u.titel || u.name || '')}</h2>
    <div class="r-zeiten"><div><span>Check-in</span><b>${esc(u.checkin || '–')}</b></div><div><span>Check-out</span><b>${esc(u.checkout || '–')}</b></div></div>
    <div class="r-adr"><button data-a="rv-kopiere" data-t="${esc(u.adresse || '')}">${String(u.adresse || '').split(/,\s*/).map(esc).join('<br>')}</button><a class="rand-knopf" href="${maps}" target="_blank" rel="noopener">Karte</a></div>
    <div class="r-klappen">
      ${u.infos?.length ? klapp('u-wichtig', 'Das Wichtigste', `${u.infos.length} Punkte`, li(u.infos)) : ''}
      ${u.zimmer?.length ? klapp('u-zimmer', 'Zimmer', u.zimmer[0], li(u.zimmer)) : ''}
      ${u.regeln?.length ? klapp('u-regeln', 'Hausregeln', u.regeln[0], li(u.regeln)) : ''}
      ${buchung ? klapp('u-buchung', 'Buchung', u.code || '', buchung) : ''}
    </div>
  </div>`;
};

/* ---------- Aktivitäten ---------- */
const AKT_STATUS = { idee: 'Idee', geplant: 'Geplant', gebucht: 'Gebucht' };
RV.akt = function () {
  const akt = S.akt || [];
  const karten = akt.map(a => {
    const d = a.wann ? new Date(a.wann) : null;
    return `<button class="r-akt" data-a="rv-akt" data-id="${a.id}">
      <div class="r-akt-tag">${d ? `<b>${d.getDate()}</b><span>${WT[d.getDay()]}</span>` : '<b>?</b>'}</div>
      <div class="r-akt-txt"><b>${esc(a.titel)}</b><span>${esc([d && a.wann.length > 10 ? zeitKurz(d) : '', a.ort].filter(Boolean).join(' · '))}</span>
      <span class="r-akt-status ${a.status || 'idee'}">${esc(AKT_STATUS[a.status] || 'Idee')}${a.tickets ? ` · ${a.tickets} Ticket${a.tickets > 1 ? 's' : ''}` : ''}</span></div>${pfeil}</button>`;
  }).join('');
  return `<div class="wrap">${rKopf('Aktivitäten')}
    ${karten || '<p class="text r-leer">Noch nichts geplant.</p>'}
    <button class="btn gelb" data-a="rv-aktneu">Aktivität eintragen</button></div>`;
};
function aktForm(a) {
  a = a || {};
  const tag = a.wann ? a.wann.slice(0, 10) : (RD()?.flug?.[0]?.ab || '').slice(0, 10);
  const zeit = a.wann && a.wann.length > 10 ? a.wann.slice(11, 16) : '';
  sheet(`${kopfS(a.id ? 'Aktivität' : 'Neue Aktivität')}
    <span class="lab">Was</span><input class="feld" id="ak-titel" value="${esc(a.titel || '')}" placeholder="z. B. Salzmine Wieliczka" autocomplete="off">
    <div class="reihe r-zwei"><div><span class="lab">Tag</span><input class="feld" type="date" id="ak-tag" value="${esc(tag)}"></div><div><span class="lab">Zeit</span><input class="feld" type="time" id="ak-zeit" value="${esc(zeit)}"></div></div>
    <span class="lab">Wo / Treffpunkt</span><input class="feld" id="ak-ort" value="${esc(a.ort || '')}" autocomplete="off">
    <span class="lab">Notiz</span><textarea class="feld" id="ak-notiz" rows="4">${esc(a.notiz || '')}</textarea>
    <span class="lab">Stand</span><div class="chips" id="ak-status">${Object.entries(AKT_STATUS).map(([k, t]) => `<button class="chip ${(a.status || 'idee') === k ? 'an' : ''}" data-a="rv-akstatus" data-s="${k}">${t}</button>`).join('')}</div>
    ${a.id ? `<span class="lab">Tickets</span><div id="ak-tickets" class="r-tickets"><p class="r-grau">Tickets werden geladen …</p></div>
      <button class="btn" data-a="rv-ticketneu" data-id="${a.id}">Ticket hinzufügen (Foto oder PDF)</button>` : ''}
    <button class="btn gelb" data-a="rv-aksave" data-id="${a.id || ''}">Speichern</button>
    ${a.id ? `<button class="btn leise warn" data-a="rv-akweg" data-id="${a.id}">Aktivität löschen</button>` : ''}`);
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
  const li = a => `<ul class="r-liste">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const nr = s.notruf.slice(0, 3), eda = s.notruf[3], kurzT = t => t.replace(/\s*\(.*\)/, '');
  return `<div class="wrap">${rKopf(s.titel)}
    <div class="i-notruf">${nr.map(([n, t]) => `<a href="tel:${n.replace(/\s/g, '')}"><b>${esc(n)}</b><span>${esc(kurzT(t))}</span></a>`).join('')}</div>
    ${eda ? `<a class="i-eda" href="tel:${eda[0].replace(/\s/g, '')}"><span>Helpline EDA (Schweiz)</span><b>${esc(eda[0])}</b></a>` : ''}
    <div class="abschnitt">Złoty-Rechner${ZL.kurs ? ` · 1 CHF = ${ZL.kurs.r.toLocaleString('de-CH', { maximumFractionDigits: 3 })} zł` : ''}</div>
    <div class="r-rechner"><label><span>zł</span><input class="feld" id="zl-pln" inputmode="decimal" placeholder="100"></label><label><span>CHF</span><input class="feld" id="zl-chf" inputmode="decimal" placeholder="${ZL.kurs ? geld(100 / ZL.kurs.r) : ''}"></label></div>
    ${!ZL.kurs ? '<p class="r-grau">Kurs wird geladen … (braucht Netz)</p>' : ''}
    <div class="r-klappen">
      ${klapp('i-polnisch', 'Polnisch', `${s.saetze.length} Sätze`, `<div class="r-saetze">${s.saetze.map(([p, a, d]) => `<div><b>${esc(p)}</b><span>[${esc(a)}]</span><em>${esc(d)}</em></div>`).join('')}</div>`)}
      ${klapp('i-geld', 'Geld', 'In Złoty zahlen', li(s.geld))}
      ${klapp('i-regeln', 'Gut zu wissen', 'Kein Alkohol draussen', li(s.regeln))}
      ${klapp('i-unterwegs', 'Unterwegs', 'Bolt, zu Fuss', li(s.unterwegs))}
      ${s.tipps.map(([t, a]) => klapp('i-' + t.toLowerCase(), t, `${a.length} Tipps`, li(a))).join('')}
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
  if (window.abKlick?.(a, el)) return true;
  return window.gamesKlick ? window.gamesKlick(a, el) : false;
};
// Nach jedem Neuzeichnen: Karte wieder einhängen (Leaflet-Element bleibt erhalten)
window.nachRender = function () { if (S.ansicht === 'woist') karteMontieren(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.code && teileAn()) { K.letzt = null; standortStart(); } });
