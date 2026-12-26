// ============================================================
//  Board primitives
// ============================================================

/** 1マスの値。0 = 空, 1-9 = 入力済み。 */
export type CellValue = number;

/** 81マス分の盤面（行優先、長さ81の配列）。 */
export type Board = CellValue[];

/** 81マス分の候補数字。null = 入力済みセル（候補なし）。 */
export type Candidates = (number[] | null)[];

// ============================================================
//  Solving steps
// ============================================================

/** 1マスがどう確定したか。論理的解法 or 推測（理由を示せず、解答の数字を置いた）。 */
export type StepMethod = "logic" | "guess";

/** 候補を減らす手法。 */
export type EliminationTechnique =
  | "lockedCandidates"
  | "nakedPairs"
  | "nakedTriples"
  | "contradiction";

/** 仮に数字を入れて行き詰まった場所。入る数字がないマス、または入るマスがない数字。 */
export type Conflict =
  | { type: "cell"; index: number }
  | { type: "digit"; unit: number; value: number };

/** その手順が成り立つ理由。unit は getAllUnits() での番号。 */
export type StepReason =
  | { type: "nakedSingle"; via: EliminationTechnique[] }
  | { type: "hiddenSingle"; unit: number; via: EliminationTechnique[] }
  | { type: "contradiction"; conflict: Conflict; filledCount: number }
  | { type: "guess" };

/**
 * 解法手順の1件。
 * "place" は数字の確定、"eliminate" は「この数字は入らない」と分かったことを表す。
 */
export interface SolutionStep {
  kind: "place" | "eliminate";
  index: number;
  value: number;
  reason: StepReason;
  /** 根拠になるマス。 */
  basis: number[];
}

// ============================================================
//  Status message (UI)
// ============================================================

/** ステータス表示に使う Tailwind のテキストカラークラス。 */
export type StatusColor =
  | "text-blue-600"
  | "text-red-500"
  | "text-green-600"
  | "text-orange-500";

/** 画面上部に表示するステータスメッセージ。 */
export interface StatusMessage {
  text: string;
  color: StatusColor;
}

// ============================================================
//  Cell rendering
// ============================================================

/**
 * セルの表示バリアント。
 * "empty" | "user" はマス自体の状態、"logic" | "guess" は
 * ソルバーによる確定方法（StepMethod と同じ意味）を表す。
 */
export type CellVariant = "empty" | "user" | StepMethod;

/** 1マスを描画するために必要な情報。 */
export interface CellRenderInfo {
  value: number;
  candidates: number[] | null;
  variant: CellVariant;
  isError: boolean;
  /** 表示中の手順での役割。target は対象のマス、basis は根拠のマス。 */
  highlight?: "target" | "basis";
  /** 表示中の手順で「入らない」と分かった数字。 */
  eliminatedCandidate?: number;
}