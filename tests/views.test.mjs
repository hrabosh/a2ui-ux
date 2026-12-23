import test from 'node:test';
import assert from 'node:assert/strict';
import {viewClient} from '../public/views.js';

test('publishes a definition and sends only the selected audience and current revision', async t => {
    const calls = [];
    t.mock.method(globalThis, 'fetch', async (path, options) => {
        calls.push([path, options.method, options.body && JSON.parse(options.body)]);
        assert.equal(options.headers['X-CSRF-Token'], 'test');
        return {ok: true, json: async () => ({})};
    });
    const client = viewClient('/library', 'test');
    const current = {id: 'report', revision: 3, audience: 'team', owner: true, tenant: 'ignore'};
    await client.share('Stock', [], {}, 'team');
    await client.load('report', 1, 'team');
    await client.access(current, true);
    await client.save('Updated', [], {}, current);
    await client.remove(current);
    await client.load('report');
    assert.deepEqual(calls.map(([path, method]) => [path, method]), [
        ['/library?audience=team', 'POST'],
        ['/library/report?audience=team&revision=1', 'GET'],
        ['/library/report?audience=team', 'PATCH'],
        ['/library/report?audience=team', 'PUT'],
        ['/library/report?audience=team', 'DELETE'],
        ['/library/report', 'GET'],
    ]);
    assert.equal(calls[0][2].membersCanEdit, false);
    assert.deepEqual(calls[2][2], {expectedRevision: 3, membersCanEdit: true});
    assert.equal(calls[3][2].expectedRevision, 3);
    assert.ok(!JSON.stringify(calls).includes('ignore'));
    assert.throws(() => client.share('Stock', [], {}, 'other'));
});
