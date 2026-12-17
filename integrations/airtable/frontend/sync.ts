/**
 * One-way sync from Polar Rank into a table: a row per Polar Rank ID, created when new, updated only when a value
 * changed, never deleted (rows the user added or kept stay put). Written against a small table interface so it runs
 * the same on an Airtable table and on a test fake.
 */
import type {PolarRank} from './api';
import type {Row} from './schema';
import {articleRow, keywordRow} from './schema';

/** FieldSpec.key -> Airtable field ID. */
export type FieldIds = Record<string, string>;

export interface RecordLike {
    id: string;
    getCellValue(fieldId: string): unknown;
}
export interface TableLike {
    selectRecordsAsync(opts: {fields: string[]}): Promise<{
        records: readonly RecordLike[];
        unloadData(): void;
    }>;
    createRecordsAsync(records: Array<{fields: Record<string, unknown>}>): Promise<unknown>;
    updateRecordsAsync(records: Array<{id: string; fields: Record<string, unknown>}>): Promise<void>;
}

/** Airtable accepts at most 50 records per write. */
export const BATCH = 50;
/** Published URLs need one API call per article; keep a sync well under the API's 120 calls a minute. */
export const MAX_URL_LOOKUPS = 40;

const norm = (v: unknown) => (v === undefined || v === '' ? null : v);

const cells = (row: Row, ids: FieldIds) =>
    Object.fromEntries(Object.entries(row).map(([k, v]) => [ids[k], v]));

export type Plan = {
    creates: Array<{fields: Record<string, unknown>}>;
    updates: Array<{id: string; fields: Record<string, unknown>}>;
};

export function plan(existing: readonly RecordLike[], rows: Row[], ids: FieldIds): Plan {
    const byId = new Map<string, RecordLike>();
    for (const r of existing) {
        const id = norm(r.getCellValue(ids.id));
        if (typeof id === 'string' && !byId.has(id)) byId.set(id, r);
    }
    const out: Plan = {creates: [], updates: []};
    for (const row of rows) {
        const rec = byId.get(String(row.id));
        if (!rec) {
            out.creates.push({fields: cells(row, ids)});
            continue;
        }
        const changed = Object.entries(row).filter(
            ([k, v]) => norm(rec.getCellValue(ids[k])) !== norm(v),
        );
        if (changed.length) out.updates.push({id: rec.id, fields: cells(Object.fromEntries(changed), ids)});
    }
    return out;
}

export async function write(table: TableLike, p: Plan) {
    for (let i = 0; i < p.creates.length; i += BATCH)
        await table.createRecordsAsync(p.creates.slice(i, i + BATCH));
    for (let i = 0; i < p.updates.length; i += BATCH)
        await table.updateRecordsAsync(p.updates.slice(i, i + BATCH));
    return {created: p.creates.length, updated: p.updates.length};
}

async function load(table: TableLike, ids: FieldIds) {
    const q = await table.selectRecordsAsync({fields: Object.values(ids)});
    const records = [...q.records];
    return {records, done: () => q.unloadData()};
}

export async function syncKeywords(api: PolarRank, siteId: string, table: TableLike, ids: FieldIds) {
    const keywords = await api.keywords(siteId);
    const {records, done} = await load(table, ids);
    try {
        return await write(table, plan(records, keywords.map(keywordRow), ids));
    } finally {
        done();
    }
}

/** Articles, with the live URL looked up for published ones that don't have it in the table yet. */
export async function syncArticles(api: PolarRank, siteId: string, table: TableLike, ids: FieldIds) {
    const articles = await api.articles(siteId);
    const {records, done} = await load(table, ids);
    try {
        const known = new Map<string, string>();
        for (const r of records) {
            const id = norm(r.getCellValue(ids.id));
            const url = norm(r.getCellValue(ids.url));
            if (typeof id === 'string' && typeof url === 'string') known.set(id, url);
        }
        const lookups = articles
            .filter(a => a.status === 'published' && !known.has(a.id))
            .slice(0, MAX_URL_LOOKUPS);
        const found = new Map<string, string>();
        for (const a of lookups) {
            const live = (await api.publications(a.id)).find(p => p.url && p.status === 'published');
            if (live?.url) found.set(a.id, live.url);
        }
        const rows = articles.map(a => articleRow(a, found.get(a.id) ?? known.get(a.id) ?? null));
        const result = await write(table, plan(records, rows, ids));
        // published articles whose URL wasn't looked up this time (over the cap): the next sync gets them
        const unlooked = articles.filter(a => a.status === 'published' && !known.has(a.id)).length - lookups.length;
        return {...result, pendingUrls: unlooked};
    } finally {
        done();
    }
}

/**
 * Keywords from a column: one per cell, or one per line in a long-text cell. Trimmed, inner spaces collapsed,
 * duplicates (case-insensitive) and anything outside 2-120 characters dropped, as Polar Rank would.
 */
export function keywordsFromCells(values: Array<string | null>): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const v of values) {
        for (const line of (v ?? '').split(/\r?\n/)) {
            const k = line.trim().replace(/\s+/g, ' ');
            if (k.length < 2 || k.length > 120 || seen.has(k.toLowerCase())) continue;
            seen.add(k.toLowerCase());
            out.push(k);
        }
    }
    return out;
}
