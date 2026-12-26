import { describe, expect, it } from "vitest";
import type { Board } from "@/types";
import { PRESET, generateStepsWithSmartLogic, isValidBoard, solveBacktrack } from "./sudokuLogic";

function parse(text: string): Board {
  return [...text].map(Number);
}

const SOLVABLE: [string, Board][] = [
  ["テスト問題", PRESET],
  ["空の盤面", parse("0".repeat(81))],
  ["難問", parse("800000000003600000070090200050007000000045700000100030001000068008500010090000400")],
  // 先頭のマスから順に試す方法では、計算が終わらず画面が固まっていた問題
  ["ヒント17個", parse("000000000000003085001020000000507000004000100090000000500000073002010000000040009")],
];

const UNSOLVABLE: [string, Board][] = [
  // 最終行の右端には9しか入らないが、同じ列にすでに9がある
  ["最終行に数字が入らない", parse("0".repeat(63) + "000000009" + "123456780")],
  ["矛盾が見つかりにくい", parse("000005080000601043000000000010500000000106000300000005530000061000000004000000000")],
  ["総当たりの分岐が多い", parse("000007302000000000310000009506000000004000005030000000025009000090205070000000000")],
];

describe("solveBacktrack", () => {
  it.each(SOLVABLE)("%s を解く", (_, puzzle) => {
    const board = [...puzzle];

    expect(solveBacktrack(board)).toBe("solved");
    expect(board).not.toContain(0);
    expect(isValidBoard(board)).toBe(true);
    puzzle.forEach((value, i) => {
      if (value !== 0) expect(board[i]).toBe(value);
    });
  });

  it.each(UNSOLVABLE)("解なしと判定し、盤面を変えない: %s", (_, puzzle) => {
    const board = [...puzzle];

    expect(isValidBoard(board)).toBe(true);
    expect(solveBacktrack(board)).toBe("unsolvable");
    expect(board).toEqual(puzzle);
  });

  it("制限時間を過ぎたら打ち切り、盤面を変えない", () => {
    // 解なしと分かるまでに10秒以上かかる盤面
    const puzzle = parse(
      "030000000000708400070000000000000000080000000560000020001000000003000100000007608",
    );
    const board = [...puzzle];

    expect(solveBacktrack(board, 50)).toBe("timeout");
    expect(board).toEqual(puzzle);
  });
});

describe("generateStepsWithSmartLogic", () => {
  it.each(SOLVABLE)("手順を順に適用すると解になる: %s", (_, puzzle) => {
    const solution = [...puzzle];
    solveBacktrack(solution);

    const replayed = [...puzzle];
    for (const { index, value } of generateStepsWithSmartLogic(puzzle, solution)) {
      expect(replayed[index]).toBe(0);
      replayed[index] = value;
    }
    expect(replayed).toEqual(solution);
  });
});
