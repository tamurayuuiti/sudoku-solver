import type { Board } from "@/types";
import { blockOrigin, getAllUnits, toRowCol } from "./sudokuUnits";

// ============================================================
//  盤面を解き、解がいくつあるかを判定する
//
//  確実に決まるところを先に埋め、残りは選択肢が少ない箇所から順に試す。
//  各マスの候補はビット列で持ち、数字 n を `1 << (n - 1)` のビットに対応させる。
// ============================================================

/**
 * - `unique`: 解が1つだけある
 * - `multiple`: 解が2つ以上ある
 * - `unsolvable`: 解がない
 * - `timeout`: 時間内に判定できなかった
 */
export type SolveStatus = "unique" | "multiple" | "unsolvable" | "timeout";

export interface SolveResult {
  status: SolveStatus;
  /** 最初に見つかった解。`timeout` でも、見つかっていれば入る。 */
  solution: Board | null;
}

const CELL_COUNT = 81;
const ALL_DIGITS = 0b111111111;

/** ビット列に含まれる数字の個数の早見表。 */
const DIGIT_COUNTS = Array.from({ length: ALL_DIGITS + 1 }, (_, mask) => {
  let count = 0;
  for (let rest = mask; rest > 0; rest &= rest - 1) count++;
  return count;
});

const UNITS = getAllUnits();

/** 各マスと同じ行・列・ブロックにある、ほかの20マス。 */
const PEERS = Array.from({ length: CELL_COUNT }, (_, index) => [
  ...new Set(UNITS.filter((unit) => unit.includes(index)).flat().filter((i) => i !== index)),
]);

/** 行または列と、ブロックが重なる部分。Locked Candidates の判定に使う。 */
const INTERSECTIONS = UNITS.slice(0, 18).flatMap((line) =>
  [0, 3, 6].map((offset) => {
    const { row, col } = toRowCol(line[offset]);
    const { startRow, startCol } = blockOrigin(row, col);
    const block = UNITS[18 + startRow + startCol / 3];
    return {
      shared: line.filter((i) => block.includes(i)),
      restOfLine: line.filter((i) => !block.includes(i)),
      restOfBlock: block.filter((i) => !line.includes(i)),
    };
  }),
);

/** 探索中の状態。分岐するときはコピーして使う。 */
interface SearchState {
  /** 各マスの候補。 */
  masks: Uint16Array;
  /** 数字が決まり、同じ行・列・ブロックの候補からも除いたマス。 */
  placed: Uint8Array;
}

/** 候補の絞り込みの結果。`contradiction` は、この状態に解がないことを表す。 */
type Reduction = "changed" | "unchanged" | "contradiction";

/** cells の候補から mask の数字を除く。 */
function removeDigits(masks: Uint16Array, cells: number[], mask: number): Reduction {
  let result: Reduction = "unchanged";
  for (const index of cells) {
    if ((masks[index] & mask) === 0) continue;
    masks[index] &= ~mask;
    if (masks[index] === 0) return "contradiction";
    result = "changed";
  }
  return result;
}

function unionOf(masks: Uint16Array, cells: number[]): number {
  return cells.reduce((union, index) => union | masks[index], 0);
}

/** Naked Single: 候補が1つのマスを確定し、同じ行・列・ブロックから除く。 */
function reduceNakedSingles({ masks, placed }: SearchState): Reduction {
  let result: Reduction = "unchanged";
  for (let index = 0; index < CELL_COUNT; index++) {
    if (placed[index] || DIGIT_COUNTS[masks[index]] !== 1) continue;
    placed[index] = 1;
    result = "changed";
    if (removeDigits(masks, PEERS[index], masks[index]) === "contradiction") return "contradiction";
  }
  return result;
}

/** Hidden Single: 行・列・ブロックの中で、入るマスが1つしかない数字を確定する。 */
function reduceHiddenSingles({ masks }: SearchState): Reduction {
  let result: Reduction = "unchanged";
  for (const unit of UNITS) {
    let once = 0;
    let twice = 0;
    for (const index of unit) {
      twice |= once & masks[index];
      once |= masks[index];
    }
    if (once !== ALL_DIGITS) return "contradiction";

    const singles = once & ~twice;
    if (singles === 0) continue;
    for (const index of unit) {
      const single = masks[index] & singles;
      if (single === 0 || single === masks[index]) continue;
      // 1つのマスにしか入らない数字が、同じマスに2つ以上ある
      if (DIGIT_COUNTS[single] > 1) return "contradiction";
      masks[index] = single;
      result = "changed";
    }
  }
  return result;
}

/** Locked Candidates: 行・列とブロックの重なりにしか入らない数字を、残りのマスから除く。 */
function reduceLockedCandidates({ masks }: SearchState): Reduction {
  let result: Reduction = "unchanged";
  for (const { shared, restOfLine, restOfBlock } of INTERSECTIONS) {
    const sharedMask = unionOf(masks, shared);
    const onlyInLine = sharedMask & ~unionOf(masks, restOfLine);
    const onlyInBlock = sharedMask & ~unionOf(masks, restOfBlock);

    for (const reduction of [
      removeDigits(masks, restOfBlock, onlyInLine),
      removeDigits(masks, restOfLine, onlyInBlock),
    ]) {
      if (reduction === "contradiction") return reduction;
      if (reduction === "changed") result = reduction;
    }
  }
  return result;
}

/** Naked Pairs: 同じ2つの候補だけを持つ2マスがあれば、その数字をほかのマスから除く。 */
function reduceNakedPairs({ masks }: SearchState): Reduction {
  let result: Reduction = "unchanged";
  for (const unit of UNITS) {
    for (let a = 0; a < unit.length; a++) {
      const pair = masks[unit[a]];
      if (DIGIT_COUNTS[pair] !== 2) continue;
      for (let b = a + 1; b < unit.length; b++) {
        if (masks[unit[b]] !== pair) continue;
        const others = unit.filter((_, i) => i !== a && i !== b);
        const reduction = removeDigits(masks, others, pair);
        if (reduction === "contradiction") return reduction;
        if (reduction === "changed") result = reduction;
      }
    }
  }
  return result;
}

/** 軽い順。変化があれば先頭からやり直す。 */
const REDUCERS = [
  reduceNakedSingles,
  reduceHiddenSingles,
  reduceLockedCandidates,
  reduceNakedPairs,
];

/** 候補をこれ以上減らせなくなるまで絞る。矛盾が見つかったら false を返す。 */
function reduceAll(state: SearchState): boolean {
  let step = 0;
  while (step < REDUCERS.length) {
    const result = REDUCERS[step](state);
    if (result === "contradiction") return false;
    step = result === "changed" ? 0 : step + 1;
  }
  return true;
}

/** 次に試す手。`masks[index]` を `mask` の1つの数字に決める。 */
interface Move {
  index: number;
  mask: number;
}

/**
 * 次に試す手を、選択肢が少ない箇所から選ぶ。
 * 「1マスに入る数字」に加えて「行・列・ブロック内で1つの数字が入るマス」も調べる。
 * 戻り値はどれか1つが必ず正しい手の一覧。すべてのマスが決まっていれば null。
 */
function findBranchMoves(masks: Uint16Array): Move[] | null {
  let bestCell = -1;
  let bestCount = 10;
  for (let index = 0; index < CELL_COUNT && bestCount > 2; index++) {
    const count = DIGIT_COUNTS[masks[index]];
    if (count > 1 && count < bestCount) {
      bestCell = index;
      bestCount = count;
    }
  }
  if (bestCell === -1) return null;

  if (bestCount > 2) {
    for (const unit of UNITS) {
      let once = 0;
      let twice = 0;
      let thrice = 0;
      for (const index of unit) {
        thrice |= twice & masks[index];
        twice |= once & masks[index];
        once |= masks[index];
      }
      const doubles = twice & ~thrice;
      if (doubles === 0) continue;
      const mask = doubles & -doubles;
      return unit.filter((index) => masks[index] & mask).map((index) => ({ index, mask }));
    }
  }

  const moves: Move[] = [];
  for (let rest = masks[bestCell]; rest > 0; rest &= rest - 1) {
    moves.push({ index: bestCell, mask: rest & -rest });
  }
  return moves;
}

/**
 * 盤面を解く。2つ目の解が見つかった時点で探索を止める。
 * 計算が長くかかる盤面がまれにあるので、`timeLimitMs` を過ぎたら打ち切る。
 */
export function solveBoard(board: Board, timeLimitMs = Infinity): SolveResult {
  const deadline = performance.now() + timeLimitMs;
  let solution: Board | null = null;

  /** 解の個数か時間切れが確定し、探索を終えるときに状態を返す。 */
  function search(state: SearchState): "multiple" | "timeout" | null {
    if (performance.now() > deadline) return "timeout";
    if (!reduceAll(state)) return null;

    const moves = findBranchMoves(state.masks);
    if (moves === null) {
      if (solution !== null) return "multiple";
      solution = Array.from(state.masks, (mask) => Math.log2(mask) + 1);
      return null;
    }

    for (const { index, mask } of moves) {
      const next = { masks: state.masks.slice(), placed: state.placed.slice() };
      next.masks[index] = mask;
      const stopped = search(next);
      if (stopped !== null) return stopped;
    }
    return null;
  }

  const stopped = search({
    masks: Uint16Array.from(board, (value) => (value === 0 ? ALL_DIGITS : 1 << (value - 1))),
    placed: new Uint8Array(CELL_COUNT),
  });
  return { status: stopped ?? (solution === null ? "unsolvable" : "unique"), solution };
}
