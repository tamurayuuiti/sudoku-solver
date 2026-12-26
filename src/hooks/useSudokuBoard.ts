import { useCallback, useMemo, useState } from "react";
import type { Board, CellRenderInfo, CellVariant, SolutionStep, StatusMessage, StepMethod } from "@/types";
import {
  BOARD_SIZE,
  PRESET,
  getAllSmartCandidates,
  isValidBoard,
  isValidPlacement,
} from "@/utils/sudokuLogic";
import { generateSolutionSteps } from "@/utils/solutionSteps";
import { solveBoard } from "@/utils/solveBoard";
import type { SolveStatus } from "@/utils/solveBoard";
import { useKeyboardControl } from "./useKeyboardControl";

/** 初期選択セル（盤面中央）。ページを開いた直後からキーボード操作をすぐ使えるようにするため。 */
const DEFAULT_SELECTED_CELL = 40;

/** 計算を打ち切るまでの秒数。計算中は画面が止まるため、長く待たせない値にする。 */
const SOLVE_TIME_LIMIT_SEC = 3;

/** 解が1つ以上見つかったときの表示。 */
const SOLVED_MESSAGES: Record<Exclude<SolveStatus, "unsolvable">, StatusMessage> = {
  unique: { text: "完了！", color: "text-green-600" },
  multiple: { text: "完了！解は複数あります", color: "text-orange-500" },
  timeout: { text: "完了！他の解は未確認です", color: "text-orange-500" },
};

/** 盤面に矛盾が残っていれば警告を、なければ null を返す。 */
function getConflictStatus(board: Board): StatusMessage | null {
  return isValidBoard(board) ? null : { text: "矛盾があります", color: "text-red-500" };
}

/**
 * 数独盤面の状態・ユーザー操作・ソルバー実行・リプレイ表示までを
 * まとめて扱うカスタムHook。App コンポーネントが直接 useState/useCallback
 * を多数抱えていた状態を、盤面に関する一つの責務としてここに集約する。
 *
 * マウス（クリック）とキーボードは同じ selectedCell / setCellValue を共有するため、
 * どちらで操作しても状態が食い違わない。
 */
export function useSudokuBoard() {
  const [boardState, setBoardState] = useState<Board>(() => Array<number>(BOARD_SIZE).fill(0));
  const [userInputIndices, setUserInputIndices] = useState<Set<number>>(() => new Set());
  const [solutionSteps, setSolutionSteps] = useState<SolutionStep[]>([]);
  const [selectedTool, setSelectedTool] = useState<number>(1);
  const [showCandidates, setShowCandidates] = useState<boolean>(true);
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const [replayActive, setReplayActive] = useState<boolean>(false);
  const [replayStep, setReplayStep] = useState<number>(0);
  const [selectedCell, setSelectedCell] = useState<number | null>(DEFAULT_SELECTED_CELL);

  const hideReplay = useCallback(() => {
    setReplayActive(false);
    setSolutionSteps([]);
    setReplayStep(0);
  }, []);

  /**
   * 指定セルに値をセットする共通処理。クリック（ツールパレットの値）・
   * キーボード入力（数字キー / クリア）の両方から利用する単一の入力経路。
   */
  const setCellValue = useCallback(
    (index: number, value: number) => {
      if (replayActive) hideReplay();

      const next = [...boardState];
      next[index] = value;
      setBoardState(next);

      if (value === 0) {
        setUserInputIndices((prev) => {
          const nextSet = new Set(prev);
          nextSet.delete(index);
          return nextSet;
        });
      } else {
        setUserInputIndices((prev) => new Set(prev).add(index));
      }
      // 変更したマスだけでなく盤面全体を見て、別のマスに残る矛盾の警告を消さないようにする。
      setStatus(getConflictStatus(next));
    },
    [replayActive, hideReplay, boardState],
  );

  /**
   * クリックは選択を基本とし、空きマスへの入力と、消去ツールでの消去だけを行う。
   * 入力済みのマスは上書きせず、解答の表示中は盤面を変更しない。
   */
  const handleCellClick = useCallback(
    (index: number) => {
      setSelectedCell(index);
      if (replayActive) return;

      const isErasing = selectedTool === 0;
      const isEmpty = boardState[index] === 0;
      if (isErasing !== isEmpty) setCellValue(index, selectedTool);
    },
    [replayActive, boardState, setCellValue, selectedTool],
  );

  /**
   * キーボードでの数字入力・クリア。ツールパレットの選択状態（selectedTool）にも
   * 反映することで、キーボードとパレットの見た目・挙動の一貫性を保つ。
   */
  const handleKeyboardInput = useCallback(
    (index: number, value: number) => {
      setSelectedTool(value);
      setCellValue(index, value);
    },
    [setCellValue],
  );

  useKeyboardControl({
    selectedCell,
    setSelectedCell,
    onInputValue: handleKeyboardInput,
  });

  const loadPreset = useCallback(() => {
    const nextBoard = Array<number>(BOARD_SIZE).fill(0);
    const nextUserInputs = new Set<number>();
    for (let i = 0; i < 81; i++) {
      if (PRESET[i] !== 0) {
        nextBoard[i] = PRESET[i];
        nextUserInputs.add(i);
      }
    }
    setBoardState(nextBoard);
    setUserInputIndices(nextUserInputs);
    setStatus({ text: "テスト問題をロードしました", color: "text-blue-600" });
    hideReplay();
  }, [hideReplay]);

  const resetBoard = useCallback(() => {
    setBoardState(Array<number>(BOARD_SIZE).fill(0));
    setUserInputIndices(new Set());
    setStatus(null);
    hideReplay();
  }, [hideReplay]);

  const clearSolutionOnly = useCallback(() => {
    setBoardState((prev) => prev.map((v, i) => (userInputIndices.has(i) ? v : 0)));
    setStatus(getConflictStatus(boardState));
    hideReplay();
  }, [boardState, userInputIndices, hideReplay]);

  const runSolver = useCallback(() => {
    setStatus(null);
    hideReplay();

    if (!isValidBoard(boardState)) {
      setStatus({ text: "盤面に矛盾があります", color: "text-red-500" });
      return;
    }

    const startTime = performance.now();
    const { status: result, solution } = solveBoard(boardState, SOLVE_TIME_LIMIT_SEC * 1000);
    const elapsed = (performance.now() - startTime).toFixed(2);

    if (result === "unsolvable") {
      setStatus({ text: `解なし (${elapsed}ms)`, color: "text-orange-500" });
      return;
    }
    if (solution === null) {
      setStatus({ text: `${SOLVE_TIME_LIMIT_SEC}秒以内に解けませんでした`, color: "text-orange-500" });
      return;
    }

    const steps = generateSolutionSteps(boardState, solution);
    setSolutionSteps(steps);
    setReplayActive(true);
    setReplayStep(steps.length);
    const { text, color } = SOLVED_MESSAGES[result];
    setStatus({ text: `${text} (${elapsed}ms)`, color });
  }, [boardState, hideReplay]);

  /** リプレイで説明する手順。最初と、解き終わった盤面では null。 */
  const currentStep =
    replayActive && replayStep > 0 && replayStep < solutionSteps.length
      ? solutionSteps[replayStep - 1]
      : null;

  // Derived render state for the 81 cells, recomputed whenever inputs that affect
  // the visible board change (board contents, replay position, candidate visibility).
  const cellInfos = useMemo<CellRenderInfo[]>(() => {
    if (replayActive) {
      const tempBoard = Array<number>(81).fill(0);
      const methods = new Map<number, StepMethod>();

      userInputIndices.forEach((idx) => {
        tempBoard[idx] = boardState[idx];
      });
      for (let k = 0; k < replayStep; k++) {
        const s = solutionSteps[k];
        if (s.kind === "eliminate") continue;
        tempBoard[s.index] = s.value;
        methods.set(s.index, s.reason.type === "guess" ? "guess" : "logic");
      }

      // 表示中の手順で除く数字は、除く前の候補の中で示す
      const excluded = solutionSteps
        .slice(0, replayStep)
        .filter((s) => s.kind === "eliminate" && s !== currentStep);
      const candidatesMap = showCandidates ? getAllSmartCandidates(tempBoard, excluded) : [];

      const getHighlight = (index: number): CellRenderInfo["highlight"] => {
        if (index === currentStep?.index) return "target";
        return currentStep?.basis.includes(index) ? "basis" : undefined;
      };

      return Array.from({ length: 81 }, (_, i) => {
        const val = tempBoard[i];
        if (val !== 0) {
          const variant: CellVariant = userInputIndices.has(i)
            ? "user"
            : methods.get(i) === "guess"
              ? "guess"
              : "logic";
          return { value: val, candidates: null, variant, isError: false, highlight: getHighlight(i) };
        }
        return {
          value: 0,
          candidates: showCandidates ? candidatesMap[i] ?? [] : null,
          variant: "empty",
          isError: false,
          highlight: getHighlight(i),
          eliminatedCandidate:
            currentStep?.kind === "eliminate" && currentStep.index === i ? currentStep.value : undefined,
        };
      });
    }

    // Normal (non-replay) board display
    return boardState.map((val, i) => {
      if (val === 0) {
        return { value: 0, candidates: null, variant: "empty", isError: false };
      }
      const isUser = userInputIndices.has(i);
      const isError = isUser && !isValidPlacement(boardState, i, val);
      return {
        value: val,
        candidates: null,
        variant: isUser ? "user" : "logic",
        isError,
      };
    });
  }, [boardState, userInputIndices, replayActive, replayStep, solutionSteps, currentStep, showCandidates]);

  return {
    cellInfos,
    selectedTool,
    setSelectedTool,
    showCandidates,
    setShowCandidates,
    status,
    replayActive,
    replayStep,
    setReplayStep,
    solutionSteps,
    selectedCell,
    handleCellClick,
    loadPreset,
    resetBoard,
    clearSolutionOnly,
    runSolver,
  };
}