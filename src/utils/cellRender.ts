import type { CellRenderInfo, CellVariant } from "@/types";

// ============================================================
//  Cell rendering helpers (pure functions, no React dependency)
// ============================================================

/** 文字色のみを扱う。背景色は getCellBackgroundClass に一本化し、bg-* クラス同士の
 *  衝突（Tailwind はクラス記述順ではなく生成後の CSS 順で勝敗が決まるため事故りやすい）を避ける。 */
export function getFilledTextClasses(variant: CellVariant, isError: boolean): string {
  if (isError) return "text-red-600";
  switch (variant) {
    case "user":
      return "font-bold text-slate-800";
    case "logic":
      return "font-bold text-green-600";
    case "guess":
      return "font-bold text-orange-500";
    default:
      return "";
  }
}

/**
 * セル背景色を「リプレイの手順 > 選択中 > 入力エラー > 同じ数字 > 同じ行/列/ブロック(Peer) > 確定方法 > 通常」
 * の優先順位で1つだけ決定する。bg-* を複数同時に付けると Tailwind の生成順依存で
 * どちらが勝つか読めなくなるため、必ずこの関数の戻り値ひとつだけを bg クラスとして使う。
 */
export function getCellBackgroundClass(
  variant: CellVariant,
  isError: boolean,
  isSelected: boolean,
  isPeer: boolean,
  isSameValue: boolean,
  highlight: CellRenderInfo["highlight"],
): string {
  if (highlight === "target") return "bg-amber-300";
  if (highlight === "basis") return "bg-amber-100";
  if (isSelected) return "bg-indigo-50";
  if (isError) return "bg-red-100";
  if (isSameValue) return "bg-indigo-100/70";
  if (isPeer) return "bg-slate-100";
  if (variant === "logic") return "bg-green-50/40";
  if (variant === "guess") return "bg-orange-50/40";
  return "bg-white";
}
