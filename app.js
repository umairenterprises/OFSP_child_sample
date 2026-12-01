/* ============================================================
   OFSP ATTENDANCE MANAGEMENT SYSTEM — app.js
   ============================================================ */
'use strict';

/* ---------------------------------------------------------
   CONFIG
--------------------------------------------------------- */
const CONFIG = {
  LS_DATA: 'ofsp_data_v1',
  LS_QUEUE: 'ofsp_queue_v1',
  LS_SETTINGS: 'ofsp_settings_v1'
};

const API_URL_DEFAULT = '';

const CENTERS = ['Baldia Center', 'Pak Colony', 'Satellite Town', 'Orangabad/Mehm'];
const CLASSES = ['Nursery/KG1', 'Nursery/KG2', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'];
const GENDERS = ['Boy', 'Girl'];

const STATUS_META = {
  P:  { label: 'Present', color: '#10b981', icon: 'bi-check2-circle' },
  A:  { label: 'Absent',  color: '#ef4444', icon: 'bi-x-circle' },
  L:  { label: 'Leave',   color: '#f59e0b', icon: 'bi-calendar-minus' },
  LT: { label: 'Late',    color: '#0ea5e9', icon: 'bi-clock-history' }
};

const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

/* ---------------------------------------------------------
   HELPERS
--------------------------------------------------------- */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.prototype.slice.call(r.querySelectorAll(s));
const key = (id, m) => id + '|' + m;

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
function initials(name) {
  return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2)
    .map(w => w[0].toUpperCase()).join('');
}
function monthKey(d) { return MONTHS_SHORT[d.getMonth()] + '-' + d.getFullYear(); }

function monthKeysBack(n, from) {
  const out = [];
  const d = new Date((from || new Date()).getFullYear(), (from || new Date()).getMonth(), 1);
  for (let i = 0; i < n; i++) { out.push(monthKey(d)); d.setMonth(d.getMonth() - 1); }
  return out;
}
function monthOrder() { return monthKeysBack(24).slice().reverse(); }
function prettyMonth(m) {
  if (!m) return '';
  const p = m.split('-');
  return (p[0] || '') + ' ' + (p[1] || '');
}
function rnd(seed) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}
function fmtTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
  } catch (e) { return ''; }
}

/* ---------------------------------------------------------
   STATE
--------------------------------------------------------- */
const state = {
  children: [],
  att: {},
  settings: {
    theme: 'light',
    apiUrl: API_URL_DEFAULT,
    minAttendance: 75
  },
  filters: { month: '', center: 'All', gender: 'All', cls: 'All', status: 'All', search: '' },
  dashMonth: '',
  analyticsMonth: '',
  reportMonth: '',
  reportType: 'monthly',
  view: 'dashboard',
  sort: { key: 'childName', dir: 1 },
  charts: {},
  reportData: null,
  deferredPrompt: null
};

/* ---------------------------------------------------------
   SEED DATA
--------------------------------------------------------- */
const FIRST = ['Fara','Ayesha','Bilal','Hina','Omar','Sana','Zain','Maryam','Ali','Fatima','Usman','Noor','Hassan','Areeba','Saad','Iqra','Hamza','Zara','Bilqis','Tariq','Rida','Adeel','Mehak','Faizan','Saba','Yasir','Amna','Kashif','Laiba','Noman','Rimsha','Shahid','Huma','Danish','Anaya','Waleed','Hira','Sufyan','Rabia','Junaid'];
const LAST = ['Khan','Asif','Ahmed','Ali','Hussain','Raza','Malik','Sheikh','Qureshi','Siddiqui','Farooq','Iqbal','Butt','Chaudhry'];

function seedChildren() {
  const out = [];
  for (let i = 0; i < 42; i++) {
    const r1 = rnd(i + 1), r2 = rnd(i + 101), r3 = rnd(i + 201), r4 = rnd(i + 301), r5 = rnd(i + 401);
    const center = CENTERS[Math.floor(r1 * CENTERS.length)];
    const gender = r2 > 0.5 ? 'Boy' : 'Girl';
    const cls = CLASSES[Math.floor(r3 * CLASSES.length)];
    const name = FIRST[Math.floor(r4 * FIRST.length)] + ' ' + LAST[Math.floor(r5 * LAST.length)];
    const yob = 2014 + Math.floor(rnd(i + 501) * 9);
    const mo = 1 + Math.floor(rnd(i + 601) * 12);
    const dy = 1 + Math.floor(rnd(i + 701) * 28);
    const dob = yob + '-' + String(mo).padStart(2, '0') + '-' + String(dy).padStart(2, '0');
    const cnicA = 44101 + Math.floor(rnd(i + 111) * 8);
    const cnicB = 1000000 + Math.floor(rnd(i + 222) * 8999999);
    const cnicC = 1 + Math.floor(rnd(i + 333) * 9);
    out.push({
      ofspId: 'O-SN-MPKS-' + (925 + i) + '-' + (92834 + i * 7),
      childName: name,
      studyCenter: center,
      gender: gender,
      dob: dob,
      schoolClass: cls,
      fatherName: FIRST[Math.floor(rnd(i + 801) * FIRST.length)] + ' ' + LAST[Math.floor(rnd(i + 901) * LAST.length)],
      motherCnic: cnicA + '-' + String(cnicB).slice(0, 7) + '-' + cnicC
    });
  }
  return out;
}

function seedAttendance(children) {
  const months = monthKeysBack(6);
  const att = {};
  children.forEach((c, ci) => {
    months.forEach((m, mi) => {
      const r = rnd(ci * 13 + mi * 7 + 3);
      let status;
      if (r < 0.70) status = 'P';
      else if (r < 0.83) status = 'LT';
      else if (r < 0.92) status = 'L';
      else status = 'A';
      att[key(c.ofspId, m)] = { status: status, updatedAt: new Date(Date.now() - mi * 864e5).toISOString() };
    });
  });
  return att;
}

/* ---------------------------------------------------------
   STORAGE
--------------------------------------------------------- */
function saveSettings() {
  localStorage.setItem(CONFIG.LS_SETTINGS, JSON.stringify(state.settings));
}
function loadSettings() {
  try {
    const raw = localStorage.getItem(CONFIG.LS_SETTINGS);
    if (raw) state.settings = Object.assign(state.settings, JSON.parse(raw));
  } catch (e) { /* ignore */ }
}
function saveState() {
  try {
    localStorage.setItem(CONFIG.LS_DATA, JSON.stringify({
      children: state.children,
      att: state.att,
      savedAt: new Date().toISOString()
    }));
  } catch (e) { console.warn('Storage full', e); }
}
function loadState() {
  try {
    const raw = localStorage.getItem(CONFIG.LS_DATA);
    if (!raw) return false;
    const d = JSON.parse(raw);
    if (!d || !Array.isArray(d.children) || !d.children.length) return false;
    state.children = d.children;
    state.att = d.att || {};
    return true;
  } catch (e) { return false; }
}

/* ---------------------------------------------------------
   QUEUE (OFFLINE)
--------------------------------------------------------- */
function getQueue() {
  try { return JSON.parse(localStorage.getItem(CONFIG.LS_QUEUE) || '[]'); }
  catch (e) { return []; }
}
function setQueue(q) { localStorage.setItem(CONFIG.LS_QUEUE, JSON.stringify(q)); }

function pushQueue(rec) {
  const q = getQueue().filter(x => !(x.ofspId === rec.ofspId && x.month === rec.month));
  q.push(rec);
  setQueue(q);
  updateSyncBadge();
}

/* ---------------------------------------------------------
   API LAYER
--------------------------------------------------------- */
function apiConfigured() { return !!state.settings.apiUrl; }

async function apiGet(action, params) {
  if (!apiConfigured()) throw new Error('API not configured');
  const url = new URL(state.settings.apiUrl);
  url.searchParams.set('action', action);
  Object.keys(params || {}).forEach(k => url.searchParams.set(k, params[k]));
  const res = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
  return res.json();
}

async function apiPost(action, payload) {
  if (!apiConfigured()) throw new Error('API not configured');
  const res = await fetch(state.settings.apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ action: action }, payload || {})),
    redirect: 'follow'
  });
  return res.json();
}

async function flushQueue() {
  const q = getQueue();
  updateSyncBadge();
  if (!q.length || !apiConfigured() || !navigator.onLine) return;
  try {
    const res = await apiPost('saveBulkAttendance', { records: q });
    if (res && res.ok) {
      setQueue([]);
      toast('Synced ' + q.length + ' record(s) to Google Sheets', 'success');
    }
  } catch (e) {
    console.warn('Sync failed', e);
  }
  updateSyncBadge();
}

function updateSyncBadge() {
  const pending = getQueue().length;
  const online = navigator.onLine;
  const el = $('#syncState'), pel = $('#syncPending');
  if (el) el.textContent = online ? 'Online' : 'Offline';
  if (pel) pel.textContent = pending + ' pending';
}

/* ---------------------------------------------------------
   MONTH STATS
--------------------------------------------------------- */
function monthStats(month) {
  let P = 0, A = 0, L = 0, LT = 0, marked = 0;
  state.children.forEach(c => {
    const rec = state.att[key(c.ofspId, month)];
    if (!rec || !rec.status) return;
    marked++;
    if (rec.status === 'P') P++;
    else if (rec.status === 'A') A++;
    else if (rec.status === 'L') L++;
    else if (rec.status === 'LT') LT++;
  });
  const total = marked;
  const pct = total ? ((P + LT) / total) * 100 : 0;
  return { P: P, A: A, L: L, LT: LT, marked: marked, total: total, pct: pct, children: state.children.length };
}

function childStats(child, months) {
  const rows = months.map(m => {
    const rec = state.att[key(child.ofspId, m)];
    return { month: m, status: rec ? rec.status : '' };
  });
  const marked = rows.filter(r => r.status);
  const present = rows.filter(r => r.status === 'P' || r.status === 'LT').length;
  const pct = marked.length ? (present / marked.length) * 100 : 0;
  return { rows: rows, pct: pct, marked: marked.length, present: present };
}

/* ---------------------------------------------------------
   THEME
--------------------------------------------------------- */
function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.settings.theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', state.settings.theme === 'dark' ? '#070b14' : '#6366f1');
  const sw = $('#swDark');
  if (sw) sw.checked = state.settings.theme === 'dark';
  const icon = $('#btnTheme i');
  if (icon) icon.className = state.settings.theme === 'dark' ? 'bi bi-sun-fill' : 'bi bi-moon-stars-fill';
}

function toggleTheme() {
  state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
  saveSettings();
  applyTheme();
  refreshChartsTheme();
}

/* ---------------------------------------------------------
   CHART HELPERS
--------------------------------------------------------- */
function chartColors() {
  const dark = state.settings.theme === 'dark';
  return {
    grid: dark ? 'rgba(148,163,184,.15)' : 'rgba(15,23,42,.08)',
    text: dark ? '#94a3b8' : '#64748b',
    dark: dark
  };
}

function mountChart(id, cfg) {
  const canvas = document.getElementById(id);
  if (!canvas) return;
  if (state.charts[id]) { state.charts[id].destroy(); }
  state.charts[id] = new Chart(canvas, cfg);
}

function refreshChartsTheme() {
  if (state.view === 'dashboard') renderDashboard();
  if (state.view === 'analytics') renderAnalytics();
}

/* ---------------------------------------------------------
   DASHBOARD
--------------------------------------------------------- */
function statCard(label, value, icon, cls, delay) {
  return '' +
    '<div class="stat-card ' + cls + '" style="animation-delay:' + (delay * 60) + 'ms">' +
      '<div class="stat-icon"><i class="bi ' + icon + '"></i></div>' +
      '<div class="stat-value">' + esc(value) + '</div>' +
      '<div class="stat-label">' + esc(label) + '</div>' +
    '</div>';
}

function renderDashboard() {
  const m = state.dashMonth || defaultMonth();
  state.dashMonth = m;
  const s = monthStats(m);
  const centerCount = new Set(state.children.map(c => c.studyCenter)).size;

  const dm = $('#dashMonth');
  if (dm) dm.value = m;

  $('#statGrid').innerHTML =
    statCard('Total Children', s.children, 'bi-people-fill', 'g-indigo', 0) +
    statCard('Present', s.P, 'bi-check2-circle', 'g-emerald', 1) +
    statCard('Absent', s.A, 'bi-x-circle', 'g-rose', 2) +
    statCard('Leave', s.L, 'bi-calendar-minus', 'g-amber', 3) +
    statCard('Late', s.LT, 'bi-clock-history', 'g-sky', 4) +
    statCard('Attendance %', s.pct.toFixed(1) + '%', 'bi-graph-up-arrow', 'g-violet', 5);

  const sub = $('#chartMonthlySub');
  if (sub) sub.textContent = prettyMonth(m);

  /* -------- Monthly bar chart -------- */
  const cc = chartColors();
  mountChart('chartMonthly', {
    type: 'bar',
    data: {
      labels: ['Present', 'Absent', 'Leave', 'Late'],
      datasets: [{
        label: 'Children',
        data: [s.P, s.A, s.L, s.LT],
        backgroundColor: ['#10b981', '#ef4444', '#f59e0b', '#0ea5e9'],
        borderRadius: 10,
        borderSkipped: false,
        maxBarThickness: 58
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { backgroundColor: 'rgba(15,23,42,.9)', padding: 10, cornerRadius: 10 }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: cc.text, font: { size: 11, weight: '600' } } },
        y: { beginAtZero: true, grid: { color: cc.grid }, ticks: { color: cc.text, precision: 0, font: { size: 11 } } }
      }
    }
  });

  /* -------- Pie chart -------- */
  mountChart('chartPie', {
    type: 'doughnut',
    data: {
      labels: ['Present', 'Absent', 'Leave', 'Late'],
      datasets: [{
        data: [s.P, s.A, s.L, s.LT],
        backgroundColor: ['#10b981', '#ef4444', '#f59e0b', '#0ea5e9'],
        borderWidth: 3,
        borderColor: state.settings.theme === 'dark' ? '#121a2b' : '#ffffff',
        hoverOffset: 8
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '64%',
      plugins: {
        legend: { position: 'bottom', labels: { color: cc.text, boxWidth: 10, boxHeight: 10, padding: 12, font: { size: 11, weight: '600' } } }
      }
    }
  });

  /* -------- Trend line -------- */
  const months = monthKeysBack(6).slice().reverse();
  const trendData = months.map(mm => monthStats(mm).pct);
  mountChart('chartTrend', {
    type: 'line',
    data: {
      labels: months.map(prettyMonth),
      datasets: [{
        label: 'Attendance %',
        data: trendData.map(v => Number(v.toFixed(1))),
        borderColor: '#6366f1',
        backgroundColor: (ctx) => {
          const g = ctx.chart.ctx.createLinearGradient(0, 0, 0, 260);
          g.addColorStop(0, 'rgba(99,102,241,.32)');
          g.addColorStop(1, 'rgba(99,102,241,0)');
          return g;
        },
        fill: true,
        tension: .4,
        pointRadius: 4,
        pointBackgroundColor: '#6366f1',
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        borderWidth: 3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(15,23,42,.9)', padding: 10, cornerRadius: 10,
          callbacks: { label: (c) => ' ' + c.parsed.y + '%' }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: cc.text, font: { size: 11, weight: '600' } } },
        y: { beginAtZero: true, max: 100, grid: { color: cc.grid }, ticks: { color: cc.text, callback: v => v + '%', font: { size: 11 } } }
      }
    }
  });

  /* -------- Progress block -------- */
  const pct = s.pct;
  const tone = pct >= 85 ? 'green' : pct >= 70 ? 'amber' : 'red';
  $('#progressBlock').innerHTML = '' +
    '<div class="progress-item">' +
      '<div class="pi-top"><span>Attendance Rate</span><span>' + pct.toFixed(1) + '%</span></div>' +
      '<div class="progress-track"><div class="progress-fill ' + tone + '" style="width:' + pct.toFixed(1) + '%"></div></div>' +
    '</div>' +
    '<div class="progress-item">' +
      '<div class="pi-top"><span>Marked Records</span><span>' + s.marked + ' / ' + s.children + '</span></div>' +
      '<div class="progress-track"><div class="progress-fill" style="width:' + (s.children ? (s.marked / s.children * 100) : 0).toFixed(1) + '%"></div></div>' +
    '</div>' +
    '<div class="progress-item">' +
      '<div class="pi-top"><span>Study Centers</span><span>' + centerCount + '</span></div>' +
      '<div class="progress-track"><div class="progress-fill green" style="width:100%"></div></div>' +
    '</div>';

  /* -------- Recent activity -------- */
  const childMap = {};
  state.children.forEach(c => { childMap[c.ofspId] = c; });
  const acts = Object.keys(state.att).map(k => {
    const parts = k.split('|');
    return Object.assign({ ofspId: parts[0], month: parts[1] }, state.att[k]);
  }).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 10);

  const al = $('#activityList');
  if (!acts.length) {
    al.innerHTML = '<div class="empty-state"><i class="bi bi-inbox"></i><p>No attendance activity yet</p></div>';
  } else {
    al.innerHTML = acts.map(a => {
      const c = childMap[a.ofspId] || { childName: 'Unknown', studyCenter: '-' };
      const meta = STATUS_META[a.status] || { label: a.status, color: '#64748b' };
      return '' +
        '<div class="activity-item">' +
          '<div class="a-avatar">' + esc(initials(c.childName)) + '</div>' +
          '<div class="a-body">' +
            '<div class="a-name">' + esc(c.childName) + '</div>' +
            '<div class="a-meta">' + esc(c.studyCenter) + ' • ' + esc(prettyMonth(a.month)) + '</div>' +
          '</div>' +
          '<span class="badge-status ' + esc(a.status) + '">' + esc(meta.label) + '</span>' +
          '<span class="a-time">' + esc(fmtTime(a.updatedAt)) + '</span>' +
        '</div>';
    }).join('');
  }
}

/* ---------------------------------------------------------
   ATTENDANCE VIEW
--------------------------------------------------------- */
function currentFilterMonth() { return state.filters.month || defaultMonth(); }

function filteredChildren() {
  const m = currentFilterMonth();
  const q = (state.filters.search || '').trim().toLowerCase();
  const list = state.children.filter(c => {
    if (state.filters.center !== 'All' && c.studyCenter !== state.filters.center) return false;
    if (state.filters.gender !== 'All' && c.gender !== state.filters.gender) return false;
    if (state.filters.cls !== 'All' && c.schoolClass !== state.filters.cls) return false;
    if (q && !(String(c.childName).toLowerCase().indexOf(q) >= 0 || String(c.ofspId).toLowerCase().indexOf(q) >= 0)) return false;
    if (state.filters.status !== 'All') {
      const rec = state.att[key(c.ofspId, m)];
      const st = rec ? rec.status : 'N';
      if (st !== state.filters.status) return false;
    }
    return true;
  });
  const sk = state.sort.key, dir = state.sort.dir;
  list.sort((a, b) => {
    let va, vb;
    if (sk === 'status') {
      va = (state.att[key(a.ofspId, m)] || {}).status || 'Z';
      vb = (state.att[key(b.ofspId, m)] || {}).status || 'Z';
    } else {
      va = String(a[sk] || ''); vb = String(b[sk] || '');
    }
    return va.localeCompare(vb) * dir;
  });
  return list.map(c => Object.assign({}, c, {
    status: (state.att[key(c.ofspId, m)] || {}).status || ''
  }));
}

function statusBadge(status) {
  if (!status) return '<span class="badge-status N">Not Marked</span>';
  const meta = STATUS_META[status] || { label: status };
  return '<span class="badge-status ' + esc(status) + '">' + esc(meta.label) + '</span>';
}

function quickButtons(id, status, compact) {
  const cls = compact ? 'mini-btn' : 'qa-btn';
  return ['P', 'A', 'L', 'LT'].map(s => {
    const meta = STATUS_META[s];
    return '<button class="' + cls + (status === s ? ' active' : '') + '" data-mark="' + s + '" data-id="' + esc(id) + '">' +
      '<i class="bi ' + meta.icon + '"></i>' + (compact ? s : '<span>' + meta.label + '</span>') +
    '</button>';
  }).join('');
}

function renderAttendance() {
  const m = currentFilterMonth();
  const list = filteredChildren();
  const fm = $('#fMonth');
  if (fm) fm.value = m;

  $('#resultCount').textContent = 'Showing ' + list.length + ' of ' + state.children.length + ' children • ' + prettyMonth(m);

  /* -------- Mobile cards -------- */
  const cards = $('#childCards');
  if (!list.length) {
    cards.innerHTML = '<div class="empty-state"><i class="bi bi-search"></i><p>No children match your filters</p></div>';
  } else {
    cards.innerHTML = list.map(c => '' +
      '<div class="child-card">' +
        '<div class="cc-head">' +
          '<div class="avatar">' + esc(initials(c.childName)) + '</div>' +
          '<div>' +
            '<div class="cc-name">' + esc(c.childName) + '</div>' +
            '<div class="cc-id">' + esc(c.ofspId) + '</div>' +
          '</div>' +
          statusBadge(c.status) +
        '</div>' +
        '<div class="cc-meta">' +
          '<span><i class="bi bi-geo-alt-fill"></i>' + esc(c.studyCenter) + '</span>' +
          '<span><i class="bi bi-mortarboard-fill"></i>' + esc(c.schoolClass) + '</span>' +
          '<span><i class="bi bi-person-fill"></i>' + esc(c.gender) + '</span>' +
        '</div>' +
        '<div class="quick-actions">' + quickButtons(c.ofspId, c.status, false) + '</div>' +
      '</div>'
    ).join('');
  }

  /* -------- Desktop table -------- */
  const tb = $('#attendanceTbody');
  if (!list.length) {
    tb.innerHTML = '<tr><td colspan="7"><div class="empty-state"><i class="bi bi-search"></i><p>No children match your filters</p></div></td></tr>';
  } else {
    tb.innerHTML = list.map(c => '' +
      '<tr>' +
        '<td><div class="t-cell"><div class="t-avatar">' + esc(initials(c.childName)) + '</div>' +
          '<div><div class="t-name">' + esc(c.childName) + '</div><div class="t-id">' + esc(c.gender) + '</div></div></div></td>' +
        '<td><span class="t-id">' + esc(c.ofspId) + '</span></td>' +
        '<td>' + esc(c.studyCenter) + '</td>' +
        '<td>' + esc(c.schoolClass) + '</td>' +
        '<td>' + esc(c.gender) + '</td>' +
        '<td>' + statusBadge(c.status) + '</td>' +
        '<td class="text-end"><div class="mini-actions">' + quickButtons(c.ofspId, c.status, true) + '</div></td>' +
      '</tr>'
    ).join('');
  }
}

/* ---------------------------------------------------------
   MARK ATTENDANCE
--------------------------------------------------------- */
function markAttendance(id, status, month) {
  if (!id || !status) { toast('Invalid attendance data', 'error'); return; }
  if (!STATUS_META[status]) { toast('Invalid status', 'error'); return; }
  const child = state.children.find(c => c.ofspId === id);
  if (!child) { toast('Child not found', 'error'); return; }

  const m = month || currentFilterMonth();
  state.att[key(id, m)] = { status: status, updatedAt: new Date().toISOString() };
  saveState();
  pushQueue({ ofspId: id, month: m, status: status });

  toast(child.childName + ' marked ' + STATUS_META[status].label, 'success');

  if (state.view === 'attendance') renderAttendance();
  if (state.view === 'dashboard') renderDashboard();
  if (state.view === 'analytics') renderAnalytics();

  flushQueue();
}

function markAllPresent() {
  const m = currentFilterMonth();
  const list = filteredChildren();
  if (!list.length) { toast('Nothing to mark', 'info'); return; }
  list.forEach(c => {
    state.att[key(c.ofspId, m)] = { status: 'P', updatedAt: new Date().toISOString() };
    pushQueue({ ofspId: c.ofspId, month: m, status: 'P' });
  });
  saveState();
  toast(list.length + ' children marked Present', 'success');
  renderAttendance();
  flushQueue();
}

/* ---------------------------------------------------------
   CHILDREN VIEW
--------------------------------------------------------- */
function renderChildren() {
  const q = ($('#childSearch') ? $('#childSearch').value : '').trim().toLowerCase();
  const months = monthKeysBack(3);
  const list = state.children.filter(c =>
    !q || String(c.childName).toLowerCase().indexOf(q) >= 0 || String(c.ofspId).toLowerCase().indexOf(q) >= 0
  );

  const grid = $('#childrenGrid');
  if (!list.length) {
    grid.innerHTML = '<div class="empty-state"><i class="bi bi-people"></i><p>No children found</p></div>';
    return;
  }

  grid.innerHTML = list.map(c => {
    const st = childStats(c, months);
    const tone = st.pct >= 85 ? 'green' : st.pct >= 70 ? 'amber' : 'red';
    return '' +
      '<div class="child-card" data-profile="' + esc(c.ofspId) + '" style="cursor:pointer">' +
        '<div class="cc-head">' +
          '<div class="avatar">' + esc(initials(c.childName)) + '</div>' +
          '<div>' +
            '<div class="cc-name">' + esc(c.childName) + '</div>' +
            '<div class="cc-id">' + esc(c.ofspId) + '</div>' +
          '</div>' +
          '<span class="badge-status ' + (st.pct >= 70 ? 'P' : 'A') + '">' + st.pct.toFixed(0) + '%</span>' +
        '</div>' +
        '<div class="cc-meta">' +
          '<span><i class="bi bi-geo-alt-fill"></i>' + esc(c.studyCenter) + '</span>' +
          '<span><i class="bi bi-mortarboard-fill"></i>' + esc(c.schoolClass) + '</span>' +
          '<span><i class="bi bi-person-fill"></i>' + esc(c.gender) + '</span>' +
        '</div>' +
        '<div class="progress-item">' +
          '<div class="pi-top"><span>Last 3 months</span><span>' + st.present + '/' + st.marked + '</span></div>' +
          '<div class="progress-track"><div class="progress-fill ' + tone + '" style="width:' + st.pct.toFixed(1) + '%"></div></div>' +
        '</div>' +
      '</div>';
  }).join('');
}

/* ---------------------------------------------------------
   CHILD PROFILE MODAL
--------------------------------------------------------- */
function openChildProfile(ofspId) {
  const c = state.children.find(x => x.ofspId === ofspId);
  if (!c) return;

  const months = monthKeysBack(3);
  const st = childStats(c, months);
  const tone = st.pct >= 85 ? 'green' : st.pct >= 70 ? 'amber' : 'red';

  const historyRows = months.map(m => {
    const rec = state.att[key(c.ofspId, m)];
    return '<tr><td>' + esc(prettyMonth(m)) + '</td><td>' + statusBadge(rec ? rec.status : '') + '</td></tr>';
  }).join('');

  $('#childModalBody').innerHTML = '' +
    '<div class="profile-header">' +
      '<div class="profile-avatar">' + esc(initials(c.childName)) + '</div>' +
      '<div>' +
        '<h4 class="profile-name">' + esc(c.childName) + '</h4>' +
        '<div class="profile-id">' + esc(c.ofspId) + '</div>' +
      '</div>' +
    '</div>' +

    '<div class="info-grid">' +
      '<div class="info-item"><div class="i-label">Study Center</div><div class="i-value">' + esc(c.studyCenter) + '</div></div>' +
      '<div class="info-item"><div class="i-label">School Class</div><div class="i-value">' + esc(c.schoolClass) + '</div></div>' +
      '<div class="info-item"><div class="i-label">Gender</div><div class="i-value">' + esc(c.gender) + '</div></div>' +
      '<div class="info-item"><div class="i-label">Date of Birth</div><div class="i-value">' + esc(c.dob) + '</div></div>' +
      '<div class="info-item"><div class="i-label">Father Name</div><div class="i-value">' + esc(c.fatherName) + '</div></div>' +
      '<div class="info-item"><div class="i-label">Mother CNIC</div><div class="i-value">' + esc(c.motherCnic) + '</div></div>' +
    '</div>' +

    '<div class="progress-item mb-3">' +
      '<div class="pi-top"><span>Attendance (last 3 months)</span><span>' + st.pct.toFixed(1) + '%</span></div>' +
      '<div class="progress-track"><div class="progress-fill ' + tone + '" style="width:' + st.pct.toFixed(1) + '%"></div></div>' +
    '</div>' +

    '<div class="panel-head"><h3>Last 3 Months Attendance</h3></div>' +
    '<table class="history-table"><thead><tr><th>Month</th><th>Status</th></tr></thead><tbody>' + historyRows + '</tbody></table>';

  const modal = bootstrap.Modal.getOrCreateInstance($('#childModal'));
  modal.show();
}

/* ---------------------------------------------------------
   REPORTS
--------------------------------------------------------- */
function buildReport(type, month) {
  const months3 = monthKeysBack(3);
  const ms = monthStats(month);
  const overall = {
    title: 'Monthly Attendance Report — ' + prettyMonth(month),
    columns: ['Status', 'Count', 'Percentage'],
    rows: [
      ['Present', ms.P, pctOf(ms.P, ms.total)],
      ['Absent', ms.A, pctOf(ms.A, ms.total)],
      ['Leave', ms.L, pctOf(ms.L, ms.total)],
      ['Late', ms.LT, pctOf(ms.LT, ms.total)],
      ['Total Marked', ms.total, '100%'],
      ['Attendance %', ms.pct.toFixed(1) + '%', '—']
    ],
    summary: [
      { label: 'Total Children', value: ms.children },
      { label: 'Marked', value: ms.marked },
      { label: 'Attendance %', value: ms.pct.toFixed(1) + '%' }
    ]
  };

  if (type === 'monthly') return overall;

  if (type === 'center' || type === 'class' || type === 'gender') {
    const field = type === 'center' ? 'studyCenter' : type === 'class' ? 'schoolClass' : 'gender';
    const groups = {};
    state.children.forEach(c => {
      const g = c[field] || 'Unknown';
      if (!groups[g]) groups[g] = { P: 0, A: 0, L: 0, LT: 0, total: 0 };
      const rec = state.att[key(c.ofspId, month)];
      if (!rec || !rec.status) return;
      groups[g][rec.status] = (groups[g][rec.status] || 0) + 1;
      groups[g].total++;
    });
    const rows = Object.keys(groups).sort().map(g => {
      const d = groups[g];
      const pct = d.total ? ((d.P + d.LT) / d.total * 100).toFixed(1) + '%' : '—';
      return [g, d.P, d.A, d.L, d.LT, d.total, pct];
    });
    return {
      title: (type === 'center' ? 'Study Center Report' : type === 'class' ? 'Class Report' : 'Gender Report') + ' — ' + prettyMonth(month),
      columns: [type === 'center' ? 'Study Center' : type === 'class' ? 'Class' : 'Gender', 'Present', 'Absent', 'Leave', 'Late', 'Total', 'Attendance %'],
      rows: rows,
      summary: overall.summary
    };
  }

  if (type === 'low' || type === 'top') {
    const threshold = Number(state.settings.minAttendance) || 75;
    const data = state.children.map(c => {
      const st = childStats(c, months3);
      return { c: c, pct: st.pct, present: st.present, marked: st.marked };
    }).filter(x => x.marked > 0);

    data.sort((a, b) => type === 'low' ? a.pct - b.pct : b.pct - a.pct);
    const filtered = type === 'low' ? data.filter(x => x.pct < threshold) : data.slice(0, 15);

    return {
      title: (type === 'low' ? 'Low Attendance Report (< ' + threshold + '%)' : 'Top Attendance Report') + ' — Last 3 Months',
      columns: ['#', 'Child Name', 'OFSP-ID', 'Study Center', 'Class', 'Present', 'Marked', 'Attendance %'],
      rows: filtered.map((x, i) => [i + 1, x.c.childName, x.c.ofspId, x.c.studyCenter, x.c.schoolClass, x.present, x.marked, x.pct.toFixed(1) + '%']),
      summary: [
        { label: 'Children Listed', value: filtered.length },
        { label: 'Threshold', value: threshold + '%' }
      ]
    };
  }

  if (type === 'last3') {
    const rows = state.children.map(c => {
      const st = childStats(c, months3);
      const cells = st.rows.map(r => r.status || '-');
      return [c.childName, c.ofspId, c.studyCenter].concat(cells).concat([st.pct.toFixed(1) + '%']);
    });
    return {
      title: 'Last 3 Months Attendance Report',
      columns: ['Child Name', 'OFSP-ID', 'Study Center'].concat(months3.map(prettyMonth)).concat(['Attendance %']),
      rows: rows,
      summary: [
        { label: 'Children', value: state.children.length },
        { label: 'Months', value: months3.map(prettyMonth).join(', ') }
      ]
    };
  }

  return overall;
}

function pctOf(v, total) {
  if (!total) return '—';
  return ((v / total) * 100).toFixed(1) + '%';
}

function renderReport() {
  const month = state.reportMonth || defaultMonth();
  state.reportMonth = month;
  const rm = $('#reportMonth');
  if (rm) rm.value = month;

  const report = buildReport(state.reportType, month);
  state.reportData = report;

  const summaryHtml = (report.summary || []).map(s =>
    '<div class="rs-item"><div class="rs-label">' + esc(s.label) + '</div><div class="rs-value">' + esc(s.value) + '</div></div>'
  ).join('');

  const head = report.columns.map(c => '<th>' + esc(c) + '</th>').join('');
  const body = report.rows.length
    ? report.rows.map(r => '<tr>' + r.map(cell => '<td>' + esc(cell) + '</td>').join('') + '</tr>').join('')
    : '<tr><td colspan="' + report.columns.length + '"><div class="empty-state"><i class="bi bi-inbox"></i><p>No data available</p></div></td></tr>';

  $('#reportOutput').innerHTML = '' +
    '<div class="card-panel">' +
      '<div class="panel-head"><h3>' + esc(report.title) + '</h3><span class="panel-sub">' + report.rows.length + ' rows</span></div>' +
      (summaryHtml ? '<div class="report-summary">' + summaryHtml + '</div>' : '') +
      '<div class="table-responsive"><table class="table align-middle mb-0"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>' +
    '</div>';
}

/* ---------------------------------------------------------
   ANALYTICS
--------------------------------------------------------- */
function renderAnalytics() {
  const month = state.analyticsMonth || defaultMonth();
  state.analyticsMonth = month;
  const am = $('#analyticsMonth');
  if (am) am.value = month;

  const cc = chartColors();

  /* Center performance */
  const centerData = CENTERS.map(cn => {
    const kids = state.children.filter(c => c.studyCenter === cn);
    if (!kids.length) return { name: cn, pct: 0 };
    let present = 0, total = 0;
    kids.forEach(c => {
      const rec = state.att[key(c.ofspId, month)];
      if (!rec || !rec.status) return;
      total++;
      if (rec.status === 'P' || rec.status === 'LT') present++;
    });
    return { name: cn, pct: total ? (present / total) * 100 : 0 };
  });

  mountChart('chartCenter', {
    type: 'bar',
    data: {
      labels: centerData.map(d => d.name),
      datasets: [{
        label: 'Attendance %',
        data: centerData.map(d => Number(d.pct.toFixed(1))),
        backgroundColor: ['#6366f1', '#10b981', '#f59e0b', '#0ea5e9'],
        borderRadius: 10,
        borderSkipped: false,
        maxBarThickness: 56
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: cc.text, font: { size: 10, weight: '600' } } },
        y: { beginAtZero: true, max: 100, grid: { color: cc.grid }, ticks: { color: cc.text, callback: v => v + '%', font: { size: 10 } } }
      }
    }
  });

  /* Gender split */
  const boys = state.children.filter(c => c.gender === 'Boy').length;
  const girls = state.children.filter(c => c.gender === 'Girl').length;
  mountChart('chartGender', {
    type: 'doughnut',
    data: {
      labels: ['Boys', 'Girls'],
      datasets: [{
        data: [boys, girls],
        backgroundColor: ['#6366f1', '#ec4899'],
        borderWidth: 3,
        borderColor: state.settings.theme === 'dark' ? '#121a2b' : '#fff',
        hoverOffset: 8
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '62%',
      plugins: { legend: { position: 'bottom', labels: { color: cc.text, boxWidth: 10, boxHeight: 10, padding: 12, font: { size: 11, weight: '600' } } } }
    }
  });

  /* Class-wise */
  const classData = CLASSES.map(cl => {
    const kids = state.children.filter(c => c.schoolClass === cl);
    let present = 0, total = 0;
    kids.forEach(c => {
      const rec = state.att[key(c.ofspId, month)];
      if (!rec || !rec.status) return;
      total++;
      if (rec.status === 'P' || rec.status === 'LT') present++;
    });
    return { name: cl, pct: total ? (present / total) * 100 : 0 };
  });

  mountChart('chartClass', {
    type: 'bar',
    data: {
      labels: classData.map(d => d.name),
      datasets: [{
        label: 'Attendance %',
        data: classData.map(d => Number(d.pct.toFixed(1))),
        backgroundColor: 'rgba(139,92,246,.85)',
        borderRadius: 10,
        borderSkipped: false,
        maxBarThickness: 44
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: cc.text, font: { size: 9, weight: '600' } } },
        y: { beginAtZero: true, max: 100, grid: { color: cc.grid }, ticks: { color: cc.text, callback: v => v + '%', font: { size: 10 } } }
      }
    }
  });

  /* Status distribution */
  const ms = monthStats(month);
  mountChart('chartStatus', {
    type: 'polarArea',
    data: {
      labels: ['Present', 'Absent', 'Leave', 'Late'],
      datasets: [{
        data: [ms.P, ms.A, ms.L, ms.LT],
        backgroundColor: ['rgba(16,185,129,.8)', 'rgba(239,68,68,.8)', 'rgba(245,158,11,.8)', 'rgba(14,165,233,.8)'],
        borderWidth: 0
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: cc.text, boxWidth: 10, boxHeight: 10, padding: 10, font: { size: 10, weight: '600' } } } },
      scales: { r: { grid: { color: cc.grid }, ticks: { display: false } } }
    }
  });
}

/* ---------------------------------------------------------
   SETTINGS
--------------------------------------------------------- */
function renderSettings() {
  $('#apiUrlInput').value = state.settings.apiUrl || '';
  $('#minAttInput').value = state.settings.minAttendance;
  $('#swDark').checked = state.settings.theme === 'dark';
}

/* ---------------------------------------------------------
   EXPORTS
--------------------------------------------------------- */
function exportExcel() {
  const r = state.reportData;
  if (!r) { toast('Generate a report first', 'info'); return; }
  try {
    const data = [r.columns].concat(r.rows);
    const ws = XLSX.utils.aoa_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    XLSX.writeFile(wb, 'OFSP-' + state.reportType + '-report.xlsx');
    toast('Excel exported', 'success');
  } catch (e) { toast('Excel export failed', 'error'); }
}

function exportPDF() {
  const r = state.reportData;
  if (!r) { toast('Generate a report first', 'info'); return; }
  try {
    const jsPDFCtor = window.jspdf.jsPDF;
    const doc = new jsPDFCtor({ orientation: 'landscape' });
    doc.setFontSize(15);
    doc.text('OFSP Attendance Management System', 14, 14);
    doc.setFontSize(10);
    doc.setTextColor(120);
    doc.text(r.title, 14, 21);
    doc.text('Generated: ' + new Date().toLocaleString(), 14, 26);

    doc.autoTable({
      head: [r.columns],
      body: r.rows.map(row => row.map(c => String(c))),
      startY: 32,
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [99, 102, 241], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [246, 247, 252] },
      margin: { left: 14, right: 14 }
    });

    doc.save('OFSP-' + state.reportType + '-report.pdf');
    toast('PDF exported', 'success');
  } catch (e) { toast('PDF export failed', 'error'); }
}

function printReport() {
  const r = state.reportData;
  if (!r) { toast('Generate a report first', 'info'); return; }
  const w = window.open('', '_blank');
  if (!w) { toast('Popup blocked', 'error'); return; }
  const head = r.columns.map(c => '<th>' + esc(c) + '</th>').join('');
  const body = r.rows.map(row => '<tr>' + row.map(c => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('');
  w.document.write(
    '<!DOCTYPE html><html><head><title>' + esc(r.title) + '</title><style>' +
    'body{font-family:Arial,Helvetica,sans-serif;padding:24px;color:#111}' +
    'h1{font-size:18px;margin:0 0 4px}h2{font-size:13px;color:#666;font-weight:500;margin:0 0 16px}' +
    'table{width:100%;border-collapse:collapse;font-size:11px}' +
    'th,td{border:1px solid #ddd;padding:6px 8px;text-align:left}' +
    'th{background:#6366f1;color:#fff;font-weight:700}' +
    'tr:nth-child(even) td{background:#f7f8fc}' +
    '</style></head><body>' +
    '<h1>OFSP Attendance Management System</h1>' +
    '<h2>' + esc(r.title) + ' — Generated ' + new Date().toLocaleString() + '</h2>' +
    '<table><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table>' +
    '<script>window.onload=function(){window.print();}<\/script>' +
    '</body></html>'
  );
  w.document.close();
}

/* ---------------------------------------------------------
   TOASTS & LOADER
--------------------------------------------------------- */
function toast(msg, type) {
  type = type || 'info';
  const icons = { success: 'bi-check-circle-fill', error: 'bi-exclamation-triangle-fill', info: 'bi-info-circle-fill' };
  const el = document.createElement('div');
  el.className = 'toast-msg ' + type;
  el.innerHTML = '<i class="bi ' + (icons[type] || icons.info) + '"></i><span>' + esc(msg) + '</span>';
  $('#toastStack').appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .3s, transform .3s';
    el.style.opacity = '0';
    el.style.transform = 'translateX(30px)';
    setTimeout(() => el.remove(), 320);
  }, 2600);
}
function showLoader(on) {
  const el = $('#loadingOverlay');
  if (el) el.classList.toggle('show', !!on);
}

/* ---------------------------------------------------------
   SELECT BUILDERS
--------------------------------------------------------- */
function fillMonthSelect(sel, selected) {
  if (!sel) return;
  const months = monthKeysBack(18);
  sel.innerHTML = months.map(m =>
    '<option value="' + esc(m) + '"' + (m === selected ? ' selected' : '') + '>' + esc(prettyMonth(m)) + '</option>'
  ).join('');
}

function buildAllSelects() {
  const months = monthKeysBack(18);
  const def = defaultMonth();

  ['dashMonth', 'fMonth', 'reportMonth', 'analyticsMonth'].forEach(id => {
    fillMonthSelect($('#' + id), def);
  });

  $('#fCenter').innerHTML = '<option value="All">All Centers</option>' +
    CENTERS.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');

  $('#fGender').innerHTML = '<option value="All">All Genders</option>' +
    GENDERS.map(g => '<option value="' + esc(g) + '">' + esc(g) + '</option>').join('');

  $('#fClass').innerHTML = '<option value="All">All Classes</option>' +
    CLASSES.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');

  $('#fStatus').innerHTML =
    '<option value="All">All Statuses</option>' +
    '<option value="P">Present</option>' +
    '<option value="A">Absent</option>' +
    '<option value="L">Leave</option>' +
    '<option value="LT">Late</option>' +
    '<option value="N">Not Marked</option>';
}

/* ---------------------------------------------------------
   DEFAULT MONTH
--------------------------------------------------------- */
function defaultMonth() {
  const months = Object.keys(state.att).map(k => k.split('|')[1]).filter(Boolean);
  if (!months.length) return monthKeysBack(1)[0];
  const uniq = Array.from(new Set(months));
  const order = monthOrder();
  uniq.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return uniq[uniq.length - 1] || monthKeysBack(1)[0];
}

/* ---------------------------------------------------------
   VIEW ROUTER
--------------------------------------------------------- */
const TITLES = {
  dashboard: 'Dashboard',
  attendance: 'Attendance',
  children: 'Children',
  reports: 'Reports',
  analytics: 'Analytics',
  settings: 'Settings'
};

function renderView(v) {
  state.view = v;
  $$('.view').forEach(x => x.classList.toggle('active', x.id === 'view-' + v));
  $$('.nav-item').forEach(x => x.classList.toggle('active', x.dataset.view === v));
  const t = $('#pageTitle');
  if (t) t.textContent = TITLES[v] || 'Dashboard';
  closeSidebar();

  if (v === 'dashboard') renderDashboard();
  else if (v === 'attendance') renderAttendance();
  else if (v === 'children') renderChildren();
  else if (v === 'reports') renderReport();
  else if (v === 'analytics') renderAnalytics();
  else if (v === 'settings') renderSettings();
}

function openSidebar() {
  $('#sidebar').classList.add('open');
  $('#sidebarBackdrop').classList.add('show');
}
function closeSidebar() {
  $('#sidebar').classList.remove('open');
  $('#sidebarBackdrop').classList.remove('show');
}

/* ---------------------------------------------------------
   EVENT BINDINGS
--------------------------------------------------------- */
function bindEvents() {

  /* nav */
  $('#navMenu').addEventListener('click', e => {
    const btn = e.target.closest('.nav-item');
    if (btn) renderView(btn.dataset.view);
  });
  $('#btnMenu').addEventListener('click', openSidebar);
  $('#sidebarBackdrop').addEventListener('click', closeSidebar);

  /* theme */
  $('#btnTheme').addEventListener('click', toggleTheme);

  /* dashboard */
  $('#dashMonth').addEventListener('change', e => {
    state.dashMonth = e.target.value;
    renderDashboard();
  });
  $('#btnDashSync').addEventListener('click', doSync);
  $('#btnSidebarSync').addEventListener('click', doSync);

  /* filters */
  ['fMonth', 'fCenter', 'fGender', 'fClass', 'fStatus'].forEach(id => {
    $('#' + id).addEventListener('change', e => {
      const map = { fMonth: 'month', fCenter: 'center', fGender: 'gender', fClass: 'cls', fStatus: 'status' };
      state.filters[map[id]] = e.target.value;
      renderAttendance();
    });
  });
  $('#fSearch').addEventListener('input', debounce(e => {
    state.filters.search = e.target.value;
    renderAttendance();
  }, 220));
  $('#btnResetFilters').addEventListener('click', () => {
    state.filters = { month: currentFilterMonth(), center: 'All', gender: 'All', cls: 'All', status: 'All', search: '' };
    $('#fCenter').value = 'All';
    $('#fGender').value = 'All';
    $('#fClass').value = 'All';
    $('#fStatus').value = 'All';
    $('#fSearch').value = '';
    renderAttendance();
    toast('Filters reset', 'info');
  });
  $('#btnMarkAllPresent').addEventListener('click', markAllPresent);

  /* attendance marking (delegation) */
  document.addEventListener('click', e => {
    const markBtn = e.target.closest('[data-mark]');
    if (markBtn) {
      e.preventDefault();
      markAttendance(markBtn.dataset.id, markBtn.dataset.mark, currentFilterMonth());
      return;
    }
    const profile = e.target.closest('[data-profile]');
    if (profile) {
      openChildProfile(profile.dataset.profile);
    }
  });

  /* table sorting */
  $('#attendanceTable').addEventListener('click', e => {
    const th = e.target.closest('th[data-sort]');
    if (!th) return;
    const k = th.dataset.sort;
    if (state.sort.key === k) state.sort.dir *= -1;
    else { state.sort.key = k; state.sort.dir = 1; }
    renderAttendance();
  });

  /* children search */
  $('#childSearch').addEventListener('input', debounce(() => renderChildren(), 200));

  /* reports */
  $('#reportTabs').addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    $$('#reportTabs .chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    state.reportType = chip.dataset.report;
    renderReport();
  });
  $('#reportMonth').addEventListener('change', e => {
    state.reportMonth = e.target.value;
    renderReport();
  });
  $('#analyticsMonth').addEventListener('change', e => {
    state.analyticsMonth = e.target.value;
    renderAnalytics();
  });
  $('#btnExportExcel').addEventListener('click', exportExcel);
  $('#btnExportPdf').addEventListener('click', exportPDF);
  $('#btnPrint').addEventListener('click', printReport);

  /* settings */
  $('#btnSaveApi').addEventListener('click', () => {
    state.settings.apiUrl = $('#apiUrlInput').value.trim();
    saveSettings();
    toast(state.settings.apiUrl ? 'API URL saved' : 'API URL cleared', 'success');
    if (state.settings.apiUrl) doSync();
  });
  $('#btnTestApi').addEventListener('click', async () => {
    const url = $('#apiUrlInput').value.trim();
    if (!url) { toast('Enter an API URL first', 'error'); return; }
    showLoader(true);
    try {
      const res = await fetch(url + '?action=ping', { redirect: 'follow' });
      const json = await res.json();
      toast(json && json.ok ? 'Connection successful' : 'Connection failed', json && json.ok ? 'success' : 'error');
    } catch (err) {
      toast('Connection failed: ' + err.message, 'error');
    } finally { showLoader(false); }
  });
  $('#swDark').addEventListener('change', e => {
    state.settings.theme = e.target.checked ? 'dark' : 'light';
    saveSettings();
    applyTheme();
    refreshChartsTheme();
  });
  $('#minAttInput').addEventListener('change', e => {
    state.settings.minAttendance = Math.max(0, Math.min(100, Number(e.target.value) || 75));
    saveSettings();
    toast('Threshold updated', 'success');
  });
  $('#btnForceSync').addEventListener('click', doSync);
  $('#btnResetDemo').addEventListener('click', () => {
    if (!confirm('Reload sample data? Local changes will be replaced.')) return;
    state.children = seedChildren();
    state.att = seedAttendance(state.children);
    saveState();
    setQueue([]);
    buildAllSelects();
    renderView(state.view);
    toast('Sample data reloaded', 'success');
  });
  $('#btnClearCache').addEventListener('click', () => {
    if (!confirm('Clear all local data and cache?')) return;
    localStorage.removeItem(CONFIG.LS_DATA);
    localStorage.removeItem(CONFIG.LS_QUEUE);
    if ('caches' in window) {
      caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))));
    }
    location.reload();
  });
  $('#btnInstall').addEventListener('click', triggerInstall);
  $('#btnInstall2').addEventListener('click', triggerInstall);
  $('#btnUpdateApp').addEventListener('click', () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then(reg => {
        if (reg) reg.update();
        toast('Checking for updates…', 'info');
      });
    }
  });

  /* online / offline */
  window.addEventListener('online', () => {
    updateSyncBadge();
    toast('Back online — syncing…', 'success');
    flushQueue();
  });
  window.addEventListener('offline', () => {
    updateSyncBadge();
    toast('You are offline. Changes saved locally.', 'info');
  });

  /* PWA install */
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    state.deferredPrompt = e;
    const b1 = $('#btnInstall'), b2 = $('#btnInstall2');
    if (b1) b1.style.display = 'grid';
    if (b2) b2.style.display = 'inline-block';
  });
  window.addEventListener('appinstalled', () => {
    state.deferredPrompt = null;
    const b1 = $('#btnInstall');
    if (b1) b1.style.display = 'none';
    toast('App installed successfully', 'success');
  });
}

function debounce(fn, ms) {
  let t;
  return function () {
    const args = arguments, ctx = this;
    clearTimeout(t);
    t = setTimeout(() => fn.apply(ctx, args), ms);
  };
}

function triggerInstall() {
  if (!state.deferredPrompt) {
    toast('Install not available. Use browser menu → Add to Home Screen.', 'info');
    return;
  }
  state.deferredPrompt.prompt();
  state.deferredPrompt.userChoice.then(() => { state.deferredPrompt = null; });
}

/* ---------------------------------------------------------
   SYNC
--------------------------------------------------------- */
async function doSync() {
  if (!apiConfigured()) {
    toast('No backend configured. Add your Apps Script URL in Settings.', 'info');
    return;
  }
  showLoader(true);
  try {
    await flushQueue();
    const res = await apiGet('getAttendance');
    if (res && res.ok && Array.isArray(res.data)) {
      res.data.forEach(row => {
        if (!row.ofspId || !row.month || !row.status) return;
        state.att[key(row.ofspId, row.month)] = { status: row.status, updatedAt: row.updatedAt || new Date().toISOString() };
      });
      saveState();
      toast('Data synced from Google Sheets', 'success');
      renderView(state.view);
    } else {
      toast('Sync returned no data', 'info');
    }
  } catch (e) {
    toast('Sync failed: ' + e.message, 'error');
  } finally {
    showLoader(false);
    updateSyncBadge();
  }
}

/* ---------------------------------------------------------
   SERVICE WORKER
--------------------------------------------------------- */
function registerSW() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('service-worker.js')
        .catch(err => console.warn('SW registration failed', err));
    });
  }
}

/* ---------------------------------------------------------
   INIT
--------------------------------------------------------- */
function init() {
  loadSettings();
  applyTheme();

  if (!loadState()) {
    state.children = seedChildren();
    state.att = seedAttendance(state.children);
    saveState();
  }

  const def = defaultMonth();
  state.dashMonth = def;
  state.analyticsMonth = def;
  state.reportMonth = def;
  state.filters.month = def;

  buildAllSelects();
  bindEvents();
  renderView('dashboard');
  updateSyncBadge();
  registerSW();

  const pd = $('#pageDate');
  if (pd) pd.textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  if (apiConfigured() && navigator.onLine) {
    setTimeout(() => { flushQueue(); }, 1200);
  }
}

document.addEventListener('DOMContentLoaded', init);