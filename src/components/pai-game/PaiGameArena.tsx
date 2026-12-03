/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  Gamepad2,
  Grid3X3,
  HelpCircle,
  Layers,
  Loader2,
  MapPin,
  Medal,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  X,
  XCircle
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import {
  PaiGameRecord,
  PaiGameScoreRecord,
  PaiGameType,
  PAI_GAME_TYPE_META,
  StarTier
} from "../../types/paiGame";
import { PAI_GAME_ASSETS } from "./paiGameAssets";
import { safeFetchJson } from "../../utils/safeFetchJson";
import { PaiGameOfflineStore } from "../../services/paiGameOfflineStore";

interface PaiGameArenaProps {
  game: PaiGameRecord;
  initialMode?: PaiGameType;
  playerName: string;
  playerIdentifier: string;
  playerClass: string;
  isPreview?: boolean;
  onExit: () => void;
  onScoreSaved?: (score: PaiGameScoreRecord, cumulativePoints: number) => void;
}

interface StepFeedbackState {
  pickedIndex: number;
  isCorrect: boolean;
  kunciIndex: number;
  explanation: string;
}

function formatSecondsMMSS(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function getStarDisplay(tier: StarTier): { label: string; colorCls: string; bgCls: string; count: number } {
  if (tier === "emas") {
    return {
      label: "Bintang Emas",
      colorCls: "text-amber-500",
      bgCls: "bg-amber-50 border-amber-300 text-amber-900",
      count: 3
    };
  }
  if (tier === "perak") {
    return {
      label: "Bintang Perak",
      colorCls: "text-slate-500",
      bgCls: "bg-slate-100 border-slate-300 text-slate-800",
      count: 2
    };
  }
  return {
    label: "Bintang Perunggu",
    colorCls: "text-orange-600",
    bgCls: "bg-orange-50 border-orange-300 text-orange-900",
    count: 1
  };
}

export default function PaiGameArena({
  game,
  initialMode,
  playerName,
  playerIdentifier,
  playerClass,
  isPreview = false,
  onExit,
  onScoreSaved
}: PaiGameArenaProps) {
  const availableModes = useMemo<PaiGameType[]>(() => {
    const modes: PaiGameType[] = [];
    if (game.modules.quiz_challenge) modes.push("quiz_challenge");
    if (game.modules.crossword) modes.push("crossword");
    if (game.modules.memory_card) modes.push("memory_card");
    if (game.modules.drag_drop) modes.push("drag_drop");
    if (game.modules.islamic_adventure) modes.push("islamic_adventure");
    if (game.modules.wheel_of_islam) modes.push("wheel_of_islam");
    return modes.length > 0 ? modes : ["quiz_challenge"];
  }, [game]);

  const [activeMode, setActiveMode] = useState<PaiGameType>(
    initialMode && availableModes.includes(initialMode) ? initialMode : availableModes[0]
  );
  const [playNonce, setPlayNonce] = useState(1);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [scoreResult, setScoreResult] = useState<PaiGameScoreRecord | null>(null);
  const [showReviewPanel, setShowReviewPanel] = useState(false);

  const totalAllowedSeconds = (game.durasiMenit || 10) * 60;

  useEffect(() => {
    if (scoreResult) return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [scoreResult, playNonce]);

  const handleSwitchMode = (mode: PaiGameType) => {
    setActiveMode(mode);
    setScoreResult(null);
    setShowReviewPanel(false);
    setElapsedSeconds(0);
    setSubmitError(null);
    setPlayNonce((n) => n + 1);
  };

  const handleRestart = () => {
    setScoreResult(null);
    setShowReviewPanel(false);
    setElapsedSeconds(0);
    setSubmitError(null);
    setPlayNonce((n) => n + 1);
  };

  const submitGameAnswers = async (answersPayload: unknown) => {
    setIsSubmitting(true);
    setSubmitError(null);
    const spent = Math.max(1, elapsedSeconds);
    try {
      if (typeof navigator !== "undefined" && navigator.onLine !== false) {
        const { data } = await safeFetchJson<{
          success: boolean;
          result?: PaiGameScoreRecord;
          cumulativePoints?: number;
          error?: string;
        }>("/api/pai-game/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameId: game.id,
            gameMode: activeMode,
            studentIdentifier: playerIdentifier,
            studentName: playerName,
            className: playerClass,
            answers: answersPayload,
            timeSpentSeconds: spent,
            previewGame: isPreview ? game : undefined
          })
        });
        if (data?.success && data.result) {
          setScoreResult(data.result);
          if (onScoreSaved) {
            onScoreSaved(data.result, data.cumulativePoints ?? data.result.totalPoints);
          }
          return;
        }
      }
    } catch (err) {
      console.warn("Falling back to offline PAI Game scoring:", err);
    }

    try {
      const localGame = PaiGameOfflineStore.getGameById(game.id) || game;
      const offlineScored = PaiGameOfflineStore.submitScore({
        game: localGame,
        gameMode: activeMode,
        studentIdentifier: playerIdentifier,
        studentName: playerName,
        className: playerClass,
        answers: answersPayload,
        timeSpentSeconds: spent,
        isPreview
      });
      setScoreResult(offlineScored.result);
      if (onScoreSaved) {
        onScoreSaved(offlineScored.result, offlineScored.cumulativePoints);
      }
    } catch (err: any) {
      setSubmitError(err?.message || "Terjadi kesalahan saat menyimpan hasil permainan.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const checkSingleStep = async (
    questionId: string,
    pickedIndex: number,
    localKunci?: number,
    localExplanation?: string
  ): Promise<StepFeedbackState> => {
    if (isPreview && localKunci !== undefined) {
      return {
        pickedIndex,
        isCorrect: pickedIndex === localKunci,
        kunciIndex: localKunci,
        explanation: localExplanation || "Pembahasan materi PAI SMP."
      };
    }

    if (typeof navigator !== "undefined" && navigator.onLine !== false) {
      try {
        const { data } = await safeFetchJson<{
          success: boolean;
          isCorrect?: boolean;
          kunciIndex?: number;
          explanation?: string;
        }>("/api/pai-game/check-step", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameId: game.id,
            gameMode: activeMode,
            questionId,
            pickedIndex,
            previewGame: isPreview ? game : undefined
          })
        });
        if (data?.success) {
          return {
            pickedIndex,
            isCorrect: Boolean(data.isCorrect),
            kunciIndex: Number(data.kunciIndex ?? 0),
            explanation: String(data.explanation || "")
          };
        }
      } catch {
        // Fallback to local offline check below
      }
    }

    const storedGame = PaiGameOfflineStore.getGameById(game.id) || game;
    if (localKunci !== undefined) {
      return {
        pickedIndex,
        isCorrect: pickedIndex === localKunci,
        kunciIndex: localKunci,
        explanation: localExplanation || "Pembahasan tersedia pada ringkasan hasil akhir."
      };
    }
    return PaiGameOfflineStore.checkSingleStep(storedGame, activeMode, questionId, pickedIndex);
  };

  const remainingSeconds = Math.max(0, totalAllowedSeconds - elapsedSeconds);
  const modeMeta = PAI_GAME_TYPE_META[activeMode];

  return (
    <div className="space-y-5">
      {/* Top Arena Header */}
      <div className="rounded-3xl bg-gradient-to-r from-[#0B1B3B] via-[#0F2752] to-[#0284C7] text-white p-5 sm:p-6 shadow-xl border border-sky-400/25">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer shrink-0"
              title="Kembali ke Dashboard"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-sky-200 font-semibold">
                <span className="text-amber-300 font-bold uppercase tracking-wide">{modeMeta.label}</span>
                <span aria-hidden="true">·</span>
                <span>Kelas {game.kelas} (Fase {game.fase})</span>
                <span aria-hidden="true">·</span>
                <span>{game.tingkatKesulitan}</span>
                {isPreview && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-300 font-bold">Mode Preview Guru</span>
                  </>
                )}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-white truncate">
                {game.judulGame}
              </h2>
              <p className="text-xs text-sky-100/90 truncate">
                Materi: {game.judulMateri} — {game.subMateri}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-xs flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-300" />
              <div>
                <span className="block text-[10px] text-sky-200 leading-none">Sisa Waktu</span>
                <strong className="font-mono text-sm font-bold text-white tabular-nums">
                  {formatSecondsMMSS(remainingSeconds)}
                </strong>
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-xs">
              <span className="block text-[10px] text-sky-200 leading-none">Pemain</span>
              <strong className="text-xs font-bold text-amber-300">{playerName} ({playerClass})</strong>
            </div>
          </div>
        </div>

        {/* Mode Switcher when multiple games exist */}
        {availableModes.length > 1 && (
          <div className="mt-4 pt-3.5 border-t border-white/15 flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-xs font-semibold text-sky-200 whitespace-nowrap shrink-0 mr-1">
              Pilih Permainan:
            </span>
            {availableModes.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleSwitchMode(m)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                  activeMode === m
                    ? "bg-amber-400 text-[#0B1B3B] shadow-md"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                {PAI_GAME_TYPE_META[m].shortLabel}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Error Banner */}
      {submitError && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <XCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{submitError}</span>
          </div>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            className="text-rose-700 hover:text-rose-900 font-bold cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Submitting Overlay */}
      {isSubmitting && (
        <div className="p-10 rounded-3xl bg-white border border-slate-200 shadow-sm text-center space-y-3">
          <Loader2 className="w-9 h-9 text-[#0284C7] animate-spin mx-auto" />
          <h3 className="font-display text-base font-bold text-[#0B1B3B]">
            Menghitung Skor, Poin & Bintang Prestasi...
          </h3>
          <p className="text-xs text-slate-500">
            Sistem memvalidasi jawaban dan mencatat riwayat belajar ke database.
          </p>
        </div>
      )}

      {/* Result Screen */}
      {!isSubmitting && scoreResult && (
        <GameResultScreen
          result={scoreResult}
          showReview={showReviewPanel}
          onToggleReview={() => setShowReviewPanel((v) => !v)}
          onReplay={handleRestart}
          onExit={onExit}
        />
      )}

      {/* Active Playable Module */}
      {!isSubmitting && !scoreResult && (
        <div key={`${activeMode}-${playNonce}`}>
          {activeMode === "quiz_challenge" && game.modules.quiz_challenge && (
            <QuizChallengePlay
              data={game.modules.quiz_challenge}
              onCheckStep={checkSingleStep}
              onFinish={(answersMap) => submitGameAnswers(answersMap)}
            />
          )}

          {activeMode === "crossword" && game.modules.crossword && (
            <TekaTekiSilangPlay
              data={game.modules.crossword}
              onFinish={(clueAnswers) => submitGameAnswers(clueAnswers)}
            />
          )}

          {activeMode === "memory_card" && game.modules.memory_card && (
            <MemoryCardIslamiPlay
              data={game.modules.memory_card}
              onFinish={(matchedIds) => submitGameAnswers({ matchedPairIds: matchedIds })}
            />
          )}

          {activeMode === "drag_drop" && game.modules.drag_drop && (
            <DragAndDropPaiPlay
              data={game.modules.drag_drop}
              onFinish={(mapping) => submitGameAnswers(mapping)}
            />
          )}

          {activeMode === "islamic_adventure" && game.modules.islamic_adventure && (
            <IslamicAdventurePlay
              data={game.modules.islamic_adventure}
              onCheckStep={checkSingleStep}
              onFinish={(answersMap) => submitGameAnswers(answersMap)}
            />
          )}

          {activeMode === "wheel_of_islam" && game.modules.wheel_of_islam && (
            <WheelOfIslamPlay
              data={game.modules.wheel_of_islam}
              onCheckStep={checkSingleStep}
              onFinish={(answersMap) => submitGameAnswers(answersMap)}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// GAME 1: PAI QUIZ CHALLENGE
// ============================================================================
function QuizChallengePlay({
  data,
  onCheckStep,
  onFinish
}: {
  data: NonNullable<PaiGameRecord["modules"]["quiz_challenge"]>;
  onCheckStep: (qId: string, picked: number, localKunci?: number, localExpl?: string) => Promise<StepFeedbackState>;
  onFinish: (answers: Record<string, number>) => void;
}) {
  const questions = data.questions || [];
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<StepFeedbackState | null>(null);
  const [checking, setChecking] = useState(false);
  const [liveScore, setLiveScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [questionTimer, setQuestionTimer] = useState(30);

  const current = questions[idx];

  useEffect(() => {
    if (!current || feedback || checking) return;
    const t = setInterval(() => {
      setQuestionTimer((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          handleSelectOption(-1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [idx, feedback, checking, current?.id]);

  if (!current) {
    return (
      <div className="p-8 rounded-3xl bg-white border border-slate-200 text-center text-sm text-slate-600">
        Soal Quiz Challenge belum tersedia.
      </div>
    );
  }

  const handleSelectOption = async (optIdx: number) => {
    if (feedback || checking) return;
    setChecking(true);
    const updatedAnswers = { ...answers, [current.id]: optIdx };
    setAnswers(updatedAnswers);

    const stepResult = await onCheckStep(current.id, optIdx, current.kunciIndex, current.penjelasan);
    setFeedback(stepResult);
    if (stepResult.isCorrect) {
      setLiveScore((s) => s + 10 + (streak >= 1 ? 5 : 0));
      setStreak((st) => st + 1);
    } else {
      setStreak(0);
    }
    setChecking(false);
  };

  const handleNext = () => {
    if (idx + 1 < questions.length) {
      setIdx((i) => i + 1);
      setFeedback(null);
      setQuestionTimer(30);
    } else {
      onFinish(answers);
    }
  };

  return (
    <div className="max-w-3xl mx-auto rounded-3xl bg-gradient-to-br from-[#0B1B3B] via-[#0F2752] to-[#102E63] text-white p-6 sm:p-8 shadow-2xl border border-sky-400/25 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/15">
        <div className="flex items-center gap-3">
          <span className="px-3 py-1 rounded-xl bg-sky-500/25 border border-sky-400/35 text-xs font-bold text-sky-100">
            Soal {idx + 1} dari {questions.length}
          </span>
          <span className="text-xs text-sky-200 font-medium">
            Tingkat: {current.tingkatKesulitan}
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs font-bold">
          {streak > 1 && (
            <span className="px-2.5 py-1 rounded-xl bg-amber-400/20 text-amber-300 border border-amber-400/40 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" />
              <span>Beruntun {streak}x</span>
            </span>
          )}
          <span className="px-3 py-1 rounded-xl bg-amber-400 text-[#0B1B3B] flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" />
            <span className="tabular-nums">{liveScore} Poin</span>
          </span>
        </div>
      </div>

      {/* Per-Question Countdown Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-semibold text-sky-200">
          <span>Waktu Soal Ini</span>
          <span className={`font-mono font-bold tabular-nums ${questionTimer <= 7 ? "text-amber-300" : "text-white"}`}>
            {questionTimer} detik
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className={`h-full transition-all duration-1000 ${
              questionTimer > 15 ? "bg-[#0284C7]" : questionTimer > 7 ? "bg-amber-400" : "bg-rose-500"
            }`}
            style={{ width: `${(questionTimer / 30) * 100}%` }}
          />
        </div>
      </div>

      {/* Question Card */}
      <motion.div
        key={current.id}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-4"
      >
        {current.teksArab && (
          <div className="p-4 rounded-2xl bg-white/10 border border-amber-300/30 space-y-2 text-center">
            <p dir="rtl" className="font-arabic text-2xl sm:text-3xl leading-loose text-amber-200">
              {current.teksArab}
            </p>
            {current.transliterasi && (
              <p className="text-xs italic text-sky-200">{current.transliterasi}</p>
            )}
            {current.terjemahan && (
              <p className="text-xs text-white/90">"{current.terjemahan}"</p>
            )}
          </div>
        )}

        <h3 className="font-display text-lg sm:text-xl font-bold leading-relaxed text-white">
          {current.pertanyaan}
        </h3>
      </motion.div>

      {/* Options A, B, C, D */}
      <div className="grid grid-cols-1 gap-3">
        {current.pilihan.map((pil, optIdx) => {
          const isPicked = feedback?.pickedIndex === optIdx;
          const isCorrect = feedback?.kunciIndex === optIdx;

          let cardCls =
            "bg-white/10 hover:bg-white/20 border-white/20 text-white";
          if (feedback) {
            if (isCorrect) {
              cardCls = "bg-emerald-500 border-emerald-300 text-slate-950 font-bold shadow-lg";
            } else if (isPicked && !isCorrect) {
              cardCls = "bg-rose-600 border-rose-400 text-white font-bold";
            } else {
              cardCls = "bg-white/5 border-white/10 text-white/55";
            }
          }

          return (
            <button
              key={optIdx}
              type="button"
              disabled={Boolean(feedback) || checking}
              onClick={() => handleSelectOption(optIdx)}
              className={`w-full p-4 rounded-2xl border text-left transition flex items-center justify-between gap-3 cursor-pointer ${cardCls}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-black/25 flex items-center justify-center font-extrabold text-xs shrink-0">
                  {String.fromCharCode(65 + optIdx)}
                </span>
                <span className="text-sm leading-snug">{pil}</span>
              </div>
              {feedback && isCorrect && <CheckCircle2 className="w-5 h-5 shrink-0 text-slate-950" />}
              {feedback && isPicked && !isCorrect && <XCircle className="w-5 h-5 shrink-0 text-white" />}
            </button>
          );
        })}
      </div>

      {/* Instant Animation Feedback & Explanation */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`p-4 rounded-2xl border space-y-3 ${
              feedback.isCorrect
                ? "bg-emerald-950/60 border-emerald-400/50"
                : "bg-rose-950/60 border-rose-400/50"
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm">
              {feedback.isCorrect ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  <span className="text-emerald-300">MasyaAllah! Jawaban Anda Benar!</span>
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 text-rose-400" />
                  <span className="text-rose-300">
                    {feedback.pickedIndex === -1 ? "Waktu Soal Habis." : "Kurang Tepat."} Jawaban benar:{" "}
                    {String.fromCharCode(65 + feedback.kunciIndex)}. {current.pilihan[feedback.kunciIndex]}
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-sky-100 leading-relaxed">
              <strong className="text-amber-300">Pembahasan: </strong>
              {feedback.explanation}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleNext}
                className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B1B3B] font-extrabold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer shadow-lg"
              >
                <span>{idx + 1 < questions.length ? "Soal Berikutnya" : "Selesai & Lihat Nilai"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ============================================================================
// GAME 2: TEKA-TEKI SILANG PAI (INTERSECTING GRID + TYPING)
// ============================================================================
function TekaTekiSilangPlay({
  data,
  onFinish
}: {
  data: NonNullable<PaiGameRecord["modules"]["crossword"]>;
  onFinish: (clueAnswers: Record<string, string>) => void;
}) {
  const { rows, cols, clues, playableMask } = data;
  const [gridValues, setGridValues] = useState<string[][]>(() =>
    playableMask.map((row) => row.map((cell) => (cell === null ? "#" : "")))
  );
  const [selectedClueId, setSelectedClueId] = useState<string>(clues[0]?.id || "");
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const clueStartsMap = useMemo(() => {
    const map = new Map<string, number>();
    clues.forEach((c) => {
      const key = `${c.row}-${c.col}`;
      if (!map.has(key)) map.set(key, c.nomor);
    });
    return map;
  }, [clues]);

  const activeClue = useMemo(
    () => clues.find((c) => c.id === selectedClueId) || clues[0],
    [clues, selectedClueId]
  );

  const activeCellsSet = useMemo(() => {
    const s = new Set<string>();
    if (!activeClue) return s;
    for (let i = 0; i < activeClue.panjang; i++) {
      const r = activeClue.arah === "mendatar" ? activeClue.row : activeClue.row + i;
      const c = activeClue.arah === "mendatar" ? activeClue.col + i : activeClue.col;
      s.add(`${r}-${c}`);
    }
    return s;
  }, [activeClue]);

  const focusCell = (r: number, c: number) => {
    const el = inputRefs.current[`${r}-${c}`];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const handleCellSelect = (r: number, c: number) => {
    const matching = clues.filter((cl) => {
      for (let i = 0; i < cl.panjang; i++) {
        const rr = cl.arah === "mendatar" ? cl.row : cl.row + i;
        const cc = cl.arah === "mendatar" ? cl.col + i : cl.col;
        if (rr === r && cc === c) return true;
      }
      return false;
    });
    if (matching.length > 0) {
      if (matching.length > 1 && matching[0].id === selectedClueId) {
        setSelectedClueId(matching[1].id);
      } else if (!matching.some((m) => m.id === selectedClueId)) {
        setSelectedClueId(matching[0].id);
      }
    }
  };

  const handleLetterChange = (r: number, c: number, raw: string) => {
    const cleaned = raw.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(-1);
    setGridValues((prev) => {
      const next = prev.map((row) => [...row]);
      next[r][c] = cleaned;
      return next;
    });

    if (cleaned && activeClue) {
      const dr = activeClue.arah === "mendatar" ? 0 : 1;
      const dc = activeClue.arah === "mendatar" ? 1 : 0;
      const nr = r + dr;
      const nc = c + dc;
      if (nr < rows && nc < cols && playableMask[nr]?.[nc] !== null) {
        focusCell(nr, nc);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, r: number, c: number) => {
    if (e.key === "Backspace" && !gridValues[r][c] && activeClue) {
      const dr = activeClue.arah === "mendatar" ? 0 : -1;
      const dc = activeClue.arah === "mendatar" ? -1 : 0;
      const pr = r + dr;
      const pc = c + dc;
      if (pr >= 0 && pc >= 0 && playableMask[pr]?.[pc] !== null) {
        focusCell(pr, pc);
      }
    } else if (e.key === "ArrowRight" && c + 1 < cols && playableMask[r]?.[c + 1] !== null) {
      focusCell(r, c + 1);
    } else if (e.key === "ArrowLeft" && c - 1 >= 0 && playableMask[r]?.[c - 1] !== null) {
      focusCell(r, c - 1);
    } else if (e.key === "ArrowDown" && r + 1 < rows && playableMask[r + 1]?.[c] !== null) {
      focusCell(r + 1, c);
    } else if (e.key === "ArrowUp" && r - 1 >= 0 && playableMask[r - 1]?.[c] !== null) {
      focusCell(r - 1, c);
    }
  };

  const readClueWord = (cl: (typeof clues)[number]) => {
    let word = "";
    for (let i = 0; i < cl.panjang; i++) {
      const r = cl.arah === "mendatar" ? cl.row : cl.row + i;
      const c = cl.arah === "mendatar" ? cl.col + i : cl.col;
      word += gridValues[r]?.[c] || "";
    }
    return word;
  };

  const handleCheckCrossword = () => {
    const clueAnswers: Record<string, string> = {};
    clues.forEach((cl) => {
      clueAnswers[cl.id] = readClueWord(cl);
    });
    onFinish(clueAnswers);
  };

  const mendatarClues = clues.filter((c) => c.arah === "mendatar");
  const menurunClues = clues.filter((c) => c.arah === "menurun");
  const filledCluesCount = clues.filter((cl) => readClueWord(cl).length === cl.panjang).length;

  return (
    <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 sm:p-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h3 className="font-display text-lg font-extrabold text-[#0B1B3B] flex items-center gap-2">
            <Grid3X3 className="w-5 h-5 text-[#0284C7]" />
            <span>{data.judul}</span>
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">{data.instruksi}</p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-[#0F2752] tabular-nums">
            Kata Terisi: {filledCluesCount} / {clues.length}
          </span>
          <button
            type="button"
            onClick={handleCheckCrossword}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B1B3B] to-[#0284C7] hover:opacity-95 text-white font-bold text-xs flex items-center gap-1.5 shadow-md cursor-pointer"
          >
            <Check className="w-4 h-4 text-amber-300" />
            <span>Periksa Jawaban TTS</span>
          </button>
        </div>
      </div>

      {/* Active Clue Banner */}
      {activeClue && (
        <div className="p-3.5 rounded-2xl bg-[#0B1B3B] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs sm:text-sm">
            <span className="font-extrabold text-amber-300 mr-2">
              {activeClue.nomor} {activeClue.arah.toUpperCase()} ({activeClue.panjang} huruf):
            </span>
            <span>{activeClue.petunjuk}</span>
          </div>
          <span className="text-[11px] font-mono text-sky-200 shrink-0">
            Ketik huruf langsung di kotak biru
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Crossword Grid */}
        <div className="lg:col-span-7 overflow-x-auto pb-2">
          <div
            className="inline-grid gap-1 p-3 rounded-2xl bg-[#0B1B3B] border-2 border-[#0F2752] shadow-inner mx-auto"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(30px, 38px))` }}
          >
            {playableMask.map((rowArr, r) =>
              rowArr.map((maskVal, c) => {
                if (maskVal === null) {
                  return <div key={`${r}-${c}`} className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-[#071127]" />;
                }
                const clueNum = clueStartsMap.get(`${r}-${c}`);
                const isHighlighted = activeCellsSet.has(`${r}-${c}`);
                return (
                  <div
                    key={`${r}-${c}`}
                    className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-md overflow-hidden border transition ${
                      isHighlighted
                        ? "bg-sky-50 border-amber-400 ring-2 ring-amber-400/60"
                        : "bg-white border-slate-300"
                    }`}
                  >
                    {clueNum !== undefined && (
                      <span className="absolute top-0.5 left-1 text-[9px] font-extrabold text-[#0B1B3B] pointer-events-none leading-none">
                        {clueNum}
                      </span>
                    )}
                    <input
                      ref={(el) => {
                        inputRefs.current[`${r}-${c}`] = el;
                      }}
                      type="text"
                      maxLength={2}
                      value={gridValues[r]?.[c] || ""}
                      onFocus={() => handleCellSelect(r, c)}
                      onChange={(e) => handleLetterChange(r, c, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(e, r, c)}
                      aria-label={`Kotak baris ${r + 1} kolom ${c + 1}`}
                      className="w-full h-full text-center font-display font-extrabold text-sm sm:text-base text-[#0B1B3B] bg-transparent uppercase focus:outline-none pt-1.5"
                    />
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Mendatar & Menurun Clues */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <h4 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0B1B3B]">
              Mendatar ({mendatarClues.length})
            </h4>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {mendatarClues.map((cl) => {
                const filled = readClueWord(cl).length === cl.panjang;
                return (
                  <button
                    key={cl.id}
                    type="button"
                    onClick={() => {
                      setSelectedClueId(cl.id);
                      focusCell(cl.row, cl.col);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl text-xs transition cursor-pointer border ${
                      selectedClueId === cl.id
                        ? "bg-sky-100 border-[#0284C7] text-[#0B1B3B] font-semibold"
                        : "bg-white border-slate-200 text-slate-700 hover:border-sky-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span>
                        <strong className="text-[#0284C7]">{cl.nomor}.</strong> {cl.petunjuk}{" "}
                        <span className="text-slate-400">({cl.panjang})</span>
                      </span>
                      {filled && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <h4 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0B1B3B]">
              Menurun ({menurunClues.length})
            </h4>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {menurunClues.map((cl) => {
                const filled = readClueWord(cl).length === cl.panjang;
                return (
                  <button
                    key={cl.id}
                    type="button"
                    onClick={() => {
                      setSelectedClueId(cl.id);
                      focusCell(cl.row, cl.col);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl text-xs transition cursor-pointer border ${
                      selectedClueId === cl.id
                        ? "bg-sky-100 border-[#0284C7] text-[#0B1B3B] font-semibold"
                        : "bg-white border-slate-200 text-slate-700 hover:border-sky-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span>
                        <strong className="text-[#0284C7]">{cl.nomor}.</strong> {cl.petunjuk}{" "}
                        <span className="text-slate-400">({cl.panjang})</span>
                      </span>
                      {filled && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// GAME 3: MEMORY CARD ISLAMI
// ============================================================================
interface FlippedCardModel {
  uid: string;
  pairId: string;
  side: "A" | "B";
  jenis: string;
  text: string;
  arabic?: string;
}

function MemoryCardIslamiPlay({
  data,
  onFinish
}: {
  data: NonNullable<PaiGameRecord["modules"]["memory_card"]>;
  onFinish: (matchedPairIds: string[]) => void;
}) {
  const pairs = data.pairs || [];
  const cards = useMemo<FlippedCardModel[]>(() => {
    const list: FlippedCardModel[] = [];
    pairs.forEach((p) => {
      list.push({
        uid: `${p.id}-A`,
        pairId: p.id,
        side: "A",
        jenis: p.jenis,
        text: p.kartuA,
        arabic: p.teksArabA
      });
      list.push({
        uid: `${p.id}-B`,
        pairId: p.id,
        side: "B",
        jenis: p.jenis,
        text: p.kartuB
      });
    });
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }, [pairs]);

  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [isLocked, setIsLocked] = useState(false);

  const handleCardClick = (card: FlippedCardModel) => {
    if (isLocked) return;
    if (matchedPairIds.includes(card.pairId)) return;
    if (flippedUids.includes(card.uid)) return;

    const nextFlipped = [...flippedUids, card.uid];
    setFlippedUids(nextFlipped);

    if (nextFlipped.length === 2) {
      setMoves((m) => m + 1);
      const first = cards.find((c) => c.uid === nextFlipped[0]);
      const second = card;
      if (first && first.pairId === second.pairId) {
        const nextMatched = [...matchedPairIds, card.pairId];
        setMatchedPairIds(nextMatched);
        setFlippedUids([]);
        if (nextMatched.length === pairs.length) {
          setTimeout(() => onFinish(nextMatched), 500);
        }
      } else {
        setIsLocked(true);
        setTimeout(() => {
          setFlippedUids([]);
          setIsLocked(false);
        }, 850);
      }
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 sm:p-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h3 className="font-display text-lg font-extrabold text-[#0B1B3B] flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#0284C7]" />
            <span>{data.judul}</span>
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">{data.instruksi}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <span className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-[#0F2752] tabular-nums">
            Pasangan: {matchedPairIds.length} / {pairs.length}
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 tabular-nums">
            Langkah: {moves}
          </span>
          {matchedPairIds.length > 0 && (
            <button
              type="button"
              onClick={() => onFinish(matchedPairIds)}
              className="px-4 py-2 rounded-xl bg-[#0B1B3B] hover:bg-[#0F2752] text-white font-bold text-xs cursor-pointer"
            >
              Selesai & Nilai
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
        {cards.map((card) => {
          const isMatched = matchedPairIds.includes(card.pairId);
          const isRevealed = isMatched || flippedUids.includes(card.uid);

          return (
            <button
              key={card.uid}
              type="button"
              onClick={() => handleCardClick(card)}
              disabled={isMatched}
              className={`min-h-[126px] p-3.5 rounded-2xl border-2 text-center transition-all duration-300 flex flex-col items-center justify-center gap-1.5 cursor-pointer relative ${
                isMatched
                  ? "bg-emerald-50 border-emerald-400 text-emerald-950 shadow-sm"
                  : isRevealed
                  ? "bg-sky-50 border-[#0284C7] text-[#0B1B3B] shadow-md scale-[1.02]"
                  : "bg-gradient-to-br from-[#0B1B3B] via-[#0F2752] to-[#1D4ED8] border-sky-300/30 text-white hover:border-amber-400 hover:-translate-y-0.5 shadow-md"
              }`}
            >
              {!isRevealed ? (
                <>
                  <div className="w-10 h-10 rounded-xl bg-white/10 border border-amber-300/40 flex items-center justify-center">
                    <Sparkles className="w-5 h-5 text-amber-300" />
                  </div>
                  <span className="text-[11px] font-bold tracking-wide text-sky-100">
                    Kartu PAI
                  </span>
                </>
              ) : (
                <>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                      isMatched
                        ? "bg-emerald-200 text-emerald-900"
                        : "bg-sky-200/70 text-[#0B1B3B]"
                    }`}
                  >
                    {card.side === "A" ? card.jenis : "Makna / Pasangan"}
                  </span>
                  {card.arabic && (
                    <span dir="rtl" className="font-arabic text-xl text-[#0B1B3B] leading-relaxed">
                      {card.arabic}
                    </span>
                  )}
                  <span className="text-xs sm:text-sm font-bold leading-snug">{card.text}</span>
                  {isMatched && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 absolute top-2 right-2" />
                  )}
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// GAME 4: DRAG AND DROP PAI (DRAG + TAP PLACEMENT SUPPORT)
// ============================================================================
function DragAndDropPaiPlay({
  data,
  onFinish
}: {
  data: NonNullable<PaiGameRecord["modules"]["drag_drop"]>;
  onFinish: (mapping: Record<string, string | number>) => void;
}) {
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [placements, setPlacements] = useState<Record<string, string>>({});

  const unplacedItems = data.items.filter((it) => !placements[it.id]);
  const placedCount = Object.keys(placements).length;

  const assignToZone = (itemId: string, zoneKey: string) => {
    setPlacements((prev) => ({ ...prev, [itemId]: zoneKey }));
    setSelectedItemId(null);
  };

  const removeFromZone = (itemId: string) => {
    setPlacements((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };

  const handleZoneDrop = (e: React.DragEvent<HTMLDivElement>, zoneKey: string) => {
    e.preventDefault();
    const itemId = e.dataTransfer.getData("text/plain");
    if (itemId) assignToZone(itemId, zoneKey);
  };

  const handleSubmit = () => {
    const formatted: Record<string, string | number> = {};
    if (data.mode === "urutan") {
      data.items.forEach((it) => {
        const zoneIdxStr = placements[it.id];
        if (zoneIdxStr) {
          formatted[it.id] = Number(zoneIdxStr);
        }
      });
    } else {
      Object.entries(placements).forEach(([itemId, zoneName]) => {
        formatted[itemId] = String(zoneName || "");
      });
    }
    onFinish(formatted);
  };

  return (
    <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 sm:p-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h3 className="font-display text-lg font-extrabold text-[#0B1B3B] flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#0284C7]" />
            <span>{data.judul}</span>
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            {data.instruksi} (Seret kartu ke kotak tujuan, atau ketuk kartu lalu ketuk kotak tujuan)
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-[#0F2752] tabular-nums">
            Terpasang: {placedCount} / {data.items.length}
          </span>
          <button
            type="button"
            onClick={handleSubmit}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B1B3B] to-[#0284C7] hover:opacity-95 text-white font-bold text-xs flex items-center gap-1.5 shadow-md cursor-pointer"
          >
            <Check className="w-4 h-4 text-amber-300" />
            <span>Periksa Jawaban</span>
          </button>
        </div>
      </div>

      {/* Unplaced Items Bank */}
      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
        <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1B3B] block">
          Kartu Konsep / Tahapan ({unplacedItems.length} tersisa)
        </span>
        {unplacedItems.length === 0 ? (
          <p className="text-xs text-emerald-700 font-semibold">
            Semua kartu sudah ditempatkan. Tekan "Periksa Jawaban" untuk melihat skor Anda!
          </p>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            {unplacedItems.map((it) => {
              const isSelected = selectedItemId === it.id;
              return (
                <div
                  key={it.id}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", it.id)}
                  onClick={() => setSelectedItemId(isSelected ? null : it.id)}
                  className={`px-3.5 py-2.5 rounded-xl border-2 text-xs font-bold transition cursor-grab active:cursor-grabbing select-none ${
                    isSelected
                      ? "bg-[#0B1B3B] text-white border-amber-400 shadow-md"
                      : "bg-white text-[#0B1B3B] border-sky-200 hover:border-[#0284C7]"
                  }`}
                >
                  {it.teksArab && (
                    <span dir="rtl" className="font-arabic text-base block text-right mb-1">
                      {it.teksArab}
                    </span>
                  )}
                  <span>{it.teks}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Drop Zones */}
      <div
        className={`grid gap-4 ${
          data.mode === "urutan"
            ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
            : data.zonaTarget.length <= 2
            ? "grid-cols-1 md:grid-cols-2"
            : "grid-cols-1 md:grid-cols-3"
        }`}
      >
        {data.zonaTarget.map((zoneLabel, zIdx) => {
          const zoneKey = data.mode === "urutan" ? String(zIdx + 1) : zoneLabel;
          const assignedItems = data.items.filter((it) => placements[it.id] === zoneKey);

          return (
            <div
              key={zoneKey}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => handleZoneDrop(e, zoneKey)}
              onClick={() => {
                if (selectedItemId) {
                  assignToZone(selectedItemId, zoneKey);
                }
              }}
              className={`min-h-[130px] p-4 rounded-2xl border-2 border-dashed transition flex flex-col gap-2.5 ${
                selectedItemId
                  ? "border-amber-400 bg-amber-50/40 cursor-pointer hover:bg-amber-50"
                  : "border-sky-300 bg-sky-50/40"
              }`}
            >
              <div className="flex items-center justify-between border-b border-sky-200/80 pb-2">
                <span className="font-display text-xs font-extrabold text-[#0B1B3B]">
                  {data.mode === "urutan" ? `Urutan ${zIdx + 1} · ${zoneLabel}` : zoneLabel}
                </span>
                <span className="text-[11px] font-bold text-[#0284C7]">{assignedItems.length}</span>
              </div>

              {assignedItems.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-[11px] text-slate-400 text-center py-3">
                  {selectedItemId ? "Ketuk untuk menaruh kartu terpilih di sini" : "Tarik kartu ke kotak ini"}
                </div>
              ) : (
                <div className="space-y-2">
                  {assignedItems.map((it) => (
                    <div
                      key={it.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFromZone(it.id);
                      }}
                      className="p-2.5 rounded-xl bg-white border border-sky-300 text-xs font-bold text-[#0B1B3B] flex items-center justify-between gap-2 shadow-2xs cursor-pointer hover:bg-rose-50 hover:border-rose-300"
                      title="Klik untuk mengembalikan kartu"
                    >
                      <span>{it.teks}</span>
                      <X className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// GAME 5: ISLAMIC ADVENTURE (INTERACTIVE 3D MAP + MULTI-LEVEL)
// ============================================================================
function IslamicAdventurePlay({
  data,
  onCheckStep,
  onFinish
}: {
  data: NonNullable<PaiGameRecord["modules"]["islamic_adventure"]>;
  onCheckStep: (qId: string, picked: number, localKunci?: number, localExpl?: string) => Promise<StepFeedbackState>;
  onFinish: (answers: Record<string, number>) => void;
}) {
  const stages = data.stages || [];
  const [stageIdx, setStageIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [starsEarned, setStarsEarned] = useState(0);
  const [feedback, setFeedback] = useState<StepFeedbackState | null>(null);
  const [checking, setChecking] = useState(false);

  const current = stages[stageIdx];
  if (!current) return null;

  const handleChoose = async (optIdx: number) => {
    if (feedback || checking) return;
    setChecking(true);
    const updated = { ...answers, [current.id]: optIdx };
    setAnswers(updated);

    const res = await onCheckStep(current.id, optIdx, current.kunciIndex, current.penjelasan);
    setFeedback(res);
    if (res.isCorrect) {
      setStarsEarned((s) => s + (current.bintangReward || 2));
    }
    setChecking(false);
  };

  const handleNextStage = () => {
    if (stageIdx + 1 < stages.length) {
      setStageIdx((i) => i + 1);
      setFeedback(null);
    } else {
      onFinish(answers);
    }
  };

  return (
    <div className="space-y-5">
      {/* 3D Adventure Map Backdrop with Level Nodes */}
      <div className="relative rounded-3xl overflow-hidden border border-sky-300/40 shadow-xl">
        <img
          src={PAI_GAME_ASSETS.adventureMap}
          alt="Peta Petualangan Islamic Adventure SMP"
          className="w-full h-56 sm:h-64 object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B3B]/95 via-[#0B1B3B]/55 to-[#0B1B3B]/25 p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="px-3 py-1 rounded-xl bg-[#0B1B3B]/80 backdrop-blur-md border border-white/20 text-xs font-bold text-white">
              {data.judul} · Karakter: {data.karakterPemain}
            </span>
            <span className="px-3.5 py-1.5 rounded-xl bg-amber-400 text-[#0B1B3B] font-extrabold text-xs flex items-center gap-1.5 shadow-lg">
              <Star className="w-4 h-4 fill-[#0B1B3B]" />
              <span className="tabular-nums">{starsEarned} Bintang Terkumpul</span>
            </span>
          </div>

          {/* Interactive Stage Progress Path */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1">
            {stages.map((st, i) => {
              const isCompleted = i < stageIdx || (i === stageIdx && Boolean(feedback));
              const isActive = i === stageIdx;
              return (
                <div key={st.id} className="flex items-center gap-2 shrink-0">
                  <div
                    className={`px-3 py-2 rounded-2xl border text-xs font-bold flex items-center gap-2 transition ${
                      isActive
                        ? "bg-amber-400 text-[#0B1B3B] border-white shadow-lg scale-105"
                        : isCompleted
                        ? "bg-emerald-500 text-white border-emerald-300"
                        : "bg-[#0B1B3B]/80 text-sky-200 border-white/20"
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Lv.{st.level} {st.lokasi}
                    </span>
                  </div>
                  {i < stages.length - 1 && (
                    <ArrowRight className="w-4 h-4 text-amber-300 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Stage Challenge Card */}
      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 space-y-1.5">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#0284C7]">
            Pos Level {current.level}: {current.lokasi}
          </span>
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{current.narasiLokasi}</p>
        </div>

        {current.teksArab && (
          <div className="p-4 rounded-2xl bg-[#0B1B3B] text-white text-center space-y-1.5">
            <p dir="rtl" className="font-arabic text-2xl text-amber-300 leading-loose">
              {current.teksArab}
            </p>
            {current.transliterasi && (
              <p className="text-xs italic text-sky-200">{current.transliterasi}</p>
            )}
            {current.terjemahan && (
              <p className="text-xs text-white/90">"{current.terjemahan}"</p>
            )}
          </div>
        )}

        <h4 className="font-display text-base sm:text-lg font-extrabold text-[#0B1B3B]">
          {current.pertanyaan}
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {current.pilihan.map((pil, optIdx) => {
            const isPicked = feedback?.pickedIndex === optIdx;
            const isCorrect = feedback?.kunciIndex === optIdx;
            let cls = "bg-slate-50 hover:bg-sky-50 border-slate-200 hover:border-[#0284C7] text-[#0B1B3B]";
            if (feedback) {
              if (isCorrect) cls = "bg-emerald-50 border-emerald-500 text-emerald-950 font-bold";
              else if (isPicked) cls = "bg-rose-50 border-rose-500 text-rose-900 font-bold";
              else cls = "bg-slate-50 border-slate-200 text-slate-400";
            }

            return (
              <button
                key={optIdx}
                type="button"
                disabled={Boolean(feedback) || checking}
                onClick={() => handleChoose(optIdx)}
                className={`p-4 rounded-2xl border-2 text-left text-xs sm:text-sm transition flex items-center justify-between gap-2 cursor-pointer ${cls}`}
              >
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-lg bg-[#0B1B3B] text-white font-bold text-xs flex items-center justify-center shrink-0">
                    {String.fromCharCode(65 + optIdx)}
                  </span>
                  <span>{pil}</span>
                </div>
                {feedback && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                {feedback && isPicked && !isCorrect && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
              </button>
            );
          })}
        </div>

        {feedback && (
          <div
            className={`p-4 rounded-2xl border space-y-3 ${
              feedback.isCorrect
                ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                : "bg-amber-50 border-amber-300 text-amber-950"
            }`}
          >
            <div className="text-xs sm:text-sm font-bold">
              {feedback.isCorrect
                ? `Hebat! Anda meraih +${current.bintangReward} Bintang dan melaju ke tahap berikutnya.`
                : `Jawaban belum tepat. Pelajari penjelasan ini sebelum melanjutkan perjalanan:`}
            </div>
            <p className="text-xs leading-relaxed">{feedback.explanation}</p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleNextStage}
                className="px-5 py-2.5 rounded-xl bg-[#0B1B3B] hover:bg-[#0F2752] text-white font-bold text-xs flex items-center gap-2 cursor-pointer"
              >
                <span>{stageIdx + 1 < stages.length ? "Lanjut ke Level Berikutnya" : "Tamatkan Petualangan"}</span>
                <ArrowRight className="w-4 h-4 text-amber-300" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// GAME 6: WHEEL OF ISLAM (INTERACTIVE SPINNING WHEEL)
// ============================================================================
function WheelOfIslamPlay({
  data,
  onCheckStep,
  onFinish
}: {
  data: NonNullable<PaiGameRecord["modules"]["wheel_of_islam"]>;
  onCheckStep: (qId: string, picked: number, localKunci?: number, localExpl?: string) => Promise<StepFeedbackState>;
  onFinish: (answers: Record<string, number>) => void;
}) {
  const categories = data.kategoriList.length > 0 ? data.kategoriList : ["PAI SMP"];
  const questions = data.questions || [];
  const [answeredMap, setAnsweredMap] = useState<Record<string, number>>({});
  const [rotationDeg, setRotationDeg] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [activeQuestion, setActiveQuestion] = useState<(typeof questions)[number] | null>(null);
  const [feedback, setFeedback] = useState<StepFeedbackState | null>(null);
  const [checking, setChecking] = useState(false);
  const [bonusPoints, setBonusPoints] = useState(0);

  const remainingQuestions = questions.filter((q) => answeredMap[q.id] === undefined);

  const handleSpinWheel = () => {
    if (isSpinning || activeQuestion || remainingQuestions.length === 0) return;
    setIsSpinning(true);
    setFeedback(null);

    const pickedQuestion =
      remainingQuestions[Math.floor(Math.random() * remainingQuestions.length)];
    const catIndex = Math.max(0, categories.indexOf(pickedQuestion.kategori));
    const sliceDeg = 360 / categories.length;
    const targetSliceCenter = catIndex * sliceDeg + sliceDeg / 2;
    const extraSpins = 360 * 5;
    const nextDeg = rotationDeg + extraSpins + (360 - (rotationDeg % 360)) + (360 - targetSliceCenter);

    setRotationDeg(nextDeg);
    setTimeout(() => {
      setIsSpinning(false);
      setActiveQuestion(pickedQuestion);
    }, 2600);
  };

  const handleAnswerWheelQuestion = async (optIdx: number) => {
    if (!activeQuestion || feedback || checking) return;
    setChecking(true);
    const nextMap = { ...answeredMap, [activeQuestion.id]: optIdx };
    setAnsweredMap(nextMap);

    const stepRes = await onCheckStep(
      activeQuestion.id,
      optIdx,
      activeQuestion.kunciIndex,
      activeQuestion.penjelasan
    );
    setFeedback(stepRes);
    if (stepRes.isCorrect) {
      setBonusPoints((p) => p + (activeQuestion.poinBonus || 15));
    }
    setChecking(false);
  };

  const handleContinueSpin = () => {
    const remainingAfter = questions.filter((q) => answeredMap[q.id] === undefined);
    setActiveQuestion(null);
    setFeedback(null);
    if (remainingAfter.length === 0) {
      onFinish(answeredMap);
    }
  };

  const palette = ["#0B1B3B", "#0284C7", "#1D4ED8", "#D97706", "#0F2752", "#0EA5E9"];
  const sliceAngle = 360 / categories.length;

  return (
    <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 sm:p-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h3 className="font-display text-lg font-extrabold text-[#0B1B3B]">{data.judul}</h3>
          <p className="text-xs text-slate-600 mt-0.5">{data.instruksi}</p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-[#0F2752] tabular-nums">
            Tantangan: {Object.keys(answeredMap).length} / {questions.length}
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-extrabold text-amber-900 tabular-nums">
            Poin Roda: +{bonusPoints}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Interactive Spinning SVG Wheel */}
        <div className="lg:col-span-5 flex flex-col items-center gap-4">
          <div className="relative w-64 h-64 sm:w-72 sm:h-72">
            {/* Pointer Triangle */}
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[12px] border-r-[12px] border-t-[20px] border-l-transparent border-r-transparent border-t-amber-400 drop-shadow-md" />

            <div
              className="w-full h-full rounded-full shadow-2xl border-4 border-amber-400 overflow-hidden"
              style={{
                transform: `rotate(${rotationDeg}deg)`,
                transition: "transform 2.6s cubic-bezier(0.17, 0.67, 0.12, 0.99)"
              }}
            >
              <svg viewBox="0 0 200 200" className="w-full h-full">
                {categories.map((cat, idx) => {
                  const startAngle = ((idx * sliceAngle - 90) * Math.PI) / 180;
                  const endAngle = (((idx + 1) * sliceAngle - 90) * Math.PI) / 180;
                  const x1 = 100 + 100 * Math.cos(startAngle);
                  const y1 = 100 + 100 * Math.sin(startAngle);
                  const x2 = 100 + 100 * Math.cos(endAngle);
                  const y2 = 100 + 100 * Math.sin(endAngle);
                  const largeArc = sliceAngle > 180 ? 1 : 0;
                  const midAngleDeg = idx * sliceAngle + sliceAngle / 2 - 90;

                  return (
                    <g key={cat + idx}>
                      <path
                        d={`M 100 100 L ${x1} ${y1} A 100 100 0 ${largeArc} 1 ${x2} ${y2} Z`}
                        fill={palette[idx % palette.length]}
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                      <text
                        x="148"
                        y="100"
                        fill="#ffffff"
                        fontSize="7.5"
                        fontWeight="bold"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        transform={`rotate(${midAngleDeg}, 100, 100)`}
                      >
                        {cat.length > 14 ? `${cat.slice(0, 13)}…` : cat}
                      </text>
                    </g>
                  );
                })}
                <circle cx="100" cy="100" r="18" fill="#F59E0B" stroke="#0B1B3B" strokeWidth="3" />
              </svg>
            </div>
          </div>

          <button
            type="button"
            disabled={isSpinning || Boolean(activeQuestion) || remainingQuestions.length === 0}
            onClick={handleSpinWheel}
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-[#0B1B3B] to-[#0284C7] hover:opacity-95 disabled:opacity-50 text-white font-extrabold text-sm shadow-lg flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className={`w-4 h-4 text-amber-300 ${isSpinning ? "animate-spin" : ""}`} />
            <span>
              {isSpinning
                ? "Roda Berputar..."
                : activeQuestion
                ? "Jawab Tantangan Dulu"
                : `Putar Roda (${remainingQuestions.length} sisa)`}
            </span>
          </button>
        </div>

        {/* Question Display */}
        <div className="lg:col-span-7">
          {!activeQuestion ? (
            <div className="p-8 rounded-3xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2.5">
              <Sparkles className="w-8 h-8 text-amber-500 mx-auto" />
              <h4 className="font-display text-base font-bold text-[#0B1B3B]">
                Putar Wheel of Islam untuk Mendapatkan Tantangan!
              </h4>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Setiap kategori menyimpan pertanyaan unik dengan poin bonus. Selesaikan semua kategori untuk meraih bintang emas.
              </p>
            </div>
          ) : (
            <div className="p-6 rounded-3xl bg-gradient-to-br from-[#0B1B3B] to-[#0F2752] text-white space-y-4 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-xl bg-amber-400 text-[#0B1B3B] text-xs font-extrabold">
                  Kategori: {activeQuestion.kategori}
                </span>
                <span className="text-xs font-bold text-sky-200">
                  Bonus +{activeQuestion.poinBonus} Poin
                </span>
              </div>

              {activeQuestion.teksArab && (
                <p dir="rtl" className="font-arabic text-2xl text-amber-200 text-center leading-loose bg-white/10 p-3 rounded-xl">
                  {activeQuestion.teksArab}
                </p>
              )}

              <h4 className="font-display text-base sm:text-lg font-bold leading-snug">
                {activeQuestion.pertanyaan}
              </h4>

              <div className="space-y-2.5">
                {activeQuestion.pilihan.map((pil, optIdx) => {
                  const isPicked = feedback?.pickedIndex === optIdx;
                  const isCorrect = feedback?.kunciIndex === optIdx;
                  let cls = "bg-white/10 hover:bg-white/20 border-white/20 text-white";
                  if (feedback) {
                    if (isCorrect) cls = "bg-emerald-500 border-emerald-300 text-slate-950 font-bold";
                    else if (isPicked) cls = "bg-rose-600 border-rose-400 text-white font-bold";
                    else cls = "bg-white/5 border-white/10 text-white/50";
                  }
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={Boolean(feedback) || checking}
                      onClick={() => handleAnswerWheelQuestion(optIdx)}
                      className={`w-full p-3.5 rounded-xl border text-left text-xs sm:text-sm transition flex items-center gap-3 cursor-pointer ${cls}`}
                    >
                      <span className="w-7 h-7 rounded-lg bg-black/25 font-bold text-xs flex items-center justify-center shrink-0">
                        {String.fromCharCode(65 + optIdx)}
                      </span>
                      <span>{pil}</span>
                    </button>
                  );
                })}
              </div>

              {feedback && (
                <div className="p-3.5 rounded-xl bg-black/30 border border-sky-400/30 space-y-2.5 text-xs">
                  <p className="font-bold text-amber-300">
                    {feedback.isCorrect ? "Tepat Sekali!" : "Pembahasan Jawaban:"}
                  </p>
                  <p className="text-sky-100 leading-relaxed">{feedback.explanation}</p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleContinueSpin}
                      className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B1B3B] font-extrabold text-xs cursor-pointer"
                    >
                      {remainingQuestions.length === 0 ? "Lihat Hasil Akhir" : "Putar Roda Lagi"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// RESULT & PEMBAHASAN SCREEN (SECTION F OF PROMPT)
// ============================================================================
function GameResultScreen({
  result,
  showReview,
  onToggleReview,
  onReplay,
  onExit
}: {
  result: PaiGameScoreRecord;
  showReview: boolean;
  onToggleReview: () => void;
  onReplay: () => void;
  onExit: () => void;
}) {
  const starInfo = getStarDisplay(result.starTier);
  const modeLabel = PAI_GAME_TYPE_META[result.gameMode]?.label || result.gameMode;

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-gradient-to-br from-[#0B1B3B] via-[#0F2752] to-[#0284C7] text-white p-6 sm:p-8 shadow-2xl border border-sky-400/30 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-400 text-[#0B1B3B] flex items-center justify-center shadow-xl shrink-0">
              <Trophy className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`w-5 h-5 ${
                      i < starInfo.count ? "text-amber-300 fill-amber-300" : "text-white/25"
                    }`}
                  />
                ))}
                <span className="ml-2 text-xs font-bold text-amber-300">{starInfo.label}</span>
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                Alhamdulillah! Permainan Selesai
              </h3>
              <p className="text-xs text-sky-100">
                {result.studentName} ({result.className}) · {result.judulMateri} · {modeLabel}
              </p>
            </div>
          </div>

          <div className="px-6 py-4 rounded-2xl bg-white/10 border border-white/20 text-center shrink-0">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-sky-200">
              Nilai Akhir
            </span>
            <strong className="font-display text-4xl font-extrabold text-amber-300 tabular-nums">
              {result.finalScore}
            </strong>
            <span className="text-xs text-sky-200 block">dari 100</span>
          </div>
        </div>

        {/* Complete Result Breakdown Grid (Section F) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15">
            <span className="text-[11px] text-sky-200 block">Jumlah Soal</span>
            <strong className="text-lg font-extrabold tabular-nums">{result.totalQuestions}</strong>
          </div>
          <div className="p-3.5 rounded-2xl bg-emerald-500/20 border border-emerald-300/30">
            <span className="text-[11px] text-emerald-200 block">Jawaban Benar</span>
            <strong className="text-lg font-extrabold text-emerald-300 tabular-nums">
              {result.correctCount}
            </strong>
          </div>
          <div className="p-3.5 rounded-2xl bg-rose-500/20 border border-rose-300/30">
            <span className="text-[11px] text-rose-200 block">Jawaban Salah</span>
            <strong className="text-lg font-extrabold text-rose-200 tabular-nums">
              {result.wrongCount}
            </strong>
          </div>
          <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15">
            <span className="text-[11px] text-sky-200 block">Waktu Pengerjaan</span>
            <strong className="text-lg font-extrabold font-mono tabular-nums">
              {formatSecondsMMSS(result.timeSpentSeconds)}
            </strong>
          </div>
          <div className="p-3.5 rounded-2xl bg-amber-400/20 border border-amber-300/40">
            <span className="text-[11px] text-amber-200 block">Total Poin</span>
            <strong className="text-lg font-extrabold text-amber-300 tabular-nums">
              +{result.totalPoints}
            </strong>
          </div>
          <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15">
            <span className="text-[11px] text-sky-200 block">Level Pemain</span>
            <strong className="text-lg font-extrabold text-white">{result.playerLevel}</strong>
          </div>
        </div>

        {/* Point Breakdown & Badges */}
        <div className="p-4 rounded-2xl bg-black/25 border border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="text-sky-100">
            Rincian Poin: <strong className="text-white">+{result.basePoints}</strong> jawaban benar +{" "}
            <strong className="text-amber-300">+{result.speedBonus}</strong> bonus kecepatan +{" "}
            <strong className="text-emerald-300">+{result.completionBonus}</strong> bonus selesai
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {result.badgesEarned.map((badge) => (
              <span
                key={badge}
                className="px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-300/40 text-amber-200 font-bold flex items-center gap-1"
              >
                <Medal className="w-3.5 h-3.5" />
                <span>{badge}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Required 3 Action Buttons (Section F) */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onReplay}
            className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B1B3B] font-extrabold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer shadow-lg"
          >
            <RotateCcw className="w-4 h-4" />
            <span>ULANGI GAME</span>
          </button>

          <button
            type="button"
            onClick={onToggleReview}
            className="px-5 py-2.5 rounded-xl bg-white text-[#0B1B3B] hover:bg-sky-50 font-extrabold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer shadow-md"
          >
            <BookOpen className="w-4 h-4 text-[#0284C7]" />
            <span>{showReview ? "TUTUP PEMBAHASAN" : "LIHAT PEMBAHASAN"}</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            className="px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>KEMBALI KE DASHBOARD</span>
          </button>
        </div>
      </div>

      {/* Detailed Pembahasan Panel */}
      {showReview && (
        <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h4 className="font-display text-base font-extrabold text-[#0B1B3B] flex items-center gap-2">
              <Award className="w-5 h-5 text-[#0284C7]" />
              <span>Pembahasan Lengkap Setiap Soal ({result.reviews.length} Butir)</span>
            </h4>
          </div>

          <div className="space-y-3">
            {result.reviews.map((rev, idx) => (
              <div
                key={rev.questionKey + idx}
                className={`p-4 rounded-2xl border space-y-2 ${
                  rev.isCorrect
                    ? "bg-emerald-50/60 border-emerald-200"
                    : "bg-rose-50/60 border-rose-200"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-xs font-extrabold text-[#0B1B3B]">
                      {idx + 1}. {rev.prompt}
                    </span>
                    {rev.arabicText && (
                      <p dir="rtl" className="font-arabic text-xl text-[#0F2752] py-1">
                        {rev.arabicText}
                      </p>
                    )}
                  </div>
                  {rev.isCorrect ? (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold shrink-0">
                      Benar
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold shrink-0">
                      Salah
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 block text-[11px]">Jawaban Anda:</span>
                    <strong className={rev.isCorrect ? "text-emerald-700" : "text-rose-700"}>
                      {rev.userAnswerLabel}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                    <span className="text-slate-500 block text-[11px]">Kunci Jawaban Tepat:</span>
                    <strong className="text-[#0B1B3B]">{rev.correctAnswerLabel}</strong>
                  </div>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed bg-white/80 p-3 rounded-xl border border-slate-200/80">
                  <strong className="text-[#0284C7]">Pembahasan: </strong>
                  {rev.explanation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
