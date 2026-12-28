'use strict';
/* نظام الغسيل الكلوي — تطبيق أوفلاين. البيانات على الجهاز فقط. */
const KEY = 'ghasil_v1';
const APP_VERSION = 99;
const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const EXIT_REASONS = ['انقطاع','وفاه','نقل','زرع'];
const DEFAULT_SETTINGS = {
  header1: '',
  header2: 'مستشفى النوبارية المركزي',
  version: 1
};
let S = null;

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
function todayISO(){ const d = new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
function fmt(iso){ if(!iso) return '—'; const p = String(iso).slice(0,10).split('-'); if(p.length!==3) return iso; return p[2]+'/'+p[1]+'/'+p[0]; }
function fmtShort(iso){ if(!iso) return ''; const p = String(iso).slice(0,10).split('-'); return p[2]+'/'+p[1]; }
function isoOf(y,m,d){ return y+'-'+pad(m)+'-'+pad(d); }
function lastDay(y,m){ return new Date(y, m, 0).getDate(); }
function parseAnyDate(v){
  if(!v) return '';
  if(v instanceof Date){ return v.getFullYear()+'-'+pad(v.getMonth()+1)+'-'+pad(v.getDate()); }
  if(typeof v === 'number'){ const d = new Date(Math.round((v - 25569) * 86400 * 1000)); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
  const t = String(v).trim().replace(/\./g,'');
  let m = t.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if(m) return m[3]+'-'+pad(+m[2])+'-'+pad(+m[1]);
  m = t.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if(m) return m[1]+'-'+pad(+m[2])+'-'+pad(+m[3]);
  return '';
}
function txt(v){ return v==null ? '' : String(v).replace(/\s+/g,' ').trim(); }
function code(v){ if(v==null) return ''; let t = String(v).replace(/\s+/g,''); t = t.replace(/\.0+$/,''); return t; }
function phone(v){ let d = code(v); if(d.length===10 && d[0]==='1') d = '0'+d; return d; }

/* ---------- state ---------- */
function blankState(){
  return { v:1, patients:[], archive:[], renew:[], gov:[], sessions:{}, msess:{}, settings:Object.assign({}, DEFAULT_SETTINGS) };
}
function splitGovName(raw){
  const t = txt(raw);
  const m = t.match(/\(\s*([^)]+?)\s*\)\s*$/);
  if(!m) return { name:t, gov:'' };
  const g0 = txt(m[1]);
  if(!/نفق|دولة|تأمين|تامين|تعاقد|جيش|شرطة|بترول|صحة|جامعة|معاش/.test(g0)) return { name:t, gov:'' };
  const gov = g0.replace(/^نفقه/, 'نفقة').replace(/^تامين/, 'تأمين');
  const nm = txt(t.slice(0, m.index));
  return { name: nm || t, gov: gov };
}
function load(){
  try{ const raw = localStorage.getItem(KEY); S = raw ? JSON.parse(raw) : blankState(); }
  catch(e){
    try{ const bak = localStorage.getItem(KEY + '_bak'); S = bak ? JSON.parse(bak) : blankState(); }
    catch(e2){ S = blankState(); }
  }
  if(!S.patients) S = blankState();
  S.settings = Object.assign({}, DEFAULT_SETTINGS, S.settings || {});
  if(S.settings.header2 === 'إدارة الحاج عيد ابو جبل') S.settings.header2 = DEFAULT_SETTINGS.header2;
  if(S.settings.header1 === 'محاسب محمد سيد عبدالسلام 01111408856' || S.settings.header1 === 'محاسب 01111408856') S.settings.header1 = DEFAULT_SETTINGS.header1;
  if(!S.sessions) S.sessions = {};
  if(!S.msess) S.msess = {};
  if(!Array.isArray(S.gov)) S.gov = [];
  let cleaned = 0;
  S.patients.forEach(p => {
    const r = splitGovName(p.name || '');
    if(!r.gov) return;
    p.name = r.name;
    if(!S.gov.find(g => g.nid === p.nid)) S.gov.push({ nid:p.nid, name:r.name, g:r.gov });
    cleaned++;
  });
  if(cleaned) save();
  return S;
}
function save(){
  try{
    const raw = JSON.stringify(S);
    localStorage.setItem(KEY + '_bak', raw);
    localStorage.setItem(KEY, raw);
  }catch(e){ alert('مساحة التخزين على التليفون مليانة — نزّل نسخة احتياطية'); }
}

function nextId(){ return S.patients.reduce((a,p)=>Math.max(a, p.id||0), 0) + 1; }

/* ---------- computed ---------- */
function statusOf(p){
  if(p.exitReason) return { k:'exit', label:'خارج', cls:'p-exit' };
  if(!p.end) return { k:'none', label:'بدون قرار', cls:'p-none' };
  const t = todayISO();
  if(p.end < t) return { k:'exp', label:'منتهي', cls:'p-exp' };
  const dl = Math.round((new Date(p.end) - new Date(t)) / 86400000);
  if(dl <= 30) return { k:'near', label:'قرب ينتهي', cls:'p-near' };
  return { k:'ok', label:'سليم', cls:'p-saleem' };
}
function daysLeft(p){ if(!p.end) return null; return Math.round((new Date(p.end) - new Date(todayISO())) / 86400000); }
function govOf(nid){ const g = S.gov.find(x => x.nid === nid); return g ? g.g : ''; }
function govLabel(raw){
  const t = String(raw || '').trim();
  if(!t) return { rank: 9, label: 'بدون جهة' };
  if(/نفق/.test(t)) return { rank: 1, label: 'نفقة دولة' };
  if(/تأمين|تامين/.test(t)) return { rank: 2, label: 'تأمين صحي' };
  if(/تعاقد/.test(t)) return { rank: 3, label: 'تعاقد' };
  return { rank: 4, label: t };
}
function govOfPatient(p){ return govLabel(govOf(p.nid)); }
function sortByGov(list){
  return list.slice().sort((x, y) => {
    const gx = govOfPatient(x), gy = govOfPatient(y);
    if(gx.rank !== gy.rank) return gx.rank - gy.rank;
    return String(x.name || '').localeCompare(String(y.name || ''), 'ar');
  });
}
function govNames(){ return Array.from(new Set(S.gov.map(g => (g.g||'').trim()).filter(Boolean))).sort(); }
function syncGov(oldNid, nid, g, name){
  const val = (g||'').trim();
  let e = oldNid ? S.gov.find(x => x.nid === oldNid) : null;
  if(!e) e = S.gov.find(x => x.nid === nid);
  if(!e){
    if(!val) return;
    S.gov.push({ nid:nid, name:name, g:val });
    return;
  }
  e.nid = nid; e.name = name; e.g = val;
}
function syncPatientEverywhere(nid, oldNid, name){
  const ids = [String(nid)];
  if(oldNid) ids.push(String(oldNid));
  const hit = x => ids.indexOf(String(x.nid)) >= 0;
  (S.renew || []).forEach(r => { if(hit(r)){ r.nid = nid; if(name) r.name = name; } });
  (S.archive || []).forEach(a => { if(hit(a)){ a.nid = nid; if(name) a.name = name; } });
  (S.gov || []).forEach(g => { if(hit(g)){ g.nid = nid; if(name) g.name = name; } });
}
function activePatients(){ return S.patients.filter(p => !p.exitReason); }
function activeInMonth(y, m){
  const first = isoOf(y, m, 1), last = isoOf(y, m, lastDay(y, m));
  return S.patients.filter(p => {
    if(p.exitReason && p.exitDate && p.exitDate < first) return false;
    if(p.start && p.start > last) return false;
    if(p.end && p.end < first) return false;
    return true;
  });
}

/* المرضى الشغالين (مش خارج ومش منتهي) — دول اللي بيطلعوا في بيان الشهر، ولو مفيش جلسات يبقى ٠ */
function currentPatients(){
  const any = S.patients.some(p => p.cur === true);
  if(any) return S.patients.filter(p => p.cur === true && !p.exitReason);
  return S.patients.filter(p => !p.exitReason && statusOf(p).k !== 'exp');
}
function monthPatients(y, m){ return currentPatients(); }
function sessKey(nid, y, m){ return nid+'|'+y+'|'+m; }
function sessionsOf(nid, y, m){ return S.sessions[sessKey(nid,y,m)] || []; }
function sessionMonths(nid){
  const fromArr = {}, fromFile = {};
  const pre = String(nid) + '|';
  Object.keys(S.sessions || {}).forEach(k => {
    if(k.indexOf(pre) !== 0) return;
    const p2 = k.split('|');
    const key = p2[1] + '-' + pad(+p2[2]);
    fromArr[key] = (fromArr[key] || 0) + (S.sessions[k] || []).length;
  });
  const o = (S.msess || {})[nid] || {};
  Object.keys(o).forEach(k => { fromFile[k] = (+o[k] || 0); });
  const keys = Array.from(new Set(Object.keys(fromArr).concat(Object.keys(fromFile))));
  return keys.map(k => {
    const p2 = k.split('-');
    const c = (fromArr[k] != null && fromArr[k] > 0) ? fromArr[k] : (fromFile[k] || 0);
    return { y: +p2[0], m: +p2[1], c: c };
  }).filter(x => x.c > 0).sort((a2, b2) => (b2.y * 12 + b2.m) - (a2.y * 12 + a2.m));
}
function monthsLine(nid){
  const sm = sessionMonths(nid);
  if(!sm.length) return '';
  const tot = sm.reduce((x, v) => x + v.c, 0);
  const shown = sm.slice(0, 6).map(x => MONTHS[x.m - 1] + ' ' + x.y + ' (' + x.c + ')').join(' · ');
  const more = sm.length > 6 ? (' · +' + (sm.length - 6) + ' شهر قبل كده') : '';
  return '<div class="meta" style="font-size:11.5px;line-height:1.55;color:#4E6068">' +
    'الجلسات المسجلة: <b>' + tot + '</b> — ' + shown + more + '</div>';
}
function totalSessions(nid){
  let n = 0;
  const pre = String(nid) + '|';
  Object.keys(S.sessions || {}).forEach(k => {
    if(k.indexOf(pre) === 0) n += (S.sessions[k] || []).length;
  });
  const o = (S.msess || {})[nid];
  if(o) Object.keys(o).forEach(k => { n += (+o[k] || 0); });
  return n;
}
function mkey(y, m){ return y + '-' + pad(m); }
function monthlyFromFile(nid, y, m){
  const o = (S.msess || {})[nid];
  if(!o) return 0;
  const v = o[mkey(y,m)];
  return typeof v === 'number' ? v : (+v || 0);
}
function fileMonthStats(y, m){
  const k = mkey(y,m);
  let patients = 0, sessions = 0;
  Object.keys(S.msess || {}).forEach(nid => {
    const v = (S.msess[nid] || {})[k];
    const n = typeof v === 'number' ? v : (+v || 0);
    if(n > 0){ patients++; sessions += n; }
  });
  return { patients, sessions };
}
function monthCount(nid, y, m){
  const d = sessionsOf(nid, y, m).length;
  return d || monthlyFromFile(nid, y, m);
}
function fileMonthList(y, m){ return S.patients.filter(p => monthlyFromFile(p.nid, y, m) > 0); }
function statement(nid, y, m){
  const days = sessionsOf(nid, y, m).slice().sort((a,b)=>a-b);
  if(!days.length) return '';
  return 'تم عمل ' + days.length + ' جلسة غسيل كلوي شهر ' + MONTHS[m-1] + ' ' + y + '\nيوم (' + days.join('، ') + ')';
}
function versionLabel(){ return 'الإصدار ' + String(APP_VERSION).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); }

/* ---------- modal ---------- */
let __seenErrs = {};
window.addEventListener('error', function(ev){
  try{
    const m = ev && ev.message ? String(ev.message) : '';
    if(!m || __seenErrs[m]) return;
    __seenErrs[m] = 1;
    alert('خطأ غير متوقع: ' + m);
  }catch(e){}
});
function openModal(html){ $('#modalBody').innerHTML = html; $('#modal').classList.remove('hidden'); }
function closeModal(){ $('#modal').classList.add('hidden'); $('#modalBody').innerHTML = ''; }
$('#modal').addEventListener('click', e => { if(e.target.id === 'modal') closeModal(); });

/* ---------- router ---------- */
const TABS = [
  { id:'current',   ic:'💧', l:'مرضى حالين' },
  { id:'monthly',   ic:'🗓️', l:'تقرير شهري' },
  { id:'patients',  ic:'👥', l:'المرضى' },
  { id:'ks',        ic:'🧾', l:'كشف حساب' },
  { id:'more',      ic:'☰',  l:'المزيد' }
];
let route = 'patients';
const NOWY = new Date().getFullYear(), NOWM = new Date().getMonth()+1;
let ui = { pq:'', pfilter:'all', cq:'', mY:NOWY, mM:NOWM, sq:'', afilter:'all', pFrom:'', pTo:'', pDf:'end',
  ksQ:'', ksNid:'', ksFY: NOWY, ksFM: 1, ksTY: NOWY, ksTM: NOWM };

function saveNav(){
  try{ sessionStorage.setItem('ghasil_nav', JSON.stringify({ route: route, ui: ui, y: (window.scrollY||0) })); }catch(e){}
  try{
    if(history.replaceState && location.hash !== '#' + route) history.replaceState(null, '', '#' + route);
  }catch(e){}
}
function go(r){
  route = r;
  try{ if(history.replaceState) history.replaceState(null, '', '#' + r); }catch(e){ location.hash = r; }
  window.scrollTo(0,0); render();
}
function renderTabs(){
  $('#tabs').style.gridTemplateColumns = 'repeat(' + TABS.length + ',1fr)';
  $('#tabs').classList.toggle('many', TABS.length > 5);
  $('#tabs').innerHTML = TABS.map(t =>
    '<button data-act="go" data-r="'+t.id+'" class="'+(route===t.id?'on':'')+'"><span class="ic">'+t.ic+'</span>'+t.l+'</button>'
  ).join('');
}
function render(){
  renderTabs();
  $('#ver').textContent = versionLabel();
  const v = $('#view');
  if(route==='patients') v.innerHTML = viewPatients();
  else if(route==='current') v.innerHTML = viewCurrent();
  else if(route==='monthly') v.innerHTML = viewMonthly();
  else if(route==='more') v.innerHTML = viewMore();
  else if(route==='gov') v.innerHTML = viewGov();
  else if(route==='archive') v.innerHTML = viewArchive();
  else if(route==='renew') v.innerHTML = viewRenew();
  else if(route==='search') v.innerHTML = viewSearch();
  else if(route==='dash') v.innerHTML = viewDash();
  else if(route==='ks') v.innerHTML = viewKS();
  else if(route==='settings') v.innerHTML = viewSettings();
  else if(route==='expiring') v.innerHTML = viewExpiring();
  else v.innerHTML = viewPatients();
  saveNav();
}

/* ---------- patients ---------- */
function dateFieldOf(p){
  if(ui.pDf==='start') return p.start || '';
  if(ui.pDf==='exit') return p.exitDate || '';
  return p.end || '';
}
function dateFilterActive(){ return !!(ui.pFrom || ui.pTo); }
function dateFilterLabel(){
  const which = ui.pDf==='start' ? 'بداية القرار' : (ui.pDf==='exit' ? 'تاريخ الخروج' : 'انتهاء القرار');
  const f = ui.pFrom ? fmt(ui.pFrom) : '', t = ui.pTo ? fmt(ui.pTo) : '';
  let r = '';
  if(f && t) r = 'من ' + f + ' إلى ' + t;
  else if(f) r = 'من ' + f;
  else if(t) r = 'حتى ' + t;
  else return 'كل المرضى';
  return r + ' (' + which + ')';
}
function filteredPatients(){
  const q = ui.pq.trim();
  let list = S.patients.slice();
  if(ui.pfilter==='active') list = list.filter(p => !p.exitReason);
  if(dateFilterActive()){
    list = list.filter(p => {
      const v = dateFieldOf(p);
      if(!v) return false;
      if(ui.pFrom && v < ui.pFrom) return false;
      if(ui.pTo && v > ui.pTo) return false;
      return true;
    });
  }
  if(q){
    list = list.filter(p => (p.name||'').includes(q) || (p.nid||'').includes(q) || (p.user||'').includes(q));
  }
  return list;
}
function expiringWindow(){
  const t = todayISO();
  const d = new Date(t + 'T00:00:00');
  const y = d.getFullYear(), m = d.getMonth() + 1;
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
  return {
    today: t,
    curStart: isoOf(y, m, 1),
    curEnd: isoOf(y, m, lastDay(y, m)),
    nextEnd: isoOf(ny, nm, lastDay(ny, nm)),
    curLabel: MONTHS[m-1] + ' ' + y,
    nextLabel: MONTHS[nm-1] + ' ' + ny
  };
}
function expiringRows(){
  const w = expiringWindow();
  const out = [];
  /* المصدر: تاب «مرضى حالين» بس — مش شيت التجديد ولا الأرشيف */
  currentPatients().forEach(p => {
    if(!p.end) return;
    if(p.end < w.curStart || p.end > w.nextEnd) return;
    const days = Math.round((new Date(p.end + 'T00:00:00') - new Date(w.today + 'T00:00:00')) / 86400000);
    let label, cls;
    if(days < 0){ label = 'منتهي'; cls = 'p-exp'; }
    else if(days === 0){ label = 'ينتهي النهاردة'; cls = 'p-near'; }
    else { label = 'قرب ينتهي'; cls = 'p-near'; }
    out.push({
      p: p, name: p.name, nid: p.nid, end: p.end, days: days,
      thisMonth: p.end <= w.curEnd, label: label, cls: cls,
      file: p.sysCode || p.user || '', dec: p.dec || '', sess: totalSessions(p.nid), inRenew: false
    });
  });
  out.sort((a,b) => (a.end < b.end ? -1 : (a.end > b.end ? 1 : 0)));
  return out;
}
function daysText(d){
  if(d < 0) return 'متأخر ' + Math.abs(d) + ' يوم';
  if(d === 0) return 'باقي ٠ يوم';
  return 'باقي ' + d + ' يوم';
}
function viewExpiring(){
  const w = expiringWindow();
  const rows = expiringRows();
  const late = rows.filter(r => r.days < 0).length;
  const soon = rows.length - late;
  const body = rows.map(r =>
    '<div class="rowline"'+(r.p ? ' data-act="edit" data-id="'+r.p.id+'"' : '')+'>'+
      '<div style="min-width:0"><div class="nm">'+esc(r.name)+'</div>'+
        '<div class="meta">'+esc(r.nid)+(r.file ? (' · ملف '+esc(r.file)) : '')+(r.dec ? (' · قرار '+esc(r.dec)) : '')+' · ينتهي '+fmt(r.end)+' · <b>'+daysText(r.days)+'</b></div>'+
        '<div class="meta">جلسات مسجّلة: <b>'+r.sess+'</b> · '+(r.thisMonth ? w.curLabel : w.nextLabel)+(r.inRenew ? ' · في ملف التجديد' : '')+'</div></div>'+
      '<div class="side"><span class="pill '+r.cls+'">'+r.label+'</span></div></div>').join('');
  return '<h2>قرارات منتهية وقرب تنتهي</h2>'+
    '<div class="sub">من تاب «مرضى حالين» بس: قرارات '+esc(w.curLabel)+' اللي خلصت وماتجددتش + كل اللي بينتهي في '+esc(w.nextLabel)+' لحد آخر الشهر — مرتبة بتاريخ الانتهاء</div>'+
    '<div class="btns" style="margin-bottom:10px">'+
      '<button class="btn teal sm" data-act="expiringXlsx">📊 تصدير إكسل</button>'+
      '<button class="btn ghost sm" data-act="expiringPdf">🖨️ تصدير PDF للطباعة</button>'+
    '</div>'+
    '<div class="card" style="padding:10px;margin-bottom:10px">'+
      '<div style="display:flex;gap:8px;justify-content:space-between;text-align:center">'+
        '<div style="flex:1"><div style="font-size:20px;font-weight:900;color:#B3261E">'+late+'</div><div class="sub">منتهي</div></div>'+
        '<div style="flex:1"><div style="font-size:20px;font-weight:900;color:#B26A00">'+soon+'</div><div class="sub">لسه بينتهي</div></div>'+
        '<div style="flex:1"><div style="font-size:20px;font-weight:900;color:#1B5E6E">'+rows.length+'</div><div class="sub">الإجمالي</div></div>'+
      '</div></div>'+
    (body || '<div class="empty">مفيش قرارات في الفترة دي</div>')+
    '<div class="sub" style="text-align:center;margin-top:8px">دوس على أي حالة تفتحها وتجددها</div>';
}
function expiringTableHtml(){
  const w = expiringWindow();
  const rows = expiringRows();
  const h2 = S.settings.header2 || 'مستشفى النوبارية المركزي';
  const late = rows.filter(r => r.days < 0).length;
  const th = ['م','الاسم','الرقم القومي','رقم القرار','انتهاء القرار','الأيام','الحالة'];
  const head = '<tr>' + th.map(t => '<th style="background:#12343F;color:#fff;font-size:11px;font-weight:800;padding:6px 4px;border:1px solid #12343F;text-align:center">'+t+'</th>').join('') + '</tr>';
  const body = rows.map((r,i) => {
    const bg = i % 2 ? '#F4F9FA' : '#FFFFFF';
    const lateTxt = r.days < 0 ? ('متأخر ' + Math.abs(r.days) + ' يوم') : (r.days === 0 ? 'النهاردة' : ('باقي ' + r.days + ' يوم'));
    const cells = [i+1, r.name, r.nid, r.dec || '—', fmt(r.end), lateTxt, r.label];
    return '<tr>' + cells.map((c,k) => {
      const st = 'font-size:10.5px;padding:5px 4px;border:1px solid #9FB8BF;background:'+bg+';'+
        (k===1 ? 'text-align:right;font-weight:700' : 'text-align:center')+
        (k===5 && r.days < 0 ? ';color:#B3261E;font-weight:800' : '')+
        (k===6 ? ';font-weight:800' : '');
      return '<td style="'+st+'">'+esc(c)+'</td>';
    }).join('') + '</tr>';
  }).join('');
  return '<div style="direction:rtl;font-family:Arial,Tahoma,sans-serif;color:#12343F;background:#fff">'+
    '<div style="border-bottom:2px solid #1B5E6E;padding-bottom:6px;margin-bottom:8px;text-align:center">'+
      '<div style="font-size:17px;font-weight:900">'+esc(h2)+'</div>'+
      '<div style="font-size:13px;font-weight:800;margin-top:2px">قرارات منتهية وقرب تنتهي</div>'+
      '<div style="font-size:11px;color:#5A6672;margin-top:2px">من مرضى حالين: '+esc(w.curLabel)+' اللي خلصت وماتجددتش + كل اللي بينتهي في '+esc(w.nextLabel)+' · تاريخ التقرير: '+fmt(w.today)+'</div>'+
    '</div>'+
    '<div style="font-size:11px;margin-bottom:6px">عدد الحالات: <b>'+rows.length+'</b> — منتهي: <b style="color:#B3261E">'+late+'</b> — لسه بينتهي: <b>'+ (rows.length-late) +'</b></div>'+
    '<table style="width:100%;border-collapse:collapse;table-layout:fixed">'+
      '<colgroup><col style="width:5%"><col style="width:30%"><col style="width:17%"><col style="width:16%"><col style="width:12%"><col style="width:11%"><col style="width:9%"></colgroup>'+
      '<thead>'+head+'</thead><tbody>'+body+'</tbody></table>'+
    '<div style="font-size:9.5px;color:#5A6672;margin-top:6px;text-align:center">الأيام: بالسالب = متأخر</div>'+
  '</div>';
}
function expiringXlsx(){
  if(typeof XLSX === 'undefined'){ alert('مكتبة الإكسل مش محمّلة'); return; }
  const rows = expiringRows();
  if(!rows.length){ alert('مفيش حالات في التقرير'); return; }
  const w = expiringWindow();
  const aoa = [
    [scell((S.settings.header2 || 'مستشفى النوبارية المركزي') + ' — قرارات منتهية وقرب تنتهي')],
    [scell('من مرضى حالين: قرارات ' + w.curLabel + ' اللي خلصت وماتجددتش + كل اللي بينتهي في ' + w.nextLabel + ' — تاريخ التقرير: ' + fmt(w.today) + ' — عدد الحالات: ' + rows.length)],
    ['م','الاسم','الرقم القومي','رقم الملف','رقم القرار','انتهاء القرار','الحالة','الأيام (سالب = متأخر)','عدد الجلسات','الشهر'].map(scell)
  ];
  rows.forEach((r,i) => {
    aoa.push([i+1, scell(r.name), scell(r.nid), scell(r.file), scell(r.dec), fmt(r.end), scell(r.label), r.days, r.sess, scell(r.thisMonth ? w.curLabel : w.nextLabel)]);
  });
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [5,30,17,14,15,13,15,12,11,14].map(x => ({wch:x}));
  ws['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:9} }, { s:{r:1,c:0}, e:{r:1,c:9} }];
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views:[{ RTL:true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'قرارات منتهية');
  window.__fitExtra = [{ name:'قرارات منتهية', lastRow: aoa.length, lastCol:'J', orientation:'landscape' }];
  xlsxSaveWithPickers(wb, 'قرارات منتهية وقرب تنتهي.xlsx');
}
async function expiringPdf(){
  const rows = expiringRows();
  if(!rows.length){ alert('مفيش حالات في التقرير'); return; }
  if(typeof html2canvas === 'undefined' || !window.jspdf){ window.print(); return; }
  showToast('بجهّز الـPDF…');
  const el = document.getElementById('printArea');
  const prev = el.getAttribute('style') || '';
  document.body.classList.add('preview-print');
  el.setAttribute('style', prev + ';position:fixed;left:-10000px;top:0;display:block;width:1000px;background:#fff;padding:14px');
  el.innerHTML = expiringTableHtml();
  let cv;
  try{
    cv = await html2canvas(el, { scale:1.7, backgroundColor:'#ffffff', logging:false, windowWidth:1000 });
  }catch(e){
    el.setAttribute('style', prev); el.innerHTML = '';
    document.body.classList.remove('preview-print');
    alert('حصلت مشكلة في تجهيز الـPDF: ' + ((e && e.message) || e));
    return;
  }
  el.setAttribute('style', prev);
  el.innerHTML = '';
  document.body.classList.remove('preview-print');
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation:'portrait', unit:'mm', format:'a4' });
  const pw = 210, ph = 297, m = 7, imgW = pw - m*2, maxH = ph - m*2;
  const imgH = cv.height * imgW / cv.width;
  if(imgH <= maxH){
    pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', m, m + (maxH - imgH)/2, imgW, imgH);
  } else {
    const pageHpx = Math.floor(cv.height * maxH / imgH);
    let off = 0, first = true;
    while(off < cv.height){
      const h = Math.min(pageHpx, cv.height - off);
      const c2 = document.createElement('canvas');
      c2.width = cv.width; c2.height = h;
      const ctx = c2.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c2.width, c2.height);
      ctx.drawImage(cv, 0, off, cv.width, h, 0, 0, cv.width, h);
      if(!first) pdf.addPage();
      first = false;
      pdf.addImage(c2.toDataURL('image/jpeg', 0.92), 'JPEG', m, m, imgW, h * imgW / cv.width);
      off += h;
    }
  }
  await saveBytes(pdf.output('blob'), 'قرارات منتهية وقرب تنتهي.pdf', 'application/pdf');
}
function viewPatients(){
  const list = filteredPatients();
  const rows = list.slice(0, 300).map(p => {
    const st = statusOf(p);
    return '<div class="rowline" data-act="edit" data-id="'+p.id+'">'+
      '<div style="min-width:0"><div class="nm">'+esc(p.name)+'</div>'+
      '<div class="meta">'+esc(p.nid)+' · '+esc(p.user||'بدون يوزر')+' · '+(p.end?('ينتهي '+fmt(p.end)):'بدون تاريخ')+'</div>'+
      monthsLine(p.nid)+
      (p.notes?'<div class="meta" style="color:#2E7D32">'+esc(p.notes)+'</div>':'')+'</div>'+
      '<div class="side"><span class="pill '+st.cls+'">'+st.label+'</span></div></div>';
  }).join('');
  return ''+
  '<div class="btns" style="margin-bottom:10px">'+
    '<label class="btn ghost sm filelabel">📥 رفع ملف الجلسات'+
      '<input type="file" class="fileinput" data-mode="sess" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel">'+
    '</label>'+
  '</div>'+
  (rows || '<div class="empty">مفيش مرضى</div>')+
  '<div class="sub" style="text-align:center;margin-top:8px">بيظهر '+Math.min(list.length,300)+' من '+list.length+'</div>';
}
function viewCurrent(){
  const all = currentPatients();
  const q = (ui.cq || '').trim();
  let list = all;
  if(q) list = list.filter(p => (p.name||'').includes(q) || (p.nid||'').includes(q) || (p.user||'').includes(q));
  const rows = list.slice(0, 300).map(p => {
    const st = statusOf(p);
    return '<div class="rowline" data-act="edit" data-id="'+p.id+'">'+
      '<div style="min-width:0"><div class="nm">'+esc(p.name)+'</div>'+
      '<div class="meta">'+esc(p.nid)+' · '+esc(p.user||'بدون يوزر')+' · '+(p.end?('ينتهي '+fmt(p.end)):'بدون تاريخ')+'</div>'+
      monthsLine(p.nid)+
      (p.notes?'<div class="meta" style="color:#2E7D32">'+esc(p.notes)+'</div>':'')+'</div>'+
      '<div class="side"><span class="pill '+st.cls+'">'+st.label+'</span></div></div>';
  }).join('');
  const at = S.settings.curAt ? ('آخر رفع: '+fmt(S.settings.curAt)) : 'لسه ما اترفعش ملف';
  const empty = S.settings.curAt ? 'مفيش مرضى حالين في الملف اللي اترفع' : 'ارفع ملف المرضى اللي بيغسلوا (إكسل) عشان التاب يبان';
  return ''+
  '<div class="card" style="padding:12px;margin-bottom:10px;background:#EAF6F3;border:1px solid #CBE7E0">'+
    '<div style="font-size:14px;font-weight:800;color:#12343F">عدد المرضى الحاليين: <span style="font-size:18px;color:#2E9E8F">'+all.length+'</span></div>'+
    '<div class="sub" style="margin:4px 0 0">اللي في ملف المرضى اللي بيغسلوا — '+esc(at)+'</div>'+
  '</div>'+
  '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">'+
    '<button class="btn teal sm" data-act="new" style="flex:1 1 30%;white-space:nowrap;padding:9px 6px">+ مريض جديد</button>'+
    '<label class="btn ghost sm filelabel" style="flex:1 1 30%;white-space:nowrap;padding:9px 6px">📥 رفع الملف'+
      '<input type="file" class="fileinput" data-mode="cur" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel">'+
    '</label>'+
    '<button class="btn ghost sm" data-act="go" data-r="expiring" style="flex:1 1 30%;white-space:nowrap;padding:9px 6px">⏰ قرارات منتهية</button>'+
  '</div>'+
  (all.length ? '<div class="searchbar"><input type="text" id="cq" placeholder="ابحث بالاسم أو الرقم القومي أو اليوزر" value="'+esc(ui.cq)+'"></div>' : '')+
  (rows || '<div class="empty">'+esc(empty)+'</div>')+
  (list.length ? '<div class="sub" style="text-align:center;margin-top:8px">بيظهر '+Math.min(list.length,300)+' من '+list.length+'</div>' : '');
}
function kpi(l, n, cls){ return '<div class="kpi '+cls+'"><div class="n">'+n+'</div><div class="l">'+l+'</div></div>'; }
function chip(id, label, cur){ return '<button class="btn '+(cur===id?'':'ghost')+' sm" data-act="pfilter" data-f="'+id+'">'+label+'</button>'; }

function patientForm(id){
  const p = id ? S.patients.find(x => x.id === id) : { id:null, nid:'', name:'', start:'', end:'', dec:'', user:'', pwd:'', mobile:'', exitDate:'', exitReason:'' };
  if(!p) return;
  openModal(
    '<h3>'+(id?'تعديل بيانات':'مريض جديد')+'</h3>'+
    '<div class="sub">الرقم القومي والاسم مطلوبين</div>'+
    '<label>الاسم</label><input type="text" id="f_name" value="'+esc(p.name)+'">'+
    '<label>الرقم القومي</label><input type="text" id="f_nid" inputmode="numeric" value="'+esc(p.nid)+'">'+
    '<div class="grid2">'+
      '<div><label>بداية القرار</label><input type="date" id="f_start" value="'+esc(p.start)+'"></div>'+
      '<div><label>انتهاء القرار</label><input type="date" id="f_end" value="'+esc(p.end)+'"></div>'+
    '</div>'+
    '<label>رقم القرار</label><input type="text" id="f_dec" inputmode="numeric" value="'+esc(p.dec)+'">'+
    '<div class="grid2">'+
      '<div><label>يوزر</label><input type="text" id="f_user" value="'+esc(p.user)+'"></div>'+
      '<div><label>باسورد</label><input type="text" id="f_pwd" value="'+esc(p.pwd)+'"></div>'+
    '</div>'+
    '<label>رقم موبايل اليوزر</label><input type="text" id="f_mobile" inputmode="tel" value="'+esc(p.mobile)+'">'+
    '<label>الجهة</label><input type="text" id="f_gov" list="govlist" placeholder="نفقه دولة / تأمين / ..." value="'+esc(id ? govOf(p.nid) : '')+'">'+
    '<datalist id="govlist">'+govNames().map(g => '<option value="'+esc(g)+'">').join('')+'</datalist>'+
    '<input type="hidden" id="f_oldnid" value="'+esc(id ? p.nid : '')+'">'+
    '<div class="hr"></div>'+
    '<div class="grid2">'+
      '<div><label>تاريخ الخروج</label><input type="date" id="f_xdate" value="'+esc(p.exitDate||'')+'"></div>'+
      '<div><label>سبب الخروج</label><select id="f_xreason"><option value="">— لا يوجد —</option>'+
        EXIT_REASONS.map(r => '<option value="'+r+'"'+(p.exitReason===r?' selected':'')+'>'+r+'</option>').join('')+
      '</select></div>'+
    '</div>'+
    '<div class="btns" style="margin-top:12px">'+
      '<button class="btn teal wide" data-act="pickPdf">📄 ارفع القرار PDF واستخرج البيانات</button>'+
      (id?'<button class="btn ghost wide" data-act="openPdf" data-id="'+id+'">فتح قرار الـPDF المحفوظ</button>':'')+
    '</div>'+
    '<div class="btns" style="margin-top:14px">'+
      '<button class="btn wide" data-act="savePatient" data-id="'+(id||'')+'">حفظ</button>'+
      (id?'<button class="btn ghost" data-act="delPatient" data-id="'+id+'">حذف</button>':'')+
      '<button class="btn ghost" data-act="closeModal">إلغاء</button>'+
    '</div>'
  );
}
function savePatient(id){
  const g = s => { const el = $('#'+s); return el ? el.value.trim() : ''; };
  const name = g('f_name'), nid = code(g('f_nid'));
  if(!name || !nid){ alert('الاسم والرقم القومي مطلوبين'); return; }
  const obj = {
    name, nid, start:g('f_start'), end:g('f_end'), dec:code(g('f_dec')),
    user:g('f_user'), pwd:g('f_pwd'), mobile:g('f_mobile'),
    exitDate:g('f_xdate'), exitReason:g('f_xreason')
  };
  const gv = g('f_gov'), oldNid = g('f_oldnid');
  if(obj.exitReason && !obj.exitDate) obj.exitDate = todayISO();
  if(!obj.exitReason){ obj.exitDate = ''; }
  if(id){
    const p = S.patients.find(x => x.id === +id); Object.assign(p, obj);
    if(route === 'current') p.cur = true;
  } else {
    obj.id = nextId();
    if(route === 'current') obj.cur = true;
    S.patients.push(obj);
  }
  syncGov(oldNid, nid, gv, name);
  syncPatientEverywhere(nid, oldNid, name);
  save(); closeModal(); render();
}

/* ---------- monthly ---------- */
function viewMonthly(){
  const y = ui.mY, m = ui.mM;
  const fstat = fileMonthStats(y, m);
  const list = activeInMonth(y, m);
  const total = list.reduce((a,p) => a + monthCount(p.nid, y, m), 0);
  const rows = list.map(p => {
    const days = sessionsOf(p.nid, y, m);
    const cells = [];
    for(let k=0;k<15;k++){
      const d = days[k];
      cells.push('<button class="slot '+(d?'on':'')+'" data-act="slot" data-nid="'+esc(p.nid)+'" data-i="'+k+'"><small>'+(k+1)+'</small>'+(d?d:'·')+'</button>');
    }
    return '<div class="card" style="padding:9px">'+
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
        '<div style="min-width:0"><div style="font-weight:700;font-size:13.5px">'+esc(p.name)+'</div>'+
        '<div style="font-size:11px;color:#5A6672">'+esc(p.nid)+(monthlyFromFile(p.nid,y,m)?' · من الملف: '+monthlyFromFile(p.nid,y,m)+' جلسة':'')+'</div></div>'+
        '<div style="display:flex;align-items:center;gap:6px;white-space:nowrap">'+
          '<button class="btn ghost sm" data-act="quickDays" data-nid="'+esc(p.nid)+'">✎ الأيام</button>'+
          '<div style="font-size:13px;font-weight:800;color:#1F4E5F">'+monthCount(p.nid, y, m)+' جلسة</div>'+
        '</div>'+
      '</div>'+
      '<div class="slots" style="margin-top:7px">'+cells.join('')+'</div>'+
      (days.length?'<div style="font-size:11px;color:#375623;background:#F1F8EF;border-radius:8px;padding:5px 7px;margin-top:6px">'+esc(statement(p.nid,y,m)).replace(/\n/g,'<br>')+'</div>':'')+
    '</div>';
  }).join('');
  const yOpts = [];
  for(let k = y-2; k <= y+2; k++) yOpts.push('<option value="'+k+'"'+(k===y?' selected':'')+'>'+k+'</option>');
  return ''+
  '<h2>بيان عدد جلسات الغسيل الكلوي — شهري</h2>'+
  '<div class="card" style="padding:10px">'+
    '<div class="grid2">'+
      '<div><label>الشهر</label><select id="mMonth">'+MONTHS.map((mm,i)=>'<option value="'+(i+1)+'"'+(i+1===m?' selected':'')+'>'+mm+'</option>').join('')+'</select></div>'+
      '<div><label>السنة</label><select id="mYear">'+yOpts.join('')+'</select></div>'+
    '</div>'+
    '<div style="display:flex;justify-content:space-between;margin-top:10px;font-size:12.5px;color:#5A6672">'+
      '<span>عدد المرضى في البيان: <b>'+monthPatients(y, m).length+'</b></span><span>إجمالي الجلسات: <b>'+total+'</b></span>'+
    '</div>'+
    (monthPatients(y, m).length ? '' : '<div style="margin-top:6px;font-size:12.5px;color:#B23B3B;font-weight:700">مفيش مرضى شغالين — مفيش بيان يطلع.</div>')+
    (fstat.patients ? '<div style="display:flex;justify-content:space-between;margin-top:4px;font-size:12.5px;color:#1F4E5F">'+
      '<span>من ملف الجلسات: <b>'+fstat.patients+'</b> حالة</span><span><b>'+fstat.sessions+'</b> جلسة</span></div>' : '')+
    '<div class="grid2" style="margin-top:10px;gap:8px">'+
      '<button class="btn teal sm" data-act="exportPdf">حفظ PDF (A4 أفقي)</button>'+
      '<button class="btn teal sm" data-act="exportMonthXls">حفظ إكسل (الشهر)</button>'+
    '</div>'+
    '<div class="btns" style="margin-top:8px">'+
      '<button class="btn sm" data-act="exportStatement">كشف حساب تجهيز</button>'+
      '<label class="btn ghost sm filelabel">📥 رفع ملف الجلسات (إكسل)'+
        '<input type="file" class="fileinput" data-mode="sess" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel">'+
      '</label>'+
      '<button class="btn ghost sm" data-act="exportExcel">تصدير إكسل (كل الشيتات)</button>'+
    '</div>'+
    (fstat.patients ? '<div class="btns" style="margin-top:8px">'+
      '<button class="btn teal sm" data-act="monthFilePdf">بيان الشهر من الملف (PDF)</button>'+
      '<button class="btn ghost sm" data-act="monthFileXls">إكسل للشهر</button>'+
    '</div>' : '')+
  '</div>'+
  (rows || '<div class="empty">مفيش مرضى في الشهر ده</div>');
}
function slotPick(nid, idx){
  const y = ui.mY, m = ui.mM, days = sessionsOf(nid, y, m);
  const p = S.patients.find(x => x.nid === nid) || {};
  openModal(
    '<h3>جلسة رقم '+(idx+1)+'</h3><div class="sub">'+esc(p.name||'')+' — '+MONTHS[m-1]+' '+y+'</div>'+
    '<label>يوم الشهر (1 – '+lastDay(y,m)+')</label>'+
    '<input type="number" id="s_day" min="1" max="'+lastDay(y,m)+'" value="'+(days[idx]||'')+'" inputmode="numeric">'+
    '<div class="btns" style="margin-top:12px">'+
      '<button class="btn" data-act="saveSlot" data-nid="'+esc(nid)+'" data-i="'+idx+'">حفظ</button>'+
      '<button class="btn ghost" data-act="clearSlot" data-nid="'+esc(nid)+'" data-i="'+idx+'">مسح</button>'+
      '<button class="btn ghost" data-act="closeModal">إلغاء</button>'+
    '</div>'
  );
}
function normDigits(str){ return String(str||'').replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0)); }
function parseDaysInput(str, y, m){
  const t = normDigits(str).replace(/[^\d]+/g, ' ').trim();
  if(!t) return [];
  const max = lastDay(y, m), out = [];
  t.split(/\s+/).forEach(x => { const v = parseInt(x, 10); if(v >= 1 && v <= max && out.indexOf(v) < 0) out.push(v); });
  return out.sort((a,b) => a-b).slice(0,15);
}
function quickDays(nid){
  const y = ui.mY, m = ui.mM, days = sessionsOf(nid, y, m);
  const p = S.patients.find(x => x.nid === nid) || {};
  openModal(
    '<h3>كتابة الأيام بسرعة</h3>'+
    '<div class="sub">'+esc(p.name||'')+' — '+MONTHS[m-1]+' '+y+'</div>'+
    '<label>أرقام أيام الشهر (بينهم فاصلة أو مسافة)</label>'+
    '<input type="text" id="qd" inputmode="numeric" placeholder="1، 3، 5، 8" value="'+esc(days.join('، '))+'">'+
    '<div class="sub" style="margin-top:6px">مثال: <b>1، 3، 5، 8</b> — الأرقام العربي أو الإنجليزي زي بعض. لو اليوم مش من الشهر هيتشال لوحده.</div>'+
    '<div class="btns" style="margin-top:12px">'+
      '<button class="btn teal" data-act="saveQuickDays" data-nid="'+esc(nid)+'">حفظ</button>'+
      '<button class="btn ghost" data-act="closeModal">إلغاء</button>'+
    '</div>'
  );
  setTimeout(() => { const el = $('#qd'); if(el){ el.focus(); el.select(); } }, 60);
}
function saveQuickDays(nid){
  const y = ui.mY, m = ui.mM;
  const raw = ($('#qd') || {}).value || '';
  const days = parseDaysInput(raw, y, m);
  S.sessions[sessKey(nid, y, m)] = days;
  save(); closeModal(); render();
  showToast(days.length ? ('اتحفظ ' + days.length + ' جلسة والبيان اتكتب') : 'اتمسحت أيام المريض');
}
function saveSlot(nid, idx){
  const v = parseInt(($('#s_day')||{}).value, 10);
  const y = ui.mY, m = ui.mM, maxd = lastDay(y,m);
  if(!v || v < 1 || v > maxd){ alert('اكتب يوم صحيح من 1 إلى '+maxd); return; }
  const k = sessKey(nid, y, m);
  const arr = (S.sessions[k] || []).slice();
  arr[idx] = v;
  S.sessions[k] = arr.filter(x => x).slice(0,15);
  save(); closeModal(); render();
}
function clearSlot(nid, idx){
  const y = ui.mY, m = ui.mM, k = sessKey(nid,y,m);
  const arr = (S.sessions[k] || []).slice();
  arr.splice(idx,1);
  S.sessions[k] = arr;
  save(); closeModal(); render();
}

/* ---------- decisions ---------- */
function viewDecisions(){
  const list = activePatients().filter(p => p.end).sort((a,b) => a.end < b.end ? -1 : 1);
  const rows = list.map(p => {
    const st = statusOf(p), dl = daysLeft(p);
    return '<div class="rowline" data-act="edit" data-id="'+p.id+'">'+
      '<div style="min-width:0"><div class="nm">'+esc(p.name)+'</div>'+
      '<div class="meta">'+esc(p.nid)+' · ينتهي '+fmt(p.end)+'</div></div>'+
      '<div class="side"><div style="font-weight:800;color:'+(dl<0?'#B00020':(dl<=30?'#B26B00':'#2E7D32'))+'">'+(dl<0?('متأخر '+Math.abs(dl)+' يوم'):(dl+' يوم'))+'</div>'+
      '<span class="pill '+st.cls+'">'+st.label+'</span></div></div>';
  }).join('');
  const noEnd = activePatients().filter(p => !p.end);
  return '<h2>القرارات — الأقرب انتهاءً</h2>'+
    '<div class="sub">'+list.length+' قرار · '+noEnd.length+' مريض بدون تاريخ قرار</div>'+
    (rows || '<div class="empty">مفيش قرارات</div>');
}

/* ---------- more / gov / archive / renew / search / dash / settings ---------- */
function yearOptions(sel){
  const out = [];
  for(let y = 2010; y <= 2030; y++) out.push('<option value="'+y+'"'+(y===sel?' selected':'')+'>'+y+'</option>');
  return out.join('');
}
function ksMonths(){
  const out = [];
  let y = ui.ksFY, m = ui.ksFM;
  const ty = ui.ksTY, tm = ui.ksTM;
  if(y*12 + m > ty*12 + tm) return out;
  let guard = 0;
  while((y*12 + m) <= (ty*12 + tm) && guard++ < 400){ out.push({ y:y, m:m }); m++; if(m > 12){ m = 1; y++; } }
  return out;
}
function ksTotal(){
  const ms = ksMonths();
  let total = 0, monthsWith = 0;
  ms.forEach(mo => { const n = monthlyFromFile(ui.ksNid, mo.y, mo.m); total += n; if(n > 0) monthsWith++; });
  return { total: total, monthsWith: monthsWith, months: ms.length };
}
function viewKS(){
  const q = (ui.ksQ || '').trim();
  const qd = q.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const p = S.patients.find(x => x.nid === ui.ksNid);
  const st = p ? ksTotal() : null;
  let out = '<h2>كشف حساب</h2><div class="sub">اكتب الرقم القومي، حدد الفترة، وطلّع الكشف PDF أو إكسل</div>';
  /* ١) الرقم القومي */
  out += '<div class="card" style="padding:10px">'+
    '<label>الرقم القومي</label>'+
    '<input type="text" id="ks_q" inputmode="numeric" placeholder="اكتب الرقم كامل أو جزء منه" value="'+esc(ui.ksQ)+'">';
  if(p){
    out += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px">'+
        '<div style="min-width:0"><div style="font-weight:700;font-size:14px">'+esc(p.name)+'</div>'+
        '<div style="font-size:11.5px;color:#5A6672">'+esc(p.nid)+' · '+esc(govOfPatient(p).label)+'</div></div>'+
        '<button class="btn ghost sm" data-act="ksClear">تغيير</button>'+
      '</div>';
  }
  out += '</div>';
  /* ٢) الفترة والأزرار — تحت خانة الرقم القومي مباشرة */
  out += '<div class="card" style="padding:10px;margin-top:10px">'+
      '<div class="sub" style="margin:0 0 6px">الفترة</div>'+
      '<div class="grid2">'+
        '<div><label>من شهر</label><select id="ks_fm">'+MONTHS.map((mm,i)=>'<option value="'+(i+1)+'"'+(i+1===ui.ksFM?' selected':'')+'>'+mm+'</option>').join('')+'</select></div>'+
        '<div><label>سنة</label><select id="ks_fy">'+yearOptions(ui.ksFY)+'</select></div>'+
      '</div>'+
      '<div class="grid2" style="margin-top:6px">'+
        '<div><label>إلى شهر</label><select id="ks_tm">'+MONTHS.map((mm,i)=>'<option value="'+(i+1)+'"'+(i+1===ui.ksTM?' selected':'')+'>'+mm+'</option>').join('')+'</select></div>'+
        '<div><label>سنة</label><select id="ks_ty">'+yearOptions(ui.ksTY)+'</select></div>'+
      '</div>'+
      (st ? '<div style="margin-top:8px;font-size:12.5px;color:#1F4E5F">'+
        'الفترة: <b>'+st.months+'</b> شهر · فيها جلسات في <b>'+st.monthsWith+'</b> شهر · إجمالي <b>'+st.total+'</b> جلسة</div>' : '')+
      '<div class="grid2" style="margin-top:8px;gap:8px">'+
        '<button class="btn teal sm" data-act="ksPdf"'+(p?'':' disabled style="opacity:.45"')+'>كشف PDF</button>'+
        '<button class="btn sm" data-act="ksXls"'+(p?'':' disabled style="opacity:.45"')+'>كشف إكسل</button>'+
      '</div>'+
      '<button class="btn teal sm" data-act="ksFull" style="width:100%;margin-top:8px'+(p?'':';opacity:.45')+'"'+(p?'':' disabled')+'>تحميل بيان كامل — PDF أو إكسل</button>'+
      '<button class="btn sm" data-act="ksTwoSheets" style="width:100%;margin-top:8px">تحميل إكسل — بيان الجلسات + كشف الحساب</button>'+
      (p ? '' : '<div class="sub" style="text-align:center;margin-top:8px">اكتب الرقم القومي فوق الأول</div>')+
    '</div>';
  /* ٣) قائمة المرضى تحت */
  if(!p){
    let list = S.patients;
    if(qd || q) list = list.filter(x => (qd && (x.nid||'').indexOf(qd) >= 0) || (q && (x.name||'').indexOf(q) >= 0));
    list = sortByGov(list);
    out += '<div class="card" style="padding:10px;margin-top:10px">'+
      '<div class="sub" style="margin:0 0 6px">أو اختار من القائمة — مرتبة بالجهة: نفقة دولة · تأمين صحي · تعاقد</div>'+
      (list.slice(0,60).map(x => { const gl = govOfPatient(x);
        return '<div class="rowline" data-act="ksPick" data-nid="'+esc(x.nid)+'">'+
        '<div style="min-width:0"><div class="nm">'+esc(x.name)+'</div><div class="meta">'+esc(x.nid)+'</div></div>'+
        '<div class="side" style="display:flex;align-items:center;gap:6px"><span class="pill '+(gl.rank===1?'p-saleem':(gl.rank===2?'p-near':(gl.rank===3?'p-exit':'p-none')))+'" style="font-size:10.5px">'+esc(gl.label)+'</span><span>›</span></div></div>';
      }).join('') || '<div class="empty">مفيش نتائج — جرّب جزء من الرقم</div>')+
      '</div>';
  } else if(st && st.total === 0){
    out += '<div class="sub" style="text-align:center;margin-top:10px">مفيش جلسات مسجّلة للمريض في الفترة دي</div>';
  }
  return out;
}
function ksFname(ext){
  const p = S.patients.find(x => x.nid === ui.ksNid);
  const nm = (p ? p.name : 'مريض').replace(/[\\/:*?"<>|]/g, ' ');
  return 'كشف حساب - ' + nm + ' - ' + MONTHS[ui.ksFM-1] + ' ' + ui.ksFY + ' إلى ' + MONTHS[ui.ksTM-1] + ' ' + ui.ksTY + '.' + ext;
}
/* ===== كشف حساب — نموذج «تقرير طبي» (نموذج ٣) ===== */
const KS3_CSS = `
.ks3p{width:1123px;min-height:794px;background:#fff;padding:26px 22px 14px;display:flex;flex-direction:column;
  font-family:-apple-system,"Segoe UI","Cairo",Tahoma,Arial,sans-serif;color:#1B2A30;box-sizing:border-box;direction:rtl}
.ks3p *{box-sizing:border-box}
.ks3-hdr{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1B5E6E;padding-bottom:6px}
.ks3-ttl{font-size:18px;font-weight:900;color:#12343F;line-height:1.2}
.ks3-h1{font-size:12px;font-weight:800;color:#1B5E6E}
.ks3-sub{font-size:11.5px;color:#5A6672;font-weight:700}
.ks3-body{display:flex;gap:14px;margin-top:12px;flex:1;min-height:0}
.ks3-side{width:318px;border:2px solid #1B5E6E;border-radius:10px;overflow:hidden;align-self:flex-start;background:#F6FAFB}
.ks3-side .cap{background:#1B5E6E;color:#fff;font-size:13px;font-weight:900;padding:6px 10px;text-align:center}
.ks3-side .row{padding:9px 12px;border-bottom:1px solid #CBDDE2}
.ks3-side .row:last-child{border-bottom:0}
.ks3-side .k{font-size:11.5px;color:#5A6672;font-weight:700;letter-spacing:0;line-height:1.5;white-space:normal;overflow:visible}
.ks3-side .v{font-size:15px;font-weight:900;color:#12343F;line-height:1.3}
.ks3-side .row.big .v{font-size:20px}
.ks3-side .row.nid .v{font-size:18px;letter-spacing:1.2px;direction:ltr;text-align:center;font-variant-numeric:tabular-nums}
.ks3-main{flex:1;display:flex;flex-direction:column;min-width:0}
.ks3-main .cap{display:flex;justify-content:space-between;align-items:center;font-size:12.5px;font-weight:800;color:#12343F;margin-bottom:6px}
.ks3-groups{display:flex;gap:12px}
.ks3-groups table{width:100%;border-collapse:collapse;table-layout:fixed}
.ks3-groups th{background:#E4EFF2;color:#12343F;font-size:11.5px;padding:6px 4px;border:1px solid #9FB8BF;font-weight:900}
.ks3-groups td{border:1px solid #9FB8BF;padding:8px 5px;font-size:12.5px;text-align:center}
.ks3-groups td.m{text-align:right;padding-right:8px}
.ks3-groups td.n{font-weight:800;color:#12343F}
.ks3-tot{margin-top:10px;border:2px solid #1B5E6E;border-radius:8px;display:flex;justify-content:space-between;align-items:center;padding:7px 14px;background:#F6FAFB}
.ks3-tot .t1{font-size:13px;font-weight:800;color:#12343F}
.ks3-tot .t2{font-size:23px;font-weight:900;color:#0F2B34}
.ks3-foot{display:flex;justify-content:space-between;margin-top:8px}
.ks3-foot div{width:32%;text-align:center;font-size:12px;font-weight:800;color:#12343F;border-top:1px dotted #1B5E6E;padding-top:4px}
`;
function ks3Css(){
  if(document.getElementById('ks3css')) return;
  const st = document.createElement('style'); st.id = 'ks3css'; st.textContent = KS3_CSS;
  document.head.appendChild(st);
}
function ks3Date(){
  const d = new Date();
  const p = n => ('0'+n).slice(-2);
  return p(d.getDate())+'/'+p(d.getMonth()+1)+'/'+d.getFullYear();
}
function ks3PageHtml(rows, p, st, nMonths, pageIdx, pageCount){
  const h1 = (S.settings.header1 || '').trim();
  const h2 = S.settings.header2 || 'مستشفى النوبارية المركزي';
  const half = Math.ceil(rows.length/2);
  const g1 = rows.slice(0, half), g2 = rows.slice(half);
  const tbl = arr => '<table><thead><tr><th style="width:66%">الشهر</th><th>الجلسات</th></tr></thead><tbody>'+
    arr.map(r => '<tr><td class="m">'+esc(r.label)+'</td><td class="n">'+r.n+'</td></tr>').join('')+'</tbody></table>';
  const gv = govOf(p.nid);
  const period = 'من '+MONTHS[ui.ksFM-1]+' '+ui.ksFY+'<br>إلى '+MONTHS[ui.ksTM-1]+' '+ui.ksTY;
  const side = '<div class="ks3-side">'+
      '<div class="cap">بيانات المريض</div>'+
      '<div class="row big"><div class="k">الاسم</div><div class="v">'+esc(p.name)+'</div></div>'+
      '<div class="row nid"><div class="k">الرقم القومي</div><div class="v">'+esc(p.nid)+'</div></div>'+
      '<div class="row"><div class="k">الجهة</div><div class="v">'+esc(govLabel(gv).label)+'</div></div>'+
      '<div class="row"><div class="k">الفترة</div><div class="v">'+period+'</div></div>'+
      '<div class="row"><div class="k">عدد الشهور</div><div class="v">'+nMonths+' شهر</div></div>'+
      '<div class="row"><div class="k">إجمالي الجلسات</div><div class="v" style="font-size:26px">'+st.total+'</div></div>'+
    '</div>';
  return '<div class="ks3p">'+
    '<div class="ks3-hdr"><div>'+(h1 ? '<div class="ks3-h1">'+esc(h1)+'</div>' : '')+
      '<div class="ks3-ttl">'+esc(h2)+'</div><div class="ks3-sub">وحدة الغسيل الكلوي — تقرير جلسات</div></div>'+
      '<div class="ks3-sub">تاريخ الطباعة: '+ks3Date()+(pageCount > 1 ? ' · صفحة '+(pageIdx+1)+' من '+pageCount : '')+'</div></div>'+
    '<div class="ks3-body">'+side+
      '<div class="ks3-main"><div class="cap"><span>تفصيل الجلسات شهريًا</span><span>المجموع '+st.total+' جلسة</span></div>'+
        '<div class="ks3-groups">'+tbl(g1)+(g2.length ? tbl(g2) : '')+'</div>'+
        '<div class="ks3-tot"><span class="t1">إجمالي عدد الجلسات عن الفترة</span><span class="t2">'+st.total+' جلسة</span></div>'+
      '</div></div>'+
    '<div class="ks3-foot"><div>المختص</div><div>مدير الوحدة</div><div>يعتمد مدير مستشفى</div></div>'+
  '</div>';
}
function ks3Rows(){
  return ksMonths().map(mo => {
    const n = monthlyFromFile(ui.ksNid, mo.y, mo.m);
    return { label: MONTHS[mo.m-1] + ' ' + mo.y, n: n > 0 ? String(n) : '—' };
  });
}
let __pendingFile = null, __pendingName = '', __saveErr = '', __pendingUrl = '', __pendingSize = 0;
function isIOS(){
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function saveErrText(e){
  if(!e) return '';
  return String(e.name || 'خطأ') + (e.message ? (' — ' + String(e.message).slice(0, 90)) : '');
}
function makeFile(bytes, fname, mime){
  const type = mime || 'application/octet-stream';
  try{ return new File([bytes], fname, { type: type }); }
  catch(e){
    try{ return new File([new Blob([bytes], { type: type })], fname, { type: type }); }
    catch(e2){ return null; }
  }
}
async function shareFile(f){
  if(!navigator.share || !f) return 'fail';
  try{ await navigator.share({ files:[f] }); return 'ok'; }
  catch(e){
    if(e && e.name === 'AbortError') return 'abort';
    __saveErr = saveErrText(e);
    return 'fail';
  }
}
function saveModal(fname){
  if(__pendingFile && !__pendingUrl){
    try{ __pendingUrl = URL.createObjectURL(__pendingFile); }catch(e){ __pendingUrl = ''; }
  }
  openModal('<h3 style="margin:0 0 6px">الملف جاهز</h3>'+
    '<div class="sub" style="word-break:break-word">'+esc(fname)+(__pendingSize ? ' — ' + Math.round(__pendingSize/1024) + ' ك.ب' : '')+'</div>'+
    '<button class="btn teal" data-act="savePending" style="width:100%;margin-top:12px">حفظ الملف</button>'+
    (isIOS() && __pendingUrl ? '<button class="btn ghost" data-act="saveOpen" style="width:100%;margin-top:8px">فتح الملف وحفظه من هناك</button>' : '')+
    '<div class="sub" style="margin-top:8px;text-align:center">على الآيفون: «حفظ في الملفات» ← «التنزيلات». لو سأل: اختار «استبدال».</div>'+
    ((__saveErr || window.__xlErr) ? '<div class="sub" style="margin-top:6px;text-align:center;color:#B3261E">'+esc([__saveErr, window.__xlErr ? ('xlsx: '+window.__xlErr) : ''].filter(Boolean).join(' · '))+'</div>' : '')+
    '<div style="margin-top:8px"><button class="btn ghost sm" data-act="closeModal" style="width:100%">إلغاء</button></div>');
}
function saveOpen(){
  if(!__pendingUrl) return;
  try{ window.open(__pendingUrl, '_blank'); }catch(e){}
}
function saveBytes(bytes, fname, mime){ return saveBytesAsync(bytes, fname, mime); }
async function saveBytesAsync(bytes, fname, mime){
  __saveErr = '';
  __pendingName = fname;
  __pendingUrl = '';
  try{ __pendingSize = (bytes && bytes.byteLength) || (bytes && bytes.size) || 0; }catch(e){ __pendingSize = 0; }
  __pendingFile = makeFile(bytes, fname, mime);
  let r = await shareFile(__pendingFile);
  if(r === 'ok'){ showToast('تم — لو سأل: اختار «استبدال»'); return; }
  if(r === 'abort') return;
  if(mime && mime !== 'application/octet-stream'){
    const alt = makeFile(bytes, fname, 'application/octet-stream');
    if(alt){
      __pendingFile = alt;
      const r2 = await shareFile(alt);
      if(r2 === 'ok'){ showToast('تم — لو سأل: اختار «استبدال»'); return; }
      if(r2 === 'abort') return;
    }
  }
  saveModal(fname);
}
async function savePending(){
  const f = __pendingFile;
  if(!f) return;
  const nm = __pendingName || f.name || 'ملف';
  const r = await shareFile(f);
  if(r === 'ok'){ closeModal(); showToast('تم — لو سأل: اختار «استبدال»'); return; }
  if(r === 'abort') return;
  if(!isIOS() && window.showSaveFilePicker){
    try{
      const h = await window.showSaveFilePicker({ suggestedName: nm });
      const w = await h.createWritable();
      await w.write(f);
      await w.close();
      closeModal();
      showToast('الملف اتحفظ');
      return;
    }catch(e){ if(e && e.name === 'AbortError') return; }
  }
  if(!isIOS()){
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url; a.download = nm; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    closeModal();
    showToast('الملف نزل — الملفات ← التنزيلات');
    return;
  }
  saveModal(nm);
}

/* ---- كاتب xlsx بسيط مع تنسيق (SheetJS المجاني بيرمي الأنماط) ---- */
const KS3_CRC = (() => { const t = new Uint32Array(256);
  for(let n=0;n<256;n++){ let c = n; for(let k=0;k<8;k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
  return t; })();
function ks3crc32(u8){ let c = 0xFFFFFFFF; for(let i=0;i<u8.length;i++) c = KS3_CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function ks3zip(files){
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const d = new Date();
  const dosTime = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF;
  const dosDate = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
  files.forEach(f => {
    const nm = enc.encode(f.name);
    const data = f.data instanceof Uint8Array ? f.data : enc.encode(f.data);
    const crc = ks3crc32(data);
    const lh = new Uint8Array(30 + nm.length), dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0, true);
    dv.setUint16(8, 0, true); dv.setUint16(10, dosTime, true); dv.setUint16(12, dosDate, true);
    dv.setUint32(14, crc, true); dv.setUint32(18, data.length, true); dv.setUint32(22, data.length, true);
    dv.setUint16(26, nm.length, true); dv.setUint16(28, 0, true);
    lh.set(nm, 30);
    parts.push(lh, data);
    const ch = new Uint8Array(46 + nm.length), dv2 = new DataView(ch.buffer);
    dv2.setUint32(0, 0x02014b50, true); dv2.setUint16(4, 20, true); dv2.setUint16(6, 20, true);
    dv2.setUint16(8, 0, true); dv2.setUint16(10, 0, true);
    dv2.setUint16(12, dosTime, true); dv2.setUint16(14, dosDate, true);
    dv2.setUint32(16, crc, true); dv2.setUint32(20, data.length, true); dv2.setUint32(24, data.length, true);
    dv2.setUint16(28, nm.length, true); dv2.setUint32(42, offset, true);
    ch.set(nm, 46);
    central.push(ch);
    offset += lh.length + data.length;
  });
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const eocd = new Uint8Array(22), dv3 = new DataView(eocd.buffer);
  dv3.setUint32(0, 0x06054b50, true);
  dv3.setUint16(8, files.length, true); dv3.setUint16(10, files.length, true);
  dv3.setUint32(12, cdSize, true); dv3.setUint32(16, offset, true);
  const all = parts.concat(central, [eocd]);
  const total = all.reduce((a, b) => a + b.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  all.forEach(a => { out.set(a, pos); pos += a.length; });
  return out;
}
function ks3col(n){ let s = ''; while(n > 0){ const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
function ks3xesc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function ks3Styles(){
  const font = (sz, b, color) => '<font>'+(b?'<b/>':'')+'<sz val="'+sz+'"/><color rgb="'+color+'"/><name val="Calibri"/></font>';
  const fonts = [font(11,false,'FF1B2A30'), font(16,true,'FF12343F'), font(10,true,'FF5A6672'), font(11,true,'FFFFFFFF'),
                 font(9,true,'FF5A6672'), font(12,true,'FF12343F'), font(13,true,'FF12343F'), font(13,true,'FF12343F'),
                 font(11,false,'FF1B2A30'), font(12,true,'FF0F2B34'), font(18,true,'FF0F2B34'), font(11,true,'FF12343F')];
  const solid = c => '<fill><patternFill patternType="solid"><fgColor rgb="'+c+'"/><bgColor indexed="64"/></patternFill></fill>';
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>',
                 solid('FF1B5E6E'), solid('FFF6FAFB'), solid('FFE4EFF2')];
  const line = (t, c) => '<'+t+' style="thin"><color rgb="'+c+'"/></'+t+'>';
  const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border>'+line('left','FF9FB8BF')+line('right','FF9FB8BF')+line('top','FF9FB8BF')+line('bottom','FF9FB8BF')+'<diagonal/></border>',
    '<border><left/><right/><top/>'+line('bottom','FFCBDDE2')+'<diagonal/></border>',
    '<border><left/><right/><top style="medium"><color rgb="FF1B5E6E"/></top><bottom/><diagonal/></border>',
    '<border><left/><right/><top style="medium"><color rgb="FF1B5E6E"/></top><bottom style="medium"><color rgb="FF1B5E6E"/></bottom><diagonal/></border>'];
  const xf = (f, fill, b, h, v, wrap) => '<xf numFmtId="0" fontId="'+f+'" fillId="'+fill+'" borderId="'+b+'" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" applyNumberFormat="1"><alignment horizontal="'+h+'" vertical="'+(v||'center')+'"'+(wrap?' wrapText="1"':'')+'/></xf>';
  const xfs = [xf(0,0,0,'right','center'),
    xf(1,0,0,'center','center'), xf(2,0,0,'center','center'),
    xf(3,2,1,'center','center'), xf(3,2,1,'center','center'),
    xf(4,3,2,'right','center'), xf(6,3,2,'right','center',1), xf(7,3,2,'center','center'),
    xf(5,3,2,'right','center'), xf(8,0,1,'right','center'), xf(11,0,1,'center','center'),
    xf(5,3,4,'right','center'), xf(10,3,4,'center','center'), xf(5,0,3,'center','center')];
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
    '<fonts count="'+fonts.length+'">'+fonts.join('')+'</fonts>'+
    '<fills count="'+fills.length+'">'+fills.join('')+'</fills>'+
    '<borders count="'+borders.length+'">'+borders.join('')+'</borders>'+
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
    '<cellXfs count="'+xfs.length+'">'+xfs.join('')+'</cellXfs>'+
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}
function buildKS3Xlsx(p, rows, st, nMonths){
  const half = Math.ceil(rows.length/2);
  const g1 = rows.slice(0, half), g2 = rows.slice(half);
  const card = [
    ['الاسم', p.name, 6], ['الرقم القومي', String(p.nid), 7],
    ['الجهة', govOf(p.nid) || '—', 8],
    ['الفترة', 'من '+MONTHS[ui.ksFM-1]+' '+ui.ksFY+' إلى '+MONTHS[ui.ksTM-1]+' '+ui.ksTY, 8],
    ['عدد الشهور', nMonths + ' شهر', 8], ['إجمالي الجلسات', st.total, 8]
  ];
  const nData = Math.max(card.length, g1.length, g2.length);
  const R0 = 5;                            // أول صف بيانات
  const rowsXml = [], merges = ['A1:H1','A2:H2','A4:B4'];
  const put = (r, cells) => rowsXml.push({ r: r, cells: cells });
  // العنوان
  put(1, [{ c:1, s:1, v:S.settings.header2 || 'مستشفى النوبارية المركزي' }]);
  put(2, [{ c:1, s:2, v:'كشف حساب جلسات الغسيل الكلوي — وحدة الغسيل الكلوي · تاريخ الطباعة: '+ks3Date() }]);
  put(3, []);
  put(4, [{ c:1, s:4, v:'بيانات المريض' }, { c:4, s:3, v:'الشهر' }, { c:5, s:3, v:'الجلسات' },
          { c:7, s:3, v:'الشهر' }, { c:8, s:3, v:'الجلسات' }]);
  for(let i=0;i<nData;i++){
    const cells = [];
    if(card[i]){ cells.push({ c:1, s:5, v:card[i][0] }); cells.push({ c:2, s:card[i][2], v:card[i][1] }); }
    if(g1[i]){ cells.push({ c:4, s:9, v:g1[i].label }); cells.push({ c:5, s:10, v:g1[i].n, num:/^\d+$/.test(g1[i].n) }); }
    if(g2[i]){ cells.push({ c:7, s:9, v:g2[i].label }); cells.push({ c:8, s:10, v:g2[i].n, num:/^\d+$/.test(g2[i].n) }); }
    put(R0 + i, cells);
  }
  const totRow = R0 + nData;
  put(totRow, [{ c:1, s:11, v:'إجمالي عدد الجلسات عن الفترة' }, { c:3, s:12, v:st.total + ' جلسة' }]);
  merges.push('A'+totRow+':B'+totRow, 'C'+totRow+':H'+totRow);
  put(totRow + 1, []);
  put(totRow + 2, [{ c:1, s:13, v:'المختص' }, { c:6, s:13, v:'يعتمد مدير مستشفى' }]);
  merges.push('A'+(totRow+2)+':B'+(totRow+2), 'F'+(totRow+2)+':H'+(totRow+2));

  const sd = rowsXml.map(rw => {
    const cells = rw.cells.map(c => {
      const ref = ks3col(c.c) + rw.r;
      if(c.num) return '<c r="'+ref+'" s="'+c.s+'"><v>'+c.v+'</v></c>';
      return '<c r="'+ref+'" s="'+c.s+'" t="inlineStr"><is><t xml:space="preserve">'+ks3xesc(c.v)+'</t></is></c>';
    }).join('');
    const h = rw.r === 1 ? 26 : (rw.r === 2 ? 17 : (rw.r === 3 ? 6 : (rw.r === totRow ? 26 : (rw.r === totRow+2 ? 26 : (rw.r === 4 ? 22 : (rw.r === 5 ? 34 : 24))))));
    return '<row r="'+rw.r+'" ht="'+h+'" customHeight="1">'+cells+'</row>';
  }).join('');
  const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'+
    '<sheetViews><sheetView rightToLeft="1" tabSelected="1" workbookViewId="0"/></sheetViews>'+
    '<sheetFormatPr defaultRowHeight="15"/>'+
    '<cols><col min="1" max="1" width="20" customWidth="1"/><col min="2" max="2" width="30" customWidth="1"/>'+
      '<col min="3" max="3" width="2.5" customWidth="1"/><col min="4" max="4" width="20" customWidth="1"/>'+
      '<col min="5" max="5" width="11" customWidth="1"/><col min="6" max="6" width="2.5" customWidth="1"/>'+
      '<col min="7" max="7" width="20" customWidth="1"/><col min="8" max="8" width="11" customWidth="1"/></cols>'+
    '<sheetData>'+sd+'</sheetData>'+
    '<mergeCells count="'+merges.length+'">'+merges.map(m => '<mergeCell ref="'+m+'"/>').join('')+'</mergeCells>'+
    '<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/>'+
    '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
  const ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
    '<Default Extension="xml" ContentType="application/xml"/>'+
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  const wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'+
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
  const wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+
    '<sheets><sheet name="كشف حساب" sheetId="1" r:id="rId1"/></sheets></workbook>';
  return ks3zip([
    { name:'[Content_Types].xml', data: ct },
    { name:'_rels/.rels', data: rels },
    { name:'xl/workbook.xml', data: wb },
    { name:'xl/_rels/workbook.xml.rels', data: wbRels },
    { name:'xl/styles.xml', data: ks3Styles() },
    { name:'xl/worksheets/sheet1.xml', data: sheet }
  ]);
}
function exportKSExcel(){
  const p = S.patients.find(x => x.nid === ui.ksNid);
  if(!p){ alert('اختار مريض الأول'); return; }
  const ms = ksMonths();
  if(!ms.length){ alert('الفترة مش مظبوطة — «من» بعد «إلى»'); return; }
  const st = ksTotal();
  try{
    const bytes = buildKS3Xlsx(p, ks3Rows(), st, ms.length);
    saveBytes(bytes, ksFname('xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }catch(e){
    alert('حصلت مشكلة في تصدير الإكسل: ' + (e && e.message ? e.message : e));
  }
}
async function exportKSPdf(){
  const p = S.patients.find(x => x.nid === ui.ksNid);
  if(!p){ alert('اختار مريض الأول'); return; }
  const ms = ksMonths();
  if(!ms.length){ alert('الفترة مش مظبوطة — «من» بعد «إلى»'); return; }
  if(typeof html2canvas === 'undefined' || !window.jspdf){ window.print(); return; }
  showToast('بجهّز الـPDF…');
  const st = ksTotal();
  const rows = ks3Rows();
  ks3Css();
  const PER_PAGE = 26;
  const pages = [];
  for(let i=0;i<rows.length;i+=PER_PAGE) pages.push(rows.slice(i, i+PER_PAGE));
  const el = document.getElementById('printArea');
  const prev = el.getAttribute('style') || '';
  el.setAttribute('style', 'position:fixed;left:-10000px;top:0;display:block;width:1123px;background:#fff');
  const h2c = o => html2canvas(o, { scale:1.7, backgroundColor:'#ffffff', logging:false, windowWidth:1200 });
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation:'landscape', unit:'mm', format:'a4' });
  const pw = 297, ph = 210, mm = 4, imgW = pw - mm*2, imgH = ph - mm*2;
  try{
    for(let pi=0; pi<pages.length; pi++){
      el.innerHTML = ks3PageHtml(pages[pi], p, st, ms.length, pi, pages.length);
      await new Promise(r => setTimeout(r, 60));
      const cv = await h2c(el.firstElementChild);
      let w2 = imgW, h2v = cv.height * imgW / cv.width;
      if(h2v > imgH){ w2 = imgW * imgH / h2v; h2v = imgH; }
      if(pi) pdf.addPage();
      pdf.addImage(cv.toDataURL('image/jpeg', 0.94), 'JPEG', mm + (imgW - w2)/2, mm + (imgH - h2v)/2, w2, h2v);
    }
  }catch(e){
    el.setAttribute('style', prev);
    el.innerHTML = '';
    alert('حصلت مشكلة في تجهيز الـPDF: ' + (e && e.message ? e.message : e));
    return;
  }
  el.setAttribute('style', prev);
  el.innerHTML = '';
  const fname = ksFname('pdf');
  const blob = pdf.output('blob');
  await saveBytes(blob, fname, 'application/pdf');
}
/* ===== بيان كامل لمريض واحد: الاسم + الرقم القومي + كل الجلسات المسجّلة ===== */
function fullStatementRows(nid){
  const sm = sessionMonths(nid).slice().sort((a,b)=> (a.y*12+a.m) - (b.y*12+b.m));
  return sm.map(x => {
    const days = sessionsOf(nid, x.y, x.m).slice().sort((a,b)=>a-b);
    return { y:x.y, m:x.m, days:days, count: days.length || x.c };
  });
}
function fullStatementParts(p, rows){
  const h1 = (S.settings.header1 || '').trim();
  const h2 = S.settings.header2 || 'مستشفى النوبارية المركزي';
  const head = '<div class="pheadwrap"><div class="phead">'+
      (h1 ? '<div style="font-size:13px">'+esc(h1)+'</div>' : '')+
      '<div style="font-size:13px">'+esc(h2)+'</div></div>'+
    '<div class="ptitle" style="font-size:18px;margin:6px 0 8px">بيان جلسات الغسيل الكلوي — بيان كامل</div>'+
    '<div class="pinfo">'+
      '<span><b>الاسم:</b> '+esc(p.name)+'</span>'+
      '<span><b>الرقم القومي:</b> <span class="nidv">'+esc(p.nid)+'</span></span>'+
      '<span><b>الجهة:</b> '+esc(govOfPatient(p).label)+'</span>'+
    '</div></div>';
  const th = '<tr><th>م</th><th>الشهر</th><th>السنة</th>'+
    Array.from({length:15},(_,i)=>'<th>'+(i+1)+'</th>').join('')+'<th>الإجمالي</th></tr>';
  const widths = [5,10,7].concat(Array(15).fill(4.4)).concat([9.5]);
  const cols = '<colgroup>'+widths.map(w=>'<col style="width:'+w+'%">').join('')+'</colgroup>';
  const TD = ' style="height:44px;font-size:13px"';
  const rowHtml = rows.map((r,i) => {
    const days = Array.from({length:15},(_,k)=>'<td'+TD+'>'+(r.days[k]||'')+'</td>').join('');
    return '<tr><td'+TD+'>'+(i+1)+'</td><td'+TD+'>'+MONTHS[r.m-1]+'</td><td'+TD+'>'+r.y+'</td>'+days+
      '<td'+TD+'><b>'+r.count+'</b></td></tr>';
  });
  const total = rows.reduce((a,r)=>a+r.count,0);
  const foot = '<tr><td colspan="3"><b>إجمالي الجلسات</b></td>'+
    Array.from({length:15},()=>'<td></td>').join('')+'<td><b>'+total+'</b></td></tr>';
  const signs = '<div class="pfoot">'+
      '<div class="pf-item"><div class="pf-lbl">المختص</div><div class="pf-line"></div></div>'+
      '<div class="pf-item"><div class="pf-lbl">مدير الوحدة</div><div class="pf-line"></div></div>'+
      '<div class="pf-item"><div class="pf-lbl">يعتمد مدير مستشفى</div><div class="pf-line"></div></div>'+
    '</div>';
  return { head:head, th:th, cols:cols, rows:rowHtml, foot:foot, signs:signs, total:total };
}
function fullFname(ext){
  const p = S.patients.find(x => x.nid === ui.ksNid);
  const nm = (p ? p.name : 'مريض').replace(/[\\/:*?"<>|]/g, ' ');
  return 'بيان كامل - ' + nm + ' - كل الجلسات.' + ext;
}
function fullStatementMenu(){
  const p = S.patients.find(x => x.nid === ui.ksNid);
  if(!p){ alert('اختار مريض الأول'); return; }
  const rows = fullStatementRows(p.nid);
  if(!rows.length){ alert('مفيش جلسات مسجّلة للمريض ده'); return; }
  const tot = rows.reduce((a,r)=>a+r.count,0);
  openModal('<h3 style="margin:0 0 4px">تحميل بيان كامل</h3>'+
    '<div class="sub">'+esc(p.name)+' · '+esc(p.nid)+'</div>'+
    '<div class="sub" style="margin-top:4px">'+rows.length+' شهر مسجّل · إجمالي '+tot+' جلسة</div>'+
    '<div class="grid2" style="margin-top:12px;gap:8px">'+
      '<button class="btn teal sm" data-act="ksFullPdf">تحميل PDF</button>'+
      '<button class="btn sm" data-act="ksFullXls">تحميل إكسل</button>'+
    '</div>'+
    '<div style="margin-top:8px"><button class="btn ghost sm" data-act="closeModal" style="width:100%">إلغاء</button></div>');
}
function exportFullStatementXlsx(){
  const p = S.patients.find(x => x.nid === ui.ksNid);
  if(!p){ alert('اختار مريض الأول'); return; }
  const rows = fullStatementRows(p.nid);
  if(!rows.length){ alert('مفيش جلسات مسجّلة للمريض ده'); return; }
  if(typeof XLSX === 'undefined'){ alert('مكتبة الإكسل مش محمّلة'); return; }
  const aoa = [];
  aoa.push([scell(S.settings.header2 || 'مستشفى النوبارية المركزي')]);
  aoa.push([scell('بيان جلسات الغسيل الكلوي — بيان كامل')]);
  aoa.push([scell('الاسم'), scell(p.name)]);
  aoa.push([scell('الرقم القومي'), scell(p.nid)]);
  aoa.push([scell('الجهة'), scell(govOfPatient(p).label)]);
  aoa.push([]);
  aoa.push(['م','الشهر','السنة'].concat(Array.from({length:15},(_,i)=>String(i+1))).concat(['الإجمالي']).map(scell));
  rows.forEach((r,i) => {
    aoa.push([i+1, scell(MONTHS[r.m-1]), r.y].concat(Array.from({length:15},(_,k)=> r.days[k] || '')).concat([r.count]));
  });
  const total = rows.reduce((a,r)=>a+r.count,0);
  aoa.push([scell('إجمالي الجلسات'),'',''].concat(Array(15).fill('')).concat([total]));
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [5,12,8].concat(Array(15).fill(4)).concat([9]).map(w => ({ wch:w }));
  ws['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:18} }, { s:{r:1,c:0}, e:{r:1,c:18} }];
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views:[{ RTL:true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'بيان كامل');
  xlsxSaveWithPickers(wb, fullFname('xlsx'));
}
async function exportFullStatementPdf(){
  const p = S.patients.find(x => x.nid === ui.ksNid);
  if(!p){ alert('اختار مريض الأول'); return; }
  const rows = fullStatementRows(p.nid);
  if(!rows.length){ alert('مفيش جلسات مسجّلة للمريض ده'); return; }
  if(typeof html2canvas === 'undefined' || !window.jspdf){ window.print(); return; }
  showToast('بجهّز الـPDF…');
  const parts = fullStatementParts(p, rows);
  const el = document.getElementById('printArea');
  const prev = el.getAttribute('style') || '';
  document.body.classList.add('preview-print');
  el.setAttribute('style', prev + ';position:fixed;left:-10000px;top:0;display:block;width:1400px;background:#fff;padding:10px');
  const h2c = o => html2canvas(o, { scale:1.7, backgroundColor:'#ffffff', logging:false, windowWidth:1400 });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const PER = 20;
  const chunks = [];
  for(let i=0;i<parts.rows.length;i+=PER) chunks.push(parts.rows.slice(i, i+PER));
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation:'landscape', unit:'mm', format:'a4' });
  const pw = 297, ph = 210, m = 4, imgW = pw - m*2;
  try{
    let signsCv = null, footHmm = 0;
    const sBox = document.createElement('div');
    sBox.setAttribute('style', 'position:fixed;left:-10000px;top:0;width:1400px;background:#fff;padding:8px');
    sBox.innerHTML = parts.signs;
    document.body.appendChild(sBox);
    signsCv = await h2c(sBox);
    sBox.remove();
    footHmm = Math.min(16, signsCv.height * imgW / signsCv.width);
    const maxH = ph - m*2 - footHmm - 3;
    for(let pi=0; pi<chunks.length; pi++){
      const isLast = (pi === chunks.length - 1);
      el.innerHTML = parts.head +
        '<table class="tbl tall big20">'+parts.cols+'<thead>'+parts.th+'</thead><tbody>'+chunks[pi].join('')+'</tbody>'+
        (isLast ? '<tfoot>'+parts.foot+'</tfoot>' : '')+'</table>';
      await sleep(40);
      const cv = await h2c(el);
      let imgH = maxH, imgW2 = cv.width * maxH / cv.height;
      if(imgW2 > imgW){ imgW2 = imgW; imgH = cv.height * imgW / cv.width; }
      if(pi) pdf.addPage();
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', m + (imgW - imgW2)/2, m, imgW2, imgH);
      if(signsCv){
        let sy = m + imgH + 3;
        if(sy + footHmm > ph - m) sy = ph - m - footHmm;
        pdf.addImage(signsCv.toDataURL('image/jpeg', 0.92), 'JPEG', m, sy, imgW, footHmm);
      }
    }
  }catch(e){
    el.setAttribute('style', prev);
    document.body.classList.remove('preview-print');
    alert('حصلت مشكلة في تجهيز الـPDF: ' + (e && e.message ? e.message : e));
    return;
  }
  el.setAttribute('style', prev);
  el.innerHTML = '';
  document.body.classList.remove('preview-print');
  const fname = fullFname('pdf');
  const blob = pdf.output('blob');
  await saveBytes(blob, fname, 'application/pdf');
}
/* ===== إكسل شيتين: بيان الجلسات الكامل + كشف حساب بالبحث ===== */
function xlSerial(y, m, d){
  return Math.round((Date.UTC(y, (m||1)-1, d||1) - Date.UTC(1899, 11, 30)) / 86400000);
}
function allSessionsRows(){
  const out = [];
  sortByGov(S.patients.slice()).forEach(p => {
    const gl = govOfPatient(p).label;
    sessionMonths(p.nid).slice().sort((a,b)=>(a.y*12+a.m)-(b.y*12+b.m)).forEach(x => {
      const days = sessionsOf(p.nid, x.y, x.m).slice().sort((a,b)=>a-b);
      out.push({ name:p.name, nid:p.nid, gov:gl, y:x.y, m:x.m, days:days, count: days.length || x.c });
    });
  });
  return out;
}
function matrixMonths(){
  let y0 = 2010, y1 = new Date().getFullYear() + 1;
  Object.keys(S.sessions || {}).forEach(k => {
    const y = +String(k).split('|')[1];
    if(y){ if(y < y0) y0 = y; if(y > y1) y1 = y; }
  });
  Object.keys(S.msess || {}).forEach(nid => {
    Object.keys(S.msess[nid] || {}).forEach(k => {
      const y = +String(k).slice(0, 4);
      if(y){ if(y < y0) y0 = y; if(y > y1) y1 = y; }
    });
  });
  const out = [];
  for(let y=y0; y<=y1; y++) for(let m=1; m<=12; m++) out.push({ y:y, m:m });
  return out;
}
function addSessionsAndSearchSheets(wb){
  const months = matrixMonths();
  const pts = [];
  const seen = {};
  sortByGov(S.patients.slice()).forEach(p => {
    const k = String(p.nid);
    if(seen[k]) return;
    seen[k] = 1; pts.push(p);
  });
  if(!pts.length || !months.length) return false;
  const h2 = S.settings.header2 || 'مستشفى النوبارية المركزي';

  /* ---------- شيت ١: بيان الجلسات (اسم واحد لكل مريض + عمود لكل شهر) ---------- */
  const nCols = 4 + months.length;
  const aoa1 = [];
  aoa1.push([scell(h2 + ' — بيان الجلسات (عدد الجلسات لكل شهر)')]);
  const yearRow = [null, null, null, null];
  months.forEach((x,i) => { yearRow.push(i === 0 || months[i-1].y !== x.y ? scell(String(x.y)) : scell('')); });
  aoa1.push(yearRow);
  const head1 = ['م','الرقم القومي','الاسم','الجهة'].map(scell);
  months.forEach(x => head1.push({ t:'n', v: xlSerial(x.y, x.m, 1), z:'mmm-yy' }));
  aoa1.push(head1);
  pts.forEach((p,i) => {
    const row = [i+1, scell(p.nid), scell(p.name), scell(govOfPatient(p).label)];
    months.forEach(x => row.push(monthCount(p.nid, x.y, x.m) || null));
    aoa1.push(row);
  });
  const lastPatientRow = aoa1.length;                     // آخر صف مرضى (قبل صف الإجمالي)
  const stMap1 = [['A1', 13]];
  months.forEach((x,i) => { if(i === 0 || months[i-1].y !== x.y) stMap1.push([ks3col(5+i)+'2', 14]); });
  ['A','B','C','D'].forEach(c => stMap1.push([c+'3', 15]));
  months.forEach((x,i) => stMap1.push([ks3col(5+i)+'3', 23]));
  pts.forEach((p,i) => {
    const r = 4 + i;
    stMap1.push(['A'+r, 19], ['B'+r, 17], ['C'+r, 16], ['D'+r, 18]);
    months.forEach((x,j) => { if(monthCount(p.nid, x.y, x.m)) stMap1.push([ks3col(5+j)+r, 20]); });
  });
  const totRow1 = 4 + pts.length;
  stMap1.push(['C'+totRow1, 21]);
  months.forEach((x,j) => stMap1.push([ks3col(5+j)+totRow1, 22]));
  const totalRow = [null, null, scell('الإجمالي'), null];
  months.forEach((x,i) => {
    const col = ks3col(5 + i);
    totalRow.push({ t:'n', f:'SUM('+col+'4:'+col+lastPatientRow+')' });
  });
  aoa1.push(totalRow);
  const ws1 = XLSX.utils.aoa_to_sheet(aoa1);
  ws1['!cols'] = [5,17,32,14].concat(Array(months.length).fill(6)).map(w => ({ wch:w }));
  const merges1 = [{ s:{r:0,c:0}, e:{r:0,c:nCols-1} }];
  let st = 0;
  for(let i=0; i<=months.length; i++){
    if(i === months.length || months[i].y !== months[st].y){
      if(i - st > 1) merges1.push({ s:{r:1,c:4+st}, e:{r:1,c:4+i-1} });
      st = i;
    }
  }
  ws1['!merges'] = merges1;
  ws1['!autofilter'] = { ref: 'A3:' + ks3col(nCols) + lastPatientRow };
  XLSX.utils.book_append_sheet(wb, ws1, 'بيان الجلسات');

  /* ---------- شيت ٢: كشف حساب — خلية رقم قومي بمعادلات + قيم محفوظة ---------- */
  const allM = matrixMonths();
  const baseKey = allM.length ? (allM[0].y*12 + allM[0].m) : 0;
  let ksm = [];
  try{ ksm = ksMonths(); }catch(e){ ksm = []; }
  if(!ksm.length) ksm = allM.slice(0, 12);
  if(ksm.length > 60) ksm = ksm.slice(0, 60);
  const first = ksm[0], lastM = ksm[ksm.length-1];
  const wantNid = String(ui.ksNid || '').trim();
  let kp = wantNid ? (S.patients.find(x => String(x.nid) === wantNid) || null) : null;
  if(kp && !String(kp.name || '').trim()) kp = null;
  window.__ksNoPatient = !kp;
  if(!kp){ window.__ksStyleMap = []; window.__mxStyleMap = []; window.__ksListRef = null; return false; }
  const kpName = kp.name || '';
  const kpNid  = String(kp.nid);
  const kpGov  = govOfPatient(kp).label;
  let kpTotal = 0, kpWith = 0;
  const kpCounts = ksm.map(mo => {
    const n = monthlyFromFile(kp.nid, mo.y, mo.m) || 0;
    kpTotal += n; if(n > 0) kpWith++;
    return n;
  });
  const LIST0 = 14;
  const LISTN = ksm.length;
  const LAST = LIST0 + LISTN - 1;
  const TOTAL_ROW = LAST + 1;
  const SIG_ROW = TOTAL_ROW + 3;
  const SH = "'بيان الجلسات'!";
  const B6 = '$B$6';
  const aoa2 = [];
  aoa2.push([scell('كشف حساب جلسات الغسيل الكلوي')]);
  aoa2.push([scell((S.settings.header2 || 'مستشفى النوبارية المركزي') + ' — تاريخ الطباعة: ' + ks3Date())]);
  aoa2.push([]);
  aoa2.push([scell('بيانات المريض')]);
  aoa2.push([scell('الاسم'),
    { t:'str', f:'IF('+B6+'="","",IFERROR(INDEX('+SH+'$C:$C,MATCH('+B6+'&"",'+SH+'$B:$B,0)),"مش موجود"))', v: kpName }]);
  aoa2.push([scell('الرقم القومي'), { t:'s', v: kpNid }]);
  aoa2.push([scell('الجهة'),
    { t:'str', f:'IF('+B6+'="","",IFERROR(INDEX('+SH+'$D:$D,MATCH('+B6+'&"",'+SH+'$B:$B,0)),""))', v: kpGov }]);
  aoa2.push([scell('من شهر'), { t:'n', v: xlSerial(first.y, first.m, 1), z:'mmm-yy' }]);
  aoa2.push([scell('إلى شهر'), { t:'n', v: xlSerial(lastM.y, lastM.m, 1), z:'mmm-yy' }]);
  aoa2.push([scell('عدد الشهور'), { t:'n', f:'IF('+B6+'="",0,COUNTIF($B$'+LIST0+':$B$'+LAST+',">0"))', v: kpWith }]);
  aoa2.push([scell('إجمالي الجلسات'), { t:'n', f:'IF('+B6+'="",0,SUM($B$'+LIST0+':$B$'+LAST+'))', v: kpTotal }]);
  aoa2.push([]);
  aoa2.push([scell('الشهور'), scell('عدد الجلسات شهري')]);
  ksm.forEach((mo, i) => {
    const mcol = ks3col(5 + ((mo.y*12 + mo.m) - baseKey));
    const sum = 'SUMIFS('+SH+'$'+mcol+':$'+mcol+','+SH+'$B:$B,'+B6+'&"")';
    const n = kpCounts[i];
    if(n > 0) aoa2.push([scell(MONTHS[mo.m-1] + ' ' + mo.y), { t:'n', f:'IF('+B6+'="","",'+sum+')', v: n }]);
    else aoa2.push([scell(MONTHS[mo.m-1] + ' ' + mo.y), { t:'str', f:'IF('+B6+'="","",IF('+sum+'=0,"—",'+sum+'))', v: '—' }]);
  });
  aoa2.push([scell('الإجمالي'), { t:'n', f:'IF('+B6+'="",0,SUM($B$'+LIST0+':$B$'+LAST+'))', v: kpTotal }]);
  aoa2.push([]);
  aoa2.push([]);
  aoa2.push([scell('المختص'), scell('مدير الوحدة'), scell('يعتمد مدير المستشفى')]);

  const ws2 = XLSX.utils.aoa_to_sheet(aoa2);
  ws2['!ref'] = 'A1:D' + SIG_ROW;
  ws2['!cols'] = [{ wch:30 }, { wch:18 }, { wch:22 }, { wch:16 }];
  ws2['!rows'] = [{ hpt:26 }, { hpt:18 }];
  ws2['!rows'][SIG_ROW-1] = { hpt:30 };
  const merges2 = [
    { s:{r:0,c:0}, e:{r:0,c:3} }, { s:{r:1,c:0}, e:{r:1,c:3} }, { s:{r:3,c:0}, e:{r:3,c:3} },
    { s:{r:4,c:1}, e:{r:4,c:3} }, { s:{r:5,c:1}, e:{r:5,c:3} }, { s:{r:6,c:1}, e:{r:6,c:3} },
    { s:{r:7,c:1}, e:{r:7,c:3} }, { s:{r:8,c:1}, e:{r:8,c:3} },
    { s:{r:9,c:1}, e:{r:9,c:3} }, { s:{r:10,c:1}, e:{r:10,c:3} },
    { s:{r:12,c:1}, e:{r:12,c:3} }
  ];
  for(let i=0; i<LISTN; i++) merges2.push({ s:{r:LIST0-1+i,c:1}, e:{r:LIST0-1+i,c:3} });
  merges2.push({ s:{r:TOTAL_ROW-1,c:1}, e:{r:TOTAL_ROW-1,c:3} });
  ws2['!merges'] = merges2;
  const stMap = [['A1',0], ['A2',1], ['A4',2]];
  ['A5','A6','A7','A8','A9','A10','A11'].forEach(a => stMap.push([a,3]));
  ['B5','B7','B10','B11'].forEach(a => stMap.push([a,4]));
  stMap.push(['B6',11], ['B8',12], ['B9',12]);
  stMap.push(['A13',5], ['B13',5]);
  for(let i=0; i<LISTN; i++){ stMap.push(['A'+(LIST0+i),7], ['B'+(LIST0+i),6]); }
  stMap.push(['A'+TOTAL_ROW,8], ['B'+TOTAL_ROW,9]);
  ['A','B','C'].forEach(c => stMap.push([c+SIG_ROW,10]));
  window.__ksStyleMap = stMap;
  window.__mxStyleMap = stMap1;
  window.__ksListRef = null;
  window.__ksLastRow = SIG_ROW;

  XLSX.utils.book_append_sheet(wb, ws2, 'كشف حساب');
  return true;
}
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
// ===== تنسيق شيت كشف حساب (تصميم نموذج ٣) =====
function ksStylesPatch(stylesXml){
  const num = (re) => { const m = stylesXml.match(re); return m ? +m[1] : 0; };
  const nFonts = num(/<fonts count="(\d+)"/);
  const nFills = num(/<fills count="(\d+)"/);
  const nBorders = num(/<borders count="(\d+)"/);
  const nXfs = num(/<cellXfs count="(\d+)"/);
  const NF = 200;
  const F = 'Arial';
  const fonts = [
    '<font><b/><sz val="16"/><color rgb="FF12343F"/><name val="'+F+'"/></font>',
    '<font><b/><sz val="11"/><color rgb="FF1F5E6E"/><name val="'+F+'"/></font>',
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="'+F+'"/></font>',
    '<font><b/><sz val="10"/><color rgb="FF5A6672"/><name val="'+F+'"/></font>',
    '<font><b/><sz val="12"/><color rgb="FF12343F"/><name val="'+F+'"/></font>',
    '<font><sz val="11"/><color rgb="FF000000"/><name val="'+F+'"/></font>',
    '<font><b/><sz val="10"/><color rgb="FF12343F"/><name val="'+F+'"/></font>',
    '<font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="'+F+'"/></font>'
  ];
  const solid = c => '<fill><patternFill patternType="solid"><fgColor rgb="'+c+'"/><bgColor indexed="64"/></patternFill></fill>';
  const fills = [solid('FF12343F'), solid('FF1F5E6E'), solid('FFEAF2F4'), solid('FFFFF8E1')];
  const ln = (side, style, c) => '<'+side+' style="'+style+'"><color rgb="'+c+'"/></'+side+'>';
  const sides = (style, c) => ln('left', style, c) + ln('right', style, c) + ln('top', style, c) + ln('bottom', style, c);
  const borders = [
    '<border>'+sides('thin','FF9FB8BF')+'<diagonal/></border>',
    '<border>'+ln('left','thin','FF9FB8BF')+ln('right','thin','FF9FB8BF')+ln('top','medium','FF12343F')+ln('bottom','medium','FF12343F')+'<diagonal/></border>',
    '<border><left/><right/>'+ln('top','dotted','FF12343F')+'<bottom/><diagonal/></border>',
    '<border>'+sides('thin','FF12343F')+'<diagonal/></border>',
    '<border><left/><right/>'+ln('top','hair','FFDCE5E8')+ln('bottom','hair','FFDCE5E8')+'<diagonal/></border>'
  ];
  const xf = (f, fill, b, h, fmt) => '<xf numFmtId="'+(fmt||0)+'" fontId="'+(nFonts+f)+'" fillId="'+(fill==null?0:nFills+fill)+'" borderId="'+(b==null?0:nBorders+b)+'" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" applyNumberFormat="1"><alignment horizontal="'+(h||'center')+'" vertical="center" wrapText="1"/></xf>';
  const xfs = [
    xf(0, null, null, 'center'),
    xf(1, null, null, 'center'),
    xf(2, 0, 0, 'center'),
    xf(3, 2, 0, 'right'),
    xf(4, 2, 0, 'right'),
    xf(2, 1, 0, 'center'),
    xf(5, null, 0, 'center'),
    xf(5, null, 0, 'center', NF),
    xf(7, 1, 0, 'center'),
    xf(4, 2, 0, 'center'),
    xf(6, null, 2, 'center'),
    xf(4, 3, 3, 'center'),
    xf(5, 3, 3, 'center', NF),
    xf(0, null, null, 'center'),          // 13 عنوان بيان الجلسات
    xf(2, 1, 0, 'center'),                // 14 صف السنة
    xf(2, 0, 0, 'center'),                // 15 رأس الجدول
    xf(4, null, 4, 'right'),              // 16 اسم المريض
    xf(5, null, 4, 'center'),             // 17 رقم قومي
    xf(5, null, 4, 'center'),             // 18 جهة
    xf(5, null, 4, 'center'),             // 19 م
    xf(6, 2, 0, 'center'),                // 20 خلية فيها جلسات
    xf(2, 0, 0, 'center'),                // 21 صف الإجمالي
    xf(4, 2, 0, 'center'),                // 22 رقم الإجمالي
    xf(2, 0, 0, 'center', NF)             // 23 رأس شهر (بتنسيق mmm-yy)
  ];
  let out = stylesXml;
  out = out.replace('</fonts>', fonts.join('')+'</fonts>');
  out = out.replace(/<fonts count="(\d+)"/, '<fonts count="'+(nFonts+fonts.length)+'"');
  out = out.replace('</fills>', fills.join('')+'</fills>');
  out = out.replace(/<fills count="(\d+)"/, '<fills count="'+(nFills+fills.length)+'"');
  out = out.replace('</borders>', borders.join('')+'</borders>');
  out = out.replace(/<borders count="(\d+)"/, '<borders count="'+(nBorders+borders.length)+'"');
  out = out.replace('</cellXfs>', xfs.join('')+'</cellXfs>');
  out = out.replace(/<cellXfs count="(\d+)"/, '<cellXfs count="'+(nXfs+xfs.length)+'"');
  if(out.indexOf('<numFmts') >= 0){
    out = out.replace(/<numFmts count="(\d+)"[^>]*>/, m => m.replace(/count="(\d+)"/, (mm, c) => 'count="'+(+c+1)+'"'));
    out = out.replace('</numFmts>', '<numFmt numFmtId="'+NF+'" formatCode="mmm-yy"/></numFmts>');
  } else {
    out = out.replace('<fonts', '<numFmts count="1"><numFmt numFmtId="'+NF+'" formatCode="mmm-yy"/></numFmts><fonts');
  }
  return { xml: out, base: nXfs };
}
function ksPageSetup(sheetXml, lastRow, orient){
  const area = 'A1:D' + (lastRow || 29);
  const ori = orient || 'portrait';
  let xml = sheetXml;
  if(xml.indexOf('<sheetPr') < 0){
    xml = xml.replace(/(<worksheet[^>]*>)/, '$1<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>');
  } else if(xml.indexOf('fitToPage') < 0){
    xml = xml.replace('</sheetPr>', '<pageSetUpPr fitToPage="1"/></sheetPr>');
  }
  const block = '<printOptions horizontalCentered="1"/>'+
    '<pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>'+
    '<pageSetup paperSize="9" orientation="'+ori+'" fitToWidth="1" fitToHeight="1" horizontalDpi="300" verticalDpi="300"/>';
  if(xml.indexOf('<ignoredErrors') >= 0) xml = xml.replace('<ignoredErrors', block + '<ignoredErrors');
  else xml = xml.replace('</worksheet>', block + '</worksheet>');
  xml = xml.replace(/(<dimension ref="[^"]*"\/>)/, '$1');
  return xml;
}
function ksAddPrintArea(workbookXml, sheetIndex, lastRow, sheetName, lastCol){
  const nm = sheetName || 'كشف حساب';
  const col = lastCol || 'D';
  const name = '<definedName name="_xlnm.Print_Area" localSheetId="'+sheetIndex+'">&apos;'+nm+'&apos;!$A$1:$'+col+'$'+(lastRow || 29)+'</definedName>';
  if(workbookXml.indexOf('_xlnm.Print_Area') >= 0) return workbookXml;
  if(workbookXml.indexOf('</definedNames>') >= 0) return workbookXml.replace('</definedNames>', name + '</definedNames>');
  return workbookXml.replace('</sheets>', '</sheets><definedNames>' + name + '</definedNames>');
}
function ksApplyStyles(sheetXml, styleMap, base){
  const m2 = {};
  for(let i=0;i<styleMap.length;i++){ m2[styleMap[i][0]] = base + styleMap[i][1]; }
  return sheetXml.replace(/<c r="([A-Z]+\d+)"([^>]*?)(\/?)>/g, (m, addr, attrs, slash) => {
    const st = m2[addr];
    if(st == null) return m;
    return '<c r="'+addr+'"'+attrs.replace(/ s="\d+"/, '')+' s="'+st+'"'+slash+'>';
  });
}

function buildXlsxBytes(wb, listRef){
  let bytes = null;
  try{ bytes = XLSX.write(wb, { type:'array', bookType:'xlsx', compression:false }); }
  catch(e){ window.__xlErr = String((e && e.message) || e); alert('مشكلة في تصنيع الإكسل: ' + ((e && e.message) || e)); return null; }
  try{
    const u8 = new Uint8Array(bytes);
    const map = zipEntries(u8);
    const idx = (wb.SheetNames || []).indexOf('كشف حساب') + 1;
    const key = 'xl/worksheets/sheet' + idx + '.xml';
    if(idx > 0 && map[key]){
      const dec = new TextDecoder('utf-8'), enc = new TextEncoder();
      const styleMap = window.__ksStyleMap || [];
      const mxMap = window.__mxStyleMap || [];
      const mxIdx = (wb.SheetNames || []).indexOf('بيان الجلسات') + 1;
      const mxKey = mxIdx > 0 ? 'xl/worksheets/sheet' + mxIdx + '.xml' : null;
      let styleBase = 0;
      const files = [];
      let stylesXml = null;
      if(map['xl/styles.xml']){
        stylesXml = dec.decode(zipRawData(u8, map['xl/styles.xml']));
      }
      let patched = null;
      if(stylesXml && styleMap.length){
        const patchedStyles = ksStylesPatch(stylesXml);
        stylesXml = patchedStyles.xml;
        styleBase = patchedStyles.base;
      }
      const fitExtra = window.__fitExtra || [];
      Object.keys(map).forEach(n => {
        let data = zipRawData(u8, map[n]);
        const exFit = fitExtra.find(x => n === 'xl/worksheets/sheet' + ((wb.SheetNames || []).indexOf(x.name) + 1) + '.xml');
        if(exFit && n !== key) data = enc.encode(ksPageSetup(dec.decode(data), exFit.lastRow));
        if(n === key){
          let xml = dec.decode(data);
          if(styleMap.length) xml = ksApplyStyles(xml, styleMap, styleBase);
          xml = ksPageSetup(xml, window.__ksLastRow);
          data = enc.encode(xml);
        } else if(n === mxKey && mxMap.length){
          let xml = dec.decode(data);
          xml = ksApplyStyles(xml, mxMap, styleBase);
          data = enc.encode(xml);
        } else if(n === 'xl/styles.xml' && stylesXml){
          data = enc.encode(stylesXml);
        } else if(n === 'xl/workbook.xml'){
          data = enc.encode(ksAddPrintArea(dec.decode(data), idx - 1, window.__ksLastRow));
        }
        files.push({ name:n, data:data });
      });
      bytes = ks3zip(files);
    }
  }catch(e){ window.__xlErr = String((e && e.message) || e); }
  /* شيتات إضافية عايزينها تتطبع في صفحة واحدة */
  try{
    const fitExtra = window.__fitExtra || [];
    if(fitExtra.length){
      const u8b = new Uint8Array(bytes);
      const mapB = zipEntries(u8b);
      const decB = new TextDecoder('utf-8'), encB = new TextEncoder();
      const files = [];
      Object.keys(mapB).forEach(n => {
        let data = zipRawData(u8b, mapB[n]);
        const exFit = fitExtra.find(x => n === 'xl/worksheets/sheet' + ((wb.SheetNames || []).indexOf(x.name) + 1) + '.xml');
        if(exFit) data = encB.encode(ksPageSetup(decB.decode(data), exFit.lastRow, exFit.orientation));
        else if(n === 'xl/workbook.xml'){
          let wx = decB.decode(data);
          fitExtra.forEach(x => { wx = ksAddPrintArea(wx, (wb.SheetNames || []).indexOf(x.name), x.lastRow, x.name, x.lastCol || 'J'); });
          data = encB.encode(wx);
        }
        files.push({ name:n, data:data });
      });
      bytes = ks3zip(files);
    }
  }catch(e){ window.__xlErr = String((e && e.message) || e); }
  return bytes;
}
function xlsxSaveWithPickers(wb, fname, listRef){
  const bytes = buildXlsxBytes(wb, listRef);
  window.__fitExtra = null;
  if(!bytes) return;
  saveBytes(bytes, fname, XLSX_MIME);
}
function exportTwoSheetsExcel(){
  if(typeof XLSX === 'undefined'){ alert('مكتبة الإكسل مش محمّلة'); return; }
  if(!ksSelectedPatient()){ ksAskModal(); return; }
  if(!allSessionsRows().length){ alert('مفيش جلسات مسجّلة'); return; }
  window.__xlErr = '';
  try{
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views:[{ RTL:true }], CalcPr:{ fullCalcOnLoad:true } };
    addSessionsAndSearchSheets(wb);
    xlsxSaveWithPickers(wb, 'بيان الجلسات وكشف الحساب.xlsx', window.__ksListRef || null);
  }catch(e){
    alert('مشكلة في تصدير الإكسل: ' + ((e && e.message) || e));
  }
}
function viewMore(){
  const items = [
    ['ks','🧾','كشف حساب','بيان جلسات لمريض واحد من فترة لفترة'],
    ['gov','🏛️','كشف الجهات', S.gov.length+' حالة'],
        ['renew','🔁','التجديد', (function(){ const r=liveRenewRows(); const p=r.filter(x=>!x.renewed).length; return r.length+' حالة — محتاج تجديد: '+p; })()],
        ['archive','🗄️','الأرشيف', archiveLive().length+' حالة'],
    ['expiring','⏰','قرارات منتهية وقرب تنتهي', expiringRows().length+' حالة محتاجة متابعة'],
    ['search','🔎','بحث شامل',''],
    ['dash','📊','لوحة المتابعة',''],
    ['settings','⚙️','إعدادات وتصدير','']
  ];
  return '<h2>المزيد</h2>' +
    '<div class="card" style="padding:10px">'+
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
        '<div><div style="font-weight:700;font-size:13.5px">تحديث التطبيق</div>'+
        '<div style="font-size:11.5px;color:#5A6672">'+versionLabel()+' — لو حاسس إن فيه نسخة أحدث</div></div>'+
        '<button class="btn teal sm" data-act="forceUpdate">تحديث</button>'+
      '</div>'+
    '</div>' +
    items.map(i =>
    '<div class="rowline" data-act="go" data-r="'+i[0]+'"><div><div class="nm">'+i[1]+' '+i[2]+'</div>'+
    '<div class="meta">'+i[3]+'</div></div><div class="side">›</div></div>').join('');
}
function viewGov(){
  const counts = {};
  S.gov.forEach(g => { counts[g.g||'غير مسجل'] = (counts[g.g||'غير مسجل']||0)+1; });
  const bars = Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([k,v]) => {
    const pct = Math.round(v / S.gov.length * 100);
    return '<div class="bar"><div class="bl">'+esc(k)+'</div><div class="b"><i style="width:'+pct+'%"></i></div><div class="bn">'+v+'</div></div>';
  }).join('');
  const rows = S.gov.map(g => '<div class="rowline"><div style="min-width:0"><div class="nm">'+esc(g.name)+'</div>'+
    '<div class="meta">'+esc(g.nid)+'</div></div><div class="side">'+esc(g.g||'—')+'</div></div>').join('');
  return '<h2>كشف الجهات</h2><div class="sub">'+S.gov.length+' حالة</div>'+
    '<div class="card">'+bars+'</div>'+rows;
}
function archiveBackInPatients(a){
  const p = S.patients.find(x => String(x.nid) === String(a.nid));
  return !!(p && !p.exitReason);
}
function archiveLive(){
  return S.archive.filter(a => !archiveBackInPatients(a));
}
function viewArchive(){
  const live = archiveLive();
  const back = S.archive.length - live.length;
  const reasons = {};
  live.forEach(a => { const r = a.reason || 'غير محدد'; reasons[r] = (reasons[r]||0)+1; });
  const chips = Object.entries(reasons).map(([r,n]) =>
    '<button class="btn '+(ui.afilter===r?'':'ghost')+' sm" data-act="afilter" data-f="'+esc(r)+'">'+esc(r)+' '+n+'</button>').join('');
  let list = live;
  if(ui.afilter!=='all') list = list.filter(a => (a.reason||'غير محدد') === ui.afilter);
  const rows = list.map(a => '<div class="rowline" data-act="archiveEdit" data-i="'+S.archive.indexOf(a)+'"><div style="min-width:0"><div class="nm">'+esc(a.name)+'</div>'+
    '<div class="meta">'+esc(a.nid)+(a.death?(' · '+fmt(a.death)):'')+(a.notes?(' · '+esc(a.notes)):'')+'</div></div>'+
    '<div class="side"><span class="pill p-exit">'+esc(a.reason||'غير محدد')+'</span></div></div>').join('');
  return '<h2>الأرشيف</h2><div class="sub">'+live.length+' حالة خرجت من الملف الأصلي'+(back?(' · <b>'+back+'</b> رجعوا لمرضى حالين ومش محسوبين هنا'):'')+'</div>'+
    '<div class="btns" style="margin-bottom:10px">'+
      '<button class="btn '+(ui.afilter==='all'?'':'ghost')+' sm" data-act="afilter" data-f="all">الكل</button>'+chips+
    '</div>'+(rows || '<div class="empty">مفيش حالات</div>');
}
function archiveForm(i){
  const a = S.archive[i];
  if(!a) return;
  const reasons = EXIT_REASONS.slice();
  if(a.reason && reasons.indexOf(a.reason)<0) reasons.push(a.reason);
  openModal(
    '<h3>تعديل حالة من الأرشيف</h3>'+
    '<div class="sub">'+esc(a.name||'')+' — '+esc(a.nid||'')+'</div>'+
    '<label>الاسم</label><input type="text" id="a_name" value="'+esc(a.name||'')+'">'+
    '<label>الرقم القومي</label><input type="text" id="a_nid" inputmode="numeric" value="'+esc(a.nid||'')+'">'+
    '<div class="grid2">'+
      '<div><label>سبب الخروج</label><select id="a_reason"><option value="">— غير محدد —</option>'+
        reasons.map(r => '<option value="'+esc(r)+'"'+(a.reason===r?' selected':'')+'>'+esc(r)+'</option>').join('')+
      '</select></div>'+
      '<div><label>تاريخ الخروج / الوفاة</label><input type="date" id="a_date" value="'+esc(a.death||'')+'"></div>'+
    '</div>'+
    '<div class="grid2">'+
      '<div><label>بداية القرار</label><input type="date" id="a_start" value="'+esc(a.start||'')+'"></div>'+
      '<div><label>انتهاء القرار</label><input type="date" id="a_end" value="'+esc(a.end||'')+'"></div>'+
    '</div>'+
    '<label>رقم القرار</label><input type="text" id="a_dec" inputmode="numeric" value="'+esc(a.dec||'')+'">'+
    '<label>ملاحظات</label><input type="text" id="a_notes" value="'+esc(a.notes||'')+'">'+
    '<div class="btns" style="margin-top:12px">'+
      '<button class="btn" data-act="saveArchive" data-i="'+i+'">حفظ التعديل</button>'+
    '</div>'+
    '<div class="btns" style="margin-top:10px">'+
      '<button class="btn teal wide" data-act="restoreArchive" data-i="'+i+'">↩ إرجاع للمرضى (يضيفه في أسماء المرضى)</button>'+
    '</div>'+
    '<div class="btns" style="margin-top:10px">'+
      '<button class="btn ghost" data-act="delArchive" data-i="'+i+'">حذف من الأرشيف</button>'+
      '<button class="btn ghost" data-act="closeModal">إلغاء</button>'+
    '</div>'
  );
}
function readArchiveFields(){
  const g = s => { const el = $('#'+s); return el ? el.value.trim() : ''; };
  return { name:g('a_name'), nid:code(g('a_nid')), reason:g('a_reason'), death:g('a_date'),
    start:g('a_start'), end:g('a_end'), dec:code(g('a_dec')), notes:g('a_notes') };
}
function saveArchive(i){
  const a = S.archive[i]; if(!a) return;
  const f = readArchiveFields();
  if(!f.name || !f.nid){ alert('الاسم والرقم القومي مطلوبين'); return; }
  Object.assign(a, f);
  save(); closeModal(); render(); showToast('اتحفظ التعديل');
}
function restoreArchive(i){
  const a = S.archive[i]; if(!a) return;
  const f = readArchiveFields();
  if(!f.name || !f.nid){ alert('الاسم والرقم القومي مطلوبين'); return; }
  if(S.patients.some(p => p.nid === f.nid)){ alert('الرقم القومي ده موجود بالفعل في أسماء المرضى'); return; }
  if(!confirm('هيترجع «'+f.name+'» لأسماء المرضى ويتشال من الأرشيف. تكمل؟')) return;
  S.patients.push({ id: nextId(), nid: f.nid, name: f.name, start: f.start || '', end: f.end || '',
    dec: f.dec || '', user:'', pwd:'', mobile:'', exitDate:'', exitReason:'', notes: f.notes || '' });
  if(govOf(f.nid)) syncGov(f.nid, f.nid, govOf(f.nid), f.name);
  S.archive.splice(i, 1);
  save(); closeModal(); render(); showToast('رجع لأسماء المرضى');
}
function delArchive(i){
  const a = S.archive[i]; if(!a) return;
  if(!confirm('يتشال «'+(a.name||'')+'» من الأرشيف خالص؟')) return;
  S.archive.splice(i, 1);
  save(); closeModal(); render();
}
function liveRenewRows(){
  return (S.renew || []).map(r => {
    const p = S.patients.find(x => String(x.nid) === String(r.nid)) || null;
    const renewed = !!(p && p.end && (!r.end || p.end > r.end));
    return {
      name: p ? p.name : r.name,
      nid: r.nid,
      oldDec: r.dec || '', oldEnd: r.end || '',
      dec: p ? (p.dec || r.dec || '') : (r.dec || ''),
      end: p ? (p.end || r.end || '') : (r.end || ''),
      st: p ? (p.exitReason ? 'خارج' : statusOf(p).label) : 'مش في مرضى حالين',
      renewed: renewed,
      inPatients: !!p
    };
  }).sort((a,b) => {
    if(a.renewed !== b.renewed) return a.renewed ? 1 : -1;
    return String(a.end || '').localeCompare(String(b.end || ''));
  });
}
function viewRenew(){
  const rows = liveRenewRows();
  const pending = rows.filter(r => !r.renewed).length;
  const body = rows.map(r =>
    '<div class="rowline"><div style="min-width:0"><div class="nm">'+esc(r.name)+'</div>'+
      '<div class="meta">'+esc(r.nid)+' · قرار '+esc(r.oldDec||'—')+(r.renewed && r.dec && r.dec !== r.oldDec ? (' → '+esc(r.dec)) : '')+'</div>'+
      '<div class="meta">انتهاء القرار: '+(r.oldEnd?fmt(r.oldEnd):'—')+(r.renewed && r.end && r.end !== r.oldEnd ? (' → <b>'+fmt(r.end)+'</b>') : '')+' · '+esc(r.st)+'</div></div>'+
      '<div class="side"><span class="pill '+(r.renewed?'p-saleem':'p-exp')+'">'+(r.renewed?'اتجدد ✓':'محتاج تجديد')+'</span></div></div>').join('');
  return '<h2>التجديد</h2>'+
    '<div class="sub">'+rows.length+' حالة في ملف التجديد — محتاج تجديد: <b>'+pending+'</b> · اتجدد: <b>'+(rows.length-pending)+'</b> · البيانات بتتحدّث من تاب «مرضى حالين» فورًا</div>'+
    (body || '<div class="empty">مفيش حالات</div>');
}
function viewSearch(){
  const q = ui.sq.trim();
  let pres = [], ares = [];
  if(q){
    pres = S.patients.filter(p => (p.name||'').includes(q) || (p.nid||'').includes(q) || (p.user||'').includes(q) || (p.dec||'').includes(q));
    ares = S.archive.filter(a => (a.name||'').includes(q) || (a.nid||'').includes(q));
  }
  const pr = pres.map(p => {
    const st = statusOf(p);
    return '<div class="rowline" data-act="edit" data-id="'+p.id+'"><div style="min-width:0"><div class="nm">'+esc(p.name)+'</div>'+
      '<div class="meta">'+esc(p.nid)+' · '+esc(p.user||'')+' · '+(p.end?fmt(p.end):'—')+'</div></div>'+
      '<div class="side"><span class="pill '+st.cls+'">'+st.label+'</span></div></div>';
  }).join('');
  const ar = ares.map(a => '<div class="rowline" data-act="archiveEdit" data-i="'+S.archive.indexOf(a)+'"><div style="min-width:0"><div class="nm">'+esc(a.name)+'</div>'+
    '<div class="meta">'+esc(a.nid)+' · أرشيف</div></div><div class="side"><span class="pill p-exit">'+esc(a.reason||'غير محدد')+'</span></div></div>').join('');
  return '<h2>بحث شامل</h2>'+
    '<div class="searchbar"><input type="text" id="sq" placeholder="اسم / رقم قومي / يوزر / رقم قرار" value="'+esc(ui.sq)+'"></div>'+
    (q ? ('<div class="sub">'+(pres.length+ares.length)+' نتيجة</div>'+(pr+ar || '<div class="empty">مفيش نتائج</div>')) : '<div class="empty">اكتب حاجة فوق</div>');
}
function viewDash(){
  const all = S.patients;
  const c = k => all.filter(p => statusOf(p).k === k).length;
  const gcount = {};
  S.gov.forEach(g => { gcount[g.g||'غير مسجل'] = (gcount[g.g||'غير مسجل']||0)+1; });
  const bars = Object.entries(gcount).sort((a,b)=>b[1]-a[1]).map(([k,v]) => {
    const pct = Math.round(v / S.gov.length * 100);
    return '<div class="bar"><div class="bl">'+esc(k)+'</div><div class="b"><i style="width:'+pct+'%"></i></div><div class="bn">'+v+'</div></div>';
  }).join('');
  const soon = activePatients().filter(p => p.end && daysLeft(p) >= 0 && daysLeft(p) <= 30)
    .sort((a,b)=>a.end<b.end?-1:1).slice(0,8)
    .map(p => '<div class="rowline" data-act="edit" data-id="'+p.id+'"><div style="min-width:0"><div class="nm">'+esc(p.name)+'</div>'+
      '<div class="meta">ينتهي '+fmt(p.end)+'</div></div><div class="side"><b style="color:#B26B00">'+daysLeft(p)+' يوم</b></div></div>').join('');
  return '<h2>لوحة المتابعة</h2>'+
    '<div class="kpis">'+kpi('إجمالي',all.length,'blue')+kpi('شغالين',activePatients().length,'green')+kpi('سليم',c('ok'),'green')+
      kpi('قرب ينتهي',c('near'),'amber')+kpi('منتهي',c('exp'),'red')+kpi('أرشيف',S.archive.length,'grey')+'</div>'+
    '<div class="card"><h2 style="font-size:14px">حسب الجهة</h2>'+bars+'</div>'+
    '<h2 style="font-size:14px">أقرب قرارات تنتهي</h2>'+(soon||'<div class="empty">مفيش</div>');
}
function viewSettings(){
  const st = S.settings;
  return '<h2>إعدادات وتصدير</h2>'+
  '<div class="card">'+
    '<label>سطر الهيدر الأول (الطباعة)</label><input type="text" id="set_h1" value="'+esc(st.header1)+'">'+
    '<label>سطر الهيدر الثاني</label><input type="text" id="set_h2" value="'+esc(st.header2)+'">'+
    '<button class="btn sm" style="margin-top:10px" data-act="saveSettings">حفظ الهيدر</button>'+
  '</div>'+
  '<div class="card"><h2 style="font-size:14px">النسخ والتصدير</h2>'+
    '<div class="btns">'+
      '<button class="btn teal wide" data-act="forceUpdate">تحديث التطبيق (جيب آخر نسخة)</button>'+
      '<button class="btn teal wide" data-act="saveAll">حفظ الكل — إكسل + نسخة احتياطية</button>'+
      '<label class="btn ghost wide filelabel">استرجاع نسخة احتياطية<input type="file" class="fileinput" data-mode="json" accept=".json,application/json"></label>'+
      '<label class="btn ghost wide filelabel">استيراد ملف الإكسل الأصلي<input type="file" class="fileinput" data-mode="xlsx" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"></label>'+
      '<button class="btn red wide" data-act="wipe">مسح كل البيانات</button>'+
    '</div>'+
  '</div>'+
  '<div class="card"><div class="sub" style="margin:0">البيانات كلها محفوظة على تليفونك بس. مفيش أي بيانات على السيرفر — الموقع فيه الكود فقط.</div></div>'+
  '<div class="sub" style="text-align:center">'+versionLabel()+' · '+S.patients.length+' مريض · '+S.archive.length+' أرشيف</div>';
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if(!el) return;
  const a = el.dataset.act;
  if(a==='go'){ go(el.dataset.r); }
  else if(a==='edit'){ patientForm(+el.dataset.id); }
  else if(a==='new'){ patientForm(null); }
  else if(a==='savePatient'){ savePatient(el.dataset.id); }
  else if(a==='delPatient'){
    if(confirm('تحذف المريض؟')){
      S.patients = S.patients.filter(p => p.id !== +el.dataset.id);
      save(); closeModal(); render();
    }
  }
  else if(a==='closeModal'){ closeModal(); }
  else if(a==='savePending'){ savePending(); }
  else if(a==='saveBothOne'){ saveBothOne(+el.dataset.i); }
  else if(a==='expiringXlsx'){ expiringXlsx(); }
  else if(a==='expiringPdf'){ expiringPdf(); }
  else if(a==='ksGoPick'){ closeModal(); ui.ksNid = ''; ui.ksQ = ''; go('ks'); }
  else if(a==='ksSkipAndSave'){ window.__skipKs = 1; closeModal(); exportEverything(); }
  else if(a==='saveOpen'){ saveOpen(); }
  else if(a==='saveAll'){ exportEverything(); }
  else if(a==='pfilter'){ ui.pfilter = el.dataset.f; render(); }
  else if(a==='afilter'){ ui.afilter = el.dataset.f; render(); }
  else if(a==='archiveEdit'){ archiveForm(+el.dataset.i); }
  else if(a==='saveArchive'){ saveArchive(+el.dataset.i); }
  else if(a==='restoreArchive'){ restoreArchive(+el.dataset.i); }
  else if(a==='delArchive'){ delArchive(+el.dataset.i); }
  else if(a==='forceUpdate'){ forceUpdate(); }
  else if(a==='pickPdf'){ pickDecisionPdf(); }
  else if(a==='saveDecision'){ saveDecisionPatient(); }
  else if(a==='openPdf'){ openPatientPdf(+el.dataset.id); }
  else if(a==='slot'){ slotPick(el.dataset.nid, +el.dataset.i); }
  else if(a==='quickDays'){ quickDays(el.dataset.nid); }
  else if(a==='saveQuickDays'){ saveQuickDays(el.dataset.nid); }
  else if(a==='saveSlot'){ saveSlot(el.dataset.nid, +el.dataset.i); }
  else if(a==='clearSlot'){ clearSlot(el.dataset.nid, +el.dataset.i); }
  else if(a==='printMonthly'){ printMonthly(); }
  else if(a==='exportPdf'){ exportMonthlyPdf(); }
  else if(a==='exportMonthXls'){ exportMonthlyExcel(); }
  else if(a==='exportStatement'){ exportMonthlyPdf('total'); }
  else if(a==='importStmt'){ pickStatementPdf(); }
  else if(a==='importSess'){ pickFile('sess'); }
  else if(a==='sessCsv'){ sessCsvForm(); }
  else if(a==='saveSessCsv'){ saveSessCsv(); }
  else if(a==='monthFilePdf'){ exportMonthFilePdf(); }
  else if(a==='monthFileXls'){ exportMonthFileExcel(); }
  else if(a==='ksPick'){ ui.ksNid = el.dataset.nid; ui.ksQ = ''; render(); }
  else if(a==='ksClear'){ ui.ksNid = ''; ui.ksQ = ''; render(); }
  else if(a==='ksPdf'){ exportKSPdf(); }
  else if(a==='ksXls'){ exportKSExcel(); }
  else if(a==='ksFull'){ fullStatementMenu(); }
  else if(a==='ksFullPdf'){ closeModal(); exportFullStatementPdf(); }
  else if(a==='ksFullXls'){ closeModal(); exportFullStatementXlsx(); }
  else if(a==='ksTwoSheets'){ exportTwoSheetsExcel(); }
  else if(a==='exportExcel'){ exportExcel(); }
  else if(a==='listPdf'){ exportListPdf(); }
  else if(a==='listExcel'){ exportListExcel(); }
  else if(a==='clearDates'){ ui.pFrom = ''; ui.pTo = ''; render(); }
  else if(a==='backup'){ backup(); }
  else if(a==='restore'){ pickFile('restore'); }
  else if(a==='importXlsx'){ pickFile('xlsx'); }
  else if(a==='saveSettings'){
    S.settings.header1 = $('#set_h1').value.trim() || DEFAULT_SETTINGS.header1;
    S.settings.header2 = $('#set_h2').value.trim() || DEFAULT_SETTINGS.header2;
    save(); render();
  }
  else if(a==='wipe'){
    if(confirm('هيتشال كل حاجة من التليفون. متأكد؟') && confirm('آخر تأكيد — مسح كل البيانات؟')){
      S = blankState(); save(); render();
    }
  }
});
document.addEventListener('input', e => {
  if(e.target.id==='pq'){ ui.pq = e.target.value; const pos = e.target.selectionStart; render(); const el = $('#pq'); if(el){ el.focus(); el.setSelectionRange(pos,pos); } }
  if(e.target.id==='ks_q'){ ui.ksQ = e.target.value; const pos = e.target.selectionStart; render(); const el = $('#ks_q'); if(el){ el.focus(); el.setSelectionRange(pos,pos); } }
  if(e.target.id==='cq'){ ui.cq = e.target.value; const pos = e.target.selectionStart; render(); const el = $('#cq'); if(el){ el.focus(); el.setSelectionRange(pos,pos); } }
  if(e.target.id==='sq'){ ui.sq = e.target.value; const pos = e.target.selectionStart; render(); const el = $('#sq'); if(el){ el.focus(); el.setSelectionRange(pos,pos); } }
});
document.addEventListener('change', e => {
  if(e.target.id==='mMonth'){ ui.mM = +e.target.value; render(); }
  if(e.target.id==='mYear'){ ui.mY = +e.target.value; render(); }
  if(e.target.id==='p_from'){ ui.pFrom = e.target.value; render(); }
  if(e.target.id==='p_to'){ ui.pTo = e.target.value; render(); }
  if(e.target.id==='p_df'){ ui.pDf = e.target.value; render(); }
  if(e.target.id==='ks_fm'){ ui.ksFM = +e.target.value; render(); }
  if(e.target.id==='ks_fy'){ ui.ksFY = +e.target.value; render(); }
  if(e.target.id==='ks_tm'){ ui.ksTM = +e.target.value; render(); }
  if(e.target.id==='ks_ty'){ ui.ksTY = +e.target.value; render(); }
  if(e.target.classList && e.target.classList.contains('fileinput')){
    const f = e.target.files && e.target.files[0];
    const md = e.target.dataset.mode || '';
    try{ e.target.value = ''; }catch(err){}
    handleFile(f, md);
  }
});

/* ---------- print ---------- */
function buildPrint(mode){
  const uptoTotal = (mode === 'total');   // كشف حساب تجهيز: لحد عمود الإجمالي
  const y = ui.mY, m = ui.mM;
  let list = monthPatients(y, m);
  if(uptoTotal) list = sortByGov(list);
  const monthTxt = MONTHS[m-1] + ' ' + y;
  const title = uptoTotal ? ('كشف حساب تجهيز — عدد الجلسات الغسيل الكلوي شهري — ' + monthTxt)
                          : ('بيان عدد الجلسات الغسيل الكلوي شهري — ' + monthTxt);
  const h1 = (S.settings.header1 || '').trim();
  const bigSt = uptoTotal ? ' style="font-size:13px"' : '';
  const head = '<div class="pheadwrap"><div class="phead">'+(h1 ? '<div'+bigSt+'>'+esc(h1)+'</div>' : '')+'<div'+bigSt+'>'+esc(S.settings.header2)+'</div></div>'+
    '<div class="ptitle"'+(uptoTotal ? ' style="font-size:18px;margin:6px 0 10px"' : '')+'>'+title+'</div></div>';
  const THS = uptoTotal ? ' style="padding:9px 2px;font-size:12px"' : '';
  const th = '<tr><th'+THS+'>م</th><th'+THS+'>الرقم القومي</th><th'+THS+'>الاسم</th>'+
    (uptoTotal ? '<th'+THS+'>الجهة</th>' : '')+
    '<th'+THS+'>الشهر</th><th'+THS+'>السنة</th>'+
    Array.from({length:15},(_,i)=>'<th'+THS+'>'+(i+1)+'</th>').join('')+
    '<th'+THS+'>الإجمالي</th>'+(uptoTotal ? '' : '<th>ملاحظات</th><th>البيان التلقائي</th>')+'</tr>';
  const TD = uptoTotal ? ' style="height:44px;font-size:13px"' : '';
  const TDn = uptoTotal ? ' style="height:44px;font-size:13px;text-align:right"' : ' style="text-align:right"';
  const rowArr = list.map((p,i) => {
    const days = sessionsOf(p.nid, y, m);
    return '<tr><td'+TD+'>'+(i+1)+'</td><td'+TD+'>'+esc(p.nid)+'</td><td'+TDn+'>'+esc(p.name)+'</td>'+
      (uptoTotal ? '<td style="height:44px;font-size:12px;text-align:right">'+esc(govOfPatient(p).label)+'</td>' : '')+
      '<td'+TD+'>'+MONTHS[m-1]+'</td><td'+TD+'>'+y+'</td>'+
      Array.from({length:15},(_,k)=>'<td'+TD+'>'+(days[k]||'')+'</td>').join('')+
      '<td'+TD+'>'+(uptoTotal ? '' : '<b>'+monthCount(p.nid, y, m)+'</b>')+'</td>'+(uptoTotal ? '' : '<td></td><td style="text-align:right;font-size:7.5px;white-space:normal">'+esc(statement(p.nid,y,m)).replace(/\n/g,'<br>')+'</td>')+'</tr>';
  });
  const body = rowArr.join('');
  const total = list.reduce((a,p)=>a+monthCount(p.nid,y,m),0);
  const foot = '<tr><td colspan="'+(uptoTotal ? 6 : 5)+'"><b>الإجمالي الكلي</b></td>'+Array.from({length:15},()=>'<td></td>').join('')+
    '<td>'+(uptoTotal ? '' : '<b>'+total+'</b>')+'</td>'+(uptoTotal ? '' : '<td colspan="2"></td>')+'</tr>';
  const widths = uptoTotal
    ? [3.5, 11, 14, 8.5, 4.5, 3.5].concat(Array(15).fill(3.3)).concat([5])   // م، قومي، اسم، جهة، شهر، سنة، 15 يوم، إجمالي
    : [3.5, 11, 13, 5, 4].concat(Array(15).fill(2.8)).concat([5, 6, 10.5]);
  const cols = '<colgroup>'+widths.map(w => '<col style="width:'+w+'%">').join('')+'</colgroup>';
  const signs = '<div class="pfoot">'+
      '<div class="pf-item"><div class="pf-lbl">المختص</div><div class="pf-line"></div></div>'+
      (uptoTotal ? '<div class="pf-item"><div class="pf-lbl">مدير الوحدة</div><div class="pf-line"></div></div>' : '')+
      '<div class="pf-item"><div class="pf-lbl">يعتمد مدير مستشفى</div><div class="pf-line"></div></div>'+
    '</div>';
  const tblCls = uptoTotal ? 'tbl tall big20' : 'tbl tall';
  window.__printParts = { head:head, th:th, rows:rowArr, foot:foot, signs:signs, cols:cols, cls:tblCls };
  $('#printArea').innerHTML = head+'<table class="'+tblCls+'">'+cols+'<thead>'+th+'</thead><tbody>'+body+'</tbody><tfoot>'+foot+'</tfoot></table>'+signs;
}
function printMonthly(mode){ buildPrint(mode); window.print(); }

async function exportMonthlyPdf(mode){
  const uptoTotal = (mode === 'total');
  if(!monthPatients(ui.mY, ui.mM).length){
    alert('مفيش مرضى شغالين — مفيش بيان يتطبع.');
    return;
  }
  if(typeof html2canvas === 'undefined' || !window.jspdf){ printMonthly(mode); return; }
  showToast('بجهّز الـPDF…');
  buildPrint(mode);
  const parts = window.__printParts || {};
  const el = document.getElementById('printArea');
  const prev = el.getAttribute('style') || '';
  document.body.classList.add('preview-print');
  el.setAttribute('style', prev + ';position:fixed;left:-10000px;top:0;display:block;width:1400px;background:#fff;padding:10px');
  const h2c = o => html2canvas(o, { scale:1.7, backgroundColor:'#ffffff', logging:false, windowWidth:1400 });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ROWS_PER_PAGE = (mode === 'total') ? 20 : 25;
  const rows = parts.rows || [];
  const chunks = [];
  for(let i=0; i<rows.length; i+=ROWS_PER_PAGE) chunks.push(rows.slice(i, i+ROWS_PER_PAGE));
  if(!chunks.length) chunks.push([]);

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation:'landscape', unit:'mm', format:'a4' });
  const pw = 297, ph = 210, m = 4;
  const imgW = pw - m*2;
  try{
    // توقيعات مرة واحدة، وتترسم تحت المربع في كل صفحة
    let signsCv = null, footHmm = 0;
    if(parts.signs){
      const sBox = document.createElement('div');
      sBox.setAttribute('style', 'position:fixed;left:-10000px;top:0;width:1400px;background:#fff;padding:8px');
      sBox.innerHTML = parts.signs;
      document.body.appendChild(sBox);
      signsCv = await h2c(sBox);
      sBox.remove();
      footHmm = Math.min(16, signsCv.height * imgW / signsCv.width);
    }
    const maxH = ph - m*2 - footHmm - 3;   // نسيب مكان التوقيعات في كل صفحة
    for(let pi=0; pi<chunks.length; pi++){
      const isLast = (pi === chunks.length - 1);
      el.innerHTML = (parts.head || '') +
        '<table class="'+(parts.cls || 'tbl tall')+'">'+(parts.cols || '')+'<thead>'+(parts.th || '')+'</thead><tbody>'+chunks[pi].join('')+'</tbody>'+
        (isLast ? '<tfoot>'+(parts.foot || '')+'</tfoot>' : '')+'</table>';
      await sleep(40);
      const cv = await h2c(el);
      let imgW2 = imgW, imgH = cv.height * imgW / cv.width;
      if(uptoTotal){
        imgH = maxH; imgW2 = cv.width * maxH / cv.height;
        if(imgW2 > imgW){ imgW2 = imgW; imgH = cv.height * imgW / cv.width; }
      } else if(imgH > maxH){ imgW2 = imgW * maxH / imgH; imgH = maxH; }
      const x = m + (imgW - imgW2)/2;
      if(pi) pdf.addPage();
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', x, m, imgW2, imgH);
      if(signsCv){
        let sy = m + imgH + 3;                       // تحت المربع على طول، في كل صفحة
        if(sy + footHmm > ph - m) sy = ph - m - footHmm;
        pdf.addImage(signsCv.toDataURL('image/jpeg', 0.92), 'JPEG', m, sy, imgW, footHmm);
      }
    }
  }catch(e){
    el.setAttribute('style', prev);
    document.body.classList.remove('preview-print');
    printMonthly(mode);
    return;
  }
  el.setAttribute('style', prev);
  document.body.classList.remove('preview-print');
  buildPrint(mode);

  // طبقة بيانات مخفية (نص أبيض صغير): تسمح برفع نفس الـPDF تاني والتطبيق يقرا الأيام ويكتب البيان لوحده
  try{
    const y0 = ui.mY, m0 = ui.mM;
    const lines = monthPatients(y0, m0).map(p => '#GS ' + p.nid + ' ' + (sessionsOf(p.nid, y0, m0).join(',') || '-'));
    pdf.setFontSize(1);
    pdf.setTextColor(255,255,255);
    const perPage = 88;
    for(let i=0; i<lines.length; i+=perPage){
      const pn = Math.floor(i/perPage) + 1;
      if(pn > pdf.getNumberOfPages()) pdf.addPage();
      pdf.setPage(pn);
      lines.slice(i, i+perPage).forEach((t,k) => { try{ pdf.text(t, 2, 4 + k*6); }catch(e){} });
    }
  }catch(e){}
  const fname = (uptoTotal ? 'كشف حساب تجهيز - ' : 'بيان جلسات الغسيل - ') + MONTHS[ui.mM-1] + ' ' + ui.mY + '.pdf';
  const blob = pdf.output('blob');
  await saveBytes(blob, fname, 'application/pdf');
}

/* ---------- excel export ---------- */
function fcell(f){ return { t:'n', f:f }; }
function scell(v){ return { t:'s', v: v==null ? '' : String(v) }; }
function listFileBase(){
  const which = ui.pDf==='start' ? 'بداية القرار' : (ui.pDf==='exit' ? 'تاريخ الخروج' : 'انتهاء القرار');
  const f = ui.pFrom ? fmt(ui.pFrom).replace(/\//g,'-') : '', t = ui.pTo ? fmt(ui.pTo).replace(/\//g,'-') : '';
  let r = 'كل المرضى';
  if(f && t) r = 'من ' + f + ' إلى ' + t;
  else if(f) r = 'من ' + f;
  else if(t) r = 'حتى ' + t;
  return 'قائمة المرضى - ' + r + ' - ' + which;
}
async function exportListPdf(){
  const list = filteredPatients();
  if(!list.length){ alert('مفيش حالات في الفلتر ده'); return; }
  if(typeof html2canvas === 'undefined' || !window.jspdf){ window.print(); return; }
  showToast('بجهّز الـPDF…');
  const h1 = (S.settings.header1 || '').trim(), h2 = S.settings.header2 || '';
  const title = 'قائمة المرضى — ' + dateFilterLabel();
  const head = '<div class="pheadwrap"><div class="phead">'+(h1 ? '<div>'+esc(h1)+'</div>' : '')+'<div>'+esc(h2)+'</div></div>'+
    '<div class="ptitle">'+esc(title)+'</div></div>';
  const th = '<tr><th>م</th><th>الاسم</th><th>الرقم القومي</th><th>الجهة</th><th>بداية القرار</th><th>انتهاء القرار</th><th>الحالة</th></tr>';
  const widths = [5, 27, 17, 14, 12, 12, 13];
  const cols = '<colgroup>'+widths.map(w => '<col style="width:'+w+'%">').join('')+'</colgroup>';
  const rowArr = list.map((p,i) => {
    const st = statusOf(p);
    return '<tr><td>'+(i+1)+'</td><td style="text-align:right">'+esc(p.name)+'</td><td>'+esc(p.nid)+'</td>'+
      '<td style="text-align:right">'+esc(govOf(p.nid)||'—')+'</td>'+
      '<td>'+(p.start?fmt(p.start):'')+'</td><td>'+(p.end?fmt(p.end):'')+'</td>'+
      '<td>'+esc(st.label)+'</td></tr>';
  });
  const foot = '<tr><td colspan="7"><b>الإجمالي: '+list.length+' حالة</b></td></tr>';
  const el = document.getElementById('printArea');
  const prev = el.getAttribute('style') || '';
  document.body.classList.add('preview-print');
  el.setAttribute('style', prev + ';position:fixed;left:-10000px;top:0;display:block;width:1400px;background:#fff;padding:10px');
  const h2c = o => html2canvas(o, { scale:1.7, backgroundColor:'#ffffff', logging:false, windowWidth:1400 });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ROWS_PER_PAGE = 25;
  const chunks = [];
  for(let i=0; i<rowArr.length; i+=ROWS_PER_PAGE) chunks.push(rowArr.slice(i, i+ROWS_PER_PAGE));
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation:'landscape', unit:'mm', format:'a4' });
  const pw = 297, ph = 210, m = 4, imgW = pw - m*2;
  try{
    for(let pi=0; pi<chunks.length; pi++){
      const isLast = (pi === chunks.length - 1);
      el.innerHTML = head + '<table class="'+(parts.cls || 'tbl tall')+'">'+cols+'<thead>'+th+'</thead><tbody>'+chunks[pi].join('')+'</tbody>'+
        (isLast ? '<tfoot>'+foot+'</tfoot>' : '')+'</table>';
      await sleep(40);
      const cv = await h2c(el);
      let w2 = imgW, h2 = cv.height * imgW / cv.width;
      if(h2 > ph - m*2){ w2 = imgW * (ph - m*2) / h2; h2 = ph - m*2; }
      if(pi) pdf.addPage();
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', m + (imgW - w2)/2, m, w2, h2);
    }
  }catch(e){
    el.setAttribute('style', prev);
    document.body.classList.remove('preview-print');
    printMonthly();
    return;
  }
  el.setAttribute('style', prev);
  document.body.classList.remove('preview-print');
  el.innerHTML = '';
  const fname = listFileBase() + '.pdf';
  const blob = pdf.output('blob');
  await saveBytes(blob, fname, 'application/pdf');
}
function exportListExcel(){
  if(typeof XLSX === 'undefined'){ alert('مكتبة الإكسل مش محمّلة'); return; }
  const list = filteredPatients();
  if(!list.length){ alert('مفيش حالات في الفلتر ده'); return; }
  const aoa = [[scell('قائمة المرضى — ' + dateFilterLabel())],
    ['م','الاسم','الرقم القومي','الجهة','بداية القرار','انتهاء القرار','الحالة','رقم القرار'].map(scell)];
  list.forEach((p,i) => {
    const st = statusOf(p);
    aoa.push([i+1, scell(p.name), scell(p.nid), scell(govOf(p.nid)||''), p.start||'', p.end||'', scell(st.label), scell(p.dec||'')]);
  });
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [5,30,17,16,12,12,12,14].map(w => ({wch:w}));
  ws['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:7} }];
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views:[{ RTL:true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'قائمة المرضى');
  xlsxSaveWithPickers(wb, listFileBase() + '.xlsx');
}

function exportExcel(){
  if(typeof XLSX === 'undefined'){ alert('مكتبة الإكسل مش محمّلة'); return; }
  try{ xlsxSaveWithPickers(buildFullWorkbook(), 'نظام الغسيل الكلوي.xlsx'); }
  catch(e){ alert('مشكلة في تصدير الإكسل: ' + ((e && e.message) || e)); }
}
function buildFullWorkbook(){
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views:[{ RTL:true }], CalcPr:{ fullCalcOnLoad:true } };

  const h1 = ['مسلسل','الرقم القومي','الاسم','نوع القرار','حالة القرار','بداية القرار','انتهاء القرار','يوزر','باسورد','رقم موبايل اليوزر','تاريخ الخروج','سبب الخروج','رقم القرار'];
  const a1 = [h1.map(scell)];
  S.patients.forEach((p,i) => {
    const r = i + 2;
    a1.push([
      i+1, scell(p.nid), scell(p.name),
      { t:'s', f:'IFERROR(VLOOKUP($B'+r+',\'كشف الجهات\'!$B:$C,2,FALSE),"غير مسجل")' },
      { t:'s', f:'IF($K'+r+'<>"","خارج",IF($G'+r+'="","بدون قرار",IF($G'+r+'<TODAY(),"منتهي",IF($G'+r+'-TODAY()<=30,"قرب ينتهي","سليم"))))' },
      p.start || '', p.end || '',
      scell(p.user), scell(p.pwd), scell(p.mobile),
      p.exitDate || '', scell(p.exitReason||''), scell(p.dec||'')
    ]);
  });
  const ws1 = XLSX.utils.aoa_to_sheet(a1);
  ws1['!cols'] = [6,17,30,14,13,12,12,16,16,14,12,11,13].map(w => ({wch:w}));
  XLSX.utils.book_append_sheet(wb, ws1, 'المرضى الحاليين');

  // تقرير شهري — نفس شكل بيان التوقيعات
  const y = ui.mY, m = ui.mM, list = activeInMonth(y, m);
  const a2 = [[scell('بيان عدد جلسات الغسيل الكلوي — شهري')]];
  a2.push(['م','الرقم القومي','الاسم','الشهر','السنة'].map(scell)
    .concat(Array.from({length:15},(_,i)=>scell(String(i+1))))
    .concat(['الإجمالي','ملاحظات','البيان التلقائي'].map(scell)));
  list.forEach((p,i) => {
    const r = i + 3, days = sessionsOf(p.nid, y, m);
    const row = [i+1, scell(p.nid), scell(p.name), scell(MONTHS[m-1]), y];
    for(let k=0;k<15;k++) row.push(days[k] ? days[k] : '');
    row.push(fcell('COUNTA(G'+r+':U'+r+')'));
    row.push('');
    row.push(scell(statement(p.nid,y,m)));
    a2.push(row);
  });
  const ws2 = XLSX.utils.aoa_to_sheet(a2, { sheetStubs:true });
  ws2['!cols'] = [5,17,28,10,7].concat(Array(15).fill(5)).concat([9,14,52]).map(w => ({wch:w}));
  ws2['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:23} }];
  XLSX.utils.book_append_sheet(wb, ws2, 'تقرير شهري');

  const dec = activePatients().filter(p => p.end).sort((a,b) => a.end < b.end ? -1 : 1);
  const a3 = [['م','الاسم','الرقم القومي','نوع القرار','بداية القرار','انتهاء القرار','الأيام المتبقية','الحالة'].map(scell)];
  dec.forEach((p,i) => {
    const r = i + 2;
    a3.push([i+1, scell(p.name), scell(p.nid), scell(govOf(p.nid)||'غير مسجل'), p.start||'', p.end||'',
      fcell('IF($F'+r+'="","",$F'+r+'-TODAY())'),
      { t:'s', f:'IF($F'+r+'="","بدون قرار",IF($F'+r+'<TODAY(),"منتهي",IF($F'+r+'-TODAY()<=30,"قرب ينتهي","سليم")))' }]);
  });
  const ws3 = XLSX.utils.aoa_to_sheet(a3);
  ws3['!cols'] = [5,30,17,14,12,12,12,13].map(w => ({wch:w}));
  XLSX.utils.book_append_sheet(wb, ws3, 'القرارات');

  const a4 = [['م','الاسم','الرقم القومي','الحالة','انتهاء القرار القديم','رقم القرار القديم','رقم القرار الحالي','انتهاء القرار الحالي','اتجدد؟'].map(scell)];
  liveRenewRows().forEach((r0,i) => {
    a4.push([i+1, scell(r0.name), scell(r0.nid), scell(r0.st||''), r0.oldEnd || '',
      scell(r0.oldDec||''), scell(r0.dec||''), r0.end || '', scell(r0.renewed ? 'اتجدد ✓' : 'محتاج تجديد')]);
  });
  const ws4 = XLSX.utils.aoa_to_sheet(a4);
  ws4['!cols'] = [5,30,17,12,12,12,15,15,15].map(w => ({wch:w}));
  XLSX.utils.book_append_sheet(wb, ws4, 'التجديد');

  const a5 = [['م','الاسم','الرقم القومي','الجهة'].map(scell)];
  S.gov.forEach((g,i) => a5.push([i+1, scell(g.name), scell(g.nid), scell(g.g||'')]));
  const ws5 = XLSX.utils.aoa_to_sheet(a5);
  ws5['!cols'] = [5,30,17,16].map(w => ({wch:w}));
  XLSX.utils.book_append_sheet(wb, ws5, 'كشف الجهات');

  const a6 = [['م','الاسم','الرقم القومي','الحالة','بداية','انتهاء','رقم القرار','التاريخ','السبب','ملاحظات'].map(scell)];
  S.archive.forEach((a,i) => a6.push([i+1, scell(a.name), scell(a.nid), scell(a.st||''), a.start||'', a.end||'',
    scell(a.dec||''), a.death||'', scell(a.reason||'غير محدد'), scell(a.notes||'')]));
  const ws6 = XLSX.utils.aoa_to_sheet(a6);
  ws6['!cols'] = [5,28,17,12,12,12,14,12,11,30].map(w => ({wch:w}));
  XLSX.utils.book_append_sheet(wb, ws6, 'أرشيف المحوّلين');

  // قرارات منتهية / قرب تنتهي
  const we = expiringWindow();
  const a7 = [[scell('قرارات منتهية وقرب تنتهي — ' + we.curLabel + ' (اللي خلص وماتجددش) + ' + we.nextLabel + ' كله')],
    ['م','الاسم','الرقم القومي','رقم الملف','رقم القرار','انتهاء القرار','الحالة','الأيام (سالب = متأخر)','عدد الجلسات','الشهر'].map(scell)];
  expiringRows().forEach((r,i) => {
    a7.push([i+1, scell(r.name), scell(r.nid), scell(r.file), scell(r.dec), fmt(r.end),
      scell(r.label), r.days, r.sess, scell(r.thisMonth ? we.curLabel : we.nextLabel)]);
  });
  const ws7 = XLSX.utils.aoa_to_sheet(a7);
  ws7['!cols'] = [5,30,17,14,15,13,15,12,11,14].map(w => ({wch:w}));
  ws7['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:9} }];
  XLSX.utils.book_append_sheet(wb, ws7, 'قرارات منتهية');

  // بيان الجلسات + كشف حساب (شيت لكل تاب)
  let __ksRef = null;
  try{ addSessionsAndSearchSheets(wb); }catch(e){ window.__xlErr = String((e && e.message) || e); }

  return wb;
}
let __bothFiles = null, __bothDone = [0,0];
function ksSelectedPatient(){
  const nid = String(ui.ksNid || '').trim();
  if(!nid) return null;
  const p = S.patients.find(x => String(x.nid) === nid);
  return (p && String(p.name || '').trim()) ? p : null;
}
function ksAskModal(){
  openModal('<h3 style="margin:0 0 6px">كشف الحساب محتاج مريض</h3>'+
    '<div class="sub">مفيش مريض محدد في تاب «كشف حساب»، فورقة كشف الحساب هتطلع فاضية من غير اسم ورقم قومي.</div>'+
    '<button class="btn teal" data-act="ksGoPick" style="width:100%;margin-top:12px">اختار المريض الأول</button>'+
    '<button class="btn ghost" data-act="ksSkipAndSave" style="width:100%;margin-top:8px">حفظ من غير ورقة كشف الحساب</button>'+
    '<div style="margin-top:8px"><button class="btn ghost sm" data-act="closeModal" style="width:100%">إلغاء</button></div>');
}
async function shareFiles(files){
  if(!navigator.share || !files || !files.length) return 'fail';
  try{ await navigator.share({ files: files }); return 'ok'; }
  catch(e){
    if(e && e.name === 'AbortError') return 'abort';
    __saveErr = saveErrText(e);
    return 'fail';
  }
}
function bothModal(){
  const fs = __bothFiles || [];
  const row = (i, label) => {
    const done = __bothDone[i];
    return '<button class="btn '+(done ? 'ghost' : 'teal')+'" data-act="saveBothOne" data-i="'+i+'" style="width:100%;margin-top:8px">'+
      (done ? '✓ ' : '') + label + (done ? ' — اتحفظ' : '') + '</button>';
  };
  openModal('<h3 style="margin:0 0 6px">حفظ النسخة الكاملة</h3>'+
    '<div class="sub" style="margin-bottom:4px">الآيفون بيحفظ ملف واحد في المرة، عشان يسألك «استبدال» وميعملش نسخ مكررة.</div>'+
    row(0, '١ — الإكسل: نظام الغسيل الكلوي.xlsx')+
    row(1, '٢ — النسخة الاحتياطية: json')+
    '<div class="sub" style="margin-top:8px;text-align:center">في كل مرة: «حفظ في الملفات» ← نفس المجلد ← «استبدال».</div>'+
    (__saveErr ? '<div class="sub" style="margin-top:6px;text-align:center;color:#B3261E">'+esc(__saveErr)+'</div>' : '')+
    '<div style="margin-top:10px"><button class="btn ghost sm" data-act="closeModal" style="width:100%">تم / إغلاق</button></div>');
}
function exportEverything(){
  if(typeof XLSX === 'undefined'){ alert('مكتبة الإكسل مش محمّلة'); return; }
  if(!ksSelectedPatient() && !window.__skipKs){ ksAskModal(); return; }
  try{
    const wb = buildFullWorkbook();
    const xb = buildXlsxBytes(wb, null);
    if(!xb){ alert('مشكلة في تصنيع الإكسل'); return; }
    const jb = new TextEncoder().encode(JSON.stringify(S, null, 1));
    __bothFiles = [
      makeFile(xb, 'نظام الغسيل الكلوي.xlsx', XLSX_MIME),
      makeFile(jb, 'الغسيل الكلوي - نسخة احتياطية.json', 'application/json')
    ];
    __bothDone = [0,0];
    __saveErr = '';
    window.__skipKs = 0;
    bothModal();
  }catch(e){ window.__skipKs = 0; alert('مشكلة في الحفظ: ' + ((e && e.message) || e)); }
}
async function saveBothOne(i){
  const f = (__bothFiles || [])[i];
  if(!f) return;
  __saveErr = '';
  const r = await shareFiles([f]);
  if(r === 'ok'){ __bothDone[i] = 1; bothModal(); showToast('اتحفظ — لو سأل: «استبدال»'); return; }
  if(r === 'abort') return;
  bothModal();
}
/* ---------- backup / restore / import ---------- */
async function backup(){
  const data = JSON.stringify(S, null, 1);
  const fname = 'الغسيل الكلوي - نسخة احتياطية.json';
  await saveBytes(new TextEncoder().encode(data), fname, 'application/json');
}
function pickFile(mode){
  const el = document.querySelector('.fileinput[data-mode="'+(mode||'')+'"]') || document.querySelector('.fileinput');
  if(!el){ alert('منتقي الملفات مش جاهز — اقفل التطبيق وافتحه تاني'); return; }
  el.dataset.mode = mode || el.dataset.mode || '';
  try{ el.value = ''; }catch(e){}
  el.click();
}
function busyBox(msg){
  openModal('<h3 style="text-align:center">'+esc(msg)+'</h3>'+
    '<div class="sub" style="text-align:center">استنى لحظات… متقفلش الشاشة</div>'+
    '<div style="text-align:center;font-size:26px;margin-top:6px">⏳</div>');
}
function readFileBuffer(file){
  if(file.arrayBuffer) return file.arrayBuffer();
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error || new Error('قراءة الملف فشلت'));
    r.readAsArrayBuffer(file);
  });
}
function readFileText(file){
  if(file.text) return file.text();
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error || new Error('قراءة الملف فشلت'));
    r.readAsText(file);
  });
}
function handleFile(file, mode){
  if(!file){ return; }
  mode = mode || '';
  const isJson = /\.json$/i.test(file.name || '') || mode === 'json';
  if(file.size > 30 * 1024 * 1024){ alert('الملف كبير جدًا (أكبر من ٣٠ ميجا) — مش هينفع يتقرا على التليفون'); return; }
  busyBox(isJson ? 'بيرجع النسخة الاحتياطية…' : 'بيقرا الملف…');
  setTimeout(async () => {
    try{
      if(isJson){
        const obj = JSON.parse(await readFileText(file));
        if(!obj || !Array.isArray(obj.patients)) throw new Error('ملف غير صالح');
        if(!confirm('هيتم استبدال البيانات الحالية بـ '+obj.patients.length+' مريض. تكمل؟')){ closeModal(); return; }
        S = Object.assign(blankState(), obj);
        S.settings = Object.assign({}, DEFAULT_SETTINGS, obj.settings || {});
        if(!S.sessions) S.sessions = {};
        if(!S.msess) S.msess = {};
        save(); render(); closeModal(); alert('تم استرجاع النسخة');
      } else {
        const buf = new Uint8Array(await readFileBuffer(file));
        if(mode === 'sess') importSessionsWorkbook(buf);
        else if(mode === 'cur') importCurrentList(buf);
        else importWorkbook(buf);
      }
    }catch(err){
      closeModal();
      alert('الملف مش مقروء: ' + (err && err.message ? err.message : String(err)) + '\n\nلو الملف كبير، جرّب تبعته لنفسك على التليفون وتفتحه من «الملفات» تاني.');
    }
  }, 80);
}
function sheetRows(ws){ return XLSX.utils.sheet_to_json(ws, { header:1, raw:true, defval:null, blankrows:true, range:0 }); }
function sessCsvForm(){
  openModal(
    '<h3>لصق بيانات الجلسات (CSV)</h3>'+
    '<div class="sub">كل سطر: الرقم القومي , الشهر , عدد الجلسات<br>مثال:<br>27405011803131 , 2026-12 , 13</div>'+
    '<label>الصق السطور هنا</label>'+
    '<textarea id="sess_csv" rows="10" style="width:100%;font-family:monospace;font-size:12px"></textarea>'+
    '<div class="btns" style="margin-top:12px">'+
      '<button class="btn" data-act="saveSessCsv">حفظ</button>'+
      '<button class="btn ghost" data-act="closeModal">إلغاء</button>'+
    '</div>'
  );
}
function saveSessCsv(){
  const el = document.getElementById('sess_csv');
  const txt = el ? el.value : '';
  const res = importSessCsv(txt);
  closeModal();
  if(!res.rows){ alert('مفيش سطور مفهومة. الشكل: الرقم القومي , 2026-12 , 13'); return; }
  save(); render();
  alert('تم: ' + res.rows + ' سطر · ' + res.months + ' شهر\nاتضاف ' + res.added + ' مريض جديد، والباقي اتحدّث بالرقم القومي.');
}
function importSessCsv(txt){
  const lines = String(txt || '').split(/\r?\n/);
  let rows = 0, months = 0, added = 0;
  lines.forEach(line => {
    const t = normDigits(line).trim();
    if(!t) return;
    const parts = t.split(/[,;\t]+/).map(x => x.trim()).filter(Boolean);
    if(parts.length < 3) return;
    const nid = parts[0].replace(/\D/g, '');
    let mk = parts[1].replace(/[^0-9\-\/]/g, '');
    const mm = mk.match(/^(\d{4})[-\/](\d{1,2})/);
    if(!mm) return;
    const key = mm[1] + '-' + pad(+mm[2]);
    const cnt = parseInt(parts[2].replace(/\D/g, ''), 10);
    if(!nid || !isFinite(cnt)) return;
    if(!S.msess[nid]) S.msess[nid] = {};
    S.msess[nid][key] = cnt;
    if(!S.patients.some(p => p.nid === nid)){
      S.patients.push({ id: nextId(), nid:nid, name: parts[3] || ('مريض ' + nid), start:'', end:'', dec:'', user:'', pwd:'', mobile:'', exitDate:'', exitReason:'', notes:'' });
      added++;
    }
    rows++; months++;
  });
  return { rows:rows, months:months, added:added };
}

/* ---------- قارئ xlsx سريع (بيقرا أول صفوف الشيت بس، من غير مكتبة) ---------- */
function zipU16(u8,o){ return u8[o] | (u8[o+1]<<8); }
function zipU32(u8,o){ return (u8[o] | (u8[o+1]<<8) | (u8[o+2]<<16) | (u8[o+3]<<24)) >>> 0; }
function zipEntries(u8){
  let eocd = -1;
  const stop = Math.max(0, u8.length - 66000);
  for(let i = u8.length - 22; i >= stop; i--){
    if(u8[i]===0x50 && u8[i+1]===0x4b && u8[i+2]===0x05 && u8[i+3]===0x06){ eocd = i; break; }
  }
  if(eocd < 0) throw new Error('الملف مش ملف إكسل صالح');
  const count = zipU16(u8, eocd + 10);
  const cdOff = zipU32(u8, eocd + 16);
  const map = {};
  const dec = new TextDecoder('utf-8');
  let p = cdOff;
  for(let i=0; i<count; i++){
    if(!(u8[p]===0x50 && u8[p+1]===0x4b && u8[p+2]===0x01 && u8[p+3]===0x02)) break;
    const method = zipU16(u8, p + 10);
    const csize = zipU32(u8, p + 20);
    const nlen = zipU16(u8, p + 28);
    const elen = zipU16(u8, p + 30);
    const clen = zipU16(u8, p + 32);
    const lho = zipU32(u8, p + 42);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    map[name] = { method:method, csize:csize, lho:lho };
    p += 46 + nlen + elen + clen;
  }
  return map;
}
function zipRawData(u8, ent){
  const p = ent.lho;
  const nlen = zipU16(u8, p + 26), elen = zipU16(u8, p + 28);
  const start = p + 30 + nlen + elen;
  return u8.subarray(start, start + ent.csize);
}
async function inflateHead(raw, maxBytes){
  if(typeof DecompressionStream === 'undefined') throw new Error('المتصفح ده مش بيدعم فك الضغط');
  const reader = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks = []; let total = 0;
  while(total < maxBytes){
    const r = await reader.read();
    if(r.done) break;
    chunks.push(r.value); total += r.value.length;
  }
  try{ reader.cancel(); }catch(e){}
  const out = new Uint8Array(total); let off = 0;
  chunks.forEach(c => { out.set(c, off); off += c.length; });
  return out;
}
function unxml(t){
  return String(t).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'")
    .replace(/&#(\d+);/g, (m,d) => String.fromCharCode(+d)).replace(/&amp;/g,'&');
}
function colIndex(letters){
  let n = 0;
  for(let i=0; i<letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
  return n - 1;
}
function parseSheetRowsFast(xml, shared, maxRows){
  const rows = [];
  const rowRe = /<row[^>]*\sr="(\d+)"[^>]*>([\s\S]*?)<\/row>/g;
  let m;
  while((m = rowRe.exec(xml))){
    const cells = {};
    const cRe = /<c\s+r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm;
    while((cm = cRe.exec(m[2]))){
      const ci = colIndex(cm[1]);
      const attrs = cm[2] || '';
      const body = cm[3] || '';
      const t = (attrs.match(/\st="([^"]+)"/) || [])[1] || '';
      let val = null;
      const vRaw = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      if(t === 's'){ if(vRaw != null) val = shared[+vRaw] != null ? shared[+vRaw] : ''; }
      else if(t === 'inlineStr'){ const it = (body.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1]; val = it != null ? unxml(it) : ''; }
      else if(t === 'str' || t === 'e'){ val = vRaw != null ? unxml(vRaw) : ''; }
      else if(t === 'b'){ val = vRaw === '1'; }
      else if(vRaw != null && vRaw !== ''){ const n = parseFloat(vRaw); if(!isNaN(n)) val = n; }
      if(val !== null && val !== '') cells[ci] = val;
    }
    const arr = [];
    Object.keys(cells).forEach(k => { arr[+k] = cells[k]; });
    rows.push(arr);
    if(rows.length >= maxRows) break;
  }
  return rows;
}
async function fastSessionsParse(buf){
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const entries = zipEntries(u8);
  const dec = new TextDecoder('utf-8');
  const readTxt = async (name, maxBytes) => {
    const e = entries[name];
    if(!e) return '';
    const raw = zipRawData(u8, e);
    const bytes = e.method === 0 ? raw : await inflateHead(raw, maxBytes || 8*1024*1024);
    return dec.decode(bytes);
  };
  const wbXml = await readTxt('xl/workbook.xml', 512*1024);
  const relsXml = await readTxt('xl/_rels/workbook.xml.rels', 512*1024);
  const relMap = {};
  (relsXml.match(/<Relationship[^>]*>/g) || []).forEach(tag => {
    const id = (tag.match(/Id="([^"]+)"/) || [])[1];
    const tgt = (tag.match(/Target="([^"]+)"/) || [])[1];
    if(id && tgt) relMap[id] = tgt.replace(/^\/?xl\//, '').replace(/^\.\//, '');
  });
  const sheets = [];
  (wbXml.match(/<sheet\b[^>]*>/g) || []).forEach(tag => {
    const nm = (tag.match(/name="([^"]*)"/) || [])[1];
    const rid = (tag.match(/r:id="([^"]+)"/) || [])[1];
    if(nm && rid && relMap[rid]) sheets.push({ name: unxml(nm), path: 'xl/' + relMap[rid] });
  });
  const norm = x => String(x || '').replace(/\s+/g, '');
  const target = sheets.find(x => norm(x.name) === norm('عدد الجلسات')) ||
                 sheets.find(x => norm(x.name).indexOf('عددالجلسات') >= 0);
  if(!target) throw new Error('مفيش شيت اسمه «عدد الجلسات»');
  const sharedXml = await readTxt('xl/sharedStrings.xml', 4*1024*1024);
  const shared = [];
  (sharedXml.match(/<si>[\s\S]*?<\/si>/g) || []).forEach(si => {
    const ts = si.match(/<t[^>]*>[\s\S]*?<\/t>/g) || [];
    shared.push(ts.map(t => unxml(t.replace(/<[^>]+>/g, ''))).join(''));
  });
  const sheetXml = await readTxt(target.path, 6*1024*1024);
  const rows = parseSheetRowsFast(sheetXml, shared, 400);
  if(!rows.length) throw new Error('الشيت فاضي');
  return { sheetName: target.name, rows: rows };
}
function slowSessionsParse(buf){
  if(typeof XLSX === 'undefined') throw new Error('مكتبة الإكسل مش محمّلة');
  const norm = n => String(n).replace(/\s+/g,'');
  let allNames = [];
  try{ const wb0 = XLSX.read(buf, { type:'array', bookSheets:true }); allNames = wb0.SheetNames || []; }catch(e){}
  let shName = allNames.find(n => norm(n) === norm('عدد الجلسات'));
  if(!shName) shName = allNames.find(n => norm(n).indexOf('عددالجلسات') >= 0);
  if(!shName) throw new Error('مفيش شيت اسمه «عدد الجلسات»');
  const wb = XLSX.read(buf, { type:'array', cellDates:true, dense:true, sheetRows:600, sheets: shName });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[shName], { header:1, raw:true, defval:null, blankrows:true });
  return { sheetName: shName, rows: rows };
}
function monthIdxFromName(t){
  const q = String(t || '').replace(/\s+/g,'');
  for(let i=0;i<MONTHS.length;i++){ if(q.indexOf(MONTHS[i]) >= 0) return i + 1; }
  return 0;
}
/* ملف «بيان الشهر» اللي بيتطبع من التطبيق: بياخد الإجمالي (والأيام لو موجودة) ويحطهم في الشهر */
function importMonthStatement(buf){
  let wb;
  try{ wb = XLSX.read(buf, { type:'array', cellDates:true, dense:true }); }catch(e){ return false; }
  const nrm = n => String(n).replace(/\s+/g,'');
  for(let si=0; si<wb.SheetNames.length; si++){
    const rows = sheetRows(wb.Sheets[wb.SheetNames[si]]);
    let hr = -1, cols = null;
    for(let i=0; i<Math.min(rows.length, 20); i++){
      const r = rows[i] || [];
      const heads = r.map(v => nrm(txt(v)));
      const iNid = heads.indexOf('الرقمالقومي');
      const iTot = heads.indexOf('الإجمالي');
      const iYear = heads.indexOf('السنة');
      if(iNid >= 0 && iTot >= 0 && iYear >= 0){
        cols = { nid:iNid, total:iTot, year:iYear,
                 name: heads.indexOf('الاسم'), month: heads.indexOf('الشهر') };
        hr = i; break;
      }
    }
    if(hr < 0 || !cols) continue;
    // أعمدة الأيام: عناوينها أرقام 1..15
    const hdr = rows[hr] || [];
    const dayCols = [];
    hdr.forEach((v, i) => { const t = nrm(txt(v)); if(/^\d{1,2}$/.test(t) && +t >= 1 && +t <= 31) dayCols.push({ i:i, d:+t }); });
    // الشهر/السنة من عنوان الشيت لو الخانات فاضية
    let sheetY = 0, sheetM = 0;
    for(let i=0;i<hr;i++){
      const line = (rows[i]||[]).map(txt).join(' ');
      const mm = monthIdxFromName(line);
      const yy = (line.match(/20\d{2}/) || [])[0];
      if(mm && yy){ sheetM = mm; sheetY = +yy; break; }
    }
    let rowsIn = 0, withDays = 0, withTotal = 0, tot = 0, unknown = 0;
    for(let i=hr+1; i<rows.length; i++){
      const r = rows[i] || [];
      const nid = code(r[cols.nid]);
      const k = normNid(nid);
      if(k.length !== 14) continue;
      const nameCell = cols.name >= 0 ? txt(r[cols.name]) : '';
      if(!nameCell && !nid) continue;
      const y = (cols.year >= 0 && +code(r[cols.year])) || sheetY;
      const m = (cols.month >= 0 && monthIdxFromName(r[cols.month])) || sheetM;
      if(!y || !m) continue;
      const days = dayCols.map(dc => { const v = r[dc.i]; return (typeof v === 'number' && v > 0) ? dc.d : 0; }).filter(Boolean).sort((x,z)=>x-z);
      const t = +code(r[cols.total]) || days.length;
      if(!days.length && !t) continue;
      rowsIn++;
      if(days.length){ S.sessions[sessKey(nid, y, m)] = days; withDays++; }
      if(t > 0){
        S.msess = S.msess || {};
        S.msess[nid] = Object.assign({}, S.msess[nid] || {});
        S.msess[nid][mkey(y, m)] = t;
        withTotal++; tot += t;
      }
      if(!S.patients.some(pp => normNid(pp.nid) === k)) unknown++;
    }
    if(!rowsIn) continue;
    save(); render(); closeModal();
    const mtxt = sheetM ? (MONTHS[sheetM-1] + ' ' + sheetY) : '';
    alert('تم استيراد بيان الشهر' + (mtxt ? (' — ' + mtxt) : '') + '\n' +
      rowsIn + ' مريض · ' + tot + ' جلسة\n' +
      (withDays ? (withDays + ' مريض بأيام مسجلة') : 'الإجمالي بس (من غير أيام)') +
      (unknown ? ('\n' + unknown + ' رقم مش موجود في تاب المرضى') : ''));
    return true;
  }
  return false;
}
function applySessionsGrid(rows, shName){
  const norm = n => String(n).replace(/\s+/g,'');
  let hr = -1;
  for(let i=0; i<Math.min(rows.length, 20); i++){
    const r = rows[i] || [];
    if(r.some(c => typeof c === 'string' && norm(c).indexOf('الرقمالقومي') >= 0)){ hr = i; break; }
  }
  if(hr < 0) throw new Error('مفيش صف عناوين فيه «الرقم القومي»');
  const hdr = rows[hr] || [];
  const monthCols = [];
  hdr.forEach((v, i) => {
    let d = null;
    if(v instanceof Date) d = v;
    else if(typeof v === 'number' && v > 30000) d = new Date(Math.round((v - 25569) * 86400 * 1000));
    else if(typeof v === 'string' && /^\d{4}-\d{1,2}/.test(v.trim())) d = new Date(v.trim());
    if(d && !isNaN(d)) monthCols.push({ i:i, k:d.getFullYear() + '-' + pad(d.getMonth()+1) });
  });
  if(!monthCols.length) throw new Error('مفيش أعمدة شهور في الشيت');
  const msess = {};
  let rowsIn = 0, cells = 0, added = 0;
  for(let i = hr+1; i < rows.length; i++){
    const r = rows[i] || [];
    const nid = code(r[1]);
    if(!nid) continue;
    rowsIn++;
    const obj = {};
    monthCols.forEach(mc => { const v = r[mc.i]; if(typeof v === 'number' && v > 0){ obj[mc.k] = v; cells++; } });
    msess[nid] = Object.assign({}, (S.msess || {})[nid] || {}, obj);   // الرفع الجديد يضاف على القديم
    const rawName = txt(r[2]) || '';
    const sp = splitGovName(rawName);
    const govName = sp.gov;
    const isGov = !!govName;
    const clean = sp.name;
    const ex = S.patients.find(p => p.nid === nid);
    if(!ex){
      S.patients.push({ id: nextId(), nid:nid, name: clean || rawName, start:'', end:'', dec:'', user:'', pwd:'', mobile:'', exitDate:'', exitReason:'', notes:'' });
      if(isGov) syncGov('', nid, govName, clean || rawName);
      added++;
    } else {
      const cur = splitGovName(ex.name || '');
      if(cur.gov){ ex.name = cur.name; if(!govOf(nid)) syncGov('', nid, cur.gov, ex.name); }
      if(isGov && !govOf(nid)) syncGov('', nid, govName, ex.name);
    }
  }
  S.msess = Object.assign({}, S.msess || {}, msess);
  save(); render(); closeModal();
  alert('تم الاستيراد من شيت «' + String(shName || '').trim() + '»\n' +
    rowsIn + ' حالة · ' + cells + ' شهر فيه جلسات\n' +
    'اتضاف ' + added + ' مريض جديد، والباقي اتحدّث بالرقم القومي من غير تكرار.');
}
async function importSessionsWorkbook(buf){
  if(importMonthStatement(buf)) return;
  let parsed = null;
  try{ parsed = await fastSessionsParse(buf); }
  catch(e){ parsed = null; }
  if(!parsed){
    parsed = slowSessionsParse(buf);
  }
  try{ applySessionsGrid(parsed.rows, parsed.sheetName); }
  catch(err){
    if(parsed && parsed.rows && parsed.rows.length){
      const alt = slowSessionsParse(buf);
      applySessionsGrid(alt.rows, alt.sheetName);
      return;
    }
    throw err;
  }
}

function monthFileFname(ext){
  return 'بيان جلسات ' + MONTHS[ui.mM-1] + ' ' + ui.mY + ' (من الملف).' + ext;
}
function exportMonthlyExcel(){
  const y = ui.mY, m = ui.mM, list = monthPatients(y, m);
  if(!list.length){ alert('مفيش مرضى شغالين — مفيش بيان يطلع.'); return; }
  const monthTxt = MONTHS[m-1] + ' ' + y;
  const total = list.reduce((a,p) => a + monthCount(p.nid, y, m), 0);
  const NC = 23;
  const lastCol = ks3col(NC);
  const rowsXml = [], merges = ['A1:'+lastCol+'1', 'A2:'+lastCol+'2'];
  const put = (r, cells, h) => rowsXml.push({ r:r, cells:cells, h:h || 20 });
  put(1, [{ c:1, s:1, v:(S.settings.header2 || 'مستشفى النوبارية المركزي') + ' — بيان عدد الجلسات الغسيل الكلوي شهري' }], 26);
  put(2, [{ c:1, s:2, v:'الشهر: ' + monthTxt + ' · عدد المرضى: ' + list.length + ' · إجمالي الجلسات: ' + total }], 17);
  put(3, [], 6);
  const hdr = [{ c:1, s:3, v:'م' }, { c:2, s:3, v:'الرقم القومي' }, { c:3, s:3, v:'الاسم' },
               { c:4, s:3, v:'الشهر' }, { c:5, s:3, v:'السنة' }];
  for(let i=0;i<15;i++) hdr.push({ c:6+i, s:3, v:i+1, num:true });
  hdr.push({ c:21, s:3, v:'الإجمالي' }, { c:22, s:3, v:'ملاحظات' }, { c:23, s:3, v:'البيان التلقائي' });
  put(4, hdr, 24);
  list.forEach((p,i) => {
    const days = sessionsOf(p.nid, y, m);
    const cells = [{ c:1, s:10, v:i+1, num:true }, { c:2, s:10, v:p.nid }, { c:3, s:9, v:p.name },
                   { c:4, s:10, v:MONTHS[m-1] }, { c:5, s:10, v:y, num:true }];
    for(let k=0;k<15;k++) cells.push({ c:6+k, s:10, v:(days[k] || ''), num:!!days[k] });
    cells.push({ c:21, s:10, v:monthCount(p.nid, y, m), num:true });
    cells.push({ c:22, s:9, v:'' });
    cells.push({ c:23, s:9, v:statement(p.nid, y, m).replace(/\n/g, ' — ') });
    put(5+i, cells);
  });
  const totRow = 5 + Math.max(list.length, 1);
  if(!list.length) put(5, [{ c:1, s:9, v:'مفيش مرضى مسجّلين في الشهر ده' }], 24);
  put(totRow, [{ c:1, s:11, v:'الإجمالي الكلي' }, { c:21, s:12, v:total, num:true }]);
  merges.push('A'+totRow+':E'+totRow);
  put(totRow+1, [], 8);
  put(totRow+2, [{ c:2, s:13, v:'المختص' }, { c:16, s:13, v:'يعتمد مدير مستشفى' }], 26);
  merges.push('B'+(totRow+2)+':D'+(totRow+2), 'P'+(totRow+2)+':'+lastCol+(totRow+2));
  const sd = rowsXml.map(rw => {
    const cells = rw.cells.map(c => {
      const ref = ks3col(c.c) + rw.r;
      if(c.num) return '<c r="'+ref+'" s="'+c.s+'"><v>'+c.v+'</v></c>';
      return '<c r="'+ref+'" s="'+c.s+'" t="inlineStr"><is><t xml:space="preserve">'+ks3xesc(c.v)+'</t></is></c>';
    }).join('');
    return '<row r="'+rw.r+'" ht="'+rw.h+'" customHeight="1">'+cells+'</row>';
  }).join('');
  const widths = [5, 15, 36, 10, 7].concat(Array(15).fill(4.2)).concat([9, 12, 40]);
  const cols = widths.map((w,i) => '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('');
  const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'+
    '<sheetViews><sheetView rightToLeft="1" tabSelected="1" workbookViewId="0"/></sheetViews>'+
    '<sheetFormatPr defaultRowHeight="15"/><cols>'+cols+'</cols>'+
    '<sheetData>'+sd+'</sheetData>'+
    '<mergeCells count="'+merges.length+'">'+merges.map(mg => '<mergeCell ref="'+mg+'"/>').join('')+'</mergeCells>'+
    '<pageMargins left="0.25" right="0.25" top="0.35" bottom="0.35" header="0.2" footer="0.2"/>'+
    '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
  const ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
    '<Default Extension="xml" ContentType="application/xml"/>'+
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  const wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'+
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
  const wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+
    '<sheets><sheet name="بيان الشهر" sheetId="1" r:id="rId1"/></sheets></workbook>';
  const bytes = ks3zip([
    { name:'[Content_Types].xml', data: ct },
    { name:'_rels/.rels', data: rels },
    { name:'xl/workbook.xml', data: wb },
    { name:'xl/_rels/workbook.xml.rels', data: wbRels },
    { name:'xl/styles.xml', data: ks3Styles() },
    { name:'xl/worksheets/sheet1.xml', data: sheet }
  ]);
  saveBytes(bytes, 'بيان جلسات الغسيل - ' + monthTxt + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
function exportMonthFileExcel(){
  if(typeof XLSX === 'undefined'){ alert('مكتبة الإكسل مش محمّلة'); return; }
  const y = ui.mY, m = ui.mM, list = fileMonthList(y, m);
  if(!list.length){ alert('مفيش جلسات مسجّلة في الشهر ده في الملف'); return; }
  const aoa = [[scell('بيان بعدد جلسات الغسيل الكلوي — ' + MONTHS[m-1] + ' ' + y)],
    ['م','الاسم','الرقم القومي','الجهة','عدد الجلسات'].map(scell)];
  let total = 0;
  list.forEach((p,i) => { const n = monthlyFromFile(p.nid, y, m); total += n;
    aoa.push([i+1, scell(p.name), scell(p.nid), scell(govOf(p.nid)||''), n]); });
  aoa.push(['','','','الإجمالي', total]);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [5,30,17,16,12].map(w => ({wch:w}));
  ws['!merges'] = [{ s:{r:0,c:0}, e:{r:0,c:4} }];
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views:[{ RTL:true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'بيان ' + MONTHS[m-1]);
  xlsxSaveWithPickers(wb, monthFileFname('xlsx'));
}
async function exportMonthFilePdf(){
  const y = ui.mY, m = ui.mM, list = fileMonthList(y, m);
  if(!list.length){ alert('مفيش جلسات مسجّلة في الشهر ده في الملف'); return; }
  if(typeof html2canvas === 'undefined' || !window.jspdf){ window.print(); return; }
  showToast('بجهّز الـPDF…');
  const h1 = (S.settings.header1 || '').trim(), h2 = S.settings.header2 || '';
  const head = '<div class="pheadwrap"><div class="phead">'+(h1 ? '<div>'+esc(h1)+'</div>' : '')+'<div>'+esc(h2)+'</div></div>'+
    '<div class="ptitle">'+esc('بيان بعدد جلسات الغسيل الكلوي — ' + MONTHS[m-1] + ' ' + y)+'</div></div>';
  const th = '<tr><th>م</th><th>الاسم</th><th>الرقم القومي</th><th>الجهة</th><th>عدد الجلسات</th></tr>';
  const widths = [6, 36, 22, 22, 14];
  const cols = '<colgroup>'+widths.map(w => '<col style="width:'+w+'%">').join('')+'</colgroup>';
  let total = 0;
  const rowArr = list.map((p,i) => { const n = monthlyFromFile(p.nid, y, m); total += n;
    return '<tr><td>'+(i+1)+'</td><td style="text-align:right">'+esc(p.name)+'</td><td>'+esc(p.nid)+'</td>'+
      '<td style="text-align:right">'+esc(govOf(p.nid)||'—')+'</td><td><b>'+n+'</b></td></tr>'; });
  const foot = '<tr><td colspan="4"><b>الإجمالي: '+list.length+' حالة</b></td><td><b>'+total+'</b></td></tr>';
  const el = document.getElementById('printArea');
  const prev = el.getAttribute('style') || '';
  document.body.classList.add('preview-print');
  el.setAttribute('style', prev + ';position:fixed;left:-10000px;top:0;display:block;width:1400px;background:#fff;padding:10px');
  const h2c = o => html2canvas(o, { scale:1.7, backgroundColor:'#ffffff', logging:false, windowWidth:1400 });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ROWS_PER_PAGE = 25;
  const chunks = [];
  for(let i=0; i<rowArr.length; i+=ROWS_PER_PAGE) chunks.push(rowArr.slice(i, i+ROWS_PER_PAGE));
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation:'landscape', unit:'mm', format:'a4' });
  const pw = 297, ph = 210, mm = 4, imgW = pw - mm*2;
  try{
    for(let pi=0; pi<chunks.length; pi++){
      const isLast = (pi === chunks.length - 1);
      el.innerHTML = head + '<table class="tbl tall">'+cols+'<thead>'+th+'</thead><tbody>'+chunks[pi].join('')+'</tbody>'+
        (isLast ? '<tfoot>'+foot+'</tfoot>' : '')+'</table>';
      await sleep(40);
      const cv = await h2c(el);
      const ph2 = ph - mm*2;
      let w2 = imgW, h2v = cv.height * imgW / cv.width;
      if(uptoTotal){
        h2v = ph2; w2 = cv.width * ph2 / cv.height;
        if(w2 > imgW){ w2 = imgW; h2v = cv.height * imgW / cv.width; }
      } else if(h2v > ph2){ w2 = imgW * ph2 / h2v; h2v = ph2; }
      if(pi) pdf.addPage();
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', mm + (imgW - w2)/2, mm, w2, h2v);
    }
  }catch(e){
    el.setAttribute('style', prev);
    document.body.classList.remove('preview-print');
    printMonthly();
    return;
  }
  el.setAttribute('style', prev);
  document.body.classList.remove('preview-print');
  el.innerHTML = '';
  const fname = monthFileFname('pdf');
  const blob = pdf.output('blob');
  await saveBytes(blob, fname, 'application/pdf');
}

function normNid(v){ return String(v==null ? '' : v).replace(/\D/g,''); }

/* ملف المرضى اللي بيغسلوا فعلاً — يتحدد بالرقم القومي على تاب المرضى */
function importCurrentList(buf){
  const wb = XLSX.read(buf, { type:'array', cellDates:true, dense:true });
  const nrm = n => String(n).replace(/\s+/g,'');
  let si = wb.SheetNames.findIndex(n => nrm(n) === 'اساسي');
  if(si < 0) si = wb.SheetNames.findIndex(n => /اساس|المرضىالحاليين|الحاليين/.test(nrm(n)));
  if(si < 0) si = 0;
  const rows = sheetRows(wb.Sheets[wb.SheetNames[si]]);
  let col = -1, hdr = -1;
  for(let i=0; i<Math.min(rows.length, 10) && col < 0; i++){
    const r = rows[i] || [];
    for(let j=0; j<r.length; j++){
      const t = txt(r[j]);
      if(t.indexOf('الرقم القومي') >= 0 || t === 'الرقم القومى'){ col = j; hdr = i; break; }
    }
  }
  if(col < 0){ col = 1; hdr = 3; }
  const ids = new Set();
  for(let i=hdr+1; i<rows.length; i++){
    const v = normNid((rows[i]||[])[col]);
    if(v.length === 14) ids.add(v);
  }
  if(!ids.size) throw new Error('مفيش أرقام قومية في الملف');
  // بيانات الملف كاملة عشان أي مريض ناقص في التطبيق يتضاف
  const fileRows = [];
  for(let i=hdr+1; i<rows.length; i++){
    const r = rows[i] || [];
    const k = normNid(r[col]);
    if(k.length !== 14) continue;
    fileRows.push({ nid: code(r[col]), name: txt(r[col+1]), st: txt(r[col+2]),
      start: parseAnyDate(r[col+3]), end: parseAnyDate(r[col+4]), dec: code(r[col+5]) });
  }
  const byNid = new Map();
  S.patients.forEach(p => { const k = normNid(p.nid); if(k) byNid.set(k, p); });
  let added = 0, matched = 0;
  const seen = new Set();
  fileRows.forEach(fr => {
    const k = normNid(fr.nid);
    if(seen.has(k)) return;
    seen.add(k);
    const ex = byNid.get(k);
    if(ex){ ex.cur = true; matched++; }
    else {
      const np = { nid: fr.nid, name: fr.name, st: fr.st, start: fr.start, end: fr.end, dec: fr.dec,
        prevEnd:'', prevDec:'', sysCode:'', user:'', pwd:'', mobile:'', mPer:'', exitDate:'', exitReason:'', cur:true };
      S.patients.push(np); byNid.set(k, np); added++; matched++;
    }
  });
  S.patients.forEach(p => { if(!seen.has(normNid(p.nid))) p.cur = false; });
  S.patients.forEach((p,i) => { p.id = i+1; });
  S.settings.curAt = todayISO();
  S.settings.curTotal = matched;
  save(); render(); closeModal();
  alert('تم: ' + matched + ' مريض حالي في التاب' + (added ? ' — منهم ' + added + ' مريض جداد اتضافوا من الملف' : '') + '.');
}

function importWorkbook(buf){
  const wb = XLSX.read(buf, { type:'array', cellDates:true, dense:true });
  const names = wb.SheetNames.map(n => n.replace(/\s+/g,''));
  const pick = key => wb.Sheets[wb.SheetNames[names.indexOf(key)]];
  const has = key => names.indexOf(key) >= 0;

  let patients = [], archive = [], renew = [], gov = [];
  let curIds = null;

  if(has('المرضىالحاليين')){
    const rows = sheetRows(pick('المرضىالحاليين'));
    curIds = new Set();
    for(let i=4;i<rows.length;i++){
      const r = rows[i] || [];
      if(!txt(r[2]) && !code(r[1])) continue;
      const kk = normNid(code(r[1]));
      if(kk.length === 14) curIds.add(kk);
      patients.push({ nid:code(r[1]), name:txt(r[2]), start:parseAnyDate(r[5]), end:parseAnyDate(r[6]),
        user:txt(r[7]), pwd:txt(r[8]), mobile:phone(r[9]),
        exitDate:parseAnyDate(r[10]), exitReason:txt(r[11]), dec:code(r[12]), cur:true });
    }
  } else if(has('اساسي')){
    const rows = sheetRows(pick('اساسي'));
    curIds = new Set();
    for(let i=5;i<Math.min(rows.length, 400);i++){
      const r = rows[i] || [];
      if(!txt(r[2]) && !code(r[1])) continue;
      const kk = normNid(code(r[1]));
      if(kk.length === 14) curIds.add(kk);
      patients.push({ nid:code(r[1]), name:txt(r[2]), st:txt(r[3]), start:parseAnyDate(r[4]), end:parseAnyDate(r[5]),
        dec:code(r[6]), prevEnd:parseAnyDate(r[11]), prevDec:code(r[12]), sysCode:code(r[13]),
        user:txt(r[14]), pwd:txt(r[15]), mobile:phone(r[16]), mPer:phone(r[17]), exitDate:'', exitReason:'', cur:true });
    }
    const REASONS = ['وفاه','وفاة','انقطاع','منقطع','زرع','حولت نفقه دوله'];
    if(has('وفياتالكلي')){
      const ar = sheetRows(pick('وفياتالكلي'));
      for(let i=3;i<ar.length;i++){
        const r = ar[i] || [];
        if(!txt(r[2]) && !code(r[1])) continue;
        let reason = '';
        [12,7,8,9,10,11].forEach(j => { const v = r[j]; if(!reason && typeof v==='string' && REASONS.indexOf(v.trim())>=0) reason = v.trim(); });
        reason = ({'منقطع':'انقطاع','وفاة':'وفاه','حولت نفقه دوله':'نقل'})[reason] || reason;
        const notes = [];
        for(let j=7;j<27;j++){ const v = r[j]; if(typeof v==='string'){ const s2 = v.trim(); if(s2 && REASONS.indexOf(s2)<0 && /[\u0600-\u06FF]/.test(s2)) notes.push(s2); } }
        archive.push({ nid:code(r[1]), name:txt(r[2]), st:txt(r[3]), start:parseAnyDate(r[4]), end:parseAnyDate(r[5]),
          dec:code(r[6]), death:parseAnyDate(r[7]) || parseAnyDate(r[8]), reason:reason, notes:notes.join(' · ') });
      }
    }
    if(has('تجديد')){
      const rn = sheetRows(pick('تجديد'));
      for(let i=3;i<rn.length;i++){
        const r = rn[i] || [];
        if(!txt(r[2])) continue;
        renew.push({ nid:code(r[1]), name:txt(r[2]), st:txt(r[3]), start:parseAnyDate(r[4]), end:parseAnyDate(r[5]), dec:code(r[6]) });
      }
    }
    if(has('كشف')){
      const kv = sheetRows(pick('كشف'));
      for(let i=4;i<kv.length;i++){
        const r = kv[i] || [];
        if(!txt(r[2])) continue;
        gov.push({ nid:code(r[1]), name:txt(r[2]), g:txt(r[3]) });
      }
    }
  } else {
    throw new Error('مفيش شيتات معروفة في الملف');
  }

  if(!patients.length) throw new Error('مفيش مرضى في الملف');
  if(!confirm('هيتم تحديث/إضافة '+patients.length+' مريض من الملف. اللي موجود مش هيتشال، والجلسات هتفضل زي ما هي. تكمل؟')) return;
  const r1 = mergeByNid(S.patients, patients);
  const r2 = mergeByNid(S.archive, archive);
  const r3 = mergeByNid(S.renew, renew);
  mergeByNid(S.gov, gov);
  if(curIds && curIds.size){
    S.patients.forEach(p => { p.cur = curIds.has(normNid(p.nid)); });
    S.settings.curAt = todayISO();
    S.settings.curTotal = curIds.size;
  }
  S.patients.forEach((p,i) => { p.id = i+1; });
  save(); go('patients'); closeModal();
  alert('تم: ' + r1.added + ' مريض جديد · ' + r1.updated + ' اتحدّثوا · ' +
    r2.added + ' أرشيف جديد · ' + r3.added + ' تجديد جديد.\nالجلسات والبيانات التانية زي ما هي.');
}
function applyNonEmpty(t, s2){
  Object.keys(s2).forEach(k => {
    const v = s2[k];
    if(v === '' || v == null) return;
    t[k] = v;
  });
  return t;
}
function mergeByNid(target, incoming){
  const by = new Map();
  target.forEach(p => { const k = normNid(p.nid); if(k) by.set(k, p); });
  let added = 0, updated = 0;
  incoming.forEach(np => {
    const k = normNid(np.nid);
    const ex = k ? by.get(k) : null;
    if(ex){ applyNonEmpty(ex, np); updated++; }
    else { const cp = Object.assign({}, np); target.push(cp); if(k) by.set(k, cp); added++; }
  });
  return { added: added, updated: updated };
}

/* ---------- welcome ---------- */
function viewWelcome(){
  return '<h2>أهلاً بيك</h2>'+
  '<div class="card"><div style="font-size:13.5px;line-height:1.7">التطبيق بيشتغل أوفلاين، وكل البيانات بتتحفظ على تليفونك بس — مفيش أي حاجة على النت.</div></div>'+
  '<div class="card"><h2 style="font-size:14px">ابدأ بالبيانات</h2>'+
    '<div class="btns">'+
      '<label class="btn wide filelabel">استيراد ملف الإكسل<input type="file" class="fileinput" data-mode="xlsx" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"></label>'+
      '<label class="btn ghost wide filelabel">استرجاع نسخة احتياطية<input type="file" class="fileinput" data-mode="json" accept=".json,application/json"></label>'+
      '<button class="btn ghost wide" data-act="new">ابدأ فاضي وأضف مريض</button>'+
    '</div>'+
  '</div>';
}

/* ---------- boot ---------- */
(function boot(){
  load();
  let savedNav = null;
  try{ savedNav = JSON.parse(sessionStorage.getItem('ghasil_nav') || 'null'); }catch(e){}
  if(savedNav && savedNav.ui) ui = Object.assign(ui, savedNav.ui);
  const h = (location.hash||'').replace('#','') || (savedNav ? savedNav.route : '');
  if(h && (['patients','current','monthly','more','ks','gov','archive','renew','search','dash','settings'].indexOf(h)>=0)) route = h;
  if((location.search||'').indexOf('print=1') >= 0){
    const q = new URLSearchParams(location.search);
    ui.mM = +(q.get('m') || ui.mM); ui.mY = +(q.get('y') || ui.mY);
    route = 'monthly'; render(); buildPrint(q.get('mode')==='total' ? 'total' : undefined);
    document.body.classList.add('preview-print');
    return;
  }
  if(!S.patients.length){
    renderTabs();
    $('#ver').textContent = versionLabel();
    $('#view').innerHTML = viewWelcome();
  } else {
    render();
    if(savedNav && savedNav.y) setTimeout(() => window.scrollTo(0, savedNav.y), 60);
  }
  setupUpdates();
})();

function showToast(msg){
  let t = document.getElementById('toast');
  if(!t){ t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(t._tm);
  t._tm = setTimeout(() => t.classList.remove('on'), 2200);
}
async function hardReload(){
  try{ if('caches' in window){ const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } }catch(e){}
  try{
    if('serviceWorker' in navigator){
      const rs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(rs.map(r => r.unregister()));
    }
  }catch(e){}
  saveNav();
  location.replace('./?u=' + Date.now() + '#' + route);
}
async function headerUpdate(){
  showToast('بيفحص التحديث…');
  try{
    const r = await fetch('index.html?nocache=' + Date.now(), { cache:'no-store' });
    const html = await r.text();
    const m = html.match(/app\.js\?v=(\d+)/);
    const remote = m ? parseInt(m[1], 10) : APP_VERSION;
    if(remote > APP_VERSION){ showToast('فيه نسخة جديدة (' + remote + ') — بحدّث…'); await hardReload(); return; }
    showToast('إنت على آخر إصدار (' + APP_VERSION + ')');
  }catch(e){
    await hardReload();
  }
}
async function forceUpdate(){
  try{
    if('caches' in window){ const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); }
    if('serviceWorker' in navigator){
      const rs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(rs.map(r => r.unregister()));
    }
    await fetch('index.html?nocache=' + Date.now(), { cache:'no-store' });
    sessionStorage.removeItem('ghasil_reloaded');
  }catch(e){}
  location.replace('./?u=' + Date.now());
}
function showUpdateBar(){
  if(document.getElementById('updbar')) return;
  const bar = document.createElement('div');
  bar.id = 'updbar';
  bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:#2E9E8F;color:#fff;' +
    'font:600 13px -apple-system,sans-serif;text-align:center;padding:8px 10px;direction:rtl';
  bar.textContent = 'فيه تحديث جديد — بحدّث التطبيق…';
  document.body.appendChild(bar);
}
function setupUpdates(){
  const btn = document.getElementById('btnUpd');
  if(btn) btn.addEventListener('click', headerUpdate);
  if(!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if(!hadController || reloaded) return;
    if(sessionStorage.getItem('ghasil_reloaded') === String(APP_VERSION)) return;
    reloaded = true;
    sessionStorage.setItem('ghasil_reloaded', String(APP_VERSION));
    showUpdateBar();
    setTimeout(() => location.reload(), 1200);
  });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const check = () => { try{ reg.update(); }catch(e){} };
    check();
    setTimeout(check, 4000);
    setInterval(check, 60000);
    document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') check(); });
    if(reg.waiting) showUpdateBar();
  }).catch(() => {});
}

/* ================= رفع قرار PDF واستخراج البيانات ================= */
const AR_DIGITS = {'٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9'};
const GLYPH_MAP = { '%':'لم', '$':'لم', '5':'لا', 'I':'لا', 'H':'لا', '|':'لا' };
function fixArabic(t){
  if(!t) return '';
  let s = String(t).replace(/[\u200e\u200f\u202a-\u202e\u061c]/g, '');
  s = s.replace(/[٠-٩]/g, d => AR_DIGITS[d] || d);
  s = s.split(/(\d+)/).map(part => /^\d+$/.test(part) ? part : part.replace(/[%$5IH|]/g, c => GLYPH_MAP[c] || c)).join('');
  return s.split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).join('\n');
}
function pdfDb(){
  return new Promise((res, rej) => {
    const rq = indexedDB.open('ghasil_pdf', 1);
    rq.onupgradeneeded = () => { const db = rq.result; if(!db.objectStoreNames.contains('files')) db.createObjectStore('files'); };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
}
async function pdfPut(key, blob){ const db = await pdfDb(); return new Promise((res, rej) => { const tx = db.transaction('files','readwrite'); tx.objectStore('files').put(blob, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function pdfGet(key){ const db = await pdfDb(); return new Promise((res, rej) => { const tx = db.transaction('files','readonly'); const rq = tx.objectStore('files').get(key); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); }); }

async function extractPdfText(file){
  if(typeof pdfjsLib === 'undefined') throw new Error('مكتبة قراءة الـPDF مش محمّلة');
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js?v=' + APP_VERSION;
  const buf = await file.arrayBuffer();
  let pdf;
  try{
    pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  }catch(e1){
    try{ pdfjsLib.GlobalWorkerOptions.workerSrc = ''; }catch(e2){}
    pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  }
  const out = [];
  for(let i=1; i<=Math.min(pdf.numPages, 5); i++){
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    const lines = [];
    tc.items.forEach(it => {
      if(!it.str || !it.str.trim()) return;
      const y = Math.round(it.transform[5]);
      let ln = lines.find(l => Math.abs(l.y - y) <= 4);
      if(!ln){ ln = { y:y, items:[] }; lines.push(ln); }
      ln.items.push(it);
    });
    lines.sort((a,b) => b.y - a.y);
    out.push(lines.map(l => l.items.sort((a,b) => b.transform[4] - a.transform[4]).map(it => it.str).join(' ')).join('\n'));
  }
  return { text: out.join('\n'), pages: pdf.numPages };
}

function parseDecision(raw){
  const fixed = fixArabic(raw);
  const rev = fixed.split(/\s+/).filter(Boolean).reverse().join(' ');
  const res = { ok:false, fields:{}, notes:[], warnings:[], raw:fixed };
  const digits = s => (s||'').replace(/[^\d]/g,'');
  const first = (pats, src) => { for(const p of pats){ const m = src.match(p); if(m) return m; } return null; };
  const tryBoth = pats => first(pats, fixed) || first(pats, rev);
  let m;

  m = tryBoth([/(\d{6,})\s*لسنة/, /رقم\s*(\d{6,})/, /لسنة\s*(\d{6,})/]);
  if(m) res.fields.dec = digits(m[1]);

  m = tryBoth([/القومي\s*(\d{14})/, /(\d{14})/]);
  if(m) res.fields.nid = digits(m[1]);

  const BAD = /بالم|علاج|استكمال|المواطن|الادارة|توصية|قرار|الرقم|المذكور|ادناه/;
  const lines = fixed.split('\n');
  for(const rawLine of lines){
    for(const cand of [rawLine, rawLine.split(/\s+/).reverse().join(' ')]){
      if(cand.indexOf('/') < 0) continue;
      const mm = cand.match(/المواطن\s*\/?\s*([\u0621-\u064A]+(?:\s+[\u0621-\u064A]+){1,5})/);
      if(!mm) continue;
      let nm2 = mm[1].split(/\s+(?:من|فشل|بمستشفى|بقسم)\s+/)[0].trim();
      const w = nm2.split(/\s+/);
      if(w.length >= 2 && w.length <= 5 && !BAD.test(nm2)){ res.fields.name = nm2; break; }
    }
    if(res.fields.name) break;
  }

  m = tryBoth([/يبدأ\s*من\s*(\d{1,2}\/\d{1,2}\/\d{4})/, /(\d{1,2}\/\d{1,2}\/\d{4})/]);
  let startISO = '';
  if(m){
    const parts = m[1].split('/');
    startISO = parts[2] + '-' + String(+parts[1]).padStart(2,'0') + '-' + String(+parts[0]).padStart(2,'0');
    res.fields.start = startISO;
  }

  m = tryBoth([/(\d{2,3})\s*يوم/]);
  const days = m ? +m[1] : 0;
  if(startISO && days){
    const d0 = new Date(startISO + 'T00:00:00');
    d0.setDate(d0.getDate() + days - 1);
    res.fields.end = d0.getFullYear() + '-' + String(d0.getMonth()+1).padStart(2,'0') + '-' + String(d0.getDate()).padStart(2,'0');
    res.notes.push('المدة ' + days + ' يوم خارجي');
  }

  m = tryBoth([/اقصي\s+([\u0621-\u064A]+)\s+جلسات/, /([\u0621-\u064A]+)\s+جلسات\s+اسبوع/]);
  if(m) res.notes.push('حد أقصى ' + m[1] + ' جلسات أسبوعياً');
  m = tryBoth([/(\d{2,3})\s*جلسه\s*في\s*سنة/, /(\d{2,3})\s*جلسه/]);
  if(m) res.notes.push('حد أقصى ' + m[1] + ' جلسة في السنة');
  m = tryBoth([/الشهري[ةه]\s*عن\s*(\d{3,6})/, /الشهري[ةه][^0-9]{0,25}(\d{3,6})/, /(\d{3,6})\s*جم\s*شامل/]);
  if(m) res.notes.push('التكلفة الشهرية ' + m[1] + ' جم شامل');
  m = tryBoth([/الدوائي[^0-9]{0,25}(\d{4,6})/]);
  if(m) res.notes.push('كود العلاج الدوائي ' + m[1]);
  m = tryBoth([/بمستشفى\s+([\u0621-\u064A]+)/, /مستشفى\s+([\u0621-\u064A]+)/]);
  if(m) res.notes.push('المستشفى: ' + m[1]);

  const isDecision = /توصية|القومي|المجالس الطبية|جلسات|قرار/.test(fixed);
  res.ok = !!(isDecision && res.fields.nid);
  if(!isDecision) res.warnings.push('الملف مش باين إنه قرار علاج (مفيش كلمات زي «توصية» أو «الرقم القومي»).');
  if(!res.fields.nid) res.warnings.push('مقدرتش أطلع الرقم القومي — اكتبه بنفسك.');
  if(!res.fields.dec) res.warnings.push('مقدرتش أطلع رقم القرار — اكتبه بنفسك.');
  if(!res.fields.name) res.warnings.push('الاسم مش واضح في الملف — اكتبه بنفسك.');
  res.fields.notes = res.notes.join(' · ');
  return res;
}

let pendingPdf = null;
function pickDecisionPdf(){
  const el = document.createElement('input');
  el.type = 'file'; el.accept = 'application/pdf,.pdf';
  el.onchange = async () => {
    const f = el.files && el.files[0];
    if(!f) return;
    openModal('<h3>بقرأ القرار…</h3><div class="sub">'+esc(f.name)+'</div><div class="empty">لحظة</div>');
    try{
      const got = await extractPdfText(f);
      const p = parseDecision(got.text);
      pendingPdf = f;
      showDecisionPreview(p, f.name, got.pages);
    }catch(e){
      openModal('<h3>مش قادر أقرأ الملف</h3>'+
        '<div class="sub">'+esc(e.message||'خطأ')+'</div>'+
        '<div class="card">تأكد إنه PDF فيه نص (مش صورة ممسوحة). لو صورة، اكتب البيانات بإيدك.</div>'+
        '<div class="btns"><button class="btn" data-act="closeModal">تمام</button></div>');
    }
  };
  el.click();
}
function showDecisionPreview(p, fname, pages){
  const f = p.fields;
  openModal(
    '<h3>معاينة القرار</h3>'+
    '<div class="sub">'+esc(fname)+' · '+pages+' صفحة'+(p.ok?' · اتقرأ':' · محتاج مراجعة')+'</div>'+
    (p.warnings.length ? '<div class="card" style="border-color:#E0B4B4;background:#FFF6F6;color:#8A1F1F;font-size:12px">'+p.warnings.map(esc).join('<br>')+'</div>' : '')+
    '<label>الاسم</label><input type="text" id="d_name" value="'+esc(f.name||'')+'">'+
    '<label>الرقم القومي</label><input type="text" id="d_nid" inputmode="numeric" value="'+esc(f.nid||'')+'">'+
    '<div class="grid2">'+
      '<div><label>بداية القرار</label><input type="date" id="d_start" value="'+esc(f.start||'')+'"></div>'+
      '<div><label>انتهاء القرار</label><input type="date" id="d_end" value="'+esc(f.end||'')+'"></div>'+
    '</div>'+
    '<label>رقم القرار</label><input type="text" id="d_dec" inputmode="numeric" value="'+esc(f.dec||'')+'">'+
    '<label>ملاحظات القرار</label><textarea id="d_notes" rows="3">'+esc(f.notes||'')+'</textarea>'+
    '<div class="sub" style="margin-top:8px">راجع الأرقام قبل الحفظ — رقم القرار والتواريخ بتتقرأ من طبقة نص الـPDF وممكن تحتاج تصحيح.</div>'+
    '<div class="btns" style="margin-top:10px">'+
      '<button class="btn wide" data-act="saveDecision">حفظ المريض مع القرار</button>'+
      '<button class="btn ghost" data-act="closeModal">إلغاء</button>'+
    '</div>'
  );
}
async function saveDecisionPatient(){
  const g = id => { const el = $('#'+id); return el ? el.value.trim() : ''; };
  const name = g('d_name'), nid = code(g('d_nid'));
  if(!name || !nid){ alert('الاسم والرقم القومي مطلوبين'); return; }
  const existing = S.patients.find(p => p.nid === nid);
  const obj = { name, nid, start:g('d_start'), end:g('d_end'), dec:code(g('d_dec')), notes:g('d_notes'),
                user:'', pwd:'', mobile:'', exitDate:'', exitReason:'' };
  let id;
  if(existing){ Object.assign(existing, obj); id = existing.id; }
  else { obj.id = nextId(); S.patients.push(obj); id = obj.id; }
  save();
  if(pendingPdf){
    try{ await pdfPut('p'+id, pendingPdf); }catch(e){}
    pendingPdf = null;
  }
  closeModal(); go('patients');
  alert('تم حفظ المريض' + (existing ? ' (اتحدّث)' : ''));
}
async function openPatientPdf(id){
  try{
    const blob = await pdfGet('p'+id);
    if(!blob){ alert('مفيش قرار PDF محفوظ للمريض ده'); return; }
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }catch(e){ alert('مش قادر أفتح الملف'); }
}
