/*
 * Nonogram Revisited. GPL-3.0-or-later; see LICENSE.
 * Captures the 400x820 side panel view and the 1280x800 Chrome Web Store editorial screenshot.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from './playwright-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const extensionPath = path.join(root, 'dist');
const screenshotsDir = path.join(root, 'screenshots');
const panelOutPath = path.join(screenshotsDir, 'sidepanel.png');
const storeOutPath = path.join(screenshotsDir, 'store-1280x800.png');
const iconPath = path.join(root, 'icons', 'icon-128.png');

async function populateSampleBoard(page) {
  const plan = await page.evaluate(async () => {
    const data = await chrome.storage.local.get('nonogram:state:v1');
    const state = data['nonogram:state:v1'];
    if (!state?.meta?.solution) return null;
    const { width, solution } = state.meta;
    const fillCells = [];
    const crossCells = [];

    // Complete first 3 rows authentically (fills + X marks) and fill partial blocks on rows 3..5
    for (let i = 0; i < Math.min(solution.length, width * 6); i++) {
      const r = Math.floor(i / width);
      if (r < 3) {
        if (solution[i] === 1) fillCells.push(i);
        else crossCells.push(i);
      } else if (solution[i] === 1 && (i % 3 !== 2)) {
        fillCells.push(i);
      } else if (solution[i] === 0 && r === 3 && i % 2 === 0) {
        crossCells.push(i);
      }
    }
    return { fillCells, crossCells, selected: width * 3 + 4 };
  });

  if (!plan) return;

  await page.locator('#fill').click();
  for (const idx of plan.fillCells) {
    await page.locator(`.cell[data-cell="${idx}"]`).click();
  }

  await page.locator('#cross').click();
  for (const idx of plan.crossCells) {
    await page.locator(`.cell[data-cell="${idx}"]`).click();
  }

  await page.locator('#fill').click();
  // Select an open cell so the crosshair highlight shows clearly without altering its mark
  await page.locator(`.cell[data-cell="${plan.selected}"]`).focus();
  await page.keyboard.press('ArrowRight');
}

function buildStoreHtml(iconDataUrl, panelDataUrl) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <style>
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        width: 1280px;
        height: 800px;
        overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
        background: #f4f6fb;
        color: #16203a;
      }
      .frame {
        display: flex;
        width: 1280px;
        height: 800px;
      }
      .editorial {
        position: relative;
        width: 880px;
        height: 800px;
        padding: 64px 68px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        background:
          radial-gradient(circle at 14% 16%, rgba(10, 132, 198, 0.11), transparent 46%),
          radial-gradient(circle at 86% 84%, rgba(61, 198, 242, 0.14), transparent 48%),
          #f4f6fb;
        border-right: 1px solid #d5dcea;
      }
      .badge {
        display: inline-flex;
        align-items: center;
        gap: 12px;
        align-self: flex-start;
        padding: 10px 18px 10px 12px;
        background: #ffffff;
        border: 1px solid #d5dcea;
        border-radius: 999px;
        box-shadow: 0 2px 10px rgba(16, 32, 58, 0.06);
      }
      .badge img {
        width: 30px;
        height: 30px;
        border-radius: 7px;
        display: block;
      }
      .badge span {
        font-size: 20px;
        font-weight: 700;
        letter-spacing: -0.01em;
      }
      .badge em {
        font-style: normal;
        color: #0a84c6;
      }
      .hero {
        max-width: 720px;
      }
      .eyebrow {
        margin: 0 0 18px;
        font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
        font-size: 14px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: #0a84c6;
      }
      h1 {
        margin: 0 0 22px;
        font-size: 54px;
        line-height: 1.08;
        font-weight: 800;
        letter-spacing: -0.025em;
        color: #16203a;
      }
      .sub {
        margin: 0 0 34px;
        font-size: 21px;
        line-height: 1.5;
        color: #5d6b86;
        max-width: 630px;
      }
      .pills {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
      }
      .pill {
        display: inline-flex;
        align-items: center;
        gap: 9px;
        padding: 11px 18px;
        background: #ffffff;
        border: 1px solid #d5dcea;
        border-radius: 999px;
        font-size: 16px;
        font-weight: 600;
        color: #16203a;
        box-shadow: 0 2px 8px rgba(16, 32, 58, 0.05);
      }
      .pill::before {
        content: '';
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #0a84c6;
      }
      .meta-strip {
        display: flex;
        align-items: center;
        gap: 26px;
        padding-top: 22px;
        border-top: 1px solid #d5dcea;
        font-size: 15px;
        color: #5d6b86;
      }
      .meta-strip strong {
        color: #16203a;
      }
      .panel-slot {
        width: 400px;
        height: 800px;
        flex: 0 0 400px;
        background: #ffffff;
        box-shadow: -8px 0 28px rgba(16, 32, 58, 0.09);
      }
      .panel-slot img {
        display: block;
        width: 400px;
        height: 800px;
      }
    </style>
  </head>
  <body>
    <div class="frame">
      <section class="editorial">
        <div class="badge">
          <img src="${iconDataUrl}" alt="">
          <span>Nonogram <em>Revisited</em></span>
        </div>

        <div class="hero">
          <p class="eyebrow">Browser Side Panel Picross</p>
          <h1>Offline Nonograms in Your Browser Side Panel</h1>
          <p class="sub">
            Pure logic picture puzzles built for focused breaks alongside any tab.
            Three grid sizes, five difficulty levels, X marks, and automatic local saving.
          </p>
          <div class="pills">
            <span class="pill">100% Offline Engine</span>
            <span class="pill">Unique Logic Solutions</span>
            <span class="pill">Zero Ads or Tracking</span>
          </div>
        </div>

        <div class="meta-strip">
          <span><strong>3 Sizes</strong> · 5×5, 10×10 &amp; 15×15</span>
          <span><strong>5 Levels</strong> · Easy to Extreme</span>
          <span><strong>X Marks</strong> · Mouse &amp; Keyboard</span>
        </div>
      </section>
      <div class="panel-slot">
        <img src="${panelDataUrl}" width="400" height="800" alt="Nonogram Revisited side panel">
      </div>
    </div>
  </body>
</html>`;
}

async function main() {
  const { chromium } = loadPlaywright();
  fs.mkdirSync(screenshotsDir, { recursive: true });

  const context = await chromium.launchPersistentContext('', {
    headless: false,
    viewport: { width: 400, height: 820 },
    deviceScaleFactor: 1,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
    ],
  });

  try {
    let worker = context.serviceWorkers()[0];
    if (!worker) {
      worker = await context.waitForEvent('serviceworker', { timeout: 15000 }).catch(() => null);
    }
    const workerUrl = worker?.url() ?? '';
    const base = workerUrl.startsWith('chrome-extension://')
      ? `chrome-extension://${new URL(workerUrl).host}`
      : null;
    if (!base) throw new Error('extension service worker did not start');

    const page = await context.newPage();
    await page.goto(`${base}/sidepanel.html`);
    await page.waitForSelector('.cell[data-cell]', { timeout: 15000 });
    await page.waitForTimeout(400);

    await populateSampleBoard(page);
    await page.waitForTimeout(250);
    await page.screenshot({ path: panelOutPath });
    console.log(`screenshot written: ${panelOutPath}`);

    await page.setViewportSize({ width: 400, height: 800 });
    await page.waitForTimeout(200);
    const panelBuffer = await page.screenshot({ type: 'png' });
    const panelDataUrl = `data:image/png;base64,${panelBuffer.toString('base64')}`;
    const iconDataUrl = `data:image/png;base64,${fs.readFileSync(iconPath).toString('base64')}`;

    const storePage = await context.newPage();
    await storePage.setViewportSize({ width: 1280, height: 800 });
    await storePage.setContent(buildStoreHtml(iconDataUrl, panelDataUrl));
    await storePage.waitForTimeout(150);
    await storePage.screenshot({ path: storeOutPath });
    console.log(`screenshot written: ${storeOutPath}`);
  } finally {
    await context.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
