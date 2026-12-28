'use strict';
/* نظام الغسيل الكلوي — تطبيق أوفلاين. البيانات على الجهاز فقط. */
const KEY = 'ghasil_v1';
const APP_VERSION = 37;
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
function sessKey(nid, y, m){ return nid+'|'+y+'|'+m; }
function sessionsOf(nid, y, m){ return S.sessions[sessKey(nid,y,m)] || []; }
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
function fileMonthList(y, m){ return S.patients.filter(p => monthlyFromFile(p.nid, y, m) > 0); }
function statement(nid, y, m){
  const days = sessionsOf(nid, y, m).slice().sort((a,b)=>a-b);
  if(!days.length) return '';
  return 'تم عمل ' + days.length + ' جلسة غسيل كلوي شهر ' + MONTHS[m-1] + ' ' + y + '\nيوم (' + days.join('، ') + ')';
}
function versionLabel(){ return 'الإصدار ' + String(APP_VERSION).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); }

/* ---------- modal ---------- */
function openModal(html){ $('#modalBody').innerHTML = html; $('#modal').classList.remove('hidden'); }
function closeModal(){ $('#modal').classList.add('hidden'); $('#modalBody').innerHTML = ''; }
$('#modal').addEventListener('click', e => { if(e.target.id === 'modal') closeModal(); });

/* ---------- router ---------- */
const TABS = [
  { id:'patients',  ic:'👥', l:'المرضى' },
  { id:'monthly',   ic:'🗓️', l:'تقرير شهري' },
  { id:'decisions', ic:'⏳', l:'القرارات' },
  { id:'ks',        ic:'🧾', l:'كشف حساب' },
  { id:'more',      ic:'☰',  l:'المزيد' }
];
let route = 'patients';
const NOWY = new Date().getFullYear(), NOWM = new Date().getMonth()+1;
let ui = { pq:'', pfilter:'all', mY:NOWY, mM:NOWM, sq:'', afilter:'all', pFrom:'', pTo:'', pDf:'end',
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
  $('#tabs').innerHTML = TABS.map(t =>
    '<button data-act="go" data-r="'+t.id+'" class="'+(route===t.id?'on':'')+'"><span class="ic">'+t.ic+'</span>'+t.l+'</button>'
  ).join('');
}
function render(){
  renderTabs();
  $('#ver').textContent = versionLabel();
  const v = $('#view');
  if(route==='patients') v.innerHTML = viewPatients();
  else if(route==='monthly') v.innerHTML = viewMonthly();
  else if(route==='decisions') v.innerHTML = viewDecisions();
  else if(route==='more') v.innerHTML = viewMore();
  else if(route==='gov') v.innerHTML = viewGov();
  else if(route==='archive') v.innerHTML = viewArchive();
  else if(route==='renew') v.innerHTML = viewRenew();
  else if(route==='search') v.innerHTML = viewSearch();
  else if(route==='dash') v.innerHTML = viewDash();
  else if(route==='ks') v.innerHTML = viewKS();
  else if(route==='settings') v.innerHTML = viewSettings();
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
  else if(ui.pfilter!=='all') list = list.filter(p => statusOf(p).k === ui.pfilter);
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
function viewPatients(){
  const all = S.patients, act = activePatients();
  const c = k => all.filter(p => statusOf(p).k === k).length;
  const list = filteredPatients();
  const rows = list.slice(0, 300).map(p => {
    const st = statusOf(p);
    return '<div class="rowline" data-act="edit" data-id="'+p.id+'">'+
      '<div style="min-width:0"><div class="nm">'+esc(p.name)+'</div>'+
      '<div class="meta">'+esc(p.nid)+' · '+esc(p.user||'بدون يوزر')+' · '+(p.end?('ينتهي '+fmt(p.end)):'بدون تاريخ')+'</div>'+
      (p.notes?'<div class="meta" style="color:#2E7D32">'+esc(p.notes)+'</div>':'')+'</div>'+
      '<div class="side"><span class="pill '+st.cls+'">'+st.label+'</span></div></div>';
  }).join('');
  return ''+
  '<div class="kpis">'+
    kpi('إجمالي', all.length, 'blue')+kpi('شغالين', act.length, 'green')+
    kpi('سليم', c('ok'), 'green')+kpi('قرب ينتهي', c('near'), 'amber')+
    kpi('منتهي', c('exp'), 'red')+kpi('خارج', c('exit'), 'grey')+
  '</div>'+
  '<div class="searchbar"><input type="text" id="pq" placeholder="ابحث بالاسم أو الرقم القومي أو اليوزر" value="'+esc(ui.pq)+'"></div>'+
  '<div class="card" style="padding:10px;margin-bottom:10px">'+
    '<div class="sub" style="margin:0 0 6px">فلترة بالتاريخ وتصدير القائمة</div>'+
    '<div class="grid2">'+
      '<div><label>من تاريخ</label><input type="date" id="p_from" value="'+esc(ui.pFrom)+'"></div>'+
      '<div><label>إلى تاريخ</label><input type="date" id="p_to" value="'+esc(ui.pTo)+'"></div>'+
    '</div>'+
    '<label>الفلتر على</label><select id="p_df">'+
      '<option value="end"'+(ui.pDf==='end'?' selected':'')+'>انتهاء القرار</option>'+
      '<option value="start"'+(ui.pDf==='start'?' selected':'')+'>بداية القرار</option>'+
      '<option value="exit"'+(ui.pDf==='exit'?' selected':'')+'>تاريخ الخروج</option>'+
    '</select>'+
    '<div class="btns" style="margin-top:8px">'+
      '<button class="btn teal sm" data-act="listPdf">PDF للقائمة</button>'+
      '<button class="btn sm" data-act="listExcel">إكسل للقائمة</button>'+
      '<button class="btn ghost sm" data-act="clearDates">مسح التواريخ</button>'+
    '</div>'+
    (dateFilterActive() ? '<div class="sub" style="margin:8px 0 0">الفلتر: '+esc(dateFilterLabel())+' — <b>'+list.length+'</b> حالة</div>' : '')+
  '</div>'+
  '<div class="btns" style="margin-bottom:10px">'+
    chip('all','الكل',ui.pfilter)+chip('active','شغالين',ui.pfilter)+chip('near','قرب ينتهي',ui.pfilter)+
    chip('exp','منتهي',ui.pfilter)+chip('exit','خارج',ui.pfilter)+
  '</div>'+
  '<div class="btns" style="margin-bottom:10px">'+
    '<button class="btn teal sm" data-act="new">+ مريض جديد</button>'+
    '<label class="btn ghost sm filelabel">📥 رفع ملف الجلسات'+
      '<input type="file" class="fileinput" data-mode="sess" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel">'+
    '</label>'+
    '<button class="btn ghost sm" data-act="sessCsv">لصق بيانات CSV</button>'+
    '<button class="btn ghost sm" data-act="go" data-r="search">بحث شامل</button>'+
  '</div>'+
  (rows || '<div class="empty">مفيش نتائج</div>')+
  '<div class="sub" style="text-align:center;margin-top:8px">بيظهر '+Math.min(list.length,300)+' من '+list.length+'</div>';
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
  } else {
    obj.id = nextId(); S.patients.push(obj);
  }
  syncGov(oldNid, nid, gv, name);
  save(); closeModal(); render();
}

/* ---------- monthly ---------- */
function viewMonthly(){
  const y = ui.mY, m = ui.mM;
  const fstat = fileMonthStats(y, m);
  const list = activeInMonth(y, m);
  const total = list.reduce((a,p) => a + sessionsOf(p.nid, y, m).length, 0);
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
          '<div style="font-size:13px;font-weight:800;color:#1F4E5F">'+days.length+' جلسة</div>'+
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
      '<span>عدد المرضى: <b>'+list.length+'</b></span><span>إجمالي الجلسات: <b>'+total+'</b></span>'+
    '</div>'+
    (fstat.patients ? '<div style="display:flex;justify-content:space-between;margin-top:4px;font-size:12.5px;color:#1F4E5F">'+
      '<span>من ملف الجلسات: <b>'+fstat.patients+'</b> حالة</span><span><b>'+fstat.sessions+'</b> جلسة</span></div>' : '')+
    '<div class="btns" style="margin-top:10px">'+
      '<button class="btn teal sm" data-act="exportPdf">حفظ PDF (A4 أفقي)</button>'+
      '<button class="btn sm" data-act="exportStatement">كشف حساب تجهيز</button>'+
      '<button class="btn ghost sm" data-act="importStmtXls">رفع بيان إكسل</button>'+
      '<button class="btn ghost sm" data-act="exportExcel">تصدير إكسل</button>'+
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
  const p = S.patients.find(x => x.nid === ui.ksNid);
  const q = ui.ksQ.trim();
  let pick = '';
  if(!p){
    let list = S.patients;
    if(q) list = list.filter(x => (x.name||'').includes(q) || (x.nid||'').includes(q));
    pick = '<div class="searchbar"><input type="text" id="ks_q" placeholder="ابحث بالاسم أو الرقم القومي واختار المريض" value="'+esc(ui.ksQ)+'"></div>'+
      (list.slice(0,40).map(x => '<div class="rowline" data-act="ksPick" data-nid="'+esc(x.nid)+'">'+
        '<div style="min-width:0"><div class="nm">'+esc(x.name)+'</div><div class="meta">'+esc(x.nid)+(govOf(x.nid)?' · '+esc(govOf(x.nid)):'')+'</div></div>'+
        '<div class="side">›</div></div>').join('') || '<div class="empty">مفيش نتائج</div>')+
      (q ? '' : '<div class="sub" style="text-align:center;margin-top:8px">أو اكتب اسم/رقم قومي فوق</div>');
  } else {
    const st = ksTotal();
    pick = '<div class="card" style="padding:10px">'+
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
        '<div style="min-width:0"><div style="font-weight:700;font-size:14px">'+esc(p.name)+'</div>'+
        '<div style="font-size:11.5px;color:#5A6672">'+esc(p.nid)+(govOf(p.nid)?' · '+esc(govOf(p.nid)):'')+'</div></div>'+
        '<button class="btn ghost sm" data-act="ksClear">تغيير</button>'+
      '</div>'+
    '</div>'+
    '<div class="card" style="padding:10px;margin-top:10px">'+
      '<div class="sub" style="margin:0 0 6px">الفترة</div>'+
      '<div class="grid2">'+
        '<div><label>من شهر</label><select id="ks_fm">'+MONTHS.map((mm,i)=>'<option value="'+(i+1)+'"'+(i+1===ui.ksFM?' selected':'')+'>'+mm+'</option>').join('')+'</select></div>'+
        '<div><label>سنة</label><select id="ks_fy">'+yearOptions(ui.ksFY)+'</select></div>'+
      '</div>'+
      '<div class="grid2" style="margin-top:6px">'+
        '<div><label>إلى شهر</label><select id="ks_tm">'+MONTHS.map((mm,i)=>'<option value="'+(i+1)+'"'+(i+1===ui.ksTM?' selected':'')+'>'+mm+'</option>').join('')+'</select></div>'+
        '<div><label>سنة</label><select id="ks_ty">'+yearOptions(ui.ksTY)+'</select></div>'+
      '</div>'+
      '<div style="margin-top:8px;font-size:12.5px;color:#1F4E5F">'+
        'الفترة: <b>'+st.months+'</b> شهر · فيها جلسات في <b>'+st.monthsWith+'</b> شهر · إجمالي <b>'+st.total+'</b> جلسة</div>'+
      '<div class="btns" style="margin-top:8px">'+
        '<button class="btn teal sm" data-act="ksPdf">كشف PDF</button>'+
        '<button class="btn sm" data-act="ksXls">كشف إكسل</button>'+
      '</div>'+
    '</div>'+
    (st.total ? '' : '<div class="sub" style="text-align:center;margin-top:10px">مفيش جلسات مسجّلة للمريض في الفترة دي</div>');
  }
  return '<h2>كشف حساب</h2><div class="sub">بيان جلسات لمريض واحد من فترة لفترة</div>'+pick;
}
function ksFname(ext){
  const p = S.patients.find(x => x.nid === ui.ksNid);
  const nm = (p ? p.name : 'مريض').replace(/[\\/:*?"<>|]/g, ' ');
  return 'كشف حساب - ' + nm + ' - ' + MONTHS[ui.ksFM-1] + ' ' + ui.ksFY + ' إلى ' + MONTHS[ui.ksTM-1] + ' ' + ui.ksTY + '.' + ext;
}
function exportKSExcel(){
  if(typeof XLSX === 'undefined'){ alert('مكتبة الإكسل مش محمّلة'); return; }
  const p = S.patients.find(x => x.nid === ui.ksNid);
  if(!p){ alert('اختار مريض الأول'); return; }
  const ms = ksMonths();
  if(!ms.length){ alert('الفترة مش مظبوطة — «من» بعد «إلى»'); return; }
  const st = ksTotal();
  const aoa = [[scell('كشف حساب جلسات الغسيل الكلوي')],
    [scell('الاسم: ' + p.name)],
    [scell('الرقم القومي: ' + p.nid + (govOf(p.nid) ? '  —  الجهة: ' + govOf(p.nid) : ''))],
    [scell('من ' + MONTHS[ui.ksFM-1] + ' ' + ui.ksFY + ' إلى ' + MONTHS[ui.ksTM-1] + ' ' + ui.ksTY)],
    ['م','الشهر','عدد الجلسات'].map(scell)];
  ms.forEach((mo,i) => aoa.push([i+1, scell(MONTHS[mo.m-1] + ' ' + mo.y), monthlyFromFile(ui.ksNid, mo.y, mo.m)]));
  aoa.push(['','الإجمالي', st.total]);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [5,20,14].map(w => ({wch:w}));
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views:[{ RTL:true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'كشف حساب');
  XLSX.writeFile(wb, ksFname('xlsx'));
}
async function exportKSPdf(){
  const p = S.patients.find(x => x.nid === ui.ksNid);
  if(!p){ alert('اختار مريض الأول'); return; }
  const ms = ksMonths();
  if(!ms.length){ alert('الفترة مش مظبوطة — «من» بعد «إلى»'); return; }
  if(typeof html2canvas === 'undefined' || !window.jspdf){ window.print(); return; }
  showToast('بجهّز الـPDF…');
  const st = ksTotal();
  const h1 = (S.settings.header1 || '').trim(), h2 = S.settings.header2 || '';
  const head = '<div class="pheadwrap"><div class="phead">'+(h1 ? '<div>'+esc(h1)+'</div>' : '')+'<div>'+esc(h2)+'</div></div>'+
    '<div class="ptitle">'+esc('كشف حساب جلسات الغسيل الكلوي — من ' + MONTHS[ui.ksFM-1] + ' ' + ui.ksFY + ' إلى ' + MONTHS[ui.ksTM-1] + ' ' + ui.ksTY)+'</div>'+
    '<div style="display:flex;justify-content:space-between;font-size:11px;font-weight:700;color:#12343F;border-bottom:1px solid #12343F;padding-bottom:3px;margin-bottom:5px">'+
      '<span>'+esc(p.name)+'</span><span>'+esc(p.nid)+(govOf(p.nid) ? ' · '+esc(govOf(p.nid)) : '')+'</span></div></div>';
  const th = '<tr><th>م</th><th>الشهر</th><th>عدد الجلسات</th></tr>';
  const widths = [8, 56, 36];
  const cols = '<colgroup>'+widths.map(w => '<col style="width:'+w+'%">').join('')+'</colgroup>';
  const rowArr = ms.map((mo,i) => {
    const n = monthlyFromFile(ui.ksNid, mo.y, mo.m);
    return '<tr><td>'+(i+1)+'</td><td>'+esc(MONTHS[mo.m-1] + ' ' + mo.y)+'</td><td><b>'+(n || '')+'</b></td></tr>';
  });
  const foot = '<tr><td colspan="2"><b>الإجمالي: '+st.total+' جلسة</b></td><td></td></tr>';
  const signs = '<div class="pfoot">'+
      '<div class="pf-item"><div class="pf-lbl">المختص</div><div class="pf-line"></div></div>'+
      '<div class="pf-item"><div class="pf-lbl">يعتمد مدير مستشفى</div><div class="pf-line"></div></div>'+
    '</div>';
  const el = document.getElementById('printArea');
  const prev = el.getAttribute('style') || '';
  document.body.classList.add('preview-print');
  el.setAttribute('style', prev + ';position:fixed;left:-10000px;top:0;display:block;width:1400px;background:#fff;padding:10px');
  const h2c = o => html2canvas(o, { scale:1.7, backgroundColor:'#ffffff', logging:false, windowWidth:1400 });
  const sleep = msx => new Promise(r => setTimeout(r, msx));
  const ROWS_PER_PAGE = 25;
  const chunks = [];
  for(let i=0; i<rowArr.length; i+=ROWS_PER_PAGE) chunks.push(rowArr.slice(i, i+ROWS_PER_PAGE));
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation:'landscape', unit:'mm', format:'a4' });
  const pw = 297, ph = 210, mm = 4, imgW = pw - mm*2;
  try{
    let signsCv = null, footHmm = 0;
    const sBox = document.createElement('div');
    sBox.setAttribute('style', 'position:fixed;left:-10000px;top:0;width:1400px;background:#fff;padding:8px');
    sBox.innerHTML = signs;
    document.body.appendChild(sBox);
    signsCv = await h2c(sBox);
    sBox.remove();
    footHmm = Math.min(16, signsCv.height * imgW / signsCv.width);
    const maxH = ph - mm*2 - footHmm - 3;
    for(let pi=0; pi<chunks.length; pi++){
      const isLast = (pi === chunks.length - 1);
      el.innerHTML = head + '<table class="tbl tall">'+cols+'<thead>'+th+'</thead><tbody>'+chunks[pi].join('')+'</tbody>'+
        (isLast ? '<tfoot>'+foot+'</tfoot>' : '')+'</table>';
      await sleep(40);
      const cv = await h2c(el);
      let w2 = imgW, h2v = cv.height * imgW / cv.width;
      if(h2v > maxH){ w2 = imgW * maxH / h2v; h2v = maxH; }
      if(pi) pdf.addPage();
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', mm + (imgW - w2)/2, mm, w2, h2v);
      if(signsCv){
        let sy = mm + h2v + 3;
        if(sy + footHmm > ph - mm) sy = ph - mm - footHmm;
        pdf.addImage(signsCv.toDataURL('image/jpeg', 0.92), 'JPEG', mm, sy, imgW, footHmm);
      }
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
  const fname = ksFname('pdf');
  const blob = pdf.output('blob');
  try{
    const file = new File([blob], fname, { type:'application/pdf' });
    if(navigator.canShare && navigator.canShare({ files:[file] })){
      await navigator.share({ files:[file], title: fname });
      showToast('الـPDF جاهز — اختار «حفظ في الملفات»');
      return;
    }
  }catch(e){
    if(e && e.name === 'AbortError') return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fname;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  showToast('الـPDF نزل على الجهاز');
}
function viewMore(){
  const items = [
    ['ks','🧾','كشف حساب','بيان جلسات لمريض واحد من فترة لفترة'],
    ['gov','🏛️','كشف الجهات', S.gov.length+' حالة'],
    ['renew','🔁','التجديد', S.renew.length+' حالة'],
    ['archive','🗄️','الأرشيف', S.archive.length+' حالة'],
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
function viewArchive(){
  const reasons = {};
  S.archive.forEach(a => { const r = a.reason || 'غير محدد'; reasons[r] = (reasons[r]||0)+1; });
  const chips = Object.entries(reasons).map(([r,n]) =>
    '<button class="btn '+(ui.afilter===r?'':'ghost')+' sm" data-act="afilter" data-f="'+esc(r)+'">'+esc(r)+' '+n+'</button>').join('');
  let list = S.archive;
  if(ui.afilter!=='all') list = list.filter(a => (a.reason||'غير محدد') === ui.afilter);
  const rows = list.map(a => '<div class="rowline" data-act="archiveEdit" data-i="'+S.archive.indexOf(a)+'"><div style="min-width:0"><div class="nm">'+esc(a.name)+'</div>'+
    '<div class="meta">'+esc(a.nid)+(a.death?(' · '+fmt(a.death)):'')+(a.notes?(' · '+esc(a.notes)):'')+'</div></div>'+
    '<div class="side"><span class="pill p-exit">'+esc(a.reason||'غير محدد')+'</span></div></div>').join('');
  return '<h2>الأرشيف</h2><div class="sub">'+S.archive.length+' حالة خرجت من الملف الأصلي</div>'+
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
function viewRenew(){
  const rows = S.renew.map(r => {
    const p = S.patients.find(x => x.nid === r.nid);
    const newDec = p ? p.dec : '';
    const newEnd = p ? p.end : '';
    return '<div class="rowline"><div style="min-width:0"><div class="nm">'+esc(r.name)+'</div>'+
      '<div class="meta">'+esc(r.nid)+' · قرار '+esc(r.dec||'—')+' → '+(newDec?esc(newDec):'—')+' · '+(newEnd?fmt(newEnd):'—')+'</div></div>'+
      '<div class="side"><span class="pill '+(newDec&&newDec!==r.dec?'p-saleem':'p-none')+'">'+(newDec&&newDec!==r.dec?'اتجدد ✓':'راجع الرقم')+'</span></div></div>';
  }).join('');
  return '<h2>التجديد</h2><div class="sub">'+S.renew.length+' حالة في ملف التجديد</div>'+(rows||'<div class="empty">مفيش حالات</div>');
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
      '<button class="btn wide" data-act="exportExcel">تصدير إكسل (شيتات + معادلات)</button>'+
      '<button class="btn ghost wide" data-act="backup">نسخة احتياطية (ملف JSON)</button>'+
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
  else if(a==='exportStatement'){ exportMonthlyPdf('total'); }
  else if(a==='importStmt'){ pickStatementPdf(); }
  else if(a==='importStmtXls'){ pickStatementXlsx(); }
  else if(a==='importSess'){ pickFile('sess'); }
  else if(a==='sessCsv'){ sessCsvForm(); }
  else if(a==='saveSessCsv'){ saveSessCsv(); }
  else if(a==='monthFilePdf'){ exportMonthFilePdf(); }
  else if(a==='monthFileXls'){ exportMonthFileExcel(); }
  else if(a==='ksPick'){ ui.ksNid = el.dataset.nid; ui.ksQ = ''; render(); }
  else if(a==='ksClear'){ ui.ksNid = ''; ui.ksQ = ''; render(); }
  else if(a==='ksPdf'){ exportKSPdf(); }
  else if(a==='ksXls'){ exportKSExcel(); }
  else if(a==='saveStmtImport'){ saveStmtImport(); }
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
  const y = ui.mY, m = ui.mM, list = activeInMonth(y, m);
  const monthTxt = MONTHS[m-1] + ' ' + y;
  const title = uptoTotal ? ('كشف حساب تجهيز — عدد الجلسات الغسيل الكلوي شهري — ' + monthTxt)
                          : ('بيان عدد الجلسات الغسيل الكلوي شهري — ' + monthTxt);
  const h1 = (S.settings.header1 || '').trim();
  const head = '<div class="pheadwrap"><div class="phead">'+(h1 ? '<div>'+esc(h1)+'</div>' : '')+'<div>'+esc(S.settings.header2)+'</div></div>'+
    '<div class="ptitle">'+title+'</div></div>';
  const th = '<tr><th>م</th><th>الرقم القومي</th><th>الاسم</th><th>الشهر</th><th>السنة</th>'+
    Array.from({length:15},(_,i)=>'<th>'+(i+1)+'</th>').join('')+
    '<th>الإجمالي</th>'+(uptoTotal ? '' : '<th>ملاحظات</th><th>البيان التلقائي</th>')+'</tr>';
  const rowArr = list.map((p,i) => {
    const days = sessionsOf(p.nid, y, m);
    return '<tr><td>'+(i+1)+'</td><td>'+esc(p.nid)+'</td><td style="text-align:right">'+esc(p.name)+'</td>'+
      '<td>'+MONTHS[m-1]+'</td><td>'+y+'</td>'+
      Array.from({length:15},(_,k)=>'<td>'+(days[k]||'')+'</td>').join('')+
      '<td>'+(uptoTotal ? '' : '<b>'+days.length+'</b>')+'</td>'+(uptoTotal ? '' : '<td></td><td style="text-align:right;font-size:7.5px;white-space:normal">'+esc(statement(p.nid,y,m)).replace(/\n/g,'<br>')+'</td>')+'</tr>';
  });
  const body = rowArr.join('');
  const total = list.reduce((a,p)=>a+sessionsOf(p.nid,y,m).length,0);
  const foot = '<tr><td colspan="5"><b>الإجمالي الكلي</b></td>'+Array.from({length:15},()=>'<td></td>').join('')+
    '<td>'+(uptoTotal ? '' : '<b>'+total+'</b>')+'</td>'+(uptoTotal ? '' : '<td colspan="2"></td>')+'</tr>';
  const widths = uptoTotal
    ? [4, 12, 17, 6, 4].concat(Array(15).fill(3.4)).concat([6])          // م، قومي، اسم، شهر، سنة، 15 يوم، إجمالي
    : [3.5, 11, 13, 5, 4].concat(Array(15).fill(2.8)).concat([5, 6, 10.5]);
  const cols = '<colgroup>'+widths.map(w => '<col style="width:'+w+'%">').join('')+'</colgroup>';
  const signs = '<div class="pfoot">'+
      '<div class="pf-item"><div class="pf-lbl">المختص</div><div class="pf-line"></div></div>'+
      '<div class="pf-item"><div class="pf-lbl">يعتمد مدير مستشفى</div><div class="pf-line"></div></div>'+
    '</div>';
  window.__printParts = { head:head, th:th, rows:rowArr, foot:foot, signs:signs, cols:cols };
  $('#printArea').innerHTML = head+'<table class="tbl tall">'+cols+'<thead>'+th+'</thead><tbody>'+body+'</tbody><tfoot>'+foot+'</tfoot></table>'+signs;
}
function printMonthly(mode){ buildPrint(mode); window.print(); }

async function exportMonthlyPdf(mode){
  const uptoTotal = (mode === 'total');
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
  const ROWS_PER_PAGE = 25;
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
        '<table class="tbl tall">'+(parts.cols || '')+'<thead>'+(parts.th || '')+'</thead><tbody>'+chunks[pi].join('')+'</tbody>'+
        (isLast ? '<tfoot>'+(parts.foot || '')+'</tfoot>' : '')+'</table>';
      await sleep(40);
      const cv = await h2c(el);
      let imgW2 = imgW, imgH = cv.height * imgW / cv.width;
      if(imgH > maxH){ imgW2 = imgW * maxH / imgH; imgH = maxH; }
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
    const lines = activeInMonth(y0, m0).map(p => '#GS ' + p.nid + ' ' + (sessionsOf(p.nid, y0, m0).join(',') || '-'));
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
  try{
    const file = new File([blob], fname, { type:'application/pdf' });
    if(navigator.canShare && navigator.canShare({ files:[file] })){
      await navigator.share({ files:[file], title: fname });
      showToast('الـPDF جاهز — اختار «حفظ في الملفات»');
      return;
    }
  }catch(e){
    if(e && e.name === 'AbortError') return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fname;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  showToast('الـPDF نزل على الجهاز');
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
      el.innerHTML = head + '<table class="tbl tall">'+cols+'<thead>'+th+'</thead><tbody>'+chunks[pi].join('')+'</tbody>'+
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
  try{
    const file = new File([blob], fname, { type:'application/pdf' });
    if(navigator.canShare && navigator.canShare({ files:[file] })){
      await navigator.share({ files:[file], title: fname });
      showToast('الـPDF جاهز — اختار «حفظ في الملفات»');
      return;
    }
  }catch(e){
    if(e && e.name === 'AbortError') return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fname;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  showToast('الـPDF نزل على الجهاز');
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
  XLSX.writeFile(wb, listFileBase() + '.xlsx');
}

function exportExcel(){
  if(typeof XLSX === 'undefined'){ alert('مكتبة الإكسل مش محمّلة'); return; }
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

  const a4 = [['م','الاسم','الرقم القومي','الحالة','بداية القرار','انتهاء القرار','رقم القرار القديم','رقم القرار الجديد','انتهاء القرار الجديد'].map(scell)];
  S.renew.forEach((r0,i) => {
    const p = S.patients.find(x => x.nid === r0.nid);
    a4.push([i+1, scell(r0.name), scell(r0.nid), scell(r0.st||''), r0.start||'', r0.end||'',
      scell(r0.dec||''), scell(p?p.dec:''), p && p.end ? p.end : '']);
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

  XLSX.writeFile(wb, 'نظام الغسيل الكلوي.xlsx');
}

/* ---------- backup / restore / import ---------- */
function backup(){
  const data = JSON.stringify(S, null, 1);
  const blob = new Blob([data], { type:'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'الغسيل الكلوي - نسخة احتياطية.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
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
    const mGov = rawName.match(/\(\s*([^)]+?)\s*\)\s*$/);
    let govName = mGov ? mGov[1].replace(/\s+/g, ' ').trim() : '';
    govName = govName.replace(/^نفقه/, 'نفقة').replace(/^تامين/, 'تأمين');
    const isGov = !!govName;
    const clean = (mGov ? rawName.slice(0, mGov.index) : rawName).replace(/\s{2,}/g, ' ').trim();
    const ex = S.patients.find(p => p.nid === nid);
    if(!ex){
      S.patients.push({ id: nextId(), nid:nid, name: clean || rawName, start:'', end:'', dec:'', user:'', pwd:'', mobile:'', exitDate:'', exitReason:'', notes:'' });
      if(isGov) syncGov('', nid, govName, clean || rawName);
      added++;
    } else if(isGov && !govOf(nid)){
      syncGov('', nid, govName, ex.name);
    }
  }
  S.msess = Object.assign({}, S.msess || {}, msess);
  save(); render(); closeModal();
  alert('تم الاستيراد من شيت «' + String(shName || '').trim() + '»\n' +
    rowsIn + ' حالة · ' + cells + ' شهر فيه جلسات\n' +
    'اتضاف ' + added + ' مريض جديد، والباقي اتحدّث بالرقم القومي من غير تكرار.');
}
async function importSessionsWorkbook(buf){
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
  XLSX.writeFile(wb, monthFileFname('xlsx'));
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
      let w2 = imgW, h2v = cv.height * imgW / cv.width;
      if(h2v > ph - mm*2){ w2 = imgW * (ph - mm*2) / h2v; h2v = ph - mm*2; }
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
  try{
    const file = new File([blob], fname, { type:'application/pdf' });
    if(navigator.canShare && navigator.canShare({ files:[file] })){
      await navigator.share({ files:[file], title: fname });
      showToast('الـPDF جاهز — اختار «حفظ في الملفات»');
      return;
    }
  }catch(e){
    if(e && e.name === 'AbortError') return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fname;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  showToast('الـPDF نزل على الجهاز');
}

function importWorkbook(buf){
  const wb = XLSX.read(buf, { type:'array', cellDates:true, dense:true });
  const names = wb.SheetNames.map(n => n.replace(/\s+/g,''));
  const pick = key => wb.Sheets[wb.SheetNames[names.indexOf(key)]];
  const has = key => names.indexOf(key) >= 0;

  let patients = [], archive = [], renew = [], gov = [];

  if(has('المرضىالحاليين')){
    const rows = sheetRows(pick('المرضىالحاليين'));
    for(let i=4;i<rows.length;i++){
      const r = rows[i] || [];
      if(!txt(r[2]) && !code(r[1])) continue;
      patients.push({ nid:code(r[1]), name:txt(r[2]), start:parseAnyDate(r[5]), end:parseAnyDate(r[6]),
        user:txt(r[7]), pwd:txt(r[8]), mobile:phone(r[9]),
        exitDate:parseAnyDate(r[10]), exitReason:txt(r[11]), dec:code(r[12]) });
    }
  } else if(has('اساسي')){
    const rows = sheetRows(pick('اساسي'));
    for(let i=5;i<Math.min(rows.length, 400);i++){
      const r = rows[i] || [];
      if(!txt(r[2]) && !code(r[1])) continue;
      patients.push({ nid:code(r[1]), name:txt(r[2]), st:txt(r[3]), start:parseAnyDate(r[4]), end:parseAnyDate(r[5]),
        dec:code(r[6]), prevEnd:parseAnyDate(r[11]), prevDec:code(r[12]), sysCode:code(r[13]),
        user:txt(r[14]), pwd:txt(r[15]), mobile:phone(r[16]), mPer:phone(r[17]), exitDate:'', exitReason:'' });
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
  if(!confirm('هيتم استبدال البيانات الحالية بـ '+patients.length+' مريض + '+archive.length+' أرشيف. تكمل؟')) return;
  S = blankState();
  patients.forEach((p,i) => { p.id = i+1; });
  S.patients = patients; S.archive = archive; S.renew = renew; S.gov = gov;
  save(); go('patients'); closeModal();
  alert('تم الاستيراد: '+patients.length+' مريض · '+archive.length+' أرشيف · '+renew.length+' تجديد · '+gov.length+' جهة');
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
  if(h && (['patients','monthly','decisions','more','ks','gov','archive','renew','search','dash','settings'].indexOf(h)>=0)) route = h;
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
