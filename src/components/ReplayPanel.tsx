import type { SolutionStep } from "@/types";
import { describeReplay } from "@/utils/stepText";

/**
 * ソルバー実行後のリプレイ操作 UI。
 * 現在のステップ位置とその理由・候補メモ表示の ON/OFF・凡例をまとめて扱う。
 * replayActive が false の間は親側で非表示にするため、この中では常に表示状態を前提とする。
 */
export function ReplayPanel({
  replayStep,
  steps,
  showCandidates,
  onShowCandidatesChange,
  onReplayStepChange,
}: {
  replayStep: number;
  steps: SolutionStep[];
  showCandidates: boolean;
  onShowCandidatesChange: (next: boolean) => void;
  onReplayStepChange: (next: number) => void;
}) {
  const { title, text } = describeReplay(steps, replayStep);

  return (
    <div className="mb-6 bg-slate-50 p-4 rounded-lg border border-slate-200 transition-all animate-pop">
      <div className="flex justify-between items-center mb-3">
        <div className="text-xs font-bold text-slate-500 flex items-center">
          REPLAY
          <span className="ml-2 text-indigo-600 font-mono bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
            {replayStep} / {steps.length}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Memo</span>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={showCandidates}
              onChange={(e) => onShowCandidatesChange(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600" />
          </label>
        </div>
      </div>

      <input
        type="range"
        min={0}
        max={steps.length}
        value={replayStep}
        onChange={(e) => onReplayStepChange(parseInt(e.target.value, 10))}
        className="w-full h-6 focus:outline-none block sudoku-range"
      />

      {/* 手順ごとに行数が変わってもレイアウトが動かないよう、高さを確保しておく */}
      <div className="mt-2 min-h-20 text-xs leading-relaxed text-slate-600">
        <p className="font-bold text-slate-700">{title}</p>
        <p>{text}</p>
      </div>

      <div className="flex justify-center gap-4 mt-2 text-[10px]">
        <div className="flex items-center gap-1">
          <span className="w-3 h-3 bg-green-500 rounded-sm" />
          <span className="text-slate-600">論理的推論</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="w-3 h-3 bg-orange-500 rounded-sm" />
          <span className="text-slate-600">推測</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="w-3 h-3 bg-amber-300 rounded-sm" />
          <span className="text-slate-600">対象</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="w-3 h-3 bg-amber-100 border border-amber-300 rounded-sm" />
          <span className="text-slate-600">根拠</span>
        </div>
      </div>
    </div>
  );
}