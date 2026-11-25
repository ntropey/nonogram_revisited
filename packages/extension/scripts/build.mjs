/*
 * Nonogram Revisited. GPL-3.0-or-later; see LICENSE.
 * Building TS sources to the extension's dist folder using esbuild.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outdir = path.join(root, 'dist');
const sourceIconDir = path.join(root, 'icons');
const outIconDir = path.join(outdir, 'icons');
const ICON_FILES = ['icon-16.png', 'icon-48.png', 'icon-128.png'];

fs.rmSync(outdir, { recursive: true, force: true });
fs.mkdirSync(outdir, { recursive: true });

async function build() {
  console.log('Building Nonogram Revisited browser extension...');

  await esbuild.build({
    entryPoints: [
      path.join(root, 'src/service-worker.ts'),
      path.join(root, 'src/sidepanel.ts'),
      path.join(root, 'src/worker.ts'),
    ],
    bundle: true,
    minify: true,
    sourcemap: false,
    outdir,
    target: ['chrome114'],
    format: 'esm',
    loader: { '.ts': 'ts' },
    logLevel: 'info',
  });

  fs.copyFileSync(path.join(root, 'manifest.json'), path.join(outdir, 'manifest.json'));
  fs.copyFileSync(path.join(root, 'src/sidepanel.html'), path.join(outdir, 'sidepanel.html'));
  fs.copyFileSync(path.join(root, 'src/styles.css'), path.join(outdir, 'styles.css'));

  fs.mkdirSync(outIconDir, { recursive: true });
  for (const fileName of ICON_FILES) {
    const src = path.join(sourceIconDir, fileName);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing persisted icon ${src}. Run "pnpm --filter @nonogram/extension icons" first.`);
    }
    fs.copyFileSync(src, path.join(outIconDir, fileName));
  }

  console.log('Build finished successfully.');
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
