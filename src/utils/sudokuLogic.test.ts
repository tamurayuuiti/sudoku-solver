import { describe, expect, it } from "vitest";
import type { Board } from "@/types";
import { solveBoard } from "./solveBoard";
import { PRESET, generateStepsWithSmartLogic } from "./sudokuLogic";

function parse(text: string): Board {
  return [...text].map(Number);
}

const PUZZLES: [string, Board][] = [
  ["テスト問題", PRESET],
  ["空の盤面", parse("0".repeat(81))],
  ["難問", parse("800000000003600000070090200050007000000045700000100030001000068008500010090000400")],
  ["ヒント17個", parse("000000000000003085001020000000507000004000100090000000500000073002010000000040009")],
];

describe("generateStepsWithSmartLogic", () => {
  it.each(PUZZLES)("手順を順に適用すると解になる: %s", (_, puzzle) => {
    const solution = solveBoard(puzzle).solution!;

    const replayed = [...puzzle];
    for (const { index, value } of generateStepsWithSmartLogic(puzzle, solution)) {
      expect(replayed[index]).toBe(0);
      replayed[index] = value;
    }
    expect(replayed).toEqual(solution);
  });
});
