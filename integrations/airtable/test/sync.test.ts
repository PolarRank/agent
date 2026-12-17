import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {ApiError, PolarRank} from '../frontend/api';
import {ARTICLES, KEYWORDS} from '../frontend/schema';
import {ensureTable, SetupError} from '../frontend/tables';
import {keywordsFromCells, MAX_URL_LOOKUPS, plan, syncArticles, syncKeywords} from '../frontend/sync';
import {article, FakeBase, fakeApi, keyword, ok, SITE} from './fakes';

const api = () => new PolarRank('rp_live_test');

describe('table setup', () => {
    it('creates both tables once, then finds them by ID even after a rename', async () => {
        const base = new FakeBase();
        const k = await ensureTable(base, KEYWORDS, undefined);
        assert.equal(base.tables.length, 1);
        assert.deepEqual(base.tables[0]!.fields.map(f => f.name), KEYWORDS.fields.map(f => f.name));
        assert.equal(base.tables[0]!.fields[0]!.name, 'Keyword'); // primary field
        base.tables[0]!.name = 'My keywords';
        base.tables[0]!.fields[2]!.name = 'Stage';
        const again = await ensureTable(base, KEYWORDS, k.saved);
        assert.equal(base.tables.length, 1);
        assert.deepEqual(again.saved, k.saved);
    });

    it('recreates a deleted field, and refuses cleanly without permission', async () => {
        const base = new FakeBase();
        const a = await ensureTable(base, ARTICLES, undefined);
        const t = base.tables[0]!;
        t.fields = t.fields.filter(f => f.name !== 'Published URL');
        const fixed = await ensureTable(base, ARTICLES, a.saved);
        assert.notEqual(t.getFieldByNameIfExists('Published URL'), null);
        assert.notEqual(fixed.saved.fields.url, a.saved.fields.url);

        const locked = new FakeBase();
        locked.canCreateTable = false;
        await assert.rejects(ensureTable(locked, KEYWORDS, undefined), SetupError);
    });
});

describe('sync', () => {
    it('creates rows, then only updates what changed, in batches of 50, and never deletes', async () => {
        const base = new FakeBase();
        const {table, saved} = await ensureTable(base, KEYWORDS, undefined);
        const list = Array.from({length: 120}, (_, i) => keyword(i));
        const calls = fakeApi({[`GET sites/${SITE.id}/keywords`]: ok({keywords: list})});
        assert.deepEqual(await syncKeywords(api(), SITE.id, table, saved.fields), {created: 120, updated: 0});
        assert.deepEqual(base.tables[0]!.writes.map(w => w.size), [50, 50, 20]);
        assert.equal(calls[0]!.auth, 'Bearer rp_live_test');

        base.tables[0]!.records.push({id: 'recMine', cells: {[saved.fields.keyword!]: 'my own row'}});
        list[3] = keyword(3, {status: 'planned', scheduled_for: '2026-12-24'});
        fakeApi({[`GET sites/${SITE.id}/keywords`]: ok({keywords: list})});
        assert.deepEqual(await syncKeywords(api(), SITE.id, table, saved.fields), {created: 0, updated: 1});
        assert.equal(base.tables[0]!.cell(3, 'Status'), 'planned');
        assert.equal(base.tables[0]!.cell(3, 'Scheduled for'), '2026-12-24');
        assert.equal(base.tables[0]!.records.length, 121);
    });

    it('fills published URLs from the live publication, a capped number per sync', async () => {
        const base = new FakeBase();
        const {table, saved} = await ensureTable(base, ARTICLES, undefined);
        const list = [
            ...Array.from({length: MAX_URL_LOOKUPS + 5}, (_, i) => article(i)),
            article(900, {status: 'review', published_at: null}),
        ];
        const routes: Record<string, ReturnType<typeof ok>> = {[`GET sites/${SITE.id}/articles`]: ok({articles: list})};
        for (const a of list)
            routes[`GET articles/${a.id}`] = ok({
                article: a,
                publications: [
                    {integration: 'WordPress', kind: 'wordpress', status: 'failed', url: null, error: 'x'},
                    {integration: 'WordPress', kind: 'wordpress', status: 'published', url: `https://trailhead.example/${a.id}`, error: null},
                ],
            });
        const calls = fakeApi(routes);
        const first = await syncArticles(api(), SITE.id, table, saved.fields);
        assert.equal(first.created, list.length);
        assert.equal(first.pendingUrls, 5);
        assert.equal(calls.filter(c => c.path.startsWith('articles/')).length, MAX_URL_LOOKUPS);
        const t = base.tables[0]!;
        assert.equal(t.cell(0, 'Published URL'), 'https://trailhead.example/a0');
        assert.equal(t.cell(0, 'Published'), '2026-12-01');
        assert.equal(t.cell(0, 'Cover image URL'), 'https://polarrank.ai/media/c0');
        assert.equal(t.cell(list.length - 1, 'Published URL'), null);

        const second = fakeApi(routes);
        const again = await syncArticles(api(), SITE.id, table, saved.fields);
        assert.equal(again.updated, 5);
        assert.equal(again.pendingUrls, 0);
        assert.equal(second.filter(c => c.path.startsWith('articles/')).length, 5);
    });

    it('plans no write when nothing changed', () => {
        const ids = {id: 'f1', keyword: 'f2'};
        const rec = {id: 'r1', getCellValue: (f: string) => ({f1: 'k1', f2: 'x'})[f] ?? null};
        assert.deepEqual(plan([rec], [{id: 'k1', keyword: 'x'}], ids), {creates: [], updates: []});
    });
});

describe('sending keywords', () => {
    it('cleans a column into unique keywords, one per cell or line', () => {
        assert.deepEqual(
            keywordsFromCells(['  pour over  ratio ', 'Pour Over Ratio', null, 'cold brew\nespresso grind', 'a', 'x'.repeat(121)]),
            ['pour over ratio', 'cold brew', 'espresso grind']);
    });

    it('posts at most 200 per call and returns how many were new', async () => {
        const calls = fakeApi({
            [`POST sites/${SITE.id}/keywords`]: body => ok({added: Math.floor((body as {keywords: string[]}).keywords.length / 2)}),
        });
        const list = Array.from({length: 450}, (_, i) => `kw ${i}`);
        assert.equal(await api().addKeywords(SITE.id, list), 100 + 100 + 25);
        assert.deepEqual(calls.map(c => (c.body as {keywords: string[]}).keywords.length), [200, 200, 50]);
    });

    it("surfaces the API's own error and status", async () => {
        fakeApi({'GET sites': {status: 401, body: {ok: false, error: 'Invalid API key'}}});
        const e = await api().sites().catch(x => x);
        assert.ok(e instanceof ApiError);
        assert.equal(e.message, 'Invalid API key');
        assert.equal(e.status, 401);
    });
});
