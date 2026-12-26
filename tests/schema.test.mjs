import test from 'node:test';
import assert from 'node:assert/strict';
import {formatValue, schemaQuery} from '../public/schema.js';

test('locale, currency precision, units and calendar dates follow metadata', () => {
    assert.equal(formatValue('12.3', {type: 'decimal', currency: 'EUR'}, 'en-US'), '€12.30');
    assert.equal(formatValue(12.32, {type: 'float', precision: 1, unit: 'kW'}, 'cs-CZ'), '12,3 kW');
    assert.equal(formatValue(0, {type: 'boolean'}, 'en'), 'No');
    assert.equal(formatValue('2026-12-01', {type: 'date_immutable'}, 'en-US'), '12/1/2026');
    assert.equal(formatValue(null, {type: 'decimal'}), '—');
    assert.equal(formatValue('00017', {type: 'string'}), '00017');
});

test('filter inputs preserve false and zero and ignore undeclared fields', () => {
    const query = schemaQuery({'eq.done': '0', 'from.power': '0', 'to.due': '2026-12-01', 'eq.secret': 'abc'}, {
        done: {type: 'boolean', filterable: true}, power: {type: 'float', filterable: true},
        due: {type: 'datetime', filterable: true},
    });
    assert.deepEqual(JSON.parse(JSON.stringify(query)), {
        filters: {done: false}, ranges: {power: {from: '0'}, due: {to: '2026-12-01 23:59:59'}}, query: '',
    });
});
