/** Canned Polar Rank API answers for an example site (invented data, not a customer). */
export const SITE = {
  id: "5f0c1b9e-0000-4000-8000-000000000001",
  name: "Trailhead Coffee",
  url: "https://trailhead.example",
};

export const FIRST = {
  id: "a0000000-0000-4000-8000-000000000001",
  title: "How to Choose a Burr Grinder for Pour-Over",
  keyword: "burr grinder for pour over",
  status: "published",
  meta_description:
    "Flat or conical, hand or electric: what actually changes the cup.",
  cover_image_url:
    "https://polarrank.test/media/c0000000-0000-4000-8000-000000000001",
  word_count: 1840,
  published_at: "2026-12-02T09:00:00.000Z",
};

export const SECOND = {
  id: "a0000000-0000-4000-8000-000000000002",
  title: "Cold Brew Ratio Guide",
  keyword: "cold brew ratio",
  status: "published",
  meta_description: null,
  cover_image_url: null,
  word_count: 1210,
  published_at: "2026-11-20T09:00:00.000Z",
};

export const ARTICLES = [FIRST, SECOND];

export const KEYWORDS = [
  { article_id: FIRST.id, volume: 2900 },
  { article_id: null, volume: 50 },
];

type Reply = {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
};

/** A fetch that answers by URL suffix, and records every call. */
export function fakeFetch(routes: Record<string, Reply>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = jest.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const key = Object.keys(routes).find((k) => url.endsWith(k));
    const r = (key && routes[key]) || {
      status: 404,
      body: { ok: false, error: "No route" },
    };
    return {
      ok: (r.status ?? 200) < 400,
      status: r.status ?? 200,
      headers: new Headers(r.headers ?? {}),
      json: async () => r.body,
    } as Response;
  });
  global.fetch = fn as unknown as typeof fetch;
  return { fn, calls };
}

export const okRoutes = {
  "/api/v1/sites": { body: { ok: true, data: { sites: [SITE] } } },
  [`/api/v1/sites/${SITE.id}/articles?status=published`]: {
    body: { ok: true, data: { articles: ARTICLES } },
  },
  [`/api/v1/sites/${SITE.id}/keywords`]: {
    body: { ok: true, data: { keywords: KEYWORDS } },
  },
  "/media/c0000000-0000-4000-8000-000000000001": {
    headers: { "content-type": "image/png" },
  },
};
