// Headless screenshots of the real extension (Chromium, off-screen). Usage: node screenshots/shoot.mjs <path to playwright>
import path from 'node:path';
const {chromium} = await import(process.argv[2] ?? 'playwright');
const here = path.dirname(new URL(import.meta.url).pathname);
const page0 = `file://${path.join(here, 'out/index.html')}`;
const browser = await chromium.launch();
const ctx = await browser.newContext({viewport: {width: 520, height: 640}, deviceScaleFactor: 2, colorScheme: 'light'});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const shot = n => page.screenshot({path: path.join(here, `${n}.png`), fullPage: true});

await page.goto(page0);
await page.getByLabel('API key').fill('rp_live_••••••••••••••••');
await page.getByRole('button', {name: 'Check key'}).click();
await page.getByLabel('Website').waitFor();
await shot('1-connect');

await page.getByRole('button', {name: 'Save'}).click();
await page.getByRole('button', {name: 'Sync now'}).click();
await page.getByRole('status').waitFor();
await shot('2-synced');

await page.getByLabel('Column').selectOption({label: 'Topic'});
await page.getByRole('button', {name: 'Send keywords'}).click();
await page.getByText(/^Sent 4 keywords/).waitFor();
await shot('3-sent');
await browser.close();
if (errors.length) {
    console.error(errors);
    process.exit(1);
}
console.log('ok');
