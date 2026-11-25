/*
 * Nonogram Revisited. GPL-3.0-or-later; see LICENSE.
 * Resolves Playwright from the local package first, then shared local workspaces.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export function loadPlaywright() {
  const candidates = [
    () => require('playwright'),
    () => createRequire('C:/dev/logisim_revisited/packages/app/package.json')('@playwright/test'),
    () => require('C:/dev/app-store-screenshots/node_modules/playwright'),
    () => require('D:/dev/app-store-screenshots/node_modules/playwright'),
  ];

  for (const loader of candidates) {
    try {
      const mod = loader();
      if (mod?.chromium) return mod;
    } catch {
      // Try next fallback location
    }
  }

  throw new Error('Playwright not found in local install or fallback workspaces.');
}
