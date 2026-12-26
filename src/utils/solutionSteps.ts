import type {
  Board,
  Candidates,
  Conflict,
  EliminationTechnique,
  SolutionStep,
} from "@/types";
import type { Elimination, ExcludedCandidate, TracedCandidates } from "./sudokuLogic";
import { eliminationKey, getTracedBasicCandidates, reduceCandidates } from "./sudokuLogic";
import { arePeers, getAllUnits } from "./sudokuUnits";

// ============================================================
//  解法リプレイの手順を、理由つきで組み立てる
// ============================================================

const UNITS = getAllUnits();
const CELLS = Array.from({ length: 81 }, (_, index) => index);
const PEERS = CELLS.map((index) => CELLS.filter((other) => arePeers(index, other)));

/** 候補から除かれた数字について、根拠のマスと手法を集める。 */
function collectBasis(
  board: Board,
  eliminations: Map<number, Elimination>,
  removed: ExcludedCandidate[],
): { basis: number[]; via: EliminationTechnique[] } {
  const basis = new Set<number>();
  const via = new Set<EliminationTechnique>();
  for (const { index, value } of removed) {
    const elimination = eliminations.get(eliminationKey(index, value));
    if (elimination) {
      via.add(elimination.technique);
      elimination.cells.forEach((cell) => basis.add(cell));
    } else {
      // 同じ行・列・ブロックに同じ数字がある。根拠が増えすぎないよう1つだけ示す
      const peer = PEERS[index].find((cell) => board[cell] === value);
      if (peer !== undefined) basis.add(peer);
    }
  }
  return { basis: [...basis], via: [...via] };
}

/** 候補が1つに決まるマス、または入るマスが1つに決まる数字を探す。 */
function findSingle(board: Board, { candidates, eliminations }: TracedCandidates): SolutionStep | null {
  for (const index of CELLS) {
    const cands = candidates[index];
    if (cands?.length !== 1) continue;
    const [value] = cands;
    const removed = [];
    for (let other = 1; other <= 9; other++) {
      if (other !== value) removed.push({ index, value: other });
    }
    const { basis, via } = collectBasis(board, eliminations, removed);
    return { kind: "place", index, value, reason: { type: "nakedSingle", via }, basis };
  }

  for (let value = 1; value <= 9; value++) {
    for (const [unit, cells] of UNITS.entries()) {
      const places = cells.filter((index) => candidates[index]?.includes(value));
      if (places.length !== 1) continue;
      const [index] = places;
      const removed = cells
        .filter((cell) => cell !== index && board[cell] === 0)
        .map((cell) => ({ index: cell, value }));
      const { basis, via } = collectBasis(board, eliminations, removed);
      return { kind: "place", index, value, reason: { type: "hiddenSingle", unit, via }, basis };
    }
  }
  return null;
}

/** 入る数字がないマスか、入るマスがない数字を探す。 */
function findConflict(board: Board, candidates: Candidates): Conflict | null {
  const cell = CELLS.find((index) => candidates[index]?.length === 0);
  if (cell !== undefined) return { type: "cell", index: cell };

  for (const [unit, cells] of UNITS.entries()) {
    for (let value = 1; value <= 9; value++) {
      if (!cells.some((index) => board[index] === value || candidates[index]?.includes(value))) {
        return { type: "digit", unit, value };
      }
    }
  }
  return null;
}

/** 次に確定できる数字を、理由を求めずに探す。 */
function findNextPlacement(candidates: Candidates): ExcludedCandidate | null {
  for (const index of CELLS) {
    const cands = candidates[index];
    if (cands?.length === 1) return { index, value: cands[0] };
  }
  for (const cells of UNITS) {
    for (let value = 1; value <= 9; value++) {
      const places = cells.filter((index) => candidates[index]?.includes(value));
      if (places.length === 1) return { index: places[0], value };
    }
  }
  return null;
}

/**
 * 仮に数字を入れ、Naked Single と Hidden Single だけで進める。
 * maxFilled マス埋めるまでに行き詰まったら、その場所と埋めたマスの数を返す。
 */
function tryAssumption(
  board: Board,
  candidates: Candidates,
  assumption: ExcludedCandidate,
  maxFilled: number,
): { conflict: Conflict; filledCount: number } | null {
  const nextBoard = [...board];
  const nextCandidates = [...candidates];
  let placement: ExcludedCandidate | null = assumption;

  for (let filledCount = 1; placement !== null && filledCount <= maxFilled; filledCount++) {
    const { index, value } = placement;
    nextBoard[index] = value;
    nextCandidates[index] = null;
    for (const peer of PEERS[index]) {
      if (nextCandidates[peer]?.includes(value)) {
        nextCandidates[peer] = nextCandidates[peer].filter((n) => n !== value);
      }
    }
    const conflict = findConflict(nextBoard, nextCandidates);
    if (conflict) return { conflict, filledCount };
    placement = findNextPlacement(nextCandidates);
  }
  return null;
}

/**
 * 仮定と矛盾: 入れると行き詰まる数字を探す。
 * 1つ除けば次に進みやすい、候補の少ないマスを優先し、その中で最も早く行き詰まるものを選ぶ。
 */
function findContradiction(board: Board, candidates: Candidates): SolutionStep | null {
  for (let size = 2; size <= 9; size++) {
    let best: SolutionStep | null = null;
    let maxFilled = 81;
    for (const index of CELLS) {
      const cands = candidates[index];
      if (cands?.length !== size) continue;
      for (const value of cands) {
        const result = tryAssumption(board, candidates, { index, value }, maxFilled);
        if (!result) continue;
        const { conflict, filledCount } = result;
        best = {
          kind: "eliminate",
          index,
          value,
          reason: { type: "contradiction", conflict, filledCount },
          basis: conflict.type === "cell" ? [conflict.index] : UNITS[conflict.unit],
        };
        maxFilled = filledCount - 1;
      }
    }
    if (best) return best;
  }
  return null;
}

/** 理由を示せないとき、候補が最も少ないマスに解答の数字を置く。 */
function makeGuess(candidates: Candidates, solution: Board): SolutionStep {
  const emptyCells = CELLS.filter((index) => candidates[index] !== null);
  const index = emptyCells.reduce((best, cell) =>
    candidates[cell]!.length < candidates[best]!.length ? cell : best,
  );
  return { kind: "place", index, value: solution[index], reason: { type: "guess" }, basis: [] };
}

/** 問題と解答から、解く手順を組み立てる。やさしい手法から順に試す。 */
export function generateSolutionSteps(puzzle: Board, solution: Board): SolutionStep[] {
  const board = [...puzzle];
  const steps: SolutionStep[] = [];
  const excluded: ExcludedCandidate[] = [];

  while (board.includes(0)) {
    const traced = getTracedBasicCandidates(board, excluded);
    let step = findSingle(board, traced);
    if (!step) {
      reduceCandidates(traced);
      step =
        findSingle(board, traced) ??
        findContradiction(board, traced.candidates) ??
        makeGuess(traced.candidates, solution);
    }

    steps.push(step);
    if (step.kind === "eliminate") {
      excluded.push(step);
    } else {
      board[step.index] = step.value;
    }
  }
  return steps;
}
