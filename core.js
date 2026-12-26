/* Finding and removing duplicate rows in a table. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DUPEFINDER = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Two rows can be the same Arabic name written two ways: with a vowel mark, with a tatweel
  // stretched through it, with the alef as أ or ا. Whether that counts as a duplicate is the
  // person's decision, not this page's, so the folding is an option and it is off by default.
  function foldArabic(text) {
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (ch === '\u0640' || (ch >= '\u064B' && ch <= '\u0652') || ch === '\u0670') continue;
      if (ch === '\u0623' || ch === '\u0625' || ch === '\u0622' || ch === '\u0671') ch = '\u0627';
      else if (ch === '\u0649') ch = '\u064A';
      else if (ch === '\u0629') ch = '\u0647';
      out += ch;
    }
    return out;
  }

  function normalize(value, options) {
    options = options || {};
    var s = String(value == null ? '' : value);
    if (options.trim !== false) s = s.trim();
    if (options.ignoreMarks) s = foldArabic(s);
    if (options.ignoreSpaces) s = s.replace(/\s+/g, ' ');
    if (options.ignoreCase !== false) s = s.toLowerCase();
    return s;
  }

  function keyFor(row, indexes, options) {
    var parts = [];
    for (var i = 0; i < indexes.length; i++) {
      var column = indexes[i];
      parts.push(normalize(column >= 0 && column < row.length ? row[column] : '', options));
    }
    return parts.join('\u0001');
  }

  function keyLabel(row, indexes) {
    var parts = [];
    for (var i = 0; i < indexes.length; i++) {
      var column = indexes[i];
      parts.push(String(column >= 0 && column < row.length ? row[column] : ''));
    }
    return parts.join(' | ');
  }

  /**
   * rows[0] is the header. indexes are the columns that make a row "the same row".
   * Returns the groups that repeat, the row numbers in each, and a per-row count.
   */
  function find(rows, indexes, options) {
    options = options || {};
    var groups = {};
    var order = [];
    var counts = {};
    var skippedBlank = 0;

    for (var r = 1; r < rows.length; r++) {
      var key = keyFor(rows[r], indexes, options);
      if (key.split('\u0001').join('') === '' && options.skipBlank !== false) {
        skippedBlank++;
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(groups, key)) {
        groups[key] = [];
        order.push(key);
      }
      groups[key].push(r);
    }

    // The final count for each row is only known once every row has been seen.
    order.forEach(function (key) {
      groups[key].forEach(function (rowIndex) {
        counts[rowIndex] = groups[key].length;
      });
    });

    var duplicateGroups = [];
    var duplicateRows = 0;
    order.forEach(function (key) {
      if (groups[key].length > 1) {
        duplicateGroups.push({ key: key, rows: groups[key], label: keyLabel(rows[groups[key][0]], indexes) });
        duplicateRows += groups[key].length;
      }
    });

    return {
      groups: duplicateGroups,
      duplicateGroups: duplicateGroups.length,
      duplicateRows: duplicateRows,
      extraCopies: duplicateRows - duplicateGroups.length,
      uniqueRows: Math.max(0, rows.length - 1 - duplicateRows),
      skippedBlank: skippedBlank,
      counts: counts
    };
  }

  /**
   * mode: 'first' keeps the first copy of each row, 'last' keeps the last,
   * 'unique' keeps only rows that appear exactly once.
   */
  function dedupe(rows, indexes, mode, options) {
    mode = mode || 'first';
    var report = find(rows, indexes, options);
    var header = rows[0] || [];
    var out = [header];
    var removed = 0;

    var seen = {};
    var lastIndex = {};
    for (var r = 1; r < rows.length; r++) {
      var key = keyFor(rows[r], indexes, options);
      var blank = key.split('\u0001').join('') === '';
      // A row whose key is empty is not a duplicate of another empty row: it is left in the file as it was.
      // skipBlank === false is the caller asking for the opposite, to treat blanks like any other value.
      if (blank && (!options || options.skipBlank !== false)) {
        out.push(rows[r]);
        continue;
      }
      if (mode === 'last') {
        lastIndex[key] = r;
      } else if (mode === 'unique') {
        var count = report.counts[r] || 0;
        if (count === 1) out.push(rows[r]);
        else removed++;
      } else {
        if (seen[key]) { removed++; continue; }
        seen[key] = true;
        out.push(rows[r]);
      }
    }

    if (mode === 'last') {
      out = [header];
      for (var r2 = 1; r2 < rows.length; r2++) {
        var key2 = keyFor(rows[r2], indexes, options);
        var blank2 = key2.split('\u0001').join('') === '';
        if (blank2 && (!options || options.skipBlank !== false)) { out.push(rows[r2]); continue; }
        if (lastIndex[key2] === r2) out.push(rows[r2]);
        else removed++;
      }
    }

    return { rows: out, removed: removed, report: report };
  }

  function reportRows(rows, indexes, options) {
    var found = find(rows, indexes, options);
    var out = [['row number', 'key', 'copies', 'row']];
    found.groups.forEach(function (group) {
      group.rows.forEach(function (rowIndex) {
        out.push([String(rowIndex), group.label, String(group.rows.length), rows[rowIndex].join(' | ')]);
      });
    });
    return out;
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    normalize: normalize,
    keyFor: keyFor,
    keyLabel: keyLabel,
    find: find,
    dedupe: dedupe,
    reportRows: reportRows,
    decodeBytes: decodeBytes
  };
});
