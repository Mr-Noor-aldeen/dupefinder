/* Run with: node test.js */
const assert = require('assert');
const D = require('./core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (err) {
    console.error('FAIL ' + name);
    console.error('     ' + err.message);
    process.exitCode = 1;
  }
}

const rows = [
  ['email', 'company', 'amount'],
  ['ana@example.com', 'Ruiz Studio', '120'],
  ['ben@example.com', 'Carter Ltd', '340'],
  ['ANA@example.com', 'Ruiz Studio', '120'],
  ['ana@example.com', 'Ruiz Studio', '99'],
  ['chiara@example.com', 'Rossi Srl', '450'],
  ['', '', ''],
  ['ben@example.com', 'Carter Ltd', '340']
];

test('finds rows that repeat on one column', () => {
  const found = D.find(rows, [0], {});
  assert.strictEqual(found.duplicateGroups, 2);
  assert.strictEqual(found.duplicateRows, 5);
});

test('ignores case when comparing', () => {
  const found = D.find(rows, [0], {});
  const emails = found.groups.map(g => g.label.toLowerCase());
  assert.ok(emails.includes('ana@example.com'));
});

test('can be told to respect case', () => {
  const found = D.find(rows, [0], { ignoreCase: false });
  assert.strictEqual(found.duplicateGroups, 2);
  assert.strictEqual(found.groups[0].rows.length, 2);
});

test('uses every column it is given as the key', () => {
  const found = D.find(rows, [0, 1], {});
  assert.strictEqual(found.duplicateGroups, 2);
  const labels = found.groups.map(g => g.label).join(' / ');
  assert.ok(labels.includes('ana@example.com | Ruiz Studio'));
});

test('a different second column makes a different row', () => {
  const found = D.find(rows, [0, 2], {});
  assert.strictEqual(found.duplicateGroups, 2);
});

test('skips rows whose key is completely empty', () => {
  const found = D.find(rows, [0, 1, 2], {});
  assert.strictEqual(found.skippedBlank, 1);
});

test('counts the extra copies separately from the groups', () => {
  const found = D.find(rows, [0], {});
  assert.strictEqual(found.extraCopies, 3);
});

test('keeps the first copy of each row', () => {
  const out = D.dedupe(rows, [0], 'first', {});
  const emails = out.rows.slice(1).map(r => r[0].toLowerCase());
  assert.strictEqual(emails.filter(e => e === 'ana@example.com').length, 1);
  assert.strictEqual(out.rows.length, 5);
});

test('keeps the last copy when asked', () => {
  const out = D.dedupe(rows, [0], 'last', {});
  const anaRows = out.rows.filter(r => r[0].toLowerCase() === 'ana@example.com');
  assert.strictEqual(anaRows.length, 1);
  assert.strictEqual(anaRows[0][2], '99');
});

test('keeps only rows that never repeat', () => {
  const out = D.dedupe(rows, [0], 'unique', {});
  const emails = out.rows.slice(1).map(r => r[0].toLowerCase()).filter(Boolean);
  assert.deepStrictEqual(emails, ['chiara@example.com']);
  // The row with an empty key is left alone rather than counted as a repeat of nothing.
  assert.strictEqual(out.rows.slice(1).filter(r => r[0] === '').length, 1);
});

test('a row with an empty key is left in the file in every mode', () => {
  const blanks = [['id', 'email'], ['1', 'a@x.com'], ['', ''], ['', ''], ['2', 'b@x.com']];
  ['first', 'last', 'unique'].forEach(mode => {
    const out = D.dedupe(blanks, [0, 1], mode, {});
    assert.strictEqual(out.rows.slice(1).filter(r => r[0] === '').length, 2, mode + ' kept both blank rows');
  });
});

test('blank rows are treated as ordinary values when asked', () => {
  const blanks = [['id', 'email'], ['1', 'a@x.com'], ['', ''], ['', ''], ['2', 'b@x.com']];
  const out = D.dedupe(blanks, [0, 1], 'first', { skipBlank: false });
  assert.strictEqual(out.rows.slice(1).filter(r => r[0] === '').length, 1);
  assert.strictEqual(out.removed, 1);
});

test('keeps the header row in every mode', () => {
  ['first', 'last', 'unique'].forEach(mode => {
    const out = D.dedupe(rows, [0], mode, {});
    assert.deepStrictEqual(out.rows[0], ['email', 'company', 'amount']);
  });
});

test('reports how many rows it removed', () => {
  const out = D.dedupe(rows, [0], 'first', {});
  assert.strictEqual(out.removed, 3);
});

test('normalises a value the way the options ask', () => {
  assert.strictEqual(D.normalize('  Ana  ', {}), 'ana');
  assert.strictEqual(D.normalize('  Ana  ', { ignoreCase: false }), 'Ana');
  assert.strictEqual(D.normalize('Ana   Ruiz', { ignoreSpaces: true }), 'ana ruiz');
});

test('handles a row shorter than the header', () => {
  const short = [['a', 'b'], ['1']];
  const found = D.find(short, [1], {});
  assert.strictEqual(found.duplicateGroups, 0);
});

test('builds a report of the duplicate groups', () => {
  const report = D.reportRows(rows, [0], {});
  assert.deepStrictEqual(report[0], ['row number', 'key', 'copies', 'row']);
  assert.ok(report.length > 1);
});

test('groups two Arabic spellings of one name when asked', () => {
  const rows = [['n'], ['\u0645\u062D\u0645\u062F'], ['\u0645\u062D\u0645\u0651\u062F'], ['\u0633\u0627\u0631\u0629']];
  const off = D.find(rows, [0], {});
  const on = D.find(rows, [0], { ignoreMarks: true });
  assert.strictEqual((off.groups || []).length, 0);
  assert.strictEqual((on.groups || []).length, 1);
});

test('keeps two Arabic spellings apart when the box is not ticked', () => {
  const rows = [['n'], ['\u0625\u0631\u0628\u062F'], ['\u0627\u0631\u0628\u062F']];
  assert.strictEqual((D.find(rows, [0], {}).groups || []).length, 0);
  assert.strictEqual((D.find(rows, [0], { ignoreMarks: true }).groups || []).length, 1);
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = D.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = D.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
