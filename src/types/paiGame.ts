/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type PaiGameType =
  | "quiz_challenge"
  | "crossword"
  | "memory_card"
  | "drag_drop"
  | "islamic_adventure"
  | "wheel_of_islam";

export type PaiGameModeSelection = PaiGameType | "all";
export type PaiKelasLevel = "VII" | "VIII" | "IX";
export type PaiFaseLevel = "D" | "E";
export type PaiSemesterLevel = "Ganjil" | "Genap";
export type PaiDifficultyLevel = "Mudah" | "Sedang" | "Sulit";
export type StarTier = "emas" | "perak" | "perunggu";
export type PlayerLevelName = "Pemula" | "Menengah" | "Mahir" | "Ahli";

export interface PaiGameGeneratorInput {
  mataPelajaran: string;
  kelas: PaiKelasLevel;
  fase: PaiFaseLevel;
  semester: PaiSemesterLevel;
  judulMateri: string;
  subMateri: string;
  tujuanPembelajaran: string;
  tingkatKesulitan: PaiDifficultyLevel;
  jumlahSoal: 5 | 10 | 15 | 20;
  durasiMenit: 5 | 10 | 15 | 20;
  jenisGame: PaiGameModeSelection;
}

// 1. Quiz Challenge
export interface QuizChallengeQuestion {
  id: string;
  pertanyaan: string;
  teksArab?: string;
  transliterasi?: string;
  terjemahan?: string;
  pilihan: [string, string, string, string];
  kunciIndex?: number; // stripped on student play endpoint
  penjelasan?: string; // returned after grading / teacher view
  tingkatKesulitan: PaiDifficultyLevel;
  kategori?: string;
}

// 2. Teka-Teki Silang PAI
export interface CrosswordClue {
  id: string;
  nomor: number;
  arah: "mendatar" | "menurun";
  petunjuk: string;
  jawaban?: string; // stripped for student before submit
  panjang: number;
  row: number;
  col: number;
  penjelasan?: string;
}

export interface CrosswordPuzzleData {
  judul: string;
  instruksi: string;
  rows: number;
  cols: number;
  clues: CrosswordClue[];
  /** Grid template: null = blocked black cell, "" = empty playable cell (filled by student) */
  playableMask: (string | null)[][];
}

// 3. Memory Card Islami
export interface MemoryPairItem {
  id: string;
  jenis: string; // e.g., "Asmaul Husna", "Istilah PAI", "Ayat & Terjemah"
  kartuA: string;
  teksArabA?: string;
  kartuB: string;
  penjelasan?: string;
}

export interface MemoryCardGameData {
  judul: string;
  instruksi: string;
  pairs: MemoryPairItem[];
}

// 4. Drag and Drop PAI
export interface DragDropItem {
  id: string;
  teks: string;
  teksArab?: string;
  kategoriTarget?: string;
  urutanBenar?: number;
  penjelasan?: string;
}

export interface DragDropGameData {
  judul: string;
  mode: "urutan" | "kategori";
  instruksi: string;
  zonaTarget: string[]; // Column names (for kategori) or Step labels (for urutan)
  items: DragDropItem[];
  kunciMapping?: Record<string, string | number>; // stripped for students
}

// 5. Islamic Adventure
export interface AdventureStage {
  id: string;
  level: number;
  lokasi: string; // e.g., "Gerbang Sekolah SMP", "Taman Ilmu", "Perpustakaan", "Lingkungan Sosial", "Masjid Agung"
  narasiLokasi: string;
  pertanyaan: string;
  teksArab?: string;
  transliterasi?: string;
  terjemahan?: string;
  pilihan: [string, string, string, string];
  kunciIndex?: number;
  penjelasan?: string;
  bintangReward: number;
}

export interface IslamicAdventureData {
  judul: string;
  instruksi: string;
  karakterPemain: string;
  stages: AdventureStage[];
}

// 6. Wheel of Islam
export interface WheelSegmentQuestion {
  id: string;
  kategori: string;
  warnaHex: string;
  pertanyaan: string;
  teksArab?: string;
  transliterasi?: string;
  terjemahan?: string;
  pilihan: [string, string, string, string];
  kunciIndex?: number;
  penjelasan?: string;
  poinBonus: number;
}

export interface WheelOfIslamData {
  judul: string;
  instruksi: string;
  kategoriList: string[];
  questions: WheelSegmentQuestion[];
}

export interface PaiGameModulesBundle {
  quiz_challenge?: {
    judul: string;
    instruksi: string;
    questions: QuizChallengeQuestion[];
  };
  crossword?: CrosswordPuzzleData;
  memory_card?: MemoryCardGameData;
  drag_drop?: DragDropGameData;
  islamic_adventure?: IslamicAdventureData;
  wheel_of_islam?: WheelOfIslamData;
}

export interface PaiGameRecord {
  id: string;
  createdByNama: string;
  createdByIdentifier: string;
  mataPelajaran: string;
  kelas: PaiKelasLevel;
  fase: PaiFaseLevel;
  semester: PaiSemesterLevel;
  judulMateri: string;
  subMateri: string;
  tujuanPembelajaran: string;
  tingkatKesulitan: PaiDifficultyLevel;
  jumlahSoal: 5 | 10 | 15 | 20;
  durasiMenit: 5 | 10 | 15 | 20;
  jenisGame: PaiGameModeSelection;
  availableModes: PaiGameType[];
  judulGame: string;
  ringkasanMateri: string;
  dalilRujukan?: {
    sumber: string;
    teksArab: string;
    transliterasi: string;
    terjemahan: string;
  };
  modules: PaiGameModulesBundle;
  isPublished: boolean;
  targetKelas: string[]; // e.g., ["SEMUA"] or ["VII-A", "VII-B"]
  startDate: string;
  endDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaiQuestionReviewItem {
  questionKey: string;
  prompt: string;
  userAnswerLabel: string;
  correctAnswerLabel: string;
  isCorrect: boolean;
  explanation: string;
  arabicText?: string;
}

export interface PaiGameScoreRecord {
  id: string;
  sessionId: string;
  gameId: string;
  gameTitle: string;
  judulMateri: string;
  gameMode: PaiGameType;
  studentIdentifier: string;
  studentName: string;
  className: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  finalScore: number; // 0-100
  basePoints: number;
  speedBonus: number;
  completionBonus: number;
  totalPoints: number;
  starTier: StarTier;
  playerLevel: PlayerLevelName;
  badgesEarned: string[];
  timeSpentSeconds: number;
  reviews: PaiQuestionReviewItem[];
  submittedAt: string;
}

export interface PaiStudentAchievementSummary {
  studentIdentifier: string;
  studentName: string;
  className: string;
  totalPoints: number;
  playerLevel: PlayerLevelName;
  emasCount: number;
  perakCount: number;
  perungguCount: number;
  gamesPlayed: number;
  averageScore: number;
  badges: { code: string; name: string; description: string; earnedAt: string }[];
}

export const PAI_GAME_TYPE_META: Record<
  PaiGameType,
  {
    id: PaiGameType;
    label: string;
    shortLabel: string;
    tagline: string;
    description: string;
    accentColor: string;
  }
> = {
  quiz_challenge: {
    id: "quiz_challenge",
    label: "PAI Quiz Challenge",
    shortLabel: "Quiz Challenge",
    tagline: "Kuis Cepat Pilihan Ganda A–D",
    description: "Tantangan pilihan ganda interaktif dengan timer otomatis, bonus kecepatan, dan pembahasan dalil.",
    accentColor: "from-[#0B1B3B] to-[#1D4ED8]"
  },
  crossword: {
    id: "crossword",
    label: "Teka-Teki Silang PAI",
    shortLabel: "Teka-Teki Silang",
    tagline: "Kotak TTS Mendatar & Menurun",
    description: "Susun huruf ke dalam kotak silang otomatis berdasarkan petunjuk istilah dan konsep PAI.",
    accentColor: "from-[#0F2752] to-[#0284C7]"
  },
  memory_card: {
    id: "memory_card",
    label: "Memory Card Islami",
    shortLabel: "Memory Card",
    tagline: "Cocokkan Kartu Berpasangan",
    description: "Buka dua kartu tertutup dan temukan pasangan Asmaul Husna, istilah PAI, atau ayat beserta artinya.",
    accentColor: "from-[#102A5C] to-[#0EA5E9]"
  },
  drag_drop: {
    id: "drag_drop",
    label: "Drag and Drop PAI",
    shortLabel: "Drag & Drop",
    tagline: "Urutkan & Pasangkan Konsep",
    description: "Tarik atau pasangkan tahapan ibadah, istilah syariat, dan kronologi sejarah Islam ke kolom tepat.",
    accentColor: "from-[#0B1B3B] to-[#2563EB]"
  },
  islamic_adventure: {
    id: "islamic_adventure",
    label: "Islamic Adventure",
    shortLabel: "Adventure 3D",
    tagline: "Peta Petualangan Berlevel",
    description: "Jelajahi lingkungan sekolah, taman ilmu, dan masjid bersama karakter 3D sambil menaklukkan level PAI.",
    accentColor: "from-[#0F2752] to-[#D97706]"
  },
  wheel_of_islam: {
    id: "wheel_of_islam",
    label: "Wheel of Islam",
    shortLabel: "Wheel of Islam",
    tagline: "Roda Putar Kategori Islami",
    description: "Putar roda interaktif untuk mendapatkan kategori soal acak dan kumpulkan poin bonus beruntun.",
    accentColor: "from-[#172554] to-[#B45309]"
  }
};
