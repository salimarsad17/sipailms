import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import type {
  CrosswordClue,
  CrosswordPuzzleData,
  DragDropItem,
  PaiDifficultyLevel,
  PaiGameGeneratorInput,
  PaiGameModulesBundle,
  PaiGameRecord,
  PaiGameScoreRecord,
  PaiGameType,
  PaiQuestionReviewItem,
  PlayerLevelName,
  StarTier
} from "../src/types/paiGame";

const STORE_DIR = path.join(process.cwd(), "data");
const STORE_FILE = path.join(STORE_DIR, "pai-games-store.json");

interface ServerPaiStore {
  games: PaiGameRecord[];
  scores: PaiGameScoreRecord[];
}

function ensureStore(): ServerPaiStore {
  try {
    if (!fs.existsSync(STORE_DIR)) {
      fs.mkdirSync(STORE_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_FILE)) {
      const initial: ServerPaiStore = { games: [], scores: [] };
      fs.writeFileSync(STORE_FILE, JSON.stringify(initial, null, 2), "utf-8");
      return initial;
    }
    const raw = fs.readFileSync(STORE_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return {
      games: Array.isArray(parsed?.games) ? parsed.games : [],
      scores: Array.isArray(parsed?.scores) ? parsed.scores : []
    };
  } catch (err) {
    console.warn("Failed reading PAI Game store, initializing empty store:", err);
    return { games: [], scores: [] };
  }
}

function saveStore(store: ServerPaiStore): void {
  try {
    if (!fs.existsSync(STORE_DIR)) {
      fs.mkdirSync(STORE_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed persisting PAI Game store:", err);
  }
}

function getSupabaseAdminClient() {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  try {
    return createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  } catch {
    return null;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error(
      "GEMINI_API_KEY belum dikonfigurasi di server. Silakan atur GEMINI_API_KEY di panel Secrets / Environment Variables."
    );
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}

// ============================================================================
// CROSSWORD INTERSECTION LAYOUT BUILDER
// ============================================================================
interface RawCrosswordEntry {
  jawaban: string;
  petunjuk: string;
  penjelasan: string;
}

function normalizeCrosswordWord(raw: string): string {
  return String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 14);
}

export function buildCrosswordLayout(
  judul: string,
  entries: RawCrosswordEntry[]
): CrosswordPuzzleData {
  const cleaned = entries
    .map((e, idx) => ({
      id: `tts-${idx + 1}`,
      jawaban: normalizeCrosswordWord(e.jawaban),
      petunjuk: String(e.petunjuk || "").trim(),
      penjelasan: String(e.penjelasan || "").trim()
    }))
    .filter((e) => e.jawaban.length >= 3 && e.jawaban.length <= 12 && e.petunjuk.length > 0);

  // Deduplicate answers
  const uniqueEntries: typeof cleaned = [];
  const seenWords = new Set<string>();
  for (const item of cleaned) {
    if (!seenWords.has(item.jawaban)) {
      seenWords.add(item.jawaban);
      uniqueEntries.push(item);
    }
  }

  // Sort longest first for better intersections
  const sorted = [...uniqueEntries].sort((a, b) => b.jawaban.length - a.jawaban.length);
  const GRID_SIZE = 21;
  const grid: (string | null)[][] = Array.from({ length: GRID_SIZE }, () =>
    Array(GRID_SIZE).fill(null)
  );

  interface PlacedWord {
    id: string;
    jawaban: string;
    petunjuk: string;
    penjelasan: string;
    row: number;
    col: number;
    arah: "mendatar" | "menurun";
  }

  const placed: PlacedWord[] = [];

  const canPlace = (
    word: string,
    row: number,
    col: number,
    arah: "mendatar" | "menurun"
  ): number => {
    const len = word.length;
    if (row < 0 || col < 0) return -1;
    if (arah === "mendatar" && col + len > GRID_SIZE) return -1;
    if (arah === "menurun" && row + len > GRID_SIZE) return -1;

    // Cell before and after must be empty
    const beforeR = arah === "mendatar" ? row : row - 1;
    const beforeC = arah === "mendatar" ? col - 1 : col;
    const afterR = arah === "mendatar" ? row : row + len;
    const afterC = arah === "mendatar" ? col + len : col;

    if (beforeR >= 0 && beforeC >= 0 && grid[beforeR][beforeC] !== null) return -1;
    if (afterR < GRID_SIZE && afterC < GRID_SIZE && grid[afterR][afterC] !== null) return -1;

    let intersections = 0;
    for (let i = 0; i < len; i++) {
      const r = arah === "mendatar" ? row : row + i;
      const c = arah === "mendatar" ? col + i : col;
      const existing = grid[r][c];
      const ch = word[i];

      if (existing !== null) {
        if (existing !== ch) return -1;
        intersections++;
      } else {
        // Ensure no parallel touching letters alongside non-intersecting cells
        if (arah === "mendatar") {
          if (r > 0 && grid[r - 1][c] !== null) return -1;
          if (r < GRID_SIZE - 1 && grid[r + 1][c] !== null) return -1;
        } else {
          if (c > 0 && grid[r][c - 1] !== null) return -1;
          if (c < GRID_SIZE - 1 && grid[r][c + 1] !== null) return -1;
        }
      }
    }

    return intersections;
  };

  const placeWord = (
    item: (typeof sorted)[number],
    row: number,
    col: number,
    arah: "mendatar" | "menurun"
  ) => {
    for (let i = 0; i < item.jawaban.length; i++) {
      const r = arah === "mendatar" ? row : row + i;
      const c = arah === "mendatar" ? col + i : col;
      grid[r][c] = item.jawaban[i];
    }
    placed.push({
      id: item.id,
      jawaban: item.jawaban,
      petunjuk: item.petunjuk,
      penjelasan: item.penjelasan,
      row,
      col,
      arah
    });
  };

  if (sorted.length > 0) {
    const first = sorted[0];
    const startRow = Math.floor(GRID_SIZE / 2);
    const startCol = Math.max(1, Math.floor((GRID_SIZE - first.jawaban.length) / 2));
    placeWord(first, startRow, startCol, "mendatar");

    for (let wIdx = 1; wIdx < sorted.length; wIdx++) {
      const candidate = sorted[wIdx];
      let best: { row: number; col: number; arah: "mendatar" | "menurun"; score: number } | null =
        null;

      for (const existingWord of placed) {
        const targetArah = existingWord.arah === "mendatar" ? "menurun" : "mendatar";
        for (let ei = 0; ei < existingWord.jawaban.length; ei++) {
          const er =
            existingWord.arah === "mendatar" ? existingWord.row : existingWord.row + ei;
          const ec =
            existingWord.arah === "mendatar" ? existingWord.col + ei : existingWord.col;

          for (let ci = 0; ci < candidate.jawaban.length; ci++) {
            if (candidate.jawaban[ci] !== existingWord.jawaban[ei]) continue;
            const cr = targetArah === "mendatar" ? er : er - ci;
            const cc = targetArah === "mendatar" ? ec - ci : ec;
            const hits = canPlace(candidate.jawaban, cr, cc, targetArah);
            if (hits > 0 && (!best || hits > best.score)) {
              best = { row: cr, col: cc, arah: targetArah, score: hits };
            }
          }
        }
      }

      if (best) {
        placeWord(candidate, best.row, best.col, best.arah);
      } else {
        // Place neatly in a spare horizontal row if no shared letter fits cleanly
        for (let r = 1; r < GRID_SIZE - 1; r += 2) {
          let rowClear = true;
          for (let c = 0; c < GRID_SIZE; c++) {
            if (grid[r][c] !== null || grid[r - 1][c] !== null || grid[r + 1][c] !== null) {
              rowClear = false;
              break;
            }
          }
          if (rowClear && candidate.jawaban.length + 2 < GRID_SIZE) {
            placeWord(candidate, r, 1, "mendatar");
            break;
          }
        }
      }
    }
  }

  // Crop bounding box cleanly
  let minR = GRID_SIZE;
  let maxR = -1;
  let minC = GRID_SIZE;
  let maxC = -1;

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] !== null) {
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      }
    }
  }

  if (maxR < minR || maxC < minC) {
    return {
      judul,
      instruksi: "Isi kotak mendatar dan menurun berdasarkan petunjuk PAI, lalu periksa jawaban.",
      rows: 1,
      cols: 1,
      clues: [],
      playableMask: [[null]]
    };
  }

  const rows = maxR - minR + 1;
  const cols = maxC - minC + 1;

  const playableMask: (string | null)[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (__, c) => (grid[minR + r][minC + c] !== null ? "" : null))
  );

  // Number cells top-to-bottom, left-to-right
  const normalizedPlaced = placed.map((p) => ({
    ...p,
    row: p.row - minR,
    col: p.col - minC
  }));

  normalizedPlaced.sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));

  const startCoordNum = new Map<string, number>();
  let numCounter = 1;
  for (const p of normalizedPlaced) {
    const key = `${p.row},${p.col}`;
    if (!startCoordNum.has(key)) {
      startCoordNum.set(key, numCounter++);
    }
  }

  const clues: CrosswordClue[] = normalizedPlaced.map((p) => ({
    id: p.id,
    nomor: startCoordNum.get(`${p.row},${p.col}`) || 1,
    arah: p.arah,
    petunjuk: p.petunjuk,
    jawaban: p.jawaban,
    panjang: p.jawaban.length,
    row: p.row,
    col: p.col,
    penjelasan: p.penjelasan
  }));

  return {
    judul,
    instruksi: "Klik kotak atau petunjuk, ketik huruf jawaban, lalu tekan tombol Periksa Jawaban.",
    rows,
    cols,
    clues,
    playableMask
  };
}

// ============================================================================
// STRIP ANSWER KEYS BEFORE SENDING TO STUDENT
// ============================================================================
export function sanitizeGameForStudent(game: PaiGameRecord): PaiGameRecord {
  const cloned: PaiGameRecord = JSON.parse(JSON.stringify(game));

  if (cloned.modules.quiz_challenge) {
    cloned.modules.quiz_challenge.questions = cloned.modules.quiz_challenge.questions.map((q) => ({
      id: q.id,
      pertanyaan: q.pertanyaan,
      teksArab: q.teksArab,
      transliterasi: q.transliterasi,
      terjemahan: q.terjemahan,
      pilihan: q.pilihan,
      tingkatKesulitan: q.tingkatKesulitan,
      kategori: q.kategori
    }));
  }

  if (cloned.modules.crossword) {
    cloned.modules.crossword.clues = cloned.modules.crossword.clues.map((c) => ({
      id: c.id,
      nomor: c.nomor,
      arah: c.arah,
      petunjuk: c.petunjuk,
      panjang: c.panjang,
      row: c.row,
      col: c.col
    }));
  }

  if (cloned.modules.memory_card) {
    cloned.modules.memory_card.pairs = cloned.modules.memory_card.pairs.map((p) => ({
      id: p.id,
      jenis: p.jenis,
      kartuA: p.kartuA,
      teksArabA: p.teksArabA,
      kartuB: p.kartuB
    }));
  }

  if (cloned.modules.drag_drop) {
    const itemsShuffled = [...cloned.modules.drag_drop.items].map((it) => ({
      id: it.id,
      teks: it.teks,
      teksArab: it.teksArab
    }));
    // Deterministic or random shuffle so order isn't pre-solved
    for (let i = itemsShuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [itemsShuffled[i], itemsShuffled[j]] = [itemsShuffled[j], itemsShuffled[i]];
    }
    cloned.modules.drag_drop = {
      judul: cloned.modules.drag_drop.judul,
      mode: cloned.modules.drag_drop.mode,
      instruksi: cloned.modules.drag_drop.instruksi,
      zonaTarget: cloned.modules.drag_drop.zonaTarget,
      items: itemsShuffled
    };
  }

  if (cloned.modules.islamic_adventure) {
    cloned.modules.islamic_adventure.stages = cloned.modules.islamic_adventure.stages.map((s) => ({
      id: s.id,
      level: s.level,
      lokasi: s.lokasi,
      narasiLokasi: s.narasiLokasi,
      pertanyaan: s.pertanyaan,
      teksArab: s.teksArab,
      transliterasi: s.transliterasi,
      terjemahan: s.terjemahan,
      pilihan: s.pilihan,
      bintangReward: s.bintangReward
    }));
  }

  if (cloned.modules.wheel_of_islam) {
    cloned.modules.wheel_of_islam.questions = cloned.modules.wheel_of_islam.questions.map((w) => ({
      id: w.id,
      kategori: w.kategori,
      warnaHex: w.warnaHex,
      pertanyaan: w.pertanyaan,
      teksArab: w.teksArab,
      transliterasi: w.transliterasi,
      terjemahan: w.terjemahan,
      pilihan: w.pilihan,
      poinBonus: w.poinBonus
    }));
  }

  return cloned;
}

// ============================================================================
// GEMINI AI STRUCTURED SCHEMA GENERATOR & FAST RETRY RUNNER
// ============================================================================
function buildGeminiSchema(modes: PaiGameType[], includeHeader = true) {
  const properties: Record<string, any> = {};
  const required: string[] = [];

  if (includeHeader) {
    properties.judulGame = { type: Type.STRING, description: "Judul game edukasi PAI yang menarik." };
    properties.ringkasanMateri = { type: Type.STRING, description: "Ringkasan singkat materi PAI (2 kalimat)." };
    properties.dalilRujukan = {
      type: Type.OBJECT,
      properties: {
        sumber: { type: Type.STRING },
        teksArab: { type: Type.STRING },
        transliterasi: { type: Type.STRING },
        terjemahan: { type: Type.STRING }
      },
      required: ["sumber", "teksArab", "transliterasi", "terjemahan"]
    };
    required.push("judulGame", "ringkasanMateri", "dalilRujukan");
  }

  if (modes.includes("quiz_challenge")) {
    required.push("quiz_challenge");
    properties.quiz_challenge = {
      type: Type.OBJECT,
      properties: {
        judul: { type: Type.STRING },
        instruksi: { type: Type.STRING },
        questions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              pertanyaan: { type: Type.STRING },
              teksArab: { type: Type.STRING },
              transliterasi: { type: Type.STRING },
              terjemahan: { type: Type.STRING },
              pilihan: { type: Type.ARRAY, items: { type: Type.STRING } },
              kunciIndex: { type: Type.INTEGER },
              penjelasan: { type: Type.STRING },
              tingkatKesulitan: { type: Type.STRING },
              kategori: { type: Type.STRING }
            },
            required: ["pertanyaan", "pilihan", "kunciIndex", "penjelasan", "tingkatKesulitan"]
          }
        }
      },
      required: ["judul", "instruksi", "questions"]
    };
  }

  if (modes.includes("crossword")) {
    required.push("crossword");
    properties.crossword = {
      type: Type.OBJECT,
      properties: {
        judul: { type: Type.STRING },
        entries: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              jawaban: {
                type: Type.STRING,
                description: "Satu kata kunci huruf KAPITAL A-Z saja tanpa spasi (3-11 huruf)."
              },
              petunjuk: { type: Type.STRING },
              penjelasan: { type: Type.STRING }
            },
            required: ["jawaban", "petunjuk", "penjelasan"]
          }
        }
      },
      required: ["judul", "entries"]
    };
  }

  if (modes.includes("memory_card")) {
    required.push("memory_card");
    properties.memory_card = {
      type: Type.OBJECT,
      properties: {
        judul: { type: Type.STRING },
        instruksi: { type: Type.STRING },
        pairs: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              jenis: { type: Type.STRING },
              kartuA: { type: Type.STRING },
              teksArabA: { type: Type.STRING },
              kartuB: { type: Type.STRING },
              penjelasan: { type: Type.STRING }
            },
            required: ["jenis", "kartuA", "kartuB", "penjelasan"]
          }
        }
      },
      required: ["judul", "instruksi", "pairs"]
    };
  }

  if (modes.includes("drag_drop")) {
    required.push("drag_drop");
    properties.drag_drop = {
      type: Type.OBJECT,
      properties: {
        judul: { type: Type.STRING },
        mode: { type: Type.STRING, description: "Gunakan 'urutan' atau 'kategori'." },
        instruksi: { type: Type.STRING },
        zonaTarget: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Untuk mode kategori: 2-4 nama kolom. Untuk mode urutan: label langkah Langkah 1, Langkah 2, dst."
        },
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              teks: { type: Type.STRING },
              teksArab: { type: Type.STRING },
              kategoriTarget: { type: Type.STRING },
              urutanBenar: { type: Type.INTEGER },
              penjelasan: { type: Type.STRING }
            },
            required: ["teks", "kategoriTarget", "urutanBenar", "penjelasan"]
          }
        }
      },
      required: ["judul", "mode", "instruksi", "zonaTarget", "items"]
    };
  }

  if (modes.includes("islamic_adventure")) {
    required.push("islamic_adventure");
    properties.islamic_adventure = {
      type: Type.OBJECT,
      properties: {
        judul: { type: Type.STRING },
        instruksi: { type: Type.STRING },
        karakterPemain: { type: Type.STRING },
        stages: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              level: { type: Type.INTEGER },
              lokasi: { type: Type.STRING },
              narasiLokasi: { type: Type.STRING },
              pertanyaan: { type: Type.STRING },
              teksArab: { type: Type.STRING },
              transliterasi: { type: Type.STRING },
              terjemahan: { type: Type.STRING },
              pilihan: { type: Type.ARRAY, items: { type: Type.STRING } },
              kunciIndex: { type: Type.INTEGER },
              penjelasan: { type: Type.STRING },
              bintangReward: { type: Type.INTEGER }
            },
            required: [
              "level",
              "lokasi",
              "narasiLokasi",
              "pertanyaan",
              "pilihan",
              "kunciIndex",
              "penjelasan",
              "bintangReward"
            ]
          }
        }
      },
      required: ["judul", "instruksi", "karakterPemain", "stages"]
    };
  }

  if (modes.includes("wheel_of_islam")) {
    required.push("wheel_of_islam");
    properties.wheel_of_islam = {
      type: Type.OBJECT,
      properties: {
        judul: { type: Type.STRING },
        instruksi: { type: Type.STRING },
        kategoriList: { type: Type.ARRAY, items: { type: Type.STRING } },
        questions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              kategori: { type: Type.STRING },
              pertanyaan: { type: Type.STRING },
              teksArab: { type: Type.STRING },
              transliterasi: { type: Type.STRING },
              terjemahan: { type: Type.STRING },
              pilihan: { type: Type.ARRAY, items: { type: Type.STRING } },
              kunciIndex: { type: Type.INTEGER },
              penjelasan: { type: Type.STRING },
              poinBonus: { type: Type.INTEGER }
            },
            required: ["kategori", "pertanyaan", "pilihan", "kunciIndex", "penjelasan", "poinBonus"]
          }
        }
      },
      required: ["judul", "instruksi", "kategoriList", "questions"]
    };
  }

  return {
    type: Type.OBJECT,
    properties,
    required
  };
}

function normalizeFourOptions(raw: any): [string, string, string, string] {
  const arr = Array.isArray(raw) ? raw.map((x) => String(x || "").trim()).filter(Boolean) : [];
  while (arr.length < 4) {
    arr.push(`Pilihan ${String.fromCharCode(65 + arr.length)}`);
  }
  return [arr[0], arr[1], arr[2], arr[3]];
}

function normalizeDifficulty(raw: any, fallback: PaiDifficultyLevel): PaiDifficultyLevel {
  const s = String(raw || "").toLowerCase();
  if (s.includes("mudah")) return "Mudah";
  if (s.includes("sulit")) return "Sulit";
  if (s.includes("sedang")) return "Sedang";
  return fallback;
}

const WHEEL_COLORS = ["#0B1B3B", "#0284C7", "#1D4ED8", "#D97706", "#0F2752", "#0EA5E9"];

// ============================================================================
// SCORE COMPUTATION & GAMIFICATION RULES (SERVER-SIDE)
// ============================================================================
function computeLevel(totalPoints: number): PlayerLevelName {
  if (totalPoints >= 1500) return "Ahli";
  if (totalPoints >= 700) return "Mahir";
  if (totalPoints >= 250) return "Menengah";
  return "Pemula";
}

function computeStarTier(finalScore: number): StarTier {
  if (finalScore >= 85) return "emas";
  if (finalScore >= 70) return "perak";
  return "perunggu";
}

// ============================================================================
// EXPRESS ROUTER
// ============================================================================
export function createPaiGameRouter() {
  const router = express.Router();

  // 1. GENERATE GAME WITH GEMINI AI
  router.post("/generate", async (req, res) => {
    try {
      const input: PaiGameGeneratorInput = {
        mataPelajaran: String(req.body?.mataPelajaran || "Pendidikan Agama Islam").trim(),
        kelas: (["VII", "VIII", "IX"].includes(req.body?.kelas) ? req.body.kelas : "VII") as any,
        fase: (["D", "E"].includes(req.body?.fase) ? req.body.fase : "D") as any,
        semester: (req.body?.semester === "Genap" ? "Genap" : "Ganjil") as any,
        judulMateri: String(req.body?.judulMateri || "").trim(),
        subMateri: String(req.body?.subMateri || "").trim(),
        tujuanPembelajaran: String(req.body?.tujuanPembelajaran || "").trim(),
        tingkatKesulitan: normalizeDifficulty(req.body?.tingkatKesulitan, "Sedang"),
        jumlahSoal: ([5, 10, 15, 20].includes(Number(req.body?.jumlahSoal))
          ? Number(req.body.jumlahSoal)
          : 10) as 5 | 10 | 15 | 20,
        durasiMenit: ([5, 10, 15, 20].includes(Number(req.body?.durasiMenit))
          ? Number(req.body.durasiMenit)
          : 10) as 5 | 10 | 15 | 20,
        jenisGame: req.body?.jenisGame || "all"
      };

      if (!input.judulMateri || !input.subMateri) {
        return res.status(400).json({
          success: false,
          error: "Judul Materi dan Submateri wajib diisi sebelum melakukan generate game."
        });
      }

      const allModes: PaiGameType[] = [
        "quiz_challenge",
        "crossword",
        "memory_card",
        "drag_drop",
        "islamic_adventure",
        "wheel_of_islam"
      ];

      const selectedModes: PaiGameType[] =
        input.jenisGame === "all"
          ? allModes
          : allModes.includes(input.jenisGame as PaiGameType)
          ? [input.jenisGame as PaiGameType]
          : allModes;

      const ai = getGeminiClient();

      const memoryPairCount = Math.min(6, Math.max(4, Math.ceil(input.jumlahSoal / 2)));
      const crosswordCount = Math.min(8, Math.max(5, Math.min(input.jumlahSoal, 8)));
      const dragDropCount = Math.min(6, Math.max(4, Math.ceil(input.jumlahSoal * 0.6)));
      const adventureStages = 5;
      const wheelQuestionCount = Math.min(8, Math.max(5, Math.min(input.jumlahSoal, 8)));

      const buildModeInstructions = (modesSubset: PaiGameType[]) =>
        [
          modesSubset.includes("quiz_challenge")
            ? `- quiz_challenge: Buat tepat ${input.jumlahSoal} soal pilihan ganda (4 pilihan A, B, C, D; kunciIndex 0..3; penjelasan ringkas 1-2 kalimat).`
            : "",
          modesSubset.includes("crossword")
            ? `- crossword: Buat ${crosswordCount} entri kata kunci PAI. Jawaban HARUS berupa 1 kata tunggal huruf KAPITAL A-Z tanpa spasi (3-11 huruf), misalnya SHALAT, WUDHU, TAJWID, AMANAH, ZAKAT, TAWADHU.`
            : "",
          modesSubset.includes("memory_card")
            ? `- memory_card: Buat ${memoryPairCount} pasangan kartu ringkas (kartuA adalah istilah/asmaul husna/potongan ayat, kartuB adalah arti/terjemahan ringkas).`
            : "",
          modesSubset.includes("drag_drop")
            ? `- drag_drop: Set mode='urutan' (zonaTarget ['Langkah 1', ...]) atau mode='kategori' (2-3 kolom zonaTarget). Buat ${dragDropCount} item.`
            : "",
          modesSubset.includes("islamic_adventure")
            ? `- islamic_adventure: Buat ${adventureStages} level petualangan (Gerbang Sekolah SMP, Taman Ilmu, Perpustakaan Islami, Lingkungan Masyarakat, Masjid Agung), masing-masing 4 pilihan (kunciIndex 0..3), penjelasan singkat, bintangReward (1-3).`
            : "",
          modesSubset.includes("wheel_of_islam")
            ? `- wheel_of_islam: Buat kategoriList 5 kategori menarik dan ${wheelQuestionCount} soal merata (4 pilihan, kunciIndex 0..3, poinBonus 10/15/20).`
            : ""
        ]
          .filter(Boolean)
          .join("\n");

      const baseContext = `Anda adalah Ahli PAI SMP & Game Designer. Buat konten game edukasi PAI yang akurat, jelas untuk usia SMP (12-15 tahun), dan ringkas agar cepat diproses.
MATERI: ${input.mataPelajaran} · Kelas ${input.kelas} (Fase ${input.fase}) · Semester ${input.semester}
JUDUL: ${input.judulMateri}
SUBMATERI: ${input.subMateri}
TUJUAN: ${input.tujuanPembelajaran || `Memahami dan mengamalkan ${input.subMateri}.`}
KESULITAN: ${input.tingkatKesulitan} (berjenjang Mudah -> Sedang -> Sulit)
ATURAN SYAR'I: DILARANG mengarang ayat Al-Qur'an atau hadis palsu; gunakan dalil sahih dengan nama surah/ayat atau perawi tepat, sertakan teks Arab berharakat jika relevan + penjelasan singkat 1-2 kalimat.`;

      const systemInstruction =
        "Anda Pakar PAI SMP dan Game Designer. Keluarkan JSON valid ringkas sesuai skema tanpa markdown dan tanpa ayat/hadis fiktif.";

      const invokeGeminiFast = async (
        modesSubset: PaiGameType[],
        includeHeader: boolean
      ): Promise<{ parsed: any; modelUsed: string }> => {
        const schema = buildGeminiSchema(modesSubset, includeHeader);
        const prompt = `${baseContext}\n\nINSTRUKSI GAME:\n${buildModeInstructions(modesSubset)}`;

        const attempts: Array<{ model: string; level: ThinkingLevel; delayMs: number }> = [
          { model: "gemini-4-hydrogen", level: ThinkingLevel.LOW, delayMs: 0 },
          { model: "gemini-3.1-flash-lite", level: ThinkingLevel.MINIMAL, delayMs: 0 },
          { model: "gemini-3.1-flash-lite", level: ThinkingLevel.MINIMAL, delayMs: 700 }
        ];

        let lastErr: any = null;
        for (const attempt of attempts) {
          if (attempt.delayMs > 0) {
            await new Promise((r) => setTimeout(r, attempt.delayMs));
          }
          try {
            const response = await ai.models.generateContent({
              model: attempt.model,
              contents: prompt,
              config: {
                systemInstruction,
                responseMimeType: "application/json",
                responseSchema: schema,
                thinkingConfig: { thinkingLevel: attempt.level }
              }
            });
            const rawText = (response.text || "").trim();
            if (!rawText) {
              throw new Error("Gemini mengembalikan respons kosong.");
            }
            const cleanedJson = rawText
              .replace(/^```json\s*/i, "")
              .replace(/^```\s*/i, "")
              .replace(/```$/i, "")
              .trim();
            return {
              parsed: JSON.parse(cleanedJson),
              modelUsed: attempt.model
            };
          } catch (err: any) {
            lastErr = err;
            const msg = String(err?.message || "").toLowerCase();
            const status = Number(err?.status || 0);
            const isTransient =
              status === 503 ||
              status === 429 ||
              status === 500 ||
              status === 504 ||
              msg.includes("503") ||
              msg.includes("unavailable") ||
              msg.includes("high demand") ||
              msg.includes("overloaded") ||
              msg.includes("resource_exhausted") ||
              msg.includes("empty") ||
              msg.includes("kosong");
            if (!isTransient) {
              throw err;
            }
          }
        }
        throw lastErr || new Error("Model AI sedang sibuk. Silakan coba lagi.");
      };

      let parsed: any = {};
      let modelUsed = "gemini-4-hydrogen";

      if (selectedModes.length > 3) {
        // Split into 2 concurrent batches for 2x faster generation
        const batch1Modes = selectedModes.slice(0, 3);
        const batch2Modes = selectedModes.slice(3);
        const [res1, res2] = await Promise.all([
          invokeGeminiFast(batch1Modes, true),
          invokeGeminiFast(batch2Modes, false)
        ]);
        parsed = { ...res1.parsed, ...res2.parsed };
        modelUsed = res1.modelUsed;
      } else {
        const res1 = await invokeGeminiFast(selectedModes, true);
        parsed = res1.parsed;
        modelUsed = res1.modelUsed;
      }

      const modules: PaiGameModulesBundle = {};

      if (selectedModes.includes("quiz_challenge") && parsed.quiz_challenge) {
        const qs = Array.isArray(parsed.quiz_challenge.questions)
          ? parsed.quiz_challenge.questions
          : [];
        modules.quiz_challenge = {
          judul: String(parsed.quiz_challenge.judul || `Quiz Challenge: ${input.subMateri}`),
          instruksi: String(
            parsed.quiz_challenge.instruksi ||
              "Pilih jawaban A, B, C, atau D yang paling tepat sebelum waktu habis!"
          ),
          questions: qs.map((q: any, idx: number) => ({
            id: `qc-${idx + 1}`,
            pertanyaan: String(q.pertanyaan || "").trim(),
            teksArab: q.teksArab ? String(q.teksArab).trim() : undefined,
            transliterasi: q.transliterasi ? String(q.transliterasi).trim() : undefined,
            terjemahan: q.terjemahan ? String(q.terjemahan).trim() : undefined,
            pilihan: normalizeFourOptions(q.pilihan),
            kunciIndex: Math.min(3, Math.max(0, Number(q.kunciIndex) || 0)),
            penjelasan: String(q.penjelasan || "Sesuai kaidah materi PAI SMP.").trim(),
            tingkatKesulitan: normalizeDifficulty(q.tingkatKesulitan, input.tingkatKesulitan),
            kategori: q.kategori ? String(q.kategori).trim() : input.subMateri
          }))
        };
      }

      if (selectedModes.includes("crossword") && parsed.crossword) {
        const entries = Array.isArray(parsed.crossword.entries) ? parsed.crossword.entries : [];
        modules.crossword = buildCrosswordLayout(
          String(parsed.crossword.judul || `Teka-Teki Silang PAI: ${input.subMateri}`),
          entries
        );
      }

      if (selectedModes.includes("memory_card") && parsed.memory_card) {
        const pairs = Array.isArray(parsed.memory_card.pairs) ? parsed.memory_card.pairs : [];
        modules.memory_card = {
          judul: String(parsed.memory_card.judul || `Memory Card Islami: ${input.subMateri}`),
          instruksi: String(
            parsed.memory_card.instruksi ||
              "Buka dua kartu tertutup dan cocokkan istilah/ayat dengan makna atau pasangannya!"
          ),
          pairs: pairs.map((p: any, idx: number) => ({
            id: `mc-${idx + 1}`,
            jenis: String(p.jenis || "Konsep PAI").trim(),
            kartuA: String(p.kartuA || "").trim(),
            teksArabA: p.teksArabA ? String(p.teksArabA).trim() : undefined,
            kartuB: String(p.kartuB || "").trim(),
            penjelasan: String(p.penjelasan || "").trim()
          }))
        };
      }

      if (selectedModes.includes("drag_drop") && parsed.drag_drop) {
        const mode = parsed.drag_drop.mode === "urutan" ? "urutan" : "kategori";
        const rawZones = Array.isArray(parsed.drag_drop.zonaTarget)
          ? parsed.drag_drop.zonaTarget.map((z: any) => String(z || "").trim()).filter(Boolean)
          : [];
        const rawItems = Array.isArray(parsed.drag_drop.items) ? parsed.drag_drop.items : [];
        const items: DragDropItem[] = rawItems.map((it: any, idx: number) => ({
          id: `dd-${idx + 1}`,
          teks: String(it.teks || "").trim(),
          teksArab: it.teksArab ? String(it.teksArab).trim() : undefined,
          kategoriTarget: String(it.kategoriTarget || rawZones[0] || "Kelompok 1").trim(),
          urutanBenar: Number(it.urutanBenar) || idx + 1,
          penjelasan: String(it.penjelasan || "").trim()
        }));

        const finalZones =
          mode === "urutan"
            ? items.map((_, i) => rawZones[i] || `Tahap ${i + 1}`)
            : rawZones.length >= 2
            ? rawZones
            : Array.from(new Set(items.map((it) => it.kategoriTarget || "Kelompok 1")));

        const kunciMapping: Record<string, string | number> = {};
        items.forEach((it, idx) => {
          kunciMapping[it.id] = mode === "urutan" ? it.urutanBenar || idx + 1 : it.kategoriTarget || finalZones[0];
        });

        modules.drag_drop = {
          judul: String(parsed.drag_drop.judul || `Drag & Drop PAI: ${input.subMateri}`),
          mode,
          instruksi: String(
            parsed.drag_drop.instruksi ||
              (mode === "urutan"
                ? "Susun atau tarik kartu ke dalam urutan langkah yang benar!"
                : "Tarik atau pasangkan setiap kartu ke kategori kolom yang tepat!")
          ),
          zonaTarget: finalZones,
          items,
          kunciMapping
        };
      }

      if (selectedModes.includes("islamic_adventure") && parsed.islamic_adventure) {
        const stages = Array.isArray(parsed.islamic_adventure.stages)
          ? parsed.islamic_adventure.stages
          : [];
        modules.islamic_adventure = {
          judul: String(
            parsed.islamic_adventure.judul || `Islamic Adventure: ${input.subMateri}`
          ),
          instruksi: String(
            parsed.islamic_adventure.instruksi ||
              "Taklukkan setiap pos petualangan Islami dan kumpulkan bintang emas!"
          ),
          karakterPemain: String(
            parsed.islamic_adventure.karakterPemain || "Pelajar Muslim Penjelajah Ilmu"
          ),
          stages: stages.map((st: any, idx: number) => ({
            id: `adv-${idx + 1}`,
            level: Number(st.level) || idx + 1,
            lokasi: String(st.lokasi || `Pos ${idx + 1}`).trim(),
            narasiLokasi: String(st.narasiLokasi || "").trim(),
            pertanyaan: String(st.pertanyaan || "").trim(),
            teksArab: st.teksArab ? String(st.teksArab).trim() : undefined,
            transliterasi: st.transliterasi ? String(st.transliterasi).trim() : undefined,
            terjemahan: st.terjemahan ? String(st.terjemahan).trim() : undefined,
            pilihan: normalizeFourOptions(st.pilihan),
            kunciIndex: Math.min(3, Math.max(0, Number(st.kunciIndex) || 0)),
            penjelasan: String(st.penjelasan || "").trim(),
            bintangReward: Math.min(3, Math.max(1, Number(st.bintangReward) || 2))
          }))
        };
      }

      if (selectedModes.includes("wheel_of_islam") && parsed.wheel_of_islam) {
        const kList: string[] = Array.isArray(parsed.wheel_of_islam.kategoriList)
          ? parsed.wheel_of_islam.kategoriList.map((k: any) => String(k || "").trim()).filter(Boolean)
          : ["Al-Qur'an & Dalil", "Akidah", "Akhlak Mulia", "Fiqih Ibadah", "Keteladanan"];
        const wQs = Array.isArray(parsed.wheel_of_islam.questions)
          ? parsed.wheel_of_islam.questions
          : [];

        modules.wheel_of_islam = {
          judul: String(parsed.wheel_of_islam.judul || `Wheel of Islam: ${input.subMateri}`),
          instruksi: String(
            parsed.wheel_of_islam.instruksi ||
              "Putar roda keberuntungan ilmu dan jawab pertanyaan dari kategori terpilih!"
          ),
          kategoriList: kList.slice(0, 6),
          questions: wQs.map((w: any, idx: number) => {
            const cat = String(w.kategori || kList[idx % kList.length] || "PAI").trim();
            const catIdx = Math.max(0, kList.indexOf(cat));
            return {
              id: `wh-${idx + 1}`,
              kategori: cat,
              warnaHex: WHEEL_COLORS[catIdx % WHEEL_COLORS.length],
              pertanyaan: String(w.pertanyaan || "").trim(),
              teksArab: w.teksArab ? String(w.teksArab).trim() : undefined,
              transliterasi: w.transliterasi ? String(w.transliterasi).trim() : undefined,
              terjemahan: w.terjemahan ? String(w.terjemahan).trim() : undefined,
              pilihan: normalizeFourOptions(w.pilihan),
              kunciIndex: Math.min(3, Math.max(0, Number(w.kunciIndex) || 0)),
              penjelasan: String(w.penjelasan || "").trim(),
              poinBonus: Number(w.poinBonus) || 15
            };
          })
        };
      }

      const now = new Date().toISOString();
      const endDefault = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const generatedGame: PaiGameRecord = {
        id: `paigame-${crypto.randomUUID()}`,
        createdByNama: String(req.body?.guruNama || "Guru PAI"),
        createdByIdentifier: String(req.body?.guruIdentifier || "guru-pai"),
        mataPelajaran: input.mataPelajaran,
        kelas: input.kelas,
        fase: input.fase,
        semester: input.semester,
        judulMateri: input.judulMateri,
        subMateri: input.subMateri,
        tujuanPembelajaran: input.tujuanPembelajaran,
        tingkatKesulitan: input.tingkatKesulitan,
        jumlahSoal: input.jumlahSoal,
        durasiMenit: input.durasiMenit,
        jenisGame: input.jenisGame,
        availableModes: selectedModes,
        judulGame: String(parsed.judulGame || `Game PAI: ${input.subMateri}`),
        ringkasanMateri: String(parsed.ringkasanMateri || input.subMateri),
        dalilRujukan: parsed.dalilRujukan
          ? {
              sumber: String(parsed.dalilRujukan.sumber || ""),
              teksArab: String(parsed.dalilRujukan.teksArab || ""),
              transliterasi: String(parsed.dalilRujukan.transliterasi || ""),
              terjemahan: String(parsed.dalilRujukan.terjemahan || "")
            }
          : undefined,
        modules,
        isPublished: false,
        targetKelas: [`Kelas ${input.kelas}`],
        startDate: now.slice(0, 16),
        endDate: endDefault.slice(0, 16),
        createdAt: now,
        updatedAt: now
      };

      return res.json({
        success: true,
        source: modelUsed,
        game: generatedGame
      });
    } catch (err: any) {
      console.error("PAI Game AI Generate Error:", err);
      const status = err?.status || 500;
      let cleanMsg = String(err?.message || "Gagal menghasilkan game dengan Gemini AI. Silakan coba lagi.");
      try {
        if (cleanMsg.startsWith("{")) {
          const parsedErr = JSON.parse(cleanMsg);
          if (parsedErr?.error?.message) {
            cleanMsg = parsedErr.error.message;
          }
        }
      } catch {
        // keep cleanMsg
      }
      if (cleanMsg.toLowerCase().includes("high demand") || status === 503) {
        cleanMsg = "Server AI sedang mengalami lonjakan permintaan sementara. Klik 'Generate Ulang' untuk mencoba kembali dengan cepat.";
      }
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        success: false,
        error: cleanMsg
      });
    }
  });

  // 2. LIST GAMES (Guru sees all; Siswa sees only published + class-matching without answer keys)
  router.get("/games", (req, res) => {
    const role = String(req.query.role || "guru").toLowerCase();
    const kelasFilter = String(req.query.kelas || "SEMUA").toUpperCase();
    const store = ensureStore();

    if (role === "siswa") {
      const nowMs = Date.now();
      const studentGrade = kelasFilter.includes("9") || kelasFilter.startsWith("IX")
        ? "IX"
        : kelasFilter.includes("8") || kelasFilter.startsWith("VIII")
        ? "VIII"
        : kelasFilter.includes("7") || kelasFilter.startsWith("VII")
        ? "VII"
        : null;

      const visible = store.games
        .filter((g) => {
          if (!g.isPublished) return false;
          if (g.startDate && new Date(g.startDate).getTime() > nowMs) return false;
          if (g.endDate && new Date(g.endDate).getTime() < nowMs) return false;
          if (studentGrade) {
            const targets = g.targetKelas || [];
            if (
              targets.includes("SEMUA") ||
              targets.some((t) => t.toUpperCase().includes(studentGrade)) ||
              g.kelas === studentGrade
            ) {
              return true;
            }
            return false;
          }
          return true;
        })
        .map((g) => sanitizeGameForStudent(g));

      return res.json({ success: true, games: visible });
    }

    return res.json({ success: true, games: store.games });
  });

  // 3. GET SINGLE PLAYABLE GAME (Sanitized - zero answer keys exposed to students)
  router.get("/play/:id", (req, res) => {
    const { id } = req.params;
    const store = ensureStore();
    const game = store.games.find((g) => g.id === id);
    if (!game) {
      return res.status(404).json({ success: false, error: "Game tidak ditemukan." });
    }
    return res.json({ success: true, game: sanitizeGameForStudent(game) });
  });

  // 4. SAVE OR UPDATE GAME (Persists to server store + Supabase if service role available)
  router.post("/games", async (req, res) => {
    try {
      const incoming = req.body?.game as PaiGameRecord | undefined;
      if (!incoming || !incoming.id || !incoming.judulGame) {
        return res.status(400).json({ success: false, error: "Data game tidak lengkap." });
      }

      const store = ensureStore();
      const now = new Date().toISOString();
      const idx = store.games.findIndex((g) => g.id === incoming.id);

      const savedGame: PaiGameRecord = {
        ...incoming,
        updatedAt: now,
        createdAt: idx >= 0 ? store.games[idx].createdAt : incoming.createdAt || now
      };

      if (idx >= 0) {
        store.games[idx] = savedGame;
      } else {
        store.games.unshift(savedGame);
      }

      saveStore(store);

      // Optional direct Supabase persistence when service key is configured
      const sbAdmin = getSupabaseAdminClient();
      if (sbAdmin) {
        try {
          await sbAdmin.from("games").upsert(
            {
              id: savedGame.id.length === 36 ? savedGame.id : crypto.randomUUID(),
              title: savedGame.judulGame,
              subtitle: savedGame.subMateri,
              game_type: savedGame.jenisGame,
              grade_level: savedGame.kelas,
              phase: savedGame.fase,
              semester: savedGame.semester,
              difficulty: savedGame.tingkatKesulitan,
              question_count: savedGame.jumlahSoal,
              duration_minutes: savedGame.durasiMenit,
              payload: savedGame as any,
              is_published: savedGame.isPublished,
              updated_at: now
            },
            { onConflict: "id" }
          );
        } catch (sbErr) {
          console.warn("Supabase admin game upsert skipped:", sbErr);
        }
      }

      return res.json({ success: true, game: savedGame });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Gagal menyimpan game." });
    }
  });

  // 5. DELETE GAME
  router.delete("/games/:id", (req, res) => {
    const { id } = req.params;
    const store = ensureStore();
    store.games = store.games.filter((g) => g.id !== id);
    saveStore(store);
    return res.json({ success: true });
  });

  // 6. SUBMIT & VALIDATE GAME ANSWERS SERVER-SIDE
  router.post("/submit", async (req, res) => {
    try {
      const {
        gameId,
        gameMode,
        studentIdentifier,
        studentName,
        className,
        answers,
        timeSpentSeconds = 60,
        previewGame // Optional: only used when guru tests an unsaved preview
      } = req.body || {};

      if (!gameMode || !studentIdentifier || !studentName) {
        return res.status(400).json({
          success: false,
          error: "Data pemain dan mode game wajib disertakan."
        });
      }

      const store = ensureStore();
      const targetGame =
        store.games.find((g) => g.id === gameId) || (previewGame as PaiGameRecord | undefined);

      if (!targetGame) {
        return res.status(404).json({
          success: false,
          error: "Game tidak ditemukan di server. Simpan game terlebih dahulu."
        });
      }

      const mode = gameMode as PaiGameType;
      const reviews: PaiQuestionReviewItem[] = [];
      let totalQuestions = 0;
      let correctCount = 0;

      if (mode === "quiz_challenge" && targetGame.modules.quiz_challenge) {
        const qs = targetGame.modules.quiz_challenge.questions;
        totalQuestions = qs.length;
        const ansMap = (answers || {}) as Record<string, number>;
        qs.forEach((q) => {
          const picked = ansMap[q.id];
          const isCorrect = picked === q.kunciIndex;
          if (isCorrect) correctCount++;
          reviews.push({
            questionKey: q.id,
            prompt: q.pertanyaan,
            arabicText: q.teksArab,
            userAnswerLabel:
              picked !== undefined && picked >= 0 && q.pilihan[picked]
                ? q.pilihan[picked]
                : "Tidak dijawab",
            correctAnswerLabel: q.pilihan[q.kunciIndex ?? 0] || "-",
            isCorrect,
            explanation: q.penjelasan || "-"
          });
        });
      } else if (mode === "crossword" && targetGame.modules.crossword) {
        const clues = targetGame.modules.crossword.clues;
        totalQuestions = clues.length;
        const ansMap = (answers || {}) as Record<string, string>;
        clues.forEach((c) => {
          const userWord = normalizeCrosswordWord(ansMap[c.id] || "");
          const keyWord = normalizeCrosswordWord(c.jawaban || "");
          const isCorrect = userWord.length > 0 && userWord === keyWord;
          if (isCorrect) correctCount++;
          reviews.push({
            questionKey: c.id,
            prompt: `${c.nomor} ${c.arah.toUpperCase()}: ${c.petunjuk}`,
            userAnswerLabel: userWord || "(Kosong)",
            correctAnswerLabel: keyWord,
            isCorrect,
            explanation: c.penjelasan || `Kata kunci tepat adalah ${keyWord}.`
          });
        });
      } else if (mode === "memory_card" && targetGame.modules.memory_card) {
        const pairs = targetGame.modules.memory_card.pairs;
        totalQuestions = pairs.length;
        const matchedIds: string[] = Array.isArray(answers?.matchedPairIds)
          ? answers.matchedPairIds
          : [];
        pairs.forEach((p) => {
          const isCorrect = matchedIds.includes(p.id);
          if (isCorrect) correctCount++;
          reviews.push({
            questionKey: p.id,
            prompt: `${p.kartuA} ↔ ${p.kartuB}`,
            arabicText: p.teksArabA,
            userAnswerLabel: isCorrect ? "Berhasil Dicocokkan" : "Belum Cocok",
            correctAnswerLabel: `${p.kartuA} = ${p.kartuB}`,
            isCorrect,
            explanation: p.penjelasan || `Pasangan yang tepat: ${p.kartuA} berarti ${p.kartuB}.`
          });
        });
      } else if (mode === "drag_drop" && targetGame.modules.drag_drop) {
        const dd = targetGame.modules.drag_drop;
        totalQuestions = dd.items.length;
        const ansMap = (answers || {}) as Record<string, string | number>;
        dd.items.forEach((it, idx) => {
          const expected = dd.mode === "urutan" ? String(it.urutanBenar || idx + 1) : String(it.kategoriTarget || "");
          const picked = String(ansMap[it.id] ?? "");
          const isCorrect = picked.trim().toLowerCase() === expected.trim().toLowerCase();
          if (isCorrect) correctCount++;
          reviews.push({
            questionKey: it.id,
            prompt: it.teks,
            arabicText: it.teksArab,
            userAnswerLabel: picked
              ? dd.mode === "urutan"
                ? `Urutan ke-${picked}`
                : picked
              : "Belum ditempatkan",
            correctAnswerLabel:
              dd.mode === "urutan" ? `Urutan ke-${expected}` : expected,
            isCorrect,
            explanation: it.penjelasan || "-"
          });
        });
      } else if (mode === "islamic_adventure" && targetGame.modules.islamic_adventure) {
        const stages = targetGame.modules.islamic_adventure.stages;
        totalQuestions = stages.length;
        const ansMap = (answers || {}) as Record<string, number>;
        stages.forEach((st) => {
          const picked = ansMap[st.id];
          const isCorrect = picked === st.kunciIndex;
          if (isCorrect) correctCount++;
          reviews.push({
            questionKey: st.id,
            prompt: `[Level ${st.level} · ${st.lokasi}] ${st.pertanyaan}`,
            arabicText: st.teksArab,
            userAnswerLabel:
              picked !== undefined && picked >= 0 && st.pilihan[picked]
                ? st.pilihan[picked]
                : "Tidak dijawab",
            correctAnswerLabel: st.pilihan[st.kunciIndex ?? 0] || "-",
            isCorrect,
            explanation: st.penjelasan || "-"
          });
        });
      } else if (mode === "wheel_of_islam" && targetGame.modules.wheel_of_islam) {
        const qs = targetGame.modules.wheel_of_islam.questions;
        totalQuestions = qs.length;
        const ansMap = (answers || {}) as Record<string, number>;
        qs.forEach((q) => {
          const picked = ansMap[q.id];
          const isCorrect = picked === q.kunciIndex;
          if (isCorrect) correctCount++;
          reviews.push({
            questionKey: q.id,
            prompt: `[${q.kategori}] ${q.pertanyaan}`,
            arabicText: q.teksArab,
            userAnswerLabel:
              picked !== undefined && picked >= 0 && q.pilihan[picked]
                ? q.pilihan[picked]
                : "Tidak dijawab",
            correctAnswerLabel: q.pilihan[q.kunciIndex ?? 0] || "-",
            isCorrect,
            explanation: q.penjelasan || "-"
          });
        });
      } else {
        return res.status(400).json({
          success: false,
          error: `Mode permainan ${mode} tidak tersedia pada game ini.`
        });
      }

      const safeTotal = Math.max(1, totalQuestions);
      const wrongCount = Math.max(0, totalQuestions - correctCount);
      const finalScore = Math.round((correctCount / safeTotal) * 100);

      // Gamification rules:
      // 10 points per correct answer + speed bonus + completion bonus
      const basePoints = correctCount * 10;
      const maxDurationSec = (targetGame.durasiMenit || 10) * 60;
      const clampedSpent = Math.max(1, Number(timeSpentSeconds) || 60);
      const speedRatio = Math.max(0, (maxDurationSec - clampedSpent) / maxDurationSec);
      const speedBonus = correctCount > 0 ? Math.round(speedRatio * 30) : 0;
      const completionBonus = correctCount === totalQuestions ? 25 : correctCount > 0 ? 10 : 0;
      const totalPoints = basePoints + speedBonus + completionBonus;
      const starTier = computeStarTier(finalScore);

      // Previous cumulative points for this student
      const prevPoints = store.scores
        .filter((s) => s.studentIdentifier === studentIdentifier)
        .reduce((acc, s) => acc + s.totalPoints, 0);
      const cumulativePoints = prevPoints + totalPoints;
      const playerLevel = computeLevel(cumulativePoints);

      const badgesEarned: string[] = [];
      if (finalScore === 100) badgesEarned.push("Juara Sempurna 100");
      if (starTier === "emas") badgesEarned.push("Bintang Emas PAI");
      if (speedBonus >= 20) badgesEarned.push("Pemikir Cepat");
      if (mode === "islamic_adventure" && correctCount === totalQuestions) {
        badgesEarned.push("Penjelajah Ilmu Sejati");
      }
      if (badgesEarned.length === 0) badgesEarned.push("Pembelajar Tekun");

      const scoreRecord: PaiGameScoreRecord = {
        id: `score-${crypto.randomUUID()}`,
        sessionId: `sess-${crypto.randomUUID()}`,
        gameId: targetGame.id,
        gameTitle: targetGame.judulGame,
        judulMateri: targetGame.judulMateri,
        gameMode: mode,
        studentIdentifier: String(studentIdentifier),
        studentName: String(studentName),
        className: String(className || "-"),
        totalQuestions,
        correctCount,
        wrongCount,
        finalScore,
        basePoints,
        speedBonus,
        completionBonus,
        totalPoints,
        starTier,
        playerLevel,
        badgesEarned,
        timeSpentSeconds: clampedSpent,
        reviews,
        submittedAt: new Date().toISOString()
      };

      // Only persist non-preview games to leaderboard/history
      if (!previewGame || store.games.some((g) => g.id === targetGame.id)) {
        store.scores.unshift(scoreRecord);
        saveStore(store);
      }

      return res.json({
        success: true,
        result: scoreRecord,
        cumulativePoints
      });
    } catch (err: any) {
      console.error("PAI Game submit error:", err);
      return res.status(500).json({
        success: false,
        error: err?.message || "Gagal memvalidasi dan menyimpan skor."
      });
    }
  });

  // 7. RESULTS, LEADERBOARD & STUDENT ACHIEVEMENTS
  router.get("/results", (req, res) => {
    const gameId = req.query.gameId ? String(req.query.gameId) : null;
    const studentId = req.query.studentIdentifier ? String(req.query.studentIdentifier) : null;
    const store = ensureStore();

    let scores = [...store.scores];
    if (gameId) {
      scores = scores.filter((s) => s.gameId === gameId);
    }
    if (studentId) {
      scores = scores.filter((s) => s.studentIdentifier === studentId);
    }

    // Build global leaderboard across students
    const byStudent = new Map<
      string,
      {
        studentIdentifier: string;
        studentName: string;
        className: string;
        totalPoints: number;
        gamesPlayed: number;
        scoreSum: number;
        emasCount: number;
        perakCount: number;
        perungguCount: number;
        badges: Set<string>;
      }
    >();

    store.scores.forEach((s) => {
      const existing = byStudent.get(s.studentIdentifier) || {
        studentIdentifier: s.studentIdentifier,
        studentName: s.studentName,
        className: s.className,
        totalPoints: 0,
        gamesPlayed: 0,
        scoreSum: 0,
        emasCount: 0,
        perakCount: 0,
        perungguCount: 0,
        badges: new Set<string>()
      };
      existing.totalPoints += s.totalPoints;
      existing.gamesPlayed += 1;
      existing.scoreSum += s.finalScore;
      if (s.starTier === "emas") existing.emasCount += 1;
      else if (s.starTier === "perak") existing.perakCount += 1;
      else existing.perungguCount += 1;
      s.badgesEarned.forEach((b) => existing.badges.add(b));
      byStudent.set(s.studentIdentifier, existing);
    });

    const leaderboard = Array.from(byStudent.values())
      .map((item) => ({
        studentIdentifier: item.studentIdentifier,
        studentName: item.studentName,
        className: item.className,
        totalPoints: item.totalPoints,
        playerLevel: computeLevel(item.totalPoints),
        gamesPlayed: item.gamesPlayed,
        averageScore: Math.round(item.scoreSum / Math.max(1, item.gamesPlayed)),
        emasCount: item.emasCount,
        perakCount: item.perakCount,
        perungguCount: item.perungguCount,
        badges: Array.from(item.badges)
      }))
      .sort((a, b) => b.totalPoints - a.totalPoints || b.averageScore - a.averageScore);

    return res.json({
      success: true,
      scores,
      leaderboard
    });
  });

  // 8. SERVER-SIDE SINGLE QUESTION CHECK (For instant right/wrong animation + explanation without leaking keys beforehand)
  router.post("/check-step", (req, res) => {
    const { gameId, gameMode, questionId, pickedIndex, previewGame } = req.body || {};
    const store = ensureStore();
    const targetGame =
      store.games.find((g) => g.id === gameId) || (previewGame as PaiGameRecord | undefined);

    if (!targetGame) {
      return res.status(404).json({ success: false, error: "Game tidak ditemukan." });
    }

    let kunciIndex = -1;
    let explanation = "";
    let options: string[] = [];

    if (gameMode === "quiz_challenge" && targetGame.modules.quiz_challenge) {
      const q = targetGame.modules.quiz_challenge.questions.find((item) => item.id === questionId);
      if (q) {
        kunciIndex = q.kunciIndex ?? 0;
        explanation = q.penjelasan || "";
        options = q.pilihan;
      }
    } else if (gameMode === "islamic_adventure" && targetGame.modules.islamic_adventure) {
      const st = targetGame.modules.islamic_adventure.stages.find((item) => item.id === questionId);
      if (st) {
        kunciIndex = st.kunciIndex ?? 0;
        explanation = st.penjelasan || "";
        options = st.pilihan;
      }
    } else if (gameMode === "wheel_of_islam" && targetGame.modules.wheel_of_islam) {
      const w = targetGame.modules.wheel_of_islam.questions.find((item) => item.id === questionId);
      if (w) {
        kunciIndex = w.kunciIndex ?? 0;
        explanation = w.penjelasan || "";
        options = w.pilihan;
      }
    }

    if (kunciIndex < 0) {
      return res.status(404).json({ success: false, error: "Soal tidak ditemukan." });
    }

    const isCorrect = Number(pickedIndex) === kunciIndex;
    return res.json({
      success: true,
      isCorrect,
      kunciIndex,
      correctOptionText: options[kunciIndex] || "",
      explanation
    });
  });

  return router;
}
