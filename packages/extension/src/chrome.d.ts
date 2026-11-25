/*
 * Nonogram Revisited. GPL-3.0-or-later; see LICENSE.
 * The small slice of the Chrome extension API this extension uses.
 * Declared locally so the package needs no @types dependency.
 */

declare namespace chrome {
  namespace runtime {
    interface InstalledDetails {
      reason: string;
    }

    const onInstalled: {
      addListener(callback: (details: InstalledDetails) => void): void;
    };
    const onStartup: {
      addListener(callback: () => void): void;
    };

    function getURL(path: string): string;
  }

  namespace storage {
    interface StorageArea {
      get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    }

    const local: StorageArea;
  }

  namespace sidePanel {
    function setPanelBehavior(options: { openPanelOnActionClick: boolean }): Promise<void>;
  }
}
