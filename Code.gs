/*************************************************************
 * OFSP ATTENDANCE MANAGEMENT SYSTEM — Google Apps Script Backend
 * Deploy: Deploy → New deployment → Web app
 *         Execute as: Me
 *         Who has access: Anyone
 *************************************************************/

var SHEET_NAME = 'Attendance';
var HEADERS = [
  'OFSP-ID', 'Child-Name', 'Study Center', 'Month', 'Attendance',
  'Gender', 'DoB', 'School Class', 'Father Name', 'Mother CNIC'
];
var VALID_STATUS = ['P', 'A', 'L', 'LT'];
var MONTH_RE = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-\d{4}$/;

/* ============================================================
   UTILITIES
   ============================================================ */
function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sh.getRange(1, 1, 1, HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#6366f1')
      .setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.setColumnWidth(1, 210);
    sh.setColumnWidth(2, 160);
    sh.setColumnWidth(3, 150);
    sh.setColumnWidth(4, 100);
    sh.setColumnWidth(5, 100);
  }
  return sh;
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ok_(data) {
  return json_({ ok: true, data: data === undefined ? null : data, ts: new Date().toISOString() });
}

function err_(msg) {
  return json_({ ok: false, error: String(msg || 'Unknown error'), ts: new Date().toISOString() });
}

function readAll_() {
  var sh = getSheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  var values = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    if (!r[0] && !r[1]) continue;
    out.push({
      row: i + 2,
      ofspId: String(r[0] || '').trim(),
      childName: String(r[1] || '').trim(),
      studyCenter: String(r[2] || '').trim(),
      month: String(r[3] || '').trim(),
      status: String(r[4] || '').trim().toUpperCase(),
      gender: String(r[5] || '').trim(),
      dob: r[6] instanceof Date ? Utilities.formatDate(r[6], Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(r[6] || '').trim(),
      schoolClass: String(r[7] || '').trim(),
      fatherName: String(r[8] || '').trim(),
      motherCnic: String(r[9] || '').trim()
    });
  }
  return out;
}

function normalizeStatus_(s) {
  var v = String(s || '').trim().toUpperCase();
  return VALID_STATUS.indexOf(v) >= 0 ? v : '';
}

/* ============================================================
   doGet
   ============================================================ */
function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) || 'ping';
    var month = (e && e.parameter && e.parameter.month) || '';

    switch (action) {
      case 'ping':          return ok_({ status: 'alive', sheet: SHEET_NAME });
      case 'getChildren':   return ok_(getChildren());
      case 'getAttendance': return ok_(getAttendance(month));
      case 'getReports':    return ok_(getReports(month));
      case 'getDashboard':  return ok_(getDashboard(month));
      default:              return err_('Unknown action: ' + action);
    }
  } catch (ex) {
    return err_(ex.message);
  }
}

/* ============================================================
   doPost
   ============================================================ */
function doPost(e) {
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      try { body = JSON.parse(e.postData.contents); }
      catch (parseErr) { body = e.parameter || {}; }
    } else {
      body = e.parameter || {};
    }

    var action = body.action;
    switch (action) {
      case 'saveAttendance':     return ok_(saveAttendance(body));
      case 'saveBulkAttendance': return ok_(saveBulkAttendance(body.records || []));
      case 'addChild':           return ok_(addChild(body));
      default:                   return err_('Unknown action: ' + action);
    }
  } catch (ex) {
    return err_(ex.message);
  }
}

/* ============================================================
   getChildren()
   ============================================================ */
function getChildren() {
  var rows = readAll_();
  var map = {};
  var out = [];
  rows.forEach(function (r) {
    if (!r.ofspId || map[r.ofspId]) return;
    map[r.ofspId] = true;
    out.push({
      ofspId: r.ofspId,
      childName: r.childName,
      studyCenter: r.studyCenter,
      gender: r.gender,
      dob: r.dob,
      schoolClass: r.schoolClass,
      fatherName: r.fatherName,
      motherCnic: r.motherCnic
    });
  });
  out.sort(function (a, b) { return a.childName.localeCompare(b.childName); });
  return out;
}

/* ============================================================
   getAttendance(month)
   ============================================================ */
function getAttendance(month) {
  var rows = readAll_();
  var out = [];
  rows.forEach(function (r) {
    if (!r.ofspId || !r.month || !r.status) return;
    if (month && r.month !== month) return;
    out.push({
      ofspId: r.ofspId,
      childName: r.childName,
      studyCenter: r.studyCenter,
      month: r.month,
      status: r.status,
      updatedAt: new Date().toISOString()
    });
  });
  return out;
}

/* ============================================================
   saveAttendance(payload)
   ============================================================ */
function saveAttendance(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ofspId = String(payload.ofspId || '').trim();
    var month   = String(payload.month || '').trim();
    var status  = normalizeStatus_(payload.status);

    /* ---------- VALIDATION ---------- */
    if (!ofspId)  throw new Error('OFSP-ID is required.');
    if (!month)   throw new Error('Month is required.');
    if (!MONTH_RE.test(month)) throw new Error('Invalid month format. Expected e.g. Nov-2026.');
    if (!status)  throw new Error('Attendance must be one of P, A, L, LT. Blank attendance is not allowed.');

    var sh = getSheet_();
    var last = sh.getLastRow();
    if (last < 2) throw new Error('No children found in database.');

    var values = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();

    var childRowIndex = -1;
    var existingRowIndex = -1;

    for (var i = 0; i < values.length; i++) {
      var id = String(values[i][0] || '').trim();
      if (id !== ofspId) continue;
      if (childRowIndex === -1) childRowIndex = i;
      if (String(values[i][3] || '').trim() === month) { existingRowIndex = i; break; }
    }

    if (childRowIndex === -1) throw new Error('Child not found: ' + ofspId);

    /* ---------- DUPLICATE PREVENTION: update existing row ---------- */
    if (existingRowIndex !== -1) {
      sh.getRange(existingRowIndex + 2, 5).setValue(status);
      SpreadsheetApp.flush();
      return { updated: true, created: false, ofspId: ofspId, month: month, status: status };
    }

    /* ---------- NEW RECORD ---------- */
    var base = values[childRowIndex];
    var newRow = [
      ofspId,
      base[1], base[2], month, status,
      base[5], base[6], base[7], base[8], base[9]
    ];
    sh.appendRow(newRow);
    SpreadsheetApp.flush();
    return { updated: false, created: true, ofspId: ofspId, month: month, status: status };

  } finally {
    lock.releaseLock();
  }
}

/* ============================================================
   saveBulkAttendance(records)
   ============================================================ */
function saveBulkAttendance(records) {
  if (!records || !records.length) return { saved: 0, results: [] };
  var results = [];
  var saved = 0;
  records.forEach(function (rec) {
    try {
      var r = saveAttendance(rec);
      results.push({ ok: true, ofspId: rec.ofspId, month: rec.month, result: r });
      saved++;
    } catch (e) {
      results.push({ ok: false, ofspId: rec.ofspId, month: rec.month, error: e.message });
    }
  });
  return { saved: saved, total: records.length, results: results };
}

/* ============================================================
   addChild(payload)
   ============================================================ */
function addChild(payload) {
  var ofspId = String(payload.ofspId || '').trim();
  var childName = String(payload.childName || '').trim();
  var month = String(payload.month || '').trim();
  var status = normalizeStatus_(payload.status) || 'P';

  if (!ofspId) throw new Error('OFSP-ID is required.');
  if (!childName) throw new Error('Child Name is required.');
  if (!MONTH_RE.test(month)) throw new Error('Invalid month format.');

  var existing = readAll_().filter(function (r) { return r.ofspId === ofspId; });
  if (existing.length) throw new Error('Child already exists: ' + ofspId);

  var sh = getSheet_();
  sh.appendRow([
    ofspId, childName,
    String(payload.studyCenter || '').trim(),
    month, status,
    String(payload.gender || '').trim(),
    String(payload.dob || '').trim(),
    String(payload.schoolClass || '').trim(),
    String(payload.fatherName || '').trim(),
    String(payload.motherCnic || '').trim()
  ]);
  SpreadsheetApp.flush();
  return { created: true, ofspId: ofspId };
}

/* ============================================================
   getDashboard(month)
   ============================================================ */
function getDashboard(month) {
  var rows = readAll_();
  var children = getChildren();
  var target = month || latestMonth_(rows);

  var counts = { P: 0, A: 0, L: 0, LT: 0 };
  var marked = 0;
  var centers = {};

  rows.forEach(function (r) {
    if (r.month !== target) return;
    if (!r.status) return;
    marked++;
    counts[r.status] = (counts[r.status] || 0) + 1;
  });

  children.forEach(function (c) {
    if (!c.studyCenter) return;
    centers[c.studyCenter] = (centers[c.studyCenter] || 0) + 1;
  });

  var pct = marked ? ((counts.P + counts.LT) / marked) * 100 : 0;

  /* Monthly trend (last 6 months present in data) */
  var months = uniqueMonths_(rows).slice(-6);
  var trend = months.map(function (m) {
    var p = 0, t = 0;
    rows.forEach(function (r) {
      if (r.month !== m || !r.status) return;
      t++;
      if (r.status === 'P' || r.status === 'LT') p++;
    });
    return { month: m, pct: t ? Number(((p / t) * 100).toFixed(1)) : 0 };
  });

  return {
    month: target,
    totalChildren: children.length,
    present: counts.P,
    absent: counts.A,
    leave: counts.L,
    late: counts.LT,
    marked: marked,
    attendancePct: Number(pct.toFixed(2)),
    studyCenterCount: Object.keys(centers).length,
    studyCenters: centers,
    trend: trend
  };
}

/* ============================================================
   getReports(month)
   ============================================================ */
function getReports(month) {
  var rows = readAll_();
  var children = getChildren();
  var target = month || latestMonth_(rows);

  function emptyAgg() { return { P: 0, A: 0, L: 0, LT: 0, total: 0 }; }
  function addTo(agg, status) {
    if (!status) return;
    agg[status] = (agg[status] || 0) + 1;
    agg.total++;
  }
  function finish(agg, label) {
    var pct = agg.total ? Number((((agg.P + agg.LT) / agg.total) * 100).toFixed(2)) : 0;
    return {
      group: label,
      present: agg.P, absent: agg.A, leave: agg.L, late: agg.LT,
      total: agg.total, attendancePct: pct
    };
  }

  var byCenter = {}, byClass = {}, byGender = {}, overall = emptyAgg();
  var childIndex = {};
  children.forEach(function (c) { childIndex[c.ofspId] = c; });

  rows.forEach(function (r) {
    if (r.month !== target || !r.status) return;
    var c = childIndex[r.ofspId];
    if (!c) return;
    addTo(overall, r.status);

    var kc = c.studyCenter || 'Unknown';
    if (!byCenter[kc]) byCenter[kc] = emptyAgg();
    addTo(byCenter[kc], r.status);

    var kl = c.schoolClass || 'Unknown';
    if (!byClass[kl]) byClass[kl] = emptyAgg();
    addTo(byClass[kl], r.status);

    var kg = c.gender || 'Unknown';
    if (!byGender[kg]) byGender[kg] = emptyAgg();
    addTo(byGender[kg], r.status);
  });

  function toArray(obj) {
    return Object.keys(obj).sort().map(function (k) { return finish(obj[k], k); });
  }

  /* Low / Top attendance (last 3 months) */
  var last3 = uniqueMonths_(rows).slice(-3);
  var perChild = children.map(function (c) {
    var present = 0, marked = 0;
    rows.forEach(function (r) {
      if (r.ofspId !== c.ofspId) return;
      if (last3.indexOf(r.month) === -1) return;
      if (!r.status) return;
      marked++;
      if (r.status === 'P' || r.status === 'LT') present++;
    });
    return {
      ofspId: c.ofspId,
      childName: c.childName,
      studyCenter: c.studyCenter,
      schoolClass: c.schoolClass,
      present: present,
      marked: marked,
      attendancePct: marked ? Number(((present / marked) * 100).toFixed(1)) : 0
    };
  }).filter(function (x) { return x.marked > 0; });

  var low = perChild.slice().sort(function (a, b) { return a.attendancePct - b.attendancePct; }).slice(0, 20);
  var top = perChild.slice().sort(function (a, b) { return b.attendancePct - a.attendancePct; }).slice(0, 20);

  return {
    month: target,
    overall: finish(overall, 'Overall'),
    byCenter: toArray(byCenter),
    byClass: toArray(byClass),
    byGender: toArray(byGender),
    lowAttendance: low,
    topAttendance: top,
    last3Months: last3
  };
}

/* ============================================================
   HELPERS
   ============================================================ */
function uniqueMonths_(rows) {
  var seen = {};
  var out = [];
  rows.forEach(function (r) {
    if (r.month && !seen[r.month]) { seen[r.month] = true; out.push(r.month); }
  });
  var order = {};
  out.forEach(function (m) {
    var p = m.split('-');
    var idx = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(p[0]);
    order[m] = (parseInt(p[1], 10) || 0) * 12 + idx;
  });
  out.sort(function (a, b) { return order[a] - order[b]; });
  return out;
}

function latestMonth_(rows) {
  var months = uniqueMonths_(rows);
  return months.length ? months[months.length - 1] : '';
}

/* ============================================================
   SETUP — run once manually
   ============================================================ */
function setup() {
  var sh = getSheet_();
  if (sh.getLastRow() >= 2) {
    SpreadsheetApp.getUi().alert('Sheet already contains data.');
    return;
  }

  var sample = [
    ['O-SN-MPKS-0925-92834', 'Fara Khan', 'Baldia Center', 'Nov-2026', 'P', 'Girl', '2021-07-04', 'Nursery/KG2', 'Asif Asif', '44107-1547288-8'],
    ['O-SN-MPKS-0926-92841', 'Bilal Ahmed', 'Pak Colony', 'Nov-2026', 'A', 'Boy', '2020-02-11', 'Nursery/KG1', 'Nadeem Ahmed', '44102-9988221-3'],
    ['O-SN-MPKS-0927-92848', 'Ayesha Malik', 'Satellite Town', 'Nov-2026', 'P', 'Girl', '2019-09-23', 'Class 1', 'Imran Malik', '44103-4455667-9'],
    ['O-SN-MPKS-0928-92855', 'Hassan Raza', 'Orangabad/Mehm', 'Nov-2026', 'LT', 'Boy', '2018-05-15', 'Class 2', 'Kazim Raza', '44105-1122334-1'],
    ['O-SN-MPKS-0929-92862', 'Maryam Siddiqui', 'Baldia Center', 'Nov-2026', 'L', 'Girl', '2017-12-01', 'Class 3', 'Faisal Siddiqui', '44108-7788990-2']
  ];
  sh.getRange(2, 1, sample.length, HEADERS.length).setValues(sample);
  SpreadsheetApp.getUi().alert('OFSP Attendance sheet created with sample data.');
}

/* ============================================================
   MENU
   ============================================================ */
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('OFSP Attendance')
      .addItem('Setup Sheet', 'setup')
      .addItem('Open Web App URL', 'showDeployHint')
      .addToUi();
  } catch (e) { /* not bound to UI */ }
}

function showDeployHint() {
  SpreadsheetApp.getUi().alert(
    'Deploy this script: Deploy → New deployment → Web app.\n' +
    'Execute as: Me\nWho has access: Anyone\n\n' +
    'Copy the Web App URL and paste it into Settings → Backend Connection in the app.'
  );
}