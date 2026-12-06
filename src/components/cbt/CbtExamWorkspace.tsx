/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  ListChecks,
  Clock,
  HelpCircle,
  Volume2,
  VolumeX,
  ArrowLeft,
  ArrowRight,
  Flag,
  Home,
  CheckCircle2,
  XCircle,
  Check,
  Wifi,
  WifiOff,
  User,
  Sparkles
} from "lucide-react";
import { LOGO_WAY_KANAN } from "../../assets/logoWayKananBase64";
import masjidHeaderBg from "../../assets/images/guru_masjid_taman_bg_1785149519056.jpg";

export type CbtUnifiedQuestionType =
  | "pilihan_ganda"
  | "pilihan_ganda_kompleks"
  | "benar_salah"
  | "menjodohkan"
  | "isian_singkat"
  | "esai";

export interface UnifiedCbtOption {
  key: string;
  text: string;
}

export interface UnifiedCbtMatchingPair {
  id: string;
  left: string;
  rightPool: string[];
}

export interface UnifiedCbtQuestion {
  id: string;
  order: number;
  type: CbtUnifiedQuestionType;
  text: string;
  score?: number;
  imageUrl?: string | null;
  quranArabic?: string | null;
  quranTranslation?: string | null;
  tableData?: { headers: string[]; rows: string[][] } | null;
  audioUrl?: string | null;
  videoUrl?: string | null;
  options?: UnifiedCbtOption[];
  matchingPairs?: UnifiedCbtMatchingPair[];
  explanation?: string | null;
  difficulty?: string | null;
}

interface CbtExamWorkspaceProps {
  schoolName?: string;
  examTitle: string;
  materiTitle: string;
  studentName: string;
  className: string;
  subjectName?: string;
  durationMinutes: number;
  secondsLeft: number;
  questions: UnifiedCbtQuestion[];
  visibleQuestions: UnifiedCbtQuestion[];
  currentIndex: number;
  perPage?: number;
  answersMap: Record<string, Record<string, any>>;
  flaggedSet: Set<string>;
  onSelectIndex: (idx: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onAnswerChange: (questionId: string, answer: Record<string, any>) => void;
  onToggleFlag: (questionId: string) => void;
  onFinishClick: () => void;
  onExit: () => void;
  exitLabel?: string;
  syncStatus?: "synced" | "saving" | "offline" | "simulation";
  isOnline?: boolean;
  errorMsg?: string;
  showExplanationImmediately?: boolean;
}

const QUESTION_TYPE_HUMAN: Record<CbtUnifiedQuestionType, string> = {
  pilihan_ganda: "Pilihan Ganda",
  pilihan_ganda_kompleks: "Pilihan Ganda Kompleks",
  benar_salah: "Benar atau Salah",
  menjodohkan: "Menjodohkan",
  isian_singkat: "Isian Singkat",
  esai: "Esai / Uraian"
};

export function isUnifiedQuestionAnswered(
  q: UnifiedCbtQuestion,
  ans?: Record<string, any>
): boolean {
  if (!ans) return false;
  if (q.type === "pilihan_ganda" || q.type === "benar_salah") {
    return Boolean(ans.value);
  }
  if (q.type === "pilihan_ganda_kompleks") {
    return Array.isArray(ans.values) && ans.values.length > 0;
  }
  if (q.type === "menjodohkan") {
    return Boolean(ans.pairs && Object.values(ans.pairs).some((v) => String(v || "").trim()));
  }
  return Boolean(String(ans.text || "").trim());
}

export default function CbtExamWorkspace({
  schoolName = "UPT SMPN 2 Rebang Tangkas",
  examTitle,
  materiTitle,
  studentName,
  className,
  subjectName = "PAI",
  durationMinutes,
  secondsLeft,
  questions,
  visibleQuestions,
  currentIndex,
  perPage = 1,
  answersMap,
  flaggedSet,
  onSelectIndex,
  onPrev,
  onNext,
  onAnswerChange,
  onToggleFlag,
  onFinishClick,
  onExit,
  exitLabel = "Menu Utama",
  syncStatus = "synced",
  isOnline = true,
  errorMsg = "",
  showExplanationImmediately = false
}: CbtExamWorkspaceProps) {
  const [speakingQuestionId, setSpeakingQuestionId] = useState<string | null>(null);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [imgFailedMap, setImgFailedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const showSpeechFeedback = (msg: string) => {
    setSpeechNotice(msg);
    setTimeout(() => setSpeechNotice(null), 3200);
  };

  const formatClock = (sec: number) => {
    const safe = Math.max(0, sec);
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = safe % 60;
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  };

  const handleToggleSpeech = (q: UnifiedCbtQuestion, num: number) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      showSpeechFeedback("Pembacaan suara otomatis tidak didukung oleh browser ini.");
      return;
    }
    if (speakingQuestionId === q.id) {
      window.speechSynthesis.cancel();
      setSpeakingQuestionId(null);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const parts: string[] = [`Soal nomor ${num}. ${q.text}.`];
      if (q.type === "pilihan_ganda" || q.type === "pilihan_ganda_kompleks") {
        (q.options || []).forEach((opt) => {
          parts.push(`Pilihan ${opt.key}: ${opt.text}.`);
        });
      } else if (q.type === "benar_salah") {
        parts.push("Pilih Benar atau Salah.");
      } else if (q.type === "menjodohkan" && q.matchingPairs?.length) {
        parts.push("Jodohkan pernyataan di sebelah kiri dengan pasangan di sebelah kanan.");
      } else if (q.type === "isian_singkat") {
        parts.push("Ketikkan jawaban singkat Anda.");
      } else if (q.type === "esai") {
        parts.push("Tuliskan uraian jawaban Anda.");
      }

      const utterance = new SpeechSynthesisUtterance(parts.join(" "));
      utterance.lang = "id-ID";
      utterance.rate = 0.96;
      utterance.onend = () => setSpeakingQuestionId(null);
      utterance.onerror = () => {
        setSpeakingQuestionId(null);
        showSpeechFeedback("Audio pembacaan soal belum tersedia di perangkat ini.");
      };
      setSpeakingQuestionId(q.id);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeakingQuestionId(null);
      showSpeechFeedback("Audio pembacaan soal belum tersedia di perangkat ini.");
    }
  };

  const answeredCount = questions.filter((q) =>
    isUnifiedQuestionAnswered(q, answersMap[q.id])
  ).length;
  const pageStartIdx = Math.floor(currentIndex / perPage) * perPage;
  const hasNext = pageStartIdx + perPage < questions.length;
  const gridColsClass =
    questions.length <= 10
      ? "grid-cols-2"
      : questions.length <= 24
      ? "grid-cols-3"
      : "grid-cols-4";

  return (
    <div className="rounded-3xl overflow-hidden border border-blue-200/90 bg-gradient-to-b from-[#e8f3ff] via-[#f4f9ff] to-[#e4f0fe] shadow-xl text-slate-900">
      {/* ========================================================= */}
      {/* TOP HEADER BANNER (SKY & MOSQUE THEME - UPT SMPN 2)       */}
      {/* ========================================================= */}
      <div className="relative overflow-hidden border-b border-blue-300/60">
        <img
          src={masjidHeaderBg}
          alt="Latar Masjid UPT SMPN 2 Rebang Tangkas"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#eff7ff]/95 via-[#d8ecff]/85 to-[#0b4bb5]/90" />

        <div className="relative z-10 px-4 sm:px-6 py-3.5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* School Logo + Title */}
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/95 border border-blue-200 shadow-md p-1.5 flex items-center justify-center shrink-0">
              <img
                src={LOGO_WAY_KANAN}
                alt={`Logo ${schoolName}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>

            <div className="min-w-0">
              <div className="font-display text-lg sm:text-2xl font-extrabold text-[#0A2C6E] tracking-tight leading-tight truncate">
                {schoolName}
              </div>
              <div className="font-display text-sm sm:text-lg font-bold text-[#0F49A8] leading-tight truncate">
                CBT Pendidikan Agama Islam
              </div>
              <div className="hidden sm:flex items-center gap-2.5 text-xs font-semibold italic text-[#0B3984] mt-0.5">
                <span className="h-px w-8 bg-[#0B3984]/40" />
                <span>Belajar, Beriman, Berakhlak Mulia</span>
                <span className="h-px w-8 bg-[#0B3984]/40" />
              </div>
            </div>
          </div>

          {/* Right Participant Card */}
          <div className="bg-gradient-to-r from-[#0A4CB8]/95 to-[#083B92]/95 text-white rounded-2xl px-4 py-2.5 border border-white/25 shadow-lg flex items-center gap-3 self-start lg:self-auto shrink-0">
            <div className="w-11 h-11 rounded-full bg-sky-100 text-[#0A4CB8] border-2 border-white flex items-center justify-center shrink-0 shadow-xs">
              <User className="w-6 h-6" />
            </div>
            <div className="text-xs leading-snug space-y-0.5 min-w-0">
              <div className="truncate max-w-[200px]">
                <span className="text-sky-200">Nama : </span>
                <strong className="font-bold text-white">{studentName}</strong>
              </div>
              <div className="truncate max-w-[200px]">
                <span className="text-sky-200">Kelas : </span>
                <strong className="font-bold text-white">{className}</strong>
              </div>
              <div className="truncate max-w-[200px]">
                <span className="text-sky-200">Mata Pelajaran : </span>
                <strong className="font-bold text-amber-300">{subjectName}</strong>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* SUB-HEADER ROYAL BLUE BAR + DIGITAL TIMER                 */}
        {/* ========================================================= */}
        <div className="relative z-10 bg-gradient-to-r from-[#063A98] via-[#0B52C8] to-[#063996] text-white px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 border-t border-white/20">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm font-medium min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <BookOpen className="w-4 h-4 text-sky-200 shrink-0" />
              <span className="truncate max-w-[260px] sm:max-w-[340px]">
                <span className="text-sky-200">Materi : </span>
                <strong className="font-bold text-white">{materiTitle || examTitle}</strong>
              </span>
            </div>

            <span className="hidden sm:inline text-white/30" aria-hidden="true">|</span>

            <div className="flex items-center gap-1.5 tabular-nums whitespace-nowrap">
              <ListChecks className="w-4 h-4 text-sky-200 shrink-0" />
              <span className="text-sky-200">Jumlah Soal :</span>
              <strong className="font-bold text-white">{questions.length}</strong>
            </div>

            <span className="hidden sm:inline text-white/30" aria-hidden="true">|</span>

            <div className="flex items-center gap-1.5 tabular-nums whitespace-nowrap">
              <Clock className="w-4 h-4 text-sky-200 shrink-0" />
              <span className="text-sky-200">Waktu :</span>
              <strong className="font-bold text-amber-300">{durationMinutes} Menit</strong>
            </div>

            <span className="hidden md:inline text-white/30" aria-hidden="true">|</span>

            <div className="flex items-center gap-1.5 text-xs whitespace-nowrap">
              {syncStatus === "simulation" ? (
                <span className="text-amber-300 font-semibold">Simulasi Guru</span>
              ) : isOnline && syncStatus !== "offline" ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-300" />
                  <span className="text-emerald-200">
                    {syncStatus === "saving" ? "Menyimpan..." : "Tersimpan"}
                  </span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-300" />
                  <span className="text-amber-200">Mode Offline</span>
                </>
              )}
            </div>
          </div>

          {/* Red Digital Timer Pill */}
          <div
            className={`px-4 py-1.5 rounded-full font-mono font-extrabold text-sm sm:text-base flex items-center gap-2 shadow-md tabular-nums shrink-0 ${
              secondsLeft <= 120
                ? "bg-red-700 text-white ring-2 ring-amber-300"
                : "bg-gradient-to-r from-[#dc2626] to-[#ef4444] text-white"
            }`}
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span>{formatClock(secondsLeft)}</span>
          </div>
        </div>
      </div>

      {/* Error banner or speech notice if any */}
      {(errorMsg || speechNotice) && (
        <div className="mx-4 sm:mx-6 mt-4 space-y-2">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
              {errorMsg}
            </div>
          )}
          {speechNotice && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
              {speechNotice}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* MAIN BODY: LEFT SIDEBAR (DAFTAR SOAL) + RIGHT QUESTION CARD */}
      {/* ========================================================= */}
      <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT SIDEBAR: Daftar Soal + Menu Utama */}
        <aside className="lg:col-span-3 space-y-3.5">
          <div className="bg-white rounded-2xl border border-blue-200/90 shadow-md overflow-hidden">
            {/* Sidebar Header */}
            <div className="bg-gradient-to-r from-[#0947B5] to-[#176AF0] text-white px-4 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display font-bold text-sm">
                <ListChecks className="w-4 h-4" />
                <span>Daftar Soal</span>
              </div>
              <span className="text-xs font-semibold text-sky-100 tabular-nums">
                {answeredCount}/{questions.length}
              </span>
            </div>

            {/* Number Grid */}
            <div className="p-3.5 space-y-3.5">
              <div className={`grid ${gridColsClass} gap-2 max-h-[340px] overflow-y-auto pr-0.5`}>
                {questions.map((q, idx) => {
                  const isCurrent =
                    idx >= pageStartIdx && idx < pageStartIdx + perPage;
                  const answered = isUnifiedQuestionAnswered(q, answersMap[q.id]);
                  const flagged = flaggedSet.has(q.id);

                  let btnCls =
                    "bg-[#f3f6fa] hover:bg-blue-50 text-slate-800 border-slate-200/90";
                  if (answered) {
                    btnCls =
                      "bg-gradient-to-b from-emerald-500 to-emerald-600 text-white border-emerald-700";
                  }
                  if (flagged) {
                    btnCls =
                      "bg-gradient-to-b from-amber-400 to-orange-500 text-slate-950 border-orange-600";
                  }
                  if (isCurrent) {
                    btnCls =
                      "bg-gradient-to-b from-[#1670F2] to-[#0A47B5] text-white border-[#083A96] shadow-sm ring-2 ring-[#1670F2]/35";
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => onSelectIndex(idx)}
                      className={`h-10 rounded-xl border font-display font-extrabold text-sm flex items-center justify-center transition cursor-pointer tabular-nums ${btnCls}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="pt-2.5 border-t border-slate-100 space-y-1.5 text-xs text-slate-700 font-medium">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-[#0E57D5] inline-block shrink-0" />
                  <span>Aktif</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block shrink-0" />
                  <span>Sudah Dijawab</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-amber-500 inline-block shrink-0" />
                  <span>Ragu / Ditinjau</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-slate-200 border border-slate-300 inline-block shrink-0" />
                  <span>Belum Dijawab</span>
                </div>
              </div>
            </div>

            {/* Motivational Sky-Mosque Footer */}
            <div className="relative px-4 py-4 bg-gradient-to-t from-[#d6eaff] to-[#f4f9ff] border-t border-blue-100 text-center overflow-hidden">
              <p className="font-serif italic font-bold text-sm text-[#0E439E]">
                Semangat!
              </p>
              <p className="text-xs font-semibold text-slate-700 mt-0.5">
                Raih Nilai Terbaik
              </p>
            </div>
          </div>

          {/* Menu Utama Exit Button */}
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined" && "speechSynthesis" in window) {
                window.speechSynthesis.cancel();
              }
              onExit();
            }}
            className="w-full py-3 px-4 rounded-full bg-gradient-to-r from-[#0A47B5] to-[#176AF0] hover:from-[#083B99] hover:to-[#1258CC] text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>{exitLabel}</span>
          </button>
        </aside>

        {/* RIGHT STAGE: QUESTION CARD + BOTTOM CONTROLS */}
        <div className="lg:col-span-9 space-y-4">
          {visibleQuestions.map((q) => {
            const globalIdx = questions.findIndex((item) => item.id === q.id);
            const displayNumber = globalIdx >= 0 ? globalIdx + 1 : currentIndex + 1;
            const curAns = answersMap[q.id] || {};
            const isFlagged = flaggedSet.has(q.id);
            const isSpeaking = speakingQuestionId === q.id;
            const hasImage = Boolean(q.imageUrl) && !imgFailedMap[q.id];

            return (
              <div
                key={q.id}
                className="bg-white rounded-2xl border border-blue-200/90 shadow-md overflow-hidden"
              >
                {/* Question Card Top Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pr-3 sm:pr-5">
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="bg-gradient-to-r from-[#0842A8] to-[#166DF0] text-white px-4 sm:px-5 py-2.5 rounded-br-2xl flex items-center gap-2 font-display font-bold text-sm shadow-xs">
                      <HelpCircle className="w-4 h-4 text-sky-100 shrink-0" />
                      <span className="tabular-nums">
                        Soal Nomor : {displayNumber} dari {questions.length}
                      </span>
                    </div>

                    <div className="px-3 py-1 sm:px-0 text-xs font-medium text-slate-500 flex items-center gap-2">
                      <span className="font-semibold text-[#0A47B5]">
                        {QUESTION_TYPE_HUMAN[q.type]}
                      </span>
                      {typeof q.score === "number" && q.score > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">Bobot {q.score}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 py-2 pl-3 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => onToggleFlag(q.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap shrink-0 ${
                        isFlagged
                          ? "bg-amber-400 text-slate-950 border-amber-500"
                          : "bg-slate-50 hover:bg-amber-50 text-slate-600 border-slate-200"
                      }`}
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>{isFlagged ? "Ditandai Ragu" : "Tandai Ragu"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleSpeech(q, displayNumber)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap shrink-0 ${
                        isSpeaking
                          ? "bg-[#0947B5] text-white border-[#0947B5]"
                          : "bg-[#ebf3ff] hover:bg-[#dbeafe] text-[#0A47B5] border-blue-200"
                      }`}
                    >
                      {isSpeaking ? (
                        <VolumeX className="w-3.5 h-3.5" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                      <span>{isSpeaking ? "Stop Baca" : "Bacakan Soal"}</span>
                    </button>
                  </div>
                </div>

                {/* Question Content Interior */}
                <div className="p-5 sm:p-6 space-y-5">
                  {/* Optional Qur'anic Verse Block */}
                  {q.quranArabic && (
                    <div className="p-4 rounded-2xl bg-[#f5f9ff] border border-blue-200/80 space-y-1.5">
                      <p
                        className="font-arabic text-2xl sm:text-3xl text-right text-[#0A2C6E] leading-loose whitespace-pre-wrap"
                        dir="rtl"
                      >
                        {q.quranArabic}
                      </p>
                      {q.quranTranslation && (
                        <p className="text-xs italic text-slate-600 leading-relaxed whitespace-pre-wrap">
                          "{q.quranTranslation}"
                        </p>
                      )}
                    </div>
                  )}

                  {/* Optional Table Block */}
                  {q.tableData?.headers?.length ? (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-xs sm:text-sm">
                        <thead className="bg-[#eff6ff] text-[#0A2C6E]">
                          <tr>
                            {q.tableData.headers.map((h, hi) => (
                              <th
                                key={hi}
                                className="px-3.5 py-2.5 text-left font-bold border-b border-blue-200 whitespace-pre-wrap"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {q.tableData.rows.map((row, ri) => (
                            <tr key={ri} className="bg-white">
                              {row.map((cell, ci) => (
                                <td key={ci} className="px-3.5 py-2 text-slate-700 whitespace-pre-wrap align-top">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}

                  {/* Optional Audio / Video */}
                  {q.audioUrl && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <audio controls src={q.audioUrl} className="w-full" />
                    </div>
                  )}
                  {q.videoUrl && (
                    <video
                      controls
                      src={q.videoUrl}
                      className="w-full max-h-64 rounded-2xl border border-slate-200 bg-black"
                    />
                  )}

                  {/* Two-Column Visual + Question/Answers when Image Exists, otherwise full-width */}
                  <div
                    className={
                      hasImage
                        ? "grid grid-cols-1 md:grid-cols-12 gap-5 items-start"
                        : "space-y-5"
                    }
                  >
                    {hasImage && q.imageUrl && (
                      <div className="md:col-span-5">
                        <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 shadow-xs">
                          <img
                            src={q.imageUrl}
                            alt={`Ilustrasi soal nomor ${displayNumber}`}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setImgFailedMap((prev) => ({ ...prev, [q.id]: true }))
                            }
                            className="w-full max-h-[300px] object-cover object-center"
                          />
                        </div>
                      </div>
                    )}

                    <div className={hasImage ? "md:col-span-7 space-y-4" : "space-y-4"}>
                      {/* Question Stem */}
                      <p className="text-base sm:text-lg font-semibold text-slate-900 leading-relaxed whitespace-pre-wrap">
                        {q.text}
                      </p>

                      {/* ================================================= */}
                      {/* TYPE 1: PILIHAN GANDA (Single Choice, Circle Badges) */}
                      {/* ================================================= */}
                      {q.type === "pilihan_ganda" && (
                        <div className="space-y-2.5 pt-1">
                          {(q.options || []).map((opt) => {
                            const selected = curAns.value === opt.key;
                            const isMultiline = opt.text.includes("\n") || opt.text.length > 90;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() =>
                                  onAnswerChange(q.id, { value: opt.key })
                                }
                                className={`w-full text-left px-3 py-2.5 ${
                                  isMultiline ? "rounded-2xl items-start" : "rounded-full items-center"
                                } border flex gap-3.5 transition-all cursor-pointer group ${
                                  selected
                                    ? "bg-[#e8f2ff] border-[#0E57D5] text-[#072B70] font-bold shadow-xs ring-2 ring-[#1670F2]/25"
                                    : "bg-[#f8fbff] hover:bg-[#eff6ff] border-slate-200/90 hover:border-blue-300 text-slate-800 font-medium"
                                }`}
                              >
                                <span
                                  className={`w-8 h-8 rounded-full flex items-center justify-center font-display font-extrabold text-sm shrink-0 transition-colors ${
                                    selected
                                      ? "bg-[#0947B5] text-white"
                                      : "bg-[#0B4EC4] group-hover:bg-[#0947B5] text-white"
                                  }`}
                                >
                                  {opt.key}
                                </span>
                                <span className="text-sm sm:text-[15px] leading-snug flex-1 whitespace-pre-wrap">
                                  {opt.text}
                                </span>
                                {selected && (
                                  <CheckCircle2 className="w-5 h-5 text-[#0947B5] shrink-0 mr-1" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* ================================================= */}
                      {/* TYPE 2: PILIHAN GANDA KOMPLEKS (Multi-Select)      */}
                      {/* ================================================= */}
                      {q.type === "pilihan_ganda_kompleks" && (
                        <div className="space-y-2.5 pt-1">
                          <div className="text-xs font-semibold text-[#0A47B5] flex items-center justify-between">
                            <span>Pilih lebih dari satu jawaban yang benar:</span>
                            <span className="tabular-nums text-slate-500">
                              Terpilih{" "}
                              {Array.isArray(curAns.values) ? curAns.values.length : 0}
                            </span>
                          </div>
                          {(q.options || []).map((opt) => {
                            const vals: string[] = Array.isArray(curAns.values)
                              ? curAns.values
                              : [];
                            const selected = vals.includes(opt.key);
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => {
                                  const nextVals = selected
                                    ? vals.filter((x) => x !== opt.key)
                                    : [...vals, opt.key];
                                  onAnswerChange(q.id, { values: nextVals });
                                }}
                                className={`w-full text-left px-3.5 py-2.5 rounded-2xl border flex items-center gap-3.5 transition-all cursor-pointer ${
                                  selected
                                    ? "bg-[#e8f2ff] border-[#0E57D5] text-[#072B70] font-bold shadow-xs ring-2 ring-[#1670F2]/20"
                                    : "bg-[#f8fbff] hover:bg-[#eff6ff] border-slate-200/90 hover:border-blue-300 text-slate-800 font-medium"
                                }`}
                              >
                                <span
                                  className={`w-7 h-7 rounded-lg flex items-center justify-center font-extrabold text-xs border shrink-0 transition-colors ${
                                    selected
                                      ? "bg-[#0947B5] border-[#0947B5] text-white"
                                      : "bg-white border-slate-300 text-[#0B4EC4]"
                                  }`}
                                >
                                  {selected ? <Check className="w-4 h-4" /> : opt.key}
                                </span>
                                <span className="text-sm sm:text-[15px] leading-snug flex-1 whitespace-pre-wrap">
                                  {opt.text}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* ================================================= */}
                      {/* TYPE 3: BENAR / SALAH                             */}
                      {/* ================================================= */}
                      {q.type === "benar_salah" && (
                        <div className="space-y-2.5 pt-1">
                          <div className="text-xs font-semibold text-[#0A47B5]">
                            Tentukan apakah pernyataan di atas Benar atau Salah:
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {(
                              q.options && q.options.length >= 2
                                ? q.options
                                : [
                                    { key: "BENAR", text: "Pernyataan Benar / Sesuai" },
                                    { key: "SALAH", text: "Pernyataan Salah / Tidak Sesuai" }
                                  ]
                            ).map((opt) => {
                              const isTrueOpt =
                                opt.key.toUpperCase() === "BENAR" || opt.key === "B";
                              const selected = curAns.value === opt.key;
                              return (
                                <button
                                  key={opt.key}
                                  type="button"
                                  onClick={() =>
                                    onAnswerChange(q.id, { value: opt.key })
                                  }
                                  className={`p-4 rounded-2xl border-2 text-left flex items-center gap-3.5 transition-all cursor-pointer ${
                                    selected
                                      ? isTrueOpt
                                        ? "bg-emerald-50 border-emerald-600 text-emerald-950 shadow-sm"
                                        : "bg-rose-50 border-rose-600 text-rose-950 shadow-sm"
                                      : "bg-[#f8fbff] hover:bg-[#eff6ff] border-slate-200 text-slate-800"
                                  }`}
                                >
                                  <span
                                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                                      isTrueOpt
                                        ? selected
                                          ? "bg-emerald-600 text-white"
                                          : "bg-emerald-100 text-emerald-700"
                                        : selected
                                        ? "bg-rose-600 text-white"
                                        : "bg-rose-100 text-rose-700"
                                    }`}
                                  >
                                    {isTrueOpt ? (
                                      <CheckCircle2 className="w-5 h-5" />
                                    ) : (
                                      <XCircle className="w-5 h-5" />
                                    )}
                                  </span>
                                  <div>
                                    <strong className="font-display text-sm font-extrabold block">
                                      {opt.key}
                                    </strong>
                                    <span className="text-xs text-slate-600">
                                      {opt.text}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* ================================================= */}
                      {/* TYPE 4: MENJODOHKAN (Matching Pairs)              */}
                      {/* ================================================= */}
                      {q.type === "menjodohkan" && (
                        <div className="space-y-3 pt-1">
                          <div className="text-xs font-semibold text-[#0A47B5]">
                            Pasangkan setiap pernyataan di sebelah kiri dengan pasangan yang tepat:
                          </div>
                          {(q.matchingPairs || []).map((pair, pIdx) => {
                            const chosenMap = curAns.pairs || {};
                            const selectedVal = chosenMap[pair.id] || "";
                            return (
                              <div
                                key={pair.id}
                                className={`p-3.5 rounded-2xl border grid grid-cols-1 md:grid-cols-12 gap-3 items-center transition ${
                                  selectedVal
                                    ? "bg-[#eff6ff] border-blue-300"
                                    : "bg-[#f8fbff] border-slate-200"
                                }`}
                              >
                                <div className="md:col-span-6 flex items-center gap-2.5">
                                  <span className="w-7 h-7 rounded-full bg-[#0947B5] text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                                    {pIdx + 1}
                                  </span>
                                  <span className="text-sm font-semibold text-slate-800">
                                    {pair.left}
                                  </span>
                                </div>

                                <div className="hidden md:flex md:col-span-1 justify-center text-[#0A47B5]">
                                  <ArrowRight className="w-4 h-4" />
                                </div>

                                <div className="md:col-span-5">
                                  <select
                                    value={selectedVal}
                                    onChange={(e) => {
                                      const nextPairs = {
                                        ...chosenMap,
                                        [pair.id]: e.target.value
                                      };
                                      onAnswerChange(q.id, { pairs: nextPairs });
                                    }}
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1670F2]/30"
                                  >
                                    <option value="">-- Pilih Pasangan --</option>
                                    {pair.rightPool.map((optStr, rIdx) => (
                                      <option key={rIdx} value={optStr}>
                                        {optStr}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* ================================================= */}
                      {/* TYPE 5: ISIAN SINGKAT                             */}
                      {/* ================================================= */}
                      {q.type === "isian_singkat" && (
                        <div className="space-y-2.5 pt-1">
                          <label className="text-xs font-semibold text-[#0A47B5] block">
                            Ketikkan jawaban singkat yang tepat:
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              value={curAns.text || ""}
                              onChange={(e) =>
                                onAnswerChange(q.id, { text: e.target.value })
                              }
                              placeholder="Tulis jawaban singkat Anda di sini..."
                              className="w-full px-4 py-3.5 rounded-2xl border-2 border-blue-200 bg-[#f8fbff] focus:bg-white focus:border-[#0947B5] focus:outline-none text-sm sm:text-base font-semibold text-slate-900 transition"
                            />
                            {String(curAns.text || "").trim() && (
                              <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Jawaban tersimpan</span>
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* ================================================= */}
                      {/* TYPE 6: ESAI / URAIAN                             */}
                      {/* ================================================= */}
                      {q.type === "esai" && (
                        <div className="space-y-2.5 pt-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#0A47B5]">
                              Uraikan jawaban Anda secara lengkap &amp; jelas:
                            </span>
                            <span className="text-slate-500 tabular-nums">
                              {String(curAns.text || "").trim()
                                ? `${String(curAns.text || "").trim().split(/\s+/).length} kata`
                                : "Belum diisi"}
                            </span>
                          </div>
                          <textarea
                            rows={5}
                            value={curAns.text || ""}
                            onChange={(e) =>
                              onAnswerChange(q.id, { text: e.target.value })
                            }
                            placeholder="Ketikkan jawaban uraian / esai Anda di sini..."
                            className="w-full p-4 rounded-2xl border-2 border-blue-200 bg-[#f8fbff] focus:bg-white focus:border-[#0947B5] focus:outline-none text-sm leading-relaxed text-slate-900 transition"
                          />
                        </div>
                      )}

                      {/* Optional Discussion Box in Simulation Mode */}
                      {showExplanationImmediately &&
                        isUnifiedQuestionAnswered(q, curAns) &&
                        q.explanation && (
                          <div className="p-4 rounded-2xl bg-[#f0f7ff] border border-blue-200 text-xs text-slate-700 space-y-1">
                            <div className="font-bold text-[#0A47B5] flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                              <span>Pembahasan &amp; Dalil Naqli:</span>
                            </div>
                            <p className="leading-relaxed">{q.explanation}</p>
                          </div>
                        )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* ========================================================= */}
          {/* BOTTOM ACTION NAVIGATION BAR                              */}
          {/* ========================================================= */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={pageStartIdx === 0 || questions.length === 0}
              onClick={onPrev}
              className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#0A47B5] to-[#176AF0] hover:from-[#083B99] hover:to-[#1258CC] disabled:opacity-45 text-white font-bold text-xs sm:text-sm shadow-md flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>

            <div className="flex flex-wrap items-center gap-2.5 ml-auto">
              {hasNext && (
                <button
                  type="button"
                  onClick={onNext}
                  className="px-6 py-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 text-white font-bold text-xs sm:text-sm shadow-md flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
                >
                  <span>Selanjutnya</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={onFinishClick}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-extrabold text-xs sm:text-sm shadow-md flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
              >
                <Flag className="w-4 h-4" />
                <span>Selesai Ujian</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
