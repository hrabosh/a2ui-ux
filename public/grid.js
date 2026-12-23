import {t} from './locale.js';
import {exportRows} from './query.js';
import {csv, date, money, paginate, sortRows} from './records.js';

export function el(tag, className = '', text) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (text !== undefined) item.textContent = text;
    return item;
}

export function button(text, action, className, label) {
    const node = el('button', className, text);
    node.type = 'button';
    node.onclick = action;
    if (label) node.setAttribute('aria-label', label);
    return node;
}

export function select(label, options, value, change) {
    const field = el('select');
    field.setAttribute('aria-label', label);
    for (const [key, caption] of options) field.add(new Option(caption, key));
    field.value = value;
    field.onchange = () => change(field.value);
    return field;
}

function download(filename, text) {
    const link = el('a');
    link.download = filename;
    link.href = URL.createObjectURL(new Blob([text], {type: 'text/csv;charset=utf-8'}));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

const sorts = {
    newest: ['date', false], oldest: ['date', true],
    highest: ['amount', false], lowest: ['amount', true], name: ['subject', true],
};

export function grid(target, {pageSize, sort, dataset}, columns, details, remote = null, state = {}) {
    const [initialKey, direction] = sorts[sort] ?? [null, true];
    let key = initialKey, asc = direction, size = Number(pageSize), page = 1, rows = [];
    if (key && !Object.hasOwn(columns, key)) key = Object.keys(columns)[0];
    if (Object.hasOwn(columns, state.key) && typeof state.asc === 'boolean') {
        key = state.key;
        asc = state.asc;
    }
    if ([5, 10, 25, 50].includes(state.size)) size = state.size;
    if (Number.isInteger(state.page) && state.page > 0 && state.page <= 1000000) page = state.page;
    let total = 0, pending, firstLoad = true;
    const order = () => ({sort: key, direction: asc ? 'asc' : 'desc'});
    const scroll = el('div', 'table-scroll');
    const table = el('table', 'records');
    table.setAttribute('aria-label', target.parentElement.querySelector('h2').textContent);
    const heading = table.createTHead().insertRow();
    const body = table.createTBody();
    const fields = Object.keys(columns);
    const mobile = el('div', 'compact-sort');
    const orderBy = select(t('Sloupec řazení'), Object.entries(columns), key, field => {
        key = field;
        asc = true;
        page = 1;
        render();
    });
    const reverse = button('', () => {
        asc = !asc;
        page = 1;
        render();
    });
    if (details) mobile.append(el('span', '', t('Řadit podle')), orderBy, reverse);
    for (const field of fields) {
        const th = el('th');
        th.scope = 'col';
        th.append(button(columns[field], () => {
            asc = key === field ? !asc : true;
            key = field;
            page = 1;
            render();
        }));
        heading.append(th);
    }
    scroll.append(table);

    const footer = el('div', 'paging');
    const count = el('span');
    count.setAttribute('role', 'status');
    const perPage = select(t('Počet řádků na stránku'), [5, 10, 25, 50].map(n => [n, n + t(' / str.')]), size, value => {
        size = Number(value);
        page = 1;
        render();
    });
    const first = button('«', () => move(1), '', t('První stránka'));
    const back = button('‹', () => move(page - 1), '', t('Předchozí stránka'));
    const next = button('›', () => move(page + 1), '', t('Další stránka'));
    const last = button('»', () => move(Math.ceil(total / size)), '', t('Poslední stránka'));
    const pages = el('div', 'pages');
    const position = el('span');
    pages.append(first, back, position, next, last);
    const error = el('span', 'empty');
    error.setAttribute('role', 'alert');
    error.hidden = true;
    const save = button('↓ CSV', async () => {
        save.disabled = true;
        try {
            const all = remote ? await exportRows(remote.request, {...remote.filters}, order()) : sortRows(rows, key, asc);
            download(dataset + '.csv', csv(all, columns));
        } catch {
            error.textContent = t('Export se nezdařil.');
            error.hidden = false;
        } finally {
            save.disabled = !total;
        }
    }, 'csv', t('Stáhnout celý výběr jako CSV'));
    footer.append(count, perPage, pages, save);
    target.replaceChildren(mobile, scroll, footer, error);

    function move(number) {
        page = number;
        render();
        if (scroll.getBoundingClientRect().top < 0) scroll.scrollIntoView({block: 'start'});
    }

    async function render() {
        let result;
        Object.assign(state, {key, asc, size, page});
        error.hidden = true;
        if (remote) {
            pending?.abort();
            const {signal} = pending = new AbortController();
            target.setAttribute('aria-busy', 'true');
            try {
                const data = await remote.request(remote.filters, {...order(), size, page}, signal);
                if (signal.aborted) return;
                total = data.total;
                result = {visible: data.rows, offset: (data.page - 1) * size, page: data.page, pages: Math.max(1, Math.ceil(total / size))};
            } catch {
                if (signal.aborted) return;
                body.replaceChildren();
                save.disabled = true;
                footer.hidden = true;
                error.replaceChildren(button(t('Opakovat'), render));
                error.hidden = false;
                return;
            } finally {
                if (!signal.aborted) target.setAttribute('aria-busy', 'false');
            }
        } else {
            total = rows.length;
            result = paginate(sortRows(rows, key, asc), size, page);
        }
        footer.hidden = false;
        state.page = result.page;
        page = result.page;
        scroll.scrollTop = 0;
        orderBy.value = key ?? '';
        reverse.textContent = asc ? t('↑ Vzestupně') : t('↓ Sestupně');
        fields.forEach((field, i) => {
            const th = heading.cells[i];
            th.setAttribute('aria-sort', key === field ? (asc ? 'ascending' : 'descending') : 'none');
        });
        body.replaceChildren();
        for (const record of result.visible) {
            const tr = body.insertRow();
            for (const field of fields) {
                const cell = tr.insertCell();
                cell.dataset.field = field;
                const value = record[field];
                if (field === 'id') {
                    cell.append(button(value, () => details(record), 'record-link', 'Detail ' + value));
                } else if (field === 'status') {
                    cell.append(el('span', 'tag tone-' + record.tone, value));
                } else {
                    cell.textContent = field === 'amount' ? money(value) : field === 'date' ? date(value) : value;
                }
            }
        }
        if (!total) {
            const empty = body.insertRow().insertCell();
            empty.colSpan = fields.length;
            empty.className = 'empty';
            empty.textContent = t('Nic neodpovídá výběru. Změň filtry nebo hledaný výraz.');
        }
        count.textContent = total ? (result.offset + 1) + '–' + (result.offset + result.visible.length) + t(' z ') + total : t('0 záznamů');
        position.textContent = page + ' / ' + result.pages;
        first.disabled = back.disabled = page === 1;
        last.disabled = next.disabled = page === result.pages;
        save.disabled = !total;
        pages.hidden = result.pages <= 1;
    }

    // Only a filter change resets pagination. Each grid has its own cursor and sort.
    return selection => {
        rows = selection;
        if (!firstLoad) page = 1;
        firstLoad = false;
        return render();
    };
}
