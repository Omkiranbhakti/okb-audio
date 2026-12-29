/**
 * OKB Reel Scheduler - ओमकिरण भक्ति
 * Sheet में जो तारीख़-समय और ☑ है, उसी हिसाब से reel भेजता है।
 * @OnlyCurrentDoc
 */
const V = 'v26.0', G = 'https://graph.facebook.com/' + V + '/';
const PAGE_ID = '106205261265959', IG_NAME = 'omkiranbhakti';
const DATA_URL = 'https://raw.githubusercontent.com/Omkiranbhakti/okb-audio/reels-media/data.json';
const MAIL = 'omkiranbhakti@gmail.com';
const C = {key: 1, name: 2, time: 3, ig: 4, fb: 5, cap: 6, igSt: 7, igLink: 8, fbSt: 9, fbLink: 10, video: 11, cover: 12, box: 13};
const S = {making: 'तैयार हो रही है', sending: 'भेज रहे हैं', done: 'पोस्ट हो गई ✓', missed: 'छूट गई (समय निकल गया)', err: 'रुकी: '};
const LATE_HOURS = 6;

function onOpen() {
  SpreadsheetApp.getUi().createMenu('ओमकिरण Reels')
    .addItem('1. Token डालें', 'putToken')
    .addItem('2. जाँच करें (कुछ post नहीं होगा)', 'check')
    .addItem('3. चुनी हुई एक row अभी Instagram पर भेजें', 'sendSelected')
    .addSeparator()
    .addItem('Timer चालू करें', 'timerOn').addItem('Timer बंद करें', 'timerOff')
    .addSeparator().addItem('नई videos की सूची लाएँ', 'loadData').addToUi();
}
function P() { return PropertiesService.getScriptProperties(); }
function sheet() { return SpreadsheetApp.getActive().getSheetByName('Reels'); }

function loadData() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone('Asia/Kolkata');
  const r = UrlFetchApp.fetch(DATA_URL + '?t=' + Date.now(), {muteHttpExceptions: true});
  if (r.getResponseCode() !== 200) throw new Error('सूची नहीं मिली: ' + r.getResponseCode());
  const data = JSON.parse(r.getContentText('UTF-8'));
  let sh = sheet();
  if (!sh) {
    sh = ss.getSheets()[0].setName('Reels');
    sh.getRange(1, 1, 1, 13).setValues([['No', 'Video', 'तारीख़ और समय (IST)', 'Instagram', 'Facebook', 'Caption', 'Instagram स्थिति', 'Instagram link', 'Facebook स्थिति', 'Facebook link', 'Video file', 'Cover (ms)', 'Container']])
      .setFontWeight('bold').setBackground('#7a1f1f').setFontColor('#ffffff');
    sh.setFrozenRows(1); sh.setFrozenColumns(2);
    [50, 240, 160, 80, 80, 380, 200, 240, 160, 200, 120, 80, 140].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  }
  const n = sh.getLastRow();
  const have = n > 1 ? sh.getRange(2, 1, n - 1, 1).getDisplayValues().map(x => x[0]) : [];
  const add = data.filter(d => have.indexOf(d.key) < 0);
  if (add.length) {
    const at = n + 1;
    sh.getRange(at, C.key, add.length, 1).setNumberFormat('@');
    sh.getRange(at, C.time, add.length, 1).setNumberFormat('dd mmm yyyy, hh:mm am/pm');
    sh.getRange(at, C.ig, add.length, 2).insertCheckboxes();
    sh.getRange(at, 1, add.length, 13).setValues(add.map(d => [d.key, d.name, new Date(d.time), !!d.ig, !!d.fb, d.caption, '', '', '', '', d.video, d.cover, '']));
    sh.getRange(at, 1, add.length, 13).setVerticalAlignment('top');
    sh.getRange(at, C.cap, add.length, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    sh.setRowHeights(at, add.length, 24);
  }
  return add.length;
}

function putToken() {
  const ui = SpreadsheetApp.getUi();
  const a = ui.prompt('Token', 'Meta से copy किया हुआ token यहाँ paste करके OK दबाएँ। यह Sheet में कहीं नहीं दिखेगा।', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  const t = a.getResponseText().replace(/\s+/g, '');
  if (t.length < 50) { ui.alert('यह token पूरा नहीं लग रहा। दोबारा copy करें।'); return; }
  P().setProperty('META_TOKEN', t); P().deleteProperty('IG_ID');
  check();
}

function api(method, path, params) {
  const token = P().getProperty('META_TOKEN');
  if (!token) throw new Error('Token नहीं डाला गया है');
  const o = {method: method, muteHttpExceptions: true, headers: {Authorization: 'Bearer ' + token}};
  let url = G + path;
  if (method === 'get') { const q = Object.keys(params || {}).map(k => k + '=' + encodeURIComponent(params[k])).join('&'); if (q) url += '?' + q; }
  else { o.payload = JSON.stringify(params || {}); o.contentType = 'application/json'; }
  const r = UrlFetchApp.fetch(url, o);
  let j; try { j = JSON.parse(r.getContentText()); } catch (e) { throw new Error('Meta का जवाब समझ नहीं आया (' + r.getResponseCode() + ')'); }
  if (j.error) { const e = new Error((j.error.error_user_msg || j.error.message) + ' [' + j.error.code + '/' + (j.error.error_subcode || '') + ']'); e.temp = !!j.error.is_transient || r.getResponseCode() >= 500; throw e; }
  return j;
}

/** हर बार पक्का करता है कि account सिर्फ़ @omkiranbhakti ही है */
function igId() {
  const p = api('get', PAGE_ID, {fields: 'name,instagram_business_account{id,username}'});
  const a = p.instagram_business_account;
  if (!a || a.username !== IG_NAME) throw new Error('Instagram account @' + IG_NAME + ' नहीं है, इसलिए कुछ नहीं भेजा');
  return a.id;
}

function check() {
  const out = [];
  try {
    const p = api('get', PAGE_ID, {fields: 'name,instagram_business_account{id,username}'});
    out.push('Facebook page: ' + p.name);
    out.push('Instagram: @' + (p.instagram_business_account || {}).username);
    const id = igId();
    const l = api('get', id + '/content_publishing_limit', {fields: 'quota_usage'});
    out.push('24 घंटे में भेजी गईं: ' + ((l.data && l.data[0] && l.data[0].quota_usage) || 0));
    out.push('सब ठीक है ✓');
  } catch (e) { out.push('दिक्कत: ' + e.message); }
  out.push('Timer: ' + (isOn() ? 'चालू' : 'बंद'));
  P().setProperty('LAST_CHECK', out.join(' | '));
  log(out.join(' | '));
  try { SpreadsheetApp.getUi().alert(out.join('\n')); } catch (e) {}
  return out.join('\n');
}

function log(m) {
  const ss = SpreadsheetApp.getActive();
  const l = ss.getSheetByName('Log') || ss.insertSheet('Log');
  l.insertRowBefore(1); l.getRange(1, 1, 1, 2).setValues([[Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd MMM HH:mm:ss'), m]]);
  if (l.getLastRow() > 300) l.deleteRows(301, l.getLastRow() - 300);
}

function isOn() { return ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'tick'); }
function timerOff() { ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(t); }); log('Timer बंद'); }
function timerOn() { timerOff(); ScriptApp.newTrigger('tick').timeBased().everyMinutes(5).create(); log('Timer चालू'); }

function tick() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const sh = sheet(), n = sh.getLastRow() - 1; if (n < 1) return;
    const rows = sh.getRange(2, 1, n, 13).getValues(), now = Date.now();
    let id = null;
    for (let i = 0; i < n; i++) {
      const r = rows[i], st = String(r[C.igSt - 1]);
      if (r[C.ig - 1] !== true || !(r[C.time - 1] instanceof Date)) continue;
      if (st === S.done || st === S.missed || st.indexOf(S.err) === 0) continue;
      const t = r[C.time - 1].getTime();
      if (now < t - 20 * 60000) continue;
      if (!st && now > t + LATE_HOURS * 3600000) { sh.getRange(i + 2, C.igSt).setValue(S.missed); log(r[1] + ': ' + S.missed); continue; }
      id = id || igId();
      step(sh, i + 2, id, t);
      if (Date.now() - now > 200000) break;
    }
  } catch (e) { log('Timer में दिक्कत: ' + e.message); mailOnce(e.message); }
  finally { lock.releaseLock(); }
}

/** एक row को एक क़दम आगे बढ़ाता है। दोबारा post न हो, इसलिए हर क़दम पहले Sheet में लिखा जाता है। */
function step(sh, row, id, t) {
  const r = sh.getRange(row, 1, 1, 13).getValues()[0], name = r[1];
  const set = (c, v) => { sh.getRange(row, c).setValue(v); SpreadsheetApp.flush(); };
  let box = String(r[C.box - 1] || '').replace(/^c/, '');
  try {
    if (!box) {
      const p = {media_type: 'REELS', video_url: String(r[C.video - 1]), caption: String(r[C.cap - 1]), share_to_feed: true, is_ai_generated: true};
      if (Number(r[C.cover - 1]) > 0) p.thumb_offset = Number(r[C.cover - 1]);
      box = api('post', id + '/media', p).id;
      set(C.box, 'c' + box); set(C.igSt, S.making); log(name + ': Instagram पर तैयार हो रही है');
      Utilities.sleep(30000);
    }
    let s = {};
    for (let k = 0; k < 6; k++) { s = api('get', box, {fields: 'status_code,status'}); if (s.status_code !== 'IN_PROGRESS') break; Utilities.sleep(20000); }
    if (s.status_code === 'PUBLISHED') { if (r[C.igSt - 1] !== S.done) set(C.igSt, S.done); return true; }
    if (s.status_code === 'IN_PROGRESS') return false;
    if (s.status_code !== 'FINISHED') throw new Error('Instagram ने video नहीं ली: ' + (s.status || s.status_code));
    const wait = t - Date.now();
    if (wait > 240000) return false;
    if (wait > 0) Utilities.sleep(wait);
    if (sh.getRange(row, C.ig).getValue() !== true) return false;
    set(C.igSt, S.sending);
    const m = api('post', id + '/media_publish', {creation_id: box});
    set(C.igSt, S.done); log(name + ': पोस्ट हो गई');
    try { set(C.igLink, api('get', m.id, {fields: 'permalink'}).permalink); } catch (e) {}
    return true;
  } catch (e) {
    log(name + ': ' + e.message);
    if (e.temp) return false;
    set(C.igSt, S.err + e.message); mailOnce(name + ': ' + e.message);
    return false;
  }
}

function sendSelected() {
  const ui = SpreadsheetApp.getUi(), sh = sheet(), row = sh.getActiveRange().getRow();
  if (SpreadsheetApp.getActiveSheet().getName() !== 'Reels' || row < 2) { ui.alert('पहले "Reels" में एक row चुनें।'); return; }
  const r = sh.getRange(row, 1, 1, 13).getValues()[0];
  if (r[C.igSt - 1] === S.done) { ui.alert('यह पहले ही पोस्ट हो चुकी है।'); return; }
  if (r[C.ig - 1] !== true) { ui.alert('इस row में Instagram ☑ नहीं है।'); return; }
  if (ui.alert('अभी @' + IG_NAME + ' पर जाएगी:\n\n' + r[1], ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) { ui.alert('Timer चल रहा है, 2 मिनट बाद करें।'); return; }
  let ok = false;
  try { const id = igId(); for (let k = 0; k < 2 && !ok; k++) ok = step(sh, row, id, 0); } catch (e) { log(e.message); } finally { lock.releaseLock(); }
  ui.alert(ok ? 'पोस्ट हो गई ✓' : 'अभी नहीं गई: ' + (sh.getRange(row, C.igSt).getValue() || 'Log देखें'));
}

function mailOnce(m) {
  const k = 'MAIL_' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyyMMddHH');
  if (P().getProperty('LAST_MAIL') === k) return;
  P().setProperty('LAST_MAIL', k);
  try { MailApp.sendEmail(MAIL, 'OKB Reel Scheduler में दिक्कत', m + '\n\n' + SpreadsheetApp.getActive().getUrl()); } catch (e) {}
}
