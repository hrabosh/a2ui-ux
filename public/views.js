import {viewState} from './explorer.js';

// A host supplies authentication and routes. Only server-rendered, revalidated views produce HTML.
export function viewClient(base, csrf) {
    if (!/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+$/.test(base)) throw new Error('Invalid views URL');
    async function request(path, method = 'GET', body) {
        const response = await fetch(base + path, {
            method, mode: 'same-origin', cache: 'no-store',
            headers: {'Content-Type': 'application/json', 'X-A2UI': '1', 'X-CSRF-Token': csrf},
            body: JSON.stringify(body),
        });
        if (!response.ok) {
            const error = new Error((await response.json().catch(() => ({}))).error ?? 'View request failed.');
            error.status = response.status;
            throw error;
        }
        return response.json();
    }
    const path = id => '/' + encodeURIComponent(id);
    return {
        list: () => request(''),
        load: (id, version) => request(path(id) + (version ? '?revision=' + encodeURIComponent(version) : '')),
        save: (name, blocks, root, current = null) => request(current ? path(current.id) : '', current ? 'PUT' : 'POST',
            {name, expectedRevision: current?.revision ?? 0, version: 1, blocks, state: viewState(root)}),
        remove: ({id, revision}) => request(path(id), 'DELETE', {expectedRevision: revision}),
    };
}
