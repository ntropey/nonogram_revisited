/*
 * Nonogram Revisited. GPL-3.0-or-later; see LICENSE.
 * Validated chrome.storage.local persistence. Every read and write is awaited; failures never break play.
 */
import { clampLevel, clampSize, type CellMark, type GameState, type GridSize, type ToolMode } from './state';
import type { PuzzleMeta } from './protocol';

export const GAME_KEY = 'nonogram:state:v1';
export const SETTINGS_KEY = 'nonogram:settings:v1';

export interface Settings {
  version: 1;
  size: GridSize;
  level: number;
}

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  size: 10,
  level: 2,
};

function freshSettings(): Settings {
  return {
    version: 1,
    size: DEFAULT_SETTINGS.size,
    level: DEFAULT_SETTINGS.level,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isClueList(value: unknown, expectedLen: number, maxClue: number): value is number[][] {
  if (!Array.isArray(value) || value.length !== expectedLen) return false;
  for (const line of value) {
    if (!Array.isArray(line) || line.length === 0) return false;
    for (const n of line) {
      if (!Number.isInteger(n) || n < 0 || n > maxClue) return false;
    }
  }
  return true;
}

function isSolutionArray(value: unknown, length: number): value is (0 | 1)[] {
  if (!Array.isArray(value) || value.length !== length) return false;
  for (const item of value) {
    if (item !== 0 && item !== 1) return false;
  }
  return true;
}

/**
 * Strictly validates cell states: 0 = empty, 1 = filled, 2 = crossed X.
 */
function isCellMarkArray(value: unknown, length: number): value is CellMark[] {
  if (!Array.isArray(value) || value.length !== length) return false;
  for (const item of value) {
    if (item !== 0 && item !== 1 && item !== 2) return false;
  }
  return true;
}

function isToolMode(value: unknown): value is ToolMode {
  return value === 'fill' || value === 'cross' || value === 'erase';
}

function isPuzzleMeta(value: unknown): value is PuzzleMeta {
  if (!isRecord(value)) return false;
  const width = value.width;
  const height = value.height;
  if (typeof width !== 'number' || (width !== 5 && width !== 10 && width !== 15)) return false;
  if (typeof height !== 'number' || height !== width) return false;
  if (!isClueList(value.rowClues, height, width)) return false;
  if (!isClueList(value.colClues, width, height)) return false;
  if (!isSolutionArray(value.solution, width * height)) return false;
  if (typeof value.level !== 'number' || !Number.isInteger(value.level) || value.level < 1 || value.level > 5) {
    return false;
  }
  if (typeof value.score !== 'number' || !Number.isFinite(value.score) || value.score < 0) return false;
  if (typeof value.seed !== 'number' || !Number.isFinite(value.seed)) return false;
  return true;
}

function restoreGame(value: unknown): GameState | null {
  if (!isRecord(value)) return null;
  if (!isPuzzleMeta(value.meta)) return null;
  const cellCount = value.meta.width * value.meta.height;
  if (!isCellMarkArray(value.cells, cellCount)) return null;
  const selected = value.selected;
  if (typeof selected !== 'number' || !Number.isInteger(selected) || selected < -1 || selected >= cellCount) {
    return null;
  }
  if (!isToolMode(value.mode)) return null;
  if (typeof value.checked !== 'boolean') return null;
  const elapsedMs = value.elapsedMs;
  if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;

  return {
    meta: {
      width: value.meta.width,
      height: value.meta.height,
      rowClues: value.meta.rowClues.map((r) => r.slice()),
      colClues: value.meta.colClues.map((c) => c.slice()),
      solution: value.meta.solution.slice(),
      level: value.meta.level,
      score: value.meta.score,
      seed: value.meta.seed,
    },
    cells: value.cells.slice(),
    selected,
    mode: value.mode,
    elapsedMs,
    checked: value.checked,
  };
}

function restoreSettings(value: unknown): Settings | null {
  if (!isRecord(value)) return null;
  const size = Number(value.size);
  const level = Number(value.level);
  if (!Number.isInteger(size) || !Number.isInteger(level)) return null;
  return {
    version: 1,
    size: clampSize(size),
    level: clampLevel(level),
  };
}

export async function loadGame(): Promise<GameState | null> {
  try {
    const data = await chrome.storage.local.get(GAME_KEY);
    return restoreGame(data[GAME_KEY]);
  } catch {
    return null;
  }
}

export async function saveGame(game: GameState): Promise<boolean> {
  try {
    await chrome.storage.local.set({ [GAME_KEY]: game });
    return true;
  } catch {
    return false;
  }
}

export async function loadSettings(): Promise<Settings> {
  try {
    const data = await chrome.storage.local.get(SETTINGS_KEY);
    return restoreSettings(data[SETTINGS_KEY]) ?? freshSettings();
  } catch {
    return freshSettings();
  }
}

export async function saveSettings(settings: Settings): Promise<boolean> {
  try {
    await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
    return true;
  } catch {
    return false;
  }
}
