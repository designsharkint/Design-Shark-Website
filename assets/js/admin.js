/* =====================================================================
   Design Shark International — admin.js
   Inline content editing mode inspired by Muyi10's admin area.
   Activate with ?admin=1 (or press Ctrl+Shift+E). All [data-ed] elements
   become editable; changes persist to localStorage and can be exported
   or imported as JSON. The site itself stays static — no server needed.
   ===================================================================== */
(function () {
  'use strict';

  var STORAGE_KEY = 'dsi-content-v1';
  var PIN_KEY = 'dsi-admin-pin';
  var DEFAULT_PIN = 'designshark'; // change in the admin bar

  var $  = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  // ---- Activation ----
  var params = new URLSearchParams(location.search);
  var wantAdmin = params.has('admin') || location.hash === '#admin';
  // Auto-enable if a saved pin exists in localStorage and ?admin=1
  function isUnlocked() {
    try { return sessionStorage.getItem('dsi-admin-unlocked') === '1'; } catch (e) { return false; }
  }
  function setUnlocked(v) {
    try { sessionStorage.setItem('dsi-admin-unlocked', v ? '1' : '0'); } catch (e) {}
  }

  // ---- Apply saved edits on every page load (so the public sees them only on this browser) ----
  function applySavedEdits() {
    var saved = readStore();
    if (!saved || !saved.edits) return;
    Object.keys(saved.edits).forEach(function (key) {
      var el = document.querySelector('[data-ed-key="' + cssEscape(key) + '"]') ||
               findEdNodeByKey(key);
      if (el) {
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') el.value = saved.edits[key];
        else el.innerHTML = saved.edits[key];
      }
    });
  }

  function findEdNodeByKey(key) {
    var nodes = $$('[data-ed]');
    for (var i = 0; i < nodes.length; i++) {
      if (edKey(nodes[i]) === key) return nodes[i];
    }
    return null;
  }

  function edKey(el) {
    if (el.dataset.edKey) return el.dataset.edKey;
    // Build a stable key from the element's position
    var path = [];
    var node = el;
    while (node && node !== document.body) {
      var part = node.tagName.toLowerCase();
      if (node.id) part += '#' + node.id;
      var idx = Array.prototype.indexOf.call(node.parentNode.children, node);
      if (idx >= 0) part += ':' + idx;
      path.unshift(part);
      node = node.parentNode;
    }
    return path.join(' > ');
  }

  function cssEscape(s) {
    return String(s).replace(/([^a-zA-Z0-9_-])/g, '\\$1');
  }

  // ---- Storage ----
  function readStore() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); }
    catch (e) { return {}; }
  }
  function writeStore(s) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch (e) {}
  }

  // ---- Capture current state of all [data-ed] nodes ----
  function captureEdits() {
    var edits = {};
    $$('[data-ed]').forEach(function (el) {
      var k = edKey(el);
      el.dataset.edKey = k;
      edits[k] = (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') ? el.value : el.innerHTML;
    });
    return edits;
  }

  // ---- Admin UI construction ----
  function buildBar() {
    if ($('#adm-bar')) return $('#adm-bar');
    var bar = document.createElement('div');
    bar.id = 'adm-bar';
    bar.innerHTML =
      '<span class="ab-s">Admin</span>' +
      '<span class="ab-flag off" id="ab-flag">Edit off</span>' +
      '<span class="ab-h" id="ab-h">Toggle edit mode, then click any text to change it.</span>' +
      '<button id="ab-toggle" type="button">Edit mode</button>' +
      '<button id="ab-save" type="button" disabled>Save</button>' +
      '<button id="ab-revert" type="button" disabled>Revert</button>' +
      '<span class="ab-g"></span>' +
      '<button id="ab-export" type="button">Export JSON</button>' +
      '<button id="ab-import" type="button">Import JSON</button>' +
      '<span class="ab-g"></span>' +
      '<button id="ab-clear" type="button">Clear all</button>' +
      '<button id="ab-lock" type="button">Lock</button>';
    document.body.appendChild(bar);
    return bar;
  }

  function buildModal() {
    if ($('#adm-md')) return $('#adm-md');
    var md = document.createElement('div');
    md.id = 'adm-md';
    md.innerHTML =
      '<div class="am-b">' +
        '<button class="am-x" type="button" aria-label="Close">×</button>' +
        '<h3 class="am-t" id="am-t">Title</h3>' +
        '<div class="am-c" id="am-c"></div>' +
        '<p class="am-e" id="am-e" hidden></p>' +
        '<div class="am-r" id="am-r"></div>' +
        '<ul class="am-l" id="am-l"></ul>' +
      '</div>';
    document.body.appendChild(md);
    md.addEventListener('click', function (e) { if (e.target === md) md.classList.remove('on'); });
    $('.am-x', md).addEventListener('click', function () { md.classList.remove('on'); });
    return md;
  }

  // ---- Admin state ----
  var state = {
    editOn: false,
    dirty: false,
    snapshot: null
  };

  function takeSnapshot() {
    state.snapshot = captureEdits();
  }

  function setEdit(on) {
    state.editOn = on;
    document.body.classList.toggle('adm', on);
    var flag = $('#ab-flag');
    if (flag) {
      flag.textContent = on ? 'Edit on' : 'Edit off';
      flag.classList.toggle('off', !on);
    }
    var btn = $('#ab-toggle');
    if (btn) btn.textContent = on ? 'Stop editing' : 'Edit mode';

    if (on) {
      // Tag every [data-ed] with its key for stable saving
      $$('[data-ed]').forEach(function (el) {
        el.setAttribute('contenteditable', 'true');
        el.dataset.edKey = edKey(el);
        el.addEventListener('input', onEdInput);
        el.addEventListener('blur', onEdBlur);
      });
    } else {
      $$('[data-ed]').forEach(function (el) {
        el.removeAttribute('contenteditable');
        el.removeEventListener('input', onEdInput);
        el.removeEventListener('blur', onEdBlur);
      });
    }
  }

  function onEdInput() { state.dirty = true; updateButtons(); }
  function onEdBlur() { state.dirty = true; updateButtons(); }

  function updateButtons() {
    var save = $('#ab-save'), rev = $('#ab-revert');
    if (save) save.disabled = !state.dirty;
    if (rev) rev.disabled = !state.snapshot;
  }

  function save() {
    var store = readStore();
    store.edits = captureEdits();
    store.savedAt = new Date().toISOString();
    writeStore(store);
    state.dirty = false;
    takeSnapshot();
    updateButtons();
    flash('Saved');
  }

  function revert() {
    if (!state.snapshot) return;
    Object.keys(state.snapshot).forEach(function (k) {
      var el = findEdNodeByKey(k);
      if (el) el.innerHTML = state.snapshot[k];
    });
    state.dirty = false;
    updateButtons();
    flash('Reverted to last save');
  }

  function clearAll() {
    if (!confirm('Clear all saved edits? This cannot be undone.')) return;
    localStorage.removeItem(STORAGE_KEY);
    location.reload();
  }

  function exportJson() {
    var data = JSON.stringify(readStore(), null, 2);
    var blob = new Blob([data], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'design-shark-content-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function importJson() {
    var md = buildModal();
    $('#am-t', md).textContent = 'Import content JSON';
    $('#am-c', md).innerHTML =
      '<label>Paste JSON or select a file<input type="file" id="am-file" accept="application/json"></label>' +
      '<label>Or paste JSON here<textarea id="am-text" placeholder=\'{ "edits": { ... } }\'></textarea></label>';
    $('#am-l', md).innerHTML = '';
    $('#am-e', md).hidden = true;
    $('#am-r', md).innerHTML =
      '<button class="btn" id="am-ok"><span class="btn-inner"><span class="btn-icon"><span class="cross"><span class="cross-line"></span><span class="cross-line is--v"></span></span></span><span class="btn-title">Import</span></span></button>' +
      '<button class="btn" id="am-cancel"><span class="btn-inner"><span class="btn-icon"><span class="cross"><span class="cross-line"></span><span class="cross-line is--v"></span></span></span><span class="btn-title">Cancel</span></span></button>';

    $('#am-cancel', md).addEventListener('click', function () { md.classList.remove('on'); });
    $('#am-ok', md).addEventListener('click', function () {
      var text = $('#am-text', md).value.trim();
      var file = $('#am-file', md).files[0];
      var onText = function (t) {
        try {
          var data = JSON.parse(t);
          if (!data || typeof data !== 'object' || !data.edits) throw new Error('No "edits" key');
          var store = readStore();
          store.edits = Object.assign({}, store.edits || {}, data.edits);
          store.savedAt = new Date().toISOString();
          writeStore(store);
          md.classList.remove('on');
          applySavedEdits();
          takeSnapshot();
          flash('Imported ' + Object.keys(data.edits).length + ' edits');
        } catch (e) {
          var err = $('#am-e', md); err.textContent = 'Invalid JSON: ' + e.message; err.hidden = false;
        }
      };
      if (file) { var r = new FileReader(); r.onload = function () { onText(String(r.result)); }; r.readAsText(file); }
      else if (text) onText(text);
      else { var err = $('#am-e', md); err.textContent = 'Provide a JSON file or paste JSON.'; err.hidden = false; }
    });
    md.classList.add('on');
  }

  function flash(msg) {
    var flag = $('#ab-flag');
    if (!flag) return;
    var prev = flag.textContent;
    flag.textContent = msg;
    flag.classList.remove('off');
    setTimeout(function () { flag.textContent = prev; flag.classList.toggle('off', !state.editOn); }, 1400);
  }

  function lock() {
    setUnlocked(false);
    location.reload();
  }

  // ---- Pin modal (only when first activating) ----
  function promptPin(cb) {
    var md = buildModal();
    $('#am-t', md).textContent = 'Admin PIN';
    $('#am-c', md).innerHTML =
      '<label>Enter PIN to enable admin mode<input type="password" id="am-pin" placeholder="PIN" autocomplete="off"></label>' +
      '<p class="am-h">Default PIN is <code>designshark</code>. Change it from the admin bar after unlocking.</p>';
    $('#am-l', md).innerHTML = '';
    $('#am-e', md).hidden = true;
    $('#am-r', md).innerHTML =
      '<button class="btn" id="am-ok"><span class="btn-inner"><span class="btn-icon"><span class="cross"><span class="cross-line"></span><span class="cross-line is--v"></span></span></span><span class="btn-title">Unlock</span></span></button>' +
      '<button class="btn" id="am-cancel"><span class="btn-inner"><span class="btn-icon"><span class="cross"><span class="cross-line"></span><span class="cross-line is--v"></span></span></span><span class="btn-title">Cancel</span></span></button>';

    $('#am-cancel', md).addEventListener('click', function () { md.classList.remove('on'); });
    $('#am-ok', md).addEventListener('click', function () {
      var pin = $('#am-pin', md).value;
      var stored = localStorage.getItem(PIN_KEY) || DEFAULT_PIN;
      if (pin === stored) {
        setUnlocked(true);
        md.classList.remove('on');
        cb();
      } else {
        var err = $('#am-e', md); err.textContent = 'Wrong PIN.'; err.hidden = false;
      }
    });
    md.classList.add('on');
    setTimeout(function () { $('#am-pin', md).focus(); }, 50);
  }

  function changePin() {
    var md = buildModal();
    $('#am-t', md).textContent = 'Change admin PIN';
    $('#am-c', md).innerHTML =
      '<label>New PIN<input type="password" id="am-pin1" placeholder="New PIN" autocomplete="off"></label>' +
      '<label>Confirm PIN<input type="password" id="am-pin2" placeholder="Confirm PIN" autocomplete="off"></label>';
    $('#am-l', md).innerHTML = '';
    $('#am-e', md).hidden = true;
    $('#am-r', md).innerHTML =
      '<button class="btn" id="am-ok"><span class="btn-inner"><span class="btn-icon"><span class="cross"><span class="cross-line"></span><span class="cross-line is--v"></span></span></span><span class="btn-title">Save PIN</span></span></button>' +
      '<button class="btn" id="am-cancel"><span class="btn-inner"><span class="btn-icon"><span class="cross"><span class="cross-line"></span><span class="cross-line is--v"></span></span></span><span class="btn-title">Cancel</span></span></button>';

    $('#am-cancel', md).addEventListener('click', function () { md.classList.remove('on'); });
    $('#am-ok', md).addEventListener('click', function () {
      var p1 = $('#am-pin1', md).value, p2 = $('#am-pin2', md).value;
      if (!p1) { var e1 = $('#am-e', md); e1.textContent = 'PIN cannot be empty.'; e1.hidden = false; return; }
      if (p1 !== p2) { var e2 = $('#am-e', md); e2.textContent = 'PINs do not match.'; e2.hidden = false; return; }
      localStorage.setItem(PIN_KEY, p1);
      md.classList.remove('on');
      flash('PIN changed');
    });
    md.classList.add('on');
  }

  // ---- Boot ----
  function boot() {
    // Apply any saved edits to the live DOM
    applySavedEdits();

    if (!wantAdmin && !isUnlocked()) return;

    if (!isUnlocked()) {
      promptPin(function () { bootAdmin(); });
      return;
    }
    bootAdmin();
  }

  function bootAdmin() {
    var bar = buildBar();
    var md = buildModal();
    takeSnapshot();

    $('#ab-toggle').addEventListener('click', function () { setEdit(!state.editOn); });
    $('#ab-save').addEventListener('click', save);
    $('#ab-revert').addEventListener('click', revert);
    $('#ab-export').addEventListener('click', exportJson);
    $('#ab-import').addEventListener('click', importJson);
    $('#ab-clear').addEventListener('click', clearAll);
    $('#ab-lock').addEventListener('click', lock);

    // Add "Change PIN" via double-click on the Admin label
    $('.ab-s').addEventListener('dblclick', changePin);

    // Keyboard shortcut: Ctrl+Shift+E toggles edit
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'E' || e.key === 'e')) {
        e.preventDefault();
        setEdit(!state.editOn);
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'S' || e.key === 's')) {
        if (state.dirty) { e.preventDefault(); save(); }
      }
    });

    // Warn before leaving with unsaved edits
    window.addEventListener('beforeunload', function (e) {
      if (state.dirty) { e.preventDefault(); e.returnValue = ''; }
    });

    flash('Admin ready');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else { boot(); }
})();
