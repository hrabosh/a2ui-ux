import test from 'node:test';
import assert from 'node:assert/strict';
import {entries, exportRows, parameters} from '../public/query.js';

test('builds equality filters, literal search and isolated grid parameters', () => {
    assert.deepEqual(parameters({location: 'Brno', month: 'all', query: 'A'}, {page: 2, size: 5}),
        {page: 2, size: 5, filters: {location: 'Brno'}, query: 'A'});
});

test('server aggregates keep calendar order and rank numeric strings', () => {
    const rows = [{key: '2026-10', count: '15', sum_amount: '23'}, {key: '2026-09', count: '9', sum_amount: '3'}];
    const result = {groups: {month: rows, category: rows}};
    assert.deepEqual(entries(result, 'month', 'amount')[0], ['2026-09', 3]);
    assert.deepEqual(entries(result, 'category', 'count')[0], ['2026-10', 15]);
});

test('export walks the bounded result set and fails on oversized exports', async () => {
    const query = async (filters, {page}) => ({page, total: 101, rows: Array(page === 1 ? 100 : 1).fill(filters.city)});
    const result = await exportRows(query, {city: 'Brno'}, {});
    assert.equal(result.length, 101);
    assert.equal(result[100], 'Brno');
    await assert.rejects(exportRows(async () => ({page: 1, total: 10001}), {}, {}));
});

test('preserves late-bound parameters for every query', () => {
    const filters = {assigned: '@currentUser', period: 'last30', location: '@currentBranch'};
    assert.deepEqual(parameters(filters, {}), {
        filters: {assigned: '@currentUser', location: '@currentBranch'},
        ranges: {date: {from: '@today-29d', to: '@today'}}, query: '',
    });
});
