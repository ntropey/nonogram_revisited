/*
 * Nonogram Revisited. GPL-3.0-or-later; see LICENSE.
 * Playwright smoke test: loads the built extension, verifies board & clue rendering,
 * placing Filled (1) and Crossed X (2) cells, chrome.storage.local persistence across reload,
 * row-bounded arrow navigation, keyboard Space/X shortcuts, and #confirm-modal Escape dismissal.
 */
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from './playwright-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, '../dist');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/** Chrome derives the extension ID from the first 32 hex chars of the MD5 of the load path. */
function extensionId(loadPath) {
  const hex = createHash('md5').update(loadPath).digest('hex').slice(0, 32);
  return hex.replace(/[0-9a-f]/g, (char) => String.fromCharCode(97 + parseInt(char, 16)));
}

async function main() {
  const { chromium } = loadPlaywright();
  const context = await chromium.launchPersistentContext('', {
    headless: false,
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
    const origin = workerUrl.startsWith('chrome-extension://')
      ? `chrome-extension://${new URL(workerUrl).host}`
      : `chrome-extension://${extensionId(extensionPath)}`;
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await page.goto(`${origin}/sidepanel.html`);
    try {
      await page.waitForSelector('.cell[data-cell]', { timeout: 15000 });
    } catch (error) {
      console.error('page errors:', errors);
      console.error('status:', await page.locator('#status').textContent().catch(() => 'n/a'));
      console.error('html:', (await page.content()).slice(0, 600));
      throw error;
    }

    const totalCells = await page.locator('.cell[data-cell]').count();
    assert(totalCells === 100, `expected 100 cells for default 10x10 board, got ${totalCells}`);

    const rowClues = await page.locator('.clue.row').count();
    const colClues = await page.locator('.clue.col').count();
    assert(rowClues === 10 && colClues === 10, `expected 10 row & 10 col clues, got ${rowClues} and ${colClues}`);

    // Place a Filled cell at index 0 using default Fill mode
    await page.locator('.cell[data-cell="0"]').click();
    assert(
      await page.locator('.cell[data-cell="0"]').evaluate((el) => el.classList.contains('filled')),
      'cell 0 did not enter filled state',
    );

    // Switch to Mark X mode and place an X mark at index 1
    await page.locator('#cross').click();
    await page.locator('.cell[data-cell="1"]').click();
    assert(
      await page.locator('.cell[data-cell="1"]').evaluate((el) => el.classList.contains('crossed')),
      'cell 1 did not enter crossed state',
    );

    // Wait for debounced chrome.storage.local persistence
    await page.waitForTimeout(700);

    const storedBeforeReload = await page.evaluate(async () => {
      const data = await chrome.storage.local.get('nonogram:state:v1');
      return data['nonogram:state:v1'] ?? null;
    });
    assert(storedBeforeReload, 'no game state in chrome.storage.local');
    assert(storedBeforeReload.cells[0] === 1, `expected cells[0] === 1, got ${storedBeforeReload.cells[0]}`);
    assert(storedBeforeReload.cells[1] === 2, `expected cells[1] === 2, got ${storedBeforeReload.cells[1]}`);

    // Reload and verify both Filled (1) and Crossed X (2) survive
    await page.reload();
    await page.waitForSelector('.cell[data-cell]', { timeout: 15000 });

    const filledSurvives = await page
      .locator('.cell[data-cell="0"]')
      .evaluate((el) => el.classList.contains('filled'));
    const crossedSurvives = await page
      .locator('.cell[data-cell="1"]')
      .evaluate((el) => el.classList.contains('crossed'));
    assert(filledSurvives, 'filled cell 0 did not persist across reload');
    assert(crossedSurvives, 'crossed X cell 1 did not persist across reload');

    // Verify row-edge arrow navigation does not wrap across rows
    await page.locator('#fill').click();
    await page.locator('.cell[data-cell="9"]').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    const selectedAfterRight = await page.locator('.cell.selected').getAttribute('data-cell');
    assert(
      Number(selectedAfterRight) === 9,
      `ArrowRight wrapped across row boundary: expected 9, got ${selectedAfterRight}`,
    );

    // Verify Space fills and X marks X on focused cell
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    assert(
      await page.locator('.cell[data-cell="19"]').evaluate((el) => el.classList.contains('filled')),
      'Space did not fill focused cell 19',
    );
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('x');
    assert(
      await page.locator('.cell[data-cell="18"]').evaluate((el) => el.classList.contains('crossed')),
      'X key did not cross focused cell 18',
    );

    // Verify inline #confirm-modal replaces window.confirm and closes on Escape
    await page.locator('#new-puzzle').click();
    await page.waitForSelector('#confirm-modal:not([hidden])', { timeout: 3000 });
    const appInert = await page.locator('.app').evaluate((el) => el.inert === true);
    assert(appInert, '.app was not marked inert while confirm modal was open');
    await page.keyboard.press('Escape');
    const confirmHiddenAfterEsc = await page.locator('#confirm-modal').isHidden();
    assert(confirmHiddenAfterEsc, 'confirm modal did not close on Escape');

    const sizeOptions = await page.locator('#size option').count();
    const levelOptions = await page.locator('#level option').count();
    assert(sizeOptions === 3, `expected 3 grid sizes, got ${sizeOptions}`);
    assert(levelOptions === 5, `expected 5 levels, got ${levelOptions}`);

    assert(errors.length === 0, `console errors: ${errors.join(' | ')}`);

    console.log(
      `Smoke test passed: ${totalCells} cells, ${rowClues}x${colClues} clues, Filled (1) & Crossed X (2) persisted across reload, row-edge nav, keyboard shortcuts, & confirm modal verified.`,
    );
  } finally {
    await context.close();
  }
}

main().catch((error) => {
  console.error('Smoke test failed:', error);
  process.exit(1);
});
