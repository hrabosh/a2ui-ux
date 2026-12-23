import test from 'node:test';
import assert from 'node:assert/strict';
import {aggregate, csv, filterRows, indexRows, paginate, sortRows, summary} from '../public/records.js';

const rows = indexRows([
    {id: 'V-1', subject: 'Kočka', category: 'Prevence', location: 'Brno', date: '2026-09-01', status: 'Kontrola', amount: 1250},
    {id: 'V-2', subject: 'Pes', category: 'Prevence', location: 'Praha', date: '2026-07-14', status: 'Kontrola', amount: 900},
    {id: 'V-10', subject: 'Kočka', category: 'Chirurgie', location: 'Brno', date: '2026-09-11', status: 'Uzavřeno', amount: 9000},
]);

test('combines facets with accent-insensitive search and handles empty matches', () => {
    const filtered = filterRows(rows, {month: '2026-09', query: 'KOCKA brno', status: 'Uzavřeno', category: 'all'});
    assert.deepEqual(filtered, [rows[2]]);
    assert.deepEqual(filterRows(rows, {location: 'Praha', query: 'kočka'}), []);
    assert.deepEqual(summary([]), {sum: 0, count: 0, mean: 0, max: 0});
});

test('aggregates the full selection independently of the visible page', () => {
    const filtered = filterRows(rows, {location: 'Brno'});
    assert.equal(paginate(filtered, 1, 1).visible.length, 1);
    assert.deepEqual(summary(filtered), {sum: 10250, mean: 5125, max: 9000, count: 2});
    assert.deepEqual(aggregate(rows, 'month', 'amount'), [['2026-07', 900], ['2026-09', 10250]]);
    assert.deepEqual(aggregate(rows, 'category', 'count'), [['Prevence', 2], ['Chirurgie', 1]]);
});

test('numeric, Czech and chronological ordering are stable without mutating fixtures', () => {
    assert.deepEqual(sortRows(rows, 'amount', true).map(r => r.amount), [900, 1250, 9000]);
    assert.deepEqual(sortRows(rows, 'date', false).map(r => r.id), ['V-10', 'V-1', 'V-2']);
    assert.deepEqual(sortRows(rows, 'id', true).map(r => r.id), ['V-1', 'V-2', 'V-10']);
    assert.equal(sortRows([{v: 'Chata'}, {v: 'Hotel'}], 'v', true)[0].v, 'Hotel');
    assert.equal(rows[0].id, 'V-1');
});

test('pagination clamps the last and empty page', () => {
    assert.deepEqual(paginate(rows, 2, 20), {page: 2, pages: 2, offset: 2, visible: [rows[2]]});
    assert.deepEqual(paginate([], 5, 0), {page: 1, pages: 1, offset: 0, visible: []});
});

test('CSV includes only declared columns, quotes fields and neutralizes formula prefixes', () => {
    assert.equal(csv([{a: '="x"', b: 'A;B', c: 'hidden'}], {a: 'Label', b: 'Value'}),
        '\uFEFF"Label";"Value"\r\n"\'=""x""";"A;B"');
});
