(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    'email,company,amount',
    'ana@example.com,Ruiz Studio,120',
    'ben@example.com,Carter Ltd,340',
    'ANA@example.com,Ruiz Studio,120',
    'ana@example.com,Ruiz Studio,99',
    'chiara@example.com,Rossi Srl,450',
    'ben@example.com,Carter Ltd,340',
    'dan@example.com,Novak GmbH,210'
  ].join('\n');

  var state = { rows: null, indexes: [], output: null, report: null };

  function parse(text) {
    var source = String(text).replace(/^\uFEFF/, '');
    var firstLine = source.split(/\r?\n/)[0] || '';
    var delimiter = ',';
    var best = 0;
    [',', ';', '\t'].forEach(function (candidate) {
      var count = firstLine.split(candidate).length - 1;
      if (count > best) { best = count; delimiter = candidate; }
    });
    var rows = [], row = [], field = '', inQuotes = false, i = 0;
    while (i < source.length) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function toCSV(rows) {
    return '\uFEFF' + rows.map(function (row) {
      return row.map(function (cell) {
        var s = String(cell == null ? '' : cell);
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n') + '\r\n';
  }

  function load(text) {
    var rows = parse(text);
    if (!rows.length) { alert('That file is empty.'); return; }
    state.rows = rows;
    state.indexes = rows[0].map(function (_, index) { return index; });
    buildColumnList();
    $('options').classList.remove('hidden');
    $('result').classList.remove('hidden');
    render();
    $('options').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function buildColumnList() {
    var box = $('columns');
    box.innerHTML = '';
    state.rows[0].forEach(function (name, index) {
      var label = document.createElement('label');
      var box2 = document.createElement('input');
      box2.type = 'checkbox';
      box2.checked = true;
      box2.value = String(index);
      box2.addEventListener('change', function () {
        state.indexes = Array.prototype.slice.call(box.querySelectorAll('input'))
          .filter(function (input) { return input.checked; })
          .map(function (input) { return Number(input.value); });
        render();
      });
      label.appendChild(box2);
      label.appendChild(document.createTextNode(name || 'column ' + (index + 1)));
      box.appendChild(label);
    });
  }

  function options() {
    return {
      ignoreCase: $('opt-case').checked,
      ignoreSpaces: $('opt-spaces').checked,
      ignoreMarks: $('opt-marks').checked
    };
  }

  function mode() {
    var value = 'first';
    Array.prototype.forEach.call(document.querySelectorAll('input[name=mode]'), function (radio) {
      if (radio.checked) value = radio.value;
    });
    return value;
  }

  function render() {
    if (!state.indexes.length) {
      $('summary').textContent = 'Tick at least one column.';
      $('groups').innerHTML = '';
      state.output = null;
      return;
    }
    var found = DUPEFINDER.find(state.rows, state.indexes, options());
    var result = DUPEFINDER.dedupe(state.rows, state.indexes, mode(), options());

    var parts = [];
    parts.push('<span class="count">' + found.duplicateGroups + '</span> row' + (found.duplicateGroups === 1 ? '' : 's') + ' repeat');
    parts.push('<span class="count">' + found.extraCopies + '</span> extra cop' + (found.extraCopies === 1 ? 'y' : 'ies'));
    var kept = Math.max(0, result.rows.length - 1);
    parts.push('<span class="count">' + kept + '</span> ' + (kept === 1 ? 'row' : 'rows') + ' in the cleaned file');
    if (found.skippedBlank) parts.push('<span class="count">' + found.skippedBlank + '</span> with an empty key left alone');
    $('summary').innerHTML = parts.join('. ') + '.';

    var html = '<tr><th>Value</th><th>Copies</th><th>Row numbers</th></tr>';
    found.groups.slice(0, 12).forEach(function (group) {
      html += '<tr><td class="mono">' + escapeHtml(group.label) + '</td><td>' + group.rows.length +
        '</td><td class="mono muted">' + group.rows.join(', ') + '</td></tr>';
    });
    if (!found.groups.length) {
      html = '<tr><td class="muted">No duplicates on the columns you picked.</td></tr>';
    }
    $('groups').innerHTML = html;

    state.output = toCSV(result.rows);
    state.report = toCSV(DUPEFINDER.reportRows(state.rows, state.indexes, options()));
  }

  function save(text, name) {
    if (!text) return;
    var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = DUPEFINDER.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  $('drop').addEventListener('click', function () { $('file').click(); });
  $('drop').addEventListener('dragover', function (e) { e.preventDefault(); $('drop').classList.add('hot'); });
  $('drop').addEventListener('dragleave', function () { $('drop').classList.remove('hot'); });
  $('drop').addEventListener('drop', function (e) {
    e.preventDefault();
    $('drop').classList.remove('hot');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      var file = e.dataTransfer.files[0];
      readFileText(file, function (text, encoding) { showEncoding(encoding); load(text); });
    }
  });
  $('file').addEventListener('change', function () {
    if (!this.files || !this.files[0]) return;
    var file = this.files[0];
    readFileText(file, function (text, encoding) { showEncoding(encoding); load(text); });
  });
  $('sample').addEventListener('click', function () { load(SAMPLE); });
  $('paste-toggle').addEventListener('click', function () { $('paste-wrap').classList.toggle('hidden'); });
  $('paste-go').addEventListener('click', function () {
    if (!$('paste').value.trim()) return;
    load($('paste').value);
  });
  ['opt-case', 'opt-spaces'].forEach(function (id) {
    $(id).addEventListener('change', function () { if (state.rows) render(); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('input[name=mode]'), function (radio) {
    radio.addEventListener('change', function () { if (state.rows) render(); });
  });
  $('download').addEventListener('click', function () { save(state.output, 'no-duplicates.csv'); });
  $('download-report').addEventListener('click', function () { save(state.report, 'duplicates-found.csv'); });
  $('reset').addEventListener('click', function () {
    state.rows = null;
    state.output = null;
    $('options').classList.add('hidden');
    $('result').classList.add('hidden');
    $('paste').value = '';
    $('file').value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
