import { describe, expect, it } from "vitest";
import type { Board, SolutionStep } from "@/types";
import { generateSolutionSteps } from "./solutionSteps";
import { solveBoard } from "./solveBoard";
import { describeReplay } from "./stepText";
import { PRESET } from "./sudokuLogic";
import { getAllUnits, usedNumbersAt, toRowCol } from "./sudokuUnits";

function parse(text: string): Board {
  return [...text].map(Number);
}

const PUZZLES: [string, Board][] = [
  ["テスト問題", PRESET],
  ["空の盤面", parse("0".repeat(81))],
  ["難問", parse("800000000003600000070090200050007000000045700000100030001000068008500010090000400")],
  ["ヒント17個", parse("000000000000003085001020000000507000004000100090000000500000073002010000000040009")],
];

function solve(puzzle: Board): { solution: Board; steps: SolutionStep[] } {
  const solution = solveBoard(puzzle).solution!;
  return { solution, steps: generateSolutionSteps(puzzle, solution) };
}

describe("generateSolutionSteps", () => {
  it.each(PUZZLES)("手順を順に適用すると解になり、正しい数字を除かない: %s", (_, puzzle) => {
    const { solution, steps } = solve(puzzle);

    const board = [...puzzle];
    for (const { kind, index, value } of steps) {
      expect(board[index]).toBe(0);
      if (kind === "place") board[index] = value;
      else expect(solution[index]).not.toBe(value);
    }
    expect(board).toEqual(solution);
  });

  it.each(PUZZLES)("絞り込みを使わない手順は、その時点の盤面だけで成り立つ: %s", (_, puzzle) => {
    const board = [...puzzle];
    const fits = (index: number, value: number) => {
      const { row, col } = toRowCol(index);
      return board[index] === 0 && !usedNumbersAt(board, row, col).has(value);
    };

    for (const { kind, index, value, reason } of solve(puzzle).steps) {
      if (reason.type === "nakedSingle" && reason.via.length === 0) {
        expect([1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => fits(index, n))).toEqual([value]);
      }
      if (reason.type === "hiddenSingle" && reason.via.length === 0) {
        expect(getAllUnits()[reason.unit].filter((i) => fits(i, value))).toEqual([index]);
      }
      if (kind === "place") board[index] = value;
    }
  });

  it("テスト問題を推測なしで解く", () => {
    const types = solve(PRESET).steps.map((step) => step.reason.type);
    expect(types).toContain("contradiction");
    expect(types).not.toContain("guess");
  });
});

describe("describeReplay", () => {
  it("手順の理由を文章にする", () => {
    const steps: SolutionStep[] = [
      { kind: "place", index: 0, value: 5, reason: { type: "hiddenSingle", unit: 18, via: ["nakedPairs"] }, basis: [] },
      {
        kind: "eliminate",
        index: 80,
        value: 3,
        reason: { type: "contradiction", conflict: { type: "cell", index: 9 }, filledCount: 4 },
        basis: [9],
      },
      { kind: "place", index: 80, value: 1, reason: { type: "nakedSingle", via: [] }, basis: [] },
    ];

    expect(describeReplay(steps, 1)).toEqual({
      title: "Hidden Single：1行1列は 5",
      text: "Naked Pairsで候補を絞ると、上段の左のブロックで 5 が入るマスはここだけです。",
    });
    expect(describeReplay(steps, 2)).toEqual({
      title: "仮定と矛盾：9行9列は 3 ではない",
      text: "仮に 3 を入れて4マス目まで進めると、2行1列に入る数字がなくなります。",
    });
    expect(describeReplay(steps, 3).text).toContain("論理的推論 2回、仮定と矛盾 1回、推測 0回");
  });
});
