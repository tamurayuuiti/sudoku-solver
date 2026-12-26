import type { Board, Candidates, EliminationTechnique } from "@/types";
import {
  blockCellIndices,
  blockOrigin,
  colCellIndices,
  getAllUnits,
  rowCellIndices,
  usedNumbersAt,
} from "./sudokuUnits";

// ============================================================
//  Logic Core (pure functions, ported 1:1 from original logic)
// ============================================================

export const BOARD_SIZE = 81;

export const PRESET: Board = [
  0, 0, 0, 0, 0, 2, 0, 0, 0,
  0, 0, 8, 4, 0, 7, 0, 0, 0,
  9, 3, 0, 0, 0, 1, 0, 0, 7,
  0, 0, 0, 0, 5, 0, 3, 0, 0,
  0, 0, 7, 0, 0, 0, 9, 0, 0,
  0, 0, 0, 0, 4, 0, 0, 2, 0,
  0, 5, 0, 1, 0, 0, 8, 0, 9,
  0, 0, 4, 0, 6, 3, 0, 0, 5,
  8, 0, 0, 0, 0, 0, 2, 0, 0,
];

const UNITS = getAllUnits();

export function isValidMove(board: Board, index: number, num: number): boolean {
  const row = Math.floor(index / 9);
  const col = index % 9;
  return !usedNumbersAt(board, row, col).has(num);
}

export function isValidPlacement(board: Board, index: number, num: number): boolean {
  const tempVal = board[index];
  board[index] = 0;
  const valid = isValidMove(board, index, num);
  board[index] = tempVal;
  return valid;
}

export function isValidBoard(board: Board): boolean {
  for (let i = 0; i < 81; i++) {
    if (board[i] !== 0) {
      if (!isValidPlacement(board, i, board[i])) return false;
    }
  }
  return true;
}

function getBasicCandidates(board: Board, index: number): number[] {
  if (board[index] !== 0) return [];
  const row = Math.floor(index / 9);
  const col = index % 9;
  const used = usedNumbersAt(board, row, col);
  const possible: number[] = [];
  for (let n = 1; n <= 9; n++) {
    if (!used.has(n)) possible.push(n);
  }
  return possible;
}

/** 候補を除いた理由。cells は根拠になるマス。 */
export interface Elimination {
  technique: EliminationTechnique;
  cells: number[];
}

/** 候補と、行・列・ブロックの重複以外の理由で除いた候補の記録。 */
export interface TracedCandidates {
  candidates: Candidates;
  /** キーは eliminationKey(index, num)。 */
  eliminations: Map<number, Elimination>;
}

export function eliminationKey(index: number, num: number): number {
  return index * 10 + num;
}

/** 指定セルの候補から num を除き、理由を記録する。実際に除いた場合は true を返す。 */
function eliminateCandidate(
  { candidates, eliminations }: TracedCandidates,
  index: number,
  num: number,
  reason: Elimination,
): boolean {
  const cell = candidates[index];
  if (!cell?.includes(num)) return false;
  candidates[index] = cell.filter((n) => n !== num);
  eliminations.set(eliminationKey(index, num), reason);
  return true;
}

/** targetIndices のうち、根拠のマス（reason.cells）以外から num を除く。 */
function eliminateCandidateFromCells(
  state: TracedCandidates,
  targetIndices: number[],
  num: number,
  reason: Elimination,
): boolean {
  let changed = false;
  for (const index of targetIndices) {
    if (reason.cells.includes(index)) continue;
    if (eliminateCandidate(state, index, num, reason)) changed = true;
  }
  return changed;
}

/** Naked Pairs / Triples elimination. Mutates `state` in place. */
function solveNakedSubsets(state: TracedCandidates): boolean {
  const { candidates } = state;
  let changed = false;
  for (const unit of UNITS) {
    const potentialCells: { index: number; cands: number[] }[] = [];
    for (const idx of unit) {
      const c = candidates[idx];
      if (c && c.length >= 2 && c.length <= 3) {
        potentialCells.push({ index: idx, cands: c });
      }
    }

    // Pairs
    const pairCells = potentialCells.filter((p) => p.cands.length === 2);
    for (let i = 0; i < pairCells.length; i++) {
      for (let j = i + 1; j < pairCells.length; j++) {
        const a = pairCells[i];
        const b = pairCells[j];
        if (a.cands[0] === b.cands[0] && a.cands[1] === b.cands[1]) {
          const reason: Elimination = { technique: "nakedPairs", cells: [a.index, b.index] };
          for (const num of a.cands) {
            if (eliminateCandidateFromCells(state, unit, num, reason)) changed = true;
          }
        }
      }
    }

    // Triples
    if (potentialCells.length >= 3) {
      for (let i = 0; i < potentialCells.length; i++) {
        for (let j = i + 1; j < potentialCells.length; j++) {
          for (let k = j + 1; k < potentialCells.length; k++) {
            const group = [potentialCells[i], potentialCells[j], potentialCells[k]];
            const union = new Set<number>();
            group.forEach((g) => g.cands.forEach((n) => union.add(n)));
            if (union.size === 3) {
              const reason: Elimination = {
                technique: "nakedTriples",
                cells: group.map((g) => g.index),
              };
              for (const num of union) {
                if (eliminateCandidateFromCells(state, unit, num, reason)) changed = true;
              }
            }
          }
        }
      }
    }
  }
  return changed;
}

/** Locked Candidates Type 2 (Claiming): Line -> Block elimination. */
function solveLockedCandidatesClaiming(state: TracedCandidates): boolean {
  const { candidates } = state;
  let changed = false;

  // Rows
  for (let r = 0; r < 9; r++) {
    for (let num = 1; num <= 9; num++) {
      const cols: number[] = [];
      for (let c = 0; c < 9; c++) {
        const idx = r * 9 + c;
        if (candidates[idx]?.includes(num)) cols.push(c);
      }
      if (cols.length === 0) continue;

      const blockColIndices = new Set(cols.map((c) => Math.floor(c / 3)));
      if (blockColIndices.size === 1) {
        const blockCol = [...blockColIndices][0];
        const { startRow } = blockOrigin(r, 0);
        const reason: Elimination = {
          technique: "lockedCandidates",
          cells: cols.map((c) => r * 9 + c),
        };
        const startCol = blockCol * 3;

        for (let br = 0; br < 3; br++) {
          for (let bc = 0; bc < 3; bc++) {
            const targetR = startRow + br;
            const targetC = startCol + bc;
            if (targetR === r) continue;
            if (eliminateCandidate(state, targetR * 9 + targetC, num, reason)) changed = true;
          }
        }
      }
    }
  }

  // Cols
  for (let c = 0; c < 9; c++) {
    for (let num = 1; num <= 9; num++) {
      const rows: number[] = [];
      for (let r = 0; r < 9; r++) {
        const idx = r * 9 + c;
        if (candidates[idx]?.includes(num)) rows.push(r);
      }
      if (rows.length === 0) continue;

      const blockRowIndices = new Set(rows.map((r) => Math.floor(r / 3)));
      if (blockRowIndices.size === 1) {
        const blockRow = [...blockRowIndices][0];
        const { startCol } = blockOrigin(0, c);
        const reason: Elimination = {
          technique: "lockedCandidates",
          cells: rows.map((r) => r * 9 + c),
        };
        const startRow = blockRow * 3;

        for (let br = 0; br < 3; br++) {
          for (let bc = 0; bc < 3; bc++) {
            const targetR = startRow + br;
            const targetC = startCol + bc;
            if (targetC === c) continue;
            if (eliminateCandidate(state, targetR * 9 + targetC, num, reason)) changed = true;
          }
        }
      }
    }
  }
  return changed;
}

/** 「このマスにこの数字は入らない」と分かったこと。 */
export interface ExcludedCandidate {
  index: number;
  value: number;
}

/** 行・列・ブロックの重複と、excluded だけを除いた候補を求める。 */
export function getTracedBasicCandidates(
  board: Board,
  excluded: ExcludedCandidate[] = [],
): TracedCandidates {
  const state: TracedCandidates = {
    candidates: board.map((value, i) => (value === 0 ? getBasicCandidates(board, i) : null)),
    eliminations: new Map(),
  };
  for (const { index, value } of excluded) {
    eliminateCandidate(state, index, value, { technique: "contradiction", cells: [index] });
  }
  return state;
}

/** Computes fully-reduced candidates for every empty cell using iterative logic passes. */
export function getAllSmartCandidates(
  board: Board,
  excluded: ExcludedCandidate[] = [],
): Candidates {
  const state = getTracedBasicCandidates(board, excluded);
  reduceCandidates(state);
  return state.candidates;
}

/** 論理解法で、候補をこれ以上減らせなくなるまで絞る。Mutates `state` in place. */
export function reduceCandidates(state: TracedCandidates): void {
  const { candidates } = state;

  let changed = true;
  let loopCount = 0;
  while (changed && loopCount < 20) {
    changed = false;
    loopCount++;

    // A. Locked Candidates Type 1 (Pointing)
    for (let b = 0; b < 9; b++) {
      const startR = Math.floor(b / 3) * 3;
      const startC = (b % 3) * 3;
      const cells = blockCellIndices(startR, startC);

      for (let num = 1; num <= 9; num++) {
        const possibleCells = cells.filter((idx) => candidates[idx]?.includes(num));
        if (possibleCells.length <= 1 || possibleCells.length > 3) continue;
        const reason: Elimination = { technique: "lockedCandidates", cells: possibleCells };

        const rows = new Set(possibleCells.map((idx) => Math.floor(idx / 9)));
        if (rows.size === 1) {
          const r = [...rows][0];
          if (eliminateCandidateFromCells(state, rowCellIndices(r), num, reason)) {
            changed = true;
          }
        }

        const cols = new Set(possibleCells.map((idx) => idx % 9));
        if (cols.size === 1) {
          const c = [...cols][0];
          if (eliminateCandidateFromCells(state, colCellIndices(c), num, reason)) {
            changed = true;
          }
        }
      }
    }

    // B. Locked Candidates Type 2 (Claiming)
    if (solveLockedCandidatesClaiming(state)) {
      changed = true;
    }

    // C. Naked Subsets
    if (solveNakedSubsets(state)) {
      changed = true;
    }
  }
}
