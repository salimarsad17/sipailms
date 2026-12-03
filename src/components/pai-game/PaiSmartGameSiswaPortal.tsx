/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from "react";
import {
  Award,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Gamepad2,
  Loader2,
  Medal,
  Play,
  Sparkles,
  Star,
  Trophy
} from "lucide-react";
import { Siswa } from "../../types";
import {
  PaiGameRecord,
  PaiGameScoreRecord,
  PaiGameType,
  PAI_GAME_TYPE_META,
  PlayerLevelName
} from "../../types/paiGame";
import { PAI_GAME_ASSETS, getPaiGameCardImage } from "./paiGameAssets";
import PaiGameArena from "./PaiGameArena";
import { safeFetchJson } from "../../utils/safeFetchJson";
import { PaiGameOfflineStore } from "../../services/paiGameOfflineStore";

interface PaiSmartGameSiswaPortalProps {
  siswa: Siswa;
  onScoreSaved?: (score: PaiGameScoreRecord, cumulativePoints: number) => void;
  autoLaunchGameId?: string | null;
  onAutoLaunchHandled?: () => void;
}

type SiswaTab = "tersedia" | "riwayat" | "peringkat";

interface LeaderboardEntry {
  studentIdentifier: string;
  studentName: string;
  className: string;
  totalPoints: number;
  playerLevel: PlayerLevelName;
  gamesPlayed: number;
  averageScore: number;
  emasCount: number;
  perakCount: number;
  perungguCount: number;
  badges: string[];
}

function computeLocalLevel(points: number): PlayerLevelName {
  if (points >= 1500) return "Ahli";
  if (points >= 700) return "Mahir";
  if (points >= 250) return "Menengah";
  return "Pemula";
}

export default function PaiSmartGameSiswaPortal({
  siswa,
  onScoreSaved,
  autoLaunchGameId,
  onAutoLaunchHandled
}: PaiSmartGameSiswaPortalProps) {
  const [activeTab, setActiveTab] = useState<SiswaTab>("tersedia");
  const [availableGames, setAvailableGames] = useState<PaiGameRecord[]>([]);
  const [myScores, setMyScores] = useState<PaiGameScoreRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const [playingSession, setPlayingSession] = useState<{
    game: PaiGameRecord;
    mode: PaiGameType;
  } | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setAvailableGames(PaiGameOfflineStore.getGames("siswa", siswa.kelasId));
        const offlineRes = PaiGameOfflineStore.getResults(siswa.nisn);
        setMyScores(offlineRes.scores);
        setLeaderboard(offlineRes.leaderboard);
        return;
      }

      const [gamesRes, resultsRes] = await Promise.all([
        safeFetchJson<{ success: boolean; games: PaiGameRecord[] }>(
          `/api/pai-game/games?role=siswa&kelas=${encodeURIComponent(siswa.kelasId)}`
        ),
        safeFetchJson<{ success: boolean; scores: PaiGameScoreRecord[]; leaderboard: LeaderboardEntry[] }>(
          `/api/pai-game/results?studentIdentifier=${encodeURIComponent(siswa.nisn)}`
        )
      ]);
      if (gamesRes.data?.success && Array.isArray(gamesRes.data.games)) {
        const offlineMatched = PaiGameOfflineStore.getGames("siswa", siswa.kelasId).filter(
          (og) => og.id.startsWith("paigame-offline-") && !gamesRes.data.games.some((sg) => sg.id === og.id)
        );
        setAvailableGames([...offlineMatched, ...gamesRes.data.games]);
      }
      if (resultsRes.data?.success) {
        const srvScores = Array.isArray(resultsRes.data.scores) ? resultsRes.data.scores : [];
        PaiGameOfflineStore.syncScoresFromServer(srvScores);
        const merged = PaiGameOfflineStore.getResults(siswa.nisn);
        setMyScores(merged.scores);
        setLeaderboard(merged.leaderboard);
      }
    } catch (err) {
      console.warn("Loading siswa PAI Smart Game portal from offline cache:", err);
      setAvailableGames(PaiGameOfflineStore.getGames("siswa", siswa.kelasId));
      const offlineRes = PaiGameOfflineStore.getResults(siswa.nisn);
      setMyScores(offlineRes.scores);
      setLeaderboard(offlineRes.leaderboard);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const handleOnline = () => loadData();
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [siswa.kelasId, siswa.nisn]);

  const handleLaunchGame = async (gameId: string, mode?: PaiGameType) => {
    setLaunchingId(gameId);
    try {
      const localGame =
        PaiGameOfflineStore.getGameById(gameId) || availableGames.find((g) => g.id === gameId);

      if (typeof navigator !== "undefined" && navigator.onLine !== false) {
        try {
          const { data } = await safeFetchJson<{ success: boolean; game?: PaiGameRecord }>(
            `/api/pai-game/play/${encodeURIComponent(gameId)}`
          );
          if (data?.success && data.game) {
            const g = data.game;
            PaiGameOfflineStore.saveGame(g);
            setPlayingSession({
              game: g,
              mode: mode && g.availableModes.includes(mode) ? mode : g.availableModes[0]
            });
            return;
          }
        } catch {
          // fallback to localGame below
        }
      }

      if (localGame) {
        setPlayingSession({
          game: localGame,
          mode: mode && localGame.availableModes.includes(mode) ? mode : localGame.availableModes[0]
        });
      }
    } finally {
      setLaunchingId(null);
    }
  };

  useEffect(() => {
    if (autoLaunchGameId) {
      handleLaunchGame(autoLaunchGameId).then(() => {
        if (onAutoLaunchHandled) onAutoLaunchHandled();
      });
    }
  }, [autoLaunchGameId]);

  const studentSummary = useMemo(() => {
    const totalPoints = myScores.reduce((acc, s) => acc + s.totalPoints, 0);
    const emasCount = myScores.filter((s) => s.starTier === "emas").length;
    const perakCount = myScores.filter((s) => s.starTier === "perak").length;
    const perungguCount = myScores.filter((s) => s.starTier === "perunggu").length;
    const badges = Array.from(new Set(myScores.flatMap((s) => s.badgesEarned)));
    const avg =
      myScores.length > 0
        ? Math.round(myScores.reduce((acc, s) => acc + s.finalScore, 0) / myScores.length)
        : 0;
    return {
      totalPoints,
      level: computeLocalLevel(totalPoints),
      emasCount,
      perakCount,
      perungguCount,
      badges,
      avg
    };
  }, [myScores]);

  if (playingSession) {
    return (
      <PaiGameArena
        game={playingSession.game}
        initialMode={playingSession.mode}
        playerName={siswa.nama}
        playerIdentifier={siswa.nisn}
        playerClass={siswa.kelasId}
        isPreview={false}
        onExit={() => {
          setPlayingSession(null);
          loadData();
        }}
        onScoreSaved={(score, cumulative) => {
          loadData();
          if (onScoreSaved) onScoreSaved(score, cumulative);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Futuristic Navy & Gold Student Portal Header */}
      <div className="rounded-3xl bg-gradient-to-r from-[#0B1B3B] via-[#0F2752] to-[#0284C7] text-white overflow-hidden shadow-xl border border-sky-400/25">
        <div className="grid grid-cols-1 md:grid-cols-12 items-center">
          <div className="md:col-span-8 p-6 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-amber-300">
              <Sparkles className="w-4 h-4" />
              <span>PAI SMART GAME GENERATOR · PORTAL SISWA</span>
            </div>
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                "Belajar, Bermain, Berprestasi dengan Game Islami"
              </h2>
              <p className="text-xs sm:text-sm text-sky-100 mt-1">
                {siswa.nama} · Kelas {siswa.kelasId} · Level{" "}
                <strong className="text-amber-300">{studentSummary.level}</strong>
              </p>
            </div>

            {/* Gamification Stats Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-2xl bg-white/10 border border-white/15">
                <span className="text-[11px] text-sky-200 block">Total Poin</span>
                <strong className="font-display text-lg font-extrabold text-amber-300 tabular-nums">
                  {studentSummary.totalPoints}
                </strong>
              </div>
              <div className="p-3 rounded-2xl bg-white/10 border border-white/15">
                <span className="text-[11px] text-sky-200 block">Rata-rata Skor</span>
                <strong className="font-display text-lg font-extrabold text-white tabular-nums">
                  {studentSummary.avg}
                </strong>
              </div>
              <div className="p-3 rounded-2xl bg-white/10 border border-white/15 col-span-2">
                <span className="text-[11px] text-sky-200 block mb-1">Koleksi Bintang</span>
                <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
                  <span className="text-amber-300">★ Emas {studentSummary.emasCount}</span>
                  <span className="text-slate-200">★ Perak {studentSummary.perakCount}</span>
                  <span className="text-orange-300">★ Perunggu {studentSummary.perungguCount}</span>
                </div>
              </div>
            </div>

            {studentSummary.badges.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {studentSummary.badges.map((b) => (
                  <span
                    key={b}
                    className="px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-300/40 text-amber-200 font-bold flex items-center gap-1"
                  >
                    <Medal className="w-3 h-3" />
                    <span>{b}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="md:col-span-4 h-48 md:h-full relative">
            <img
              src={PAI_GAME_ASSETS.heroStudents}
              alt="Siswa Muslim dan Muslimah SMP"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-l from-transparent to-[#0F2752]/85 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 rounded-2xl w-fit">
        <button
          type="button"
          onClick={() => setActiveTab("tersedia")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === "tersedia"
              ? "bg-[#0B1B3B] text-white shadow-xs"
              : "text-slate-600 hover:text-[#0B1B3B]"
          }`}
        >
          Game Tersedia ({availableGames.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("riwayat")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === "riwayat"
              ? "bg-[#0B1B3B] text-white shadow-xs"
              : "text-slate-600 hover:text-[#0B1B3B]"
          }`}
        >
          Riwayat & Nilai ({myScores.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("peringkat")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
            activeTab === "peringkat"
              ? "bg-[#0B1B3B] text-white shadow-xs"
              : "text-slate-600 hover:text-[#0B1B3B]"
          }`}
        >
          Papan Peringkat ({leaderboard.length})
        </button>
      </div>

      {loading ? (
        <div className="p-10 rounded-3xl bg-white border border-slate-200 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
          <span>Memuat daftar PAI Smart Game untuk kelas Anda...</span>
        </div>
      ) : (
        <>
          {/* TAB 1: AVAILABLE GAMES */}
          {activeTab === "tersedia" && (
            <>
              {availableGames.length === 0 ? (
                <div className="p-10 rounded-3xl bg-white border border-dashed border-slate-300 text-center space-y-2.5">
                  <Gamepad2 className="w-10 h-10 text-slate-400 mx-auto" />
                  <h3 className="font-display text-base font-bold text-[#0B1B3B]">
                    Belum Ada PAI Smart Game yang Diterbitkan untuk Kelas {siswa.kelasId}
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Saat Guru PAI membuat dan menerbitkan game melalui PAI Smart Game Generator, kartu permainan akan muncul di sini.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {availableGames.map((g) => (
                    <div
                      key={g.id}
                      className="rounded-3xl bg-white border border-slate-200 shadow-xs overflow-hidden flex flex-col justify-between hover:border-[#0284C7] transition"
                    >
                      <div>
                        <div className="relative h-36 bg-[#0B1B3B]">
                          <img
                            src={getPaiGameCardImage(g.availableModes[0] || "quiz_challenge")}
                            alt={g.judulGame}
                            className="w-full h-full object-cover opacity-85"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B3B] via-[#0B1B3B]/35 to-transparent p-4 flex flex-col justify-between">
                            <div className="flex items-center justify-between text-[11px] font-bold text-amber-300">
                              <span>Kelas {g.kelas} · {g.tingkatKesulitan}</span>
                              <span className="flex items-center gap-1 text-sky-200">
                                <Clock className="w-3.5 h-3.5" />
                                <span>{g.durasiMenit} Menit</span>
                              </span>
                            </div>
                            <h3 className="font-display text-base font-extrabold text-white line-clamp-2">
                              {g.judulGame}
                            </h3>
                          </div>
                        </div>

                        <div className="p-5 space-y-3">
                          <div className="text-xs font-semibold text-[#0284C7]">
                            {g.judulMateri} — {g.subMateri}
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                            {g.ringkasanMateri}
                          </p>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>Berlaku s.d. {g.endDate.slice(0, 10)}</span>
                          </div>

                          <div className="space-y-1.5 pt-1">
                            <span className="text-[11px] font-bold text-[#0B1B3B] block">
                              Pilih Mode Permainan:
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {g.availableModes.map((mode) => (
                                <button
                                  key={mode}
                                  type="button"
                                  disabled={launchingId === g.id}
                                  onClick={() => handleLaunchGame(g.id, mode)}
                                  className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-[#0B1B3B] text-[#0B1B3B] hover:text-white border border-sky-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>{PAI_GAME_TYPE_META[mode].shortLabel}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* TAB 2: SCORE HISTORY & EXPANDABLE PEMBAHASAN */}
          {activeTab === "riwayat" && (
            <div className="space-y-3">
              {myScores.length === 0 ? (
                <div className="p-8 rounded-3xl bg-white border border-slate-200 text-center text-xs text-slate-500">
                  Kamu belum memiliki riwayat permainan PAI Smart Game. Ayo mainkan game pertama kamu!
                </div>
              ) : (
                myScores.map((s) => {
                  const isOpen = expandedHistoryId === s.id;
                  return (
                    <div
                      key={s.id}
                      className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <strong className="text-[#0B1B3B] font-extrabold">{s.gameTitle}</strong>
                            <span className="text-[#0284C7] font-bold">
                              {PAI_GAME_TYPE_META[s.gameMode]?.label || s.gameMode}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Benar {s.correctCount}/{s.totalQuestions} · Poin +{s.totalPoints} · Bintang{" "}
                            {s.starTier.toUpperCase()} · {s.submittedAt.slice(0, 16).replace("T", " ")}
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="px-3.5 py-1.5 rounded-xl bg-[#0B1B3B] text-amber-300 font-extrabold text-sm tabular-nums">
                            Nilai {s.finalScore}
                          </div>
                          <button
                            type="button"
                            onClick={() => setExpandedHistoryId(isOpen ? null : s.id)}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0B1B3B] flex items-center gap-1 cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5 text-[#0284C7]" />
                            <span>Pembahasan</span>
                            {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      {isOpen && s.reviews?.length > 0 && (
                        <div className="pt-3 border-t border-slate-100 space-y-2">
                          {s.reviews.map((rev, idx) => (
                            <div
                              key={rev.questionKey + idx}
                              className={`p-3 rounded-xl border text-xs space-y-1 ${
                                rev.isCorrect
                                  ? "bg-emerald-50/60 border-emerald-200"
                                  : "bg-rose-50/60 border-rose-200"
                              }`}
                            >
                              <p className="font-bold text-[#0B1B3B]">
                                {idx + 1}. {rev.prompt}
                              </p>
                              <p className="text-slate-600">
                                Jawaban: <strong>{rev.userAnswerLabel}</strong> · Kunci:{" "}
                                <strong>{rev.correctAnswerLabel}</strong>
                              </p>
                              <p className="text-slate-700">{rev.explanation}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 3: LEADERBOARD */}
          {activeTab === "peringkat" && (
            <div className="rounded-3xl bg-white border border-slate-200 p-6 space-y-4">
              <h3 className="font-display text-base font-extrabold text-[#0B1B3B] flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                <span>Papan Peringkat Juara PAI Smart Game</span>
              </h3>
              {leaderboard.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada data peringkat pemain.</p>
              ) : (
                <div className="space-y-2.5">
                  {leaderboard.map((row, idx) => {
                    const isMe = row.studentIdentifier === siswa.nisn;
                    return (
                      <div
                        key={row.studentIdentifier}
                        className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                          isMe
                            ? "bg-sky-50 border-[#0284C7] ring-1 ring-[#0284C7]/30"
                            : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-xl font-extrabold text-xs flex items-center justify-center shrink-0 ${
                              idx === 0
                                ? "bg-amber-400 text-[#0B1B3B]"
                                : idx === 1
                                ? "bg-slate-300 text-slate-900"
                                : idx === 2
                                ? "bg-orange-300 text-orange-950"
                                : "bg-white border border-slate-300 text-slate-700"
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <strong className="text-xs sm:text-sm font-bold text-[#0B1B3B] block truncate">
                              {row.studentName} {isMe ? "(Kamu)" : ""}
                            </strong>
                            <span className="text-[11px] text-slate-500">
                              {row.className} · Level {row.playerLevel} · {row.gamesPlayed} Game · Rata-rata {row.averageScore}
                            </span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <strong className="text-sm font-extrabold text-[#0284C7] tabular-nums">
                            {row.totalPoints} Poin
                          </strong>
                          <span className="text-[11px] text-amber-600 block">
                            ★ {row.emasCount} Emas
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
