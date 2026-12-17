import { ApiError, listPublishedArticles, listSites } from "../api";
import { imageMimeType, statsLine } from "../insert";
import { FIRST, SITE, fakeFetch, okRoutes } from "./fixtures";

const BASE = "https://polarrank.test";

describe("Polar Rank API client", () => {
  it("sends the token as a bearer header and maps sites", async () => {
    const { calls } = fakeFetch(okRoutes);
    expect(await listSites(BASE, "rp_live_x")).toEqual([SITE]);
    expect(calls[0]?.url).toBe(`${BASE}/api/v1/sites`);
    expect(
      (calls[0]?.init?.headers as Record<string, string>).Authorization,
    ).toBe("Bearer rp_live_x");
  });

  it("lists published articles with their keyword's search volume", async () => {
    fakeFetch(okRoutes);
    const list = await listPublishedArticles(BASE, "t", SITE.id);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({
      title: FIRST.title,
      metaDescription: FIRST.meta_description,
      coverImageUrl: FIRST.cover_image_url,
      wordCount: 1840,
      searchVolume: 2900,
    });
    expect(list[1]?.searchVolume).toBeNull();
  });

  it("surfaces the API's own error with its status", async () => {
    fakeFetch({
      "/api/v1/sites": {
        status: 401,
        body: { ok: false, error: "Invalid API key" },
      },
    });
    const err = await listSites(BASE, "bad").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ message: "Invalid API key", status: 401 });
  });

  it("reads the cover's MIME type and refuses types Canva can't take", async () => {
    fakeFetch({
      "/a.png": { headers: { "content-type": "image/png; charset=binary" } },
      "/b.gif": { headers: { "content-type": "image/gif" } },
    });
    expect(await imageMimeType("https://x/a.png")).toBe("image/png");
    await expect(imageMimeType("https://x/b.gif")).rejects.toThrow("image/gif");
  });

  it("builds a stats line from the stats Polar Rank has", () => {
    const labels = {
      keyword: (k: string) => `K:${k}`,
      searches: (n: number) => `S:${n}`,
      words: (n: number) => `W:${n}`,
      published: (d: Date) => `P:${d.toISOString().slice(0, 10)}`,
    };
    const base = {
      id: "1",
      title: "T",
      keyword: "kw",
      status: "published",
      metaDescription: null,
      coverImageUrl: null,
    };
    expect(
      statsLine(
        {
          ...base,
          wordCount: 900,
          publishedAt: "2026-12-02T09:00:00Z",
          searchVolume: 70,
        },
        labels,
      ),
    ).toBe("K:kw · S:70 · W:900 · P:2026-12-02");
    expect(
      statsLine(
        { ...base, wordCount: null, publishedAt: null, searchVolume: null },
        labels,
      ),
    ).toBe("K:kw");
  });
});
