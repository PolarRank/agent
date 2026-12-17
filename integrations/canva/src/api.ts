/**
 * The Polar Rank REST API, called straight from the app with the OAuth access token Canva holds for the user.
 * The token is a site-bound Polar Rank API key, so the user only ever sees the website they allowed.
 */

export type Site = { id: string; name: string; url: string };

export type Article = {
  id: string;
  title: string;
  keyword: string;
  status: string;
  metaDescription: string | null;
  coverImageUrl: string | null;
  wordCount: number | null;
  publishedAt: string | null;
  /** Monthly searches for the article's keyword, when Polar Rank has it. */
  searchVolume: number | null;
};

/** The API answered but refused (bad token, missing site, rate limit): its own message, and the HTTP status. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

type Envelope<T> = { ok: true; data: T } | { ok: false; error: string };

async function get<T>(base: string, token: string, path: string): Promise<T> {
  const res = await fetch(`${base}/api/v1/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!body)
    throw new ApiError(`Polar Rank answered ${res.status}`, res.status);
  if (!body.ok) throw new ApiError(body.error, res.status);
  return body.data;
}

export async function listSites(base: string, token: string): Promise<Site[]> {
  const data = await get<{ sites: Site[] }>(base, token, "sites");
  return data.sites.map(({ id, name, url }) => ({ id, name, url }));
}

type RawArticle = {
  id: string;
  title: string | null;
  keyword: string;
  status: string;
  meta_description: string | null;
  cover_image_url: string | null;
  word_count: number | null;
  published_at: string | null;
};
type RawKeyword = { article_id: string | null; volume: number | null };

/** Published articles, newest first, each with its keyword's search volume. */
export async function listPublishedArticles(
  base: string,
  token: string,
  siteId: string,
): Promise<Article[]> {
  const [articles, keywords] = await Promise.all([
    get<{ articles: RawArticle[] }>(
      base,
      token,
      `sites/${siteId}/articles?status=published`,
    ),
    get<{ keywords: RawKeyword[] }>(base, token, `sites/${siteId}/keywords`),
  ]);
  const volume = new Map(
    keywords.keywords
      .filter((k) => k.article_id)
      .map((k) => [k.article_id, k.volume]),
  );
  return articles.articles.map((a) => ({
    id: a.id,
    title: a.title || a.keyword,
    keyword: a.keyword,
    status: a.status,
    metaDescription: a.meta_description,
    coverImageUrl: a.cover_image_url,
    wordCount: a.word_count,
    publishedAt: a.published_at,
    searchVolume: volume.get(a.id) ?? null,
  }));
}
