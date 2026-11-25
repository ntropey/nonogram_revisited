/*
 * Nonogram Revisited. GPL-3.0-or-later; see LICENSE.
 * MV3 service worker. Holds no puzzle state; all progress lives in chrome.storage.local.
 * Configures the toolbar action to toggle the browser side panel.
 */

async function openPanelOnActionClick(): Promise<void> {
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  } catch (error) {
    console.error('Nonogram Revisited: could not set the side panel behavior.', error);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void openPanelOnActionClick();
});

chrome.runtime.onStartup.addListener(() => {
  void openPanelOnActionClick();
});
