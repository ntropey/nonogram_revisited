/*
 * Nonogram Revisited. GPL-3.0-or-later; see LICENSE.
 * Pure game state for the side panel: cells (0 = empty, 1 = filled, 2 = crossed X),
 * active tool mode, selection, mistake checks, completed-line detection, and timer formatting.
 */
import { cluesEqual, computeCluesFromLine } from '@nonogram/core';
import type { PuzzleMeta } from './protocol';

/** Cell mark stored in state & chrome.storage.local: 0 = empty, 1 = filled, 2 = crossed X. */
export type CellMark = 0 | 1 | 2;
export type ToolMode = 'fill' | 'cross' | 'erase';
export type NavKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';

export const CELL_EMPTY: CellMark = 0;
export const CELL_FILLED: CellMark = 1;
export const CELL_CROSSED: CellMark = 2;

export const SUPPORTED_SIZES = [5, 10, 15] as const;
export type GridSize = (typeof SUPPORTED_SIZES)[number];

export const LEVEL_NAMES = ['', 'Easy', 'Medium', 'Hard', 'Unfair', 'Extreme'] as const;

export interface GameState {
  meta: PuzzleMeta;
  /** Board cells in row-major order: 0 = empty, 1 = filled, 2 = crossed X. */
  cells: CellMark[];
  selected: number;
  mode: ToolMode;
  elapsedMs: number;
  checked: boolean;
}

export function clampSize(size: number): GridSize {
  if (size === 5 || size === 10 || size === 15) return size;
  return 10;
}

export function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return 2;
  return Math.min(5, Math.max(1, Math.round(level)));
}

export function levelName(level: number): string {
  return LEVEL_NAMES[clampLevel(level)] ?? 'Medium';
}

export function createGame(meta: PuzzleMeta, mode: ToolMode = 'fill'): GameState {
  return {
    meta,
    cells: new Array<CellMark>(meta.width * meta.height).fill(CELL_EMPTY),
    selected: -1,
    mode,
    elapsedMs: 0,
    checked: false,
  };
}

/** Total filled blocks in the puzzle solution. */
export function targetFilledCount(meta: PuzzleMeta): number {
  let total = 0;
  for (const bit of meta.solution) {
    if (bit === 1) total++;
  }
  return total;
}

/** Count of cells currently marked as filled (1). */
export function filledCount(game: GameState): number {
  let total = 0;
  for (const cell of game.cells) {
    if (cell === CELL_FILLED) total++;
  }
  return total;
}

/** True when the player has placed at least one filled cell or crossed X mark. */
export function hasProgress(game: GameState): boolean {
  return game.cells.some((c) => c !== CELL_EMPTY);
}

/** Target mark when starting a click/drag on `current` with `tool`. */
export function strokeTarget(current: CellMark, tool: ToolMode): CellMark {
  if (tool === 'erase') return CELL_EMPTY;
  const mark: CellMark = tool === 'fill' ? CELL_FILLED : CELL_CROSSED;
  return current === mark ? CELL_EMPTY : mark;
}

/** Apply `target` to `cells` indices. Returns true if any cell changed. */
export function applyCellMark(game: GameState, indices: readonly number[], target: CellMark): boolean {
  let changed = false;
  for (const idx of indices) {
    if (idx < 0 || idx >= game.cells.length) continue;
    if (game.cells[idx] !== target) {
      game.cells[idx] = target;
      changed = true;
    }
  }
  return changed;
}

/** Cells (flat indices) along the dominant axis between two cells, inclusive. */
export function lineBetween(from: number, to: number, width: number): number[] {
  const r0 = Math.floor(from / width);
  const c0 = from % width;
  const r1 = Math.floor(to / width);
  const c1 = to % width;
  const out: number[] = [];
  if (Math.abs(r1 - r0) > Math.abs(c1 - c0)) {
    const step = r1 >= r0 ? 1 : -1;
    for (let r = r0; r !== r1 + step; r += step) out.push(r * width + c0);
  } else {
    const step = c1 >= c0 ? 1 : -1;
    for (let c = c0; c !== c1 + step; c += step) out.push(r0 * width + c);
  }
  return out;
}

function getRowCells(game: GameState, r: number): CellMark[] {
  const start = r * game.meta.width;
  return game.cells.slice(start, start + game.meta.width);
}

function getColCells(game: GameState, c: number): CellMark[] {
  const out: CellMark[] = [];
  for (let r = 0; r < game.meta.height; r++) {
    out.push(game.cells[r * game.meta.width + c]);
  }
  return out;
}

/** Per-line flags: true when placed filled blocks match that line's clues. */
export function completedLines(game: GameState): { rows: boolean[]; cols: boolean[] } {
  const rows = game.meta.rowClues.map((clues, r) =>
    cluesEqual(computeCluesFromLine(getRowCells(game, r)), clues),
  );
  const cols = game.meta.colClues.map((clues, c) =>
    cluesEqual(computeCluesFromLine(getColCells(game, c)), clues),
  );
  return { rows, cols };
}

/** True when every row and column's filled blocks match all clues. */
export function isSolved(game: GameState): boolean {
  const { rows, cols } = completedLines(game);
  return rows.every(Boolean) && cols.every(Boolean);
}

/** Indices of cells that contradict the puzzle's unique solution (filled where empty, or X where filled). */
export function wrongCells(game: GameState): number[] {
  const out: number[] = [];
  const sol = game.meta.solution;
  for (let i = 0; i < game.cells.length; i++) {
    const state = game.cells[i];
    if (state === CELL_FILLED && sol[i] !== 1) out.push(i);
    else if (state === CELL_CROSSED && sol[i] === 1) out.push(i);
  }
  return out;
}

/**
 * Row-bounded arrow navigation across the grid. Horizontal moves stop at row edges
 * instead of wrapping into adjacent rows; vertical moves stop at top/bottom edges.
 */
export function moveSelection(
  width: number,
  height: number,
  selected: number,
  key: NavKey,
): number {
  const count = width * height;
  if (count <= 0) return -1;
  if (selected < 0 || selected >= count) return 0;

  const r = Math.floor(selected / width);
  const c = selected % width;

  if (key === 'ArrowLeft') return c > 0 ? selected - 1 : -1;
  if (key === 'ArrowRight') return c < width - 1 ? selected + 1 : -1;
  if (key === 'ArrowUp') return r > 0 ? selected - width : -1;
  if (key === 'ArrowDown') return r < height - 1 ? selected + width : -1;
  return -1;
}

export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
