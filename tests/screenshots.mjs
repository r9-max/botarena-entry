// Regenerate screenshots/ from game/index.html using a local Chromium.
// Usage: node tests/screenshots.mjs
// Requires Playwright + Chromium available on the machine; the game itself
// has no dependencies. Set PLAYWRIGHT_MODULE / CHROME_PATH to override.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const outDir = join(root, 'screenshots');
mkdirSync(outDir, { recursive: true });

const candidates = [
  process.env.PLAYWRIGHT_MODULE,
  '/opt/muse/assets/spaces/ts-runtime/dist/node_modules/playwright/index.mjs',
  'playwright',
].filter(Boolean);
let chromium = null, lastErr = null;
for (const c of candidates) {
  try { ({ chromium } = await import(c)); if (chromium) break; }
  catch (e) { lastErr = e; }
}
if (!chromium) { console.error('Playwright not available:', lastErr && lastErr.message); process.exit(2); }

const chromePath = process.env.CHROME_PATH || '/opt/meta-chromium/chrome';
const launchOpts = { args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'] };
// Some provisioned Chromium builds require a WebGL domain-policy file at
// startup; pass it through when present on this machine.
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
if (existsSync(policyPath)) {
  const policy = readFileSync(policyPath);
  launchOpts.args.push(
    '--hatch-webgl-allowed-domains-file=' + policyPath,
    '--hatch-webgl-allowed-domains-sha256=' + createHash('sha256').update(policy).digest('hex'));
}
if (existsSync(chromePath)) launchOpts.executablePath = chromePath;
const browser = await chromium.launch(launchOpts);
const page = await browser.newPage({ viewport: { width: 1600, height: 1050 }, deviceScaleFactor: 1 });

const base = pathToFileURL(join(root, 'game', 'index.html')).href;
const shots = [
  ['01-arena.png', '?view=arena&seed=arena-001&a=adaptive&b=margin&step=18'],
  ['02-replay.png', '?view=replay&seed=arena-001&a=adaptive&b=margin&step=37'],
  ['03-leaderboard.png', '?view=leaderboard'],
  ['04-versions.png', '?view=versions'],
];
for (const [name, query] of shots) {
  await page.goto(base + query, { waitUntil: 'load' });
  await page.waitForTimeout(450);
  await page.screenshot({ path: join(outDir, name) });
  console.log('wrote', join('screenshots', name));
}
await browser.close();
