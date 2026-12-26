import type { CellRenderInfo } from "@/types";
import { getCellBackgroundClass, getFilledTextClasses } from "@/utils/cellRender";
import { arePeers } from "@/utils/sudokuUnits";

const BLOCK_SLOTS = [0, 1, 2] as const;

/**
 * 盤面1マスの表示。盤面 (SudokuBoard) からしか使われない
 * 内部部品のため、本ファイル内に留めて非公開（export しない）にする。
 *
 * 選択中の枠は、線を除いたマスの内側（padding-box）いっぱいに ::before で描く。
 * どの位置のマスでも、線を隠さず、四辺が同じ太さになる。
 *
 * 出現アニメーションは数字だけに付ける。マスに付けると、線や背景も一緒に動く。
 */
function SudokuCell({
  info,
  showCandidates,
  isSelected,
  isPeer,
  isSameValue,
  lineClass,
  onClick,
}: {
  info: CellRenderInfo;
  showCandidates: boolean;
  isSelected: boolean;
  isPeer: boolean;
  isSameValue: boolean;
  lineClass: string;
  onClick: () => void;
}) {
  const isEmpty = info.value === 0;
  const bgClass = getCellBackgroundClass(
    info.variant,
    info.isError,
    isSelected,
    isPeer,
    isSameValue,
    info.highlight,
  );
  const selectionClass = isSelected
    ? "before:absolute before:inset-0 before:border-2 before:border-indigo-500 before:pointer-events-none"
    : "";

  return (
    <div
      onClick={onClick}
      className={`relative flex-1 min-w-0 flex items-center justify-center ${bgClass} ${lineClass} select-none cursor-pointer text-[clamp(1.2rem,4vw,1.5rem)] ${
        isEmpty ? "hover:bg-slate-50" : ""
      } ${getFilledTextClasses(info.variant, info.isError)} ${selectionClass}`}
    >
      {!isEmpty && <span className="animate-pop">{info.value}</span>}
      {isEmpty && showCandidates && info.candidates && info.candidates.length > 0 && (
        <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none z-10">
          {Array.from({ length: 9 }, (_, i) => i + 1).map((num) => (
            <span
              key={num}
              className={`flex items-center justify-center text-[clamp(8px,2vw,10px)] leading-none ${
                num === info.eliminatedCandidate ? "font-bold text-red-600 line-through" : "text-slate-400"
              }`}
            >
              {info.candidates!.includes(num) || num === info.eliminatedCandidate ? num : ""}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * 9x9 の数独盤面全体。各マスの描画情報 (cellInfos) を受け取って
 * 並べるだけで、盤面のロジック（候補計算・確定処理）は持たない。
 *
 * 「段（3ブロック）> ブロック > 行 > マス」の入れ子にし、太線は段とブロックの、
 * 細線は行とマスの border として、右側と下側だけに引く。線はどれも自分の場所を
 * 持つので、線どうしや、線とマスの中身が重ならない。
 *
 * 各階層は grid の 1fr ではなく flex-1 で分ける。flex-basis が 0 の要素は、
 * border を除いた残りを等分するため、線の太さが違っても81マスの内側が同じ大きさになる。
 * 線を gap や背景色で作らないのは、画面の拡大率が125%や150%のときに、
 * 太さが場所によって変わるため。border の太さは、どこでも同じ画素数に揃う。
 *
 * selectedCell を受け取り、選択セル本体・同じ行/列/ブロック(Peer)・
 * 同じ数字のセルをハイライトすることで、キーボード/マウスどちらの操作でも
 * 「今どこを触っているか」が一目で分かるようにする。
 */
export function SudokuBoard({
  cellInfos,
  showCandidates,
  selectedCell,
  onCellClick,
}: {
  cellInfos: CellRenderInfo[];
  showCandidates: boolean;
  selectedCell: number | null;
  onCellClick: (index: number) => void;
}) {
  // 手順の対象と根拠を見やすくするため、その間は選択セルに関連するハイライトを出さない
  const isExplaining = cellInfos.some((info) => info.highlight !== undefined);
  const selectedValue = selectedCell !== null ? cellInfos[selectedCell].value : 0;

  const renderCell = (index: number, lineClass: string) => {
    const info = cellInfos[index];
    const isSelected = index === selectedCell;
    const isPeer = !isExplaining && !isSelected && selectedCell !== null && arePeers(index, selectedCell);
    const isSameValue =
      !isExplaining && !isSelected && selectedValue !== 0 && info.value === selectedValue;

    return (
      <SudokuCell
        key={index}
        info={info}
        showCandidates={showCandidates}
        isSelected={isSelected}
        isPeer={isPeer}
        isSameValue={isSameValue}
        lineClass={lineClass}
        onClick={() => onCellClick(index)}
      />
    );
  };

  return (
    <div className="flex flex-col aspect-square border-2 border-slate-700 bg-white mb-6 select-none">
      {BLOCK_SLOTS.map((band) => (
        <div key={band} className={`flex-1 min-h-0 flex border-slate-700 ${band < 2 ? "border-b-2" : ""}`}>
          {BLOCK_SLOTS.map((stack) => (
            <div
              key={stack}
              className={`flex-1 min-w-0 flex flex-col border-slate-700 ${stack < 2 ? "border-r-2" : ""}`}
            >
              {BLOCK_SLOTS.map((row) => (
                <div
                  key={row}
                  className={`flex-1 min-h-0 flex border-slate-300 ${row < 2 ? "border-b" : ""}`}
                >
                  {BLOCK_SLOTS.map((col) =>
                    renderCell(
                      (band * 3 + row) * 9 + stack * 3 + col,
                      col < 2 ? "border-r border-slate-300" : "",
                    ),
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
