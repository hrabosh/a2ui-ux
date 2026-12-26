import {connectSchema} from './schema.js';
import {t, locale} from './locale.js';
import {endpoint, entries as grouped} from './query.js';
import {aggregate, date, filterRows, indexRows, money, month, sortRows, summary, unique} from './records.js';
import {button, el, grid, select} from './grid.js';

const caches = new WeakMap();
const compact = new Intl.NumberFormat(locale, {maximumFractionDigits: 1});

function load(root, dataset) {
    const owner = root.closest('[data-a2ui-cache]') ?? root;
    if (!caches.has(owner)) caches.set(owner, new Map());
    const cache = caches.get(owner);
    const base = root.dataset.a2uiDashboardUrlValue;
    if (!/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+$/.test(base)) throw new Error('Invalid data URL');
    const source = base + '/' + encodeURIComponent(dataset);
    if (!cache.has(source)) {
        const request = fetch(source, {mode: 'same-origin', headers: {'Accept-Language': locale}})
            .then(response => {
                if (!response.ok) throw new Error('Data unavailable');
                return response.json();
            })
            .then(data => {
                if (data.schema && !data.facets && !data.rows) return data;
                if (data.schema && data.facets && Array.isArray(data.statuses)) return data;
                if (!Array.isArray(data.rows) || !Array.isArray(data.statuses)
                    || !data.rows.every(row => Number.isSafeInteger(row?.amount) && row.amount >= 0
                        && ['id', 'date', 'category', 'status', 'location', 'subject'].every(key => typeof row[key] === 'string')
                        && /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(row.date))) {
                    throw new Error('Invalid data snapshot');
                }
                return data;
            })
            .catch(error => {
                cache.delete(source);
                throw error;
            });
        cache.set(source, request);
    }
    return cache.get(source);
}

function showDetail(root, record, columns) {
    const dialog = el('dialog', 'detail');
    dialog.setAttribute('aria-label', t('Detail záznamu ') + record.id);
    const close = button('×', () => dialog.close(), 'tool', t('Zavřít detail'));
    const list = el('dl');
    for (const [field, label] of Object.entries({...columns, detail: t('Podrobnosti')})) {
        if (!Object.hasOwn(record, field)) continue;
        const value = record[field];
        list.append(el('dt', '', label), el('dd', '', field === 'amount' ? money(value) : field === 'date' ? date(value) : value));
    }
    dialog.append(close, el('h2', '', record.subject), list);
    dialog.onclose = () => dialog.remove();
    root.append(dialog);
    dialog.showModal();
}

function searchInput(onInput) {
    const input = el('input');
    input.type = 'search';
    input.placeholder = t('Hledat v záznamech…');
    input.setAttribute('aria-label', t('Hledat v záznamech'));
    input.oninput = () => onInput(input.value);
    return input;
}

function controls(target, rows, data, filters, update) {
    const form = el('div', 'filter-row');
    const search = searchInput(value => update({query: value}));
    search.value = filters.query;
    form.append(search);
    const selects = {};
    for (const [field, caption] of Object.entries({
        location: t('Všechna města'), category: t('Všechny kategorie'),
        status: ['Typ', 'Type'].includes(data.statusLabel) ? t('Všechny typy') : t('Všechny stavy'), month: t('Celé období'),
    })) {
        const values = field === 'status' ? data.statuses : data.facets?.[field] ?? unique(rows, field);
        const choices = values.map(value => [value, field === 'month' ? month(value) : value]);
        if (data.parameters && field === 'location') choices.unshift(['@currentBranch', t('Moje pobočka')]);
        selects[field] = select(caption, [['all', caption], ...choices], filters[field], value => update({[field]: value}));
        form.append(selects[field]);
    }
    if (data.parameters) {
        const choices = {
            period: [['all', t('Libovolné datum')], ['today', t('Dnes')], ['last30', t('Posledních 30 dní')], ['next30', t('Příštích 30 dní')]],
            assigned: [['all', t('Všichni')], ['@currentUser', t('Přiřazeno mně')]],
        };
        for (const [field, values] of Object.entries(choices)) {
            selects[field] = select(values[0][1], values, filters[field], value => update({[field]: value}));
            form.append(selects[field]);
        }
    }
    const count = el('span', 'selection');
    count.setAttribute('role', 'status');
    const clear = button(t('Zrušit filtry'), () => update({query: '', ...Object.fromEntries(Object.keys(selects).map(key => [key, 'all']))}), 'reset-filters');
    const foot = el('div', 'filter-info');
    foot.append(count, clear);
    target.replaceChildren(form, foot);
    return selection => {
        if (search.value !== filters.query) search.value = filters.query;
        for (const [field, node] of Object.entries(selects)) node.value = filters[field];
        count.textContent = data.name + ' · ' + selection.length + t(' z ') + (data.total ?? rows.length) + t(' záznamů');
        clear.disabled = !filters.query && Object.keys(selects).every(field => filters[field] === 'all');
    };
}

function metrics(target, rows, label) {
    const values = rows.totals;
    const {count, sum, mean, max} = values
        ? {count: rows.total, sum: values.sum_amount, mean: values.avg_amount, max: values.max_amount}
        : summary(rows);
    target.replaceChildren();
    const cards = [[label, count]];
    if (sum !== undefined) cards.push([t('Hodnota celkem'), money(sum)], [t('Průměr'), count ? money(mean) : '–'], ['Maximum', count ? money(max) : '–']);
    for (const [caption, value] of cards) {
        const card = el('div');
        card.append(el('span', '', caption), el('strong', '', value));
        target.append(card);
    }
}

function chart(target, rows, {group = 'month', measure}, toggle, filters, months) {
    let entries = rows.groups ? grouped(rows, group, measure) : aggregate(rows, group, measure);
    if (group === 'month' && filters.month === 'all') {
        const totals = new Map(entries);
        entries = months.map(key => [key, totals.get(key) ?? 0]);
    }
    const high = Math.max(...entries.map(([, value]) => value));
    const trend = group === 'month';
    const thousands = trend && measure === 'amount' && high >= 10000;
    target.parentElement.querySelector('h2 small').textContent = measure === 'count' ? t('Počet') : thousands ? t('tis. Kč') : t('Kč');
    const list = el('div', trend ? 'trend' : 'breakdown');
    for (const [key, value] of entries) {
        const label = trend ? month(key) : key;
        const text = measure === 'count' ? String(value) : money(value);
        const item = button('', () => toggle(group, key), '', label + ' · ' + text);
        item.disabled = value === 0;
        item.title = label + ' · ' + text;
        item.dataset.key = key;
        item.setAttribute('aria-pressed', String(filters[group] === key));
        const track = el('progress');
        track.max = high;
        track.value = value;
        track.setAttribute('aria-hidden', 'true');
        if (trend) {
            const bar = el('span', 'vertical');
            bar.append(track);
            item.append(el('b', '', compact.format(thousands ? value / 1000 : value)), bar, el('span', '', label === 'červenec' ? 'čvc' : label.slice(0, 3)));
        } else {
            item.append(el('span', '', label), el('b', '', text), track);
        }
        list.append(item);
    }
    target.replaceChildren(list);
}

function board(target, rows, group, toggle, details, filters, remote) {
    const lanes = el('div', 'lanes');
    for (const [value, count] of (remote ? grouped(rows, group, 'count') : aggregate(rows, group, 'count'))) {
        const lane = el('section');
        const title = button(value + ' · ' + count, () => toggle(group, value), 'lane-title');
        title.setAttribute('aria-pressed', String(filters[group] === value));
        title.dataset.key = value;
        lane.append(title);
        const records = remote ? [] : sortRows(rows.filter(row => row[group] === value), 'date', false);
        let shown = 0;
        const more = button(t('Další'), append, 'more');
        async function append() {
            if (remote) {
                more.disabled = true;
                try {
                    const result = await remote.request({...filters, [group]: value}, {size: 3, page: 1 + shown / 3, sort: 'date', direction: 'desc'});
                    records.push(...result.rows);
                } catch {
                    more.textContent = t('Opakovat');
                    lane.append(more);
                    return;
                } finally {
                    more.disabled = false;
                }
            }
            for (const row of records.slice(shown, shown + 3)) {
                const card = button('', () => details(row), 'ticket');
                card.append(el('b', '', row.subject), el('span', '', row.location + ' · ' + date(row.date)), el('small', '', row.amount === undefined ? row.id : row.id + ' · ' + money(row.amount)));
                lane.append(card);
                shown++;
            }
            more.hidden = shown >= count;
            more.textContent = t('Zobrazit další (') + (count - shown) + ')';
            lane.append(more);
        }
        append();
        lanes.append(lane);
    }
    target.replaceChildren(lanes);
}

const dashboards = new WeakMap();

export function viewState(root) {
    return structuredClone(dashboards.get(root)?.state ?? {});
}

function connect(root, source, parts, data, dashboard) {
    const rows = indexRows(data.rows ?? []);
    const months = data.facets?.month ?? unique(rows, 'month');
    for (const row of rows) row.tone = data.statuses.indexOf(row.status);
    const columns = {
        id: 'ID', date: t('Datum'), subject: data.subject, category: t('Kategorie'), location: t('Město'),
        status: data.statusLabel ?? t('Stav'), amount: t('Hodnota v Kč'),
    };
    if (data.schema) {
        for (const key of Object.keys(columns)) if (!Object.hasOwn(data.schema, key)) delete columns[key];
    }
    const details = record => showDetail(root, record, columns);
    const filterBlocks = parts.filter(part => part.kind === 'DataFilters');
    const initial = filterBlocks[0]?.options;
    const session = dashboard.sources.get(source);
    if (!session) return;
    const state = dashboard.state;
    const filters = session.filters ??= {location: initial?.location ?? 'all', month: initial?.month ?? 'all', query: initial?.query ?? '', category: 'all', status: 'all'};
    if (data.parameters) {
        filters.period ??= 'all';
        filters.assigned ??= 'all';
    }
    const previous = state.filters[source];
    for (const field of Object.keys(filters)) {
        const value = previous?.[field];
        if (typeof value === 'string' && value.length <= 120) filters[field] = value;
    }
    state.filters[source] = filters;
    const remote = data.schema ? {request: endpoint(root, source, data.statuses), filters} : null;
    const renderers = session.renderers;
    const fresh = new Set();
    function attach(node, render, grid = false) {
        renderers.set(node, {render, grid});
        fresh.add(node);
    }

    async function update(patch, onlyNew = false) {
        Object.assign(filters, patch);
        const visible = [...renderers].filter(([node]) => root.contains(node) && (!onlyNew || fresh.has(node)));
        if (!remote) {
            const selection = filterRows(rows, filters);
            for (const [, item] of visible) item.render(selection);
            return;
        }
        for (const [, item] of visible) if (item.grid) item.render([]);
        // Refresh summaries together, even if a patch arrives mid-request.
        session.pending?.abort();
        const {signal} = session.pending = new AbortController();
        const summaries = [...renderers].filter(([node, item]) => root.contains(node) && !item.grid);
        if (!summaries.length) return;
        const groups = new Set();
        for (const [node] of summaries) {
            if (node.dataset.kind === 'DataTrend') groups.add('month');
            const group = JSON.parse(node.dataset.options ?? '{}').group;
            if (group) groups.add(group);
        }
        root.setAttribute('aria-busy', 'true');
        try {
            const result = await remote.request(filters, {groups: [...groups], size: 1}, signal);
            if (signal.aborted) return;
            result.length = result.total;
            for (const [, item] of summaries) item.render(result);
            session.error?.remove();
        } catch {
            if (signal.aborted) return;
            session.error ??= button(t('Opakovat'), () => update({}), 'record-link');
            root.append(session.error);
        } finally {
            if (!signal.aborted) root.setAttribute('aria-busy', 'false');
        }
    }

    if (filterBlocks.length) session.toolbar?.remove();
    if (!filterBlocks.length && !session.toolbar?.isConnected) {
        const toolbar = session.toolbar = el('section', 'card panel datafilters');
        const target = el('div', 'content');
        toolbar.dataset.extra = '';
        toolbar.append(el('h2', '', data.name), target);
        parts[0].node.before(toolbar);
        attach(toolbar, controls(target, rows, data, filters, update));
    }
    for (const node of renderers.keys()) if (!root.contains(node)) renderers.delete(node);
    for (const {kind, node, options} of parts) {
        if (renderers.has(node)) continue;
        if (!columns.amount && options.measure === 'amount') options.measure = 'count';
        const target = node.querySelector('.content');
        const toggle = (group, value) => {
            update({[group]: filters[group] === value ? 'all' : value});
            [...target.querySelectorAll('[data-key]')].find(item => item.dataset.key === value)?.focus({preventScroll: true});
        };
        if (kind === 'DataFilters') {
            attach(node, controls(target, rows, data, filters, update));
        } else if (kind === 'DataMetrics') {
            attach(node, selection => metrics(target, selection, data.records));
        } else if (kind === 'DataGrid') {
            const slot = node.dataset.slot;
            const cursor = state.grids[slot] ??= {};
            attach(node, grid(target, options, columns, details, remote, cursor), true);
        } else {
            const unit = options.measure === 'amount' ? t('Kč') : t('Počet');
            node.querySelector('h2').append(el('small', '', unit));
            attach(node, selection => {
                if (!selection.length) target.replaceChildren(el('p', 'empty', t('Výběr je prázdný.')));
                else if (kind === 'DataBoard') board(target, selection, options.group, toggle, details, filters, remote);
                else chart(target, selection, options, toggle, filters, months);
            });
        }
    }
    const changedFilters = session.mounted && parts.some(part => part.kind === 'DataFilters' && fresh.has(part.node));
    session.mounted = true;
    if (fresh.size) return update({}, !changedFilters);
}

async function mountSource(root, source, parts, dashboard) {
    let data;
    try {
        for (const {node} of parts) {
            const content = node.querySelector('.content');
            if (!content.childElementCount) content.textContent = t('Načítám data…');
        }
        data = dashboard.fixtures?.[source] ?? await load(root, source);
    } catch {
        for (const {node} of parts) {
            node.querySelector('.content').replaceChildren(t('Data se nepodařilo načíst. '),
                button(t('Opakovat'), () => {
                    for (const part of parts) part.node.querySelector('.content').textContent = t('Načítám data…');
                    mountSource(root, source, parts, dashboard);
                }, 'record-link'));
        }
        return;
    }
    if (parts.every(part => part.kind.startsWith('Schema'))) {
        if (parts[0].node.isConnected) return connectSchema(root, source, parts, data.schema, dashboard);
        return;
    }
    if (parts[0].node.isConnected) return connect(root, source, parts, data, dashboard);
}

function enhanceTable(node) {
    const rows = indexRows([...node.querySelectorAll('tr')].map(tr => ({
        label: tr.cells[0].textContent, value: tr.cells[1].textContent,
    })));
    const target = el('div');
    const search = searchInput(query => render(filterRows(rows, {query})));
    node.querySelector('table').replaceWith(search, target);
    const render = grid(target, {pageSize: 5, dataset: 'tabulka'}, {label: t('Položka'), value: t('Hodnota')});
    render(rows);
}

// The caller passes only HTML rendered by the application's trusted Twig renderer.
export function patchComponent(root, html, index) {
    const next = el('template');
    next.innerHTML = html;
    const column = root.querySelector('.a2ui-column');
    const before = column.querySelector(':scope > [data-slot="' + index + '"]');
    const after = next.content.querySelector('.a2ui-column')?.children[index];
    if (!before || !after) throw new Error('Invalid slot');
    const dashboard = dashboards.get(root);
    delete dashboard.state.grids[index];
    if (after.dataset.kind === 'DataFilters') {
        const options = JSON.parse(after.dataset.options);
        const filters = dashboard.sources.get(options.dataset)?.filters;
        if (filters) Object.assign(filters, {query: options.query, month: options.month, location: options.location});
        delete dashboard.state.filters[options.dataset];
    }
    before.replaceWith(after);
    return mountData(root);
}

export function mountData(root, fixtures = null) {
    if (!dashboards.has(root)) {
        const saved = root.a2uiState;
        const state = {filters: Object.create(null), grids: Object.create(null)};
        for (const key of ['filters', 'grids']) {
            for (const [slot, value] of Object.entries(saved?.[key] ?? {})) {
                if (value && typeof value === 'object' && !Array.isArray(value)) state[key][slot] = {...value};
            }
        }
        dashboards.set(root, {sources: new Map(), state, fixtures});
    }
    const dashboard = dashboards.get(root);
    const column = root.querySelector('.a2ui-column');
    [...(column?.children ?? [])].filter(node => !node.hasAttribute('data-extra')).forEach((node, slot) => node.dataset.slot = slot);

    const groups = new Map();
    for (const node of root.querySelectorAll('[data-kind]')) {
        const options = JSON.parse(node.dataset.options);
        if (!groups.has(options.dataset)) groups.set(options.dataset, []);
        groups.get(options.dataset).push({kind: node.dataset.kind, node, options});
    }
    for (const node of root.querySelectorAll('.widget.table:not([data-enhanced])')) {
        node.dataset.enhanced = '';
        enhanceTable(node);
    }
    for (const form of root.querySelectorAll('.local-form')) {
        form.querySelector('button').textContent = t('Zobrazit souhrn');
        form.onsubmit = event => {
            event.preventDefault();
            const fields = [...form.querySelectorAll('input')];
            form.querySelector('output').textContent = fields.map(field =>
                field.parentElement.textContent.trim() + ': ' + field.value).join('\n');
        };
    }
    for (const [source, session] of dashboard.sources) {
        if (!groups.has(source)) {
            session.pending?.abort();
            session.toolbar?.remove();
            session.error?.remove();
            dashboard.sources.delete(source);
            delete dashboard.state.filters[source];
        }
    }
    for (const source of groups.keys()) {
        if (!dashboard.sources.has(source)) dashboard.sources.set(source, {renderers: new Map()});
    }
    return Promise.all([...groups].map(([source, parts]) => mountSource(root, source, parts, dashboard)));
}
