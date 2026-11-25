/*
 * Nonogram Revisited. GPL-3.0-or-later; see LICENSE.
 * Side panel controller: connects the offline puzzle worker, chrome.storage.local persistence,
 * Nonogram grid rendering, pointer/keyboard controls, timer, and accessible modals.
 */
import { LINKS } from './links';
import {
  CELL_CROSSED,
  CELL_EMPTY,
  CELL_FILLED,
  SUPPORTED_SIZES,
  applyCellMark,
  clampLevel,
  clampSize,
  completedLines,
  createGame,
  filledCount,
  formatElapsed,
  hasProgress,
  isSolved,
  levelName,
  lineBetween,
  moveSelection,
  strokeTarget,
  targetFilledCount,
  wrongCells,
  type CellMark,
  type GameState,
  type GridSize,
  type NavKey,
  type ToolMode,
} from './state';
import { loadGame, loadSettings, saveGame, saveSettings, type Settings } from './storage';
import type { PuzzleMeta, WorkerRequest, WorkerResponse } from './protocol';

function el<T extends HTMLElement>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Nonogram Revisited: element not found: ${selector}`);
  return node;
}

const els = {
  app: el<HTMLDivElement>('.app'),
  timer: el<HTMLSpanElement>('#timer'),
  newPuzzle: el<HTMLButtonElement>('#new-puzzle'),
  size: el<HTMLSelectElement>('#size'),
  level: el<HTMLSelectElement>('#level'),
  progress: el<HTMLSpanElement>('#progress'),
  board: el<HTMLDivElement>('#board'),
  fill: el<HTMLButtonElement>('#fill'),
  cross: el<HTMLButtonElement>('#cross'),
  erase: el<HTMLButtonElement>('#erase'),
  check: el<HTMLButtonElement>('#check'),
  status: el<HTMLParagraphElement>('#status'),
  solvedModal: el<HTMLDivElement>('#solved-modal'),
  solvedLevel: el<HTMLParagraphElement>('#solved-level'),
  solvedTime: el<HTMLParagraphElement>('#solved-time'),
  solvedNew: el<HTMLButtonElement>('#solved-new'),
  solvedClose: el<HTMLButtonElement>('#solved-close'),
  confirmModal: el<HTMLDivElement>('#confirm-modal'),
  confirmTitle: el<HTMLHeadingElement>('#confirm-title'),
  confirmMessage: el<HTMLParagraphElement>('#confirm-message'),
  confirmCancel: el<HTMLButtonElement>('#confirm-cancel'),
  confirmOk: el<HTMLButtonElement>('#confirm-ok'),
  storeLinks: el<HTMLElement>('#store-links'),
  solvedLinks: el<HTMLElement>('#solved-links'),
};

let settings: Settings = { version: 1, size: 10, level: 2 };
let game: GameState | null = null;
let worker: Worker | null = null;

let activeRequest = 0;
let generating = false;
let solvedShown = false;

let confirmResolver: ((confirmed: boolean) => void) | null = null;
let confirmInvoker: HTMLElement | null = null;
let solvedInvoker: HTMLElement | null = null;
let modalBackdropPressed: HTMLElement | null = null;

let timerInterval: number | null = null;
let lastTick = 0;
let saveHandle: number | null = null;

let stroke: { target: CellMark; last: number } | null = null;
let ignoreNextClick = false;
let cellButtons: HTMLButtonElement[] = [];
let rowClueEls: HTMLDivElement[] = [];
let colClueEls: HTMLDivElement[] = [];

async function init(): Promise<void> {
  settings = await loadSettings();
  buildSelectOptions();
  renderStoreLinks();
  bindEvents();
  startWorker();

  const saved = await loadGame();
  if (saved) {
    game = saved;
    solvedShown = isSolved(saved);
    settings.size = clampSize(saved.meta.width);
    settings.level = clampLevel(saved.meta.level);
    els.size.value = String(settings.size);
    els.level.value = String(settings.level);
    buildBoardDom();
    renderAll();
    if (!solvedShown) startTimer();
    setStatus('');
    return;
  }

  requestPuzzle(settings.size, settings.level);
}

function buildSelectOptions(): void {
  const sizeFragment = document.createDocumentFragment();
  for (const s of SUPPORTED_SIZES) {
    const opt = document.createElement('option');
    opt.value = String(s);
    opt.textContent = `${s}×${s}`;
    sizeFragment.append(opt);
  }
  els.size.append(sizeFragment);
  els.size.value = String(settings.size);

  const levelFragment = document.createDocumentFragment();
  for (let lv = 1; lv <= 5; lv++) {
    const opt = document.createElement('option');
    opt.value = String(lv);
    opt.textContent = levelName(lv);
    levelFragment.append(opt);
  }
  els.level.append(levelFragment);
  els.level.value = String(settings.level);
}

function storeLink(label: string, href: string): HTMLAnchorElement {
  const a = document.createElement('a');
  a.className = 'store-link';
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = label;
  return a;
}

function renderStoreLinks(): void {
  const list: Array<[string, string]> = [
    ['Google Play', LINKS.android],
    ['App Store', LINKS.ios],
    ['Revisited Labs', LINKS.site],
  ];

  for (const container of [els.storeLinks, els.solvedLinks]) {
    container.replaceChildren(...list.map(([label, href]) => storeLink(label, href)));
  }
}

function startWorker(): void {
  try {
    worker = new Worker(chrome.runtime.getURL('worker.js'), { type: 'module' });
    worker.addEventListener('message', onWorkerMessage);
    worker.addEventListener('error', onWorkerError);
  } catch (error) {
    console.error('Nonogram Revisited: could not instantiate Worker.', error);
    setStatus('Puzzle engine unavailable. Check browser compatibility.', 'error');
  }
}

function onWorkerMessage(event: MessageEvent<WorkerResponse>): void {
  const response = event.data;
  if (!response || response.requestId !== activeRequest) return;
  if (response.type === 'error') {
    generating = false;
    setStatus(response.message, 'error');
    renderControls();
    return;
  }

  applyPuzzle(response.puzzle);
}

function onWorkerError(event: ErrorEvent): void {
  console.error('Nonogram Revisited: puzzle worker error:', event);
  generating = false;
  setStatus('The background generator hit an error.', 'error');
  renderControls();
}

function applyPuzzle(meta: PuzzleMeta): void {
  const activeMode = game?.mode ?? 'fill';
  game = createGame(meta, activeMode);
  settings.size = clampSize(meta.width);
  settings.level = clampLevel(meta.level);
  els.size.value = String(settings.size);
  els.level.value = String(settings.level);
  void saveSettings(settings);

  generating = false;
  solvedShown = false;
  stroke = null;
  setStatus('');
  buildBoardDom();
  saveNow();
  renderAll();
  startTimer();
}

function requestPuzzle(size: GridSize, level: number): void {
  if (!worker) {
    setStatus('Generator is unavailable.', 'error');
    return;
  }
  if (generating) return;

  generating = true;
  activeRequest += 1;
  setStatus('Generating puzzle…');
  renderControls();

  worker.postMessage({
    type: 'new-puzzle',
    requestId: activeRequest,
    size: clampSize(size),
    level: clampLevel(level),
  } satisfies WorkerRequest);
}

// ---------- Accessible Modal Management ----------

function syncPageInert(): void {
  els.app.inert = !els.solvedModal.hidden || !els.confirmModal.hidden;
}

function activeModalElement(): HTMLElement | null {
  if (!els.confirmModal.hidden) return els.confirmModal;
  if (!els.solvedModal.hidden) return els.solvedModal;
  return null;
}

function trapModalTab(event: KeyboardEvent, modalRoot: HTMLElement): void {
  const focusable = Array.from(
    modalRoot.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'),
  ).filter((node) => node.offsetParent !== null);
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const current = document.activeElement;

  if (event.shiftKey) {
    if (current === first || !modalRoot.contains(current)) {
      event.preventDefault();
      last.focus();
    }
  } else if (current === last || !modalRoot.contains(current)) {
    event.preventDefault();
    first.focus();
  }
}

function askConfirm(
  title: string,
  message: string,
  confirmLabel: string,
  invoker: HTMLElement | null = null,
): Promise<boolean> {
  if (confirmResolver) return Promise.resolve(false);
  confirmInvoker = invoker ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  els.confirmTitle.textContent = title;
  els.confirmMessage.textContent = message;
  els.confirmOk.textContent = confirmLabel;
  els.confirmModal.hidden = false;
  syncPageInert();
  els.confirmCancel.focus();
  return new Promise<boolean>((resolve) => {
    confirmResolver = resolve;
  });
}

function closeConfirmModal(confirmed: boolean): void {
  if (els.confirmModal.hidden) return;
  els.confirmModal.hidden = true;
  syncPageInert();
  const resolve = confirmResolver;
  const invoker = confirmInvoker;
  confirmResolver = null;
  confirmInvoker = null;
  if (!confirmed && invoker?.isConnected) invoker.focus();
  resolve?.(confirmed);
}

function showSolved(): void {
  if (!game || solvedShown) return;
  solvedShown = true;
  commitElapsed();
  stopTimer();
  saveNow();

  solvedInvoker = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  els.solvedLevel.textContent = `${game.meta.width}×${game.meta.height} · ${levelName(game.meta.level)}`;
  els.solvedTime.textContent = formatElapsed(game.elapsedMs);
  els.solvedModal.hidden = false;
  syncPageInert();
  els.solvedNew.focus();
}

function closeSolvedModal(restoreFocus = true): void {
  if (els.solvedModal.hidden) return;
  els.solvedModal.hidden = true;
  syncPageInert();
  const invoker = solvedInvoker;
  solvedInvoker = null;
  if (restoreFocus && invoker?.isConnected) invoker.focus();
}

async function startNew(size: GridSize, level: number): Promise<void> {
  if (generating || confirmResolver) return;
  if (game && hasProgress(game) && !isSolved(game)) {
    const ok = await askConfirm(
      'Start a new puzzle?',
      'Your current progress will be lost.',
      'New puzzle',
      els.newPuzzle,
    );
    if (!ok) return;
  }
  requestPuzzle(size, level);
}

async function onSizeOrLevelChange(invoker: HTMLSelectElement): Promise<void> {
  const nextSize = clampSize(Number(els.size.value));
  const nextLevel = clampLevel(Number(els.level.value));
  if (nextSize === settings.size && nextLevel === settings.level && !generating) return;

  if (game && hasProgress(game) && !isSolved(game)) {
    const ok = await askConfirm(
      'Start a new puzzle?',
      'Changing size or difficulty will replace your current board.',
      'Continue',
      invoker,
    );
    if (!ok) {
      els.size.value = String(game.meta.width);
      els.level.value = String(game.meta.level);
      return;
    }
  }

  settings.size = nextSize;
  settings.level = nextLevel;
  await saveSettings(settings);
  requestPuzzle(nextSize, nextLevel);
}

function setStatus(message: string, tone: 'info' | 'error' | 'good' = 'info'): void {
  els.status.textContent = message;
  els.status.className = `status ${tone}`;
}

// ---------- Timer & Storage ----------

function startTimer(): void {
  if (timerInterval !== null) return;
  lastTick = Date.now();
  timerInterval = window.setInterval(tick, 200);
}

function stopTimer(): void {
  if (timerInterval === null) return;
  window.clearInterval(timerInterval);
  timerInterval = null;
  lastTick = 0;
}

function commitElapsed(): void {
  if (!game || lastTick <= 0) return;
  const now = Date.now();
  game.elapsedMs += Math.max(0, now - lastTick);
  lastTick = now;
}

function tick(): void {
  if (!game || document.visibilityState !== 'visible') return;
  commitElapsed();
  updateTimerDisplay();
}

function updateTimerDisplay(): void {
  els.timer.textContent = formatElapsed(game?.elapsedMs ?? 0);
}

function saveSoon(): void {
  if (saveHandle !== null) return;
  saveHandle = window.setTimeout(() => {
    saveHandle = null;
    if (game) void saveGame(game);
  }, 300);
}

function saveNow(): void {
  if (saveHandle !== null) {
    window.clearTimeout(saveHandle);
    saveHandle = null;
  }
  if (game) void saveGame(game);
}

// ---------- Board DOM Construction & Sync ----------

function buildBoardDom(): void {
  cellButtons = [];
  rowClueEls = [];
  colClueEls = [];

  if (!game) {
    els.board.replaceChildren();
    return;
  }

  const { width, height, rowClues, colClues } = game.meta;
  const maxRowClues = Math.max(1, ...rowClues.map((c) => c.length));
  const maxColClues = Math.max(1, ...colClues.map((c) => c.length));

  els.board.style.setProperty('--cols', String(width));
  els.board.style.setProperty('--rows', String(height));
  els.board.style.setProperty('--row-clues', String(maxRowClues));
  els.board.style.setProperty('--col-clues', String(maxColClues));

  const grid = document.createElement('div');
  grid.className = 'board-grid';
  grid.style.gridTemplateColumns = `auto repeat(${width}, var(--cell))`;

  const corner = document.createElement('div');
  corner.className = 'corner';
  corner.setAttribute('aria-hidden', 'true');
  grid.append(corner);

  for (let c = 0; c < width; c++) {
    const clue = document.createElement('div');
    clue.className = 'clue col';
    if (c % 5 === 4 && c < width - 1) clue.classList.add('guide-r');
    clue.setAttribute('aria-hidden', 'true');
    for (const num of colClues[c]) {
      const span = document.createElement('span');
      span.textContent = String(num);
      clue.append(span);
    }
    colClueEls.push(clue);
    grid.append(clue);
  }

  for (let r = 0; r < height; r++) {
    const rClue = document.createElement('div');
    rClue.className = 'clue row';
    if (r % 5 === 4 && r < height - 1) rClue.classList.add('guide-b');
    rClue.setAttribute('aria-hidden', 'true');
    for (const num of rowClues[r]) {
      const span = document.createElement('span');
      span.textContent = String(num);
      rClue.append(span);
    }
    rowClueEls.push(rClue);
    grid.append(rClue);

    for (let c = 0; c < width; c++) {
      const idx = r * width + c;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell';
      btn.dataset.cell = String(idx);
      btn.setAttribute('role', 'gridcell');

      if (r === 0) btn.classList.add('top-edge');
      if (c === 0) btn.classList.add('left-edge');
      if (c === width - 1) btn.classList.add('right-edge');
      if (r === height - 1) btn.classList.add('bottom-edge');
      if (c % 5 === 4 && c < width - 1) btn.classList.add('guide-r');
      if (r % 5 === 4 && r < height - 1) btn.classList.add('guide-b');

      cellButtons.push(btn);
      grid.append(btn);
    }
  }

  els.board.setAttribute(
    'aria-label',
    `${width} by ${height} Nonogram board. Use arrow keys to move, Space or Enter to fill, X to mark X.`,
  );
  els.board.replaceChildren(grid);
}

function renderAll(): void {
  renderProgress();
  syncBoardDom();
  renderControls();
  updateTimerDisplay();
}

function renderProgress(): void {
  if (!game) {
    els.progress.textContent = '';
    return;
  }
  els.progress.textContent = `${filledCount(game)} / ${targetFilledCount(game.meta)}`;
}

function syncBoardDom(): void {
  if (!game) return;
  const { width } = game.meta;
  const selected = game.selected;
  const activeRow = selected >= 0 ? Math.floor(selected / width) : -1;
  const activeCol = selected >= 0 ? selected % width : -1;
  const focusCell = selected >= 0 ? selected : 0;
  const done = completedLines(game);
  const wrongSet = new Set(game.checked ? wrongCells(game) : []);

  for (let r = 0; r < rowClueEls.length; r++) {
    rowClueEls[r].classList.toggle('done', done.rows[r]);
    rowClueEls[r].classList.toggle('hl', r === activeRow);
  }
  for (let c = 0; c < colClueEls.length; c++) {
    colClueEls[c].classList.toggle('done', done.cols[c]);
    colClueEls[c].classList.toggle('hl', c === activeCol);
  }

  for (let i = 0; i < cellButtons.length; i++) {
    const btn = cellButtons[i];
    const state = game.cells[i];
    const r = Math.floor(i / width);
    const c = i % width;

    btn.classList.toggle('filled', state === CELL_FILLED);
    btn.classList.toggle('crossed', state === CELL_CROSSED);
    btn.classList.toggle('selected', i === selected);
    btn.classList.toggle('hl', i !== selected && (r === activeRow || c === activeCol));
    btn.classList.toggle('wrong', wrongSet.has(i));
    btn.tabIndex = i === focusCell ? 0 : -1;

    const stateText = state === CELL_FILLED ? 'filled' : state === CELL_CROSSED ? 'crossed out' : 'empty';
    const wrongText = wrongSet.has(i) ? ', incorrect' : '';
    btn.setAttribute('aria-label', `Row ${r + 1} column ${c + 1}, ${stateText}${wrongText}`);
  }
}

function renderControls(): void {
  els.newPuzzle.disabled = generating;
  els.size.disabled = generating;
  els.level.disabled = generating;
  els.fill.disabled = generating || !game;
  els.cross.disabled = generating || !game;
  els.erase.disabled = generating || !game;
  els.check.disabled = generating || !game;

  const mode = game?.mode ?? 'fill';
  els.fill.setAttribute('aria-pressed', String(mode === 'fill'));
  els.cross.setAttribute('aria-pressed', String(mode === 'cross'));
  els.erase.setAttribute('aria-pressed', String(mode === 'erase'));
}

// ---------- Interactions ----------

function cellIndexFromPoint(x: number, y: number): number | null {
  const hit = document.elementFromPoint(x, y) as Element | null;
  const cellBtn = hit?.closest<HTMLButtonElement>('.cell[data-cell]');
  if (!cellBtn || !els.board.contains(cellBtn)) return null;
  const idx = Number(cellBtn.dataset.cell);
  return Number.isInteger(idx) ? idx : null;
}

function setMode(mode: ToolMode): void {
  if (!game) return;
  game.mode = mode;
  renderControls();
  saveSoon();
}

function applySingleCell(cell: number, tool: ToolMode): void {
  if (!game || solvedShown) return;
  const target = strokeTarget(game.cells[cell], tool);
  game.selected = cell;
  if (applyCellMark(game, [cell], target)) {
    afterBoardChange();
  } else {
    syncBoardDom();
  }
}

function onBoardPointerDown(event: PointerEvent): void {
  if (!game || generating || solvedShown || event.button === 1) return;
  const cellBtn = (event.target as Element | null)?.closest<HTMLButtonElement>('.cell[data-cell]');
  if (!cellBtn) return;

  event.preventDefault();
  const cell = Number(cellBtn.dataset.cell);
  if (!Number.isInteger(cell)) return;

  ignoreNextClick = true;
  window.setTimeout(() => {
    ignoreNextClick = false;
  }, 0);

  cellBtn.focus({ preventScroll: true });
  game.selected = cell;

  const effectiveTool: ToolMode = event.button === 2 ? 'cross' : game.mode;
  const target = strokeTarget(game.cells[cell], effectiveTool);
  stroke = { target, last: cell };

  try {
    els.board.setPointerCapture(event.pointerId);
  } catch {
    // Ignore pointer capture failure in synthetic test environments
  }

  applyCellMark(game, [cell], target);
  renderProgress();
  syncBoardDom();
}

function onBoardPointerMove(event: PointerEvent): void {
  if (!game || !stroke || solvedShown) return;
  const cell = cellIndexFromPoint(event.clientX, event.clientY);
  if (cell === null || cell === stroke.last) return;

  const span = lineBetween(stroke.last, cell, game.meta.width);
  stroke.last = cell;
  game.selected = cell;
  if (applyCellMark(game, span, stroke.target)) {
    renderProgress();
    syncBoardDom();
  }
}

function endStroke(event?: PointerEvent): void {
  if (!stroke) return;
  stroke = null;
  if (event) {
    try {
      if (els.board.hasPointerCapture(event.pointerId)) {
        els.board.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors
    }
  }
  afterBoardChange();
}

function onBoardClick(event: MouseEvent): void {
  if (ignoreNextClick) {
    ignoreNextClick = false;
    return;
  }
  if (!game || generating || solvedShown) return;
  const cellBtn = (event.target as Element | null)?.closest<HTMLButtonElement>('.cell[data-cell]');
  if (!cellBtn) return;
  const cell = Number(cellBtn.dataset.cell);
  if (!Number.isInteger(cell)) return;
  applySingleCell(cell, game.mode);
}

function afterBoardChange(): void {
  if (!game) return;
  saveSoon();
  renderAll();
  if (isSolved(game)) showSolved();
}

function checkMistakes(): void {
  if (!game) return;
  game.checked = true;
  const wrongs = wrongCells(game).length;
  if (wrongs === 0) {
    setStatus('No mistakes so far.', 'good');
  } else {
    setStatus(`${wrongs} mistake${wrongs === 1 ? '' : 's'} found.`, 'error');
  }
  syncBoardDom();
  saveSoon();
}

function focusCellElement(index: number): void {
  const btn = cellButtons[index];
  if (btn) btn.focus({ preventScroll: true });
}

function onGlobalKeydown(event: KeyboardEvent): void {
  const modal = activeModalElement();
  if (modal) {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (modal === els.confirmModal) closeConfirmModal(false);
      else closeSolvedModal();
    } else if (event.key === 'Tab') {
      trapModalTab(event, modal);
    }
    return;
  }

  if (!game || generating) return;
  if (event.altKey || event.ctrlKey || event.metaKey) return;

  const targetEl = event.target as Element | null;
  const tag = targetEl?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

  const inBoard = Boolean(targetEl?.closest('#board'));
  const key = event.key;

  if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
    event.preventDefault();
    const next = moveSelection(game.meta.width, game.meta.height, game.selected, key as NavKey);
    if (next >= 0) {
      game.selected = next;
      syncBoardDom();
      focusCellElement(next);
    }
    return;
  }

  if (key === 'f' || key === 'F') {
    event.preventDefault();
    setMode('fill');
    return;
  }

  if (key === 'e' || key === 'E') {
    event.preventDefault();
    setMode('erase');
    return;
  }

  if (key === 'x' || key === 'X') {
    event.preventDefault();
    if (game.selected >= 0 && (inBoard || tag === 'BODY')) {
      applySingleCell(game.selected, 'cross');
      focusCellElement(game.selected);
    } else {
      setMode('cross');
    }
    return;
  }

  if (key === 'Backspace' || key === 'Delete') {
    if (game.selected >= 0) {
      event.preventDefault();
      if (applyCellMark(game, [game.selected], CELL_EMPTY)) {
        afterBoardChange();
      }
      focusCellElement(game.selected);
    }
    return;
  }

  if ((key === ' ' || key === 'Enter') && (inBoard || (tag === 'BODY' && game.selected >= 0))) {
    event.preventDefault();
    const cell = game.selected >= 0 ? game.selected : 0;
    const tool: ToolMode = game.mode === 'fill' ? 'fill' : game.mode;
    applySingleCell(cell, tool);
    focusCellElement(cell);
  }
}

function bindEvents(): void {
  els.newPuzzle.addEventListener('click', () => void startNew(settings.size, settings.level));
  els.size.addEventListener('change', () => void onSizeOrLevelChange(els.size));
  els.level.addEventListener('change', () => void onSizeOrLevelChange(els.level));

  els.fill.addEventListener('click', () => setMode('fill'));
  els.cross.addEventListener('click', () => setMode('cross'));
  els.erase.addEventListener('click', () => setMode('erase'));
  els.check.addEventListener('click', checkMistakes);

  els.board.addEventListener('pointerdown', onBoardPointerDown);
  els.board.addEventListener('pointermove', onBoardPointerMove);
  els.board.addEventListener('pointerup', endStroke);
  els.board.addEventListener('pointercancel', endStroke);
  els.board.addEventListener('click', onBoardClick);
  els.board.addEventListener('focusin', (event) => {
    if (!game) return;
    const cellBtn = (event.target as Element | null)?.closest<HTMLButtonElement>('.cell[data-cell]');
    if (!cellBtn) return;
    const cell = Number(cellBtn.dataset.cell);
    if (!Number.isInteger(cell) || game.selected === cell) return;
    game.selected = cell;
    syncBoardDom();
  });
  els.board.addEventListener('contextmenu', (event) => event.preventDefault());

  els.solvedNew.addEventListener('click', () => {
    closeSolvedModal(false);
    void startNew(settings.size, settings.level);
  });
  els.solvedClose.addEventListener('click', () => closeSolvedModal());

  els.confirmCancel.addEventListener('click', () => closeConfirmModal(false));
  els.confirmOk.addEventListener('click', () => closeConfirmModal(true));

  for (const backdrop of [els.confirmModal, els.solvedModal]) {
    backdrop.addEventListener('pointerdown', (event) => {
      modalBackdropPressed = event.target === backdrop ? backdrop : null;
    });
    backdrop.addEventListener('pointerup', (event) => {
      if (modalBackdropPressed === backdrop && event.target === backdrop) {
        if (backdrop === els.confirmModal) closeConfirmModal(false);
        else closeSolvedModal();
      }
      modalBackdropPressed = null;
    });
  }

  window.addEventListener('keydown', onGlobalKeydown);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      commitElapsed();
      stopTimer();
      saveNow();
    } else if (game && !solvedShown) {
      startTimer();
    }
  });

  window.addEventListener('pagehide', () => {
    commitElapsed();
    stopTimer();
    saveNow();
  });
}

void init().catch((error) => {
  console.error('Nonogram Revisited: bootstrap failure:', error);
  setStatus('The extension failed to boot.', 'error');
});
