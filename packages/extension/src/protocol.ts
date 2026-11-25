/*
 * Nonogram Revisited. GPL-3.0-or-later; see LICENSE.
 * Message contract between the side panel and its local puzzle worker.
 */

export interface PuzzleMeta {
  width: number;
  height: number;
  rowClues: number[][];
  colClues: number[][];
  /** Unique binary solution of length width * height (0 = empty, 1 = filled). */
  solution: (0 | 1)[];
  level: number;
  score: number;
  seed: number;
}

export interface NewPuzzleRequest {
  type: 'new-puzzle';
  requestId: number;
  size: number;
  level: number;
  seed?: number;
}

export type WorkerRequest = NewPuzzleRequest;

export interface PuzzleResponse {
  type: 'puzzle';
  requestId: number;
  puzzle: PuzzleMeta;
}

export interface WorkerError {
  type: 'error';
  requestId: number;
  message: string;
}

export type WorkerResponse = PuzzleResponse | WorkerError;
