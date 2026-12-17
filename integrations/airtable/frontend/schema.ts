/**
 * The two tables the extension keeps in sync. They are created by the extension on the user's request, and
 * remembered by table and field IDs in globalConfig, so renaming a table or a field doesn't break the sync.
 */
import type {Article, Keyword} from './api';

export type FieldSpec = {
    key: string;
    name: string;
    type: 'singleLineText' | 'multilineText' | 'number' | 'date' | 'url';
    options?: Record<string, unknown>;
};
export type TableSpec = {key: 'keywords' | 'articles'; name: string; fields: FieldSpec[]};

const NUMBER = {precision: 0};
const DATE = {dateFormat: {name: 'iso'}};

export const KEYWORDS: TableSpec = {
    key: 'keywords',
    name: 'Polar Rank keywords',
    fields: [
        {key: 'keyword', name: 'Keyword', type: 'singleLineText'},
        {key: 'id', name: 'Polar Rank ID', type: 'singleLineText'},
        {key: 'status', name: 'Status', type: 'singleLineText'},
        {key: 'volume', name: 'Monthly searches', type: 'number', options: NUMBER},
        {key: 'difficulty', name: 'Difficulty', type: 'number', options: NUMBER},
        {key: 'intent', name: 'Intent', type: 'singleLineText'},
        {key: 'scheduled', name: 'Scheduled for', type: 'date', options: DATE},
        {key: 'article', name: 'Article ID', type: 'singleLineText'},
    ],
};

export const ARTICLES: TableSpec = {
    key: 'articles',
    name: 'Polar Rank articles',
    fields: [
        {key: 'title', name: 'Title', type: 'singleLineText'},
        {key: 'id', name: 'Polar Rank ID', type: 'singleLineText'},
        {key: 'status', name: 'Status', type: 'singleLineText'},
        {key: 'keyword', name: 'Keyword', type: 'singleLineText'},
        {key: 'description', name: 'Meta description', type: 'multilineText'},
        {key: 'words', name: 'Word count', type: 'number', options: NUMBER},
        {key: 'created', name: 'Created', type: 'date', options: DATE},
        {key: 'scheduled', name: 'Scheduled for', type: 'date', options: DATE},
        {key: 'published', name: 'Published', type: 'date', options: DATE},
        {key: 'url', name: 'Published URL', type: 'url'},
        {key: 'cover', name: 'Cover image URL', type: 'url'},
    ],
};

/** A row keyed by FieldSpec.key; values are already in the cell format Airtable expects. */
export type Row = Record<string, string | number | null>;

/** YYYY-MM-DD for a date field, from a date or a timestamp. */
const day = (v: string | null) => (v ? v.slice(0, 10) : null);

export const keywordRow = (k: Keyword): Row => ({
    keyword: k.keyword,
    id: k.id,
    status: k.status,
    volume: k.volume,
    difficulty: k.difficulty,
    intent: k.intent,
    scheduled: day(k.scheduled_for),
    article: k.article_id,
});

export const articleRow = (a: Article, url: string | null): Row => ({
    title: a.title || a.keyword,
    id: a.id,
    status: a.status,
    keyword: a.keyword,
    description: a.meta_description,
    words: a.word_count,
    created: day(a.created_at),
    scheduled: day(a.scheduled_for),
    published: day(a.published_at),
    url,
    cover: a.cover_image_url,
});
