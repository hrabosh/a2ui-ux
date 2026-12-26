import {button, el, select} from './grid.js';
import {endpoint} from './query.js';
import {t} from './locale.js';

const language = globalThis.document?.documentElement.lang || 'en';
const numeric = new Set(['integer', 'smallint', 'bigint', 'decimal', 'float']);
const text = (en, cs) => language.startsWith('cs') ? cs : en;
const formatters = new Map();

export function formatValue(value, field, locale = language) {
    if (value === null || value === undefined) return '—';
    if (field.type === 'boolean') {
        return Number(value) ? (locale.startsWith('cs') ? 'Ano' : 'Yes') : (locale.startsWith('cs') ? 'Ne' : 'No');
    }
    if (field.type.startsWith('date')) {
        const date = new Date(String(value).slice(0, 10) + 'T00:00:00Z');
        if (Number.isNaN(date.valueOf())) return '—';
        const clock = field.type.startsWith('datetime') ? ' ' + String(value).slice(11, 16) : '';
        return date.toLocaleDateString(locale, {timeZone: 'UTC'}) + clock;
    }
    if (!numeric.has(field.type)) return String(value);
    const options = field.currency ? {style: 'currency', currency: field.currency} : {};
    if (Number.isInteger(field.precision)) options.minimumFractionDigits = options.maximumFractionDigits = field.precision;
    const key = locale + JSON.stringify(options);
    if (!formatters.has(key)) formatters.set(key, new Intl.NumberFormat(locale, options));
    return formatters.get(key).format(value) + (field.unit ? ' ' + field.unit : '');
}

export function schemaQuery(values, schema) {
    const filters = Object.create(null);
    const ranges = Object.create(null);
    for (const [key, value] of Object.entries(values)) {
        const [op, name] = key.split('.');
        if (!value || !Object.hasOwn(schema, name) || !schema[name].filterable) continue;
        const type = schema[name].type;
        if (op === 'eq') filters[name] = type === 'boolean' ? value === '1' : value;
        if (op === 'from' || op === 'to') {
            const suffix = type.startsWith('datetime') ? (op === 'from' ? ' 00:00:00' : ' 23:59:59') : '';
            (ranges[name] ??= {})[op] = value + suffix;
        }
    }
    return {filters, ranges, query: values.query ?? ''};
}

function filters(target, schema, values, apply) {
    const form = el('form', 'filter-row');
    const add = (name, label, type) => {
        const field = el('label', '', label);
        const input = type === 'boolean'
            ? select(label, [['', text('All', 'Vše')], ['1', text('Yes', 'Ano')], ['0', text('No', 'Ne')]], values[name] ?? '', () => {})
            : el('input');
        if (type !== 'boolean') {
            input.type = type;
            if (type === 'number') input.step = 'any';
            input.maxLength = 120;
            input.value = values[name] ?? '';
        }
        input.name = name;
        field.append(input);
        form.append(field);
    };
    if (Object.values(schema).some(f => f.searchable)) add('query', text('Search', 'Hledat'), 'search');
    for (const [name, field] of Object.entries(schema)) {
        if (!field.filterable) continue;
        const label = field.label ?? name;
        if (numeric.has(field.type) || field.type.startsWith('date')) {
            const type = numeric.has(field.type) ? 'number' : 'date';
            add('from.' + name, label + text(' from', ' od'), type);
            add('to.' + name, label + text(' to', ' do'), type);
        } else {
            add('eq.' + name, label, field.type === 'boolean' ? 'boolean' : 'text');
        }
    }
    const submit = el('button', 'apply-schema', text('Apply', 'Použít'));
    submit.type = 'submit';
    const actions = el('div', 'schema-actions');
    actions.append(submit, button(text('Reset', 'Zrušit'), () => apply({}), 'reset-filters'));
    form.append(actions);
    form.onsubmit = event => {
        event.preventDefault();
        apply(Object.fromEntries([...new FormData(form)].filter(([, value]) => value !== '')));
    };
    target.replaceChildren(form);
}

function measures(schema) {
    const result = new Map([['count', {type: 'integer', label: text('Records', 'Záznamy')}]]);
    for (const [name, field] of Object.entries(schema)) {
        for (const op of field.aggregates ?? []) {
            const label = {sum: text('Total', 'Celkem'), avg: text('Average', 'Průměr'), max: 'Max', min: 'Min'}[op];
            result.set(op + '_' + name, {...field, label: label + ' · ' + (field.label ?? name)});
        }
    }
    return result;
}

function metrics(target, result, schema) {
    target.replaceChildren();
    for (const [key, field] of measures(schema)) {
        const card = el('div');
        card.append(el('span', '', field.label), el('strong', '', formatValue(result.totals[key], field)));
        target.append(card);
    }
}

function bars(target, result, schema, {group, measure}, toggle) {
    const field = measures(schema).get(measure);
    const groups = result.groups[group];
    const max = Math.max(1, ...groups.map(row => Math.abs(row[measure])));
    target.replaceChildren(el('small', '', field.label));
    for (const row of groups) {
        const data = schema[group];
        const caption = formatValue(row.key, data);
        const item = data.filterable && !numeric.has(data.type) && !data.type.startsWith('date') && row.key !== null
            ? button(caption, () => toggle('eq.' + group, data.type === 'boolean' ? String(Number(row.key)) : String(row.key)))
            : el('div', '', caption);
        const bar = el('progress');
        bar.max = max;
        bar.value = Math.abs(row[measure]);
        item.append(bar, el('strong', '', formatValue(row[measure], field)));
        target.append(item);
    }
    if (!groups.length) target.append(el('p', 'empty', t('Výběr je prázdný.')));
}

function grid(target, result, schema, cursor, refresh) {
    const wrap = el('div', 'table-scroll');
    const table = el('table', 'records');
    const header = table.createTHead().insertRow();
    const columns = Object.entries(schema);
    for (const [key, field] of columns) {
        const th = el('th');
        th.scope = 'col';
        const label = field.label ?? key;
        if (field.sortable) {
            th.setAttribute('aria-sort', cursor.key === key ? (cursor.asc ? 'ascending' : 'descending') : 'none');
            th.append(button(label, () => {
                cursor.asc = cursor.key !== key || !cursor.asc;
                cursor.key = key;
                cursor.page = 1;
                refresh();
            }));
        } else th.textContent = label;
        header.append(th);
    }
    const body = table.createTBody();
    for (const row of result.rows) {
        const line = body.insertRow();
        for (const [key, field] of columns) line.insertCell().textContent = formatValue(row[key], field);
    }
    wrap.append(table);
    if (!result.total) wrap.append(el('p', 'empty', t('Výběr je prázdný.')));
    cursor.page = result.page;
    const pages = Math.max(1, Math.ceil(result.total / cursor.size));
    const nav = el('div', 'paging');
    const prev = button('‹', () => { cursor.page--; refresh(); }, '', text('Previous page', 'Předchozí stránka'));
    const next = button('›', () => { cursor.page++; refresh(); }, '', text('Next page', 'Další stránka'));
    prev.disabled = cursor.page <= 1;
    next.disabled = cursor.page >= pages;
    nav.append(el('span', '', result.total + text(' records', ' záznamů')),
        select(text('Rows per page', 'Řádků na stránku'), [5, 10, 25, 50].map(n => [n, n]), cursor.size, size => {
            cursor.size = Number(size);
            cursor.page = 1;
            refresh();
        }), prev, el('b', '', result.page + ' / ' + pages), next);
    target.replaceChildren(wrap, nav);
}

export function connectSchema(root, source, parts, schema, dashboard) {
    const session = dashboard.sources.get(source);
    if (!session) return;
    const state = dashboard.state;
    const request = endpoint(root, source);
    const grids = parts.filter(p => p.kind === 'SchemaGrid');
    for (const part of parts) {
        part.target = part.node.querySelector('.content');
        const {sort, direction, pageSize} = part.options;
        if (part.kind === 'SchemaGrid') {
            part.cursor = state.grids[part.node.dataset.slot] ??= {key: sort, asc: direction === 'asc', page: 1, size: Number(pageSize)};
        }
    }
    function apply(values) {
        state.filters[source] = values;
        for (const {cursor} of grids) cursor.page = 1;
        renderFilters();
        refresh();
    }
    function renderFilters() {
        for (const part of parts) {
            if (part.kind === 'SchemaFilters') filters(part.target, schema, state.filters[source] ?? {}, apply);
        }
    }
    async function refresh() {
        session.pending?.abort();
        session.pending = new AbortController();
        const {signal} = session.pending;
        const values = state.filters[source] ?? {};
        const toggle = (key, value) => apply({...values, [key]: values[key] === value ? '' : value});
        const query = schemaQuery(values, schema);
        const groups = [...new Set(parts.filter(p => p.kind === 'SchemaBars').map(p => p.options.group))];
        for (const {node} of parts) node.setAttribute('aria-busy', 'true');
        try {
            const pages = await Promise.all((grids.length ? grids : [{cursor: {page: 1, size: 1}}]).map(({cursor}, i) =>
                request(null, {...query, page: cursor.page, size: cursor.size, groups: i ? [] : groups.slice(0, 5),
                    ...(cursor.key ? {sort: cursor.key, direction: cursor.asc ? 'asc' : 'desc'} : {})}, signal)));
            if (groups.length > 5) {
                const more = await request(null, {...query, page: 1, size: 1, groups: groups.slice(5)}, signal);
                pages[0].groups = {...pages[0].groups, ...more.groups};
            }
            if (signal.aborted) return;
            for (const part of parts) {
                if (part.kind === 'SchemaMetrics') metrics(part.target, pages[0], schema);
                if (part.kind === 'SchemaBars') bars(part.target, pages[0], schema, part.options, toggle);
                if (part.kind === 'SchemaGrid') grid(part.target, pages[grids.indexOf(part)], schema, part.cursor, refresh);
            }
        } catch {
            if (!signal.aborted) {
                for (const part of parts) {
                    if (part.kind !== 'SchemaFilters') part.target.replaceChildren(t('Data se nepodařilo načíst. '), button(t('Opakovat'), refresh));
                }
            }
        } finally {
            if (!signal.aborted) for (const {node} of parts) node.removeAttribute('aria-busy');
        }
    }
    renderFilters();
    return refresh();
}
