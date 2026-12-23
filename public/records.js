import {locale} from './locale.js';
const collator = new Intl.Collator(locale, {numeric: true, sensitivity: 'base'});
const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const money = n => Math.round(n).toLocaleString(locale) + (locale === 'en' ? ' CZK' : ' Kč');
export const date = iso => locale === 'en' ? iso : iso.split('-').reverse().join('. ');
export const month = iso => new Intl.DateTimeFormat(locale, {month: 'long', timeZone: 'UTC'}).format(new Date(iso + '-01'));
export const unique = (rows, key) => [...new Set(rows.map(r => r[key]))].sort(collator.compare);

export function indexRows(rows) {
    return rows.map(row => ({
        ...row,
        month: row.date?.slice(0, 7),
        searchable: fold(Object.values(row).join(' ')),
    }));
}

export function filterRows(rows, {query = '', ...filters}) {
    const terms = fold(query).trim().split(/\s+/);
    const active = Object.entries(filters).filter(([, value]) => value && value !== 'all');
    return rows.filter(row => active.every(([key, value]) => row[key] === value)
        && terms.every(term => row.searchable.includes(term)));
}

export function summary(rows) {
    const sum = rows.reduce((total, row) => total + row.amount, 0);
    const max = rows.reduce((highest, row) => Math.max(highest, row.amount), 0);
    return {count: rows.length, sum, mean: rows.length ? sum / rows.length : 0, max};
}

export function aggregate(rows, group, measure) {
    const totals = new Map();
    for (const row of rows) {
        const key = row[group];
        totals.set(key, (totals.get(key) || 0) + (measure === 'count' ? 1 : row.amount));
    }
    return [...totals].sort(([a, x], [b, y]) => group === 'month' ? a.localeCompare(b) : y - x || collator.compare(a, b));
}

export function sortRows(rows, key, ascending) {
    if (!key) return rows;
    return [...rows].sort((a, b) => {
        const order = typeof a[key] === 'number' ? a[key] - b[key] : collator.compare(a[key], b[key]);
        return ascending ? order : -order;
    });
}

export function paginate(rows, size, requested) {
    const pages = Math.max(1, Math.ceil(rows.length / size));
    const page = Math.min(pages, Math.max(1, requested));
    const offset = (page - 1) * size;
    return {page, pages, offset, visible: rows.slice(offset, offset + size)};
}

export function csv(rows, columns) {
    const escape = value => {
        const text = String(value);
        return '"' + (/^\s*[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"';
    };
    return '\uFEFF' + [Object.values(columns), ...rows.map(row => Object.keys(columns).map(key => row[key]))]
        .map(row => row.map(escape).join(';')).join('\r\n');
}
