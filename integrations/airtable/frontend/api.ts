/**
 * The Polar Rank REST API (https://polarrank.ai/api/v1), called from the extension with the API key the user pasted.
 * Every answer is {ok, data} or {ok: false, error}; an error keeps the API's own message.
 */

export const API_BASE = 'https://polarrank.ai';

export type Site = {id: string; name: string; url: string};
export type Keyword = {
    id: string;
    keyword: string;
    volume: number | null;
    difficulty: number | null;
    intent: string | null;
    status: string;
    scheduled_for: string | null;
    article_id: string | null;
};
export type Article = {
    id: string;
    title: string | null;
    keyword: string;
    status: string;
    meta_description: string | null;
    word_count: number | null;
    cover_image_url: string | null;
    scheduled_for: string | null;
    published_at: string | null;
    created_at: string;
};
export type Publication = {
    integration: string;
    kind: string;
    status: string;
    url: string | null;
    error: string | null;
};

export class ApiError extends Error {
    constructor(message: string, readonly status: number) {
        super(message);
    }
}

type Envelope<T> = {ok: true; data: T} | {ok: false; error: string};

export class PolarRank {
    constructor(private readonly key: string, private readonly base = API_BASE) {}

    private async call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
        const res = await fetch(`${this.base}/api/v1/${path}`, {
            method,
            headers: {
                Authorization: `Bearer ${this.key}`,
                ...(body === undefined ? {} : {'Content-Type': 'application/json'}),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        const json = (await res.json().catch(() => null)) as Envelope<T> | null;
        if (!json) throw new ApiError(`Polar Rank answered ${res.status}`, res.status);
        if (!json.ok) throw new ApiError(json.error, res.status);
        return json.data;
    }

    async sites(): Promise<Site[]> {
        return (await this.call<{sites: Site[]}>('GET', 'sites')).sites;
    }

    async keywords(siteId: string): Promise<Keyword[]> {
        return (await this.call<{keywords: Keyword[]}>('GET', `sites/${siteId}/keywords`)).keywords;
    }

    async articles(siteId: string): Promise<Article[]> {
        return (await this.call<{articles: Article[]}>('GET', `sites/${siteId}/articles`)).articles;
    }

    async publications(articleId: string): Promise<Publication[]> {
        return (await this.call<{publications: Publication[]}>('GET', `articles/${articleId}`))
            .publications;
    }

    /** The API takes at most 200 keywords per call and skips ones the site already has. Returns how many were new. */
    async addKeywords(siteId: string, keywords: string[]): Promise<number> {
        let added = 0;
        for (let i = 0; i < keywords.length; i += 200) {
            const batch = keywords.slice(i, i + 200);
            added += (
                await this.call<{added: number}>('POST', `sites/${siteId}/keywords`, {
                    keywords: batch,
                })
            ).added;
        }
        return added;
    }
}
