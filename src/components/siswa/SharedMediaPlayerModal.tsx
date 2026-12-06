/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  X,
  Play,
  CheckCircle2,
  Trophy,
  Flame,
  ArrowRight,
  RotateCcw,
  BookOpen,
  Gamepad2,
  Video as VideoIcon,
  GraduationCap,
  Send,
  Clock,
  Check,
  Sparkles,
  ExternalLink
} from "lucide-react";
import { Siswa } from "../../types";
import {
  SharedMediaAjarItem,
  SharedMediaSubmission,
  SharedMediaSoalItem
} from "../../services/sharedMediaAjarStorage";
import PaiVideoPlayer from "../common/PaiVideoPlayer";
import { isPlaceholderVideoUrl } from "../../utils/videoEmbed";
import CbtExamWorkspace, {
  CbtUnifiedQuestionType,
  UnifiedCbtQuestion
} from "../cbt/CbtExamWorkspace";

interface SharedMediaPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: SharedMediaAjarItem | null;
  siswa: Siswa;
  schoolName?: string;
  existingSubmission?: SharedMediaSubmission | null;
  onSaveSubmission: (sub: SharedMediaSubmission) => void;
}

function mapSharedSoalToUnified(
  soal: SharedMediaSoalItem,
  idx: number
): UnifiedCbtQuestion {
  const mappedType: CbtUnifiedQuestionType =
    soal.tipe === "essay" ? "esai" : soal.tipe;

  const opts = (soal.pilihan || []).map((txt, oIdx) => ({
    key: String.fromCharCode(65 + oIdx),
    text: txt
  }));

  const pairs =
    soal.tipe === "menjodohkan" && soal.pasanganJodoh
      ? soal.pasanganJodoh.map((p, _pIdx, all) => ({
          id: p.id,
          left: p.kiri,
          rightPool: Array.from(new Set(all.map((x) => x.kanan).filter(Boolean)))
        }))
      : undefined;

  return {
    id: soal.id,
    order: idx + 1,
    type: mappedType,
    text: soal.pertanyaan,
    score: soal.bobotNilai,
    imageUrl: soal.gambarUrl || null,
    quranArabic: soal.dalilArab || null,
    quranTranslation: soal.dalilTerjemahan || null,
    tableData: soal.tableData || null,
    audioUrl: soal.audioUrl || null,
    videoUrl: soal.videoUrl || null,
    options:
      mappedType === "benar_salah"
        ? [
            { key: "BENAR", text: soal.pilihan?.[0] || "Pernyataan Benar / Sesuai" },
            { key: "SALAH", text: soal.pilihan?.[1] || "Pernyataan Salah / Tidak Sesuai" }
          ]
        : opts,
    matchingPairs: pairs,
    explanation: soal.pembahasan || null
  };
}

export default function SharedMediaPlayerModal({
  isOpen,
  onClose,
  item,
  siswa,
  schoolName = "UPT SMPN 2 Rebang Tangkas",
  existingSubmission,
  onSaveSubmission
}: SharedMediaPlayerModalProps) {
  // Video Player reflection state
  const [videoReflection, setVideoReflection] = useState("");

  // Game / CBT states
  const [phase, setPhase] = useState<"intro" | "play" | "result">("intro");
  const [currentQIdx, setCurrentQIdx] = useState(0);

  // Legacy quick game states (when item.type === "game")
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [pgAnswers, setPgAnswers] = useState<Record<string, number>>({});
  const [streak, setStreak] = useState(1);
  const [gamePoints, setGamePoints] = useState(0);
  const [timer, setTimer] = useState(25);

  // Unified CBT exam states (when item.type === "lms")
  const [cbtAnswersMap, setCbtAnswersMap] = useState<Record<string, Record<string, any>>>({});
  const [cbtFlaggedSet, setCbtFlaggedSet] = useState<Set<string>>(new Set());
  const [cbtSecondsLeft, setCbtSecondsLeft] = useState<number>(15 * 60);
  const [sessionCbtQuestions, setSessionCbtQuestions] = useState<SharedMediaSoalItem[]>([]);

  const [essayAnswers, setEssayAnswers] = useState<Record<string, string>>({});
  const [correctCount, setCorrectCount] = useState(0);
  const [totalAutoGradable, setTotalAutoGradable] = useState(0);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const cbtAutoSubmittedRef = useRef(false);

  const allQuestions = useMemo<SharedMediaSoalItem[]>(() => {
    if (!item?.soalList) return [];
    return item.soalList;
  }, [item]);

  const cbtDurationMinutes = useMemo(() => {
    if (item?.durationMinutes && item.durationMinutes > 0) return item.durationMinutes;
    return Math.max(5, Math.ceil((allQuestions.length * 90) / 60));
  }, [item?.durationMinutes, allQuestions.length]);

  const pgQuestions = useMemo<SharedMediaSoalItem[]>(() => {
    return allQuestions.filter((s) => s.tipe === "pilihan_ganda");
  }, [allQuestions]);

  const essayQuestions = useMemo<SharedMediaSoalItem[]>(() => {
    return allQuestions.filter((s) => s.tipe === "essay");
  }, [allQuestions]);

  const activeCbtQuestionList = useMemo<SharedMediaSoalItem[]>(() => {
    return sessionCbtQuestions.length > 0 ? sessionCbtQuestions : allQuestions;
  }, [sessionCbtQuestions, allQuestions]);

  const unifiedCbtQuestions = useMemo<UnifiedCbtQuestion[]>(
    () => activeCbtQuestionList.map((s, idx) => mapSharedSoalToUnified(s, idx)),
    [activeCbtQuestionList]
  );

  // Reset state whenever modal opens with an item
  useEffect(() => {
    if (!isOpen || !item) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }

    setVideoReflection(existingSubmission?.catatanSiswa || "");
    setCurrentQIdx(0);
    setSelectedOpt(null);
    setPgAnswers(existingSubmission?.pgAnswers || {});
    setEssayAnswers(existingSubmission?.essayAnswers || {});

    const orderedList = [...allQuestions];
    if (item.type === "lms" && item.shuffleQuestions && orderedList.length > 1) {
      for (let i = orderedList.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [orderedList[i], orderedList[j]] = [orderedList[j], orderedList[i]];
      }
    }
    setSessionCbtQuestions(orderedList);

    // Hydrate mixed answers if present
    const restoredMixed: Record<string, Record<string, any>> = {
      ...(existingSubmission?.mixedAnswers || {})
    };
    if (existingSubmission?.pgAnswers) {
      Object.entries(existingSubmission.pgAnswers).forEach(([qId, optIdx]) => {
        if (!restoredMixed[qId]) {
          restoredMixed[qId] = { value: String.fromCharCode(65 + Number(optIdx)) };
        }
      });
    }
    if (existingSubmission?.essayAnswers) {
      Object.entries(existingSubmission.essayAnswers).forEach(([qId, txt]) => {
        if (!restoredMixed[qId]) {
          restoredMixed[qId] = { text: txt };
        }
      });
    }
    setCbtAnswersMap(restoredMixed);
    setCbtFlaggedSet(new Set());
    setCbtSecondsLeft(cbtDurationMinutes * 60);

    setStreak(1);
    setGamePoints(0);
    setCorrectCount(existingSubmission?.correctCount || 0);
    setTotalAutoGradable(
      existingSubmission?.totalPG ?? allQuestions.filter((q) => q.tipe !== "essay").length
    );
    setTimer(25);
    setSavedToast(null);
    cbtAutoSubmittedRef.current = false;

    if (existingSubmission) {
      setPhase("result");
    } else if (item.type === "video") {
      setPhase("play");
    } else {
      setPhase("intro");
    }
  }, [isOpen, item?.id]);

  // Countdown timer for Quick Game mode
  useEffect(() => {
    if (!isOpen || !item || item.type !== "game") return;
    if (phase !== "play" || selectedOpt !== null || pgQuestions.length === 0) return;

    const interval = setInterval(() => {
      setTimer((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setSelectedOpt(-1);
          setStreak(1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isOpen, item, phase, selectedOpt, pgQuestions.length]);

  // Countdown timer for CBT LMS mode
  useEffect(() => {
    if (!isOpen || !item || item.type !== "lms" || phase !== "play") return;
    const interval = setInterval(() => {
      setCbtSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isOpen, item, phase]);

  // Auto-submit CBT LMS exam when countdown reaches 0
  useEffect(() => {
    if (!isOpen || !item || item.type !== "lms" || phase !== "play") return;
    if (cbtSecondsLeft === 0 && !cbtAutoSubmittedRef.current) {
      cbtAutoSubmittedRef.current = true;
      handleFinishCbtExam();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cbtSecondsLeft, isOpen, item, phase]);

  if (!isOpen || !item) return null;

  const isPlaceholderYoutube = isPlaceholderVideoUrl(item.videoData?.videoUrl);

  const handleStartPlay = () => {
    if (item.type === "lms" && allQuestions.length === 0) {
      setSavedToast("Belum ada soal di paket ujian CBT ini. Silakan hubungi Guru PAI Anda.");
      setTimeout(() => setSavedToast(null), 3500);
      return;
    }
    if (item.type === "game" && pgQuestions.length === 0) {
      setSavedToast("Belum ada soal pilihan ganda di game kuis ini.");
      setTimeout(() => setSavedToast(null), 3500);
      return;
    }

    const orderedList = [...allQuestions];
    if (item.type === "lms" && item.shuffleQuestions && orderedList.length > 1) {
      for (let i = orderedList.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [orderedList[i], orderedList[j]] = [orderedList[j], orderedList[i]];
      }
    }
    cbtAutoSubmittedRef.current = false;
    setSessionCbtQuestions(orderedList);
    setCurrentQIdx(0);
    setSelectedOpt(null);
    setPgAnswers({});
    setEssayAnswers({});
    setCbtAnswersMap({});
    setCbtFlaggedSet(new Set());
    setCbtSecondsLeft(cbtDurationMinutes * 60);
    setStreak(1);
    setGamePoints(0);
    setCorrectCount(0);
    setTimer(25);
    setPhase("play");
  };

  // Legacy quick game option picker
  const handlePickOption = (optIdx: number) => {
    if (selectedOpt !== null) return;
    const currQ = pgQuestions[currentQIdx];
    if (!currQ) return;

    setSelectedOpt(optIdx);
    const updatedAnswers = { ...pgAnswers, [currQ.id]: optIdx };
    setPgAnswers(updatedAnswers);

    if (optIdx === currQ.kunci) {
      const gained = 800 + timer * 15 + streak * 150;
      setGamePoints((p) => p + gained);
      setStreak((s) => s + 1);
      setCorrectCount((c) => c + 1);
    } else {
      setStreak(1);
    }
  };

  const finalizeGameSubmit = (finalPgAnswers: Record<string, number>) => {
    let correct = 0;
    pgQuestions.forEach((q) => {
      if (finalPgAnswers[q.id] === q.kunci) correct += 1;
    });
    const totalPG = pgQuestions.length;
    const scorePG = totalPG > 0 ? Math.round((correct / totalPG) * 100) : 100;

    const submission: SharedMediaSubmission = {
      id: existingSubmission?.id || "sms-" + Date.now(),
      sharedMediaId: item.id,
      siswaNisn: siswa.nisn,
      siswaNama: siswa.nama,
      kelasId: siswa.kelasId,
      type: item.type,
      scorePG,
      correctCount: correct,
      totalPG,
      pgAnswers: finalPgAnswers,
      essayAnswers: {},
      submittedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
      status: "Selesai"
    };

    onSaveSubmission(submission);
    setCorrectCount(correct);
    setTotalAutoGradable(totalPG);
    setPhase("result");
    setSavedToast("Alhamdulillah! Jawaban & skor kamu berhasil dikirim ke Guru PAI.");
    setTimeout(() => setSavedToast(null), 4000);
  };

  // Grade & submit ALL 6 CBT question types
  const handleFinishCbtExam = () => {
    let autoCorrect = 0;
    let autoCount = 0;
    const derivedPgAnswers: Record<string, number> = {};
    const derivedEssayAnswers: Record<string, string> = {};

    allQuestions.forEach((q) => {
      const ans = cbtAnswersMap[q.id] || {};
      if (q.tipe === "pilihan_ganda") {
        autoCount += 1;
        const chosenLetter = String(ans.value || "");
        const chosenIdx = chosenLetter ? chosenLetter.charCodeAt(0) - 65 : -1;
        if (chosenIdx >= 0) derivedPgAnswers[q.id] = chosenIdx;
        if (chosenIdx === q.kunci) autoCorrect += 1;
      } else if (q.tipe === "pilihan_ganda_kompleks") {
        autoCount += 1;
        const chosenVals: string[] = Array.isArray(ans.values) ? [...ans.values].sort() : [];
        const expectedVals = (q.kunciKompleks || [])
          .map((idx) => String.fromCharCode(65 + idx))
          .sort();
        if (
          expectedVals.length > 0 &&
          chosenVals.length === expectedVals.length &&
          chosenVals.every((v, i) => v === expectedVals[i])
        ) {
          autoCorrect += 1;
        }
      } else if (q.tipe === "benar_salah") {
        autoCount += 1;
        if (String(ans.value || "").toUpperCase() === (q.kunciBenarSalah || "BENAR")) {
          autoCorrect += 1;
        }
      } else if (q.tipe === "menjodohkan") {
        autoCount += 1;
        const pairs = q.pasanganJodoh || [];
        const userPairs = ans.pairs || {};
        if (
          pairs.length > 0 &&
          pairs.every(
            (p) =>
              String(userPairs[p.id] || "").trim().toLowerCase() ===
              String(p.kanan || "").trim().toLowerCase()
          )
        ) {
          autoCorrect += 1;
        }
      } else if (q.tipe === "isian_singkat") {
        autoCount += 1;
        const userText = String(ans.text || "").trim().toLowerCase();
        const rawKeys = Array.isArray(q.kunciIsian)
          ? q.kunciIsian
          : String(q.kunciIsian || "").split("|");
        const accepted = rawKeys.map((k) => k.trim().toLowerCase()).filter(Boolean);
        if (userText && accepted.some((k) => k === userText)) {
          autoCorrect += 1;
        }
      } else if (q.tipe === "essay") {
        derivedEssayAnswers[q.id] = String(ans.text || "");
      }
    });

    const scorePG = autoCount > 0 ? Math.round((autoCorrect / autoCount) * 100) : 100;
    const hasEssay = essayQuestions.length > 0;

    const submission: SharedMediaSubmission = {
      id: existingSubmission?.id || "sms-" + Date.now(),
      sharedMediaId: item.id,
      siswaNisn: siswa.nisn,
      siswaNama: siswa.nama,
      kelasId: siswa.kelasId,
      type: item.type,
      scorePG,
      correctCount: autoCorrect,
      totalPG: autoCount,
      pgAnswers: derivedPgAnswers,
      essayAnswers: derivedEssayAnswers,
      mixedAnswers: cbtAnswersMap,
      submittedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
      status: hasEssay ? "Menunggu Penilaian Essay" : "Selesai"
    };

    onSaveSubmission(submission);
    setEssayAnswers(derivedEssayAnswers);
    setCorrectCount(autoCorrect);
    setTotalAutoGradable(autoCount);
    setPhase("result");
    setSavedToast("Alhamdulillah! Jawaban Ujian CBT berhasil dikirim ke Guru PAI.");
    setTimeout(() => setSavedToast(null), 4000);
  };

  const handleNextPgQuestion = () => {
    if (currentQIdx + 1 < pgQuestions.length) {
      setCurrentQIdx((i) => i + 1);
      setSelectedOpt(null);
      setTimer(25);
    } else {
      finalizeGameSubmit(pgAnswers);
    }
  };

  const handleCompleteVideoTask = () => {
    const submission: SharedMediaSubmission = {
      id: existingSubmission?.id || "sms-" + Date.now(),
      sharedMediaId: item.id,
      siswaNisn: siswa.nisn,
      siswaNama: siswa.nama,
      kelasId: siswa.kelasId,
      type: "video",
      scorePG: 100,
      correctCount: 1,
      totalPG: 1,
      watchedVideo: true,
      catatanSiswa:
        videoReflection.trim() ||
        "Telah menyimak materi video pembelajaran PAI sampai selesai.",
      submittedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
      status: "Selesai"
    };
    onSaveSubmission(submission);
    setPhase("result");
    setSavedToast("Alhamdulillah! Laporan menonton & pemahaman video berhasil dikirim ke Guru PAI.");
    setTimeout(() => setSavedToast(null), 4000);
  };

  const isCbtArenaActive = item.type === "lms" && phase === "play";
  const isGameTheme = item.type === "game" && phase === "play";
  const currentQ = pgQuestions[currentQIdx];
  const finalPct =
    totalAutoGradable > 0 ? Math.round((correctCount / totalAutoGradable) * 100) : 100;

  // Count question types for CBT Intro summary
  const countByType = {
    pg: allQuestions.filter((s) => s.tipe === "pilihan_ganda").length,
    pgKompleks: allQuestions.filter((s) => s.tipe === "pilihan_ganda_kompleks").length,
    benarSalah: allQuestions.filter((s) => s.tipe === "benar_salah").length,
    menjodohkan: allQuestions.filter((s) => s.tipe === "menjodohkan").length,
    isianSingkat: allQuestions.filter((s) => s.tipe === "isian_singkat").length,
    essay: allQuestions.filter((s) => s.tipe === "essay").length
  };

  // Dedicated Full-Screen Style CBT Modal when running CBT exam
  if (isCbtArenaActive) {
    const activeUnified = unifiedCbtQuestions[currentQIdx]
      ? [unifiedCbtQuestions[currentQIdx]]
      : [];
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto animate-fadeIn">
        <div className="w-full max-w-7xl my-auto">
          <CbtExamWorkspace
            schoolName={schoolName}
            examTitle={item.judul}
            materiTitle={item.materi}
            studentName={siswa.nama}
            className={
              siswa.kelasId.toLowerCase().startsWith("kelas")
                ? siswa.kelasId
                : `Kelas ${siswa.kelasId}`
            }
            subjectName="PAI"
            durationMinutes={cbtDurationMinutes}
            secondsLeft={cbtSecondsLeft}
            questions={unifiedCbtQuestions}
            visibleQuestions={activeUnified}
            currentIndex={currentQIdx}
            perPage={1}
            answersMap={cbtAnswersMap}
            flaggedSet={cbtFlaggedSet}
            onSelectIndex={(idx) => setCurrentQIdx(idx)}
            onPrev={() => setCurrentQIdx((p) => Math.max(0, p - 1))}
            onNext={() =>
              setCurrentQIdx((p) =>
                Math.min(unifiedCbtQuestions.length - 1, p + 1)
              )
            }
            onAnswerChange={(qid, ans) =>
              setCbtAnswersMap((prev) => ({ ...prev, [qid]: ans }))
            }
            onToggleFlag={(qid) =>
              setCbtFlaggedSet((prev) => {
                const next = new Set(prev);
                if (next.has(qid)) next.delete(qid);
                else next.add(qid);
                return next;
              })
            }
            onFinishClick={handleFinishCbtExam}
            onExit={() => {
              if (typeof window !== "undefined" && "speechSynthesis" in window) {
                window.speechSynthesis.cancel();
              }
              onClose();
            }}
            exitLabel="Menu Utama"
            syncStatus="synced"
            isOnline={typeof navigator !== "undefined" ? navigator.onLine : true}
            showExplanationImmediately={item.showExplanations !== false}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fadeIn">
      <div
        className={`rounded-3xl max-w-3xl w-full p-5 sm:p-7 shadow-2xl border space-y-5 my-4 max-h-[92vh] overflow-y-auto relative ${
          isGameTheme
            ? "bg-gradient-to-br from-[#1d0637] via-[#2d0a57] to-[#120224] text-white border-purple-500/40"
            : "bg-white text-slate-900 border-slate-200"
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-start justify-between gap-3 pb-3 border-b ${
            isGameTheme ? "border-purple-500/30" : "border-slate-100"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-md ${
                item.type === "video"
                  ? "bg-sky-600 text-white"
                  : item.type === "game"
                  ? "bg-emerald-600 text-white"
                  : "bg-[#0947B5] text-white"
              }`}
            >
              {item.type === "video" ? (
                <VideoIcon className="w-5 h-5" />
              ) : item.type === "game" ? (
                <Gamepad2 className="w-5 h-5" />
              ) : (
                <GraduationCap className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div
                className={`text-xs font-medium flex items-center gap-2 flex-wrap ${
                  isGameTheme ? "text-purple-200" : "text-slate-500"
                }`}
              >
                <span
                  className={`font-bold ${
                    isGameTheme
                      ? "text-amber-300"
                      : item.type === "lms"
                      ? "text-[#0947B5]"
                      : "text-emerald-800"
                  }`}
                >
                  {item.type === "video"
                    ? "Video Pembelajaran"
                    : item.type === "game"
                    ? "Game Kuis Interaktif"
                    : "Ujian CBT PAI"}
                </span>
                <span aria-hidden="true">·</span>
                <span>{item.materi}</span>
              </div>
              <h3
                className={`text-base sm:text-lg font-bold truncate ${
                  isGameTheme ? "text-white" : "text-slate-900"
                }`}
              >
                {item.judul}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined" && "speechSynthesis" in window) {
                window.speechSynthesis.cancel();
              }
              onClose();
            }}
            className={`p-2 rounded-xl transition cursor-pointer shrink-0 ${
              isGameTheme
                ? "bg-white/10 hover:bg-white/20 text-white"
                : "bg-slate-100 hover:bg-slate-200 text-slate-600"
            }`}
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {savedToast && (
          <div className="p-3 rounded-2xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-2 shadow-lg">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedToast}</span>
          </div>
        )}

        {/* ==================== PHASE: INTRO (FOR LMS & GAME) ==================== */}
        {phase === "intro" && item.type !== "video" && (
          <div className="space-y-5 py-2">
            <div className="p-5 rounded-2xl bg-[#f4f8ff] border border-blue-200 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-[#0A2C6E] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>Instruksi dari Guru PAI ({item.guruNama}):</span>
                </span>
                {item.deadline && (
                  <span className="text-xs font-semibold text-amber-800 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Batas {item.deadline.replace("T", " ")}</span>
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-medium">
                {item.instruksiGuru || item.deskripsi}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
                <div className="p-3 rounded-xl bg-white border border-blue-100 text-center">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Total Soal
                  </span>
                  <strong className="text-base font-bold text-[#0947B5] tabular-nums">
                    {allQuestions.length} Butir
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-white border border-blue-100 text-center">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Komposisi Jenis
                  </span>
                  <strong className="text-xs font-bold text-slate-800 block mt-1">
                    {[
                      countByType.pg > 0 && `${countByType.pg} PG`,
                      countByType.pgKompleks > 0 && `${countByType.pgKompleks} PGK`,
                      countByType.benarSalah > 0 && `${countByType.benarSalah} B/S`,
                      countByType.menjodohkan > 0 && `${countByType.menjodohkan} Jodoh`,
                      countByType.isianSingkat > 0 && `${countByType.isianSingkat} Isian`,
                      countByType.essay > 0 && `${countByType.essay} Esai`
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Campuran"}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-white border border-blue-100 text-center col-span-2 sm:col-span-1">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Peserta
                  </span>
                  <strong className="text-xs font-bold text-emerald-800 truncate block mt-1">
                    {siswa.nama}
                  </strong>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleStartPlay}
              className="w-full py-4 bg-gradient-to-r from-[#0947B5] via-[#1262E2] to-[#0A4CB8] hover:from-[#083B99] hover:to-[#0E54CC] text-white font-bold text-sm sm:text-base rounded-2xl shadow-lg transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-white" />
              <span>
                {item.type === "lms"
                  ? "MULAI UJIAN CBT SEKARANG"
                  : "MULAI PLAY / KERJAKAN SEKARANG"}
              </span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* ==================== PHASE: PLAY (LEGACY GAME ONLY) ==================== */}
        {phase === "play" && item.type === "game" && currentQ && (
          <div className="space-y-5">
            <div className="flex items-center justify-between text-xs font-black flex-wrap gap-2">
              <span className="px-3 py-1 rounded-xl bg-purple-900/60 border border-purple-400/30 text-purple-200">
                Soal {currentQIdx + 1} dari {pgQuestions.length}
              </span>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-xl bg-amber-400/20 border border-amber-400/50 text-amber-300 flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  <span>Streak x{streak}</span>
                </span>
                <span className="px-3 py-1 rounded-xl bg-emerald-400/20 border border-emerald-400/50 text-emerald-300 font-mono">
                  {gamePoints} Pts
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-purple-200 font-bold">
                <span>Waktu Soal Ini:</span>
                <span
                  className={`font-mono font-black ${
                    timer <= 5 ? "text-rose-400" : "text-amber-300"
                  }`}
                >
                  {timer} detik
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all duration-1000 ${
                    timer > 12 ? "bg-emerald-400" : timer > 6 ? "bg-amber-400" : "bg-rose-500"
                  }`}
                  style={{ width: `${(timer / 25) * 100}%` }}
                />
              </div>
            </div>

            <div className="p-5 sm:p-6 rounded-3xl bg-white/10 border border-purple-400/30 backdrop-blur-md text-center space-y-2">
              <span className="text-xs font-semibold text-amber-300 block">
                Pilihan Ganda · {item.materi}
              </span>
              <h2 className="text-base sm:text-lg font-bold text-white leading-relaxed">
                {currentQ.pertanyaan}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(currentQ.pilihan || []).map((opt, idx) => {
                const isSelected = selectedOpt === idx;
                const isCorrect = idx === currentQ.kunci;
                const isAnswered = selectedOpt !== null;
                const colors = [
                  { bg: "bg-rose-600 hover:bg-rose-500", label: "Opsi A" },
                  { bg: "bg-blue-600 hover:bg-blue-500", label: "Opsi B" },
                  { bg: "bg-emerald-600 hover:bg-emerald-500", label: "Opsi C" },
                  { bg: "bg-amber-500 hover:bg-amber-400", label: "Opsi D" }
                ];
                const scheme = colors[idx % 4];
                let btnCls = scheme.bg;
                if (isAnswered) {
                  if (isCorrect) {
                    btnCls = "bg-emerald-600 ring-4 ring-emerald-300 scale-[1.01] shadow-xl";
                  } else if (isSelected && !isCorrect) {
                    btnCls = "bg-rose-700 opacity-85 ring-2 ring-rose-400";
                  } else {
                    btnCls = "bg-slate-800 opacity-45";
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={isAnswered}
                    onClick={() => handlePickOption(idx)}
                    className={`p-4 rounded-2xl text-left font-bold text-white transition-all active:scale-95 cursor-pointer flex flex-col justify-between min-h-[84px] shadow-lg ${btnCls}`}
                  >
                    <div className="flex items-center justify-between text-[11px] opacity-90 pb-1">
                      <span className="font-black uppercase">{scheme.label}</span>
                      {isAnswered && isCorrect && <span className="font-black">✓ BENAR</span>}
                      {isAnswered && isSelected && !isCorrect && (
                        <span className="font-black">✗ SALAH</span>
                      )}
                    </div>
                    <span className="text-sm font-extrabold leading-snug">{opt}</span>
                  </button>
                );
              })}
            </div>

            {selectedOpt !== null && (
              <div className="p-4 rounded-2xl bg-black/40 border border-purple-400/40 space-y-3 animate-fadeIn">
                {item.showExplanations !== false && currentQ.pembahasan && (
                  <div className="space-y-1">
                    <span className="text-xs font-black text-amber-300 block">
                      Pembahasan &amp; Dalil:
                    </span>
                    <p className="text-xs text-purple-100 leading-relaxed">
                      {currentQ.pembahasan}
                    </p>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleNextPgQuestion}
                    className="px-6 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-lg flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <span>
                      {currentQIdx + 1 < pgQuestions.length
                        ? "Lanjut Soal Berikutnya"
                        : "Selesai & Kirim Jawaban"}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== PHASE: VIDEO PLAYER ==================== */}
        {phase === "play" && item.type === "video" && (
          <div className="space-y-4">
            <PaiVideoPlayer
              videoKey={item.id}
              judul={item.judul}
              kelas={item.kelasTarget !== "SEMUA" ? item.kelasTarget : undefined}
              materi={item.materi}
              durasi={item.videoData?.durasi || "08:00"}
              dalil={item.videoData?.dalil}
              terjemahan={item.videoData?.terjemahan}
              naskah={item.videoData?.naskah}
              videoUrl={item.videoData?.videoUrl}
              compact
            />

            {item.videoData && (
              <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 space-y-2">
                <div className="flex items-center justify-between">
                  <strong className="text-xs font-black text-sky-900 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-sky-600" />
                    <span>Ringkasan Materi &amp; Dalil Naqli ({item.videoData.dalil})</span>
                  </strong>
                  {!isPlaceholderYoutube && item.videoData.videoUrl && (
                    <a
                      href={item.videoData.videoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-bold text-sky-700 hover:underline flex items-center gap-1"
                    >
                      <span>Buka Tautan Video</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <p className="text-xs text-slate-700 italic bg-white p-2.5 rounded-xl border border-sky-100">
                  "{item.videoData.terjemahan}"
                </p>
                <p className="text-xs text-slate-700 leading-relaxed">{item.videoData.naskah}</p>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
              <label className="text-xs font-black text-slate-800 block">
                Tuliskan Poin Penting / Hikmah dari Video Ini (Bukti Menyimak):
              </label>
              <textarea
                rows={2}
                value={videoReflection}
                onChange={(e) => setVideoReflection(e.target.value)}
                placeholder="Contoh: Dari video ini saya memahami tata cara bersuci dan pentingnya menjaga kebersihan sebelum shalat..."
                className="w-full p-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:outline-sky-600"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleCompleteVideoTask}
                  className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white font-black text-xs rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Tandai Selesai &amp; Kirim ke Guru</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== PHASE: RESULT ==================== */}
        {phase === "result" && (
          <div className="space-y-5 text-center py-3">
            <div className="w-16 h-16 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center mx-auto shadow-xl">
              <Trophy className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h4 className="text-xl font-bold text-slate-900">
                {item.type === "lms"
                  ? "Alhamdulillah! Ujian CBT Selesai"
                  : "Alhamdulillah! Tugas Media Ajar Selesai"}
              </h4>
              <p className="text-xs text-slate-600">
                Hasil pekerjaanmu pada <strong>{item.judul}</strong> telah tersimpan untuk{" "}
                {item.guruNama}.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-w-lg mx-auto">
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                <span className="text-[11px] font-medium text-emerald-700 block">
                  {item.type === "video"
                    ? "Status Video"
                    : item.type === "lms"
                    ? "Nilai CBT Otomatis"
                    : "Nilai PG / Game"}
                </span>
                <strong className="text-2xl font-bold text-emerald-900 tabular-nums">
                  {item.type === "video" ? "100%" : `${existingSubmission?.scorePG ?? finalPct}`}
                </strong>
              </div>

              {item.type !== "video" && (
                <div className="p-3.5 rounded-2xl bg-[#eff6ff] border border-blue-200">
                  <span className="text-[11px] font-medium text-[#0947B5] block">
                    Jawaban Benar
                  </span>
                  <strong className="text-2xl font-bold text-[#0947B5] tabular-nums">
                    {existingSubmission?.correctCount ?? correctCount} /{" "}
                    {existingSubmission?.totalPG ?? totalAutoGradable}
                  </strong>
                </div>
              )}

              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 col-span-2 sm:col-span-1">
                <span className="text-[11px] font-medium text-amber-800 block">Status</span>
                <strong className="text-xs font-bold text-amber-950 block mt-1.5">
                  {existingSubmission?.status ||
                    (essayQuestions.length > 0 ? "Menunggu Penilaian Essay" : "Tuntas")}
                </strong>
              </div>
            </div>

            {essayQuestions.length > 0 && (
              <div className="text-left space-y-2 max-w-xl mx-auto p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <strong className="text-xs font-bold text-slate-800 block">
                  Jawaban Uraian / Essay Kamu:
                </strong>
                {essayQuestions.map((eq, i) => (
                  <div
                    key={eq.id}
                    className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs space-y-1"
                  >
                    <p className="font-bold text-slate-900">
                      {i + 1}. {eq.pertanyaan}
                    </p>
                    <p className="text-slate-600 italic">
                      Jawaban:{" "}
                      {(existingSubmission?.essayAnswers?.[eq.id] ?? essayAnswers[eq.id]) || "-"}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  if (item.type === "video") {
                    setPhase("play");
                  } else {
                    handleStartPlay();
                  }
                }}
                className="px-4 py-2.5 bg-[#ebf3ff] hover:bg-[#dbeafe] text-[#0947B5] font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition"
              >
                <RotateCcw className="w-4 h-4" />
                <span>
                  {item.type === "video"
                    ? "Putar Ulang Video"
                    : item.type === "lms"
                    ? "Kerjakan Ulang CBT"
                    : "Play / Kerjakan Ulang"}
                </span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer transition"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
