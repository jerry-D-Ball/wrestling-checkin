// Minimal stand-in for the Google Apps Script services used by Code.gs (tests + browser harness only).
(function (g) {
  // Cells behave like the live Sheet: only a cell formatted as plain text ('@') keeps a string exactly as written.
  // Anywhere else Sheets reads it like typing, so a comma list of numbers turns into one number (shown with thousands
  // separators and 15 digits of precision) and leading zeros drop. appendRow never keeps the text format.
  function auto(v) {
    v = String(v);
    if (/^\d+(,\d+)+$/.test(v)) { var d = v.replace(/,/g, '').replace(/^0+(?=\d)/, ''); if (d.length > 15) d = d.slice(0, 15) + new Array(d.length - 14).join('0'); return d.replace(/\B(?=(\d{3})+$)/g, ','); }
    if (/^0\d+$/.test(v)) return v.replace(/^0+(?=\d)/, '');
    return v;
  }
  function Sheet(name) { this.name = name; this.data = []; this.txt = []; this.restText = false; }
  Sheet.prototype = {
    getMaxRows: function () { return Math.max(1000, this.data.length); }, getMaxColumns: function () { return 26; },
    insertRowsAfter: function () {},
    getLastRow: function () { return this.data.length; },
    getLastColumn: function () { return this.data.reduce(function (m, r) { return Math.max(m, r.length); }, 0); },
    isText: function (r, c) { var row = this.txt[r - 1]; return row ? !!row[c - 1] : (r > this.data.length && this.restText); },
    setText: function (r, c, on) { while (this.txt.length < r) { var fill = []; if (this.txt.length >= this.data.length && this.restText) for (var k = 0; k < 26; k++) fill.push(true); this.txt.push(fill); } this.txt[r - 1][c - 1] = on; },
    appendRow: function (a) { var r = this.data.length + 1, s = this; this.data.push(a.map(function (v, i) { v = String(v); if (v !== '') s.setText(r, i + 1, false); return auto(v); })); },
    deleteRow: function (n) { this.data.splice(n - 1, 1); this.txt.splice(n - 1, 1); },
    setFrozenRows: function () {}, clearContents: function () { this.data = []; this.txt = []; }, hideSheet: function () { this.hidden = true; },
    getDataRange: function () { var s = this; return { getDisplayValues: function () { var w = Math.max(1, s.getLastColumn()); if (!s.data.length) return [['']]; return s.data.map(function (r) { var o = r.slice(); while (o.length < w) o.push(''); return o; }); } }; },
    getRange: function (r, c, nr, nc) {
      var s = this; nr = nr || 1; nc = nc || 1;
      return {
        setNumberFormat: function (f) {
          var on = f === '@', last = Math.min(r + nr - 1, Math.max(s.data.length, s.txt.length));
          for (var i = r; i <= last; i++) for (var j = c; j < c + nc; j++) s.setText(i, j, on);
          if (r + nr - 1 >= 1000) s.restText = on;          // reaches the bottom of the sheet: the empty rows take the format too
          else for (var i2 = Math.max(r, last + 1); i2 < r + nr; i2++) for (var j2 = c; j2 < c + nc; j2++) s.setText(i2, j2, on);
          return this;
        },
        setFontWeight: function () { return this; },
        getDisplayValues: function () { var out = []; for (var i = 0; i < nr; i++) { var row = []; for (var j = 0; j < nc; j++) row.push(((s.data[r - 1 + i] || [])[c - 1 + j]) || ''); out.push(row); } return out; },
        setValues: function (v) { for (var i = 0; i < nr; i++) { while (s.data.length < r + i) s.data.push([]); for (var j = 0; j < nc; j++) { var row = s.data[r - 1 + i]; while (row.length < c + j) row.push(''); row[c - 1 + j] = s.isText(r + i, c + j) ? String(v[i][j]) : auto(v[i][j]); } } return this; }
      };
    }
  };
  function Book() { this.sheets = {}; }
  Book.prototype = {
    getSheetByName: function (n) { return this.sheets[n] || null; },
    insertSheet: function (n) { return (this.sheets[n] = new Sheet(n)); },
    deleteSheet: function (sh) { delete this.sheets[sh.name]; },
    getSheets: function () { var s = this.sheets; return Object.keys(s).map(function (k) { return s[k]; }); },
    getUrl: function () { return 'https://docs.google.com/spreadsheets/d/TEST/edit'; }
  };
  g.__book = new Book(); g.__old = new Book(); g.__signup = new Book();
  g.SpreadsheetApp = { getActiveSpreadsheet: function () { return g.__book; }, openById: function (id) { if (id === 'NOSUCH') throw new Error('not found'); return id === 'SIGNUPID' ? g.__signup : g.__old; }, getUi: function () { throw new Error('no ui'); } };
  g.Utilities = {
    formatDate: function (d, tz, f) {
      var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
      if (f === 'u') return String({ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[p.weekday]);
      return f.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
    },
    DigestAlgorithm: { MD5: 1 },
    computeDigest: function (a, s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return [(h & 255) - 128, ((h >> 8) & 255) - 128]; },
    sleep: function () {}
  };
  g.LockService = { getScriptLock: function () { return { waitLock: function () {}, releaseLock: function () {} }; } };
  g.__triggers = []; g.__triggerFail = '';   // __triggerFail: 'all' = no permission yet, 'fancy' = only the plainest timer form works
  g.ScriptApp = { getService: function () { return { getUrl: function () { return 'https://script.google.com/macros/s/TEST/exec'; } }; },
    WeekDay: { MONDAY: 'MONDAY', FRIDAY: 'FRIDAY' },
    getProjectTriggers: function () { if (g.__triggerFail === 'all') throw new Error('Authorization is required'); return g.__triggers.slice(); },
    deleteTrigger: function (t) { g.__triggers = g.__triggers.filter(function (x) { return x !== t; }); },
    newTrigger: function (fn) {
      var t = { fn: fn, getHandlerFunction: function () { return fn; } }, b = {
        timeBased: function () { return b; }, everyWeeks: function (n) { t.weeks = n; return b; }, onWeekDay: function (d) { t.day = d; return b; }, atHour: function (h) { t.hour = h; return b; },
        nearMinute: function (m) { if (g.__triggerFail === 'fancy') throw new Error('unsupported'); t.minute = m; return b; }, inTimezone: function (z) { t.tz = z; return b; },
        create: function () { g.__triggers.push(t); return t; } };
      return b;
    } };
  g.__owner = 'owner@example.com';
  g.Session = { getEffectiveUser: function () { return { getEmail: function () { return g.__owner; } }; } };
  g.Logger = { log: function () {} };
  g.__cache = {};
  g.CacheService = { getScriptCache: function () { return { get: function (k) { return Object.prototype.hasOwnProperty.call(g.__cache, k) ? g.__cache[k] : null; }, put: function (k, v) { g.__cache[k] = String(v); }, remove: function (k) { delete g.__cache[k]; } }; } };
  g.__mail = []; g.__mailFail = '';
  g.MailApp = { sendEmail: function (msg) { if (g.__mailFail) throw new Error(g.__mailFail); g.__mail.push(msg); } };
  g.Utilities.newBlob = function (data, type, name) {
    var b = { __data: data, __type: type, __name: name,
      getAs: function (t) { return g.Utilities.newBlob('%PDF-1.4 ' + data, t, name); },
      setName: function (n) { b.__name = n; return b; }, getName: function () { return b.__name; },
      getBytes: function () { var out = []; for (var i = 0; i < b.__data.length; i++) out.push(b.__data.charCodeAt(i) & 255); return out; } };
    return b;
  };
  g.Utilities.base64Encode = function (bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i] & 255); return (typeof btoa === 'function') ? btoa(s) : Buffer.from(s, 'binary').toString('base64'); };
  g.ContentService = { MimeType: { JSON: 1 }, createTextOutput: function (t) { return { __text: t, setMimeType: function () { return this; } }; } };
  g.__seedOld = function () {
    var names = [['Marco','Alvarez',9],['Dante','Brooks',11],['Eli','Castillo',10],['Jonah','Diaz',12],['Theo','Estrada',9],['Andre','Flores',10],['Micah','Garza',11],['Isaac','Hale',9],['Owen','Ibarra',12],['Luis','Jimenez',10],['Kai','Keller',11],['Nico','Lopez',9],['Sam','Medina',10],['Reid','Navarro',12],['Cruz','Ortega',9],['Jude','Pena',11],['Ty','Quintero',10],['Max','Ramos',9]];
    var sh = g.__old.insertSheet('Athletes');
    sh.appendRow(['StudentID','AthleteCode','FirstName','LastName','Grade','Sport','Eligible','Injured','Active','FirstSeenYMD']);
    names.forEach(function (n, i) { sh.appendRow([String(300100 + i), String(300100 + i), n[0], n[1], String(n[2]), 'Wrestling', i % 5 === 4 ? 'No' : 'Yes', 'No', 'Y', '2026-11-02']); });
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
