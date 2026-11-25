/*
 * Nonogram Revisited. GPL-3.0-or-later; see LICENSE.
 * Rasterizes the app SVG into persisted PNG icons and copies them into dist/icons.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from './playwright-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const sourceIconDir = path.join(root, 'icons');
const distIconDir = path.join(root, 'dist', 'icons');
const svgPath = path.resolve(root, '../app/public/icon.svg');

const SIZES = [16, 48, 128];

async function main() {
  const { chromium } = loadPlaywright();
  const svg = fs.readFileSync(svgPath, 'utf8');
  fs.mkdirSync(sourceIconDir, { recursive: true });
  fs.mkdirSync(distIconDir, { recursive: true });

  const browser = await chromium.launch();
  try {
    for (const size of SIZES) {
      const page = await browser.newPage({
        viewport: { width: size, height: size },
        deviceScaleFactor: 1,
      });
      await page.setContent(
        `<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`,
      );
      const fileName = `icon-${size}.png`;
      const sourcePath = path.join(sourceIconDir, fileName);
      const distPath = path.join(distIconDir, fileName);
      await page.screenshot({ path: sourcePath, omitBackground: true });
      fs.copyFileSync(sourcePath, distPath);
      await page.close();
      console.log(fileName);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
