import "@canva/app-ui-kit/styles.css";
import { TestAppI18nProvider } from "@canva/app-i18n-kit";
import { TestAppUiProvider } from "@canva/app-ui-kit";
import { createRoot } from "react-dom/client";
import { App } from "../src/intents/design_editor/app";
import data from "./polarrank-site.json";

const API = "https://polarrank.ai/api/v1/";
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
const realFetch = window.fetch.bind(window);
// The Polar Rank API answers from an export of Polar Rank's own site; cover images load from polarrank.ai.
window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (url.startsWith(`${API}sites/${data.site.id}/articles`)) return json({ ok: true, data: { articles: data.articles } });
  if (url.startsWith(`${API}sites/${data.site.id}/keywords`)) return json({ ok: true, data: { keywords: data.keywords } });
  if (url === `${API}sites`) return json({ ok: true, data: { sites: [data.site] } });
  if (init?.method === "HEAD") return new Response(null, { headers: { "content-type": "image/webp" } });
  return realFetch(input, init);
}) as typeof fetch;

(window as unknown as { __token: string | null }).__token = location.hash === "#signin" ? null : "rp_live_screenshot";

createRoot(document.getElementById("root")!).render(
  <TestAppI18nProvider>
    <TestAppUiProvider>
      <div style={{ height: "100vh" }}>
        <App />
      </div>
    </TestAppUiProvider>
  </TestAppI18nProvider>,
);
