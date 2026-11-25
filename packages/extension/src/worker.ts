/*
 * Nonogram Revisited. GPL-3.0-or-later; see LICENSE.
 * Local puzzle worker. Runs the offline @nonogram/core generator off the UI thread so the
 * side panel stays responsive. No network access of any kind.
 */
import { generatePuzzle, hashString, type DifficultyLevel } from '@nonogram/core';
import type { PuzzleMeta, WorkerRequest, WorkerResponse } from './protocol';

const SUPPORTED_SIZES = [5, 10, 15] as const;

function clampSize(size: number): (typeof SUPPORTED_SIZES)[number] {
  if (size === 5 || size === 10 || size === 15) return size;
  return 10;
}

function clampLevel(level: number): DifficultyLevel {
  if (!Number.isFinite(level)) return 2;
  return Math.min(5, Math.max(1, Math.round(level))) as DifficultyLevel;
}

export function answer(request: WorkerRequest): WorkerResponse {
  try {
    const size = clampSize(request.size);
    const level = clampLevel(request.level);
    const seed =
      typeof request.seed === 'number' && Number.isFinite(request.seed)
        ? request.seed >>> 0
        : hashString(`nonogram-ext:v1:${size}x${size}:L${level}:${Date.now()}:${request.requestId}`);

    const board = generatePuzzle({
      size,
      level,
      seed,
      maxAttempts: level >= 4 ? 400 : 200,
      maxTimeMs: level >= 4 ? 2800 : 1800,
    });

    if (!board.solution || board.solution.length !== board.width * board.height) {
      throw new Error('Generated board is missing its solution.');
    }

    const puzzle: PuzzleMeta = {
      width: board.width,
      height: board.height,
      rowClues: board.rowClues,
      colClues: board.colClues,
      solution: board.solution,
      level: board.level ?? level,
      score: board.score ?? 0,
      seed,
    };

    return { type: 'puzzle', requestId: request.requestId, puzzle };
  } catch (error) {
    return {
      type: 'error',
      requestId: request.requestId,
      message: error instanceof Error ? error.message : 'The puzzle generator failed.',
    };
  }
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  if (!request || request.type !== 'new-puzzle') return;
  const response = answer(request);
  self.postMessage(response);
});
