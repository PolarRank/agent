import { useFeatureSupport } from "@canva/app-hooks";
import { upload } from "@canva/asset";
import { addElementAtPoint } from "@canva/design";
import type { Feature } from "@canva/platform";
import { auth } from "@canva/user";
import { fireEvent, waitFor } from "@testing-library/react";
import { App } from "../app";
import { renderInTestProvider } from "../../../utils/test_render";
import {
  FIRST,
  SECOND,
  SITE,
  fakeFetch,
  okRoutes,
} from "../../../__tests__/fixtures";

jest.mock("@canva/app-hooks");

type Oauth = ReturnType<typeof auth.initOauth>;

function mockOauth(token: string | null) {
  const oauth = {
    getAccessToken: jest
      .fn()
      .mockResolvedValue(token ? { token, scope: new Set(["mcp"]) } : null),
    requestAuthorization: jest.fn().mockResolvedValue({ status: "completed" }),
    deauthorize: jest.fn().mockResolvedValue(undefined),
  };
  jest.mocked(auth.initOauth).mockReturnValue(oauth as unknown as Oauth);
  return oauth;
}

describe("Polar Rank for Canva", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest
      .mocked(useFeatureSupport)
      .mockReturnValue((fn: Feature) => fn === addElementAtPoint);
    jest.mocked(addElementAtPoint).mockResolvedValue(undefined);
    jest.mocked(upload).mockResolvedValue({
      ref: "asset-ref",
      whenUploaded: () => Promise.resolve(),
    } as unknown as Awaited<ReturnType<typeof upload>>);
  });

  it("asks a new user to connect, then runs Canva's OAuth flow with the mcp scope", async () => {
    const oauth = mockOauth(null);
    fakeFetch(okRoutes);
    const ui = renderInTestProvider(<App />);
    const connect = await ui.findByRole("button", {
      name: "Connect Polar Rank",
    });
    oauth.getAccessToken.mockResolvedValue({
      token: "rp_live_t",
      scope: new Set(["mcp"]),
    });
    fireEvent.click(connect);
    await waitFor(() =>
      expect(oauth.requestAuthorization).toHaveBeenCalledWith({
        scope: new Set(["mcp"]),
      }),
    );
    expect(await ui.findByText(FIRST.title)).toBeTruthy();
  });

  it("lists published articles, filters them, and inserts cover, title, description and stats", async () => {
    mockOauth("rp_live_t");
    const { calls } = fakeFetch(okRoutes);
    const ui = renderInTestProvider(<App />);
    expect(await ui.findByText(FIRST.title)).toBeTruthy();
    expect(ui.getByText(SECOND.title)).toBeTruthy();

    fireEvent.change(ui.getByPlaceholderText("Search your articles"), {
      target: { value: "cold brew" },
    });
    expect(ui.queryByText(FIRST.title)).toBeNull();
    fireEvent.change(ui.getByPlaceholderText("Search your articles"), {
      target: { value: "" },
    });

    fireEvent.click(ui.getByRole("button", { name: FIRST.title }));
    fireEvent.click(
      await ui.findByRole("button", { name: "Add everything to design" }),
    );
    expect(await ui.findByText("Added to your design")).toBeTruthy();

    expect(upload).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "image",
        url: FIRST.cover_image_url,
        mimeType: "image/png",
        aiDisclosure: "app_generated",
      }),
    );
    const added = jest.mocked(addElementAtPoint).mock.calls.map((c) => c[0]);
    expect(added).toEqual([
      expect.objectContaining({ type: "image", ref: "asset-ref" }),
      expect.objectContaining({
        type: "text",
        children: [FIRST.title],
        fontWeight: "bold",
      }),
      expect.objectContaining({
        type: "text",
        children: [FIRST.meta_description],
      }),
      expect.objectContaining({
        type: "text",
        children: [expect.stringContaining("2,900 searches/mo")],
      }),
    ]);
    expect(
      calls.every(
        (c) =>
          c.url.includes("/media/") ||
          (c.init?.headers as Record<string, string>).Authorization ===
            "Bearer rp_live_t",
      ),
    ).toBe(true);
  });

  it("drops a revoked connection so the user can connect again", async () => {
    const oauth = mockOauth("rp_live_revoked");
    fakeFetch({
      "/api/v1/sites": {
        status: 401,
        body: { ok: false, error: "Invalid API key" },
      },
    });
    const ui = renderInTestProvider(<App />);
    expect(await ui.findByText("Invalid API key")).toBeTruthy();
    expect(oauth.deauthorize).toHaveBeenCalled();
    expect(
      await ui.findByRole("button", { name: "Connect Polar Rank" }),
    ).toBeTruthy();
  });

  it("shows the empty state when nothing is published yet", async () => {
    mockOauth("rp_live_t");
    fakeFetch({
      ...okRoutes,
      [`/api/v1/sites/${SITE.id}/articles?status=published`]: {
        body: { ok: true, data: { articles: [] } },
      },
    });
    const ui = renderInTestProvider(<App />);
    expect(await ui.findByText(/No published articles yet/)).toBeTruthy();
  });
});
