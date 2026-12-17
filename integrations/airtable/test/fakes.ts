/** An in-memory Airtable base and a Polar Rank API answering from canned data (invented, not a customer). */
import type {BaseLike, SyncTableLike} from '../frontend/tables';

let seq = 0;
const nextId = (p: string) => `${p}${(++seq).toString().padStart(14, '0')}`;

export class FakeTable implements SyncTableLike {
    id = nextId('tbl');
    fields: Array<{id: string; name: string; type: string}> = [];
    records: Array<{id: string; cells: Record<string, unknown>}> = [];
    writes: Array<{kind: 'create' | 'update'; size: number}> = [];
    canCreateRecords = true;
    canCreateField = true;
    constructor(public name: string, fields: Array<{name: string; type: string}>) {
        for (const f of fields) this.fields.push({id: nextId('fld'), ...f});
    }
    getFieldByIdIfExists(id: string) {
        return this.fields.find(f => f.id === id) ?? null;
    }
    getFieldByNameIfExists(name: string) {
        return this.fields.find(f => f.name === name) ?? null;
    }
    hasPermissionToCreateField() {
        return this.canCreateField;
    }
    hasPermissionToCreateRecords() {
        return this.canCreateRecords;
    }
    async createFieldAsync(name: string, type: never) {
        const f = {id: nextId('fld'), name, type: type as string};
        this.fields.push(f);
        return f;
    }
    async selectRecordsAsync(opts: {fields: string[]}) {
        for (const id of opts.fields) if (!this.getFieldByIdIfExists(id)) throw new Error(`No field ${id}`);
        return {
            records: this.records.map(r => ({
                id: r.id,
                getCellValue: (f: string) => r.cells[f] ?? null,
                getCellValueAsString: (f: string) => String(r.cells[f] ?? ''),
            })),
            unloadData: () => undefined,
        };
    }
    async createRecordsAsync(list: Array<{fields: Record<string, unknown>}>) {
        if (list.length > 50) throw new Error('Airtable takes at most 50 records per write');
        this.writes.push({kind: 'create', size: list.length});
        for (const r of list) this.records.push({id: nextId('rec'), cells: {...r.fields}});
        return [];
    }
    async updateRecordsAsync(list: Array<{id: string; fields: Record<string, unknown>}>) {
        if (list.length > 50) throw new Error('Airtable takes at most 50 records per write');
        this.writes.push({kind: 'update', size: list.length});
        for (const u of list) Object.assign(this.records.find(r => r.id === u.id)!.cells, u.fields);
    }
    cell(record: number, fieldName: string) {
        return this.records[record]!.cells[this.getFieldByNameIfExists(fieldName)!.id] ?? null;
    }
}

export class FakeBase implements BaseLike {
    tables: FakeTable[] = [];
    canCreateTable = true;
    getTableByIdIfExists(id: string) {
        return this.tables.find(t => t.id === id) ?? null;
    }
    getTableByNameIfExists(name: string) {
        return this.tables.find(t => t.name === name) ?? null;
    }
    hasPermissionToCreateTable() {
        return this.canCreateTable;
    }
    async createTableAsync(name: string, fields: Array<{name: string; type: never}>) {
        const t = new FakeTable(name, fields as Array<{name: string; type: string}>);
        this.tables.push(t);
        return t;
    }
}

export const SITE = {id: 's0000000-0000-4000-8000-000000000001', name: 'Trailhead Coffee', url: 'https://trailhead.example'};

export const keyword = (i: number, over: Record<string, unknown> = {}) => ({
    id: `k${i}`,
    keyword: `coffee keyword ${i}`,
    volume: 100 + i,
    difficulty: 20,
    intent: 'informational',
    status: 'idea',
    scheduled_for: null,
    article_id: null,
    ...over,
});

export const article = (i: number, over: Record<string, unknown> = {}) => ({
    id: `a${i}`,
    title: `Article ${i}`,
    keyword: `coffee keyword ${i}`,
    status: 'published',
    meta_description: `About ${i}`,
    word_count: 1500,
    cover_image_url: `https://polarrank.ai/media/c${i}`,
    scheduled_for: null,
    published_at: '2026-12-01T10:00:00.000Z',
    created_at: '2026-11-28T10:00:00.000Z',
    ...over,
});

type Reply = {status?: number; body: unknown};

/** fetch answering by "METHOD path" (path after /api/v1/), recording calls. */
export function fakeApi(routes: Record<string, Reply | ((body: unknown) => Reply)>) {
    const calls: Array<{method: string; path: string; auth: string | null; body: unknown}> = [];
    globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
        const method = init.method ?? 'GET';
        const path = url.replace(/^https:\/\/polarrank\.ai\/api\/v1\//, '');
        const body = init.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({method, path, auth: new Headers(init.headers).get('authorization'), body});
        const route = routes[`${method} ${path}`];
        const r = typeof route === 'function' ? route(body) : route ?? {status: 404, body: {ok: false, error: `No route ${method} ${path}`}};
        return {status: r.status ?? 200, json: async () => r.body} as Response;
    }) as typeof fetch;
    return calls;
}

export const ok = (data: unknown): Reply => ({body: {ok: true, data}});
