/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from "react";
import {
  MonitorPlay,
  Video as VideoIcon,
  Gamepad2,
  GraduationCap,
  Play,
  CheckCircle2,
  Clock,
  Search,
  ArrowRight,
  ArrowLeft,
  BookOpen,
  FileText,
  Trophy
} from "lucide-react";
import { Siswa, RekapNilaiTotal } from "../../types";
import {
  SharedMediaAjarStorage,
  SharedMediaAjarItem,
  SharedMediaSubmission,
  SHARED_MEDIA_UPDATED_EVENT
} from "../../services/sharedMediaAjarStorage";
import SharedMediaPlayerModal from "./SharedMediaPlayerModal";
import PaiSmartGameSiswaPortal from "../pai-game/PaiSmartGameSiswaPortal";
import { PaiGameScoreRecord } from "../../types/paiGame";

interface SiswaMediaAjarViewProps {
  siswa: Siswa;
  schoolName?: string;
  rekapNilai?: RekapNilaiTotal[];
  onUpdateRekapNilai?: (updatedRec: RekapNilaiTotal) => void;
}

type StudentMediaScreen = "OVERVIEW" | "video" | "game" | "lms";

export default function SiswaMediaAjarView({
  siswa,
  schoolName,
  rekapNilai = [],
  onUpdateRekapNilai
}: SiswaMediaAjarViewProps) {
  const [sharedMediaList, setSharedMediaList] = useState<SharedMediaAjarItem[]>(() =>
    SharedMediaAjarStorage.getItemsForStudent(siswa.kelasId)
  );
  const [mySubmissions, setMySubmissions] = useState<SharedMediaSubmission[]>(() =>
    SharedMediaAjarStorage.getSubmissionsForStudent(siswa.nisn)
  );
  const [activeScreen, setActiveScreen] = useState<StudentMediaScreen>("OVERVIEW");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "DONE">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeMediaToPlay, setActiveMediaToPlay] = useState<SharedMediaAjarItem | null>(null);
  const [isPlayerOpen, setIsPlayerOpen] = useState(false);
  const [autoLaunchPaiGameId, setAutoLaunchPaiGameId] = useState<string | null>(null);

  const refreshData = () => {
    setSharedMediaList(SharedMediaAjarStorage.getItemsForStudent(siswa.kelasId));
    setMySubmissions(SharedMediaAjarStorage.getSubmissionsForStudent(siswa.nisn));
  };

  useEffect(() => {
    refreshData();
    const handleUpdate = () => refreshData();
    window.addEventListener(SHARED_MEDIA_UPDATED_EVENT, handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener(SHARED_MEDIA_UPDATED_EVENT, handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [siswa.kelasId, siswa.nisn]);

  const handleSaveMediaSubmission = (sub: SharedMediaSubmission) => {
    SharedMediaAjarStorage.upsertSubmission(sub);
    refreshData();

    if (onUpdateRekapNilai && rekapNilai.length > 0 && sub.type !== "video") {
      const studentRekap = rekapNilai.find((r) => r.siswaNisn === siswa.nisn);
      if (studentRekap) {
        onUpdateRekapNilai({
          ...studentRekap,
          formatifKuis: Math.round((studentRekap.formatifKuis + sub.scorePG) / 2)
        });
      }
    }
  };

  const submissionMap = useMemo(() => {
    const map = new Map<string, SharedMediaSubmission>();
    mySubmissions.forEach((s) => map.set(s.sharedMediaId, s));
    return map;
  }, [mySubmissions]);

  const stats = useMemo(() => {
    const videos = sharedMediaList.filter((m) => m.type === "video");
    const games = sharedMediaList.filter((m) => m.type === "game");
    const cbtList = sharedMediaList.filter((m) => m.type === "lms");

    const total = sharedMediaList.length;
    const completed = sharedMediaList.filter((m) => submissionMap.has(m.id)).length;
    const pending = total - completed;

    const quizSubs = mySubmissions.filter(
      (s) => s.type !== "video" && sharedMediaList.some((m) => m.id === s.sharedMediaId)
    );
    const avgScore =
      quizSubs.length > 0
        ? Math.round(quizSubs.reduce((acc, s) => acc + (s.nilaiAkhirGuru ?? s.scorePG), 0) / quizSubs.length)
        : null;

    const cbtSubs = mySubmissions.filter(
      (s) => s.type === "lms" && cbtList.some((m) => m.id === s.sharedMediaId)
    );
    const avgCbtScore =
      cbtSubs.length > 0
        ? Math.round(cbtSubs.reduce((acc, s) => acc + (s.nilaiAkhirGuru ?? s.scorePG), 0) / cbtSubs.length)
        : null;

    return {
      total,
      completed,
      pending,
      avgScore,
      avgCbtScore,
      videoCount: videos.length,
      videoDone: videos.filter((m) => submissionMap.has(m.id)).length,
      videoPending: videos.filter((m) => !submissionMap.has(m.id)).length,
      gameCount: games.length,
      gamePending: games.filter((m) => !submissionMap.has(m.id)).length,
      lmsCount: cbtList.length,
      lmsDone: cbtList.filter((m) => submissionMap.has(m.id)).length,
      lmsPending: cbtList.filter((m) => !submissionMap.has(m.id)).length
    };
  }, [sharedMediaList, mySubmissions, submissionMap]);

  const handleSwitchScreen = (next: StudentMediaScreen) => {
    setActiveScreen(next);
    setStatusFilter("ALL");
    setSearchQuery("");
  };

  const filteredScreenItems = useMemo(() => {
    if (activeScreen !== "video" && activeScreen !== "lms") return [];
    const q = searchQuery.trim().toLowerCase();
    return sharedMediaList.filter((item) => {
      if (item.type !== activeScreen) return false;
      const isDone = submissionMap.has(item.id);
      if (statusFilter === "PENDING" && isDone) return false;
      if (statusFilter === "DONE" && !isDone) return false;
      if (q) {
        const matches =
          item.judul.toLowerCase().includes(q) ||
          item.materi.toLowerCase().includes(q) ||
          (item.instruksiGuru || "").toLowerCase().includes(q) ||
          (item.deskripsi || "").toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [sharedMediaList, activeScreen, statusFilter, searchQuery, submissionMap]);

  const legacySharedGames = useMemo(
    () => sharedMediaList.filter((item) => item.type === "game" && !item.paiGameId),
    [sharedMediaList]
  );

  const handleOpenPlayer = (media: SharedMediaAjarItem) => {
    if (media.paiGameId) {
      setActiveScreen("game");
      setAutoLaunchPaiGameId(media.paiGameId);
      return;
    }
    setActiveMediaToPlay(media);
    setIsPlayerOpen(true);
  };

  const handlePaiGameScoreSaved = (score: PaiGameScoreRecord) => {
    const linkedShared = sharedMediaList.find((m) => m.paiGameId === score.gameId);
    if (linkedShared) {
      SharedMediaAjarStorage.upsertSubmission({
        id: `sms-pg-${linkedShared.id}-${siswa.nisn}`,
        sharedMediaId: linkedShared.id,
        siswaNisn: siswa.nisn,
        siswaNama: siswa.nama,
        kelasId: siswa.kelasId,
        type: "game",
        scorePG: score.finalScore,
        correctCount: score.correctCount,
        totalPG: score.totalQuestions,
        submittedAt: score.submittedAt.replace("T", " ").substring(0, 16),
        status: "Selesai"
      });
      refreshData();
    }

    if (onUpdateRekapNilai && rekapNilai.length > 0) {
      const studentRekap = rekapNilai.find((r) => r.siswaNisn === siswa.nisn);
      if (studentRekap) {
        onUpdateRekapNilai({
          ...studentRekap,
          formatifKuis: Math.round((studentRekap.formatifKuis + score.finalScore) / 2)
        });
      }
    }
  };

  const renderMediaCard = (media: SharedMediaAjarItem) => {
    const sub = submissionMap.get(media.id);
    const totalSoal = media.soalList?.length || 0;
    const pgCount = media.soalList?.filter((s) => s.tipe === "pilihan_ganda").length || 0;
    const otherObjCount =
      media.soalList?.filter(
        (s) =>
          s.tipe === "pilihan_ganda_kompleks" ||
          s.tipe === "benar_salah" ||
          s.tipe === "menjodohkan" ||
          s.tipe === "isian_singkat"
      ).length || 0;
    const essayCount = media.soalList?.filter((s) => s.tipe === "essay").length || 0;
    const typeLabel =
      media.type === "video"
        ? "Video Pembelajaran"
        : media.type === "game"
        ? "Game Edukasi"
        : "Ujian CBT PAI";

    return (
      <article
        key={media.id}
        className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition"
      >
        <div className="space-y-3">
          {/* Quiet 1-line metadata kicker + explicit state label */}
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 text-slate-500 font-medium min-w-0 truncate">
              {media.type === "video" ? (
                <VideoIcon className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              ) : media.type === "game" ? (
                <Gamepad2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              ) : (
                <GraduationCap className="w-3.5 h-3.5 text-[#46178f] shrink-0" />
              )}
              <span className="truncate">{typeLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{media.materi}</span>
            </div>

            {sub ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {media.type === "video" ? "Selesai" : `Skor ${sub.nilaiAkhirGuru ?? sub.scorePG}`}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-700 font-semibold whitespace-nowrap shrink-0">
                <Clock className="w-3.5 h-3.5" />
                <span>Belum Dikerjakan</span>
              </span>
            )}
          </div>

          {/* Title & Instruction */}
          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900 leading-snug line-clamp-2">
              {media.judul}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
              {media.instruksiGuru || media.deskripsi}
            </p>
          </div>

          {/* Clean unboxed task details */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
            {media.type === "video" ? (
              <span>Durasi {media.videoData?.durasi || "08:00"}</span>
            ) : media.paiGameId ? (
              <span>{media.paiGameModes?.length || 6} Mode Game Interaktif AI</span>
            ) : media.type === "lms" && totalSoal > 0 ? (
              <span>
                {totalSoal} Soal CBT ({pgCount} PG
                {otherObjCount > 0 ? ` · ${otherObjCount} Variasi` : ""}
                {essayCount > 0 ? ` · ${essayCount} Esai` : ""})
              </span>
            ) : (
              <>
                {pgCount > 0 && <span>{pgCount} Pilihan Ganda</span>}
                {pgCount > 0 && essayCount > 0 && <span aria-hidden="true">·</span>}
                {essayCount > 0 && <span>{essayCount} Essay</span>}
              </>
            )}
            {media.deadline && (
              <>
                <span aria-hidden="true">·</span>
                <span>Batas {media.deadline.replace("T", " ")}</span>
              </>
            )}
          </div>

          {/* Submission Summary if already worked on */}
          {sub && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 space-y-1">
              <div className="flex items-center justify-between font-semibold text-slate-900">
                <span className="flex items-center gap-1.5">
                  {media.type === "video" ? (
                    <FileText className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Trophy className="w-3.5 h-3.5 text-amber-600" />
                  )}
                  <span>{sub.status}</span>
                </span>
                <span className="text-[11px] font-normal text-slate-500 tabular-nums">
                  {sub.submittedAt}
                </span>
              </div>
              {media.type !== "video" && sub.totalPG > 0 && (
                <p className="text-[11px] text-slate-600 tabular-nums">
                  Benar {sub.correctCount} dari {sub.totalPG} soal PG
                  {sub.essayAnswers && Object.keys(sub.essayAnswers).length > 0
                    ? ` · ${Object.keys(sub.essayAnswers).length} jawaban essay terkirim`
                    : ""}
                </p>
              )}
              {media.type === "video" && sub.catatanSiswa && (
                <p className="text-[11px] text-slate-600 line-clamp-2 italic">
                  Catatan: "{sub.catatanSiswa}"
                </p>
              )}
            </div>
          )}
        </div>

        {/* Action Button */}
        <button
          type="button"
          onClick={() => handleOpenPlayer(media)}
          className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
            sub
              ? "bg-emerald-700 hover:bg-emerald-600 text-white"
              : media.type === "video"
              ? "bg-sky-700 hover:bg-sky-600 text-white"
              : media.type === "game"
              ? "bg-[#0B1B3B] hover:bg-[#0284C7] text-white"
              : "bg-[#46178f] hover:bg-[#381273] text-white"
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>
            {sub
              ? media.type === "video"
                ? "Tonton Ulang & Edit Catatan"
                : media.type === "lms"
                ? "Lihat Hasil / Kerjakan Ulang CBT"
                : media.paiGameId
                ? "Mainkan Ulang PAI Smart Game"
                : "Lihat Hasil / Kerjakan Ulang"
              : media.type === "video"
              ? "Putar Video & Kirim Catatan"
              : media.paiGameId
              ? "Mainkan PAI Smart Game"
              : media.type === "game"
              ? "Mainkan Game Kuis"
              : "Kerjakan Ujian CBT"}
          </span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* ========================================================= */}
      {/* LAYAR 0: MENU UTAMA / HUB PORTAL MEDIA AJAR SISWA         */}
      {/* ========================================================= */}
      {activeScreen === "OVERVIEW" && (
        <div className="space-y-6 animate-fadeIn">
          {/* Header Banner */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-800 text-amber-300 flex items-center justify-center shrink-0">
                <MonitorPlay className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-medium">
                  <span className="text-emerald-800 font-semibold">Kelas {siswa.kelasId}</span>
                  <span aria-hidden="true">·</span>
                  <span>{siswa.nama}</span>
                  <span aria-hidden="true">·</span>
                  <span>Portal Belajar PAI</span>
                </div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Media Ajar &amp; Tugas Interaktif
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
                  Pilih salah satu layar di bawah untuk membuka Video Materi, Arena Game Edukasi PAI, atau Ruang Ujian CBT secara terfokus.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
              <div className="px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="block text-[11px] font-medium text-slate-500">Total Tugas</span>
                <strong className="text-lg font-bold text-slate-900 tabular-nums">{stats.total}</strong>
              </div>
              <div className="px-4 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80">
                <span className="block text-[11px] font-medium text-amber-800">Belum Selesai</span>
                <strong className="text-lg font-bold text-amber-900 tabular-nums">{stats.pending}</strong>
              </div>
              <div className="px-4 py-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
                <span className="block text-[11px] font-medium text-emerald-800">Sudah Selesai</span>
                <strong className="text-lg font-bold text-emerald-900 tabular-nums">{stats.completed}</strong>
              </div>
              <div className="px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="block text-[11px] font-medium text-slate-500">Rata-rata Skor</span>
                <strong className="text-lg font-bold text-slate-900 tabular-nums">
                  {stats.avgScore !== null ? stats.avgScore : "—"}
                </strong>
              </div>
            </div>
          </div>

          {/* 3 Dedicated Student Launch Portals */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Portal 1: Video Materi */}
            <div
              onClick={() => handleSwitchScreen("video")}
              className="p-6 rounded-3xl bg-white border border-slate-200 hover:border-sky-400 hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col justify-between group"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <VideoIcon className="w-6 h-6" />
                  </div>
                  <div className="text-right text-xs text-slate-500 font-medium tabular-nums">
                    <span className="block font-bold text-slate-900">{stats.videoCount} Video</span>
                    <span className={stats.videoPending > 0 ? "text-amber-700 font-semibold" : "text-emerald-700"}>
                      {stats.videoPending > 0 ? `${stats.videoPending} belum ditonton` : `${stats.videoDone} selesai`}
                    </span>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-sky-700">Layar Khusus Multimedia</div>
                  <h2 className="font-display text-lg font-bold text-slate-900 group-hover:text-sky-700 transition-colors">
                    Video Pembelajaran
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Putar video materi PAI dari guru, baca naskah &amp; dalil ayat, lalu kirim ringkasan catatan belajar Anda.
                  </p>
                </div>
              </div>
              <div className="pt-4 mt-5 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-sky-700">Buka Layar Video</span>
                <span className="w-8 h-8 rounded-full bg-sky-50 group-hover:bg-sky-600 group-hover:text-white text-sky-700 flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </div>

            {/* Portal 2: PAI Smart Game */}
            <div
              onClick={() => handleSwitchScreen("game")}
              className="p-6 rounded-3xl bg-white border border-slate-200 hover:border-[#0284C7] hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col justify-between group"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#0B1B3B] text-amber-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Gamepad2 className="w-6 h-6" />
                  </div>
                  <div className="text-right text-xs text-slate-500 font-medium tabular-nums">
                    <span className="block font-bold text-slate-900">6 Mode Game</span>
                    <span className={stats.gamePending > 0 ? "text-amber-700 font-semibold" : "text-slate-500"}>
                      {stats.gameCount > 0 ? `${stats.gameCount} tugas game guru` : "Arena interaktif"}
                    </span>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-emerald-700">Layar Khusus Gamifikasi</div>
                  <h2 className="font-display text-lg font-bold text-slate-900 group-hover:text-[#0284C7] transition-colors">
                    PAI Smart Game
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Mainkan game Quiz Challenge, TTS, Memory Card, Drag &amp; Drop, Adventure, hingga Wheel of Islam berhadiah skor.
                  </p>
                </div>
              </div>
              <div className="pt-4 mt-5 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-[#0B1B3B]">Buka Layar Game</span>
                <span className="w-8 h-8 rounded-full bg-slate-100 group-hover:bg-[#0B1B3B] group-hover:text-amber-300 text-[#0B1B3B] flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </div>

            {/* Portal 3: Ujian CBT PAI */}
            <div
              onClick={() => handleSwitchScreen("lms")}
              className="p-6 rounded-3xl bg-white border border-slate-200 hover:border-[#8854c0] hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col justify-between group"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#46178f] text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <div className="text-right text-xs text-slate-500 font-medium tabular-nums">
                    <span className="block font-bold text-slate-900">{stats.lmsCount} Paket CBT</span>
                    <span className={stats.lmsPending > 0 ? "text-amber-700 font-semibold" : "text-emerald-700"}>
                      {stats.lmsPending > 0 ? `${stats.lmsPending} belum dikerjakan` : `${stats.lmsDone} selesai`}
                    </span>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#46178f]">Layar Khusus Evaluasi</div>
                  <h2 className="font-display text-lg font-bold text-slate-900 group-hover:text-[#46178f] transition-colors">
                    Ujian CBT PAI
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Masuk ruang ujian CBT resmi untuk mengerjakan soal Pilihan Ganda, PG Kompleks, Benar/Salah, Menjodohkan, Isian Singkat, dan Esai.
                  </p>
                </div>
              </div>
              <div className="pt-4 mt-5 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-[#46178f]">Buka Layar CBT</span>
                <span className="w-8 h-8 rounded-full bg-purple-50 group-hover:bg-[#46178f] group-hover:text-white text-[#46178f] flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </div>
          </div>

          {/* Tugas Pending Cepat (Jika Ada) */}
          {sharedMediaList.some((m) => !submissionMap.has(m.id)) && (
            <div className="p-5 rounded-3xl bg-white border border-slate-200 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Menunggu Dikerjakan
                  </h3>
                  <p className="text-xs text-slate-500">
                    Tugas terbaru yang dibagikan guru untuk Kelas {siswa.kelasId}.
                  </p>
                </div>
                <span className="text-xs font-semibold text-amber-700 tabular-nums">
                  {stats.pending} belum selesai
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {sharedMediaList
                  .filter((m) => !submissionMap.has(m.id))
                  .slice(0, 3)
                  .map(renderMediaCard)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TOP BAR LAYAR KHUSUS SISWA                                */}
      {/* ========================================================= */}
      {activeScreen !== "OVERVIEW" && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => handleSwitchScreen("OVERVIEW")}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Menu Media Ajar</span>
            </button>

            <div className="h-6 w-px bg-slate-200 hidden sm:block shrink-0" />

            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                {activeScreen === "video"
                  ? "Layar Khusus Video Pembelajaran"
                  : activeScreen === "game"
                  ? "Layar Khusus PAI Smart Game"
                  : "Layar Khusus Ujian CBT PAI"}
              </h1>
              <div className="text-xs text-slate-500 truncate flex items-center gap-2">
                <span>Kelas {siswa.kelasId}</span>
                <span aria-hidden="true">·</span>
                <span>{siswa.nama}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80 overflow-x-auto self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => handleSwitchScreen("video")}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                activeScreen === "video"
                  ? "bg-sky-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
              }`}
            >
              <VideoIcon className="w-3.5 h-3.5" />
              <span>Video Materi</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchScreen("game")}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                activeScreen === "game"
                  ? "bg-[#0B1B3B] text-amber-300 shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>PAI Smart Game</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchScreen("lms")}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                activeScreen === "lms"
                  ? "bg-[#46178f] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Ujian CBT</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* LAYAR KHUSUS 1: VIDEO PEMBELAJARAN SISWA                  */}
      {/* ========================================================= */}
      {activeScreen === "video" && (
        <div className="space-y-5 animate-fadeIn">
          <div className="p-5 rounded-3xl bg-gradient-to-r from-sky-900 via-sky-800 to-slate-900 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-sky-200">
                Ruang Tonton &amp; Catatan Siswa · Kelas {siswa.kelasId}
              </div>
              <h2 className="font-display text-xl font-bold text-white">
                Koleksi Video Pembelajaran PAI
              </h2>
              <p className="text-xs text-sky-100/90 max-w-xl">
                Tonton video materi pembelajaran dari guru PAI, pelajari dalil ayatnya, lalu kirimkan catatan ringkasan agar tercatat selesai.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2.5 shrink-0">
              <div className="px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/15 text-center">
                <span className="block text-[11px] text-sky-200">Total Video</span>
                <strong className="text-base font-bold text-white tabular-nums">{stats.videoCount}</strong>
              </div>
              <div className="px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/15 text-center">
                <span className="block text-[11px] text-amber-200">Belum</span>
                <strong className="text-base font-bold text-amber-300 tabular-nums">{stats.videoPending}</strong>
              </div>
              <div className="px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/15 text-center">
                <span className="block text-[11px] text-emerald-200">Selesai</span>
                <strong className="text-base font-bold text-emerald-300 tabular-nums">{stats.videoDone}</strong>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
              {(
                [
                  { id: "ALL", label: "Semua Video" },
                  { id: "PENDING", label: "Belum Ditonton" },
                  { id: "DONE", label: "Sudah Selesai" }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === tab.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul video atau materi..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/30 focus:border-sky-600"
              />
            </div>
          </div>

          {filteredScreenItems.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-10 text-center space-y-2.5">
              <VideoIcon className="w-9 h-9 text-slate-400 mx-auto" />
              <h3 className="font-display text-base font-bold text-slate-900">
                {stats.videoCount === 0
                  ? `Belum ada Video Pembelajaran untuk Kelas ${siswa.kelasId}`
                  : "Tidak ada video yang sesuai dengan filter"}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {stats.videoCount === 0
                  ? "Video pembelajaran yang dibagikan oleh Guru PAI akan langsung muncul di layar ini."
                  : "Ubah filter status atau kata kunci pencarian untuk melihat video lainnya."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredScreenItems.map(renderMediaCard)}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* LAYAR KHUSUS 2: PAI SMART GAME SISWA                       */}
      {/* ========================================================= */}
      {activeScreen === "game" && (
        <div className="space-y-5 animate-fadeIn">
          <PaiSmartGameSiswaPortal
            siswa={siswa}
            autoLaunchGameId={autoLaunchPaiGameId}
            onAutoLaunchHandled={() => setAutoLaunchPaiGameId(null)}
            onScoreSaved={(score) => handlePaiGameScoreSaved(score)}
          />

          {legacySharedGames.length > 0 && (
            <div className="p-5 rounded-3xl bg-white border border-slate-200 space-y-4">
              <div className="pb-2 border-b border-slate-100">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Game Kuis Tambahan dari Guru
                </h3>
                <p className="text-xs text-slate-500">
                  Latihan kuis cepat tambahan yang dibagikan untuk Kelas {siswa.kelasId}.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {legacySharedGames.map(renderMediaCard)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* LAYAR KHUSUS 3: UJIAN CBT PAI SISWA                       */}
      {/* ========================================================= */}
      {activeScreen === "lms" && (
        <div className="space-y-5 animate-fadeIn">
          <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-[#240b47] via-[#3d167a] to-[#1a0736] text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-amber-300">
                Ruang Evaluasi Berbasis Komputer · Kelas {siswa.kelasId}
              </div>
              <h2 className="font-display text-xl font-bold text-white">
                Ruang Ujian CBT PAI Online
              </h2>
              <p className="text-xs text-purple-100/90 max-w-xl">
                Kerjakan seluruh butir soal CBT (Pilihan Ganda, PG Kompleks, Benar/Salah, Menjodohkan, Isian Singkat, &amp; Esai) sesuai antarmuka resmi CBT sekolah.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2.5 shrink-0">
              <div className="px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/15 text-center">
                <span className="block text-[11px] text-purple-200">Paket CBT</span>
                <strong className="text-base font-bold text-white tabular-nums">{stats.lmsCount}</strong>
              </div>
              <div className="px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/15 text-center">
                <span className="block text-[11px] text-amber-200">Belum</span>
                <strong className="text-base font-bold text-amber-300 tabular-nums">{stats.lmsPending}</strong>
              </div>
              <div className="px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/15 text-center">
                <span className="block text-[11px] text-emerald-200">Rerata CBT</span>
                <strong className="text-base font-bold text-emerald-300 tabular-nums">
                  {stats.avgCbtScore !== null ? stats.avgCbtScore : "—"}
                </strong>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
              {(
                [
                  { id: "ALL", label: "Semua Ujian CBT" },
                  { id: "PENDING", label: "Belum Dikerjakan" },
                  { id: "DONE", label: "Sudah Selesai" }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === tab.id
                      ? "bg-white text-[#46178f] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari paket ujian CBT atau materi..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#46178f]/30 focus:border-[#46178f]"
              />
            </div>
          </div>

          {filteredScreenItems.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-10 text-center space-y-2.5">
              <GraduationCap className="w-9 h-9 text-slate-400 mx-auto" />
              <h3 className="font-display text-base font-bold text-slate-900">
                {stats.lmsCount === 0
                  ? `Belum ada Ujian CBT yang dibagikan untuk Kelas ${siswa.kelasId}`
                  : "Tidak ada Ujian CBT yang sesuai dengan filter"}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {stats.lmsCount === 0
                  ? "Paket ujian CBT yang diterbitkan Guru PAI untuk kelas Anda akan otomatis tampil di layar ini."
                  : "Ubah filter status atau kata kunci pencarian untuk melihat paket ujian CBT lainnya."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredScreenItems.map(renderMediaCard)}
            </div>
          )}
        </div>
      )}

      {/* Interactive Player Modal */}
      <SharedMediaPlayerModal
        isOpen={isPlayerOpen}
        onClose={() => setIsPlayerOpen(false)}
        item={activeMediaToPlay}
        siswa={siswa}
        schoolName={schoolName}
        existingSubmission={
          activeMediaToPlay
            ? mySubmissions.find((s) => s.sharedMediaId === activeMediaToPlay.id) || null
            : null
        }
        onSaveSubmission={handleSaveMediaSubmission}
      />
    </div>
  );
}
