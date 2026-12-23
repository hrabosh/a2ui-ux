import {mountData, patchComponent} from '../public/explorer.js';

const products = ['Running shoes', 'Water bottle', 'Hiking poles', 'Ski helmet', 'Yoga mat'];
const cities = ['Prague', 'Brno', 'Olomouc', 'Pilsen'];
const statuses = ['Delivered', 'Dispatched', 'Awaiting payment'];
const rows = Array.from({length: 240}, (_, index) => {
    const product = (index * 7 + Math.floor(index / 8)) % 5;
    const month = Math.floor(index / 40);
    return {
        id: 'S-' + (1001 + index), date: new Date(Date.UTC(2026, 6 + month, 1 + index % 28)).toISOString().slice(0, 10),
        category: ['Running', 'Cycling', 'Hiking', 'Winter sports', 'Fitness'][product],
        subject: products[product], amount: [2290, 360, 1400, 2900, 640][product] * (1 + index % (month + 2)),
        location: cities[(index + Math.floor(index / 7)) % cities.length],
        status: statuses[Math.min(2, Math.floor((index % 10) / 4))], detail: 'Sample order',
    };
});
const source = {orders: {rows, statuses, name: 'Orders', records: 'Orders', subject: 'Product', statusLabel: 'Status'}};
const root = document.querySelector('.a2ui-ux');
const selector = document.querySelector('#dimension');
const spec = document.querySelector('#spec');
const blocks = [
    ['DataFilters', 'Filter orders', {location: 'all', month: 'all', query: ''}],
    ['DataMetrics', 'Selection', {}],
    ['DataTrend', 'Monthly order value', {measure: 'amount'}],
    ['DataBars', 'Value by category', {group: 'category', measure: 'amount'}],
    ['DataGrid', 'Orders', {pageSize: '10', sort: 'newest'}],
];
function layout() {
    const column = document.createElement('div');
    column.className = 'a2ui-column';
    const components = blocks.map(([component, title, options], index) => {
        const node = document.createElement('section');
        node.className = 'card panel ' + component.toLowerCase();
        node.dataset.kind = component;
        node.dataset.options = JSON.stringify({dataset: 'orders', ...options});
        const heading = document.createElement('h2');
        heading.textContent = title;
        const content = document.createElement('div');
        content.className = 'content';
        node.append(heading, content);
        column.append(node);
        return {id: 'part_' + index, component, '@catalogId': 'urn:hrabosh:a2ui-ux:1', title, dataset: 'orders', ...options};
    });
    const parent = {id: 'root', component: 'Column', children: components.map(node => node.id)};
    spec.textContent = JSON.stringify({version: '1.0', createSurface: {surfaceId: 'orders',
        catalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json', components: [parent, ...components]}}, null, 2);
    return column;
}

root.replaceChildren(layout());
await mountData(root, source);
selector.onchange = () => {
    blocks[3][1] = 'Value by ' + selector.selectedOptions[0].textContent.toLowerCase();
    blocks[3][2].group = selector.value;
    patchComponent(root, layout().outerHTML, 3);
};
document.querySelector('#inspect').onclick = event => {
    spec.hidden = !spec.hidden;
    event.target.setAttribute('aria-expanded', String(!spec.hidden));
    event.target.textContent = spec.hidden ? 'View A2UI JSON' : 'Hide A2UI JSON';
};
