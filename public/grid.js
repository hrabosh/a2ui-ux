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

export function grid(target, {pageSize, sort, dataset}, columns, details) {
    const [initialKey, direction] = sorts[sort] ?? [null, true];
    let key = initialKey, asc = direction, size = Number(pageSize), page = 1, rows = [];
    const scroll = el('div', 'table-scroll');
    const table = el('table', 'records');
    table.setAttribute('aria-label', target.parentElement.querySelector('h2').textContent);
    const heading = table.createTHead().insertRow();
    const body = table.createTBody();
    const fields = Object.keys(columns);
    const mobile = el('div', 'compact-sort');
    const orderBy = select('Sloupec řazení', Object.entries(columns), key, field => {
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
    if (details) mobile.append(el('span', '', 'Řadit podle'), orderBy, reverse);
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
    const perPage = select('Počet řádků na stránku', [5, 10, 25, 50].map(n => [n, n + ' / str.']), size, value => {
        size = Number(value);
        page = 1;
        render();
    });
    const first = button('«', () => move(1), '', 'První stránka');
    const back = button('‹', () => move(page - 1), '', 'Předchozí stránka');
    const next = button('›', () => move(page + 1), '', 'Další stránka');
    const last = button('»', () => move(Math.ceil(rows.length / size)), '', 'Poslední stránka');
    const pages = el('div', 'pages');
    const position = el('span');
    pages.append(first, back, position, next, last);
    const save = button('↓ CSV', () => download(dataset + '.csv', csv(sortRows(rows, key, asc), columns)), 'csv', 'Stáhnout celý výběr jako CSV');
    footer.append(count, perPage, pages, save);
    target.replaceChildren(mobile, scroll, footer);

    function move(number) {
        page = number;
        render();
        if (scroll.getBoundingClientRect().top < 0) scroll.scrollIntoView({block: 'start'});
    }

    function render() {
        const result = paginate(sortRows(rows, key, asc), size, page);
        page = result.page;
        scroll.scrollTop = 0;
        orderBy.value = key ?? '';
        reverse.textContent = asc ? '↑ Vzestupně' : '↓ Sestupně';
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
        if (!rows.length) {
            const empty = body.insertRow().insertCell();
            empty.colSpan = fields.length;
            empty.className = 'empty';
            empty.textContent = 'Nic neodpovídá výběru. Změň filtry nebo hledaný výraz.';
        }
        count.textContent = rows.length ? (result.offset + 1) + '–' + (result.offset + result.visible.length) + ' z ' + rows.length : '0 záznamů';
        position.textContent = page + ' / ' + result.pages;
        first.disabled = back.disabled = page === 1;
        last.disabled = next.disabled = page === result.pages;
        save.disabled = !rows.length;
        pages.hidden = result.pages <= 1;
    }

    // Only a filter change resets pagination. Each grid has its own cursor and sort.
    return selection => {
        rows = selection;
        page = 1;
        render();
    };
}
