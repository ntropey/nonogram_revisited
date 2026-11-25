# Nonogram Revisited — browser extension

Manifest V3 side panel extension. Offline Nonogram (Picross) puzzles, three grid sizes (5×5, 10×10, 15×15), five difficulty levels, X marks, timer.
No network calls, no ads, no tracking.

## Layout

| Path | Role |
|------|------|
| `manifest.json` | MV3 manifest, `sidePanel` + `storage` permissions, strict CSP |
| `src/service-worker.ts` | Sets `openPanelOnActionClick` on install and startup. Holds no state. |
| `src/sidepanel.ts` | Side panel controller: clue/grid rendering, pointer/keyboard input, timer, worker bridge |
| `src/state.ts` | Pure game state: cell marks (`0` empty, `1` filled, `2` crossed X), mode, selection, mistake checks |
| `src/storage.ts` | Validated `chrome.storage.local` reads and writes, fail-open |
| `src/worker.ts` | Puzzle worker. Runs the offline `@nonogram/core` generator off the UI thread |
| `src/protocol.ts` | Message contract between panel and worker |
| `src/links.ts` | Google Play, App Store, and site links |
| `src/styles.css` | Side panel styles, light and dark |
| `scripts/` | Build, icons, screenshot, verify, zip |

State lives in `chrome.storage.local` under `nonogram:state:v1` and `nonogram:settings:v1`.
The service worker is stateless, so a worker restart never loses progress.

## Commands

```bash
pnpm install          # once, from the repository root
pnpm --filter @nonogram/extension build      # bundle to dist/
pnpm --filter @nonogram/extension icons      # rasterize app SVG to PNG icons
pnpm --filter @nonogram/extension verify     # Playwright smoke test
pnpm --filter @nonogram/extension screenshot # store screenshot
pnpm --filter @nonogram/extension zip        # store-ready ZIP
pnpm --filter @nonogram/extension typecheck
```

`verify`, `screenshot`, and `icons` need Playwright. They use the local install when present and
otherwise fall back to `C:/dev/logisim_revisited/packages/app`, `C:/dev/app-store-screenshots`, or
`D:/dev/app-store-screenshots`.

## Load unpacked

1. `pnpm --filter @nonogram/extension build`
2. Open `chrome://extensions`, enable Developer mode.
3. Load unpacked, pick `packages/extension/dist`.
4. Click the toolbar action. The side panel opens.

## Store notes

- `offline_enabled` is set; the extension makes no requests at runtime.
- Permissions are `sidePanel` and `storage` only.
- CSP blocks inline script, inline handlers, `eval`, and remote code.
- `screenshots/store-1280x800.png` is the 1280×800 Chrome Web Store listing capture, and `screenshots/sidepanel.png` is the 400×820 side panel capture.
