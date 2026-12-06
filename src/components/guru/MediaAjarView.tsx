/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Video as VideoIcon,
  Gamepad2,
  GraduationCap,
  Play,
  Square,
  Share2,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  ChevronRight,
  BookOpen,
  Award,
  Clock,
  RotateCcw,
  Search,
  ExternalLink,
  Volume2,
  VolumeX,
  Maximize2,
  Trophy,
  Star,
  Check,
  X,
  Layers,
  Calendar,
  HelpCircle,
  Upload,
  Edit3,
  Trash2,
  Plus,
  Save,
  FileUp,
  Sliders,
  AlertCircle,
  Flame,
  Zap,
  Users,
  Copy,
  FileText,
  Send,
  ArrowLeft,
  Monitor,
  Eye
} from "lucide-react";
import { DEFAULT_KURIKULUM_PAI_SMP } from "../../data/kurikulumPaiSmp";
import { Kelas } from "../../types";
import {
  SharedMediaAjarStorage,
  SharedMediaAjarItem,
  SharedMediaSubmission,
  SharedMediaSoalItem,
  SharedMediaSoalType,
  SharedMediaMatchingPair,
  SHARED_MEDIA_UPDATED_EVENT
} from "../../services/sharedMediaAjarStorage";
import CbtExamWorkspace, {
  CbtUnifiedQuestionType,
  UnifiedCbtQuestion
} from "../cbt/CbtExamWorkspace";
import PaiVideoPlayer from "../common/PaiVideoPlayer";
import MediaFileViewerModal, { MediaViewerData } from "../common/MediaFileViewerModal";
import {
  getEmbedInfo,
  isPlaceholderVideoUrl,
  VERIFIED_PAI_YOUTUBE_VIDEOS,
  getDefaultPaiYoutubeUrl
} from "../../utils/videoEmbed";
import {
  saveVideoBlob,
  extractVideoDuration,
  isIndexedDbVideoUrl
} from "../../services/videoBlobStorage";
import PaiSmartGameGeneratorGuru from "../pai-game/PaiSmartGameGeneratorGuru";
import { PaiGameOfflineStore } from "../../services/paiGameOfflineStore";
import {
  parseCbtQuestionFile,
  parseCbtQuestionText,
  draftsToLmsSoalItems,
  ParsedCbtQuestionDraft,
  ParseRichContext
} from "../../services/cbtDocumentParser";

interface MediaAjarViewProps {
  guruNama?: string;
  namaSekolah?: string;
  classes?: Kelas[];
}

type ActiveCategory = "overview" | "video" | "game" | "lms";
type KelasFilter = "SEMUA" | "7" | "8" | "9";

// ==========================================
// INTERFACES FOR MEDIA AJAR ITEMS
// ==========================================

export interface VideoItem {
  id: string;
  judul: string;
  kelas: "7" | "8" | "9";
  semester: "1" | "2";
  durasi: string;
  materi: string;
  dalil: string;
  terjemahan: string;
  naskah: string;
  videoUrl: string; // Embed URL or video link
  thumbnailColor?: string;
  isCustom?: boolean;
}

export interface QuizQuestion {
  id: number | string;
  kelas: "7" | "8" | "9";
  semester?: "1" | "2";
  materi: string;
  pertanyaan: string;
  pilihan: string[];
  kunci: number;
  pembahasan: string;
  isCustom?: boolean;
}

export interface LmsSoalItem {
  id: string;
  tipe: SharedMediaSoalType;
  pertanyaan: string;
  pilihan?: string[]; // PG & PG Kompleks
  kunci?: number; // PG tunggal: index 0..n
  kunciKompleks?: number[]; // PG Kompleks: array of indices
  kunciBenarSalah?: "BENAR" | "SALAH"; // Benar / Salah
  pasanganJodoh?: SharedMediaMatchingPair[]; // Menjodohkan
  kunciIsian?: string[]; // Isian Singkat (daftar jawaban yang diterima)
  kunciEssay?: string; // Essay: pedoman penskoran / kunci jawaban
  pembahasan?: string;
  bobotNilai?: number;
  gambarUrl?: string;
  dalilArab?: string;
  dalilTerjemahan?: string;
  tableData?: { headers: string[]; rows: string[][] };
  audioUrl?: string;
  videoUrl?: string;
}

export interface LmsPaket {
  id: string;
  kelas: "7" | "8" | "9";
  semester: "1" | "2";
  judul: string;
  materi: string;
  deskripsi: string;
  videoCount: number;
  kuisCount: number;
  status: "Aktif" | "Draft";
  isCustom?: boolean;
  soalList?: LmsSoalItem[];
}

// STORAGE KEYS
const STORAGE_KEY_VIDEOS = "media_ajar_pai_videos_v3";
const STORAGE_KEY_QUIZZES = "media_ajar_pai_quizzes_v3";
const STORAGE_KEY_LMS = "media_ajar_pai_lms_v3";

// DEFAULT INITIAL DATA
const INITIAL_VIDEOS: VideoItem[] = [
  {
    id: "vid-1",
    judul: "Tata Cara Bersuci dari Najis dan Hadas (Thaharah)",
    kelas: "7",
    semester: "1",
    durasi: "08:45",
    materi: "Fikih Thaharah",
    dalil: "QS. Al-Baqarah: 222",
    terjemahan: "Sesungguhnya Allah menyukai orang-orang yang bertaubat dan menyukai orang-orang yang mensucikan diri.",
    naskah: "Thaharah menurut bahasa berarti bersuci. Menurut istilah syara', thaharah adalah mensucikan badan, pakaian, dan tempat dari hadas dan najis sebagai syarat sah ibadah shalat. Pembagian najis meliputi najis mukhaffafah (ringan), mutawassithah (sedang), dan mughalladhah (berat).",
    videoUrl: VERIFIED_PAI_YOUTUBE_VIDEOS["vid-1"],
    thumbnailColor: "from-blue-600 to-indigo-700"
  },
  {
    id: "vid-2",
    judul: "Memahami Makna Asmaul Husna: Al-Alim, Al-Khabir, As-Sami', Al-Bashir",
    kelas: "7",
    semester: "1",
    durasi: "07:30",
    materi: "Akidah Islam",
    dalil: "QS. Al-A'raf: 180",
    terjemahan: "Hanya milik Allah asma-ul husna, maka bermohonlah kepada-Nya dengan menyebut asma-ul husna itu...",
    naskah: "Mengenal empat Asmaul Husna utama yang menumbuhkan sikap muraqabah (senantiasa merasa diawasi oleh Allah SWT). Siswa diajak untuk selalu jujur dalam perkataan dan tindakan karena Allah Maha Mengetahui dan Maha Mendengar.",
    videoUrl: VERIFIED_PAI_YOUTUBE_VIDEOS["vid-2"],
    thumbnailColor: "from-sky-600 to-cyan-700"
  },
  {
    id: "vid-3",
    judul: "Ketentuan Shalat Gerhana (Kusuf & Khusuf) dan Shalat Istisqa",
    kelas: "8",
    semester: "1",
    durasi: "10:15",
    materi: "Fikih Ibadah",
    dalil: "HR. Bukhari & Muslim",
    terjemahan: "Sesungguhnya matahari dan bulan adalah dua tanda dari tanda-tanda kebesaran Allah. Keduanya tidak mengalami gerhana karena mati atau hidupnya seseorang...",
    naskah: "Panduan lengkap tata cara ruku ganda dalam shalat gerhana matahari (kusuf) dan gerhana bulan (khusuf), serta khutbah gerhana yang berisi anjuran beristighfar dan bersedekah.",
    videoUrl: VERIFIED_PAI_YOUTUBE_VIDEOS["vid-3"],
    thumbnailColor: "from-emerald-600 to-teal-700"
  },
  {
    id: "vid-4",
    judul: "Menghindari Minuman Keras (Khamr), Judi, dan Pertengkaran",
    kelas: "8",
    semester: "1",
    durasi: "09:00",
    materi: "Akhlak Tercela",
    dalil: "QS. Al-Maidah: 90",
    terjemahan: "Hai orang-orang yang beriman, sesungguhnya meminum khamr, berjudi, berkorban untuk berhala, mengundi nasib dengan panah, adalah perbuatan keji termasuk perbuatan setan...",
    naskah: "Dampak buruk minuman keras terhadap akal pikiran dan masa depan remaja, bahaya judi online yang merusak moral dan ekonomi, serta kiat islami membangun persaudaraan tanpa kekerasan.",
    videoUrl: VERIFIED_PAI_YOUTUBE_VIDEOS["vid-4"],
    thumbnailColor: "from-amber-600 to-orange-700"
  },
  {
    id: "vid-5",
    judul: "Meyakini Hari Akhir (Kiamat) dan Menggapai Ketenangan Hati",
    kelas: "9",
    semester: "1",
    durasi: "11:20",
    materi: "Akidah Hari Akhir",
    dalil: "QS. Al-Hajj: 7",
    terjemahan: "Dan sungguh, hari kiamat itu pasti datang, tidak ada keraguan padanya; dan sungguh, Allah akan membangkitkan siapa pun yang di dalam kubur.",
    naskah: "Pembahasan kiamat sughra (kematian, bencana alam) dan kiamat kubra (kehancuran alam semesta). Tahapan alam barzakh, yaumul ba'ats, yaumul hisab, yaumul mizan, hingga balasan surga dan neraka.",
    videoUrl: VERIFIED_PAI_YOUTUBE_VIDEOS["vid-5"],
    thumbnailColor: "from-purple-600 to-indigo-800"
  },
  {
    id: "vid-6",
    judul: "Tata Cara Penyembelihan Hewan dan Ibadah Qurban & Aqiqah",
    kelas: "9",
    semester: "1",
    durasi: "12:10",
    materi: "Fikih Qurban",
    dalil: "QS. Al-Kautsar: 2",
    terjemahan: "Maka dirikanlah shalat karena Tuhanmu; dan berkorbanlah.",
    naskah: "Ketentuan hewan qurban yang sah (cukup umur dan tidak cacat), adab penyembelihan yang ihsan (menajamkan pisau), tata cara membaca basmalah dan takbir, serta pembagian daging qurban dan aqiqah.",
    videoUrl: VERIFIED_PAI_YOUTUBE_VIDEOS["vid-6"],
    thumbnailColor: "from-rose-600 to-pink-700"
  }
];

const INITIAL_QUIZZES: QuizQuestion[] = [
  {
    id: 1,
    kelas: "7",
    semester: "1",
    materi: "Thaharah",
    pertanyaan: "Air kencing bayi laki-laki yang belum berumur dua tahun dan hanya meminum ASI termasuk jenis najis...",
    pilihan: ["Mukhaffafah (Ringan)", "Mutawassithah (Sedang)", "Mughalladhah (Berat)", "Ma'fu (Dimaafkan)"],
    kunci: 0,
    pembahasan: "Najis mukhaffafah cukup disucikan dengan memercikkan air bersih pada benda yang terkena najis tersebut."
  },
  {
    id: 2,
    kelas: "7",
    semester: "1",
    materi: "Asmaul Husna",
    pertanyaan: "Sikap senantiasa berhati-hati dalam berbuat karena meyakini Allah Maha Melihat segala gerak-gerik adalah pengamalan Asmaul Husna...",
    pilihan: ["Al-Alim", "Al-Khabir", "As-Sami'", "Al-Bashir"],
    kunci: 3,
    pembahasan: "Al-Bashir artinya Allah Maha Melihat segala sesuatu, baik yang tampak maupun yang tersembunyi."
  },
  {
    id: 3,
    kelas: "8",
    semester: "1",
    materi: "Shalat Sunnah",
    pertanyaan: "Shalat sunnah yang dilakukan saat terjadi gerhana bulan disebut shalat...",
    pilihan: ["Kusuf", "Khusuf", "Istisqa", "Tarawih"],
    kunci: 1,
    pembahasan: "Shalat gerhana bulan disebut Khusuf (dengan huruf Kha), sedangkan gerhana matahari disebut Kusuf (dengan huruf Kaf)."
  },
  {
    id: 4,
    kelas: "8",
    semester: "1",
    materi: "Akhlak",
    pertanyaan: "Berikut ini yang merupakan dampak negatif meminum minuman keras (khamr) bagi kesehatan akal adalah...",
    pilihan: ["Menghilangkan kesadaran dan merusak sel otak", "Menambah daya konsentrasi belajar", "Mempererat tali silaturahmi", "Meningkatkan nafsu makan"],
    kunci: 0,
    pembahasan: "Khamr secara bahasa berarti penutup akal, yang menyebabkan peminumnya hilang kesadaran dan dapat melakukan tindak kejahatan."
  },
  {
    id: 5,
    kelas: "9",
    semester: "1",
    materi: "Hari Akhir",
    pertanyaan: "Hari dibangkitkannya seluruh manusia dari alam kubur setelah tiupan sangkakala kedua dinamakan...",
    pilihan: ["Yaumul Ba'ats", "Yaumul Mahsyar", "Yaumul Hisab", "Yaumul Mizan"],
    kunci: 0,
    pembahasan: "Yaumul Ba'ats adalah hari kebangkitan manusia dari kuburnya untuk mempertanggungjawabkan seluruh amal perbuatan."
  },
  {
    id: 6,
    kelas: "9",
    semester: "1",
    materi: "Qurban & Aqiqah",
    pertanyaan: "Jumlah kambing yang disembelih untuk aqiqah anak laki-laki menurut sunnah Rasulullah SAW adalah...",
    pilihan: ["1 Ekor", "2 Ekor", "3 Ekor", "1 Ekor Sapi"],
    kunci: 1,
    pembahasan: "Menurut hadis riwayat Tirmidzi, aqiqah anak laki-laki adalah 2 ekor kambing yang sepadan, dan untuk anak perempuan 1 ekor kambing."
  }
];

const INITIAL_LMS: LmsPaket[] = [
  {
    id: "lms-7",
    kelas: "7",
    semester: "1",
    judul: "Paket CBT PAI Kelas VII: Sumatif Thaharah & Asmaul Husna",
    materi: "Thaharah & Akidah",
    deskripsi: "Ujian Berbasis Komputer (CBT) mencakup bank soal pilihan ganda, uraian essay, timer ujian, dan evaluasi otomatis.",
    videoCount: 2,
    kuisCount: 5,
    status: "Aktif"
  },
  {
    id: "lms-8",
    kelas: "8",
    semester: "1",
    judul: "Paket CBT PAI Kelas VIII: Sumatif Shalat Sunnah & Akhlak Terpuji",
    materi: "Fikih Ibadah & Akhlak",
    deskripsi: "Ujian Berbasis Komputer (CBT) shalat gerhana/istisqa, pencegahan khamr & judi online, dan rekap skor otomatis.",
    videoCount: 2,
    kuisCount: 5,
    status: "Aktif"
  },
  {
    id: "lms-9",
    kelas: "9",
    semester: "1",
    judul: "Paket CBT PAI Kelas IX: Sumatif Iman Hari Akhir & Fikih Qurban",
    materi: "Akidah & Fikih Ibadah",
    deskripsi: "Ujian Berbasis Komputer (CBT) asesmen sumatif akhir jenjang, pembahasan kiamat kubra, dan fikih penyembelihan qurban.",
    videoCount: 2,
    kuisCount: 5,
    status: "Aktif"
  }
];

export default function MediaAjarView({
  guruNama = "Sadiqul Alim, S.Pd.I.",
  namaSekolah = "UPT SMPN 2 REBANG TANGKAS",
  classes = []
}: MediaAjarViewProps) {
  // Navigation & Category states
  const [activeCategory, setActiveCategory] = useState<ActiveCategory>("overview");
  const [selectedKelas, setSelectedKelas] = useState<KelasFilter>("SEMUA");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // ==================== DATA STATES (WITH PERSISTENCE) ====================
  const [videos, setVideos] = useState<VideoItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_VIDEOS);
      if (saved) {
        const parsed: VideoItem[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((v) => ({
            ...v,
            videoUrl: isPlaceholderVideoUrl(v.videoUrl)
              ? VERIFIED_PAI_YOUTUBE_VIDEOS[v.id] ||
                getDefaultPaiYoutubeUrl(v.kelas, `${v.judul} ${v.materi}`)
              : v.videoUrl
          }));
        }
      }
    } catch (e) {
      console.error("Error reading saved videos:", e);
    }
    return INITIAL_VIDEOS;
  });

  const [quizzes, setQuizzes] = useState<QuizQuestion[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_QUIZZES);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error("Error reading saved quizzes:", e);
    }
    return INITIAL_QUIZZES;
  });

  const [lmsList, setLmsList] = useState<LmsPaket[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LMS);
      if (saved) {
        const parsed: LmsPaket[] = JSON.parse(saved);
        return parsed.map((item) => {
          const defaultCbt = INITIAL_LMS.find((d) => d.id === item.id);
          if (defaultCbt && item.judul.startsWith("Paket Pembelajaran PAI")) {
            return {
              ...item,
              judul: defaultCbt.judul,
              deskripsi: defaultCbt.deskripsi
            };
          }
          return item;
        });
      }
    } catch (e) {
      console.error("Error reading saved cbt:", e);
    }
    return INITIAL_LMS;
  });

  // Save to localStorage whenever data changes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_VIDEOS, JSON.stringify(videos));
    } catch (e) {}
  }, [videos]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_QUIZZES, JSON.stringify(quizzes));
    } catch (e) {}
  }, [quizzes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_LMS, JSON.stringify(lmsList));
    } catch (e) {}
  }, [lmsList]);

  // ==================== VIDEO PLAYER STATES ====================
  const [activeVideo, setActiveVideo] = useState<VideoItem>(() => videos[0] || INITIAL_VIDEOS[0]);
  const [videoAutoPlay, setVideoAutoPlay] = useState<boolean>(false);
  const [isUploadingVideo, setIsUploadingVideo] = useState<boolean>(false);
  const [videoViewerModalData, setVideoViewerModalData] = useState<MediaViewerData | null>(null);
  const [videoRightTab, setVideoRightTab] = useState<"playlist" | "shared">("playlist");

  // ==================== CBT SCREEN STATES ====================
  const [cbtStatusFilter, setCbtStatusFilter] = useState<"SEMUA" | "Aktif" | "Draft">("SEMUA");

  // ==================== GAME STATES ====================
  const [activeGameType, setActiveGameType] = useState<"kuis" | "tebak">("kuis");
  const [currentQuizIdx, setCurrentQuizIdx] = useState<number>(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState<number>(0);
  const [quizFinished, setQuizFinished] = useState<boolean>(false);
  const [showExplanation, setShowExplanation] = useState<boolean>(false);

  // ==================== MODAL STATES ====================
  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState<boolean>(false);
  const [monitorFilterType, setMonitorFilterType] = useState<"ALL" | "video" | "game" | "lms">("ALL");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Currently Editing Item
  const [editingItemType, setEditingItemType] = useState<"video" | "game" | "lms">("video");
  const [editingVideo, setEditingVideo] = useState<VideoItem | null>(null);
  const [editingQuiz, setEditingQuiz] = useState<QuizQuestion | null>(null);
  const [editingLms, setEditingLms] = useState<LmsPaket | null>(null);

  // ==================== WAYGROUND LMS INTERACTIVE STATES ====================
  const [gamePinInput, setGamePinInput] = useState<string>("");

  // 1. CBT Live Simulation Modal States
  const [isWaygroundGameOpen, setIsWaygroundGameOpen] = useState<boolean>(false);
  const [waygroundGamePin, setWaygroundGamePin] = useState<string>("842 109");
  const [waygroundSelectedPaket, setWaygroundSelectedPaket] = useState<LmsPaket | null>(null);
  const [waygroundPhase, setWaygroundPhase] = useState<"lobby" | "game" | "podium">("lobby");
  const [waygroundScore, setWaygroundScore] = useState<number>(0);
  const [waygroundSound, setWaygroundSound] = useState<boolean>(true);
  const [waygroundCorrectCount, setWaygroundCorrectCount] = useState<number>(0);
  const [simGradableCount, setSimGradableCount] = useState<number>(0);
  const [simCurrentIdx, setSimCurrentIdx] = useState<number>(0);
  const [simAnswersMap, setSimAnswersMap] = useState<Record<string, Record<string, any>>>({});
  const [simFlaggedSet, setSimFlaggedSet] = useState<Set<string>>(new Set());
  const [simSecondsLeft, setSimSecondsLeft] = useState<number>(15 * 60);
  const [simShowExplanation, setSimShowExplanation] = useState<boolean>(true);

  // 2. Wayground PR (Homework) Modal
  const [isAssignPrOpen, setIsAssignPrOpen] = useState<boolean>(false);
  const [assignPrPaket, setAssignPrPaket] = useState<LmsPaket | null>(null);
  const [assignPrKelas, setAssignPrKelas] = useState<"7" | "8" | "9">("7");
  const [assignPrDeadline, setAssignPrDeadline] = useState<string>("2026-11-20T23:59");
  const [assignPrAttempts, setAssignPrAttempts] = useState<string>("Bebas (Tanpa Batas)");
  const [assignPrShuffle, setAssignPrShuffle] = useState<boolean>(false);
  const [assignPrShowExplanations, setAssignPrShowExplanations] = useState<boolean>(true);

  // 3. Ruang Belajar Mandiri LMS (Digital Classroom) Modal
  const [isDigitalClassOpen, setIsDigitalClassOpen] = useState<boolean>(false);
  const [activeDigitalClassPaket, setActiveDigitalClassPaket] = useState<LmsPaket | null>(null);
  const [digitalClassActiveTab, setDigitalClassActiveTab] = useState<"modul" | "video" | "kuis" | "tugas">("modul");
  const [dcCurrentIdx, setDcCurrentIdx] = useState<number>(0);
  const [dcAnswersMap, setDcAnswersMap] = useState<Record<string, Record<string, any>>>({});
  const [dcFlaggedSet, setDcFlaggedSet] = useState<Set<string>>(new Set());
  const [dcSecondsLeft, setDcSecondsLeft] = useState<number>(15 * 60);
  const [dcFinished, setDcFinished] = useState<boolean>(false);
  const [dcCorrectCount, setDcCorrectCount] = useState<number>(0);
  const [dcGradableCount, setDcGradableCount] = useState<number>(0);

  // ==================== SHARE KE DASHBOARD SISWA STATES ====================
  const [sharedToSiswaList, setSharedToSiswaList] = useState<SharedMediaAjarItem[]>(() =>
    SharedMediaAjarStorage.getSharedItems()
  );
  const [sharedSubmissions, setSharedSubmissions] = useState<SharedMediaSubmission[]>(() =>
    SharedMediaAjarStorage.getSubmissions()
  );
  const [isShareSiswaModalOpen, setIsShareSiswaModalOpen] = useState<boolean>(false);
  const [isMonitorSharedModalOpen, setIsMonitorSharedModalOpen] = useState<boolean>(false);
  const [shareDraftType, setShareDraftType] = useState<"lms" | "game" | "video">("lms");
  const [shareDraftSourceId, setShareDraftSourceId] = useState<string>("");
  const [shareDraftJudul, setShareDraftJudul] = useState<string>("");
  const [shareDraftMateri, setShareDraftMateri] = useState<string>("");
  const [shareDraftDeskripsi, setShareDraftDeskripsi] = useState<string>("");
  const [shareDraftKelas, setShareDraftKelas] = useState<"SEMUA" | "7" | "8" | "9">("7");
  const [shareDraftRombel, setShareDraftRombel] = useState<string>("SEMUA");
  const [shareDraftDeadline, setShareDraftDeadline] = useState<string>("2026-11-20T23:59");
  const [shareDraftInstruksi, setShareDraftInstruksi] = useState<string>("");
  const [shareDraftVideoData, setShareDraftVideoData] = useState<VideoItem | null>(null);
  const [shareDraftSoalList, setShareDraftSoalList] = useState<SharedMediaSoalItem[]>([]);
  const [selectedMonitorMediaId, setSelectedMonitorMediaId] = useState<string>("");

  useEffect(() => {
    const syncShared = () => {
      setSharedToSiswaList(SharedMediaAjarStorage.getSharedItems());
      setSharedSubmissions(SharedMediaAjarStorage.getSubmissions());
    };
    window.addEventListener(SHARED_MEDIA_UPDATED_EVENT, syncShared);
    window.addEventListener("storage", syncShared);
    return () => {
      window.removeEventListener(SHARED_MEDIA_UPDATED_EVENT, syncShared);
      window.removeEventListener("storage", syncShared);
    };
  }, []);

  // ==================== LMS SOAL MANAGEMENT STATES (FOR EDIT MODAL) ====================
  const [lmsEditingSoalList, setLmsEditingSoalList] = useState<LmsSoalItem[]>([]);
  const [lmsActiveSoalTab, setLmsActiveSoalTab] = useState<"list" | "input" | "upload">("list");
  const [lmsFilterSoalType, setLmsFilterSoalType] = useState<"semua" | SharedMediaSoalType>("semua");
  const [isInlineAddingSoal, setIsInlineAddingSoal] = useState<boolean>(false);

  // New Question Form state (All 6 CBT Question Types)
  const [lmsNewSoalType, setLmsNewSoalType] = useState<SharedMediaSoalType>("pilihan_ganda");
  const [lmsNewQuestion, setLmsNewQuestion] = useState<string>("");
  const [lmsNewOptions, setLmsNewOptions] = useState<string[]>(["", "", "", ""]);
  const [lmsNewKey, setLmsNewKey] = useState<number>(0);
  const [lmsNewKompleksKeys, setLmsNewKompleksKeys] = useState<number[]>([0]);
  const [lmsNewBenarSalahKey, setLmsNewBenarSalahKey] = useState<"BENAR" | "SALAH">("BENAR");
  const [lmsNewPasanganJodoh, setLmsNewPasanganJodoh] = useState<{ left: string; right: string }[]>([
    { left: "", right: "" },
    { left: "", right: "" },
    { left: "", right: "" }
  ]);
  const [lmsNewIsianKey, setLmsNewIsianKey] = useState<string>("");
  const [lmsNewEssayKey, setLmsNewEssayKey] = useState<string>("");
  const [lmsNewPembahasan, setLmsNewPembahasan] = useState<string>("");
  const [lmsNewBobot, setLmsNewBobot] = useState<number>(20);
  const [lmsNewGambarUrl, setLmsNewGambarUrl] = useState<string>("");
  const [lmsNewDalilArab, setLmsNewDalilArab] = useState<string>("");
  const [lmsNewDalilTerjemahan, setLmsNewDalilTerjemahan] = useState<string>("");

  // Upload/Import Soal state
  const [lmsUploadText, setLmsUploadText] = useState<string>("");
  const [lmsUploadedFileName, setLmsUploadedFileName] = useState<string>("");
  const [lmsIsParsingUpload, setLmsIsParsingUpload] = useState<boolean>(false);
  const [lmsUploadedDrafts, setLmsUploadedDrafts] = useState<ParsedCbtQuestionDraft[] | null>(null);
  const [lmsUploadWarnings, setLmsUploadWarnings] = useState<string[]>([]);
  const [lmsUploadRichContext, setLmsUploadRichContext] = useState<ParseRichContext | null>(null);

  // ==================== FORM INPUT / UPLOAD STATES ====================
  const [uploadCategory, setUploadCategory] = useState<"video" | "game" | "lms">("video");
  const [formKelas, setFormKelas] = useState<"7" | "8" | "9">("7");
  const [formSemester, setFormSemester] = useState<"1" | "2">("1");
  const [formJudul, setFormJudul] = useState<string>("");
  const [formMateri, setFormMateri] = useState<string>("");
  const [formDalil, setFormDalil] = useState<string>("");
  const [formTerjemahan, setFormTerjemahan] = useState<string>("");
  const [formDeskripsi, setFormDeskripsi] = useState<string>("");
  const [formVideoUrl, setFormVideoUrl] = useState<string>("");
  const [formDurasi, setFormDurasi] = useState<string>("08:00");
  const [formQuizOptions, setFormQuizOptions] = useState<string[]>(["Opsi A", "Opsi B", "Opsi C", "Opsi D"]);
  const [formQuizKey, setFormQuizKey] = useState<number>(0);
  const [formQuizExplanation, setFormQuizExplanation] = useState<string>("");
  const [uploadedFileName, setUploadedFileName] = useState<string>("");

  // ==================== AI GENERATOR STATES ====================
  const [aiKelas, setAiKelas] = useState<"7" | "8" | "9">("7");
  const [aiSemester, setAiSemester] = useState<"1" | "2">("1");
  const [aiMateriSelection, setAiMateriSelection] = useState<string>("");
  const [aiCustomTopic, setAiCustomTopic] = useState<string>("");
  const [aiMediaType, setAiMediaType] = useState<"semua" | "video" | "game" | "lms">("semua");
  const [aiIsGenerating, setAiIsGenerating] = useState<boolean>(false);
  const [aiStep, setAiStep] = useState<string>("");
  const [aiProgress, setAiProgress] = useState<number>(0);

  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  } | null>(null);

  // Notification helper
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // iFrame-safe Clipboard Copy Helper
  const copyTextSafely = async (text: string, successMessage: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showToast(successMessage);
        return;
      }
    } catch {
      // Fallback to execCommand below
    }
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      showToast(successMessage);
    } catch {
      showToast("Salin manual: " + text);
    }
  };

  // Filtered lists
  const filteredVideos = videos.filter((v) => {
    const matchKelas = selectedKelas === "SEMUA" || v.kelas === selectedKelas;
    const matchSearch =
      v.judul.toLowerCase().includes(searchQuery.toLowerCase()) ||
      v.materi.toLowerCase().includes(searchQuery.toLowerCase());
    return matchKelas && matchSearch;
  });

  useEffect(() => {
    if (filteredVideos.length > 0 && !filteredVideos.some((v) => v.id === activeVideo?.id)) {
      setActiveVideo(filteredVideos[0]);
      setVideoAutoPlay(false);
    }
  }, [selectedKelas, filteredVideos.length]);

  const filteredQuizzes = quizzes.filter((q) => {
    const matchKelas = selectedKelas === "SEMUA" || q.kelas === selectedKelas;
    const matchSearch =
      q.pertanyaan.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.materi.toLowerCase().includes(searchQuery.toLowerCase());
    return matchKelas && matchSearch;
  });

  const filteredLms = lmsList.filter((m) => {
    const matchKelas = selectedKelas === "SEMUA" || m.kelas === selectedKelas;
    const matchStatus = cbtStatusFilter === "SEMUA" || m.status === cbtStatusFilter;
    const matchSearch =
      m.judul.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.materi.toLowerCase().includes(searchQuery.toLowerCase());
    return matchKelas && matchStatus && matchSearch;
  });

  const sharedVideos = useMemo(
    () => sharedToSiswaList.filter((item) => item.type === "video"),
    [sharedToSiswaList]
  );

  const sharedCbtItems = useMemo(
    () => sharedToSiswaList.filter((item) => item.type === "lms"),
    [sharedToSiswaList]
  );

  const sharedGameItems = useMemo(
    () => sharedToSiswaList.filter((item) => item.type === "game"),
    [sharedToSiswaList]
  );

  const paiGamesCount = useMemo(() => {
    try {
      return PaiGameOfflineStore.getGames("guru").length;
    } catch {
      return 0;
    }
  }, [activeCategory]);

  const handleSwitchCategory = (cat: ActiveCategory) => {
    setActiveCategory(cat);
    setSearchQuery("");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const openMonitorForType = (type: "ALL" | "video" | "game" | "lms") => {
    setMonitorFilterType(type);
    const firstMatch =
      type === "ALL"
        ? sharedToSiswaList[0]
        : sharedToSiswaList.find((item) => item.type === type) || sharedToSiswaList[0];
    setSelectedMonitorMediaId(firstMatch?.id || "");
    setIsMonitorSharedModalOpen(true);
  };

  // Get pre-loaded topics for chosen AI Class
  const classCurriculum = DEFAULT_KURIKULUM_PAI_SMP.find((k) => k.kelas === aiKelas);
  const availableTopics = classCurriculum?.materiList || [];

  // ==================== CRUD HANDLERS ====================

  // Open Create Modal
  const handleOpenUploadModal = (category: "video" | "game" | "lms" = "video") => {
    setUploadCategory(category);
    setFormKelas(selectedKelas === "SEMUA" ? "7" : selectedKelas);
    setFormSemester("1");
    setFormJudul("");
    setFormMateri("");
    setFormDalil("");
    setFormTerjemahan("");
    setFormDeskripsi("");
    setFormVideoUrl("");
    setFormDurasi("08:00");
    setFormQuizOptions(["Opsi A", "Opsi B", "Opsi C", "Opsi D"]);
    setFormQuizKey(0);
    setFormQuizExplanation("");
    setUploadedFileName("");
    setIsUploadModalOpen(true);
  };

  const handleUploadVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);

    const isVideoFile =
      file.type.startsWith("video/") ||
      /\.(mp4|webm|ogg|mov|m4v)$/i.test(file.name);

    if (isVideoFile) {
      setIsUploadingVideo(true);
      try {
        const [storedUrl, detectedDurasi] = await Promise.all([
          saveVideoBlob(file),
          extractVideoDuration(file)
        ]);
        setFormVideoUrl(storedUrl);
        setFormDurasi(detectedDurasi);
        if (!formJudul.trim()) {
          setFormJudul(file.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " "));
        }
        showToast(`✓ Video "${file.name}" siap diputar langsung di pemutar aplikasi!`);
      } catch {
        showToast("Gagal membaca berkas video. Pastikan format MP4/WebM/OGG valid.");
      } finally {
        setIsUploadingVideo(false);
      }
    } else {
      showToast(`Berkas lampiran "${file.name}" dipilih.`);
    }
  };

  // Submit Create
  const handleSaveNewMedia = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formJudul.trim()) {
      showToast("Harap masukkan judul media ajar terlebih dahulu!");
      return;
    }

    if (uploadCategory === "video") {
      const cleanedUrl = formVideoUrl.trim();
      const newVideo: VideoItem = {
        id: "vid-" + Date.now(),
        judul: formJudul,
        kelas: formKelas,
        semester: formSemester,
        durasi: formDurasi || "08:00",
        materi: formMateri || "Materi PAI",
        dalil: formDalil || "QS. Al-Baqarah: 222",
        terjemahan: formTerjemahan || "Sesungguhnya Allah menyukai orang-orang yang bertaubat dan menyukai orang-orang yang mensucikan diri.",
        naskah: formDeskripsi || "Naskah video pembelajaran PAI terpadu.",
        videoUrl: isPlaceholderVideoUrl(cleanedUrl)
          ? getDefaultPaiYoutubeUrl(formKelas, `${formJudul} ${formMateri}`)
          : cleanedUrl,
        thumbnailColor: "from-sky-600 to-indigo-700",
        isCustom: true
      };
      setVideos([newVideo, ...videos]);
      setActiveVideo(newVideo);
      setVideoAutoPlay(true);
      setActiveCategory("video");
      showToast(`Video materi Kelas ${formKelas} berhasil diunggah dan siap diputar!`);
    } else if (uploadCategory === "game") {
      const newQuiz: QuizQuestion = {
        id: Date.now(),
        kelas: formKelas,
        semester: formSemester,
        materi: formMateri || "Kuis PAI",
        pertanyaan: formJudul,
        pilihan: formQuizOptions,
        kunci: formQuizKey,
        pembahasan: formQuizExplanation || "Pembahasan dalil naqli materi.",
        isCustom: true
      };
      setQuizzes([newQuiz, ...quizzes]);
      showToast(`Soal game kuis Kelas ${formKelas} berhasil ditambahkan!`);
    } else if (uploadCategory === "lms") {
      const defaultSoal = getDefaultSoalForLms(formKelas, formMateri || "Materi PAI");
      const newLms: LmsPaket = {
        id: "lms-" + Date.now(),
        kelas: formKelas,
        semester: formSemester,
        judul: formJudul,
        materi: formMateri || "Materi PAI",
        deskripsi: formDeskripsi || "Paket Ujian Berbasis Komputer (CBT) PAI terpadu.",
        videoCount: 1,
        kuisCount: defaultSoal.length,
        status: "Aktif",
        isCustom: true,
        soalList: defaultSoal
      };
      setLmsList([newLms, ...lmsList]);
      showToast(`Paket Ujian CBT Kelas ${formKelas} (${defaultSoal.length} soal) berhasil diterbitkan!`);
    }

    setIsUploadModalOpen(false);
  };

  // Open Edit Modal for Video
  const handleEditVideo = (v: VideoItem) => {
    setEditingItemType("video");
    setEditingVideo(v);
    setFormKelas(v.kelas);
    setFormSemester(v.semester);
    setFormJudul(v.judul);
    setFormMateri(v.materi);
    setFormDalil(v.dalil);
    setFormTerjemahan(v.terjemahan);
    setFormDeskripsi(v.naskah);
    setFormVideoUrl(isPlaceholderVideoUrl(v.videoUrl) ? "" : v.videoUrl);
    setFormDurasi(v.durasi);
    setUploadedFileName(isIndexedDbVideoUrl(v.videoUrl) ? "Video Lokal Tersimpan" : "");
    setIsEditModalOpen(true);
  };

  // Open Edit Modal for Quiz
  const handleEditQuiz = (q: QuizQuestion) => {
    setEditingItemType("game");
    setEditingQuiz(q);
    setFormKelas(q.kelas);
    setFormJudul(q.pertanyaan);
    setFormMateri(q.materi);
    setFormQuizOptions([...q.pilihan]);
    setFormQuizKey(q.kunci);
    setFormQuizExplanation(q.pembahasan);
    setIsEditModalOpen(true);
  };

  // Save Edit
  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingItemType === "video" && editingVideo) {
      const cleanedUrl = formVideoUrl.trim();
      const updatedItem: VideoItem = {
        ...editingVideo,
        judul: formJudul,
        kelas: formKelas,
        semester: formSemester,
        durasi: formDurasi || editingVideo.durasi,
        materi: formMateri,
        dalil: formDalil,
        terjemahan: formTerjemahan,
        naskah: formDeskripsi,
        videoUrl: isPlaceholderVideoUrl(cleanedUrl)
          ? VERIFIED_PAI_YOUTUBE_VIDEOS[editingVideo.id] ||
            getDefaultPaiYoutubeUrl(formKelas, `${formJudul} ${formMateri}`)
          : cleanedUrl
      };
      const updated = videos.map((v) =>
        v.id === editingVideo.id ? updatedItem : v
      );
      setVideos(updated);
      if (activeVideo.id === editingVideo.id) {
        setActiveVideo(updatedItem);
      }
      showToast("Perubahan video pembelajaran berhasil disimpan!");
    } else if (editingItemType === "game" && editingQuiz) {
      const updated = quizzes.map((q) =>
        q.id === editingQuiz.id
          ? {
              ...q,
              pertanyaan: formJudul,
              kelas: formKelas,
              materi: formMateri,
              pilihan: formQuizOptions,
              kunci: formQuizKey,
              pembahasan: formQuizExplanation
            }
          : q
      );
      setQuizzes(updated);
      showToast("Perubahan kuis game edukasi berhasil disimpan!");
    } else if (editingItemType === "lms" && editingLms) {
      const updatedLmsItem: LmsPaket = {
        ...editingLms,
        judul: formJudul,
        kelas: formKelas,
        semester: formSemester,
        materi: formMateri,
        deskripsi: formDeskripsi,
        soalList: lmsEditingSoalList,
        kuisCount: lmsEditingSoalList.length
      };
      const updated = lmsList.map((l) =>
        l.id === editingLms.id ? updatedLmsItem : l
      );
      setLmsList(updated);
      const syncedShared = SharedMediaAjarStorage.syncSharedBySourceId(editingLms.id, {
        judul: formJudul,
        materi: formMateri,
        deskripsi: formDeskripsi,
        soalList: getLmsQuestionsSnapshot(updatedLmsItem)
      });
      setSharedToSiswaList(syncedShared);
      showToast("Perubahan paket CBT & bank soal tersimpan dan disinkronkan ke Dashboard Siswa!");
    }

    setIsEditModalOpen(false);
  };

  // Delete Video
  const handleDeleteVideo = (id: string, judul: string) => {
    setConfirmModal({
      title: "Hapus Video Pembelajaran",
      message: `Apakah Anda yakin ingin menghapus video "${judul}"?`,
      confirmLabel: "Ya, Hapus Video",
      onConfirm: () => {
        const updated = videos.filter((v) => v.id !== id);
        setVideos(updated);
        if (activeVideo.id === id && updated.length > 0) {
          setActiveVideo(updated[0]);
        }
        showToast("Video berhasil dihapus!");
      }
    });
  };

  // Delete Quiz
  const handleDeleteQuiz = (id: number | string) => {
    setConfirmModal({
      title: "Hapus Soal Kuis",
      message: "Apakah Anda yakin ingin menghapus soal game kuis ini?",
      confirmLabel: "Ya, Hapus Soal",
      onConfirm: () => {
        const updated = quizzes.filter((q) => q.id !== id);
        setQuizzes(updated);
        showToast("Soal game kuis berhasil dihapus!");
      }
    });
  };

  // Delete CBT
  const handleDeleteLms = (id: string, judul: string) => {
    setConfirmModal({
      title: "Hapus Paket Ujian CBT",
      message: `Apakah Anda yakin ingin menghapus paket Ujian CBT "${judul}"?`,
      confirmLabel: "Ya, Hapus Paket",
      onConfirm: () => {
        const updated = lmsList.filter((l) => l.id !== id);
        setLmsList(updated);
        showToast("Paket Ujian CBT berhasil dihapus!");
      }
    });
  };

  // Default Soal Generator for Class
  const getDefaultSoalForLms = (kelas: "7" | "8" | "9", materi: string): LmsSoalItem[] => {
    if (kelas === "7") {
      return [
        {
          id: "pg-7-1",
          tipe: "pilihan_ganda",
          pertanyaan: "Najis yang cara mensucikannya cukup dengan memercikkan air bersih ke bagian yang terkena najis adalah...",
          pilihan: ["Najis Mukhaffafah (Ringan)", "Najis Mutawassithah (Sedang)", "Najis Mughalladhah (Berat)", "Najis Hukmiyah"],
          kunci: 0,
          pembahasan: "HR. Abu Dawud & An-Nasa'i: Kencing bayi laki-laki yang belum makan makanan dipercikkan air."
        },
        {
          id: "pg-7-2",
          tipe: "pilihan_ganda",
          pertanyaan: "Makna Asmaul Husna Al-Alim dalam kehidupan sehari-hari mengajarkan kita untuk...",
          pilihan: ["Bersikap sombong atas ilmu", "Selalu jujur karena Allah Maha Mengetahui", "Menyembunyikan kebenaran", "Merasa paling pandai di kelas"],
          kunci: 1,
          pembahasan: "QS. Al-Baqarah: 29: Dan Dia Maha Mengetahui segala sesuatu."
        },
        {
          id: "pg-7-3",
          tipe: "pilihan_ganda",
          pertanyaan: "Alat bersuci pengganti air apabila sakit parah atau tidak ada air sama sekali adalah...",
          pilihan: ["Debu tanah yang suci (Tayamum)", "Kain basah bernoda", "Minyak wangi", "Air kelapa muda"],
          kunci: 0,
          pembahasan: "QS. Al-Maidah: 6: Maka bertayamumlah dengan debu yang baik (suci)..."
        },
        {
          id: "ess-7-1",
          tipe: "essay",
          pertanyaan: "Jelaskan perbedaan antara najis mukhaffafah, mutawassithah, dan mughalladhah beserta contoh dan cara mensucikannya!",
          kunciEssay: "Mukhaffafah (ringan): kencing bayi laki-laki ASI dipercikkan air. Mutawassithah (sedang): darah/kotoran dibasuh hingga hilang rasa, bau, warna. Mughalladhah (berat): liur anjing/babi dibasuh 7 kali salah satunya dengan tanah.",
          pembahasan: "Pedoman penskoran: Menyebutkan 3 jenis najis secara lengkap (skor 30), contoh (skor 30), cara bersuci (skor 40).",
          bobotNilai: 50
        },
        {
          id: "ess-7-2",
          tipe: "essay",
          pertanyaan: "Bagaimana cara seorang muslim menerapkan sikap muraqabah (merasa diawasi oleh Allah SWT) saat menghadapi ujian di sekolah?",
          kunciEssay: "Tidak menyontek, percaya pada kemampuan diri sendiri, senantiasa berbuat jujur walau pengawas tidak melihat karena yakin Allah Maha Melihat.",
          pembahasan: "Pedoman penskoran: Mengaitkan sikap muraqabah dengan kejujuran akademis.",
          bobotNilai: 50
        }
      ];
    } else if (kelas === "8") {
      return [
        {
          id: "pg-8-1",
          tipe: "pilihan_ganda",
          pertanyaan: "Shalat sunnah yang dikerjakan ketika terjadi fenomena gerhana bulan disebut shalat...",
          pilihan: ["Shalat Kusuf", "Shalat Khusuf", "Shalat Istisqa", "Shalat Tarawih"],
          kunci: 1,
          pembahasan: "HR. Bukhari & Muslim: Kusuf untuk gerhana matahari, sedangkan Khusuf untuk gerhana bulan."
        },
        {
          id: "pg-8-2",
          tipe: "pilihan_ganda",
          pertanyaan: "Hukum meminum minuman keras (khamr) dan bermain judi online dalam Islam menurut QS. Al-Maidah: 90 adalah...",
          pilihan: ["Makruh tanzih", "Haram mutlak perbuatan setan", "Mubah jika tidak mabuk", "Boleh untuk hiburan semata"],
          kunci: 1,
          pembahasan: "QS. Al-Maidah: 90: Khamr, judi, berhala adalah najis perbuatan setan, maka jauhilah."
        },
        {
          id: "ess-8-1",
          tipe: "essay",
          pertanyaan: "Uraikan 3 dampak negatif bahaya judi online dan minuman keras bagi masa depan generasi muda menurut pandangan Islam!",
          kunciEssay: "Merusak akal dan kesehatan fisik, menghancurkan masa depan finansial, serta memicu permusuhan dan kebencian antar sesama.",
          pembahasan: "Bobot nilai: 50 poin.",
          bobotNilai: 50
        },
        {
          id: "ess-8-2",
          tipe: "essay",
          pertanyaan: "Jelaskan tata cara pelaksanaan shalat sunnah gerhana bulan (khusuf) yang membedakannya dengan shalat sunnah biasa!",
          kunciEssay: "2 rakaat dengan 4 kali berdiri dan 4 kali ruku' (2 ruku' per rakaat), dianjurkan berjamaah dan diakhiri dengan khutbah.",
          pembahasan: "Bobot nilai: 50 poin.",
          bobotNilai: 50
        }
      ];
    } else {
      return [
        {
          id: "pg-9-1",
          tipe: "pilihan_ganda",
          pertanyaan: "Beriman kepada Hari Akhir (Hari Kiamat) menempati urutan rukun iman yang ke...",
          pilihan: ["Ketiga", "Keempat", "Kelima", "Keenam"],
          kunci: 2,
          pembahasan: "Hadis Jibril: Iman itu engkau percaya kepada Allah, Malaikat-Nya, Kitab-Nya, Rasul-Nya, Hari Akhir..."
        },
        {
          id: "pg-9-2",
          tipe: "pilihan_ganda",
          pertanyaan: "Waktu pelaksanaan penyembelihan hewan qurban yang disyariatkan dalam Islam adalah...",
          pilihan: ["10 Dzulhijjah & hari Tasyrik (11, 12, 13 Dzulhijjah)", "Hanya pada 1 Syawal", "Sepanjang bulan Ramadhan", "Malam tahun baru Hijriyah"],
          kunci: 0,
          pembahasan: "HR. Ahmad: Semua hari tasyrik adalah hari penyembelihan hewan qurban."
        },
        {
          id: "ess-9-1",
          tipe: "essay",
          pertanyaan: "Jelaskan tahapan peristiwa Hari Akhir mulai dari Yaumul Ba'ats hingga Yaumul Jaza'!",
          kunciEssay: "Yaumul Ba'ats (kebangkitan dari kubur), Yaumul Mahsyar (berkumpul di padang mahsyar), Yaumul Hisab (perhitungan amal), Yaumul Mizan (penimbangan amal), Shirath, dan Yaumul Jaza' (balasan surga/neraka).",
          pembahasan: "Bobot nilai: 50 poin.",
          bobotNilai: 50
        },
        {
          id: "ess-9-2",
          tipe: "essay",
          pertanyaan: "Sebutkan syarat-syarat sah hewan yang boleh dijadikan qurban menurut syariat Islam!",
          kunciEssay: "Termasuk hewan ternak (kambing, domba, sapi, kerbau, unta), cukup umur (musinnah), sehat tidak cacat (tidak buta, tidak pincang, tidak kurus kering).",
          pembahasan: "Bobot nilai: 50 poin.",
          bobotNilai: 50
        }
      ];
    }
  };

  const resetLmsNewSoalDraft = (nextType: SharedMediaSoalType = "pilihan_ganda") => {
    setLmsNewSoalType(nextType);
    setLmsNewQuestion("");
    setLmsNewOptions(["", "", "", ""]);
    setLmsNewKey(0);
    setLmsNewKompleksKeys([0]);
    setLmsNewBenarSalahKey("BENAR");
    setLmsNewPasanganJodoh([
      { left: "", right: "" },
      { left: "", right: "" },
      { left: "", right: "" }
    ]);
    setLmsNewIsianKey("");
    setLmsNewEssayKey("");
    setLmsNewPembahasan("");
    setLmsNewBobot(20);
    setLmsNewGambarUrl("");
    setLmsNewDalilArab("");
    setLmsNewDalilTerjemahan("");
  };

  // Edit LMS
  const handleEditLms = (item: LmsPaket, openInline = false) => {
    setEditingItemType("lms");
    setEditingLms(item);
    setFormKelas(item.kelas);
    setFormSemester(item.semester);
    setFormJudul(item.judul);
    setFormMateri(item.materi);
    setFormDeskripsi(item.deskripsi);

    if (item.soalList && item.soalList.length > 0) {
      setLmsEditingSoalList([...item.soalList]);
    } else {
      setLmsEditingSoalList(getDefaultSoalForLms(item.kelas, item.materi));
    }

    setLmsActiveSoalTab("list");
    setLmsFilterSoalType("semua");
    setIsInlineAddingSoal(openInline);
    resetLmsNewSoalDraft("pilihan_ganda");
    setLmsUploadText("");
    setLmsUploadedFileName("");
    setLmsUploadedDrafts(null);
    setLmsUploadWarnings([]);
    setIsEditModalOpen(true);
  };

  const handleUploadLmsSoalImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Pilih berkas gambar (PNG, JPG, WEBP) untuk ilustrasi soal.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLmsNewGambarUrl(reader.result);
        showToast(`Gambar ilustrasi "${file.name}" berhasil dimuat.`);
      }
    };
    reader.readAsDataURL(file);
  };

  // Soal Management Handlers for LMS Edit (Supports all 6 CBT types)
  const handleAddLmsSoal = () => {
    if (!lmsNewQuestion.trim()) {
      showToast("Teks pertanyaan soal tidak boleh kosong!");
      return;
    }

    const commonExtras = {
      pembahasan: lmsNewPembahasan.trim() || undefined,
      bobotNilai: lmsNewBobot || 20,
      gambarUrl: lmsNewGambarUrl.trim() || undefined,
      dalilArab: lmsNewDalilArab.trim() || undefined,
      dalilTerjemahan: lmsNewDalilTerjemahan.trim() || undefined
    };

    if (lmsNewSoalType === "pilihan_ganda") {
      const validOptions = lmsNewOptions.map((o) => o.trim()).filter(Boolean);
      if (validOptions.length < 2) {
        showToast("Pilihan Ganda harus memiliki minimal 2 pilihan jawaban yang terisi!");
        return;
      }
      const newSoal: LmsSoalItem = {
        id: "pg-" + Date.now(),
        tipe: "pilihan_ganda",
        pertanyaan: lmsNewQuestion.trim(),
        pilihan: lmsNewOptions.map((o, idx) => o.trim() || `Pilihan ${String.fromCharCode(65 + idx)}`),
        kunci: lmsNewKey,
        ...commonExtras,
        pembahasan: commonExtras.pembahasan || "Pembahasan materi terpadu."
      };
      setLmsEditingSoalList((prev) => [...prev, newSoal]);
      showToast("✓ Soal Pilihan Ganda berhasil ditambahkan ke bank soal!");
    } else if (lmsNewSoalType === "pilihan_ganda_kompleks") {
      const validOptions = lmsNewOptions.map((o) => o.trim()).filter(Boolean);
      if (validOptions.length < 2) {
        showToast("PG Kompleks minimal memiliki 2 pilihan jawaban terisi!");
        return;
      }
      const cleanKeys = Array.from(new Set<number>(lmsNewKompleksKeys)).filter(
        (k: number) => k >= 0 && k < lmsNewOptions.length
      );
      if (cleanKeys.length === 0) {
        showToast("Tandai minimal 1 jawaban benar untuk PG Kompleks!");
        return;
      }
      const newSoal: LmsSoalItem = {
        id: "pgk-" + Date.now(),
        tipe: "pilihan_ganda_kompleks",
        pertanyaan: lmsNewQuestion.trim(),
        pilihan: lmsNewOptions.map((o, idx) => o.trim() || `Opsi ${String.fromCharCode(65 + idx)}`),
        kunciKompleks: cleanKeys,
        ...commonExtras,
        pembahasan: commonExtras.pembahasan || "Pembahasan PG Kompleks terpadu."
      };
      setLmsEditingSoalList((prev) => [...prev, newSoal]);
      showToast("✓ Soal Pilihan Ganda Kompleks berhasil ditambahkan!");
    } else if (lmsNewSoalType === "benar_salah") {
      const newSoal: LmsSoalItem = {
        id: "bs-" + Date.now(),
        tipe: "benar_salah",
        pertanyaan: lmsNewQuestion.trim(),
        kunciBenarSalah: lmsNewBenarSalahKey,
        ...commonExtras,
        pembahasan: commonExtras.pembahasan || `Pernyataan bernilai ${lmsNewBenarSalahKey}.`
      };
      setLmsEditingSoalList((prev) => [...prev, newSoal]);
      showToast("✓ Soal Benar / Salah berhasil ditambahkan!");
    } else if (lmsNewSoalType === "menjodohkan") {
      const validPairs = lmsNewPasanganJodoh.filter((p) => p.left.trim() && p.right.trim());
      if (validPairs.length < 2) {
        showToast("Menjodohkan minimal memerlukan 2 pasangan pernyataan & jodohan yang terisi!");
        return;
      }
      const newSoal: LmsSoalItem = {
        id: "jdh-" + Date.now(),
        tipe: "menjodohkan",
        pertanyaan: lmsNewQuestion.trim(),
        pasanganJodoh: validPairs.map((p, idx) => ({
          id: `pair-${Date.now()}-${idx}`,
          kiri: p.left.trim(),
          kanan: p.right.trim()
        })),
        ...commonExtras,
        pembahasan: commonExtras.pembahasan || "Pasangan konsep yang sesuai."
      };
      setLmsEditingSoalList((prev) => [...prev, newSoal]);
      showToast("✓ Soal Menjodohkan berhasil ditambahkan!");
    } else if (lmsNewSoalType === "isian_singkat") {
      if (!lmsNewIsianKey.trim()) {
        showToast("Masukkan kunci jawaban singkat terlebih dahulu!");
        return;
      }
      const parsedKeys = lmsNewIsianKey
        .split("|")
        .map((v) => v.trim())
        .filter(Boolean);
      const newSoal: LmsSoalItem = {
        id: "is-" + Date.now(),
        tipe: "isian_singkat",
        pertanyaan: lmsNewQuestion.trim(),
        kunciIsian: parsedKeys.length > 0 ? parsedKeys : [lmsNewIsianKey.trim()],
        ...commonExtras,
        pembahasan: commonExtras.pembahasan || `Jawaban tepat: ${lmsNewIsianKey.trim()}`
      };
      setLmsEditingSoalList((prev) => [...prev, newSoal]);
      showToast("✓ Soal Isian Singkat berhasil ditambahkan!");
    } else {
      const newSoal: LmsSoalItem = {
        id: "essay-" + Date.now(),
        tipe: "essay",
        pertanyaan: lmsNewQuestion.trim(),
        kunciEssay: lmsNewEssayKey.trim() || "Pedoman penskoran / kunci jawaban uraian.",
        ...commonExtras,
        pembahasan: commonExtras.pembahasan || "Rubrik kriteria penilaian."
      };
      setLmsEditingSoalList((prev) => [...prev, newSoal]);
      showToast("✓ Soal Esai / Uraian berhasil ditambahkan ke bank soal!");
    }

    resetLmsNewSoalDraft(lmsNewSoalType);
    setLmsActiveSoalTab("list");
    setIsInlineAddingSoal(false);
  };

  const handleDeleteLmsSoal = (id: string) => {
    setConfirmModal({
      title: "Hapus Butir Soal",
      message: "Apakah Anda yakin ingin menghapus butir soal ini dari paket CBT?",
      confirmLabel: "Ya, Hapus Soal",
      onConfirm: () => {
        setLmsEditingSoalList((prev) => prev.filter((s) => s.id !== id));
        showToast("Soal berhasil dihapus dari paket CBT.");
      }
    });
  };

  const handleClearAllLmsSoal = () => {
    setConfirmModal({
      title: "Kosongkan Bank Soal Paket",
      message: "Apakah Anda yakin ingin menghapus SELURUH soal dalam paket CBT ini?",
      confirmLabel: "Ya, Hapus Semua",
      onConfirm: () => {
        setLmsEditingSoalList([]);
        showToast("Seluruh soal dalam paket telah dikosongkan.");
      }
    });
  };

  const handleFileUploadSoal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLmsUploadedFileName(file.name);
    setLmsIsParsingUpload(true);
    setLmsUploadWarnings([]);
    try {
      const parsed = await parseCbtQuestionFile(file);
      setLmsUploadText(parsed.extractedText);
      setLmsUploadedDrafts(parsed.questions);
      setLmsUploadWarnings(parsed.warnings);
      setLmsUploadRichContext(parsed.richContext || null);
      if (parsed.questions.length > 0) {
        showToast(
          `✓ ${parsed.questions.length} butir soal terbaca dari ${file.name}! Periksa susunan lalu klik 'Proses & Impor'.`
        );
      } else {
        showToast(
          `Berkas ${file.name} dibaca, silakan periksa format teks atau sesuaikan susunan soal.`
        );
      }
    } catch (err: any) {
      setLmsUploadWarnings([
        err?.message || `Gagal membaca berkas ${file.name}. Pastikan berkas tidak rusak atau terkunci password.`
      ]);
      showToast(`Gagal mengurai berkas ${file.name}.`);
    } finally {
      setLmsIsParsingUpload(false);
      e.target.value = "";
    }
  };

  const handleProcessUploadSoal = () => {
    if (!lmsUploadText.trim() && (!lmsUploadedDrafts || lmsUploadedDrafts.length === 0)) {
      showToast("Silakan pilih berkas Word/PDF atau tempel teks naskah soal terlebih dahulu!");
      return;
    }

    const draftsToImport =
      lmsUploadedDrafts && lmsUploadedDrafts.length > 0
        ? lmsUploadedDrafts
        : parseCbtQuestionText(lmsUploadText, lmsUploadRichContext || undefined);

    if (draftsToImport.length > 0) {
      const converted = draftsToLmsSoalItems(draftsToImport) as LmsSoalItem[];
      setLmsEditingSoalList((prev) => [...prev, ...converted]);
      showToast(`✓ Berhasil mengimpor ${converted.length} butir soal dengan susunan lengkap ke paket CBT!`);
      setLmsActiveSoalTab("list");
      setLmsUploadText("");
      setLmsUploadedFileName("");
      setLmsUploadedDrafts(null);
      setLmsUploadWarnings([]);
      setLmsUploadRichContext(null);
    } else {
      showToast(
        "Pola soal tidak terdeteksi. Pastikan setiap soal diawali nomor (1., 2.) atau tag [ESSAY] / [BENAR_SALAH] / [MENJODOHKAN] / [ISIAN]."
      );
    }
  };

  const mapLmsSoalToUnifiedList = (sourceSoal: LmsSoalItem[]): UnifiedCbtQuestion[] => {
    return sourceSoal.map((s, idx) => {
      const mappedType: CbtUnifiedQuestionType = s.tipe === "essay" ? "esai" : s.tipe;
      const opts = (s.pilihan || []).map((txt, oIdx) => ({
        key: String.fromCharCode(65 + oIdx),
        text: txt
      }));
      const pairs =
        s.tipe === "menjodohkan" && s.pasanganJodoh
          ? s.pasanganJodoh.map((p, _pIdx, all) => ({
              id: p.id,
              left: p.kiri,
              rightPool: Array.from(new Set(all.map((x) => x.kanan).filter(Boolean)))
            }))
          : undefined;
      return {
        id: s.id,
        order: idx + 1,
        type: mappedType,
        text: s.pertanyaan,
        score: s.bobotNilai,
        imageUrl: s.gambarUrl || null,
        quranArabic: s.dalilArab || null,
        quranTranslation: s.dalilTerjemahan || null,
        tableData: (s as any).tableData || null,
        audioUrl: (s as any).audioUrl || null,
        videoUrl: (s as any).videoUrl || null,
        options:
          mappedType === "benar_salah"
            ? [
                { key: "BENAR", text: s.pilihan?.[0] || "Pernyataan Benar / Sesuai" },
                { key: "SALAH", text: s.pilihan?.[1] || "Pernyataan Salah / Tidak Sesuai" }
              ]
            : opts,
        matchingPairs: pairs,
        explanation: s.pembahasan || null
      };
    });
  };

  const simulationSourceSoal = useMemo<LmsSoalItem[]>(() => {
    if (waygroundSelectedPaket?.soalList && waygroundSelectedPaket.soalList.length > 0) {
      return waygroundSelectedPaket.soalList;
    }
    const k = waygroundSelectedPaket?.kelas || "7";
    return getDefaultSoalForLms(k, waygroundSelectedPaket?.materi || "Materi PAI");
  }, [waygroundSelectedPaket]);

  const simulationUnifiedQuestions = useMemo<UnifiedCbtQuestion[]>(
    () => mapLmsSoalToUnifiedList(simulationSourceSoal),
    [simulationSourceSoal]
  );

  const digitalClassSourceSoal = useMemo<LmsSoalItem[]>(() => {
    if (activeDigitalClassPaket?.soalList && activeDigitalClassPaket.soalList.length > 0) {
      return activeDigitalClassPaket.soalList;
    }
    const k = activeDigitalClassPaket?.kelas || "7";
    return getDefaultSoalForLms(k, activeDigitalClassPaket?.materi || "Materi PAI");
  }, [activeDigitalClassPaket]);

  const digitalClassUnifiedQuestions = useMemo<UnifiedCbtQuestion[]>(
    () => mapLmsSoalToUnifiedList(digitalClassSourceSoal),
    [digitalClassSourceSoal]
  );

  // Countdown effect for Unified CBT Simulation
  useEffect(() => {
    if (!isWaygroundGameOpen || waygroundPhase !== "game") return;
    const timerInterval = window.setInterval(() => {
      setSimSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timerInterval);
  }, [isWaygroundGameOpen, waygroundPhase]);

  useEffect(() => {
    if (isWaygroundGameOpen && waygroundPhase === "game" && simSecondsLeft === 0) {
      handleFinishCbtSimulation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simSecondsLeft, isWaygroundGameOpen, waygroundPhase]);

  // Countdown effect for Ruang Belajar CBT Preview
  useEffect(() => {
    if (!isDigitalClassOpen || digitalClassActiveTab !== "kuis" || dcFinished) return;
    const timerInterval = window.setInterval(() => {
      setDcSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timerInterval);
  }, [isDigitalClassOpen, digitalClassActiveTab, dcFinished]);

  useEffect(() => {
    if (isDigitalClassOpen && digitalClassActiveTab === "kuis" && !dcFinished && dcSecondsLeft === 0) {
      handleFinishDigitalClassCbt();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dcSecondsLeft, isDigitalClassOpen, digitalClassActiveTab, dcFinished]);

  // CBT Simulation Actions
  const handleStartLiveGame = (paket?: LmsPaket, customPin?: string) => {
    const targetPaket = paket || lmsList[0] || INITIAL_LMS[0];
    const generatedPin = customPin || `${Math.floor(100 + Math.random() * 900)} ${Math.floor(100 + Math.random() * 900)}`;
    setWaygroundSelectedPaket(targetPaket);
    setWaygroundGamePin(generatedPin);
    setWaygroundPhase("lobby");
    setWaygroundScore(0);
    setWaygroundCorrectCount(0);
    setSimCurrentIdx(0);
    setSimAnswersMap({});
    setSimFlaggedSet(new Set());
    const count =
      targetPaket.soalList && targetPaket.soalList.length > 0
        ? targetPaket.soalList.length
        : getDefaultSoalForLms(targetPaket.kelas, targetPaket.materi).length;
    setSimSecondsLeft(Math.max(5, Math.ceil((count * 90) / 60)) * 60);
    setIsWaygroundGameOpen(true);
  };

  const handleJoinGamePin = () => {
    const cleanPin = gamePinInput.trim() || "842 109";
    const matchedPaket =
      (selectedKelas !== "SEMUA"
        ? lmsList.find((l) => l.kelas === selectedKelas)
        : undefined) ||
      lmsList[0] ||
      INITIAL_LMS[0];
    handleStartLiveGame(matchedPaket, cleanPin);
    setGamePinInput("");
  };

  const handleStartGameplay = () => {
    setSimCurrentIdx(0);
    setSimAnswersMap({});
    setSimFlaggedSet(new Set());
    const durasiMenit = Math.max(5, Math.ceil((simulationUnifiedQuestions.length * 90) / 60));
    setSimSecondsLeft(durasiMenit * 60);
    setWaygroundPhase("game");
  };

  const handleFinishCbtSimulation = () => {
    let correct = 0;
    let gradable = 0;
    simulationSourceSoal.forEach((s) => {
      const ans = simAnswersMap[s.id];
      if (s.tipe === "pilihan_ganda") {
        gradable++;
        const expectedLetter = String.fromCharCode(65 + (typeof s.kunci === "number" ? s.kunci : 0));
        if (ans?.value === expectedLetter) correct++;
      } else if (s.tipe === "pilihan_ganda_kompleks") {
        gradable++;
        const expectedKeys = (s.kunciKompleks || []).map((k) => String.fromCharCode(65 + k)).sort();
        const pickedKeys = Array.isArray(ans?.values) ? [...ans.values].sort() : [];
        if (expectedKeys.length > 0 && JSON.stringify(expectedKeys) === JSON.stringify(pickedKeys)) {
          correct++;
        }
      } else if (s.tipe === "benar_salah") {
        gradable++;
        if (ans?.value && ans.value === (s.kunciBenarSalah || "BENAR")) correct++;
      } else if (s.tipe === "menjodohkan") {
        gradable++;
        const pairs = s.pasanganJodoh || [];
        if (
          pairs.length > 0 &&
          pairs.every(
            (p) =>
              String(ans?.pairs?.[p.id] || "").trim().toLowerCase() ===
              p.kanan.trim().toLowerCase()
          )
        ) {
          correct++;
        }
      } else if (s.tipe === "isian_singkat") {
        gradable++;
        const userTxt = String(ans?.text || "").trim().toLowerCase();
        const keys = (Array.isArray(s.kunciIsian)
          ? s.kunciIsian
          : String(s.kunciIsian || "").split("|")
        )
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean);
        if (userTxt && keys.includes(userTxt)) correct++;
      }
    });

    const denominator = Math.max(1, gradable);
    const pct = Math.round((correct / denominator) * 100);
    setWaygroundCorrectCount(correct);
    setSimGradableCount(gradable);
    setWaygroundScore(pct * 45);
    setWaygroundPhase("podium");
  };

  const getLmsQuestionsSnapshot = (paket: LmsPaket): SharedMediaSoalItem[] => {
    const source =
      paket.soalList && paket.soalList.length > 0
        ? paket.soalList
        : getDefaultSoalForLms(paket.kelas, paket.materi);
    return source.map((s) => ({
      id: s.id,
      tipe: s.tipe,
      pertanyaan: s.pertanyaan,
      pilihan: s.pilihan,
      kunci: s.kunci,
      kunciKompleks: s.kunciKompleks,
      kunciBenarSalah: s.kunciBenarSalah,
      pasanganJodoh: s.pasanganJodoh,
      kunciIsian: s.kunciIsian,
      kunciEssay: s.kunciEssay,
      pembahasan: s.pembahasan,
      bobotNilai: s.bobotNilai,
      gambarUrl: s.gambarUrl,
      dalilArab: s.dalilArab,
      dalilTerjemahan: s.dalilTerjemahan,
      tableData: (s as any).tableData,
      audioUrl: (s as any).audioUrl,
      videoUrl: (s as any).videoUrl
    }));
  };

  const handleOpenShareLms = (paket: LmsPaket) => {
    setShareDraftType("lms");
    setShareDraftSourceId(paket.id);
    setShareDraftJudul(paket.judul);
    setShareDraftMateri(paket.materi);
    setShareDraftDeskripsi(paket.deskripsi);
    setShareDraftKelas(paket.kelas);
    setShareDraftRombel("SEMUA");
    setShareDraftDeadline("2026-11-20T23:59");
    setShareDraftInstruksi(
      `Silakan kerjakan Ujian CBT PAI "${paket.judul}" dengan jujur dan teliti. Baca dalil serta pembahasan setelah menjawab!`
    );
    setShareDraftVideoData(null);
    setShareDraftSoalList(getLmsQuestionsSnapshot(paket));
    setIsShareSiswaModalOpen(true);
  };

  const handleOpenShareVideo = (vid: VideoItem) => {
    setShareDraftType("video");
    setShareDraftSourceId(vid.id);
    setShareDraftJudul(vid.judul);
    setShareDraftMateri(vid.materi);
    setShareDraftDeskripsi(vid.naskah);
    setShareDraftKelas(vid.kelas);
    setShareDraftRombel("SEMUA");
    setShareDraftDeadline("2026-11-20T23:59");
    setShareDraftInstruksi(
      `Tonton video pembelajaran materi "${vid.materi}" sampai selesai, pahami dalil ${vid.dalil}, lalu tuliskan poin penting / hikmah yang kamu pelajari.`
    );
    setShareDraftVideoData(vid);
    setShareDraftSoalList([]);
    setIsShareSiswaModalOpen(true);
  };

  const handleOpenShareGame = () => {
    const activeQs = filteredQuizzes.length > 0 ? filteredQuizzes : quizzes;
    const targetKls: "SEMUA" | "7" | "8" | "9" = selectedKelas;
    setShareDraftType("game");
    setShareDraftSourceId(`game-${targetKls}`);
    setShareDraftJudul(
      `Game Kuis Edukasi PAI ${targetKls === "SEMUA" ? "SMP (Kelas 7, 8, 9)" : `Kelas ${targetKls} SMP`}`
    );
    setShareDraftMateri("Kuis Interaktif & Trivia PAI");
    setShareDraftDeskripsi(
      `Tantangan Game Kuis PAI berisi ${activeQs.length} butir soal pilihan ganda lengkap dengan timer dan pembahasan dalil.`
    );
    setShareDraftKelas(targetKls);
    setShareDraftRombel("SEMUA");
    setShareDraftDeadline("2026-11-20T23:59");
    setShareDraftInstruksi(
      `Mainkan Game Kuis PAI dengan cepat dan tepat untuk meraih poin tertinggi serta melatih pemahaman materi!`
    );
    setShareDraftVideoData(null);
    setShareDraftSoalList(
      activeQs.map((q) => ({
        id: String(q.id),
        tipe: "pilihan_ganda" as const,
        pertanyaan: q.pertanyaan,
        pilihan: q.pilihan,
        kunci: q.kunci,
        pembahasan: q.pembahasan
      }))
    );
    setIsShareSiswaModalOpen(true);
  };

  const handleConfirmShareToSiswa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareDraftJudul.trim()) {
      showToast("Harap isi judul tugas/media ajar terlebih dahulu!");
      return;
    }

    const newItem: SharedMediaAjarItem = {
      id: `shared-${shareDraftType}-${Date.now()}`,
      sourceId: shareDraftSourceId,
      type: shareDraftType,
      judul: shareDraftJudul.trim(),
      materi: shareDraftMateri.trim() || "Pendidikan Agama Islam",
      deskripsi: shareDraftDeskripsi.trim(),
      kelasTarget: shareDraftKelas,
      rombelTarget: shareDraftRombel || "SEMUA",
      deadline: shareDraftDeadline,
      instruksiGuru: shareDraftInstruksi.trim(),
      guruNama,
      sharedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
      modeMain:
        shareDraftType === "video"
          ? "tonton_video"
          : shareDraftType === "game"
          ? "play_game"
          : "kerjakan_soal",
      showExplanations: true,
      videoData: shareDraftVideoData
        ? {
            durasi: shareDraftVideoData.durasi,
            dalil: shareDraftVideoData.dalil,
            terjemahan: shareDraftVideoData.terjemahan,
            naskah: shareDraftVideoData.naskah,
            videoUrl: shareDraftVideoData.videoUrl
          }
        : undefined,
      soalList: shareDraftSoalList
    };

    const updated = SharedMediaAjarStorage.shareItem(newItem);
    setSharedToSiswaList(updated);
    setIsShareSiswaModalOpen(false);
    showToast(
      `🚀 "${newItem.judul}" berhasil dibagikan ke Dashboard Siswa (${
        shareDraftRombel !== "SEMUA"
          ? `Kelas ${shareDraftRombel}`
          : shareDraftKelas === "SEMUA"
          ? "Semua Kelas"
          : `Kelas ${shareDraftKelas} SMP`
      })!`
    );
  };

  const handleUnshareFromSiswa = (id: string, judul: string) => {
    setConfirmModal({
      title: "Tarik Media dari Dashboard Siswa",
      message: `Tarik/hapus "${judul}" dari Dashboard Siswa?`,
      confirmLabel: "Ya, Tarik Media",
      onConfirm: () => {
        const updated = SharedMediaAjarStorage.unshareItem(id);
        setSharedToSiswaList(updated);
        if (selectedMonitorMediaId === id) {
          setSelectedMonitorMediaId(updated[0]?.id || "");
        }
        showToast(`Media "${judul}" ditarik dari Dashboard Siswa.`);
      }
    });
  };

  const handleOpenAssignPr = (paket: LmsPaket) => {
    setAssignPrPaket(paket);
    setAssignPrKelas(paket.kelas);
    setIsAssignPrOpen(true);
  };

  const handleConfirmAssignPr = () => {
    if (!assignPrPaket) return;
    const soalSnapshot = getLmsQuestionsSnapshot(assignPrPaket);
    const sharedPrItem: SharedMediaAjarItem = {
      id: `shared-pr-${Date.now()}`,
      sourceId: assignPrPaket.id,
      type: "lms",
      judul: assignPrPaket.judul,
      materi: assignPrPaket.materi,
      deskripsi: assignPrPaket.deskripsi,
      kelasTarget: assignPrKelas,
      rombelTarget: "SEMUA",
      semester: assignPrPaket.semester,
      deadline: assignPrDeadline,
      instruksiGuru: `Ujian CBT PAI (${assignPrAttempts}). Kerjakan ${soalSnapshot.length} butir soal dengan jujur dan teliti!`,
      guruNama,
      sharedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
      modeMain: "kerjakan_soal",
      shuffleQuestions: assignPrShuffle,
      showExplanations: assignPrShowExplanations,
      attemptsLimit: assignPrAttempts,
      soalList: soalSnapshot
    };
    const updated = SharedMediaAjarStorage.shareItem(sharedPrItem);
    setSharedToSiswaList(updated);
    setIsAssignPrOpen(false);
    showToast(
      `🚀 Ujian CBT "${assignPrPaket.judul}" berhasil diterbitkan & langsung tampil di Dashboard Siswa Kelas ${assignPrKelas} SMP!`
    );
  };

  const handleOpenDigitalClass = (paket: LmsPaket) => {
    const count =
      paket.soalList && paket.soalList.length > 0
        ? paket.soalList.length
        : getDefaultSoalForLms(paket.kelas, paket.materi).length;
    setActiveDigitalClassPaket(paket);
    setDigitalClassActiveTab("modul");
    setDcCurrentIdx(0);
    setDcAnswersMap({});
    setDcFlaggedSet(new Set());
    setDcFinished(false);
    setDcCorrectCount(0);
    setDcGradableCount(0);
    setDcSecondsLeft(Math.max(5, Math.ceil((count * 90) / 60)) * 60);
    setIsDigitalClassOpen(true);
  };

  const handleFinishDigitalClassCbt = () => {
    let correct = 0;
    let gradable = 0;
    digitalClassSourceSoal.forEach((s) => {
      const ans = dcAnswersMap[s.id];
      if (s.tipe === "pilihan_ganda") {
        gradable++;
        const expectedLetter = String.fromCharCode(65 + (typeof s.kunci === "number" ? s.kunci : 0));
        if (ans?.value === expectedLetter) correct++;
      } else if (s.tipe === "pilihan_ganda_kompleks") {
        gradable++;
        const expectedKeys = (s.kunciKompleks || []).map((k) => String.fromCharCode(65 + k)).sort();
        const pickedKeys = Array.isArray(ans?.values) ? [...ans.values].sort() : [];
        if (expectedKeys.length > 0 && JSON.stringify(expectedKeys) === JSON.stringify(pickedKeys)) {
          correct++;
        }
      } else if (s.tipe === "benar_salah") {
        gradable++;
        if (ans?.value && ans.value === (s.kunciBenarSalah || "BENAR")) correct++;
      } else if (s.tipe === "menjodohkan") {
        gradable++;
        const pairs = s.pasanganJodoh || [];
        if (
          pairs.length > 0 &&
          pairs.every(
            (p) =>
              String(ans?.pairs?.[p.id] || "").trim().toLowerCase() ===
              p.kanan.trim().toLowerCase()
          )
        ) {
          correct++;
        }
      } else if (s.tipe === "isian_singkat") {
        gradable++;
        const userTxt = String(ans?.text || "").trim().toLowerCase();
        const keys = (Array.isArray(s.kunciIsian)
          ? s.kunciIsian
          : String(s.kunciIsian || "").split("|")
        )
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean);
        if (userTxt && keys.includes(userTxt)) correct++;
      }
    });
    setDcCorrectCount(correct);
    setDcGradableCount(gradable);
    setDcFinished(true);
    showToast(`Evaluasi CBT selesai! Skor sementara: ${correct} / ${Math.max(1, gradable)} benar.`);
  };

  // ==================== AI GENERATOR ENGINE ====================
  const handleRunAiGenerator = () => {
    const topic = aiCustomTopic.trim() || aiMateriSelection || "Pendidikan Agama Islam";
    setAiIsGenerating(true);
    setAiProgress(15);
    setAiStep(`Menganalisis Capaian Pembelajaran (CP) PAI Kelas ${aiKelas} SMP...`);

    setTimeout(() => {
      setAiProgress(45);
      setAiStep(`Menyusun dalil naqli Al-Qur'an dan Hadis shahih topik "${topic}"...`);
    }, 600);

    setTimeout(() => {
      setAiProgress(75);
      setAiStep(`Merancang media terpadu: Naskah Video Pembelajaran, 5 Soal Game Kuis, & Paket Ujian CBT...`);
    }, 1200);

    setTimeout(() => {
      setAiProgress(100);
      setAiStep("Selesai! Mengintegrasikan media baru ke sistem...");

      const timestamp = Date.now();
      const dalilList = [
        { dalil: "QS. Al-Baqarah: 222", terjemah: "Sesungguhnya Allah menyukai orang-orang yang bertaubat dan mensucikan diri." },
        { dalil: "QS. Al-Maidah: 90", terjemah: "Jauhilah perbuatan keji agar kamu beruntung." },
        { dalil: "QS. Al-Zalzalah: 7-8", terjemah: "Barangsiapa mengerjakan kebaikan seberat zarrah, niscaya dia akan melihat balasannya." },
        { dalil: "QS. Al-Hujurat: 13", terjemah: "Sesungguhnya orang yang paling mulia di antara kamu di sisi Allah ialah orang yang paling bertaqwa." }
      ];
      const selectedDalil = dalilList[Math.floor(Math.random() * dalilList.length)];

      // 1. Create AI Video
      if (aiMediaType === "semua" || aiMediaType === "video") {
        const generatedVideo: VideoItem = {
          id: `ai-vid-${timestamp}`,
          judul: `[AI] Video Pembelajaran: ${topic}`,
          kelas: aiKelas,
          semester: aiSemester,
          durasi: "09:30",
          materi: topic,
          dalil: selectedDalil.dalil,
          terjemahan: selectedDalil.terjemah,
          naskah: `Naskah Video Pembelajaran AI untuk Kelas ${aiKelas} SMP:\n1. Pembukaan: Mengajak siswa bertadabbur atas ciptaan Allah.\n2. Inti: Penjelasan konsep ${topic} dengan menghubungkannya pada kehidupan nyata.\n3. Dalil: ${selectedDalil.dalil} ("${selectedDalil.terjemah}").\n4. Kesimpulan dan aksi nyata akhlak mulia.`,
          videoUrl: getDefaultPaiYoutubeUrl(aiKelas, topic),
          thumbnailColor: "from-emerald-700 to-teal-900",
          isCustom: true
        };
        setVideos((prev) => [generatedVideo, ...prev]);
        setActiveVideo(generatedVideo);
      }

      // 2. Create AI Quiz
      if (aiMediaType === "semua" || aiMediaType === "game") {
        const generatedQuiz: QuizQuestion = {
          id: timestamp,
          kelas: aiKelas,
          semester: aiSemester,
          materi: topic,
          pertanyaan: `Berdasarkan materi ${topic} untuk siswa Kelas ${aiKelas} SMP, sikap yang mencerminkan pemahaman nilai dalil naqli yang benar adalah...`,
          pilihan: [
            "Menerapkannya secara konsisten dalam kehidupan sehari-hari dengan niat ikhlas",
            "Menghafalkannya tanpa mengamalkan maknanya",
            "Menunjukkannya hanya saat di hadapan guru di sekolah",
            "Mengabaikan nasihat orang tua dan teman sebaya"
          ],
          kunci: 0,
          pembahasan: `Pengamalan nilai ${topic} yang benar harus bersumber dari keikhlasan hati dan konsistensi perbuatan sehari-hari.`,
          isCustom: true
        };
        setQuizzes((prev) => [generatedQuiz, ...prev]);
      }

      // 3. Create AI CBT
      if (aiMediaType === "semua" || aiMediaType === "lms") {
        const defaultAiSoal = getDefaultSoalForLms(aiKelas, topic);
        const generatedLms: LmsPaket = {
          id: `ai-lms-${timestamp}`,
          kelas: aiKelas,
          semester: aiSemester,
          judul: `[AI] Paket Ujian CBT: ${topic}`,
          materi: topic,
          deskripsi: `Paket Ujian Berbasis Komputer (CBT) Kurikulum Merdeka PAI Kelas ${aiKelas} SMP semester ${aiSemester}.`,
          videoCount: 2,
          kuisCount: defaultAiSoal.length,
          status: "Aktif",
          isCustom: true,
          soalList: defaultAiSoal
        };
        setLmsList((prev) => [generatedLms, ...prev]);
      }

      setTimeout(() => {
        setAiIsGenerating(false);
        setIsAiModalOpen(false);
        showToast(`✨ Media Ajar AI untuk Kelas ${aiKelas} ("${topic}") berhasil di-generate!`);
        if (aiMediaType === "video") setActiveCategory("video");
        else if (aiMediaType === "game") setActiveCategory("game");
        else if (aiMediaType === "lms") setActiveCategory("lms");
      }, 500);
    }, 1800);
  };

  // Game Handlers
  const handleSelectAnswer = (idx: number) => {
    if (selectedAnswer !== null) return;
    setSelectedAnswer(idx);
    setShowExplanation(true);
    const activeQ = filteredQuizzes[currentQuizIdx] || quizzes[0];
    if (idx === activeQ.kunci) {
      setQuizScore((prev) => prev + 20);
    }
  };

  const handleNextQuiz = () => {
    if (currentQuizIdx + 1 < filteredQuizzes.length) {
      setCurrentQuizIdx((prev) => prev + 1);
      setSelectedAnswer(null);
      setShowExplanation(false);
    } else {
      setQuizFinished(true);
    }
  };

  const handleRestartQuiz = () => {
    setCurrentQuizIdx(0);
    setSelectedAnswer(null);
    setQuizScore(0);
    setQuizFinished(false);
    setShowExplanation(false);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-4 z-[80] p-4 bg-emerald-950 text-amber-300 rounded-2xl shadow-2xl border-2 border-amber-400 flex items-center gap-3 animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-amber-400 shrink-0" />
          <span className="text-xs sm:text-sm font-black">{toastMessage}</span>
        </div>
      )}

      {/* ========================================================= */}
      {/* LAYAR 0: MENU UTAMA / HUB PORTAL MEDIA AJAR (OVERVIEW)    */}
      {/* ========================================================= */}
      {activeCategory === "overview" && (
        <div className="space-y-6 animate-fadeIn">
          {/* Clean Hub Hero Split */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between space-y-5">
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-slate-500 flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-emerald-800">{namaSekolah}</span>
                  <span aria-hidden="true">·</span>
                  <span>Kurikulum Merdeka PAI</span>
                  <span aria-hidden="true">·</span>
                  <span>Kelas VII, VIII &amp; IX</span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-tight text-balance">
                  Pusat Media Ajar Digital PAI
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
                  Pilih salah satu ruang kerja khusus di bawah untuk membuka tampilan penuh Video Pembelajaran, Studio Game Edukasi AI, atau Ruang Ujian CBT secara terpisah dan terfokus.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleOpenUploadModal("video")}
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Upload / Tambah Media</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAiKelas(selectedKelas === "SEMUA" ? "7" : selectedKelas);
                    setAiMediaType("semua");
                    setIsAiModalOpen(true);
                  }}
                  className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Generate Media AI</span>
                </button>

                <button
                  type="button"
                  onClick={() => openMonitorForType("ALL")}
                  className="px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-semibold text-xs rounded-xl flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
                >
                  <Share2 className="w-4 h-4 text-emerald-700" />
                  <span>Dibagikan ke Siswa ({sharedToSiswaList.length})</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 min-h-[190px] flex items-center justify-center">
              <img
                src="/assets/aistudio/image_1a19bb72.png"
                alt="Media Ajar PAI (Pendidikan Agama Islam) Kelas 7, 8, & 9 SMP"
                referrerPolicy="no-referrer"
                className="w-full h-full max-h-[240px] object-cover object-center"
              />
            </div>
          </div>

          {/* 3 Dedicated Portal Launch Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Portal 1: Video Pembelajaran */}
            <div
              onClick={() => handleSwitchCategory("video")}
              className="p-6 rounded-3xl bg-white border border-slate-200 hover:border-sky-400 hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col justify-between group"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <VideoIcon className="w-6 h-6" />
                  </div>
                  <div className="text-right text-xs text-slate-500 font-medium tabular-nums">
                    <span className="block font-bold text-slate-900">{videos.length} Video</span>
                    <span>{sharedVideos.length} dibagikan</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-sky-700">
                    Ruang Khusus Multimedia
                  </div>
                  <h2 className="font-display text-lg font-bold text-slate-900 group-hover:text-sky-700 transition-colors">
                    Video Pembelajaran
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Layar khusus pemutar video in-app, daftar putar per kelas, naskah &amp; dalil naqli, unggah MP4 lokal atau YouTube, serta catatan siswa.
                  </p>
                </div>

                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
                  <span>Play &amp; Stop</span>
                  <span aria-hidden="true">·</span>
                  <span>MP4 &amp; YouTube</span>
                  <span aria-hidden="true">·</span>
                  <span>Naskah Dalil</span>
                </div>
              </div>

              <div className="pt-4 mt-5 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-sky-700">Buka Layar Video</span>
                <span className="w-8 h-8 rounded-full bg-sky-50 group-hover:bg-sky-600 group-hover:text-white text-sky-700 flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </div>

            {/* Portal 2: Game Edukasi PAI */}
            <div
              onClick={() => handleSwitchCategory("game")}
              className="p-6 rounded-3xl bg-white border border-slate-200 hover:border-[#0284C7] hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col justify-between group"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#0B1B3B] text-amber-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Gamepad2 className="w-6 h-6" />
                  </div>
                  <div className="text-right text-xs text-slate-500 font-medium tabular-nums">
                    <span className="block font-bold text-slate-900">{paiGamesCount} Game Tersimpan</span>
                    <span>6 Mode · {sharedGameItems.length} dishare</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-emerald-700">
                    Ruang Khusus Gamifikasi AI
                  </div>
                  <h2 className="font-display text-lg font-bold text-slate-900 group-hover:text-[#0284C7] transition-colors">
                    PAI Smart Game Studio
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Layar khusus pembuatan dan pengelolaan 6 mode game interaktif: Quiz Challenge, TTS, Memory Card, Drag &amp; Drop, Adventure, dan Wheel of Islam.
                  </p>
                </div>

                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
                  <span>6 Mode Game</span>
                  <span aria-hidden="true">·</span>
                  <span>Gemini AI</span>
                  <span aria-hidden="true">·</span>
                  <span>Peringkat Siswa</span>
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
              onClick={() => handleSwitchCategory("lms")}
              className="p-6 rounded-3xl bg-white border border-slate-200 hover:border-[#8854c0] hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col justify-between group"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#46178f] text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <div className="text-right text-xs text-slate-500 font-medium tabular-nums">
                    <span className="block font-bold text-slate-900">{lmsList.length} Paket CBT</span>
                    <span>{sharedCbtItems.length} aktif di siswa</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#46178f]">
                    Ruang Khusus Evaluasi Digital
                  </div>
                  <h2 className="font-display text-lg font-bold text-slate-900 group-hover:text-[#46178f] transition-colors">
                    Ruang Ujian CBT PAI
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Layar khusus ujian berbasis komputer: Token Ruang CBT, bank soal Pilihan Ganda &amp; Essay, simulasi live, penugasan berbatas waktu, &amp; hasil siswa.
                  </p>
                </div>

                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
                  <span>Token Ruang</span>
                  <span aria-hidden="true">·</span>
                  <span>PG &amp; Essay</span>
                  <span aria-hidden="true">·</span>
                  <span>Skor Otomatis</span>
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

          {/* Ringkasan Singkat Aktivitas Terbagikan ke Siswa (Opsional jika ada) */}
          {sharedToSiswaList.length > 0 && (
            <div className="p-5 rounded-3xl bg-white border border-slate-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Ringkasan Media Aktif di Dashboard Siswa
                  </h3>
                  <p className="text-xs text-slate-500">
                    Klik salah satu item untuk memantau pengerjaan siswa atau masuk ke layar medianya.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openMonitorForType("ALL")}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Pantau Semua ({sharedToSiswaList.length})</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {sharedToSiswaList.slice(0, 3).map((item) => {
                  const subCount = sharedSubmissions.filter((s) => s.sharedMediaId === item.id).length;
                  const typeLabel =
                    item.type === "video" ? "Video Pembelajaran" : item.type === "game" ? "Game Edukasi" : "Ujian CBT";
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setSelectedMonitorMediaId(item.id);
                        setMonitorFilterType(item.type);
                        setIsMonitorSharedModalOpen(true);
                      }}
                      className="p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 cursor-pointer transition space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">{typeLabel}</span>
                        <span className="tabular-nums font-medium text-emerald-700">{subCount} siswa</span>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 line-clamp-1">{item.judul}</h4>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
                        <span>
                          {item.rombelTarget && item.rombelTarget !== "SEMUA"
                            ? `Kelas ${item.rombelTarget}`
                            : item.kelasTarget === "SEMUA"
                            ? "Semua Kelas"
                            : `Kelas ${item.kelasTarget} SMP`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.materi}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TOP BAR LAYAR KHUSUS (TAMPIL SAAT MASUK VIDEO / GAME / CBT) */}
      {/* ========================================================= */}
      {activeCategory !== "overview" && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => handleSwitchCategory("overview")}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Menu Media Ajar</span>
            </button>

            <div className="h-6 w-px bg-slate-200 hidden sm:block shrink-0" />

            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                {activeCategory === "video"
                  ? "Layar Khusus Video Pembelajaran PAI"
                  : activeCategory === "game"
                  ? "Layar Khusus PAI Smart Game Studio"
                  : "Layar Khusus Ujian CBT PAI"}
              </h1>
              <div className="text-xs text-slate-500 truncate flex items-center gap-2">
                <span>{namaSekolah}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {activeCategory === "video"
                    ? `${filteredVideos.length} Video Tersedia`
                    : activeCategory === "game"
                    ? "6 Mode Game Interaktif AI & Offline"
                    : `${filteredLms.length} Paket Ujian CBT`}
                </span>
              </div>
            </div>
          </div>

          {/* Dedicated Mode Switcher (1-click jump between the 3 screens) */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80 overflow-x-auto self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => handleSwitchCategory("video")}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                activeCategory === "video"
                  ? "bg-sky-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
              }`}
            >
              <VideoIcon className="w-3.5 h-3.5" />
              <span>Video</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchCategory("game")}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                activeCategory === "game"
                  ? "bg-[#0B1B3B] text-amber-300 shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Game Edukasi</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchCategory("lms")}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                activeCategory === "lms"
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
      {/* LAYAR 1: KHUSUS VIDEO PEMBELAJARAN (HANYA KONTEKS VIDEO)  */}
      {/* ========================================================= */}
      {activeCategory === "video" && (
        <div className="space-y-5 animate-fadeIn">
          {/* Video Control & Filter Strip */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80">
                {(["SEMUA", "7", "8", "9"] as KelasFilter[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSelectedKelas(k)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedKelas === k
                        ? "bg-sky-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                    }`}
                  >
                    {k === "SEMUA" ? "Semua Kelas" : `Kelas ${k}`}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Cari judul atau materi video..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-sky-600 focus:bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenUploadModal("video")}
                className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah / Upload Video</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAiKelas(selectedKelas === "SEMUA" ? "7" : selectedKelas);
                  setAiMediaType("video");
                  setIsAiModalOpen(true);
                }}
                className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Buat Naskah Video AI</span>
              </button>

              <button
                type="button"
                onClick={() => openMonitorForType("video")}
                className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
              >
                <Share2 className="w-3.5 h-3.5 text-emerald-700" />
                <span>Video di Siswa ({sharedVideos.length})</span>
              </button>
            </div>
          </div>

          {/* Two-Zone Video Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Stage (~67%): Video Player + Naskah & Dalil */}
            <div className="lg:col-span-8 space-y-4">
              <div className="p-4 sm:p-5 rounded-3xl bg-white border border-slate-200 space-y-4">
                <PaiVideoPlayer
                  videoKey={activeVideo.id}
                  judul={activeVideo.judul}
                  kelas={activeVideo.kelas}
                  materi={activeVideo.materi}
                  durasi={activeVideo.durasi}
                  dalil={activeVideo.dalil}
                  terjemahan={activeVideo.terjemahan}
                  naskah={activeVideo.naskah}
                  videoUrl={activeVideo.videoUrl}
                  autoPlay={videoAutoPlay}
                  onEdit={() => handleEditVideo(activeVideo)}
                  onDelete={() => handleDeleteVideo(activeVideo.id, activeVideo.judul)}
                  onShare={() => handleOpenShareVideo(activeVideo)}
                  onOpenModalViewer={() =>
                    setVideoViewerModalData({
                      title: activeVideo.judul,
                      fileName: activeVideo.judul,
                      videoUrl: isPlaceholderVideoUrl(activeVideo.videoUrl)
                        ? getDefaultPaiYoutubeUrl(activeVideo.kelas, `${activeVideo.judul} ${activeVideo.materi}`)
                        : activeVideo.videoUrl,
                      audioDuration: activeVideo.durasi,
                      className: `Kelas ${activeVideo.kelas} SMP`,
                      textContent: activeVideo.naskah
                    })
                  }
                />

                {/* Naskah & Dalil Materi Aktif */}
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-sky-700" />
                      <h2 className="font-display text-sm font-bold text-slate-900">
                        Naskah &amp; Dalil Naqli Materi
                      </h2>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="font-semibold text-sky-800">{activeVideo.dalil}</span>
                      <button
                        type="button"
                        onClick={() => handleEditVideo(activeVideo)}
                        className="text-sky-700 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Naskah</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenShareVideo(activeVideo)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-semibold flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share ke Siswa</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed font-serif italic bg-white p-3 rounded-xl border border-slate-200/80">
                    "{activeVideo.terjemahan}"
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {activeVideo.naskah}
                  </p>
                </div>
              </div>
            </div>

            {/* Right Deck (~33%): Playlist Video & Video Terkirim ke Siswa */}
            <div className="lg:col-span-4 p-4 sm:p-5 rounded-3xl bg-white border border-slate-200 space-y-4">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setVideoRightTab("playlist")}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap tabular-nums ${
                    videoRightTab === "playlist"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Daftar Putar ({filteredVideos.length})
                </button>
                <button
                  type="button"
                  onClick={() => setVideoRightTab("shared")}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap tabular-nums ${
                    videoRightTab === "shared"
                      ? "bg-white text-emerald-800 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Terkirim ke Siswa ({sharedVideos.length})
                </button>
              </div>

              {videoRightTab === "playlist" ? (
                filteredVideos.length === 0 ? (
                  <div className="py-10 px-4 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-300 space-y-2">
                    <VideoIcon className="w-7 h-7 text-slate-400 mx-auto" />
                    <p className="text-xs font-semibold text-slate-700">
                      Tidak ada video yang cocok dengan filter pencarian.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedKelas("SEMUA");
                        setSearchQuery("");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      Reset Filter Video
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
                    {filteredVideos.map((item) => {
                      const isPlayingItem = activeVideo.id === item.id;
                      return (
                        <div
                          key={item.id}
                          className={`p-3 rounded-2xl border transition flex items-center justify-between gap-2.5 ${
                            isPlayingItem
                              ? "bg-sky-50 border-sky-400"
                              : "bg-white border-slate-200 hover:border-sky-300 hover:bg-slate-50"
                          }`}
                        >
                          <div
                            onClick={() => {
                              setActiveVideo(item);
                              setVideoAutoPlay(true);
                            }}
                            className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                          >
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                isPlayingItem
                                  ? "bg-emerald-600 text-white"
                                  : "bg-sky-600 text-white"
                              }`}
                            >
                              <Play className="w-4 h-4 fill-white ml-0.5" />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium truncate">
                                <span className="text-sky-800 font-semibold">Kelas {item.kelas}</span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{item.durasi}</span>
                                <span aria-hidden="true">·</span>
                                <span>{isIndexedDbVideoUrl(item.videoUrl) ? "MP4 Lokal" : "YouTube"}</span>
                              </div>
                              <h5 className="text-xs font-bold text-slate-900 truncate mt-0.5">
                                {item.judul}
                              </h5>
                              <span className="text-[11px] text-slate-500 truncate block">
                                {item.materi}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenShareVideo(item);
                              }}
                              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
                              title="Bagikan Video ke Siswa"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleEditVideo(item);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-sky-700 hover:bg-sky-100 transition cursor-pointer"
                              title="Edit Video"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteVideo(item.id, item.judul);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                              title="Hapus Video"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : sharedVideos.length === 0 ? (
                <div className="py-10 px-4 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-300 space-y-2.5">
                  <Share2 className="w-7 h-7 text-slate-400 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700">
                    Belum ada video pembelajaran yang dibagikan ke siswa.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleOpenShareVideo(activeVideo)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Share Video Aktif Sekarang
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
                  {sharedVideos.map((sv) => {
                    const subsCount = sharedSubmissions.filter((s) => s.sharedMediaId === sv.id).length;
                    return (
                      <div
                        key={sv.id}
                        className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-700">
                            {sv.rombelTarget && sv.rombelTarget !== "SEMUA"
                              ? `Kelas ${sv.rombelTarget}`
                              : sv.kelasTarget === "SEMUA"
                              ? "Semua Kelas"
                              : `Kelas ${sv.kelasTarget} SMP`}
                          </span>
                          <span className="font-semibold text-emerald-700 tabular-nums">
                            {subsCount} siswa tuntas
                          </span>
                        </div>
                        <h5 className="text-xs font-bold text-slate-900 line-clamp-2">{sv.judul}</h5>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setMonitorFilterType("video");
                              setSelectedMonitorMediaId(sv.id);
                              setIsMonitorSharedModalOpen(true);
                            }}
                            className="text-xs font-semibold text-sky-700 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Lihat Catatan Siswa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUnshareFromSiswa(sv.id, sv.judul)}
                            className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                          >
                            Tarik
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* LAYAR 2: KHUSUS GAME EDUKASI (PAI SMART GAME STUDIO)      */}
      {/* ========================================================= */}
      {activeCategory === "game" && (
        <div className="animate-fadeIn">
          <PaiSmartGameGeneratorGuru
            guruNama={guruNama}
            namaSekolah={namaSekolah}
            classes={classes}
          />
        </div>
      )}

      {/* ========================================================= */}
      {/* LAYAR 3: KHUSUS CBT (COMPUTER BASED TEST) PAI             */}
      {/* ========================================================= */}
      {activeCategory === "lms" && (
        <div className="space-y-5 animate-fadeIn">
          {/* CBT Command Banner & Fast Token Room Entry */}
          <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-[#240b47] via-[#3d167a] to-[#1a0736] text-white shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2.5 max-w-2xl">
              <div className="text-xs font-semibold text-amber-300">
                Sistem Ujian Berbasis Komputer · Kurikulum Merdeka PAI
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
                Ruang Ujian CBT &amp; Bank Soal Digital
              </h2>
              <p className="text-xs sm:text-sm text-purple-100/90 leading-relaxed">
                Kelola paket asesmen sumatif &amp; formatif PAI: terbitkan Token Ruang Ujian, atur batas waktu pengerjaan, kelola soal Pilihan Ganda dan Essay, serta pantau nilai siswa secara langsung.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleOpenUploadModal("lms")}
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Terbitkan Paket CBT Baru</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAiKelas(selectedKelas === "SEMUA" ? "7" : selectedKelas);
                    setAiMediaType("lms");
                    setIsAiModalOpen(true);
                  }}
                  className="px-3.5 py-2 bg-white/15 hover:bg-white/25 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Generate Paket CBT AI</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleStartLiveGame()}
                  className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-purple-100 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-300" />
                  <span>Simulasi CBT Cepat</span>
                </button>
              </div>
            </div>

            {/* Fast Token Joiner Box */}
            <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/20 space-y-2.5 shrink-0 lg:w-72">
              <div>
                <span className="text-xs font-bold text-amber-300 block">
                  Masuk Ruang CBT via Token
                </span>
                <span className="text-[11px] text-purple-200">
                  Masukkan 6 digit token ruang ujian
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={7}
                  value={gamePinInput}
                  onChange={(e) => setGamePinInput(e.target.value)}
                  placeholder="842 109"
                  className="flex-1 min-w-0 bg-white text-slate-950 font-bold tracking-widest text-center text-sm py-2 px-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400 font-mono"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleJoinGamePin();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={handleJoinGamePin}
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Masuk CBT
                </button>
              </div>
            </div>
          </div>

          {/* CBT Filter, Search & Actions Bar */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80">
                {(["SEMUA", "7", "8", "9"] as KelasFilter[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSelectedKelas(k)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedKelas === k
                        ? "bg-[#46178f] text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                    }`}
                  >
                    {k === "SEMUA" ? "Semua Kelas" : `Kelas ${k}`}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80">
                {(["SEMUA", "Aktif", "Draft"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCbtStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      cbtStatusFilter === st
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {st === "SEMUA" ? "Semua Status" : st}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Cari paket ujian atau materi..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-[#46178f] focus:bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}/cbt/pai?sekolah=UPT_SMPN_2_REBANG_TANGKAS`;
                  copyTextSafely(url, "Tautan Ujian CBT PAI berhasil disalin ke clipboard!");
                }}
                className="px-3.5 py-2 bg-purple-50 hover:bg-purple-100 text-[#46178f] border border-purple-200 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Salin Tautan CBT</span>
              </button>

              <button
                type="button"
                onClick={() => openMonitorForType("lms")}
                className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
              >
                <Users className="w-3.5 h-3.5 text-emerald-700" />
                <span>Hasil CBT Siswa ({sharedCbtItems.length})</span>
              </button>
            </div>
          </div>

          {/* CBT Modules Grid */}
          {filteredLms.length === 0 ? (
            <div className="p-10 rounded-3xl bg-white border border-dashed border-slate-300 text-center space-y-3">
              <GraduationCap className="w-9 h-9 text-slate-400 mx-auto" />
              <h3 className="font-display text-base font-bold text-slate-900">
                Belum ada Paket Ujian CBT yang sesuai
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Ubah filter kelas/pencarian atau terbitkan paket ujian CBT baru untuk kelas VII, VIII, atau IX SMP.
              </p>
              <div className="flex justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedKelas("SEMUA");
                    setCbtStatusFilter("SEMUA");
                    setSearchQuery("");
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Tampilkan Semua Paket
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenUploadModal("lms")}
                  className="px-4 py-2 rounded-xl bg-[#46178f] hover:bg-[#5a2ea6] text-white text-xs font-semibold cursor-pointer"
                >
                  Terbitkan Paket CBT Baru
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredLms.map((item) => {
                const soalItems = item.soalList && item.soalList.length > 0 ? item.soalList : [];
                const totalCount = soalItems.length > 0 ? soalItems.length : item.kuisCount || 5;
                const pgCount =
                  soalItems.length > 0
                    ? soalItems.filter((s) => s.tipe === "pilihan_ganda").length
                    : item.kuisCount || 5;
                const otherObjCount =
                  soalItems.length > 0
                    ? soalItems.filter(
                        (s) =>
                          s.tipe === "pilihan_ganda_kompleks" ||
                          s.tipe === "benar_salah" ||
                          s.tipe === "menjodohkan" ||
                          s.tipe === "isian_singkat"
                      ).length
                    : 0;
                const essayCount =
                  soalItems.length > 0
                    ? soalItems.filter((s) => s.tipe === "essay").length
                    : 0;

                return (
                  <article
                    key={item.id}
                    className="rounded-3xl bg-white border border-slate-200 hover:border-[#8854c0] hover:shadow-md transition-all duration-200 flex flex-col justify-between p-5 gap-4 group"
                  >
                    <div className="space-y-3">
                      {/* Clean unboxed metadata header */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-slate-500 font-medium truncate">
                          <span className="font-bold text-[#46178f]">Kelas {item.kelas} SMP</span>
                          <span aria-hidden="true">·</span>
                          <span>Sem {item.semester}</span>
                          <span aria-hidden="true">·</span>
                          <span className={item.status === "Aktif" ? "text-emerald-700 font-semibold" : "text-amber-700 font-semibold"}>
                            {item.status}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditLms(item)}
                            className="text-slate-400 hover:text-amber-600 p-1.5 rounded-lg hover:bg-amber-50 transition cursor-pointer"
                            title="Edit Paket & Kelola Bank Soal"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLms(item.id, item.judul)}
                            className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition cursor-pointer"
                            title="Hapus Paket CBT"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <h3 className="font-display text-base font-bold text-slate-900 group-hover:text-[#46178f] transition-colors line-clamp-2 leading-snug">
                          {item.judul}
                        </h3>
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {item.deskripsi}
                        </p>
                      </div>

                      {/* Bank Soal Summary Row */}
                      <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
                        <div className="text-xs text-slate-600 tabular-nums">
                          <span className="font-bold text-slate-900 block">
                            {totalCount} Soal CBT ({pgCount} PG
                            {otherObjCount > 0 ? ` · ${otherObjCount} Variasi` : ""}
                            {essayCount > 0 ? ` · ${essayCount} Esai` : ""})
                          </span>
                          <span className="text-[11px] text-slate-500">{item.materi}</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditLms(item, true);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold text-xs transition cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0"
                          title="Kelola & Tambah Soal CBT"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Kelola Soal</span>
                        </button>
                      </div>
                    </div>

                    {/* CBT Action Buttons */}
                    <div className="space-y-2 pt-1 border-t border-slate-100">
                      <div className="grid grid-cols-2 gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => handleStartLiveGame(item)}
                          className="py-2.5 px-3 bg-[#46178f] hover:bg-[#5a2ea6] text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Zap className="w-3.5 h-3.5 text-amber-300" />
                          <span>Simulasi CBT</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenAssignPr(item)}
                          className="py-2.5 px-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Tugaskan CBT</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenDigitalClass(item)}
                          className="py-2 px-3 bg-purple-50 hover:bg-purple-100 text-[#46178f] font-semibold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer border border-purple-200 whitespace-nowrap"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Preview Ruang</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenShareLms(item)}
                          className="py-2 px-3 bg-emerald-700 hover:bg-emerald-600 text-white font-semibold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Share Siswa</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pantauan Ujian CBT yang Aktif di Dashboard Siswa */}
          {sharedCbtItems.length > 0 && (
            <div className="p-5 rounded-3xl bg-white border border-slate-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Ujian CBT Aktif di Dashboard Siswa
                  </h3>
                  <p className="text-xs text-slate-500">
                    Pantau jumlah peserta yang telah menyelesaikan ujian CBT beserta jawaban PG &amp; Essay mereka.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openMonitorForType("lms")}
                  className="px-3.5 py-2 rounded-xl bg-[#46178f] hover:bg-[#5a2ea6] text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Buka Rekap CBT Siswa</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {sharedCbtItems.map((cbt) => {
                  const subsCount = sharedSubmissions.filter((s) => s.sharedMediaId === cbt.id).length;
                  return (
                    <div
                      key={cbt.id}
                      onClick={() => {
                        setMonitorFilterType("lms");
                        setSelectedMonitorMediaId(cbt.id);
                        setIsMonitorSharedModalOpen(true);
                      }}
                      className="p-3.5 rounded-2xl bg-slate-50 hover:bg-purple-50/60 border border-slate-200/80 cursor-pointer transition space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-semibold text-[#46178f]">
                          {cbt.rombelTarget && cbt.rombelTarget !== "SEMUA"
                            ? `Kelas ${cbt.rombelTarget}`
                            : cbt.kelasTarget === "SEMUA"
                            ? "Semua Kelas"
                            : `Kelas ${cbt.kelasTarget} SMP`}
                        </span>
                        <span className="font-bold text-emerald-700 tabular-nums">
                          {subsCount} selesai
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 line-clamp-1">{cbt.judul}</h4>
                      <span className="text-[11px] text-slate-500 block truncate">
                        Batas: {cbt.deadline ? cbt.deadline.replace("T", " ") : "Tidak dibatasi"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL SIMULASI CBT LIVE (TOKEN & ANTARMUKA CBT TERPADU)   */}
      {/* ========================================================= */}
      {isWaygroundGameOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto animate-fadeIn">
          {waygroundPhase === "game" ? (
            <div className="max-w-7xl w-full my-auto space-y-2.5">
              {/* Bar Kontrol Simulasi Guru di atas layar CBT */}
              <div className="px-4 py-2 rounded-2xl bg-white/95 border border-sky-200 shadow-lg flex items-center justify-between gap-3 flex-wrap text-xs">
                <div className="flex items-center gap-2 text-slate-700 font-semibold">
                  <Monitor className="w-4 h-4 text-[#0c56c8]" />
                  <span>
                    Pratinjau Simulasi Guru ·{" "}
                    <strong className="text-slate-900">
                      {waygroundSelectedPaket?.judul || "Paket Ujian CBT PAI"}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-semibold">
                    <input
                      type="checkbox"
                      checked={simShowExplanation}
                      onChange={(e) => setSimShowExplanation(e.target.checked)}
                      className="rounded border-slate-300 text-[#0c56c8]"
                    />
                    <span>Tampilkan Pembahasan</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsWaygroundGameOpen(false)}
                    className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>

              <CbtExamWorkspace
                schoolName={namaSekolah || "UPT SMPN 2 Rebang Tangkas"}
                examTitle={waygroundSelectedPaket?.judul || "Simulasi Ujian CBT PAI"}
                materiTitle={waygroundSelectedPaket?.materi || "Materi PAI SMP"}
                studentName={`Simulasi (${guruNama})`}
                className={`Kelas ${waygroundSelectedPaket?.kelas || "7"} SMP`}
                subjectName="PAI"
                durationMinutes={Math.max(
                  5,
                  Math.ceil((simulationUnifiedQuestions.length * 90) / 60)
                )}
                secondsLeft={simSecondsLeft}
                questions={simulationUnifiedQuestions}
                visibleQuestions={simulationUnifiedQuestions.slice(
                  simCurrentIdx,
                  simCurrentIdx + 1
                )}
                currentIndex={simCurrentIdx}
                answersMap={simAnswersMap}
                flaggedSet={simFlaggedSet}
                onSelectIndex={(idx) => setSimCurrentIdx(idx)}
                onPrev={() => setSimCurrentIdx((p) => Math.max(0, p - 1))}
                onNext={() =>
                  setSimCurrentIdx((p) =>
                    Math.min(Math.max(0, simulationUnifiedQuestions.length - 1), p + 1)
                  )
                }
                onAnswerChange={(qId, ans) =>
                  setSimAnswersMap((prev) => ({ ...prev, [qId]: ans }))
                }
                onToggleFlag={(qId) =>
                  setSimFlaggedSet((prev) => {
                    const next = new Set(prev);
                    if (next.has(qId)) next.delete(qId);
                    else next.add(qId);
                    return next;
                  })
                }
                onFinishClick={handleFinishCbtSimulation}
                onExit={() => setWaygroundPhase("lobby")}
                exitLabel="Kembali ke Lobby"
                syncStatus="simulation"
                showExplanationImmediately={simShowExplanation}
              />
            </div>
          ) : (
            <div className="bg-gradient-to-br from-[#1d0637] via-[#2d0a57] to-[#120224] text-white rounded-3xl max-w-3xl w-full p-5 sm:p-7 shadow-2xl border-2 border-purple-500/40 space-y-6 my-6 relative overflow-hidden">
              {/* Ambient Background Glows */}
              <div className="absolute -top-24 -right-24 w-72 h-72 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-amber-500/20 rounded-full blur-3xl pointer-events-none" />

              {/* Modal Header */}
              <div className="flex items-center justify-between pb-4 border-b border-purple-500/30 relative z-10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center font-black shadow-md">
                    <Monitor className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 bg-amber-400/20 px-2 py-0.5 rounded-md">
                        SIMULASI CBT LIVE
                      </span>
                      <span className="text-xs text-purple-300">
                        Kelas {waygroundSelectedPaket?.kelas || "7"} SMP
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-white line-clamp-1">
                      {waygroundSelectedPaket?.judul || "Paket Ujian CBT PAI"}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWaygroundSound(!waygroundSound)}
                    className={`p-2 rounded-xl border transition ${
                      waygroundSound
                        ? "bg-purple-900/60 border-purple-400/40 text-purple-200"
                        : "bg-slate-800 border-slate-700 text-slate-400"
                    }`}
                    title={waygroundSound ? "Suara Aktif" : "Suara Dibisukan"}
                  >
                    {waygroundSound ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsWaygroundGameOpen(false)}
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition text-sm cursor-pointer"
                    title="Tutup Arena"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* PHASE 1: LOBBY / RUANG TUNGGU CBT */}
              {waygroundPhase === "lobby" && (
                <div className="space-y-6 text-center py-4 relative z-10">
                  <div className="space-y-2">
                    <span className="text-xs uppercase tracking-widest text-purple-300 font-extrabold block">
                      Token Ruang Simulasi CBT (Siap Diuji Coba Guru):
                    </span>
                    <div className="inline-block p-4 sm:p-5 rounded-3xl bg-white/10 border-2 border-amber-400/50 backdrop-blur-md shadow-2xl">
                      <h1 className="text-4xl sm:text-6xl font-black tracking-widest text-amber-300 font-mono select-all">
                        {waygroundGamePin}
                      </h1>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        copyTextSafely(
                          waygroundGamePin.replace(/\s+/g, ""),
                          `Kode Token CBT ${waygroundGamePin} berhasil disalin!`
                        );
                      }}
                      className="px-4 py-2 bg-purple-900/80 hover:bg-purple-800 text-purple-200 border border-purple-400/40 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Token CBT</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const link = `${window.location.origin}/cbt/join?token=${waygroundGamePin.replace(/\s+/g, "")}`;
                        copyTextSafely(link, "Tautan langsung ruang ujian CBT berhasil disalin!");
                      }}
                      className="px-4 py-2 bg-purple-900/80 hover:bg-purple-800 text-purple-200 border border-purple-400/40 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Salin Link Ruang CBT</span>
                    </button>
                    {waygroundSelectedPaket && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsWaygroundGameOpen(false);
                          handleOpenShareLms(waygroundSelectedPaket);
                        }}
                        className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs font-black inline-flex items-center gap-1.5 transition cursor-pointer shadow-md"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Share ke Dashboard Siswa</span>
                      </button>
                    )}
                  </div>

                  {/* Ringkasan Tipe Soal dalam Paket CBT */}
                  <div className="p-4 rounded-2xl bg-black/30 border border-purple-500/20 text-left space-y-2">
                    <div className="flex items-center justify-between text-xs text-purple-200">
                      <span className="font-bold flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-emerald-400" />
                        Komposisi Soal dalam Simulasi CBT ({simulationUnifiedQuestions.length} Butir):
                      </span>
                      <span className="text-[11px] text-emerald-400 font-black">Tampilan Resmi CBT</span>
                    </div>
                    <p className="text-xs text-purple-200/90 leading-relaxed">
                      Setiap butir soal akan ditampilkan lengkap dengan daftar nomor soal, pewaktu ujian, pembaca soal audio, serta panel jawaban otomatis sesuai tipe soal (Pilihan Ganda, PG Kompleks, Benar/Salah, Menjodohkan, Isian Singkat, dan Esai).
                    </p>
                  </div>

                  {/* Start Live CBT Button */}
                  <button
                    type="button"
                    onClick={handleStartGameplay}
                    className="w-full py-4 bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 font-black text-sm sm:text-base rounded-2xl shadow-xl transition transform active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Zap className="w-5 h-5 fill-slate-950" />
                    <span>BUKA SIMULASI CBT ({simulationUnifiedQuestions.length} SOAL)</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              )}

              {/* PHASE 3: REKAP HASIL SIMULASI CBT */}
              {waygroundPhase === "podium" && (
                <div className="space-y-6 text-center py-4 relative z-10 animate-fadeIn">
                  <div className="space-y-2">
                    <div className="w-16 h-16 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center mx-auto shadow-2xl">
                      <Trophy className="w-9 h-9" />
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black text-white">
                      Alhamdulillah! Simulasi CBT Selesai
                    </h2>
                    <p className="text-xs sm:text-sm text-purple-200">
                      Sesi Simulasi CBT Materi &ldquo;{waygroundSelectedPaket?.judul}&rdquo; Berhasil Dilaksanakan.
                    </p>
                  </div>

                  {/* Score & Accuracy Summary Card */}
                  <div className="p-5 rounded-2xl bg-white/10 border border-purple-400/30 max-w-lg mx-auto grid grid-cols-3 gap-3 text-center">
                    <div>
                      <span className="text-[10px] text-purple-300 font-bold uppercase block">
                        Skor Objektif
                      </span>
                      <span className="text-2xl font-black text-amber-300 tabular-nums">
                        {simGradableCount > 0
                          ? Math.round((waygroundCorrectCount / simGradableCount) * 100)
                          : 100}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-purple-300 font-bold uppercase block">
                        Benar / Dinilai
                      </span>
                      <span className="text-2xl font-black text-emerald-400 tabular-nums">
                        {waygroundCorrectCount} / {simGradableCount}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-purple-300 font-bold uppercase block">
                        Poin Simulasi
                      </span>
                      <span className="text-2xl font-black text-sky-300 tabular-nums">
                        {waygroundScore}
                      </span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => handleStartLiveGame(waygroundSelectedPaket || undefined)}
                      className="w-full sm:w-auto px-5 py-2.5 bg-purple-800 hover:bg-purple-700 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Ulangi Simulasi CBT</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsWaygroundGameOpen(false);
                        if (waygroundSelectedPaket) handleOpenAssignPr(waygroundSelectedPaket);
                      }}
                      className="w-full sm:w-auto px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <Clock className="w-4 h-4" />
                      <span>Tugaskan Sebagai Ujian CBT</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsWaygroundGameOpen(false)}
                      className="w-full sm:w-auto px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl transition cursor-pointer"
                    >
                      Tutup Ruang CBT
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL TUGASKAN UJIAN CBT (ASYNCHRONOUS CBT)               */}
      {/* ========================================================= */}
      {isAssignPrOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-purple-200 space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-purple-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center font-bold">
                  <Clock className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Tugaskan Ujian CBT ke Siswa</h3>
                  <p className="text-xs text-slate-500">Siswa dapat mengerjakan ujian CBT secara mandiri sesuai batas waktu.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAssignPrOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5">
              <div className="p-3 rounded-2xl bg-purple-50 border border-purple-100">
                <span className="text-[10px] font-black uppercase text-purple-700 block">Paket Aktivitas:</span>
                <strong className="text-xs text-slate-900 block mt-0.5">{assignPrPaket?.judul}</strong>
                <span className="text-[11px] text-slate-600 block mt-0.5">Topik: {assignPrPaket?.materi}</span>
              </div>

              {/* Kelas Target */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Pilih Kelas Sasaran:</label>
                <div className="grid grid-cols-3 gap-2">
                  {(["7", "8", "9"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setAssignPrKelas(k)}
                      className={`py-2 px-3 rounded-xl text-xs font-black border transition cursor-pointer ${
                        assignPrKelas === k
                          ? "bg-[#46178f] text-white border-[#46178f] shadow-xs"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-purple-50"
                      }`}
                    >
                      Kelas {k} SMP
                    </button>
                  ))}
                </div>
              </div>

              {/* Deadline & Kesempatan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Batas Waktu (Deadline):</label>
                  <input
                    type="datetime-local"
                    value={assignPrDeadline}
                    onChange={(e) => setAssignPrDeadline(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50 focus:outline-[#46178f]"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Batas Pengerjaan:</label>
                  <select
                    value={assignPrAttempts}
                    onChange={(e) => setAssignPrAttempts(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50 focus:outline-[#46178f]"
                  >
                    <option value="1x Kesempatan">1x Kesempatan</option>
                    <option value="2x Kesempatan">2x Kesempatan</option>
                    <option value="3x Kesempatan">3x Kesempatan</option>
                    <option value="Bebas (Tanpa Batas)">Bebas (Tanpa Batas)</option>
                  </select>
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2 p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={assignPrShuffle}
                    onChange={(e) => setAssignPrShuffle(e.target.checked)}
                    className="w-4 h-4 text-[#46178f] rounded accent-[#46178f]"
                  />
                  <span>Acak urutan soal dan pilihan jawaban</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={assignPrShowExplanations}
                    onChange={(e) => setAssignPrShowExplanations(e.target.checked)}
                    className="w-4 h-4 text-[#46178f] rounded accent-[#46178f]"
                  />
                  <span>Tampilkan pembahasan dalil naqli setelah siswa selesai</span>
                </label>
              </div>

              {/* Shareable Link Box */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Tautan Ujian CBT Siswa:</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin}/cbt/ujian?paket=${assignPrPaket?.id}&kls=${assignPrKelas}`}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-slate-100 text-slate-700 select-all"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const link = `${window.location.origin}/cbt/ujian?paket=${assignPrPaket?.id}&kls=${assignPrKelas}`;
                      copyTextSafely(link, "Tautan ujian CBT berhasil disalin!");
                    }}
                    className="px-3.5 py-2 bg-purple-50 hover:bg-purple-100 text-[#46178f] font-bold text-xs rounded-xl border border-purple-200 shrink-0 flex items-center gap-1 transition"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin</span>
                  </button>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAssignPrOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAssignPr}
                  className="px-5 py-2.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-md flex items-center gap-1.5 transition cursor-pointer active:scale-95"
                >
                  <Send className="w-4 h-4" />
                  <span>Terbitkan Ujian CBT Sekarang</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL PREVIEW RUANG UJIAN CBT PAI                         */}
      {/* ========================================================= */}
      {isDigitalClassOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto animate-fadeIn">
          <div
            className={`bg-white rounded-3xl ${
              digitalClassActiveTab === "kuis" ? "max-w-7xl" : "max-w-3xl"
            } w-full p-4 sm:p-6 shadow-2xl border border-purple-200 space-y-4 my-4 max-h-[94vh] flex flex-col justify-between transition-all`}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#46178f] text-white flex items-center justify-center font-black shadow-md">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase text-purple-900 bg-purple-100 px-2 py-0.5 rounded-md">
                      RUANG UJIAN CBT PAI
                    </span>
                    <span className="text-xs text-slate-500">
                      Kelas {activeDigitalClassPaket?.kelas} SMP • Semester {activeDigitalClassPaket?.semester}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 line-clamp-1">
                    {activeDigitalClassPaket?.judul}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsDigitalClassOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto shrink-0">
              {[
                { id: "modul", label: "📋 Kisi & Petunjuk CBT", desc: "Materi Ujian" },
                { id: "video", label: "🎬 Video Pengantar", desc: "Briefing Materi" },
                { id: "kuis", label: "📝 Latihan Soal CBT", desc: "Formatif" },
                { id: "tugas", label: "📊 Kriteria Penilaian CBT", desc: "Pedoman Skor" }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDigitalClassActiveTab(tab.id as any)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    digitalClassActiveTab === tab.id
                      ? "bg-[#46178f] text-white shadow-xs"
                      : "bg-slate-100 text-slate-700 hover:bg-purple-50"
                  }`}
                >
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Tab Contents */}
            <div className="overflow-y-auto space-y-4 pr-1 text-slate-800 flex-1">
              {/* TAB 1: MODUL & DALIL */}
              {digitalClassActiveTab === "modul" && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-purple-50 border border-purple-200 space-y-2">
                    <span className="text-[10px] uppercase font-black text-purple-900 block">Materi Inti Pembelajaran:</span>
                    <h4 className="text-base font-black text-purple-950">{activeDigitalClassPaket?.materi}</h4>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {activeDigitalClassPaket?.deskripsi}
                    </p>
                  </div>

                  {/* Dalil Calligraphy Box */}
                  <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white space-y-2 shadow-sm text-center">
                    <span className="text-[10px] uppercase font-black text-amber-300 block">Dalil Naqli Al-Qur'an:</span>
                    <p className="text-xl sm:text-2xl font-serif text-amber-200 py-1" dir="rtl">
                      يَا أَيُّهَا الَّذِينَ آمَنُوا إِذَا قُمْتُمْ إِلَى الصَّلَاةِ فَاغْسِلُوا وُجُوهَكُمْ
                    </p>
                    <p className="text-xs text-purple-200 italic max-w-lg mx-auto">
                      "Wahai orang-orang yang beriman! Apabila kamu hendak melaksanakan shalat, maka basuhlah wajahmu dan tanganmu sampai ke siku..." (QS. Al-Ma'idah: 6)
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <h5 className="text-xs font-black text-slate-900">Nilai Karakter & Budi Pekerti:</h5>
                    <ul className="text-xs text-slate-600 space-y-1 list-disc list-inside">
                      <li>Senantiasa menjaga kebersihan lahiriah dan batiniah dalam kehidupan sehari-hari.</li>
                      <li>Menumbuhkan sikap disiplin waktu shalat dan keikhlasan dalam beribadah kepada Allah SWT.</li>
                      <li>Membiasakan sikap tabayyun, menjauhi pertengkaran, dan menyayangi sesama manusia.</li>
                    </ul>
                  </div>
                </div>
              )}

              {/* TAB 2: VIDEO INTERAKTIF */}
              {digitalClassActiveTab === "video" && (() => {
                const matchedVideo =
                  videos.find(
                    (v) =>
                      v.kelas === activeDigitalClassPaket?.kelas &&
                      v.materi.toLowerCase().includes((activeDigitalClassPaket?.materi || "").split(" ")[0].toLowerCase())
                  ) ||
                  videos.find((v) => v.kelas === activeDigitalClassPaket?.kelas) ||
                  videos[0];
                return (
                  <div className="space-y-4">
                    <PaiVideoPlayer
                      videoKey={`dc-${activeDigitalClassPaket?.id || "vid"}-${matchedVideo?.id || "default"}`}
                      judul={matchedVideo?.judul || `Video Pengantar: ${activeDigitalClassPaket?.judul}`}
                      kelas={activeDigitalClassPaket?.kelas || matchedVideo?.kelas}
                      materi={activeDigitalClassPaket?.materi || matchedVideo?.materi}
                      durasi={matchedVideo?.durasi || "08:30"}
                      dalil={matchedVideo?.dalil || "QS. Al-Ma'idah: 6"}
                      terjemahan={matchedVideo?.terjemahan || activeDigitalClassPaket?.deskripsi}
                      naskah={matchedVideo?.naskah || activeDigitalClassPaket?.deskripsi}
                      videoUrl={matchedVideo?.videoUrl || ""}
                      compact
                    />

                    <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-100 text-xs text-slate-700">
                      <strong className="text-purple-950 block mb-1">Catatan Guru:</strong>
                      Tonton video penjelasan sampai tuntas sebelum melanjutkan ke latihan soal CBT mandiri.
                    </div>
                  </div>
                );
              })()}

              {/* TAB 3: LATIHAN SOAL CBT (TAMPILAN TERPADU IDENTIK GURU & SISWA) */}
              {digitalClassActiveTab === "kuis" && (
                <div className="space-y-3">
                  {dcFinished ? (
                    <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-br from-sky-50 to-indigo-50 border border-sky-200 text-center space-y-4">
                      <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0c56c8] text-white flex items-center justify-center shadow-md">
                        <Award className="w-8 h-8" />
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-lg font-black text-slate-900">
                          Pratinjau Ujian CBT Selesai
                        </h4>
                        <p className="text-xs text-slate-600">
                          Hasil uji coba ({digitalClassSourceSoal.length} total soal):{" "}
                          <strong className="text-[#0c56c8]">
                            {dcCorrectCount} / {Math.max(1, dcGradableCount)}
                          </strong>{" "}
                          soal otomatis terjawab benar (
                          {Math.round((dcCorrectCount / Math.max(1, dcGradableCount)) * 100)}%).
                        </p>
                      </div>
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDcCurrentIdx(0);
                            setDcAnswersMap({});
                            setDcFlaggedSet(new Set());
                            setDcFinished(false);
                            setDcSecondsLeft(
                              Math.max(5, Math.ceil((digitalClassUnifiedQuestions.length * 90) / 60)) * 60
                            );
                          }}
                          className="px-4 py-2 bg-[#0c56c8] hover:bg-[#09439e] text-white font-bold text-xs rounded-xl shadow-sm transition cursor-pointer flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Ulangi Pratinjau Soal</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <CbtExamWorkspace
                      schoolName={namaSekolah || "UPT SMPN 2 Rebang Tangkas"}
                      examTitle={activeDigitalClassPaket?.judul || "Paket Ujian CBT PAI"}
                      materiTitle={activeDigitalClassPaket?.materi || "Materi PAI SMP"}
                      studentName={`Pratinjau Guru (${guruNama})`}
                      className={`Kelas ${activeDigitalClassPaket?.kelas || "7"} SMP`}
                      subjectName="PAI"
                      durationMinutes={Math.max(
                        5,
                        Math.ceil((digitalClassUnifiedQuestions.length * 90) / 60)
                      )}
                      secondsLeft={dcSecondsLeft}
                      questions={digitalClassUnifiedQuestions}
                      visibleQuestions={digitalClassUnifiedQuestions.slice(
                        dcCurrentIdx,
                        dcCurrentIdx + 1
                      )}
                      currentIndex={dcCurrentIdx}
                      answersMap={dcAnswersMap}
                      flaggedSet={dcFlaggedSet}
                      onSelectIndex={(idx) => setDcCurrentIdx(idx)}
                      onPrev={() => setDcCurrentIdx((p) => Math.max(0, p - 1))}
                      onNext={() =>
                        setDcCurrentIdx((p) =>
                          Math.min(Math.max(0, digitalClassUnifiedQuestions.length - 1), p + 1)
                        )
                      }
                      onAnswerChange={(qId, ans) =>
                        setDcAnswersMap((prev) => ({ ...prev, [qId]: ans }))
                      }
                      onToggleFlag={(qId) =>
                        setDcFlaggedSet((prev) => {
                          const next = new Set(prev);
                          if (next.has(qId)) next.delete(qId);
                          else next.add(qId);
                          return next;
                        })
                      }
                      onFinishClick={handleFinishDigitalClassCbt}
                      onExit={() => setIsDigitalClassOpen(false)}
                      exitLabel="Tutup Ruang"
                      syncStatus="simulation"
                      showExplanationImmediately={true}
                    />
                  )}
                </div>
              )}

              {/* TAB 4: PANDUAN TUGAS */}
              {digitalClassActiveTab === "tugas" && (
                <div className="space-y-3">
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
                    <span className="text-[10px] uppercase font-black text-amber-800 block">Tugas Kelompok & Praktik:</span>
                    <h5 className="text-xs font-black text-slate-900">Studi Kasus Pembelajaran Bermakna</h5>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Diskusikan bersama kelompok 4 orang: bagaimana menerapkan konsep akhlak terpuji dan pencegahan perilaku menyimpang di lingkungan sekolah dan media sosial. Buatlah infografis atau ringkasan 1 lembar.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                    <strong className="text-slate-900 block">Kriteria Penilaian:</strong>
                    <div>1. Kedalaman analisis dalil Al-Qur'an dan Hadis (Bobot 40%)</div>
                    <div>2. Relevansi contoh penerapan kehidupan sehari-hari (Bobot 30%)</div>
                    <div>3. Kerapian penyajian dan kerja sama kelompok (Bobot 30%)</div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const url = `${window.location.origin}/cbt/ruang?id=${activeDigitalClassPaket?.id}`;
                    copyTextSafely(url, "Tautan ruang CBT berhasil disalin!");
                  }}
                  className="px-3.5 py-2 bg-purple-50 hover:bg-purple-100 text-[#46178f] border border-purple-200 font-bold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Link CBT</span>
                </button>
                {activeDigitalClassPaket && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDigitalClassOpen(false);
                      handleOpenShareLms(activeDigitalClassPaket);
                    }}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share ke Dashboard Siswa</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsDigitalClassOpen(false)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Tutup Ruang CBT
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: UPLOAD / TAMBAH MEDIA AJAR BARU                  */}
      {/* ========================================================= */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center font-bold">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Upload / Tambah Media Ajar</h3>
                  <p className="text-xs text-slate-500">Tambahkan materi baru sesuai tingkat kelas.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveNewMedia} className="space-y-3.5">
              {/* Category Selector */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Pilih Kategori Media Ajar:</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "video", label: "🎬 Video", bg: "hover:bg-sky-50" },
                    { id: "game", label: "🎮 Game", bg: "hover:bg-emerald-50" },
                    { id: "lms", label: "🖥️ CBT", bg: "hover:bg-teal-50" }
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setUploadCategory(cat.id as any)}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                        uploadCategory === cat.id
                          ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                          : `bg-slate-50 text-slate-700 border-slate-200 ${cat.bg}`
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Kelas & Semester */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Pilih Kelas:</label>
                  <select
                    value={formKelas}
                    onChange={(e) => setFormKelas(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                  >
                    <option value="7">Kelas VII (7) SMP</option>
                    <option value="8">Kelas VIII (8) SMP</option>
                    <option value="9">Kelas IX (9) SMP</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Semester:</label>
                  <select
                    value={formSemester}
                    onChange={(e) => setFormSemester(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                  >
                    <option value="1">Semester Ganjil (1)</option>
                    <option value="2">Semester Genap (2)</option>
                  </select>
                </div>
              </div>

              {/* Judul & Materi */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {uploadCategory === "game" ? "Pertanyaan Kuis / Tantangan:" : "Judul Media Ajar:"}
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    uploadCategory === "video"
                      ? "Contoh: Tata Cara Shalat Sunnah Rawatib"
                      : uploadCategory === "game"
                      ? "Contoh: Shalat yang dikerjakan saat terjadi gerhana bulan adalah..."
                      : "Contoh: Paket Ujian CBT Fikih Ibadah Terpadu"
                  }
                  value={formJudul}
                  onChange={(e) => setFormJudul(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium focus:outline-blue-600"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Topik / Materi Pokok:</label>
                <input
                  type="text"
                  placeholder="Contoh: Fikih Ibadah / Akidah Islam"
                  value={formMateri}
                  onChange={(e) => setFormMateri(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
                />
              </div>

              {/* Extra fields for Video */}
              {uploadCategory === "video" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-slate-700 block mb-1">
                        Link Video (YouTube / Google Drive / Vimeo / MP4):
                      </label>
                      <input
                        type="text"
                        placeholder="https://www.youtube.com/watch?v=... atau link MP4"
                        value={formVideoUrl}
                        onChange={(e) => setFormVideoUrl(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                      />
                      {formVideoUrl.trim() && (
                        <span className="text-[10px] font-bold text-emerald-700 mt-1 block">
                          {isIndexedDbVideoUrl(formVideoUrl)
                            ? "✓ Video Lokal (.mp4/.webm) tersimpan & siap diputar"
                            : getEmbedInfo(formVideoUrl).type === "youtube"
                            ? "✓ Link YouTube terdeteksi siap putar in-app"
                            : getEmbedInfo(formVideoUrl).type === "googledrive"
                            ? "✓ Link Google Drive terdeteksi siap putar"
                            : getEmbedInfo(formVideoUrl).type === "direct"
                            ? "✓ Video MP4/WebM terdeteksi siap putar"
                            : "ℹ URL terpasang (jika bukan link embed video, akan diputar via Studio Presentasi)"}
                        </span>
                      )}
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">Estimasi Durasi:</label>
                      <input
                        type="text"
                        placeholder="Contoh: 08:30"
                        value={formDurasi}
                        onChange={(e) => setFormDurasi(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">Dalil Naqli Al-Qur'an / Hadis:</label>
                      <input
                        type="text"
                        placeholder="Contoh: QS. Al-Baqarah: 222"
                        value={formDalil}
                        onChange={(e) => setFormDalil(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">Terjemahan Dalil:</label>
                      <input
                        type="text"
                        placeholder="Arti ayat / hadis..."
                        value={formTerjemahan}
                        onChange={(e) => setFormTerjemahan(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Extra fields for Game */}
              {uploadCategory === "game" && (
                <div className="space-y-2 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <label className="text-xs font-bold text-slate-800 block">Pilihan Jawaban (A, B, C, D):</label>
                  {formQuizOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-5 text-xs font-black">{String.fromCharCode(65 + idx)}.</span>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const copy = [...formQuizOptions];
                          copy[idx] = e.target.value;
                          setFormQuizOptions(copy);
                        }}
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                      />
                      <input
                        type="radio"
                        name="correctKey"
                        checked={formQuizKey === idx}
                        onChange={() => setFormQuizKey(idx)}
                        title="Tandai sebagai Kunci Jawaban Benar"
                        className="w-4 h-4 text-emerald-600 cursor-pointer"
                      />
                      <span className="text-[10px] text-slate-500 font-bold">Kunci</span>
                    </div>
                  ))}
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mt-1">Pembahasan Jawaban:</label>
                    <input
                      type="text"
                      placeholder="Uraikan dalil atau alasan mengapa jawaban tersebut benar..."
                      value={formQuizExplanation}
                      onChange={(e) => setFormQuizExplanation(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                    />
                  </div>
                </div>
              )}

              {/* Upload file optional */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {uploadCategory === "video"
                    ? "Atau Unggah File Video dari Komputer (.MP4 / .WebM / .MOV):"
                    : "Lampirkan Berkas (Opsional - Video / PDF / Word):"}
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  <label className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-slate-200">
                    <FileUp className="w-4 h-4 text-blue-600" />
                    <span>{isUploadingVideo ? "Memproses Video..." : "Pilih File Video / Berkas"}</span>
                    <input
                      type="file"
                      accept={uploadCategory === "video" ? "video/*" : undefined}
                      className="hidden"
                      onChange={handleUploadVideoFile}
                    />
                  </label>
                  {uploadedFileName && (
                    <span className="text-xs text-emerald-700 font-bold truncate max-w-xs">
                      ✓ {uploadedFileName}
                    </span>
                  )}
                </div>
              </div>

              {/* Deskripsi / Naskah */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {uploadCategory === "video" ? "Ringkasan Naskah Materi:" : "Uraian / Petunjuk Pengerjaan:"}
                </label>
                <textarea
                  rows={2}
                  placeholder="Ketik keterangan atau catatan pembelajaran di sini..."
                  value={formDeskripsi}
                  onChange={(e) => setFormDeskripsi(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 text-xs focus:outline-blue-600"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-700 hover:bg-blue-600 text-white font-black text-xs rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan Media Ajar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: EDIT MEDIA AJAR                                 */}
      {/* ========================================================= */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className={`bg-white rounded-3xl w-full p-5 sm:p-7 shadow-2xl border border-slate-200 space-y-4 my-8 ${
            editingItemType === "lms" ? "max-w-4xl max-h-[92vh] overflow-y-auto" : "max-w-xl"
          }`}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center font-bold">
                  <Edit3 className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Edit Media Ajar ({editingItemType === "lms" ? "CBT" : editingItemType.toUpperCase()})
                  </h3>
                  <p className="text-xs text-slate-500">Perbarui rincian konten media pembelajaran.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Tingkat Kelas:</label>
                  <select
                    value={formKelas}
                    onChange={(e) => setFormKelas(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                  >
                    <option value="7">Kelas VII (7) SMP</option>
                    <option value="8">Kelas VIII (8) SMP</option>
                    <option value="9">Kelas IX (9) SMP</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Semester:</label>
                  <select
                    value={formSemester}
                    onChange={(e) => setFormSemester(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                  >
                    <option value="1">Semester Ganjil (1)</option>
                    <option value="2">Semester Genap (2)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {editingItemType === "game" ? "Pertanyaan Kuis:" : "Judul Media:"}
                </label>
                <input
                  type="text"
                  required
                  value={formJudul}
                  onChange={(e) => setFormJudul(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Materi Pokok:</label>
                <input
                  type="text"
                  value={formMateri}
                  onChange={(e) => setFormMateri(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              {editingItemType === "video" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold text-slate-700 block mb-1">
                        Link Video (YouTube / Google Drive / Vimeo / MP4):
                      </label>
                      <input
                        type="text"
                        placeholder="https://www.youtube.com/watch?v=... atau upload file di bawah"
                        value={formVideoUrl}
                        onChange={(e) => setFormVideoUrl(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">Durasi:</label>
                      <input
                        type="text"
                        value={formDurasi}
                        onChange={(e) => setFormDurasi(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Atau Ganti dengan Upload File Video (.MP4 / .WebM):
                    </label>
                    <div className="flex items-center gap-2 flex-wrap">
                      <label className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-slate-200">
                        <FileUp className="w-4 h-4 text-blue-600" />
                        <span>{isUploadingVideo ? "Memproses Video..." : "Pilih File Video Lokal"}</span>
                        <input
                          type="file"
                          accept="video/*"
                          className="hidden"
                          onChange={handleUploadVideoFile}
                        />
                      </label>
                      {uploadedFileName && (
                        <span className="text-xs text-emerald-700 font-bold truncate max-w-xs">
                          ✓ {uploadedFileName}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">Dalil Naqli:</label>
                      <input
                        type="text"
                        value={formDalil}
                        onChange={(e) => setFormDalil(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">Terjemahan Dalil:</label>
                      <input
                        type="text"
                        value={formTerjemahan}
                        onChange={(e) => setFormTerjemahan(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                  </div>
                </>
              )}

              {editingItemType === "game" && (
                <div className="space-y-2 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <label className="text-xs font-bold text-slate-800 block">Pilihan Jawaban (A, B, C, D):</label>
                  {formQuizOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-5 text-xs font-black">{String.fromCharCode(65 + idx)}.</span>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const copy = [...formQuizOptions];
                          copy[idx] = e.target.value;
                          setFormQuizOptions(copy);
                        }}
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                      />
                      <input
                        type="radio"
                        name="editCorrectKey"
                        checked={formQuizKey === idx}
                        onChange={() => setFormQuizKey(idx)}
                        className="w-4 h-4 text-emerald-600 cursor-pointer"
                      />
                      <span className="text-[10px] text-slate-500 font-bold">Kunci</span>
                    </div>
                  ))}
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mt-1">Pembahasan:</label>
                    <input
                      type="text"
                      value={formQuizExplanation}
                      onChange={(e) => setFormQuizExplanation(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Deskripsi / Uraian:</label>
                <textarea
                  rows={2}
                  value={formDeskripsi}
                  onChange={(e) => setFormDeskripsi(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              {/* ========================================================= */}
              {/* LMS QUESTION BANK MANAGEMENT: 6 TIPE SOAL CBT             */}
              {/* ========================================================= */}
              {editingItemType === "lms" && (() => {
                const soalTypeMeta: { id: SharedMediaSoalType; label: string; short: string; badge: string }[] = [
                  { id: "pilihan_ganda", label: "Pilihan Ganda", short: "PG", badge: "bg-blue-100 text-blue-900 border-blue-200" },
                  { id: "pilihan_ganda_kompleks", label: "PG Kompleks", short: "PGK", badge: "bg-indigo-100 text-indigo-900 border-indigo-200" },
                  { id: "benar_salah", label: "Benar / Salah", short: "B/S", badge: "bg-emerald-100 text-emerald-900 border-emerald-200" },
                  { id: "menjodohkan", label: "Menjodohkan", short: "Jodoh", badge: "bg-violet-100 text-violet-900 border-violet-200" },
                  { id: "isian_singkat", label: "Isian Singkat", short: "Isian", badge: "bg-cyan-100 text-cyan-900 border-cyan-200" },
                  { id: "essay", label: "Esai / Uraian", short: "Esai", badge: "bg-amber-100 text-amber-950 border-amber-200" }
                ];

                const renderQuestionEditorFields = () => (
                  <div className="space-y-3.5">
                    {/* Pemilih 6 Tipe Soal CBT */}
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1.5">
                        Jenis / Tipe Soal CBT (Tampilan Ujian Siswa Menyesuaikan Tipe):
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {soalTypeMeta.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setLmsNewSoalType(t.id)}
                            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer text-left truncate ${
                              lmsNewSoalType === t.id
                                ? "bg-[#0c56c8] text-white border-[#0c56c8] shadow-xs"
                                : "bg-white text-slate-700 border-slate-200 hover:bg-sky-50"
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Teks Pertanyaan */}
                    <div>
                      <label className="text-xs font-bold text-slate-800 block mb-1">
                        Teks Pertanyaan / Stimulus Soal:
                      </label>
                      <textarea
                        rows={2}
                        value={lmsNewQuestion}
                        onChange={(e) => setLmsNewQuestion(e.target.value)}
                        placeholder={
                          lmsNewSoalType === "pilihan_ganda"
                            ? "Contoh: Iman kepada Allah Swt. adalah keyakinan hati bahwa..."
                            : lmsNewSoalType === "pilihan_ganda_kompleks"
                            ? "Contoh: Pilihlah 2 pernyataan yang termasuk adab membaca Al-Qur'an!"
                            : lmsNewSoalType === "benar_salah"
                            ? "Contoh: Tayamum dapat menggantikan wudhu apabila tidak ditemukan air yang suci."
                            : lmsNewSoalType === "menjodohkan"
                            ? "Contoh: Jodohkan nama malaikat di kolom kiri dengan tugasnya di kolom kanan!"
                            : lmsNewSoalType === "isian_singkat"
                            ? "Contoh: Malaikat yang bertugas menyampaikan wahyu adalah..."
                            : "Contoh: Jelaskan hikmah beriman kepada Hari Akhir bagi perilaku pelajar!"
                        }
                        className="w-full p-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:outline-[#0c56c8]"
                      />
                    </div>

                    {/* Input Khusus Tipe: Pilihan Ganda Tunggal */}
                    {lmsNewSoalType === "pilihan_ganda" && (
                      <div className="space-y-2 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-slate-800">
                            Pilihan Jawaban (A–D) & Kunci:
                          </label>
                          <span className="text-[11px] text-emerald-800 font-bold">
                            Kunci: Opsi {String.fromCharCode(65 + lmsNewKey)}
                          </span>
                        </div>
                        {lmsNewOptions.map((opt, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-[#0c56c8] text-white text-xs font-black flex items-center justify-center shrink-0">
                              {String.fromCharCode(65 + idx)}
                            </span>
                            <input
                              type="text"
                              placeholder={`Ketik pilihan ${String.fromCharCode(65 + idx)}...`}
                              value={opt}
                              onChange={(e) => {
                                const copy = [...lmsNewOptions];
                                copy[idx] = e.target.value;
                                setLmsNewOptions(copy);
                              }}
                              className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white focus:outline-[#0c56c8]"
                            />
                            <button
                              type="button"
                              onClick={() => setLmsNewKey(idx)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border flex items-center gap-1 whitespace-nowrap ${
                                lmsNewKey === idx
                                  ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                                  : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50"
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Kunci</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Input Khusus Tipe: Pilihan Ganda Kompleks (Multi-Jawaban) */}
                    {lmsNewSoalType === "pilihan_ganda_kompleks" && (
                      <div className="space-y-2 p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-indigo-950">
                            Opsi PG Kompleks (Centang semua jawaban benar):
                          </label>
                          <span className="text-[11px] font-bold text-indigo-800">
                            Dipilih:{" "}
                            {lmsNewKompleksKeys.map((k) => String.fromCharCode(65 + k)).join(", ") || "-"}
                          </span>
                        </div>
                        {lmsNewOptions.map((opt, idx) => {
                          const checked = lmsNewKompleksKeys.includes(idx);
                          return (
                            <div key={idx} className="flex items-center gap-2">
                              <span className="w-6 h-6 rounded-lg bg-indigo-700 text-white text-xs font-black flex items-center justify-center shrink-0">
                                {String.fromCharCode(65 + idx)}
                              </span>
                              <input
                                type="text"
                                placeholder={`Ketik pernyataan opsi ${String.fromCharCode(65 + idx)}...`}
                                value={opt}
                                onChange={(e) => {
                                  const copy = [...lmsNewOptions];
                                  copy[idx] = e.target.value;
                                  setLmsNewOptions(copy);
                                }}
                                className="flex-1 px-3 py-1.5 rounded-xl border border-indigo-200 text-xs bg-white focus:outline-indigo-600"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setLmsNewKompleksKeys((prev) =>
                                    prev.includes(idx) ? prev.filter((k) => k !== idx) : [...prev, idx]
                                  )
                                }
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border flex items-center gap-1 whitespace-nowrap ${
                                  checked
                                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                                    : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50"
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{checked ? "Benar" : "Tandai"}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Input Khusus Tipe: Benar / Salah */}
                    {lmsNewSoalType === "benar_salah" && (
                      <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                        <label className="text-xs font-bold text-emerald-950 block">
                          Kunci Pernyataan:
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {(["BENAR", "SALAH"] as const).map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => setLmsNewBenarSalahKey(val)}
                              className={`py-2.5 px-3 rounded-xl text-xs font-black border transition cursor-pointer ${
                                lmsNewBenarSalahKey === val
                                  ? val === "BENAR"
                                    ? "bg-emerald-600 text-white border-emerald-700 shadow-xs"
                                    : "bg-rose-600 text-white border-rose-700 shadow-xs"
                                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                              }`}
                            >
                              {val === "BENAR" ? "✓ PERNYATAAN BENAR" : "✕ PERNYATAAN SALAH"}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Input Khusus Tipe: Menjodohkan */}
                    {lmsNewSoalType === "menjodohkan" && (
                      <div className="p-3 rounded-2xl bg-violet-50/70 border border-violet-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-violet-950">
                            Pasangan Pernyataan (Kiri ↔ Pasangan Kanan):
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setLmsNewPasanganJodoh((prev) => [...prev, { left: "", right: "" }])
                            }
                            className="px-2.5 py-1 rounded-lg bg-violet-700 text-white text-[11px] font-bold cursor-pointer hover:bg-violet-800"
                          >
                            + Baris
                          </button>
                        </div>
                        {lmsNewPasanganJodoh.map((pair, pIdx) => (
                          <div key={pIdx} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-center">
                            <input
                              type="text"
                              placeholder={`Soal / Konsep ${pIdx + 1}...`}
                              value={pair.left}
                              onChange={(e) => {
                                const copy = [...lmsNewPasanganJodoh];
                                copy[pIdx] = { ...copy[pIdx], left: e.target.value };
                                setLmsNewPasanganJodoh(copy);
                              }}
                              className="px-3 py-1.5 rounded-xl border border-violet-200 text-xs bg-white"
                            />
                            <input
                              type="text"
                              placeholder={`Pasangan benar ${pIdx + 1}...`}
                              value={pair.right}
                              onChange={(e) => {
                                const copy = [...lmsNewPasanganJodoh];
                                copy[pIdx] = { ...copy[pIdx], right: e.target.value };
                                setLmsNewPasanganJodoh(copy);
                              }}
                              className="px-3 py-1.5 rounded-xl border border-violet-200 text-xs bg-white"
                            />
                            {lmsNewPasanganJodoh.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setLmsNewPasanganJodoh((prev) => prev.filter((_, i) => i !== pIdx))
                                }
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                                title="Hapus Baris"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Input Khusus Tipe: Isian Singkat */}
                    {lmsNewSoalType === "isian_singkat" && (
                      <div className="p-3 rounded-2xl bg-cyan-50/70 border border-cyan-200 space-y-1.5">
                        <label className="text-xs font-bold text-cyan-950 block">
                          Kunci Jawaban Isian Singkat (pisahkan alternatif dengan tanda |):
                        </label>
                        <input
                          type="text"
                          value={lmsNewIsianKey}
                          onChange={(e) => setLmsNewIsianKey(e.target.value)}
                          placeholder="Contoh: Jibril | Malaikat Jibril"
                          className="w-full px-3 py-2 rounded-xl border border-cyan-200 text-xs bg-white focus:outline-cyan-600"
                        />
                      </div>
                    )}

                    {/* Input Khusus Tipe: Esai / Uraian */}
                    {lmsNewSoalType === "essay" && (
                      <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                        <label className="text-xs font-bold text-amber-950 block">
                          Pedoman Penskoran / Kunci Jawaban Uraian:
                        </label>
                        <textarea
                          rows={2}
                          value={lmsNewEssayKey}
                          onChange={(e) => setLmsNewEssayKey(e.target.value)}
                          placeholder="Uraikan kriteria jawaban yang benar untuk pedoman penilaian..."
                          className="w-full p-2.5 rounded-xl border border-amber-200 text-xs bg-white focus:outline-amber-600"
                        />
                      </div>
                    )}

                    {/* Lampiran Visual / Dalil Opsional */}
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] font-bold text-slate-700">
                          Media Pendukung Soal (Gambar Ilustrasi / Ayat Qur&apos;an — Opsional):
                        </span>
                        <label className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1">
                          <Upload className="w-3 h-3" />
                          <span>Upload Gambar</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleUploadLmsSoalImage}
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={lmsNewGambarUrl}
                          onChange={(e) => setLmsNewGambarUrl(e.target.value)}
                          placeholder="URL Gambar atau pilih Upload Gambar di atas..."
                          className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                        />
                        <input
                          type="text"
                          value={lmsNewDalilArab}
                          onChange={(e) => setLmsNewDalilArab(e.target.value)}
                          placeholder="Teks Arab / Potongan Ayat (opsional)..."
                          dir="rtl"
                          className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                        />
                      </div>
                      {lmsNewDalilArab.trim() && (
                        <input
                          type="text"
                          value={lmsNewDalilTerjemahan}
                          onChange={(e) => setLmsNewDalilTerjemahan(e.target.value)}
                          placeholder="Terjemahan / arti ayat..."
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                        />
                      )}
                    </div>

                    {/* Pembahasan & Bobot */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">
                          Pembahasan / Dalil Naqli (Opsional):
                        </label>
                        <input
                          type="text"
                          value={lmsNewPembahasan}
                          onChange={(e) => setLmsNewPembahasan(e.target.value)}
                          placeholder="Contoh: QS. Al-Baqarah: 183..."
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">
                          Bobot Nilai Soal (Poin):
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={100}
                          step={5}
                          value={lmsNewBobot}
                          onChange={(e) => setLmsNewBobot(Number(e.target.value) || 20)}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white font-bold"
                        />
                      </div>
                    </div>
                  </div>
                );

                return (
                  <div className="pt-3 border-t border-purple-200 space-y-4">
                    {/* Section Banner Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-sky-50 via-indigo-50 to-purple-50 border border-sky-200">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-md bg-[#0c56c8] text-white font-black text-[10px] uppercase tracking-wider">
                            BANK SOAL UJIAN CBT
                          </span>
                          <span className="text-xs font-black text-slate-900">
                            6 Tipe Soal Interaktif PAI
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          Tampilan ujian siswa otomatis menyesuaikan jenis soal: PG, PG Kompleks, Benar/Salah, Menjodohkan, Isian Singkat, maupun Esai.
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                        <span className="px-3 py-1 rounded-xl bg-[#0c56c8] text-white font-black text-xs">
                          Total: {lmsEditingSoalList.length} Soal
                        </span>
                        {soalTypeMeta.map((meta) => {
                          const cnt = lmsEditingSoalList.filter((s) => s.tipe === meta.id).length;
                          if (cnt === 0) return null;
                          return (
                            <span
                              key={meta.id}
                              className={`px-2 py-1 rounded-xl font-bold text-[11px] border ${meta.badge}`}
                            >
                              {cnt} {meta.short}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {/* Navigation Tabs for Question Operations */}
                    <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
                      <button
                        type="button"
                        onClick={() => setLmsActiveSoalTab("list")}
                        className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                          lmsActiveSoalTab === "list"
                            ? "bg-[#46178f] text-white shadow-xs"
                            : "bg-slate-100 text-slate-700 hover:bg-purple-50"
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Daftar Soal Aktif ({lmsEditingSoalList.length})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setLmsActiveSoalTab("input")}
                        className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                          lmsActiveSoalTab === "input"
                            ? "bg-[#46178f] text-white shadow-xs"
                            : "bg-slate-100 text-slate-700 hover:bg-purple-50"
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ Form Tambah Soal</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setLmsActiveSoalTab("upload")}
                        className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                          lmsActiveSoalTab === "upload"
                            ? "bg-[#46178f] text-white shadow-xs"
                            : "bg-slate-100 text-slate-700 hover:bg-purple-50"
                        }`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload / Impor Berkas Soal</span>
                      </button>
                    </div>

                    {/* TAB 1: LIST / DAFTAR SOAL & DELETE */}
                    {lmsActiveSoalTab === "list" && (
                      <div className="space-y-3">
                        <div className="p-3 bg-gradient-to-r from-sky-50 via-indigo-50 to-purple-50 rounded-2xl border border-sky-200 flex items-center justify-between gap-3 flex-wrap">
                          <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-xl bg-[#0c56c8] text-white flex items-center justify-center font-black text-xs shadow-xs">
                              {lmsEditingSoalList.length}
                            </span>
                            <div>
                              <h5 className="text-xs font-black text-slate-900 leading-none">
                                Daftar Soal Paket CBT
                              </h5>
                              <span className="text-[11px] text-slate-500 font-medium">
                                Kelola butir soal dari berbagai tipe asesmen
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setIsInlineAddingSoal((prev) => !prev)}
                              className={`px-3.5 py-2 rounded-xl text-xs font-black shadow-md flex items-center gap-1.5 transition active:scale-95 cursor-pointer ${
                                isInlineAddingSoal
                                  ? "bg-slate-800 text-white hover:bg-slate-700"
                                  : "bg-gradient-to-r from-[#0c56c8] to-indigo-700 text-white"
                              }`}
                            >
                              <Plus className="w-4 h-4" />
                              <span>{isInlineAddingSoal ? "Tutup Form Tambah" : "+ TAMBAH SOAL"}</span>
                            </button>
                          </div>
                        </div>

                        {isInlineAddingSoal && (
                          <div className="p-4 rounded-2xl bg-white border-2 border-[#0c56c8]/40 shadow-lg space-y-3.5 animate-fadeIn">
                            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                              <strong className="text-xs font-black text-slate-900">
                                Tambah Butir Soal Baru (
                                {soalTypeMeta.find((t) => t.id === lmsNewSoalType)?.label})
                              </strong>
                              <button
                                type="button"
                                onClick={() => setIsInlineAddingSoal(false)}
                                className="text-slate-400 hover:text-slate-600 p-1 text-xs font-bold cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>

                            {renderQuestionEditorFields()}

                            <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => setIsInlineAddingSoal(false)}
                                className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={handleAddLmsSoal}
                                className="px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white font-black text-xs rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer"
                              >
                                <Plus className="w-4 h-4" />
                                <span>Simpan ke Daftar Soal</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Filter Tipe & Tombol Hapus Semua */}
                        <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-600">Filter:</span>
                            <button
                              type="button"
                              onClick={() => setLmsFilterSoalType("semua")}
                              className={`px-3 py-1 rounded-xl font-bold transition cursor-pointer text-xs ${
                                lmsFilterSoalType === "semua"
                                  ? "bg-slate-900 text-white"
                                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                              }`}
                            >
                              Semua ({lmsEditingSoalList.length})
                            </button>
                            {soalTypeMeta.map((t) => {
                              const count = lmsEditingSoalList.filter((s) => s.tipe === t.id).length;
                              if (count === 0) return null;
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => setLmsFilterSoalType(t.id)}
                                  className={`px-3 py-1 rounded-xl font-bold transition cursor-pointer text-xs ${
                                    lmsFilterSoalType === t.id
                                      ? "bg-slate-900 text-white"
                                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                                  }`}
                                >
                                  {t.label} ({count})
                                </button>
                              );
                            })}
                          </div>

                          {lmsEditingSoalList.length > 0 && (
                            <button
                              type="button"
                              onClick={handleClearAllLmsSoal}
                              className="text-rose-600 hover:text-rose-800 font-bold text-xs flex items-center gap-1 cursor-pointer p-1 rounded-lg hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus Semua Soal</span>
                            </button>
                          )}
                        </div>

                        {/* List Cards */}
                        <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                          {lmsEditingSoalList
                            .filter((s) => lmsFilterSoalType === "semua" || s.tipe === lmsFilterSoalType)
                            .map((soal, idx) => {
                              const typeInfo = soalTypeMeta.find((t) => t.id === soal.tipe) || soalTypeMeta[0];
                              return (
                                <div
                                  key={soal.id || idx}
                                  className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 hover:border-sky-300 transition space-y-2 relative"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="w-6 h-6 rounded-lg bg-[#0c56c8] text-white text-xs font-black flex items-center justify-center shrink-0">
                                        {idx + 1}
                                      </span>
                                      <span
                                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${typeInfo.badge}`}
                                      >
                                        {typeInfo.label}
                                      </span>
                                      {soal.gambarUrl && (
                                        <span className="text-[10px] text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded font-semibold">
                                          + Gambar
                                        </span>
                                      )}
                                      {soal.tableData && soal.tableData.headers?.length > 0 && (
                                        <span className="text-[10px] text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded font-semibold">
                                          + Tabel
                                        </span>
                                      )}
                                      {soal.dalilArab && (
                                        <span className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded font-semibold">
                                          + Dalil Arab
                                        </span>
                                      )}
                                      {soal.bobotNilai && (
                                        <span className="text-[10px] text-slate-500 font-semibold bg-white px-2 py-0.5 rounded border border-slate-200">
                                          Bobot: {soal.bobotNilai} Poin
                                        </span>
                                      )}
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => handleDeleteLmsSoal(soal.id)}
                                      className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition cursor-pointer flex items-center gap-1 text-xs"
                                      title="Hapus Butir Soal Ini"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                      <span className="text-[11px] text-rose-600 font-bold hidden sm:inline">
                                        Hapus
                                      </span>
                                    </button>
                                  </div>

                                  {soal.dalilArab && (
                                    <div className="ml-8 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
                                      <p className="text-base font-serif text-right text-slate-900" dir="rtl">
                                        {soal.dalilArab}
                                      </p>
                                      {soal.dalilTerjemahan && (
                                        <p className="text-[11px] italic text-slate-600">
                                          "{soal.dalilTerjemahan}"
                                        </p>
                                      )}
                                    </div>
                                  )}

                                  {soal.gambarUrl && (
                                    <div className="pl-8">
                                      <img
                                        src={soal.gambarUrl}
                                        alt="Ilustrasi soal"
                                        className="max-h-36 rounded-xl border border-slate-200 object-contain bg-white"
                                      />
                                    </div>
                                  )}

                                  {soal.tableData && soal.tableData.headers?.length > 0 && (
                                    <div className="pl-8 overflow-x-auto">
                                      <table className="w-full text-[11px] border-collapse rounded-lg overflow-hidden border border-slate-200 bg-white">
                                        <thead>
                                          <tr className="bg-sky-50 text-sky-900">
                                            {soal.tableData.headers.map((h, hIdx) => (
                                              <th key={hIdx} className="px-2 py-1 text-left font-bold border border-slate-200">
                                                {h}
                                              </th>
                                            ))}
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {soal.tableData.rows.map((row, rIdx) => (
                                            <tr key={rIdx}>
                                              {row.map((cell, cIdx) => (
                                                <td key={cIdx} className="px-2 py-1 border border-slate-200 text-slate-700">
                                                  {cell}
                                                </td>
                                              ))}
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}

                                  <p className="text-xs font-extrabold text-slate-900 pl-8 leading-snug whitespace-pre-wrap">
                                    {soal.pertanyaan}
                                  </p>

                                  {soal.tipe === "pilihan_ganda" && soal.pilihan && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-8 pt-1">
                                      {soal.pilihan.map((opt, optIdx) => (
                                        <div
                                          key={optIdx}
                                          className={`p-2 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                                            optIdx === soal.kunci
                                              ? "bg-emerald-50 border-emerald-400 text-emerald-950 font-black"
                                              : "bg-white border-slate-200 text-slate-700"
                                          }`}
                                        >
                                          <span className="font-mono font-black shrink-0 self-start">
                                            {String.fromCharCode(65 + optIdx)}.
                                          </span>
                                          <span className="whitespace-pre-wrap break-words flex-1">{opt}</span>
                                          {optIdx === soal.kunci && (
                                            <span className="ml-auto text-[9px] font-black text-emerald-800 bg-emerald-200 px-1.5 py-0.5 rounded shrink-0">
                                              KUNCI
                                            </span>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {soal.tipe === "pilihan_ganda_kompleks" && soal.pilihan && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-8 pt-1">
                                      {soal.pilihan.map((opt, optIdx) => {
                                        const isKey = soal.kunciKompleks?.includes(optIdx);
                                        return (
                                          <div
                                            key={optIdx}
                                            className={`p-2 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                                              isKey
                                                ? "bg-indigo-50 border-indigo-400 text-indigo-950 font-bold"
                                                : "bg-white border-slate-200 text-slate-700"
                                            }`}
                                          >
                                            <span className="font-mono font-black shrink-0 self-start">
                                              {isKey ? "☑" : "☐"} {String.fromCharCode(65 + optIdx)}.
                                            </span>
                                            <span className="whitespace-pre-wrap break-words flex-1">{opt}</span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {soal.tipe === "benar_salah" && (
                                    <div className="pl-8 pt-1">
                                      <span
                                        className={`inline-block px-3 py-1 rounded-lg text-xs font-black border ${
                                          soal.kunciBenarSalah === "SALAH"
                                            ? "bg-rose-50 border-rose-300 text-rose-800"
                                            : "bg-emerald-50 border-emerald-300 text-emerald-800"
                                        }`}
                                      >
                                        Kunci: {soal.kunciBenarSalah || "BENAR"}
                                      </span>
                                    </div>
                                  )}

                                  {soal.tipe === "menjodohkan" && soal.pasanganJodoh && (
                                    <div className="pl-8 pt-1 space-y-1">
                                      {soal.pasanganJodoh.map((pair) => (
                                        <div
                                          key={pair.id}
                                          className="flex items-center gap-2 text-xs bg-white border border-violet-200 rounded-xl px-2.5 py-1.5"
                                        >
                                          <span className="font-semibold text-slate-800">{pair.kiri}</span>
                                          <span className="text-violet-600 font-black">↔</span>
                                          <span className="font-bold text-violet-900">{pair.kanan}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {soal.tipe === "isian_singkat" && (
                                    <div className="pl-8 pt-1">
                                      <div className="p-2 rounded-xl bg-cyan-50 border border-cyan-200 text-xs text-cyan-950 font-bold">
                                        Kunci Isian:{" "}
                                        {Array.isArray(soal.kunciIsian)
                                          ? soal.kunciIsian.join(" | ")
                                          : soal.kunciIsian || "-"}
                                      </div>
                                    </div>
                                  )}

                                  {soal.tipe === "essay" && (
                                    <div className="pl-8 pt-1">
                                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                                        <strong className="block text-[10px] uppercase font-black text-amber-800">
                                          Kunci Jawaban / Pedoman Penskoran:
                                        </strong>
                                        <p className="text-xs leading-relaxed">
                                          {soal.kunciEssay || "Belum ada kunci uraian."}
                                        </p>
                                      </div>
                                    </div>
                                  )}

                                  {soal.pembahasan && (
                                    <div className="pl-8 text-[11px] text-slate-500 italic">
                                      Pembahasan / Dalil: {soal.pembahasan}
                                    </div>
                                  )}
                                </div>
                              );
                            })}

                          {lmsEditingSoalList.length === 0 && (
                            <div className="text-center py-8 rounded-2xl bg-white border-2 border-dashed border-slate-300 space-y-3">
                              <p className="text-xs text-slate-500 font-medium">
                                Belum ada butir soal di dalam paket kelas ini. Tambahkan soal sekarang!
                              </p>
                              <div className="flex justify-center gap-2 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLmsNewSoalType("pilihan_ganda");
                                    setIsInlineAddingSoal(true);
                                  }}
                                  className="px-4 py-2 bg-[#0c56c8] hover:bg-blue-700 text-white text-xs font-black rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer transition"
                                >
                                  <Plus className="w-4 h-4" />
                                  <span>+ Tambah Soal CBT</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setLmsActiveSoalTab("upload")}
                                  className="px-4 py-2 bg-purple-50 hover:bg-purple-100 text-[#46178f] border border-purple-200 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer transition"
                                >
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>Upload Berkas Soal</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* TAB 2: INPUT MANUAL SOAL (6 TIPE) */}
                    {lmsActiveSoalTab === "input" && (
                      <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200 space-y-3.5">
                        <div className="pb-2 border-b border-sky-200">
                          <span className="text-xs font-black text-slate-900">
                            Formulir Tambah Soal Manual (6 Tipe Soal CBT)
                          </span>
                        </div>

                        {renderQuestionEditorFields()}

                        <div className="pt-2 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setLmsActiveSoalTab("list")}
                            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={handleAddLmsSoal}
                            className="px-5 py-2.5 bg-[#0c56c8] hover:bg-blue-700 text-white font-black text-xs rounded-xl shadow-md flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            <span>+ Tambahkan Soal ke Paket</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* TAB 3: UPLOAD / IMPORT BERKAS SOAL WORD, PDF & TEKS */}
                    {lmsActiveSoalTab === "upload" && (
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
                          <div>
                            <span className="text-xs font-black text-slate-900 block">
                              Upload Berkas Soal (Word / PDF / Teks)
                            </span>
                            <p className="text-[11px] text-slate-500">
                              Mendukung Microsoft Word (.docx, .doc), PDF (.pdf), .txt, JSON, &amp; CSV — otomatis menyesuaikan 6 tipe soal, gambar, tabel, dalil Arab, dan kunci jawaban.
                            </p>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <label className="px-3.5 py-2 bg-white hover:bg-purple-50 text-[#46178f] border border-purple-300 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-2xs whitespace-nowrap">
                              <FileUp className="w-4 h-4" />
                              <span>{lmsIsParsingUpload ? "Membaca Berkas..." : "Pilih Word / PDF / Teks"}</span>
                              <input
                                type="file"
                                accept=".docx,.doc,.pdf,.txt,.json,.csv"
                                className="hidden"
                                disabled={lmsIsParsingUpload}
                                onChange={handleFileUploadSoal}
                              />
                            </label>

                            <button
                              type="button"
                              onClick={() => {
                                const sampleTxt = `1. Siapakah malaikat yang bertugas meniup sangkakala pada hari kiamat?
A. Malaikat Jibril
B. Malaikat Mikail
C. Malaikat Israfil
D. Malaikat Izrail
Kunci: C
Pembahasan: QS. Yasin: 51 dan hadis shahih mengenai malaikat Israfil.

[PG_KOMPLEKS]
Pilih dua pernyataan yang termasuk hikmah beriman kepada Allah Swt.!
A. Hati menjadi tenang
B. Bersikap sombong atas harta
C. Rajin beribadah dengan ikhlas
D. Lalai melaksanakan shalat
Kunci: A, C

[BENAR_SALAH]
Tayamum merupakan keringanan bersuci menggunakan debu suci ketika tidak ada air.
Kunci: BENAR

[MENJODOHKAN]
Jodohkan sifat wajib Allah di sebelah kiri dengan artinya di sebelah kanan!
Wujud -> Ada
Qidam -> Terdahulu
Baqa -> Kekal

[ISIAN]
Malaikat yang bertugas menyampaikan wahyu kepada para nabi adalah...
Kunci: Jibril

[ESSAY]
Uraikan minimal 3 manfaat beriman kepada Hari Pembalasan bagi kehidupan seorang pelajar muslim!
Kunci: Menumbuhkan integritas, rajin beramal saleh, dan takut berbuat curang atau maksiat.`;
                                setLmsUploadText(sampleTxt);
                                setLmsUploadRichContext(null);
                                setLmsUploadedDrafts(parseCbtQuestionText(sampleTxt));
                                setLmsUploadWarnings([]);
                                showToast("Contoh format lengkap 6 tipe soal berhasil dimuat!");
                              }}
                              className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl cursor-pointer whitespace-nowrap"
                            >
                              Isi Contoh Template
                            </button>
                          </div>
                        </div>

                        {lmsUploadedFileName && (
                          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center justify-between gap-2 flex-wrap">
                            <span className="flex items-center gap-2">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>Berkas terpilih: {lmsUploadedFileName}</span>
                            </span>
                            {lmsUploadedDrafts && (
                              <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[11px] font-black">
                                {lmsUploadedDrafts.length} Soal Terdeteksi Otomatis
                              </span>
                            )}
                          </div>
                        )}

                        {lmsUploadWarnings.length > 0 && (
                          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                            {lmsUploadWarnings.map((w, wIdx) => (
                              <div key={wIdx} className="flex items-start gap-2">
                                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                <span>{w}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {lmsUploadedDrafts && lmsUploadedDrafts.length > 0 && (
                          <div className="p-3 rounded-2xl bg-white border border-sky-200 space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-xs font-black text-sky-900">
                                Pratinjau Susunan Soal Otomatis ({lmsUploadedDrafts.length} Butir)
                              </span>
                              <span className="text-[11px] text-slate-500">
                                Susunan sesuai berkas asli • Ubah tipe bila perlu sebelum diimpor
                              </span>
                            </div>
                            <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
                              {lmsUploadedDrafts.map((d, dIdx) => (
                                <div
                                  key={dIdx}
                                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs"
                                >
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-black text-[#0c56c8]">#{dIdx + 1}</span>
                                      {d.imageUrl && (
                                        <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                                          + Gambar
                                        </span>
                                      )}
                                      {d.tableData && (
                                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                                          + Tabel
                                        </span>
                                      )}
                                      {d.quranArabic && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                          + Dalil Arab
                                        </span>
                                      )}
                                    </div>
                                    <select
                                      value={d.type}
                                      onChange={(e) => {
                                        const nextType = e.target.value as ParsedCbtQuestionDraft["type"];
                                        setLmsUploadedDrafts((prev) =>
                                          prev
                                            ? prev.map((item, idx) =>
                                                idx === dIdx ? { ...item, type: nextType } : item
                                              )
                                            : prev
                                        );
                                      }}
                                      className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-700 shrink-0"
                                    >
                                      <option value="pilihan_ganda">Pilihan Ganda</option>
                                      <option value="pilihan_ganda_kompleks">PG Kompleks</option>
                                      <option value="benar_salah">Benar / Salah</option>
                                      <option value="menjodohkan">Menjodohkan</option>
                                      <option value="isian_singkat">Isian Singkat</option>
                                      <option value="esai">Esai / Uraian</option>
                                    </select>
                                  </div>

                                  {d.quranArabic && (
                                    <p className="font-arabic text-base text-right text-[#0B1B3B] bg-white p-2 rounded-lg border border-slate-200 whitespace-pre-wrap" dir="rtl">
                                      {d.quranArabic}
                                    </p>
                                  )}

                                  {d.tableData?.headers?.length ? (
                                    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                                      <table className="w-full text-[11px] text-left">
                                        <thead className="bg-slate-100 font-bold">
                                          <tr>
                                            {d.tableData.headers.map((h, hi) => (
                                              <th key={hi} className="px-2 py-1 border-b border-slate-200 whitespace-pre-wrap">
                                                {h}
                                              </th>
                                            ))}
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                          {d.tableData.rows.map((r, ri) => (
                                            <tr key={ri}>
                                              {r.map((cell, ci) => (
                                                <td key={ci} className="px-2 py-1 whitespace-pre-wrap">
                                                  {cell}
                                                </td>
                                              ))}
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  ) : null}

                                  <p className="font-semibold text-slate-800 whitespace-pre-wrap leading-relaxed">
                                    {d.questionText}
                                  </p>

                                  {d.imageUrl && (
                                    <img
                                      src={d.imageUrl}
                                      alt={`Gambar soal ${dIdx + 1}`}
                                      className="max-h-28 rounded-lg border border-slate-200 object-contain"
                                    />
                                  )}

                                  {(d.type === "pilihan_ganda" || d.type === "pilihan_ganda_kompleks") &&
                                    d.options.length > 0 && (
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                                        {d.options.map((opt) => {
                                          const isKey =
                                            d.type === "pilihan_ganda"
                                              ? d.correctOptionKey === opt.key
                                              : d.correctComplexKeys?.includes(opt.key);
                                          return (
                                            <div
                                              key={opt.key}
                                              className={`px-2 py-1 rounded-lg border text-[11px] whitespace-pre-wrap ${
                                                isKey
                                                  ? "bg-emerald-50 border-emerald-400 text-emerald-900 font-bold"
                                                  : "bg-white border-slate-200 text-slate-700"
                                              }`}
                                            >
                                              <strong className="mr-1">{opt.key}.</strong>
                                              {opt.text}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}

                                  {d.type === "benar_salah" && (
                                    <div className="text-[11px] font-bold text-emerald-700">
                                      Kunci: {d.correctOptionKey || "BENAR"}
                                    </div>
                                  )}

                                  {d.type === "menjodohkan" && d.matchingPairs && d.matchingPairs.length > 0 && (
                                    <div className="space-y-1">
                                      {d.matchingPairs.map((pair) => (
                                        <div key={pair.id} className="flex items-center gap-1.5 text-[11px] bg-white px-2 py-1 rounded border border-violet-200">
                                          <span className="font-semibold">{pair.left}</span>
                                          <span className="text-violet-600 font-black">↔</span>
                                          <span className="font-bold text-violet-900">{pair.right}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {d.type === "isian_singkat" && d.shortAnswerAccepted?.length ? (
                                    <div className="text-[11px] font-bold text-cyan-800">
                                      Kunci Isian: {d.shortAnswerAccepted.join(" | ")}
                                    </div>
                                  ) : null}

                                  {d.type === "esai" && d.essayRubric && (
                                    <div className="text-[11px] text-amber-800 whitespace-pre-wrap">
                                      Pedoman / Kunci Esai: {d.essayRubric}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="text-xs font-bold text-slate-700 block mb-1">
                            Naskah Soal (Dapat Disunting Langsung):
                          </label>
                          <textarea
                            rows={6}
                            value={lmsUploadText}
                            onChange={(e) => {
                              const nextText = e.target.value;
                              setLmsUploadText(nextText);
                              if (nextText.trim()) {
                                setLmsUploadedDrafts(
                                  parseCbtQuestionText(nextText, lmsUploadRichContext || undefined)
                                );
                              } else {
                                setLmsUploadedDrafts(null);
                              }
                            }}
                            placeholder={`Pilih berkas Word (.docx/.doc) atau PDF (.pdf), atau tempel soal di sini:\n1. Pertanyaan...\nA. Opsi A\nB. Opsi B\nKunci: A`}
                            className="w-full p-3 rounded-xl border border-slate-300 text-xs font-mono bg-white focus:outline-[#46178f]"
                          />
                        </div>

                        <div className="pt-2 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setLmsActiveSoalTab("list")}
                            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={handleProcessUploadSoal}
                            className="px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-black text-xs rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer"
                          >
                            <Upload className="w-4 h-4" />
                            <span>Proses &amp; Impor Semua Soal ke Paket</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan Perubahan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: GENERATE AI MEDIA AJAR (SESUAI KELASNYA)          */}
      {/* ========================================================= */}
      {isAiModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-yellow-500 text-slate-950 flex items-center justify-center font-bold shadow-xs">
                  <Sparkles className="w-5 h-5 text-slate-950 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">AI Media Ajar Generator</h3>
                  <p className="text-xs text-slate-500">
                    Otomatisasi bahan ajar sesuai capaian kurikulum per kelas.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!aiIsGenerating) setIsAiModalOpen(false);
                }}
                disabled={aiIsGenerating}
                className="text-slate-400 hover:text-slate-600 text-lg p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {!aiIsGenerating ? (
              <div className="space-y-4">
                {/* 1. Pilih Kelas Target */}
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    1. Tentukan Tingkat Kelas Target:
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["7", "8", "9"] as ("7" | "8" | "9")[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          setAiKelas(k);
                          setAiMateriSelection("");
                        }}
                        className={`py-2 px-3 rounded-2xl text-xs font-black border transition text-center cursor-pointer ${
                          aiKelas === k
                            ? "bg-emerald-800 text-amber-300 border-emerald-900 shadow-md ring-2 ring-emerald-500/50"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        Kelas {k} SMP
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Pilih Semester */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Semester:</label>
                    <select
                      value={aiSemester}
                      onChange={(e) => setAiSemester(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                    >
                      <option value="1">Semester Ganjil (1)</option>
                      <option value="2">Semester Genap (2)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Jenis Media:</label>
                    <select
                      value={aiMediaType}
                      onChange={(e) => setAiMediaType(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                    >
                      <option value="semua">⭐ Paket Lengkap (Video, Game, & CBT)</option>
                      <option value="video">🎬 Video & Naskah</option>
                      <option value="game">🎮 Game Edukasi</option>
                      <option value="lms">🖥️ Paket Ujian CBT</option>
                    </select>
                  </div>
                </div>

                {/* 3. Pilih Materi Berdasarkan Kurikulum Kelas Terpilih */}
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    2. Pilih Materi Pokok Kurikulum PAI Kelas {aiKelas}:
                  </label>
                  <select
                    value={aiMateriSelection}
                    onChange={(e) => setAiMateriSelection(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50"
                  >
                    <option value="">-- Pilih Topik Kurikulum Merdeka --</option>
                    {availableTopics.map((m) => (
                      <option key={m.id} value={m.judulMateri}>
                        [{m.kategori}] {m.judulMateri}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 4. Atau Ketik Topik Manual */}
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Atau Ketik Judul / Submateri Sendiri:
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Praktik Shalat Jamak & Qashar Musafir..."
                    value={aiCustomTopic}
                    onChange={(e) => setAiCustomTopic(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium focus:outline-emerald-600"
                  />
                </div>

                {/* Info preview */}
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                  <span className="font-bold flex items-center gap-1.5 text-amber-900">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-700" />
                    <span>Penyesuaian Otomatis Capaian Kelas {aiKelas}:</span>
                  </span>
                  <p className="text-[11px] text-amber-900/80 leading-relaxed">
                    AI menyusun dalil naqli, narasi video, soal kuis interaktif, dan paket ujian CBT yang akurat sesuai buku PAI SMP Kemdikbudristek.
                  </p>
                </div>

                {/* Buttons */}
                <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsAiModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleRunAiGenerator}
                    className="px-5 py-2.5 bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800 hover:from-emerald-600 hover:to-teal-600 text-white font-black text-xs rounded-xl shadow-lg flex items-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-amber-300 animate-pulse" />
                    <span>GENERATE SEKARANG</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Loading Generator Animation */
              <div className="py-8 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto shadow-inner animate-spin">
                  <Sparkles className="w-8 h-8 text-emerald-600" />
                </div>
                <div className="space-y-1.5">
                  <h4 className="text-base font-black text-slate-900">
                    AI Sedang Membuat Media Ajar Kelas {aiKelas}...
                  </h4>
                  <p className="text-xs text-slate-500 font-mono">{aiStep}</p>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden border border-slate-200">
                  <div
                    className="bg-gradient-to-r from-emerald-500 to-teal-600 h-full transition-all duration-300"
                    style={{ width: `${aiProgress}%` }}
                  ></div>
                </div>

                <span className="text-[11px] font-bold text-emerald-800">
                  {aiProgress}% Selesai
                </span>
              </div>
            )}
          </div>
        </div>
      )}
      {/* ========================================================= */}
      {/* MODAL 4: SHARE MEDIA AJAR / TUGAS KE DASHBOARD SISWA       */}
      {/* ========================================================= */}
      {isShareSiswaModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-emerald-200 space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Share ke Dashboard Siswa
                  </h3>
                  <p className="text-xs text-slate-500">
                    Siswa langsung dapat melihat & mengerjakan / play tugas ini di Dashboard mereka.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsShareSiswaModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmShareToSiswa} className="space-y-3.5">
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-black text-emerald-900 uppercase">
                  Jenis:{" "}
                  {shareDraftType === "video"
                    ? "🎬 Video Pembelajaran"
                    : shareDraftType === "game"
                    ? "🎮 Game Kuis Edukasi"
                    : "🖥️ Paket Ujian CBT"}
                </span>
                {shareDraftType !== "video" && (
                  <span className="text-[11px] font-bold text-[#46178f] bg-purple-100 px-2.5 py-0.5 rounded-full">
                    {shareDraftSoalList.filter((s) => s.tipe === "pilihan_ganda").length} PG •{" "}
                    {shareDraftSoalList.filter((s) => s.tipe === "essay").length} Essay
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Target Jenjang Kelas:
                  </label>
                  <select
                    value={shareDraftKelas}
                    onChange={(e) => {
                      setShareDraftKelas(e.target.value as any);
                      setShareDraftRombel("SEMUA");
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                  >
                    <option value="SEMUA">Semua Kelas (7, 8, & 9 SMP)</option>
                    <option value="7">Kelas VII (7) SMP</option>
                    <option value="8">Kelas VIII (8) SMP</option>
                    <option value="9">Kelas IX (9) SMP</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Target Rombel Kelas (Opsional):
                  </label>
                  <select
                    value={shareDraftRombel}
                    onChange={(e) => setShareDraftRombel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                  >
                    <option value="SEMUA">Semua Rombel di Jenjang Ini</option>
                    {classes
                      .filter((c) => {
                        if (shareDraftKelas === "SEMUA") return true;
                        const prefix = shareDraftKelas === "7" ? "VII" : shareDraftKelas === "8" ? "VIII" : "IX";
                        return c.id.startsWith(prefix) || c.id.includes(shareDraftKelas);
                      })
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          Khusus Kelas {c.id}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Judul Media / Tugas di Dashboard Siswa:
                </label>
                <input
                  type="text"
                  required
                  value={shareDraftJudul}
                  onChange={(e) => setShareDraftJudul(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold focus:outline-emerald-600"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Instruksi / Pesan Guru untuk Siswa:
                </label>
                <textarea
                  rows={2}
                  value={shareDraftInstruksi}
                  onChange={(e) => setShareDraftInstruksi(e.target.value)}
                  placeholder="Contoh: Kerjakan semua soal pilihan ganda & uraian dengan jujur sebelum batas waktu!"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-emerald-600"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Batas Waktu Pengerjaan (Deadline):
                </label>
                <input
                  type="datetime-local"
                  value={shareDraftDeadline}
                  onChange={(e) => setShareDraftDeadline(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsShareSiswaModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white font-black text-xs rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Kirim & Tayangkan di Dashboard Siswa</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 5: MONITOR MEDIA DISHARE & HASIL PENGERJAAN SISWA   */}
      {/* ========================================================= */}
      {isMonitorSharedModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Media Ajar Aktif di Dashboard Siswa & Hasil Pengerjaan
                  </h3>
                  <p className="text-xs text-slate-500">
                    Pantau daftar tugas/media yang sedang tampil di Dashboard Siswa beserta nilai siswa yang telah mengerjakan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsMonitorSharedModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {sharedToSiswaList.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-300 space-y-2">
                <Share2 className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs font-bold text-slate-700">
                  Belum ada Media Ajar yang dibagikan ke Dashboard Siswa.
                </p>
                <p className="text-[11px] text-slate-500">
                  Klik tombol "Share ke Dashboard Siswa" pada Video, Game Kuis, atau Paket Ujian CBT untuk menayangkannya ke siswa.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Filter Tabs in Monitor Modal */}
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80 w-fit">
                  {(
                    [
                      { id: "ALL", label: `Semua (${sharedToSiswaList.length})` },
                      { id: "video", label: `Video (${sharedVideos.length})` },
                      { id: "game", label: `Game (${sharedGameItems.length})` },
                      { id: "lms", label: `Ujian CBT (${sharedCbtItems.length})` }
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setMonitorFilterType(tab.id);
                        const firstInFilter =
                          tab.id === "ALL"
                            ? sharedToSiswaList[0]
                            : sharedToSiswaList.find((i) => i.type === tab.id);
                        if (firstInFilter) setSelectedMonitorMediaId(firstInFilter.id);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                        monitorFilterType === tab.id
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                  {/* Left: Shared items list */}
                  <div className="lg:col-span-2 space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {sharedToSiswaList
                      .filter((item) => monitorFilterType === "ALL" || item.type === monitorFilterType)
                      .map((item) => {
                        const countSubs = sharedSubmissions.filter((s) => s.sharedMediaId === item.id).length;
                        const isSelected = (selectedMonitorMediaId || sharedToSiswaList[0]?.id) === item.id;

                        return (
                          <div
                            key={item.id}
                            onClick={() => setSelectedMonitorMediaId(item.id)}
                            className={`p-3 rounded-2xl border transition cursor-pointer space-y-2 ${
                              isSelected
                                ? "bg-emerald-50 border-emerald-400 shadow-xs"
                                : "bg-slate-50 border-slate-200 hover:border-emerald-300"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[11px] font-semibold text-slate-600">
                                {item.type === "lms" ? "Ujian CBT" : item.type === "video" ? "Video" : "Game"} ·{" "}
                                {item.rombelTarget && item.rombelTarget !== "SEMUA"
                                  ? item.rombelTarget
                                  : item.kelasTarget === "SEMUA"
                                  ? "Semua Kls"
                                  : `Kls ${item.kelasTarget}`}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUnshareFromSiswa(item.id, item.judul);
                                }}
                                className="text-rose-500 hover:text-rose-700 p-1 rounded-lg hover:bg-rose-50 cursor-pointer"
                                title="Hapus dari Dashboard Siswa"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <h4 className="text-xs font-bold text-slate-900 line-clamp-2">{item.judul}</h4>
                            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 tabular-nums">
                              <span>{countSubs} Siswa Mengerjakan</span>
                              <span>{item.sharedAt}</span>
                            </div>
                          </div>
                        );
                      })}
                  </div>

                {/* Right: Submissions for selected shared item */}
                <div className="lg:col-span-3 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 max-h-[420px] overflow-y-auto">
                  {(() => {
                    const activeId = selectedMonitorMediaId || sharedToSiswaList[0]?.id;
                    const activeItem = sharedToSiswaList.find((i) => i.id === activeId);
                    const subs = sharedSubmissions.filter((s) => s.sharedMediaId === activeId);

                    return (
                      <>
                        <div className="pb-2 border-b border-slate-200">
                          <span className="text-[10px] font-black uppercase text-emerald-700 block">
                            Daftar Siswa yang Sudah Mengerjakan / Play:
                          </span>
                          <h4 className="text-xs font-black text-slate-900 mt-0.5">
                            {activeItem?.judul}
                          </h4>
                        </div>

                        {subs.length === 0 ? (
                          <div className="py-10 text-center text-xs text-slate-500">
                            Belum ada siswa yang menyelesaikan media ajar ini.
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {subs.map((sub) => (
                              <div
                                key={sub.id}
                                className="p-3 rounded-xl bg-white border border-slate-200 space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div>
                                    <strong className="text-xs font-black text-slate-900 block">
                                      {sub.siswaNama}
                                    </strong>
                                    <span className="text-[10px] text-slate-500 font-mono">
                                      NISN: {sub.siswaNisn} • Kelas {sub.kelasId} • {sub.submittedAt}
                                    </span>
                                  </div>
                                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-black text-xs">
                                    {sub.type === "video" ? "✓ Tuntas" : `Skor: ${sub.scorePG}`}
                                  </span>
                                </div>
                                {sub.catatanSiswa && (
                                  <p className="text-[11px] text-slate-600 bg-sky-50 p-2 rounded-lg border border-sky-100">
                                    <strong>Catatan Video:</strong> {sub.catatanSiswa}
                                  </p>
                                )}
                                {sub.essayAnswers && Object.keys(sub.essayAnswers).length > 0 && (
                                  <div className="text-[11px] text-slate-700 bg-amber-50 p-2 rounded-lg border border-amber-100 space-y-1">
                                    <strong className="text-amber-900 block">Jawaban Essay Siswa:</strong>
                                    {Object.entries(sub.essayAnswers).map(([qId, ans], i) => (
                                      <div key={qId}>
                                        <span className="font-bold">Soal #{i + 1}:</span> {ans || "-"}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>
              </div>
            )}

            <div className="pt-2 flex justify-end border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsMonitorSharedModalOpen(false)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Berkas Video Viewer Modal (Exact SIPAILMS Video Viewer) */}
      <MediaFileViewerModal
        isOpen={Boolean(videoViewerModalData)}
        onClose={() => setVideoViewerModalData(null)}
        data={videoViewerModalData}
      />

      {/* iFrame-safe Confirmation Dialog Modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-[75] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1 flex-1">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                  {confirmModal.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {confirmModal.message}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = confirmModal.onConfirm;
                  setConfirmModal(null);
                  action();
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer shadow-xs"
              >
                {confirmModal.confirmLabel || "Ya, Lanjutkan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
