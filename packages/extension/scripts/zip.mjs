/*
 * Nonogram Revisited. GPL-3.0-or-later; see LICENSE.
 * Packages the built extension into a clean store-ready ZIP archive.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');
const zipPath = path.join(root, 'nonogram-revisited-extension.zip');

const REQUIRED_FILES = [
  'manifest.json',
  'service-worker.js',
  'sidepanel.html',
  'sidepanel.js',
  'worker.js',
  'styles.css',
  'icons/icon-16.png',
  'icons/icon-48.png',
  'icons/icon-128.png',
];

function collectFiles(dir, base = '') {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(full, rel));
    } else {
      files.push(rel);
    }
  }
  return files;
}

if (!fs.existsSync(distDir)) {
  console.error('Dist directory missing. Run build first.');
  process.exit(1);
}

for (const rel of REQUIRED_FILES) {
  const full = path.join(distDir, rel);
  if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
    console.error(`Missing or empty required dist file: ${rel}`);
    process.exit(1);
  }
}

const distFiles = collectFiles(distDir);
const disallowed = distFiles.filter(
  (rel) => rel.endsWith('.map') || rel.endsWith('.md') || !REQUIRED_FILES.includes(rel),
);
if (disallowed.length > 0) {
  console.error(`Disallowed files in dist/: ${disallowed.join(', ')}`);
  process.exit(1);
}

if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

console.log('Packaging extension into ZIP...');
const command = `powershell -Command "Compress-Archive -Path '${distDir}\\*' -DestinationPath '${zipPath}' -Force"`;
execSync(command, { stdio: 'inherit' });

console.log(`Extension packaged successfully: ${zipPath}`);
