export function parameters(filters, options) {
    const {query = '', period = 'all', ...facets} = filters;
    const offsets = {
        today: {from: '@today', to: '@today'},
        last30: {from: '@today-29d', to: '@today'},
        next30: {from: '@today', to: '@today+29d'},
    };
    return {
        ...options,
        ...(Object.hasOwn(offsets, period) ? {ranges: {date: offsets[period]}} : {}),
        query,
        filters: Object.fromEntries(Object.entries(facets).filter(([, value]) => value && value !== 'all')),
    };
}

export function endpoint(root, source, statuses) {
    const path = root.dataset.a2uiDashboardUrlValue + '/' + encodeURIComponent(source);
    return async (filters, options, signal) => {
        const response = await fetch(path, {
            method: 'POST', mode: 'same-origin', signal,
            headers: {'Content-Type': 'application/json', 'X-A2UI': '1'},
            body: JSON.stringify(filters === null ? options : parameters(filters, options)),
        });
        const token = response.headers?.get('X-Debug-Token');
        if (token) root.dispatchEvent(new CustomEvent('a2ui:query-profile', {bubbles: true, detail: {token}}));
        if (!response.ok) throw new Error('Query failed');
        const result = await response.json();
        if (!Array.isArray(result.rows) || result.rows.length > options.size || !Number.isSafeInteger(result.total)
            || result.total < 0 || !Number.isInteger(result.page) || result.page < 1) throw new Error('Invalid page');
        if (statuses) for (const row of result.rows) row.tone = statuses.indexOf(row.status);
        return result;
    };
}

export function entries(result, field, measure) {
    const key = measure === 'count' ? 'count' : 'sum_amount';
    return result.groups[field].map(bucket => [bucket.key, Number(bucket[key])])
        .sort(([a, x], [b, y]) => field === 'month' ? a.localeCompare(b) : y - x || a.localeCompare(b));
}

export async function exportRows(request, filters, order) {
    const rows = [];
    // UX fixture profile. Larger exports belong in application-specific background jobs.
    for (let page = 1; page <= 100; page++) {
        const result = await request(filters, {...order, page, size: 100});
        if (result.total > 10000 || result.page !== page) throw new Error('Export unavailable');
        rows.push(...result.rows);
        if (rows.length === result.total) return rows;
    }
    throw new Error('Incomplete export');
}
