import {aggregate, date, filterRows, indexRows, money, month, sortRows, summary, unique} from './records.js';
import {button, el, grid, select} from './grid.js';

const caches = new WeakMap();
const compact = new Intl.NumberFormat('cs', {maximumFractionDigits: 1});

function load(root, dataset) {
    const owner = root.closest('[data-a2ui-cache]') ?? root;
    if (!caches.has(owner)) caches.set(owner, new Map());
    const cache = caches.get(owner);
    const base = root.dataset.a2uiDashboardUrlValue;
    if (!/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+$/.test(base)) throw new Error('Invalid data URL');
    const source = base + '/' + encodeURIComponent(dataset);
    if (!cache.has(source)) {
        const request = fetch(source, {mode: 'same-origin'})
            .then(response => {
                if (!response.ok) throw new Error('Data unavailable');
                return response.json();
            })
            .then(data => {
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
    dialog.setAttribute('aria-label', 'Detail záznamu ' + record.id);
    const close = button('×', () => dialog.close(), 'tool', 'Zavřít detail');
    const list = el('dl');
    for (const [field, label] of Object.entries({...columns, detail: 'Podrobnosti'})) {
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
    input.placeholder = 'Hledat v záznamech…';
    input.setAttribute('aria-label', 'Hledat v záznamech');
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
        location: 'Všechna města', category: 'Všechny kategorie',
        status: data.statusLabel === 'Typ' ? 'Všechny typy' : 'Všechny stavy', month: 'Celé období',
    })) {
        const values = field === 'status' ? data.statuses : unique(rows, field);
        const choices = values.map(value => [value, field === 'month' ? month(value) : value]);
        selects[field] = select(caption, [['all', caption], ...choices], filters[field], value => update({[field]: value}));
        form.append(selects[field]);
    }
    const count = el('span', 'selection');
    count.setAttribute('role', 'status');
    const clear = button('Zrušit filtry', () => update({query: '', month: 'all', location: 'all', category: 'all', status: 'all'}), 'reset-filters');
    const foot = el('div', 'filter-info');
    foot.append(count, clear);
    target.replaceChildren(form, foot);
    return selection => {
        if (search.value !== filters.query) search.value = filters.query;
        for (const [field, node] of Object.entries(selects)) node.value = filters[field];
        count.textContent = data.name + ' · ' + selection.length + ' z ' + rows.length + ' záznamů';
        clear.disabled = !filters.query && Object.keys(selects).every(field => filters[field] === 'all');
    };
}

function metrics(target, rows, label) {
    const {count, sum, mean, max} = summary(rows);
    target.replaceChildren();
    for (const [caption, value] of [[label, count], ['Hodnota celkem', money(sum)], ['Průměr', count ? money(mean) : '–'], ['Maximum', count ? money(max) : '–']]) {
        const card = el('div');
        card.append(el('span', '', caption), el('strong', '', value));
        target.append(card);
    }
}

function chart(target, rows, {group = 'month', measure}, toggle, filters, months) {
    let entries = aggregate(rows, group, measure);
    if (group === 'month' && filters.month === 'all') {
        const totals = new Map(entries);
        entries = months.map(key => [key, totals.get(key) ?? 0]);
    }
    const high = Math.max(...entries.map(([, value]) => value));
    const trend = group === 'month';
    const thousands = trend && measure === 'amount' && high >= 10000;
    target.parentElement.querySelector('h2 small').textContent = measure === 'count' ? 'Počet' : thousands ? 'tis. Kč' : 'Kč';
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

function board(target, rows, group, toggle, details, filters) {
    const lanes = el('div', 'lanes');
    for (const [value, count] of aggregate(rows, group, 'count')) {
        const lane = el('section');
        const title = button(value + ' · ' + count, () => toggle(group, value), 'lane-title');
        title.setAttribute('aria-pressed', String(filters[group] === value));
        title.dataset.key = value;
        lane.append(title);
        const records = sortRows(rows.filter(row => row[group] === value), 'date', false);
        let shown = 0;
        const more = button('Další', append, 'more');
        function append() {
            for (const row of records.slice(shown, shown + 3)) {
                const card = button('', () => details(row), 'ticket');
                card.append(el('b', '', row.subject), el('span', '', row.location + ' · ' + date(row.date)), el('small', '', row.id + ' · ' + money(row.amount)));
                lane.append(card);
                shown++;
            }
            more.hidden = shown === count;
            more.textContent = 'Zobrazit další (' + (count - shown) + ')';
            lane.append(more);
        }
        append();
        lanes.append(lane);
    }
    target.replaceChildren(lanes);
}

function connect(root, parts, data) {
    const rows = indexRows(data.rows);
    const months = unique(rows, 'month');
    for (const row of rows) row.tone = data.statuses.indexOf(row.status);
    const columns = {
        id: 'ID', date: 'Datum', subject: data.subject, category: 'Kategorie', location: 'Město',
        status: data.statusLabel ?? 'Stav', amount: 'Hodnota v Kč',
    };
    const details = record => showDetail(root, record, columns);
    const filterBlocks = parts.filter(part => part.kind === 'DataFilters');
    const initial = filterBlocks[0]?.options;
    const filters = {location: initial?.location ?? 'all', month: initial?.month ?? 'all', query: initial?.query ?? '', category: 'all', status: 'all'};
    const renderers = [];
    function update(patch) {
        Object.assign(filters, patch);
        const selection = filterRows(rows, filters);
        for (const render of renderers) render(selection);
    }

    // A standalone chart or grid is still usable if the model omitted a toolbar.
    if (!filterBlocks.length) {
        const toolbar = el('section', 'card panel datafilters');
        const target = el('div', 'content');
        toolbar.append(el('h2', '', data.name), target);
        parts[0].node.before(toolbar);
        renderers.push(controls(target, rows, data, filters, update));
    }
    for (const {kind, node, options} of parts) {
        const target = node.querySelector('.content');
        const toggle = (group, value) => {
            update({[group]: filters[group] === value ? 'all' : value});
            [...target.querySelectorAll('[data-key]')].find(item => item.dataset.key === value)?.focus({preventScroll: true});
        };
        if (kind === 'DataFilters') {
            renderers.push(controls(target, rows, data, filters, update));
        } else if (kind === 'DataMetrics') {
            renderers.push(selection => metrics(target, selection, data.records));
        } else if (kind === 'DataGrid') {
            renderers.push(grid(target, options, columns, details));
        } else {
            const unit = options.measure === 'amount' ? 'Kč' : 'Počet';
            node.querySelector('h2').append(el('small', '', unit));
            renderers.push(selection => {
                if (!selection.length) target.replaceChildren(el('p', 'empty', 'Výběr je prázdný.'));
                else if (kind === 'DataBoard') board(target, selection, options.group, toggle, details, filters);
                else chart(target, selection, options, toggle, filters, months);
            });
        }
    }
    update({});
}

async function mountSource(root, source, parts) {
    let data;
    try {
        data = await load(root, source);
    } catch {
        for (const {node} of parts) {
            node.querySelector('.content').replaceChildren('Data se nepodařilo načíst. ',
                button('Opakovat', () => {
                    for (const part of parts) part.node.querySelector('.content').textContent = 'Načítám data…';
                    mountSource(root, source, parts);
                }, 'record-link'));
        }
        return;
    }
    if (parts[0].node.isConnected) connect(root, parts, data);
}

function enhanceTable(node) {
    const rows = indexRows([...node.querySelectorAll('tr')].map(tr => ({
        label: tr.cells[0].textContent, value: tr.cells[1].textContent,
    })));
    const target = el('div');
    const search = searchInput(query => render(filterRows(rows, {query})));
    node.querySelector('table').replaceWith(search, target);
    const render = grid(target, {pageSize: 5, dataset: 'tabulka'}, {label: 'Položka', value: 'Hodnota'});
    render(rows);
}

export function mountData(root) {
    const groups = new Map();
    for (const node of root.querySelectorAll('[data-kind]')) {
        const options = JSON.parse(node.dataset.options);
        if (!groups.has(options.dataset)) groups.set(options.dataset, []);
        groups.get(options.dataset).push({kind: node.dataset.kind, node, options});
    }
    for (const node of root.querySelectorAll('.widget.table')) enhanceTable(node);
    for (const form of root.querySelectorAll('.local-form')) {
        form.onsubmit = event => {
            event.preventDefault();
            const fields = [...form.querySelectorAll('input')];
            form.querySelector('output').textContent = fields.map(field =>
                field.parentElement.textContent.trim() + ': ' + field.value).join('\n');
        };
    }
    return Promise.all([...groups].map(([source, parts]) => mountSource(root, source, parts)));
}
