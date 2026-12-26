import type { EliminationTechnique, SolutionStep } from "@/types";
import { toRowCol } from "./sudokuUnits";

// ============================================================
//  解法リプレイの説明文
// ============================================================

const TECHNIQUE_NAMES: Record<EliminationTechnique, string> = {
  lockedCandidates: "Locked Candidates",
  nakedPairs: "Naked Pairs",
  nakedTriples: "Naked Triples",
  contradiction: "仮定と矛盾",
};

export interface StepDescription {
  title: string;
  text: string;
}

function cellName(index: number): string {
  const { row, col } = toRowCol(index);
  return `${row + 1}行${col + 1}列`;
}

/** getAllUnits() での番号（行、列、ブロックの順に9つずつ）を名前にする。 */
function unitName(unit: number): string {
  if (unit < 9) return `${unit + 1}行目`;
  if (unit < 18) return `${unit - 8}列目`;
  const block = unit - 18;
  return `${["上", "中央", "下"][Math.floor(block / 3)]}段の${["左", "中央", "右"][block % 3]}のブロック`;
}

function viaText(via: EliminationTechnique[]): string {
  if (via.length === 0) return "";
  return `${via.map((technique) => TECHNIQUE_NAMES[technique]).join("、")}で候補を絞ると、`;
}

export function describeStep({ index, value, reason }: SolutionStep): StepDescription {
  const cell = cellName(index);
  switch (reason.type) {
    case "nakedSingle":
      return {
        title: `Naked Single：${cell}は ${value}`,
        text: `${viaText(reason.via)}このマスに入る数字は ${value} だけです。`,
      };
    case "hiddenSingle":
      return {
        title: `Hidden Single：${cell}は ${value}`,
        text: `${viaText(reason.via)}${unitName(reason.unit)}で ${value} が入るマスはここだけです。`,
      };
    case "contradiction": {
      const { conflict, filledCount } = reason;
      const deadEnd =
        conflict.type === "cell"
          ? `${cellName(conflict.index)}に入る数字`
          : `${unitName(conflict.unit)}に ${conflict.value} が入るマス`;
      const progress = filledCount === 1 ? "入れると" : `入れて${filledCount}マス目まで進めると`;
      return {
        title: `仮定と矛盾：${cell}は ${value} ではない`,
        text: `仮に ${value} を${progress}、${deadEnd}がなくなります。`,
      };
    }
    case "guess":
      return {
        title: `推測：${cell}は ${value}`,
        text: "使える手法では理由を示せないため、解答の数字を置きました。",
      };
  }
}

/** リプレイの位置に応じた説明。最初と最後では、手順全体の説明を返す。 */
export function describeReplay(steps: SolutionStep[], position: number): StepDescription {
  if (position === steps.length) {
    const eliminated = steps.filter((step) => step.reason.type === "contradiction").length;
    const guessed = steps.filter((step) => step.reason.type === "guess").length;
    const placed = steps.length - eliminated - guessed;
    return {
      title: "解き終わった盤面",
      text: `論理的推論 ${placed}回、仮定と矛盾 ${eliminated}回、推測 ${guessed}回。スライダーを動かすと、各手順の理由を確認できます。`,
    };
  }
  if (position === 0) {
    return { title: "最初の盤面", text: "スライダーを右に動かすと、解く手順を順に確認できます。" };
  }
  return describeStep(steps[position - 1]);
}
