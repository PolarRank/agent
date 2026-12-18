import assert from 'node:assert/strict';
import {it} from 'node:test';
import {sharedSettings} from '../frontend/settings';
import {SITE} from './fakes';

it('shares only website and sync settings and never reads or overwrites a legacy key', async () => {
    const store: Record<string, unknown> = {apiKey: 'legacy-key'};
    const reads = new Set<string>();
    const settings = () => sharedSettings({
        get(key) {
            reads.add(String(key));
            return store[String(key)];
        },
        async setPathsAsync(changes) {
            for (const {path, value} of changes) store[path.join('.')] = value;
        },
        async setAsync(key, value) {
            store[String(key)] = value;
        },
    });

    const first = settings();
    const site = {...SITE, apiKey: 'session-key'};
    const tables = {keywords: {tableId: 'tblKeywords', fields: {id: 'fldId'}}};
    const lastSync = '2026-12-17T08:15:00Z';
    await first.saveSite(site);
    await first.saveTables(tables);
    await first.setLastSync(lastSync);

    const next = settings();
    assert.deepEqual(reads, new Set(['siteId', 'siteName', 'tables', 'lastSync']));
    assert.deepEqual(store, {apiKey: 'legacy-key', siteId: SITE.id, siteName: SITE.name, tables, lastSync});
    assert.equal(next.siteId, SITE.id);
    assert.equal(next.siteName, SITE.name);
    assert.deepEqual(next.saved, tables);
    assert.equal(next.lastSync, lastSync);
});
