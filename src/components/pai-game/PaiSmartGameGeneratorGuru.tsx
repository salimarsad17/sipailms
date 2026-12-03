/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from "react";
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Compass,
  Database,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Gamepad2,
  Grid3X3,
  LayoutDashboard,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Users,
  Wand2,
  X,
  XCircle
} from "lucide-react";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { Kelas } from "../../types";
import {
  PaiDifficultyLevel,
  PaiFaseLevel,
  PaiGameGeneratorInput,
  PaiGameModeSelection,
  PaiGameRecord,
  PaiGameScoreRecord,
  PaiGameType,
  PaiKelasLevel,
  PaiSemesterLevel,
  PAI_GAME_TYPE_META
} from "../../types/paiGame";
import { SharedMediaAjarStorage } from "../../services/sharedMediaAjarStorage";
import { supabase } from "../../lib/supabase";
import { PAI_GAME_ASSETS, getPaiGameCardImage } from "./paiGameAssets";
import PaiGameArena from "./PaiGameArena";
import { safeFetchJson } from "../../utils/safeFetchJson";
import { PaiGameOfflineStore, generateOfflinePaiGame } from "../../services/paiGameOfflineStore";

interface PaiSmartGameGeneratorGuruProps {
  guruNama: string;
  namaSekolah: string;
  classes: Kelas[];
  onGamesChanged?: () => void;
}

type GuruNavTab = "dashboard" | "generator" | "kelola" | "hasil" | "supabase";

interface LeaderboardRow {
  studentIdentifier: string;
  studentName: string;
  className: string;
  totalPoints: number;
  playerLevel: string;
  gamesPlayed: number;
  averageScore: number;
  emasCount: number;
  perakCount: number;
  perungguCount: number;
  badges: string[];
}

const DEFAULT_FORM: PaiGameGeneratorInput = {
  mataPelajaran: "Pendidikan Agama Islam",
  kelas: "VII",
  fase: "D",
  semester: "Ganjil",
  judulMateri: "Meneladani Nama dan Sifat Allah (Asmaul Husna)",
  subMateri: "Al-'Alim, Al-Khabir, As-Sami', dan Al-Bashir dalam Kehidupan Sehari-hari",
  tujuanPembelajaran:
    "Peserta didik mampu memahami makna Asmaul Husna Al-'Alim, Al-Khabir, As-Sami', dan Al-Bashir serta membiasakan perilaku jujur dan mawas diri.",
  tingkatKesulitan: "Sedang",
  jumlahSoal: 5,
  durasiMenit: 10,
  jenisGame: "all"
};

const GAME_ICONS: Record<PaiGameType, React.ReactNode> = {
  quiz_challenge: <Trophy className="w-5 h-5" />,
  crossword: <Grid3X3 className="w-5 h-5" />,
  memory_card: <Layers className="w-5 h-5" />,
  drag_drop: <Compass className="w-5 h-5" />,
  islamic_adventure: <Star className="w-5 h-5" />,
  wheel_of_islam: <RefreshCw className="w-5 h-5" />
};

export default function PaiSmartGameGeneratorGuru({
  guruNama,
  namaSekolah,
  classes,
  onGamesChanged
}: PaiSmartGameGeneratorGuruProps) {
  const [activeTab, setActiveTab] = useState<GuruNavTab>("dashboard");
  const [form, setForm] = useState<PaiGameGeneratorInput>(DEFAULT_FORM);

  // Saved library + leaderboard state
  const [games, setGames] = useState<PaiGameRecord[]>([]);
  const [scores, setScores] = useState<PaiGameScoreRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // AI Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [draftGame, setDraftGame] = useState<PaiGameRecord | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Preview / Play Arena
  const [previewingGame, setPreviewingGame] = useState<{
    game: PaiGameRecord;
    mode?: PaiGameType;
    isPreview: boolean;
  } | null>(null);

  // Publish & Edit Modals
  const [publishModalGame, setPublishModalGame] = useState<PaiGameRecord | null>(null);
  const [publishTargets, setPublishTargets] = useState<string[]>(["SEMUA"]);
  const [publishStart, setPublishStart] = useState<string>(new Date().toISOString().slice(0, 16));
  const [publishEnd, setPublishEnd] = useState<string>(
    new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16)
  );

  const [editModalGame, setEditModalGame] = useState<PaiGameRecord | null>(null);
  const [filterResultGameId, setFilterResultGameId] = useState<string>("ALL");

  // Optional Supabase Auth state
  const [sbEmail, setSbEmail] = useState("");
  const [sbPassword, setSbPassword] = useState("");
  const [sbUserEmail, setSbUserEmail] = useState<string | null>(null);
  const [sbAuthStatus, setSbAuthStatus] = useState<string | null>(null);
  const [sbAuthLoading, setSbAuthLoading] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const fetchLibraryAndResults = async () => {
    setLoadingData(true);
    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        const offlineGames = PaiGameOfflineStore.getGames("guru");
        const offlineResults = PaiGameOfflineStore.getResults();
        setGames(offlineGames);
        setScores(offlineResults.scores);
        setLeaderboard(offlineResults.leaderboard);
        return;
      }

      const [gamesRes, resultsRes] = await Promise.all([
        safeFetchJson<{ success: boolean; games: PaiGameRecord[] }>("/api/pai-game/games?role=guru"),
        safeFetchJson<{ success: boolean; scores: PaiGameScoreRecord[]; leaderboard: LeaderboardRow[] }>(
          "/api/pai-game/results"
        )
      ]);
      if (gamesRes.data?.success && Array.isArray(gamesRes.data.games)) {
        PaiGameOfflineStore.syncGamesFromServer(gamesRes.data.games);
        setGames(PaiGameOfflineStore.getGames("guru"));
      }
      if (resultsRes.data?.success) {
        const srvScores = Array.isArray(resultsRes.data.scores) ? resultsRes.data.scores : [];
        PaiGameOfflineStore.syncScoresFromServer(srvScores);
        const merged = PaiGameOfflineStore.getResults();
        setScores(merged.scores);
        setLeaderboard(merged.leaderboard);
      }
    } catch (err) {
      console.warn("Using offline PAI Game store:", err);
      const offlineGames = PaiGameOfflineStore.getGames("guru");
      const offlineResults = PaiGameOfflineStore.getResults();
      setGames(offlineGames);
      setScores(offlineResults.scores);
      setLeaderboard(offlineResults.leaderboard);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    fetchLibraryAndResults();
    const handleOnline = () => {
      fetchLibraryAndResults();
    };
    window.addEventListener("online", handleOnline);
    if (typeof navigator === "undefined" || navigator.onLine !== false) {
      supabase.auth.getUser().then(({ data }) => {
        if (data?.user?.email) {
          setSbUserEmail(data.user.email);
        }
      }).catch(() => {});
    }
    return () => window.removeEventListener("online", handleOnline);
  }, []);

  const handleGenerateAI = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!form.judulMateri.trim() || !form.subMateri.trim()) {
      setGenerateError("Judul Materi dan Submateri wajib diisi sebelum melakukan Generate AI.");
      return;
    }

    setIsGenerating(true);
    setGenerateError(null);
    const guruIdentifier = guruNama.toLowerCase().replace(/[^a-z0-9]/g, "-");

    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        const offlineGame = generateOfflinePaiGame(form, guruNama, guruIdentifier);
        setDraftGame(offlineGame);
        showToast("Mode Offline: Game PAI berhasil disusun dengan Mesin Kurikulum Lokal dan siap dimainkan!");
        return;
      }

      const { data } = await safeFetchJson<{ success: boolean; game?: PaiGameRecord; error?: string }>(
        "/api/pai-game/generate",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            guruNama,
            guruIdentifier
          }),
          timeoutMs: 90000
        }
      );
      if (!data?.success || !data?.game) {
        throw new Error(data?.error || "Gagal menghasilkan game dari Gemini AI.");
      }
      setDraftGame(data.game);
      showToast("Alhamdulillah! Game PAI berhasil dibuat oleh Gemini AI. Silakan tinjau, preview, atau simpan.");
    } catch (err) {
      console.warn("Fallback to offline PAI Game generator:", err);
      const offlineGame = generateOfflinePaiGame(form, guruNama, guruIdentifier);
      setDraftGame(offlineGame);
      showToast("Mode Lokal Aktif: Game PAI berhasil dibuat secara offline dan siap dipreview atau diterbitkan.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleResetForm = () => {
    setForm(DEFAULT_FORM);
    setDraftGame(null);
    setGenerateError(null);
  };

  const persistGameToServer = async (gameToSave: PaiGameRecord): Promise<PaiGameRecord | null> => {
    setIsSaving(true);
    try {
      // Always persist locally first so offline mode never loses data
      const localSaved = PaiGameOfflineStore.saveGame(gameToSave);

      if (typeof navigator !== "undefined" && navigator.onLine !== false) {
        try {
          const { data } = await safeFetchJson<{ success: boolean; game?: PaiGameRecord; error?: string }>(
            "/api/pai-game/games",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ game: localSaved })
            }
          );
          if (data?.success && data?.game) {
            PaiGameOfflineStore.saveGame(data.game);
          }
        } catch (syncErr) {
          console.warn("Saved locally; server sync deferred until online:", syncErr);
        }
      }

      await fetchLibraryAndResults();
      if (onGamesChanged) onGamesChanged();
      return localSaved;
    } catch (err: any) {
      setGenerateError(err?.message || "Gagal menyimpan game ke database.");
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDraftGame = async () => {
    if (!draftGame) return;
    const saved = await persistGameToServer(draftGame);
    if (saved) {
      setDraftGame(saved);
      showToast(`Game "${saved.judulGame}" berhasil disimpan ke Pustaka Game Guru.`);
    }
  };

  const handleDeleteGame = async (gameId: string, title: string) => {
    if (!window.confirm(`Hapus game "${title}" dari perpustakaan?`)) return;
    try {
      PaiGameOfflineStore.deleteGame(gameId);
      if (typeof navigator !== "undefined" && navigator.onLine !== false) {
        try {
          await safeFetchJson(`/api/pai-game/games/${encodeURIComponent(gameId)}`, { method: "DELETE" });
        } catch {
          // already removed locally
        }
      }
      // Also remove matching SharedMediaAjar item if published
      const shared = SharedMediaAjarStorage.getSharedItems();
      const matching = shared.filter((s) => s.paiGameId === gameId || s.sourceId === gameId);
      matching.forEach((m) => SharedMediaAjarStorage.unshareItem(m.id));
      await fetchLibraryAndResults();
      if (onGamesChanged) onGamesChanged();
      showToast(`Game "${title}" berhasil dihapus.`);
    } catch {
      showToast("Gagal menghapus game.");
    }
  };

  const openPublishModal = (g: PaiGameRecord) => {
    setPublishModalGame(g);
    setPublishTargets(g.targetKelas?.length ? g.targetKelas : ["SEMUA"]);
    setPublishStart(g.startDate || new Date().toISOString().slice(0, 16));
    setPublishEnd(
      g.endDate || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16)
    );
  };

  const handleConfirmPublish = async () => {
    if (!publishModalGame) return;
    const updated: PaiGameRecord = {
      ...publishModalGame,
      isPublished: true,
      targetKelas: publishTargets.length > 0 ? publishTargets : ["SEMUA"],
      startDate: publishStart,
      endDate: publishEnd
    };

    const saved = await persistGameToServer(updated);
    if (!saved) return;

    // Also mirror into SharedMediaAjarStorage so Siswa Dashboard & Media Ajar show an instant card
    const kelasNum: "7" | "8" | "9" =
      saved.kelas === "VIII" ? "8" : saved.kelas === "IX" ? "9" : "7";
    const targets = saved.targetKelas;
    const isAll = targets.includes("SEMUA");

    if (isAll) {
      SharedMediaAjarStorage.shareItem({
        id: `sm-paigame-${saved.id}`,
        sourceId: saved.id,
        type: "game",
        judul: saved.judulGame,
        materi: `${saved.judulMateri} — ${saved.subMateri}`,
        deskripsi: saved.ringkasanMateri,
        kelasTarget: "SEMUA",
        rombelTarget: "SEMUA",
        semester: saved.semester === "Genap" ? "2" : "1",
        deadline: publishEnd,
        instruksiGuru: `Mainkan PAI Smart Game (${saved.availableModes.length} mode interaktif). Durasi ${saved.durasiMenit} menit.`,
        guruNama,
        sharedAt: new Date().toISOString(),
        modeMain: "play_game",
        paiGameId: saved.id,
        paiGameModes: saved.availableModes
      });
    } else {
      targets.forEach((rombel) => {
        SharedMediaAjarStorage.shareItem({
          id: `sm-paigame-${saved.id}-${rombel}`,
          sourceId: saved.id,
          type: "game",
          judul: saved.judulGame,
          materi: `${saved.judulMateri} — ${saved.subMateri}`,
          deskripsi: saved.ringkasanMateri,
          kelasTarget: rombel.includes("8") || rombel.includes("VIII") ? "8" : rombel.includes("9") || rombel.includes("IX") ? "9" : kelasNum,
          rombelTarget: rombel,
          semester: saved.semester === "Genap" ? "2" : "1",
          deadline: publishEnd,
          instruksiGuru: `Mainkan PAI Smart Game (${saved.availableModes.length} mode interaktif). Durasi ${saved.durasiMenit} menit.`,
          guruNama,
          sharedAt: new Date().toISOString(),
          modeMain: "play_game",
          paiGameId: saved.id,
          paiGameModes: saved.availableModes
        });
      });
    }

    setPublishModalGame(null);
    showToast(`Game "${saved.judulGame}" berhasil diterbitkan ke kelas terpilih.`);
  };

  const handleSaveEditedModal = async () => {
    if (!editModalGame) return;
    const saved = await persistGameToServer(editModalGame);
    if (saved) {
      setEditModalGame(null);
      showToast(`Perubahan pada "${saved.judulGame}" berhasil disimpan.`);
    }
  };

  const filteredScores = useMemo(() => {
    if (filterResultGameId === "ALL") return scores;
    return scores.filter((s) => s.gameId === filterResultGameId);
  }, [scores, filterResultGameId]);

  const handleExportExcel = () => {
    const rows = filteredScores.map((s, idx) => ({
      No: idx + 1,
      "Nama Siswa": s.studentName,
      Kelas: s.className,
      "Judul Game": s.gameTitle,
      "Mode Game": PAI_GAME_TYPE_META[s.gameMode]?.label || s.gameMode,
      "Nilai Akhir": s.finalScore,
      Benar: s.correctCount,
      Salah: s.wrongCount,
      "Total Soal": s.totalQuestions,
      "Total Poin": s.totalPoints,
      Bintang: s.starTier.toUpperCase(),
      Level: s.playerLevel,
      "Waktu (Detik)": s.timeSpentSeconds,
      Tanggal: s.submittedAt.slice(0, 16).replace("T", " ")
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Hasil PAI Game");
    XLSX.writeFile(wb, `Laporan_PAI_Smart_Game_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleExportPDF = () => {
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14);
    doc.text("LAPORAN HASIL PAI SMART GAME GENERATOR", 14, 16);
    doc.setFontSize(10);
    doc.text(`${namaSekolah} · Guru PAI: ${guruNama}`, 14, 23);

    autoTable(doc, {
      startY: 28,
      head: [
        [
          "No",
          "Nama Siswa",
          "Kelas",
          "Judul Game",
          "Mode",
          "Nilai",
          "Benar/Total",
          "Poin",
          "Bintang",
          "Level"
        ]
      ],
      body: filteredScores.map((s, idx) => [
        idx + 1,
        s.studentName,
        s.className,
        s.gameTitle,
        PAI_GAME_TYPE_META[s.gameMode]?.shortLabel || s.gameMode,
        s.finalScore,
        `${s.correctCount}/${s.totalQuestions}`,
        s.totalPoints,
        s.starTier.toUpperCase(),
        s.playerLevel
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [11, 27, 59] }
    });
    doc.save(`Laporan_PAI_Smart_Game_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const handleSupabaseLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSbAuthLoading(true);
    setSbAuthStatus(null);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: sbEmail.trim(),
        password: sbPassword
      });
      if (error) throw error;
      setSbUserEmail(data.user?.email || sbEmail.trim());
      setSbAuthStatus("Berhasil login dengan Supabase Auth.");
    } catch (err: any) {
      setSbAuthStatus(err?.message || "Login Supabase gagal. Periksa email/password.");
    } finally {
      setSbAuthLoading(false);
    }
  };

  const handleSupabaseLogout = async () => {
    await supabase.auth.signOut();
    setSbUserEmail(null);
    setSbAuthStatus("Sesi Supabase Auth ditutup.");
  };

  // If Guru is currently previewing/playing a game inside Arena
  if (previewingGame) {
    return (
      <PaiGameArena
        game={previewingGame.game}
        initialMode={previewingGame.mode}
        playerName={`${guruNama} (Guru)`}
        playerIdentifier="guru-preview"
        playerClass="Preview Guru"
        isPreview={previewingGame.isPreview}
        onExit={() => setPreviewingGame(null)}
      />
    );
  }

  const navItems: { id: GuruNavTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "dashboard", label: "Dashboard Utama", icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "generator", label: "Generator Game AI", icon: <Wand2 className="w-4 h-4" /> },
    { id: "kelola", label: "Pustaka & Publikasi", icon: <Gamepad2 className="w-4 h-4" />, badge: games.length },
    { id: "hasil", label: "Hasil & Peringkat", icon: <Trophy className="w-4 h-4" />, badge: scores.length },
    { id: "supabase", label: "Auth & Database", icon: <Database className="w-4 h-4" /> }
  ];

  const allModeList: PaiGameType[] = [
    "quiz_challenge",
    "crossword",
    "memory_card",
    "drag_drop",
    "islamic_adventure",
    "wheel_of_islam"
  ];

  return (
    <div className="space-y-5">
      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl bg-[#0B1B3B] text-white border-2 border-amber-400 shadow-2xl flex items-center gap-2.5 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Desktop Sidebar + Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Sidebar Navigation (Desktop) & Horizontal Pills (Mobile) */}
        <aside className="lg:col-span-3 rounded-3xl bg-gradient-to-b from-[#0B1B3B] via-[#0F2752] to-[#0B1B3B] text-white p-4 sm:p-5 shadow-xl border border-sky-400/20 space-y-4 lg:sticky lg:top-4">
          <div className="flex items-center gap-3 pb-3 border-b border-white/15">
            <div className="w-10 h-10 rounded-2xl bg-amber-400 text-[#0B1B3B] flex items-center justify-center shrink-0 shadow-md">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-extrabold tracking-tight text-white truncate">
                PAI SMART GAME
              </h2>
              <p className="text-[11px] text-sky-200 truncate">Generator AI Guru</p>
            </div>
          </div>

          <nav className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3.5 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? "bg-gradient-to-r from-[#0284C7] to-[#2563EB] text-white shadow-md ring-1 ring-amber-300/60"
                      : "text-sky-100 hover:bg-white/10"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span className={isActive ? "text-amber-300" : "text-sky-300"}>{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold tabular-nums ${
                        isActive ? "bg-amber-400 text-[#0B1B3B]" : "bg-white/15 text-sky-100"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:block p-3.5 rounded-2xl bg-white/10 border border-white/15 space-y-1.5 text-xs">
            <span className="text-amber-300 font-bold block">Kurikulum Merdeka PAI</span>
            <p className="text-[11px] text-sky-100/90 leading-relaxed">
              Buat 6 jenis game Islami otomatis menggunakan teknologi Gemini AI untuk kelas VII, VIII, dan IX SMP.
            </p>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="lg:col-span-9 space-y-6">
          {/* ============================================================== */}
          {/* TAB 1: DASHBOARD UTAMA                                         */}
          {/* ============================================================== */}
          {activeTab === "dashboard" && (
            <div className="space-y-6">
              {/* Futuristic Hero Banner with 3D Muslim & Muslimah Students */}
              <div className="rounded-3xl bg-gradient-to-r from-[#0B1B3B] via-[#0F2752] to-[#0284C7] text-white overflow-hidden shadow-2xl border border-sky-400/30">
                <div className="grid grid-cols-1 md:grid-cols-12 items-center">
                  <div className="md:col-span-7 p-6 sm:p-8 space-y-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 uppercase tracking-wider">
                      <Sparkles className="w-4 h-4" />
                      <span>Belajar Agama Islam Menyenangkan dengan Teknologi AI</span>
                    </span>
                    <div className="space-y-1.5">
                      <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                        PAI SMART GAME GENERATOR
                      </h1>
                      <p className="text-sm sm:text-base text-sky-100 font-medium">
                        "Belajar, Bermain, Berprestasi dengan Game Islami"
                      </p>
                    </div>
                    <p className="text-xs sm:text-sm text-sky-100/85 leading-relaxed">
                      Ubah materi PAI Kelas VII, VIII, dan IX menjadi 6 permainan edukatif otomatis lengkap dengan dalil Al-Qur'an & Hadis terverifikasi, pembahasan, poin, dan bintang prestasi.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setActiveTab("generator")}
                        className="px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-[#0B1B3B] font-extrabold text-xs sm:text-sm flex items-center gap-2 shadow-lg cursor-pointer transition"
                      >
                        <Wand2 className="w-4 h-4" />
                        <span>Mulai Generate Game AI</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("kelola")}
                        className="px-4 py-3 rounded-2xl bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition"
                      >
                        <Gamepad2 className="w-4 h-4 text-amber-300" />
                        <span>Kelola Pustaka ({games.length})</span>
                      </button>
                    </div>
                  </div>

                  <div className="md:col-span-5 h-56 md:h-full relative">
                    <img
                      src={PAI_GAME_ASSETS.heroStudents}
                      alt="Ilustrasi 3D Siswa Muslim dan Muslimah SMP"
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-l from-transparent via-transparent to-[#0B1B3B]/80 md:to-[#0F2752]/85 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* KPI Summary Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
                  <span className="text-xs font-medium text-slate-500 block">Game Tersimpan</span>
                  <strong className="font-display text-2xl font-extrabold text-[#0B1B3B] tabular-nums">
                    {games.length}
                  </strong>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
                  <span className="text-xs font-medium text-slate-500 block">Sudah Dipublikasi</span>
                  <strong className="font-display text-2xl font-extrabold text-[#0284C7] tabular-nums">
                    {games.filter((g) => g.isPublished).length}
                  </strong>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
                  <span className="text-xs font-medium text-slate-500 block">Sesi Dimainkan</span>
                  <strong className="font-display text-2xl font-extrabold text-[#0B1B3B] tabular-nums">
                    {scores.length}
                  </strong>
                </div>
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 shadow-2xs">
                  <span className="text-xs font-medium text-amber-800 block">Pemain Peringkat</span>
                  <strong className="font-display text-2xl font-extrabold text-amber-900 tabular-nums">
                    {leaderboard.length}
                  </strong>
                </div>
              </div>

              {/* 6 Game Cards Showcase */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-[#0B1B3B]">
                    Enam Jenis Game Otomatis PAI
                  </h3>
                  <span className="text-xs text-slate-500">Klik kartu untuk membuat game</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {allModeList.map((modeKey, idx) => {
                    const meta = PAI_GAME_TYPE_META[modeKey];
                    return (
                      <div
                        key={modeKey}
                        onClick={() => {
                          setForm((prev) => ({ ...prev, jenisGame: modeKey }));
                          setActiveTab("generator");
                        }}
                        className="group rounded-3xl bg-white border border-slate-200 hover:border-[#0284C7] shadow-2xs hover:shadow-lg transition overflow-hidden flex flex-col cursor-pointer"
                      >
                        <div className="relative h-36 overflow-hidden bg-[#0B1B3B]">
                          <img
                            src={getPaiGameCardImage(modeKey)}
                            alt={meta.label}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-500 opacity-90"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B3B]/90 via-[#0B1B3B]/25 to-transparent p-3.5 flex items-end justify-between">
                            <span className="text-xs font-extrabold text-amber-300">
                              Game {idx + 1}
                            </span>
                            <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-md border border-white/25 text-white flex items-center justify-center">
                              {GAME_ICONS[modeKey]}
                            </div>
                          </div>
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <div>
                            <h4 className="font-display text-sm font-extrabold text-[#0B1B3B] group-hover:text-[#0284C7] transition">
                              {meta.label}
                            </h4>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                              {meta.description}
                            </p>
                          </div>
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-[#0284C7]">
                            <span>Buat dengan AI</span>
                            <span>→</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: MENU GENERATOR GAME (11 INPUTS + AI + 4 BUTTONS)        */}
          {/* ============================================================== */}
          {activeTab === "generator" && (
            <div className="space-y-6">
              <form
                onSubmit={handleGenerateAI}
                className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-[#0B1B3B] flex items-center gap-2">
                      <Wand2 className="w-5 h-5 text-[#0284C7]" />
                      <span>Formulir Generator Game PAI dengan Gemini AI</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Lengkapi identitas materi pembelajaran di bawah, lalu hasilkan hingga 6 jenis game secara otomatis.
                    </p>
                  </div>
                </div>

                {/* 11 Structured Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* 1. Mata Pelajaran */}
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-bold text-[#0B1B3B] block">
                      1. Mata Pelajaran
                    </label>
                    <select
                      value={form.mataPelajaran}
                      onChange={(e) => setForm({ ...form, mataPelajaran: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    >
                      <option value="Pendidikan Agama Islam">Pendidikan Agama Islam</option>
                      <option value="Pendidikan Agama Islam dan Budi Pekerti">
                        Pendidikan Agama Islam dan Budi Pekerti
                      </option>
                    </select>
                  </div>

                  {/* 2. Kelas */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#0B1B3B] block">2. Kelas SMP</label>
                    <select
                      value={form.kelas}
                      onChange={(e) =>
                        setForm({ ...form, kelas: e.target.value as PaiKelasLevel })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    >
                      <option value="VII">Kelas VII</option>
                      <option value="VIII">Kelas VIII</option>
                      <option value="IX">Kelas IX</option>
                    </select>
                  </div>

                  {/* 3. Fase */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#0B1B3B] block">3. Fase</label>
                    <select
                      value={form.fase}
                      onChange={(e) =>
                        setForm({ ...form, fase: e.target.value as PaiFaseLevel })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    >
                      <option value="D">Fase D (SMP Kelas VII–IX)</option>
                      <option value="E">Fase E</option>
                    </select>
                  </div>

                  {/* 4. Semester */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#0B1B3B] block">4. Semester</label>
                    <select
                      value={form.semester}
                      onChange={(e) =>
                        setForm({ ...form, semester: e.target.value as PaiSemesterLevel })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    >
                      <option value="Ganjil">Ganjil</option>
                      <option value="Genap">Genap</option>
                    </select>
                  </div>

                  {/* 8. Tingkat Kesulitan */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#0B1B3B] block">
                      8. Tingkat Kesulitan
                    </label>
                    <select
                      value={form.tingkatKesulitan}
                      onChange={(e) =>
                        setForm({ ...form, tingkatKesulitan: e.target.value as PaiDifficultyLevel })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    >
                      <option value="Mudah">Mudah</option>
                      <option value="Sedang">Sedang</option>
                      <option value="Sulit">Sulit</option>
                    </select>
                  </div>

                  {/* 9. Jumlah Soal */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#0B1B3B] block">9. Jumlah Soal</label>
                    <select
                      value={form.jumlahSoal}
                      onChange={(e) =>
                        setForm({ ...form, jumlahSoal: Number(e.target.value) as 5 | 10 | 15 | 20 })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    >
                      <option value={5}>5 Soal</option>
                      <option value={10}>10 Soal</option>
                      <option value={15}>15 Soal</option>
                      <option value={20}>20 Soal</option>
                    </select>
                  </div>

                  {/* 10. Durasi Permainan */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#0B1B3B] block">
                      10. Durasi Permainan
                    </label>
                    <select
                      value={form.durasiMenit}
                      onChange={(e) =>
                        setForm({ ...form, durasiMenit: Number(e.target.value) as 5 | 10 | 15 | 20 })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    >
                      <option value={5}>5 Menit</option>
                      <option value={10}>10 Menit</option>
                      <option value={15}>15 Menit</option>
                      <option value={20}>20 Menit</option>
                    </select>
                  </div>

                  {/* 5. Judul Materi */}
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-bold text-[#0B1B3B] block">
                      5. Judul Materi
                    </label>
                    <input
                      type="text"
                      required
                      value={form.judulMateri}
                      onChange={(e) => setForm({ ...form, judulMateri: e.target.value })}
                      placeholder="Contoh: Tata Cara Thaharah & Shalat Berjamaah"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  {/* 6. Submateri */}
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-bold text-[#0B1B3B] block">6. Submateri</label>
                    <input
                      type="text"
                      required
                      value={form.subMateri}
                      onChange={(e) => setForm({ ...form, subMateri: e.target.value })}
                      placeholder="Contoh: Pembagian Najis, Wudhu, Tayamum, dan Mandi Wajib"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  {/* 7. Tujuan Pembelajaran */}
                  <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                    <label className="text-xs font-bold text-[#0B1B3B] block">
                      7. Tujuan Pembelajaran
                    </label>
                    <textarea
                      rows={2}
                      value={form.tujuanPembelajaran}
                      onChange={(e) => setForm({ ...form, tujuanPembelajaran: e.target.value })}
                      placeholder="Tuliskan capaian / tujuan pembelajaran yang ingin dicapai siswa..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>

                  {/* 11. Pilih Jenis Game */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#0B1B3B] block">
                      11. Pilih Jenis Game
                    </label>
                    <select
                      value={form.jenisGame}
                      onChange={(e) =>
                        setForm({ ...form, jenisGame: e.target.value as PaiGameModeSelection })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-sky-50 text-xs font-bold text-[#0B1B3B] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    >
                      <option value="all">Semua 6 Jenis Game</option>
                      <option value="quiz_challenge">1. PAI Quiz Challenge</option>
                      <option value="crossword">2. Teka-Teki Silang PAI</option>
                      <option value="memory_card">3. Memory Card Islami</option>
                      <option value="drag_drop">4. Drag and Drop PAI</option>
                      <option value="islamic_adventure">5. Islamic Adventure</option>
                      <option value="wheel_of_islam">6. Wheel of Islam</option>
                    </select>
                  </div>
                </div>

                {/* Error Message + Retry */}
                {generateError && (
                  <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold">
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{generateError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleGenerateAI()}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold text-xs cursor-pointer shrink-0"
                    >
                      Generate Ulang
                    </button>
                  </div>
                )}

                {/* 4 Action Buttons */}
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={isGenerating}
                    className="px-5 py-3 rounded-2xl bg-gradient-to-r from-[#0B1B3B] via-[#0F2752] to-[#0284C7] hover:opacity-95 disabled:opacity-60 text-white font-extrabold text-xs flex items-center gap-2 shadow-lg cursor-pointer whitespace-nowrap"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                        <span>AI SEDANG MENYUSUN GAME...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-amber-300" />
                        <span>GENERATE GAME DENGAN AI</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleResetForm}
                    disabled={isGenerating}
                    className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>RESET</span>
                  </button>

                  <button
                    type="button"
                    disabled={!draftGame || isSaving}
                    onClick={handleSaveDraftGame}
                    className="px-4 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#0B1B3B] font-extrabold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>SIMPAN GAME</span>
                  </button>

                  <button
                    type="button"
                    disabled={!draftGame}
                    onClick={() =>
                      draftGame &&
                      setPreviewingGame({
                        game: draftGame,
                        mode: draftGame.availableModes[0],
                        isPreview: true
                      })
                    }
                    className="px-4 py-3 rounded-2xl bg-sky-100 hover:bg-sky-200 disabled:opacity-45 text-[#0B1B3B] font-extrabold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="w-4 h-4 text-[#0284C7]" />
                    <span>PREVIEW GAME</span>
                  </button>
                </div>
              </form>

              {/* Loading Animation Panel */}
              {isGenerating && (
                <div className="p-10 rounded-3xl bg-gradient-to-r from-[#0B1B3B] to-[#0F2752] text-white text-center space-y-3 shadow-xl">
                  <Loader2 className="w-10 h-10 text-amber-300 animate-spin mx-auto" />
                  <h4 className="font-display text-base font-extrabold">
                    Gemini AI Sedang Merancang Permainan Edukatif PAI...
                  </h4>
                  <p className="text-xs text-sky-200 max-w-lg mx-auto leading-relaxed">
                    Menyusun soal berjenjang, teks Arab & transliterasi akurat, kisi-kisi Teka-Teki Silang bersilangan, pasangan Memory Card, peta Adventure, dan kategori Wheel of Islam.
                  </p>
                </div>
              )}

              {/* Generated Draft Preview & Quick Launcher */}
              {!isGenerating && draftGame && (
                <div className="rounded-3xl bg-white border-2 border-[#0284C7]/30 shadow-sm p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-100">
                    <div className="space-y-1 flex-1">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#0284C7]">
                        Hasil AI Generator Siap Ditinjau
                      </span>
                      <input
                        type="text"
                        value={draftGame.judulGame}
                        onChange={(e) => setDraftGame({ ...draftGame, judulGame: e.target.value })}
                        className="w-full font-display text-lg font-extrabold text-[#0B1B3B] border-b border-dashed border-slate-300 focus:border-[#0284C7] focus:outline-none py-1"
                      />
                      <p className="text-xs text-slate-600">{draftGame.ringkasanMateri}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleGenerateAI()}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Generate Ulang</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openPublishModal(draftGame)}
                        className="px-4 py-2 rounded-xl bg-[#0B1B3B] hover:bg-[#0F2752] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5 text-amber-300" />
                        <span>Terbitkan ke Siswa</span>
                      </button>
                    </div>
                  </div>

                  {/* Dalil Rujukan */}
                  {draftGame.dalilRujukan && draftGame.dalilRujukan.teksArab && (
                    <div className="p-4 rounded-2xl bg-[#0B1B3B] text-white space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-amber-300 font-bold">
                        <span>Dalil Rujukan Utama</span>
                        <span>{draftGame.dalilRujukan.sumber}</span>
                      </div>
                      <p dir="rtl" className="font-arabic text-2xl text-right leading-loose text-amber-200">
                        {draftGame.dalilRujukan.teksArab}
                      </p>
                      <p className="text-xs italic text-sky-200">{draftGame.dalilRujukan.transliterasi}</p>
                      <p className="text-xs text-white/90">"{draftGame.dalilRujukan.terjemahan}"</p>
                    </div>
                  )}

                  {/* Launch Any Generated Module for Instant Preview */}
                  <div className="space-y-2.5">
                    <span className="text-xs font-extrabold text-[#0B1B3B] block">
                      Klik salah satu mode di bawah untuk mencoba langsung (Preview Game):
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {draftGame.availableModes.map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() =>
                            setPreviewingGame({ game: draftGame, mode, isPreview: true })
                          }
                          className="p-3.5 rounded-2xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-left flex items-center justify-between gap-2 transition cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-[#0B1B3B] text-amber-300 flex items-center justify-center shrink-0">
                              {GAME_ICONS[mode]}
                            </div>
                            <div className="min-w-0">
                              <strong className="text-xs font-extrabold text-[#0B1B3B] block truncate">
                                {PAI_GAME_TYPE_META[mode].label}
                              </strong>
                              <span className="text-[11px] text-[#0284C7] font-semibold">
                                Preview & Uji Coba
                              </span>
                            </div>
                          </div>
                          <Eye className="w-4 h-4 text-[#0284C7] shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: PUSTAKA & PUBLIKASI GAME GURU                           */}
          {/* ============================================================== */}
          {activeTab === "kelola" && (
            <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-[#0B1B3B]">
                    Pustaka Game PAI & Publikasi ke Kelas
                  </h3>
                  <p className="text-xs text-slate-500">
                    Kelola game tersimpan, ubah identitas, atur tanggal tayang, dan publikasikan ke siswa.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("generator")}
                  className="px-4 py-2 rounded-xl bg-[#0B1B3B] hover:bg-[#0F2752] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer self-start"
                >
                  <Plus className="w-4 h-4 text-amber-300" />
                  <span>Buat Game Baru</span>
                </button>
              </div>

              {loadingData ? (
                <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                  <span>Memuat pustaka game...</span>
                </div>
              ) : games.length === 0 ? (
                <div className="py-10 text-center space-y-3 border border-dashed border-slate-300 rounded-2xl">
                  <Gamepad2 className="w-9 h-9 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-600">
                    Belum ada game PAI yang tersimpan. Gunakan menu Generator Game AI untuk membuat game pertama Anda.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {games.map((g) => (
                    <div
                      key={g.id}
                      className="p-5 rounded-2xl border border-slate-200 hover:border-[#0284C7] transition flex flex-col justify-between gap-4 bg-slate-50/50"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#0284C7]">
                            Kelas {g.kelas} · Semester {g.semester} · {g.tingkatKesulitan}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                              g.isPublished
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {g.isPublished ? "Terbit ke Siswa" : "Draft Guru"}
                          </span>
                        </div>

                        <h4 className="font-display text-base font-extrabold text-[#0B1B3B] leading-snug">
                          {g.judulGame}
                        </h4>
                        <p className="text-xs text-slate-600 line-clamp-2">
                          {g.judulMateri} — {g.subMateri}
                        </p>

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {g.availableModes.map((m) => (
                            <span
                              key={m}
                              className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-[#0B1B3B]"
                            >
                              {PAI_GAME_TYPE_META[m].shortLabel}
                            </span>
                          ))}
                        </div>

                        {g.isPublished && (
                          <div className="text-[11px] text-slate-500 pt-1 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-[#0284C7]" />
                            <span>
                              Kelas: {g.targetKelas.join(", ")} · {g.startDate.slice(0, 10)} s.d.{" "}
                              {g.endDate.slice(0, 10)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewingGame({ game: g, mode: g.availableModes[0], isPreview: true })
                            }
                            className="px-3 py-1.5 rounded-xl bg-sky-100 hover:bg-sky-200 text-[#0B1B3B] font-bold text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#0284C7]" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditModalGame(g)}
                            className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                            title="Edit Game"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteGame(g.id, g.judulGame)}
                            className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-500 cursor-pointer"
                            title="Hapus Game"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => openPublishModal(g)}
                          className="px-3.5 py-1.5 rounded-xl bg-[#0B1B3B] hover:bg-[#0F2752] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5 text-amber-300" />
                          <span>{g.isPublished ? "Atur Publikasi" : "Terbitkan"}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 4: HASIL SISWA, PERINGKAT & EKSPOR EXCEL/PDF               */}
          {/* ============================================================== */}
          {activeTab === "hasil" && (
            <div className="space-y-6">
              {/* Leaderboard Card */}
              <div className="rounded-3xl bg-gradient-to-r from-[#0B1B3B] to-[#0F2752] text-white p-6 space-y-4 shadow-xl">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base sm:text-lg font-extrabold flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-amber-300" />
                    <span>Peringkat Siswa Terbaik (Leaderboard)</span>
                  </h3>
                  <span className="text-xs text-sky-200">{leaderboard.length} siswa aktif</span>
                </div>

                {leaderboard.length === 0 ? (
                  <p className="text-xs text-sky-200">
                    Belum ada skor siswa tercatat. Terbitkan game ke kelas agar siswa mulai bermain.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {leaderboard.slice(0, 6).map((row, idx) => (
                      <div
                        key={row.studentIdentifier}
                        className="p-4 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-amber-400 text-[#0B1B3B] font-extrabold text-xs flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <strong className="text-sm font-bold truncate">{row.studentName}</strong>
                          </div>
                          <span className="text-[11px] text-sky-200 block mt-1">
                            {row.className} · Level {row.playerLevel} · Rata-rata {row.averageScore}
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <strong className="text-base font-extrabold text-amber-300 tabular-nums">
                            {row.totalPoints}
                          </strong>
                          <span className="text-[10px] text-sky-200 block">Poin</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Score Table + Excel & PDF Export */}
              <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="font-display text-base font-extrabold text-[#0B1B3B]">
                      Rekap Nilai & Riwayat Pengerjaan Siswa
                    </h3>
                    <p className="text-xs text-slate-500">
                      Unduh laporan dalam format Excel (.xlsx) atau PDF siap cetak.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={filterResultGameId}
                      onChange={(e) => setFilterResultGameId(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0B1B3B]"
                    >
                      <option value="ALL">Semua Game</option>
                      {games.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.judulGame}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={filteredScores.length === 0}
                      onClick={handleExportExcel}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Download Excel</span>
                    </button>

                    <button
                      type="button"
                      disabled={filteredScores.length === 0}
                      onClick={handleExportPDF}
                      className="px-3.5 py-2 rounded-xl bg-[#0B1B3B] hover:bg-[#0F2752] disabled:opacity-45 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-amber-300" />
                      <span>Download PDF</span>
                    </button>
                  </div>
                </div>

                {filteredScores.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    Belum ada riwayat nilai pada filter ini.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                          <th className="py-2.5 px-3">Siswa</th>
                          <th className="py-2.5 px-3">Kelas</th>
                          <th className="py-2.5 px-3">Judul Game</th>
                          <th className="py-2.5 px-3">Mode</th>
                          <th className="py-2.5 px-3 text-right">Nilai</th>
                          <th className="py-2.5 px-3 text-right">Benar</th>
                          <th className="py-2.5 px-3 text-right">Poin</th>
                          <th className="py-2.5 px-3">Bintang</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredScores.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-bold text-[#0B1B3B]">{s.studentName}</td>
                            <td className="py-2.5 px-3 text-slate-600">{s.className}</td>
                            <td className="py-2.5 px-3 text-slate-700">{s.gameTitle}</td>
                            <td className="py-2.5 px-3 text-[#0284C7] font-semibold">
                              {PAI_GAME_TYPE_META[s.gameMode]?.shortLabel || s.gameMode}
                            </td>
                            <td className="py-2.5 px-3 text-right font-extrabold text-[#0B1B3B] tabular-nums">
                              {s.finalScore}
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                              {s.correctCount}/{s.totalQuestions}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold text-amber-700 tabular-nums">
                              +{s.totalPoints}
                            </td>
                            <td className="py-2.5 px-3 font-bold uppercase text-[11px] text-amber-600">
                              {s.starTier}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 5: SUPABASE AUTH & DATABASE STATUS                         */}
          {/* ============================================================== */}
          {activeTab === "supabase" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 space-y-4">
                <h3 className="font-display text-base font-extrabold text-[#0B1B3B] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#0284C7]" />
                  <span>Supabase Authentication (Guru & Siswa)</span>
                </h3>
                {sbUserEmail ? (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3">
                    <p className="text-xs font-bold text-emerald-900">
                      Login aktif sebagai: {sbUserEmail}
                    </p>
                    <button
                      type="button"
                      onClick={handleSupabaseLogout}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Keluar Sesi Supabase</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSupabaseLogin} className="space-y-3">
                    <input
                      type="email"
                      required
                      value={sbEmail}
                      onChange={(e) => setSbEmail(e.target.value)}
                      placeholder="Email akun Supabase Guru"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                    />
                    <input
                      type="password"
                      required
                      value={sbPassword}
                      onChange={(e) => setSbPassword(e.target.value)}
                      placeholder="Password akun Supabase"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={sbAuthLoading}
                      className="px-4 py-2.5 rounded-xl bg-[#0B1B3B] hover:bg-[#0F2752] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      {sbAuthLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4 text-amber-300" />}
                      <span>Masuk Supabase Auth</span>
                    </button>
                  </form>
                )}
                {sbAuthStatus && <p className="text-xs text-slate-600">{sbAuthStatus}</p>}
              </div>

              <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 space-y-3">
                <h3 className="font-display text-base font-extrabold text-[#0B1B3B] flex items-center gap-2">
                  <Database className="w-5 h-5 text-[#0284C7]" />
                  <span>Skema Tabel & RLS Supabase</span>
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Migrasi SQL <code className="bg-slate-100 px-1.5 py-0.5 rounded">003_pai_smart_game_generator.sql</code> menyediakan 10 tabel berproteksi Row Level Security (RLS) dan bucket penyimpanan <code className="bg-slate-100 px-1.5 py-0.5 rounded">pai-game-assets</code>.
                </p>
                <div className="grid grid-cols-2 gap-2 text-[11px] font-semibold text-[#0B1B3B]">
                  {[
                    "profiles",
                    "classes",
                    "pai_materials",
                    "games",
                    "game_questions",
                    "game_sessions",
                    "game_answers",
                    "game_scores",
                    "game_assignments",
                    "achievements"
                  ].map((tbl) => (
                    <div
                      key={tbl}
                      className="px-3 py-2 rounded-xl bg-sky-50 border border-sky-200 flex items-center gap-2"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>{tbl}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* PUBLISH MODAL */}
      {publishModalGame && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="font-display text-base font-extrabold text-[#0B1B3B]">
                Terbitkan Game ke Kelas Siswa
              </h4>
              <button
                type="button"
                onClick={() => setPublishModalGame(null)}
                className="p-1.5 rounded-lg bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="font-bold text-[#0284C7]">{publishModalGame.judulGame}</p>

              <div className="space-y-1.5">
                <label className="font-bold text-[#0B1B3B] block">Pilih Kelas Target</label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPublishTargets(["SEMUA"])}
                    className={`px-3 py-1.5 rounded-xl font-bold border cursor-pointer ${
                      publishTargets.includes("SEMUA")
                        ? "bg-[#0B1B3B] text-white border-[#0B1B3B]"
                        : "bg-slate-50 text-slate-700 border-slate-300"
                    }`}
                  >
                    Semua Kelas VII–IX
                  </button>
                  {(classes.length > 0
                    ? classes.map((c) => c.nama)
                    : ["VII-A", "VII-B", "VIII-A", "VIII-B", "IX-A", "IX-B"]
                  ).map((kName) => {
                    const active = !publishTargets.includes("SEMUA") && publishTargets.includes(kName);
                    return (
                      <button
                        key={kName}
                        type="button"
                        onClick={() => {
                          const base = publishTargets.filter((t) => t !== "SEMUA");
                          if (base.includes(kName)) {
                            const next = base.filter((t) => t !== kName);
                            setPublishTargets(next.length ? next : ["SEMUA"]);
                          } else {
                            setPublishTargets([...base, kName]);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-xl font-bold border cursor-pointer ${
                          active
                            ? "bg-[#0284C7] text-white border-[#0284C7]"
                            : "bg-slate-50 text-slate-700 border-slate-300"
                        }`}
                      >
                        {kName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-[#0B1B3B] block">Tanggal Mulai</label>
                  <input
                    type="datetime-local"
                    value={publishStart}
                    onChange={(e) => setPublishStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-[#0B1B3B] block">Tanggal Selesai</label>
                  <input
                    type="datetime-local"
                    value={publishEnd}
                    onChange={(e) => setPublishEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPublishModalGame(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmPublish}
                className="px-5 py-2 rounded-xl bg-[#0B1B3B] hover:bg-[#0F2752] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5 text-amber-300" />
                <span>Terbitkan Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT GAME MODAL */}
      {editModalGame && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="font-display text-base font-extrabold text-[#0B1B3B]">
                Edit Identitas Game PAI
              </h4>
              <button
                type="button"
                onClick={() => setEditModalGame(null)}
                className="p-1.5 rounded-lg bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-[#0B1B3B] block">Judul Game</label>
                <input
                  type="text"
                  value={editModalGame.judulGame}
                  onChange={(e) => setEditModalGame({ ...editModalGame, judulGame: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-[#0B1B3B] block">Judul Materi</label>
                <input
                  type="text"
                  value={editModalGame.judulMateri}
                  onChange={(e) => setEditModalGame({ ...editModalGame, judulMateri: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-[#0B1B3B] block">Submateri</label>
                <input
                  type="text"
                  value={editModalGame.subMateri}
                  onChange={(e) => setEditModalGame({ ...editModalGame, subMateri: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-[#0B1B3B] block">Ringkasan Materi</label>
                <textarea
                  rows={3}
                  value={editModalGame.ringkasanMateri}
                  onChange={(e) =>
                    setEditModalGame({ ...editModalGame, ringkasanMateri: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditModalGame(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveEditedModal}
                className="px-5 py-2 rounded-xl bg-[#0B1B3B] hover:bg-[#0F2752] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-amber-300" />
                <span>Simpan Perubahan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
