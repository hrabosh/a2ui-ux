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
    function path(id, audience = 'private', revision) {
        if (!['private', 'team', 'organization'].includes(audience)) throw new Error('Invalid audience');
        const params = new URLSearchParams();
        if (audience !== 'private') params.set('audience', audience);
        if (revision) params.set('revision', revision);
        return (id ? '/' + encodeURIComponent(id) : '') + (params.size ? '?' + params : '');
    }
    const definition = (name, blocks, root) => ({name, version: 1, blocks, state: viewState(root)});
    return {
        list: () => request(''),
        load: (id, version, audience) => request(path(id, audience, version)),
        save: (name, blocks, root, current = null) => request(current ? path(current.id, current.audience) : '', current ? 'PUT' : 'POST',
            {...definition(name, blocks, root), expectedRevision: current?.revision ?? 0}),
        share(name, blocks, root, audience, membersCanEdit = false) {
            if (!['team', 'organization'].includes(audience)) throw new Error('Choose a shared audience');
            return request(path(null, audience), 'POST', {...definition(name, blocks, root), expectedRevision: 0, membersCanEdit});
        },
        access: ({id, revision, audience}, membersCanEdit) => request(path(id, audience), 'PATCH', {expectedRevision: revision, membersCanEdit}),
        remove: ({id, revision, audience}) => request(path(id, audience), 'DELETE', {expectedRevision: revision}),
    };
}
