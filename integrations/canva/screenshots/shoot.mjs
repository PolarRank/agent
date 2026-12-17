// Headless screenshots of the real app (Chromium, off-screen). Usage: node screenshots/shoot.mjs <path to playwright>
import path from "node:path";
const { chromium } = await import(process.argv[2] ?? "playwright");
const here = path.dirname(new URL(import.meta.url).pathname);
const page0 = `file://${path.join(here, "out/index.html")}`;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shot = (n) => page.screenshot({ path: path.join(here, `${n}.png`) });

await page.goto(`${page0}#signin`);
await page.getByRole("button", { name: "Connect Polar Rank" }).waitFor();
await shot("1-connect");

await page.goto(`${page0}#list`);
await page.reload();
await page.getByText("How to Do Keyword Research for Buyer Intent: 6 Steps").first().waitFor();
await page.waitForLoadState("networkidle");
await shot("2-articles");

await page.getByRole("button", { name: "What Is AI Mode? How Your Business Gets Named in AI Answers" }).click();
await page.getByRole("button", { name: "Add everything to design" }).waitFor();
await page.waitForLoadState("networkidle");
await page.waitForTimeout(500);
await shot("3-article");

await page.getByRole("button", { name: "Add everything to design" }).click();
await page.getByText("Added to your design").waitFor();
await shot("4-added");
await browser.close();
if (errors.length) { console.error(errors); process.exit(1); }
console.log("ok");
