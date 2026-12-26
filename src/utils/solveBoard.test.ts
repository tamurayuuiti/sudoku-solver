import { describe, expect, it, vi } from "vitest";
import type { Board } from "@/types";
import { solveBoard } from "./solveBoard";
import { PRESET, isValidBoard } from "./sudokuLogic";

function parse(text: string): Board {
  return [...text].map(Number);
}

const HARD = parse("800000000003600000070090200050007000000045700000100030001000068008500010090000400");

const UNIQUE: [string, Board][] = [
  ["テスト問題", PRESET],
  ["難問", HARD],
  ["ヒント17個", parse("000000000000003085001020000000507000004000100090000000500000073002010000000040009")],
];

const MULTIPLE: [string, Board][] = [
  ["空の盤面", parse("0".repeat(81))],
  ["ヒントが足りない問題", PRESET.map((value, i) => (i < 27 ? 0 : value))],
];

const UNSOLVABLE: [string, Board][] = [
  // 最終行の右端には9しか入らないが、同じ列にすでに9がある
  ["最終行に数字が入らない", parse("0".repeat(63) + "000000009" + "123456780")],
  ["矛盾が見つかりにくい", parse("000005080000601043000000000010500000000106000300000005530000061000000004000000000")],
  ["分岐が多い", parse("000007302000000000310000009506000000004000005030000000025009000090205070000000000")],
];

function expectSolutionOf(puzzle: Board, solution: Board | null) {
  expect(solution).toHaveLength(81);
  expect(solution).not.toContain(0);
  expect(isValidBoard([...solution!])).toBe(true);
  expect(puzzle.map((value, i) => (value === 0 ? 0 : solution![i]))).toEqual(puzzle);
}

describe("solveBoard", () => {
  it.each(UNIQUE)("解が1つの問題を解く: %s", (_, puzzle) => {
    const { status, solution } = solveBoard(puzzle);
    expect(status).toBe("unique");
    expectSolutionOf(puzzle, solution);
  });

  it.each(MULTIPLE)("解が複数あると判定し、そのうち1つを返す: %s", (_, puzzle) => {
    const { status, solution } = solveBoard(puzzle);
    expect(status).toBe("multiple");
    expectSolutionOf(puzzle, solution);
  });

  it.each(UNSOLVABLE)("解なしと判定する: %s", (_, puzzle) => {
    expect(isValidBoard(puzzle)).toBe(true);
    expect(solveBoard(puzzle)).toEqual({ status: "unsolvable", solution: null });
  });

  it("元の盤面を変えない", () => {
    const board = [...HARD];
    solveBoard(board);
    expect(board).toEqual(HARD);
  });

  it("制限時間を過ぎたら、解なしとは区別して打ち切る", () => {
    expect(solveBoard(HARD, -1)).toEqual({ status: "timeout", solution: null });
  });

  it("解を1つ見つけた後に時間切れになったら、その解を返す", () => {
    // 判定の終わりに近い時点から順に打ち切りを早め、解だけが見つかった状態を作る
    const now = vi.spyOn(performance, "now");
    let calls = 0;
    now.mockImplementation(() => calls++);
    try {
      solveBoard(HARD);
      const total = calls;
      const results = Array.from({ length: total }, (_, limit) => {
        calls = 0;
        return solveBoard(HARD, limit);
      });
      const partial = results.filter((r) => r.status === "timeout" && r.solution !== null);
      expect(partial.length).toBeGreaterThan(0);
      partial.forEach((r) => expectSolutionOf(HARD, r.solution));
    } finally {
      now.mockRestore();
    }
  });
});
