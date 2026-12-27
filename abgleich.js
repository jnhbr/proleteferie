// Abgleich: Spiele eines Trips als Kopie nach Proletegames (Firestore proletegames/<code>/spiele/f_<id>).
// Hier im Trip bleibt nur die Ferien-Statistik; die Gesamtstatistik gibt es in Proletegames.
// info.games = {code, key}: Code der MST-Sammlung und zufälliger Schlüssel des Trips (der Trip-Code steht nie in Proletegames).
// info.gamesZu = {<Person im Trip>: <Person in Proletegames>}.
const AB = { code: null, pers: null, kopien: null, eigen: {}, warte: {}, unsub: [] };
const abNorm = t => normT(t).replace(/\s+/g, ' ').trim();
const abVoll = p => `${p.vor} ${p.nach || ''}`.trim();
function abStart(g) {
  if (AB.code === g.code + g.key) return;
  AB.unsub.forEach(u => u()); Object.assign(AB, { code: g.code + g.key, pers: null, kopien: null, unsub: [] });
  AB.unsub.push(fb.db.collection(`proletegames/${g.code}/personen`).onSnapshot(q => { if (q.size) { AB.pers = q.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => abVoll(a).localeCompare(abVoll(b), 'de')); render(); } }, () => {}));
  // Erst mit dem Stand vom Server vergleichen, sonst würden alte Kopien nochmals geschrieben
  AB.unsub.push(fb.db.collection(`proletegames/${g.code}/spiele`).where('tripKey', '==', g.key).onSnapshot({ includeMetadataChanges: true }, q => { const erst = !AB.kopien;
    if (q.metadata.fromCache && erst) return; AB.kopien = new Map(q.docs.map(d => [d.id, d.data()])); abPruefen(); }, () => {}));
}
// Wer ist das in Proletegames? Zuerst die Zuordnung, sonst ein eindeutiger Vor-, Nach- oder ganzer Name
function abZu(id) {
  if (!AB.pers) return null;
  const fest = S.info?.gamesZu?.[id]; if (fest && AB.pers.some(p => p.id === fest)) return fest;
  const n = abNorm(pname(id)), t = AB.pers.filter(p => [p.vor, p.nach, abVoll(p)].some(x => x && abNorm(x) === n));
  return t.length === 1 ? t[0].id : null;
}
const abSortiert = v => Array.isArray(v) ? v.map(abSortiert) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] != null).map(k => [k, abSortiert(v[k])])) : v ?? null;
function abKopie(g) {
  const zu = {}; for (const p of personen()) { const m = abZu(p.id); if (m) zu[p.id] = m; }
  if (g.spieler.some(p => !zu[p])) return null;
  const um = v => Array.isArray(v) ? v.map(um) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [zu[k] || k, um(x)])) : typeof v === 'string' ? zu[v] || v : v;
  const { id, live, ...rest } = g;
  return abSortiert({ ...um(rest), trip: S.info.name, tripKey: S.info.games.key });
}
const abFehlt = k => { const g = (S.spiele || []).find(x => 'f_' + x.id === k); if (!g) return null;
  const neu = abKopie(g), da = AB.kopien.get(k); if (!neu || (da && (da.geaendert || 0) > (neu.geaendert || 0))) return null;
  return JSON.stringify(neu) === JSON.stringify(abSortiert(da)) ? null : neu; };
// Wer selbst getippt hat, schreibt sofort; die anderen Handys nur, wenn die Kopie nach 20 bis 50 s noch fehlt
function abPruefen() {
  if (!AB.kopien || !AB.pers || !S.info?.games) return;
  for (const g of S.spiele || []) {
    const k = 'f_' + g.id, eigen = AB.eigen[g.id]; if (!abFehlt(k)) { delete AB.eigen[g.id]; continue; }
    if (AB.warte[k] && !(eigen && !AB.warte[k].eigen)) continue;
    clearTimeout(AB.warte[k]?.t); const wo = AB.code;
    AB.warte[k] = { eigen, t: setTimeout(() => { delete AB.warte[k]; if (wo !== AB.code) return; const neu = AB.kopien && abFehlt(k); if (!neu) return;
      delete AB.eigen[g.id]; AB.kopien.set(k, neu); fb.db.doc(`proletegames/${S.info.games.code}/spiele/${k}`).set(neu).catch(e => console.warn('Abgleich', e)); }, eigen ? 800 : 20000 + Math.random() * 30000) };
  }
}
window.gEigen = id => { AB.eigen[id] = true; };
window.gGeloescht = id => { const g = S.info?.games; if (g) { AB.kopien?.delete('f_' + id); fb.db.doc(`proletegames/${g.code}/spiele/f_${id}`).delete().catch(() => {}); } };
// Bei jedem Zeichnen: nur wenn der Trip Spiele hat oder man bei den Games ist
window.gAbgleich = function () {
  const g = S.info?.games; if (!fb.db || !S.code) return;
  if (g?.code) { if (ls.get('pf_games') !== g.code) ls.set('pf_games', g.code); if (S.spiele?.length || S.ansicht === 'games') { abStart(g); abPruefen(); } }
};
const abNeuerTrip = () => { const c = ls.get('pf_games'); return c ? { games: { code: c, key: rid(12) } } : {}; };

/* ---------- Namen zuordnen ---------- */
const abOffen = () => AB.pers && S.info?.games ? personen().filter(p => !abZu(p.id)) : [];
window.gNamenOffen = () => { const o = abOffen(), mit = new Set((S.spiele || []).flatMap(g => g.spieler)), x = o.filter(p => mit.has(p.id));
  return x.length ? `<button class="g-namen" data-a="pg-namen">Für Proletegames: Wer ${x.length > 1 ? 'sind' : 'ist'} ${esc(x.map(p => p.name).join(', '))}?</button>` : ''; };
function abNamenSheet() {
  if (!AB.pers) return toast('Proletegames wird noch geladen');
  sheet(`${kopfS('Namen in Proletegames')}<p class="text">Damit die Spiele dieser Ferien dort bei der richtigen Person zählen.</p>
    ${personen().map(p => { const m = AB.pers.find(x => x.id === abZu(p.id)); return `<button class="g-zeile" data-a="pg-wer" data-p="${p.id}"><b>${esc(p.name)}</b><span>${m ? esc(abVoll(m)) : 'noch offen'}</span>${pfeil}</button>`; }).join('')}`, { typ: 'pgnamen' });
}
function abWerSheet(id) {
  const n = abNorm(pname(id)), passt = p => [p.vor, p.nach].some(x => x && abNorm(x).startsWith(n.slice(0, 3))), l = [...AB.pers].sort((a, b) => passt(b) - passt(a));
  sheet(`${kopfS(`Wer ist ${esc(pname(id))}?`)}
    <div class="chips" style="margin-top:12px">${l.map(p => `<button class="chip ${abZu(id) === p.id ? 'an' : ''}" data-a="pg-ist" data-p="${id}" data-m="${p.id}">${esc(abVoll(p))}</button>`).join('')}</div>
    <span class="lab">Nicht dabei?</span>
    <div class="reihe"><input class="feld" id="pg-vor" placeholder="Vorname" autocomplete="off" value="${esc(pname(id))}"><input class="feld" id="pg-nach" placeholder="Nachname" autocomplete="off"></div>
    <button class="btn gelb" data-a="pg-neu" data-p="${id}">Hinzufügen</button>`, { typ: 'pgwer' });
}
function abIst(id, m) { S.info.gamesZu = { ...(S.info.gamesZu || {}), [id]: m }; infoRef().update({ [`gamesZu.${id}`]: m }).catch(fehler); for (const g of S.spiele || []) if (g.spieler.includes(id)) AB.eigen[g.id] = true; schliesse(); render(); }
window.abKlick = function (a, el) {
  const p = el.dataset.p;
  if (a === 'pg-namen') abNamenSheet();
  else if (a === 'pg-wer') abWerSheet(p);
  else if (a === 'pg-ist') { abIst(p, el.dataset.m); setTimeout(abNamenSheet, 0); }
  else if (a === 'pg-neu') {
    const vor = $('#pg-vor').value.trim(), nach = $('#pg-nach').value.trim(); if (!vor || !nach) return toast('Bitte Vorname und Nachname eingeben'), true;
    let q = AB.pers.find(x => abNorm(abVoll(x)) === abNorm(vor + ' ' + nach));
    if (!q) { q = { id: 'g' + gUid(), vor, nach }; AB.pers.push(q); fb.db.doc(`proletegames/${S.info.games.code}/personen/${q.id}`).set({ vor, nach, seit: Date.now() }).catch(fehler); }
    abIst(p, q.id);
  } else return false;
  return true;
};
