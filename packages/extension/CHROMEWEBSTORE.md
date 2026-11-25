# Chrome Web Store Listing — Nonogram Revisited — Picross

> Last Updated: 2026-11-25

## Store Listing

**Extension Name** [REQUIRED]
Nonogram Revisited — Picross

**Short Description** [REQUIRED]
Offline Nonogram & Picross puzzles in your browser side panel. Three grid sizes, five levels, X marks, timer. Zero ads.

**Detailed Description** [REQUIRED]
Play classic Nonogram (Picross / Griddlers) logic puzzles directly in your browser side panel without leaving your current tab.

Every puzzle is generated locally on your device and verified to have a single logical solution, with no guessing required.
Choose from three grid sizes (5×5, 10×10, and 15×15) and five difficulty levels ranging from Easy warm-ups to Extreme challenges.
Paint filled cells or cross out empty squares with X marks by clicking, dragging, right-clicking, or using full keyboard controls.
Check for mistakes anytime, follow dimmed completed row and column clues, and pause or resume without losing your board.
Works 100% offline with zero ads, zero accounts, and zero analytics.

How to play:
1. Click the Nonogram Revisited toolbar button to open the side panel.
2. Pick a grid size (5×5, 10×10, or 15×15) and difficulty level.
3. Click or drag cells to Fill (F), switch to Mark X (X or right-click) to rule out empty squares, or use Erase.
4. Use arrow keys with Space or Enter to fill and X to mark X from the keyboard.
5. Click Check whenever you want to spot any mistakes on the board.

Your current puzzle, filled cells, X marks, elapsed time, and size/difficulty preferences stay saved locally in your browser between sessions.

Website: https://nonogramrevisited.com/
Publisher: https://revisitedlabs.com/

**Category** [REQUIRED]
Fun

**Single Purpose** [REQUIRED]
Lets users play offline Nonogram (Picross) logic puzzles in the browser side panel.

**Primary Language** [REQUIRED]
English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `icons/icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 | ✅ Ready | `screenshots/store-1280x800.png` |
| Side Panel Reference | 400×820 | ✅ Ready | `screenshots/sidepanel.png` |

### Screenshot Notes
`screenshots/store-1280x800.png` presents the live Nonogram Revisited side panel alongside key benefits: 100% offline engine, unique logic solutions, and zero ads or tracking.

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `sidePanel` | permissions | Displays the Nonogram puzzle grid, clue gutters, mode controls, and timer inside Chrome's side panel when the user clicks the extension toolbar icon, allowing play alongside any open tab. |
| `storage` | permissions | Saves the player's current puzzle clues, filled cells, X marks, elapsed timer, and size/difficulty preferences locally via `chrome.storage.local` so progress persists across panel closes and browser restarts. |

No `host_permissions` are requested. The extension never accesses web page content or makes network requests.

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | No | No | — | No |
| Health info | No | No | — | No |
| Financial info | No | No | — | No |
| Authentication info | No | No | — | No |
| Personal communications | No | No | — | No |
| Location | No | No | — | No |
| Web history | No | No | — | No |
| User activity | No | No | — | No |
| Website content | No | No | — | No |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
https://nonogramrevisited.com/privacy/

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name** [REQUIRED]
Revisited Labs

**Contact Email** [REQUIRED]
<!-- Replace with the monitored Chrome Web Store publisher contact email before upload -->
support@revisitedlabs.com

**Support URL / Email** [RECOMMENDED]
https://nonogramrevisited.com/

**Homepage URL** [RECOMMENDED]
https://nonogramrevisited.com/

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.0.0 | 2026-11-25 | Initial release: offline side panel Nonogram board, 5×5/10×10/15×15 grid sizes, 5 difficulty levels, Fill/Mark X/Erase tools, mistake check, timer, and local progress persistence. | Draft |

## Review Notes

### Known Issues / Limitations
- Runs 100% offline; uses `chrome.storage.local` (not `chrome.storage.sync`), so no data leaves the user's device.
- Confirm before submitting that the Privacy Policy URL and Contact Email match the Chrome Web Store Developer Dashboard account.
