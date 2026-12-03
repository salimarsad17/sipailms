/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  CrosswordClue,
  CrosswordPuzzleData,
  DragDropItem,
  MemoryPairItem,
  PaiGameGeneratorInput,
  PaiGameModulesBundle,
  PaiGameRecord,
  PaiGameScoreRecord,
  PaiGameType,
  PaiQuestionReviewItem,
  PlayerLevelName,
  QuizChallengeQuestion,
  StarTier
} from "../types/paiGame";

const GAMES_STORAGE_KEY = "pailms_pai_games_local_v1";
const SCORES_STORAGE_KEY = "pailms_pai_game_scores_local_v1";

export interface OfflineLeaderboardRow {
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

function normalizeCrosswordWord(raw: string): string {
  return String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 14);
}

export function computeStarTier(score: number): StarTier {
  if (score >= 85) return "emas";
  if (score >= 65) return "perak";
  return "perunggu";
}

export function computePlayerLevel(points: number): PlayerLevelName {
  if (points >= 1500) return "Ahli";
  if (points >= 700) return "Mahir";
  if (points >= 250) return "Menengah";
  return "Pemula";
}

function buildCrosswordGrid(
  rawEntries: { kata: string; petunjuk: string; penjelasan?: string }[],
  judul: string
): CrosswordPuzzleData {
  const candidates = rawEntries
    .map((e, idx) => ({
      id: `tts-${idx + 1}`,
      word: normalizeCrosswordWord(e.kata),
      petunjuk: e.petunjuk,
      penjelasan: e.penjelasan || `Jawaban yang tepat adalah ${normalizeCrosswordWord(e.kata)}.`
    }))
    .filter((e) => e.word.length >= 3 && e.word.length <= 12)
    .slice(0, 8);

  if (candidates.length === 0) {
    candidates.push(
      { id: "tts-1", word: "IKHLAS", petunjuk: "Beribadah semata-mata mengharap rida Allah SWT", penjelasan: "Ikhlas adalah memurnikan niat hanya karena Allah." },
      { id: "tts-2", word: "TAQWA", petunjuk: "Menjalankan perintah Allah dan menjauhi larangan-Nya", penjelasan: "Taqwa adalah benteng ketakwaan seorang mukmin." },
      { id: "tts-3", word: "AMANAH", petunjuk: "Sifat wajib Rasul yang berarti dapat dipercaya", penjelasan: "Amanah adalah sikap menjaga kepercayaan." }
    );
  }

  candidates.sort((a, b) => b.word.length - a.word.length);

  const SIZE = 21;
  const grid: (string | null)[][] = Array.from({ length: SIZE }, () =>
    Array.from({ length: SIZE }, () => null)
  );

  interface PlacedWord {
    id: string;
    word: string;
    petunjuk: string;
    penjelasan: string;
    row: number;
    col: number;
    arah: "mendatar" | "menurun";
  }

  const placed: PlacedWord[] = [];

  const canPlace = (word: string, r: number, c: number, arah: "mendatar" | "menurun"): boolean => {
    if (arah === "mendatar") {
      if (r < 0 || r >= SIZE || c < 0 || c + word.length > SIZE) return false;
      if (c - 1 >= 0 && grid[r][c - 1] !== null) return false;
      if (c + word.length < SIZE && grid[r][c + word.length] !== null) return false;
      let intersections = 0;
      for (let i = 0; i < word.length; i++) {
        const ch = word[i];
        const cell = grid[r][c + i];
        if (cell !== null) {
          if (cell !== ch) return false;
          intersections++;
        } else {
          if (r - 1 >= 0 && grid[r - 1][c + i] !== null) return false;
          if (r + 1 < SIZE && grid[r + 1][c + i] !== null) return false;
        }
      }
      return placed.length === 0 || intersections > 0;
    } else {
      if (c < 0 || c >= SIZE || r < 0 || r + word.length > SIZE) return false;
      if (r - 1 >= 0 && grid[r - 1][c] !== null) return false;
      if (r + word.length < SIZE && grid[r + word.length][c] !== null) return false;
      let intersections = 0;
      for (let i = 0; i < word.length; i++) {
        const ch = word[i];
        const cell = grid[r + i][c];
        if (cell !== null) {
          if (cell !== ch) return false;
          intersections++;
        } else {
          if (c - 1 >= 0 && grid[r + i][c - 1] !== null) return false;
          if (c + 1 < SIZE && grid[r + i][c + 1] !== null) return false;
        }
      }
      return placed.length === 0 || intersections > 0;
    }
  };

  const placeOnGrid = (entry: Omit<PlacedWord, "row" | "col" | "arah">, r: number, c: number, arah: "mendatar" | "menurun") => {
    for (let i = 0; i < entry.word.length; i++) {
      if (arah === "mendatar") grid[r][c + i] = entry.word[i];
      else grid[r + i][c] = entry.word[i];
    }
    placed.push({ ...entry, row: r, col: c, arah });
  };

  const first = candidates[0];
  placeOnGrid(first, Math.floor(SIZE / 2), Math.max(1, Math.floor((SIZE - first.word.length) / 2)), "mendatar");

  for (let idx = 1; idx < candidates.length; idx++) {
    const cur = candidates[idx];
    let didPlace = false;

    outer: for (const p of placed) {
      const targetArah: "mendatar" | "menurun" = p.arah === "mendatar" ? "menurun" : "mendatar";
      for (let pi = 0; pi < p.word.length; pi++) {
        const pr = p.arah === "mendatar" ? p.row : p.row + pi;
        const pc = p.arah === "mendatar" ? p.col + pi : p.col;
        const pChar = p.word[pi];
        for (let ci = 0; ci < cur.word.length; ci++) {
          if (cur.word[ci] === pChar) {
            const nr = targetArah === "menurun" ? pr - ci : pr;
            const nc = targetArah === "mendatar" ? pc - ci : pc;
            if (canPlace(cur.word, nr, nc, targetArah)) {
              placeOnGrid(cur, nr, nc, targetArah);
              didPlace = true;
              break outer;
            }
          }
        }
      }
    }

    if (!didPlace) {
      for (let r = 1; r < SIZE - 1 && !didPlace; r += 2) {
        if (r + cur.word.length <= SIZE && !grid[r].some((v) => v !== null)) {
          placeOnGrid(cur, r, 1, "mendatar");
          didPlace = true;
        }
      }
    }
  }

  let minR = SIZE,
    maxR = 0,
    minC = SIZE,
    maxC = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] !== null) {
        minR = Math.min(minR, r);
        maxR = Math.max(maxR, r);
        minC = Math.min(minC, c);
        maxC = Math.max(maxC, c);
      }
    }
  }

  const rows = Math.max(1, maxR - minR + 1);
  const cols = Math.max(1, maxC - minC + 1);

  const playableMask: (string | null)[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => (grid[minR + r][minC + c] !== null ? "" : null))
  );

  const clues: CrosswordClue[] = placed
    .sort((a, b) => a.row - b.row || a.col - b.col)
    .map((p, idx) => ({
      id: p.id,
      nomor: idx + 1,
      arah: p.arah,
      petunjuk: p.petunjuk,
      jawaban: p.word,
      panjang: p.word.length,
      row: p.row - minR,
      col: p.col - minC,
      penjelasan: p.penjelasan
    }));

  return {
    judul,
    instruksi: "Klik kotak atau petunjuk, ketik huruf jawaban, lalu tekan tombol Periksa Jawaban TTS.",
    rows,
    cols,
    clues,
    playableMask
  };
}

function buildStarterPublishedGame(): PaiGameRecord {
  const now = new Date().toISOString();
  const endDefault = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();

  const starterInput: PaiGameGeneratorInput = {
    mataPelajaran: "Pendidikan Agama Islam",
    kelas: "VII",
    fase: "D",
    semester: "Ganjil",
    judulMateri: "Meneladani Nama dan Sifat Allah (Asmaul Husna)",
    subMateri: "Al-'Alim, Al-Khabir, As-Sami', dan Al-Bashir dalam Kehidupan",
    tujuanPembelajaran:
      "Peserta didik memahami makna Al-'Alim, Al-Khabir, As-Sami', dan Al-Bashir serta membiasakan perilaku jujur dan mawas diri.",
    tingkatKesulitan: "Sedang",
    jumlahSoal: 5,
    durasiMenit: 10,
    jenisGame: "all"
  };

  const game = generateOfflinePaiGame(starterInput, "Sadiqul Alim, S.Pd.I., M.Pd.", "guru-utama");
  return {
    ...game,
    id: "paigame-offline-starter-asmaul-husna",
    isPublished: true,
    targetKelas: ["SEMUA"],
    startDate: now.slice(0, 16),
    endDate: endDefault.slice(0, 16)
  };
}

function readGamesFromStorage(): PaiGameRecord[] {
  try {
    const raw = localStorage.getItem(GAMES_STORAGE_KEY);
    if (raw === null) {
      const starter = [buildStarterPublishedGame()];
      localStorage.setItem(GAMES_STORAGE_KEY, JSON.stringify(starter));
      return starter;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [buildStarterPublishedGame()];
  }
}

function writeGamesToStorage(games: PaiGameRecord[]) {
  try {
    localStorage.setItem(GAMES_STORAGE_KEY, JSON.stringify(games));
  } catch {
    // ignore quota errors
  }
}

function readScoresFromStorage(): PaiGameScoreRecord[] {
  try {
    const raw = localStorage.getItem(SCORES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeScoresToStorage(scores: PaiGameScoreRecord[]) {
  try {
    localStorage.setItem(SCORES_STORAGE_KEY, JSON.stringify(scores));
  } catch {
    // ignore quota errors
  }
}

export const PaiGameOfflineStore = {
  syncGamesFromServer(serverGames: PaiGameRecord[]) {
    // Keep any unsynced local-only games generated offline alongside server games
    const localGames = readGamesFromStorage();
    const serverIds = new Set(serverGames.map((g) => g.id));
    const offlineOnly = localGames.filter(
      (g) => g.id.startsWith("paigame-offline-") && g.id !== "paigame-offline-starter-asmaul-husna" && !serverIds.has(g.id)
    );
    const merged = [...offlineOnly, ...serverGames];
    writeGamesToStorage(merged);
  },

  syncScoresFromServer(serverScores: PaiGameScoreRecord[]) {
    const localScores = readScoresFromStorage();
    const serverIds = new Set(serverScores.map((s) => s.id));
    const offlineOnly = localScores.filter((s) => !serverIds.has(s.id));
    writeScoresToStorage([...offlineOnly, ...serverScores]);
  },

  getGames(role: "guru" | "siswa", kelasFilter = "SEMUA"): PaiGameRecord[] {
    const all = readGamesFromStorage();
    if (role !== "siswa") return all;

    const cleanKelas = kelasFilter.toUpperCase();
    const studentGrade = cleanKelas.includes("9") || cleanKelas.startsWith("IX")
      ? "IX"
      : cleanKelas.includes("8") || cleanKelas.startsWith("VIII")
      ? "VIII"
      : cleanKelas.includes("7") || cleanKelas.startsWith("VII")
      ? "VII"
      : null;

    const nowMs = Date.now();
    return all.filter((g) => {
      if (!g.isPublished) return false;
      if (g.startDate && new Date(g.startDate).getTime() > nowMs) return false;
      if (g.endDate && new Date(g.endDate).getTime() < nowMs) return false;
      if (studentGrade) {
        const targets = g.targetKelas || [];
        return (
          targets.includes("SEMUA") ||
          targets.some((t) => t.toUpperCase().includes(studentGrade)) ||
          g.kelas === studentGrade
        );
      }
      return true;
    });
  },

  getGameById(id: string): PaiGameRecord | undefined {
    return readGamesFromStorage().find((g) => g.id === id);
  },

  saveGame(incoming: PaiGameRecord): PaiGameRecord {
    const list = readGamesFromStorage();
    const now = new Date().toISOString();
    const idx = list.findIndex((g) => g.id === incoming.id);
    const saved: PaiGameRecord = {
      ...incoming,
      updatedAt: now,
      createdAt: idx >= 0 ? list[idx].createdAt : incoming.createdAt || now
    };
    if (idx >= 0) {
      list[idx] = saved;
    } else {
      list.unshift(saved);
    }
    writeGamesToStorage(list);
    return saved;
  },

  deleteGame(gameId: string) {
    const filtered = readGamesFromStorage().filter((g) => g.id !== gameId);
    writeGamesToStorage(filtered);
  },

  checkSingleStep(
    game: PaiGameRecord,
    gameMode: PaiGameType,
    questionId: string,
    pickedIndex: number
  ): { pickedIndex: number; isCorrect: boolean; kunciIndex: number; explanation: string } {
    let kunciIndex = 0;
    let explanation = "Jawaban tercatat. Terus semangat belajar PAI!";

    if (gameMode === "quiz_challenge" && game.modules.quiz_challenge) {
      const q = game.modules.quiz_challenge.questions.find((item) => item.id === questionId);
      if (q) {
        kunciIndex = q.kunciIndex ?? 0;
        explanation = q.penjelasan || explanation;
      }
    } else if (gameMode === "islamic_adventure" && game.modules.islamic_adventure) {
      const st = game.modules.islamic_adventure.stages.find((item) => item.id === questionId);
      if (st) {
        kunciIndex = st.kunciIndex ?? 0;
        explanation = st.penjelasan || explanation;
      }
    } else if (gameMode === "wheel_of_islam" && game.modules.wheel_of_islam) {
      const w = game.modules.wheel_of_islam.questions.find((item) => item.id === questionId);
      if (w) {
        kunciIndex = w.kunciIndex ?? 0;
        explanation = w.penjelasan || explanation;
      }
    }

    return {
      pickedIndex,
      isCorrect: Number(pickedIndex) === kunciIndex,
      kunciIndex,
      explanation
    };
  },

  submitScore(params: {
    game: PaiGameRecord;
    gameMode: PaiGameType;
    studentIdentifier: string;
    studentName: string;
    className: string;
    answers: any;
    timeSpentSeconds: number;
    isPreview?: boolean;
  }): { result: PaiGameScoreRecord; cumulativePoints: number } {
    const { game, gameMode, studentIdentifier, studentName, className, answers, timeSpentSeconds, isPreview } = params;
    const reviews: PaiQuestionReviewItem[] = [];
    let totalQuestions = 0;
    let correctCount = 0;

    if (gameMode === "quiz_challenge" && game.modules.quiz_challenge) {
      const qs = game.modules.quiz_challenge.questions;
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
            picked !== undefined && picked >= 0 && q.pilihan[picked] ? q.pilihan[picked] : "Tidak dijawab",
          correctAnswerLabel: q.pilihan[q.kunciIndex ?? 0] || "-",
          isCorrect,
          explanation: q.penjelasan || "-"
        });
      });
    } else if (gameMode === "crossword" && game.modules.crossword) {
      const clues = game.modules.crossword.clues;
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
          correctAnswerLabel: keyWord || "-",
          isCorrect,
          explanation: c.penjelasan || `Kata kunci tepat adalah ${keyWord}.`
        });
      });
    } else if (gameMode === "memory_card" && game.modules.memory_card) {
      const pairs = game.modules.memory_card.pairs;
      totalQuestions = pairs.length;
      const matchedIds: string[] = Array.isArray(answers?.matchedPairIds) ? answers.matchedPairIds : [];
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
    } else if (gameMode === "drag_drop" && game.modules.drag_drop) {
      const dd = game.modules.drag_drop;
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
          correctAnswerLabel: dd.mode === "urutan" ? `Urutan ke-${expected}` : expected,
          isCorrect,
          explanation: it.penjelasan || "-"
        });
      });
    } else if (gameMode === "islamic_adventure" && game.modules.islamic_adventure) {
      const stages = game.modules.islamic_adventure.stages;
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
            picked !== undefined && picked >= 0 && st.pilihan[picked] ? st.pilihan[picked] : "Tidak dijawab",
          correctAnswerLabel: st.pilihan[st.kunciIndex ?? 0] || "-",
          isCorrect,
          explanation: st.penjelasan || "-"
        });
      });
    } else if (gameMode === "wheel_of_islam" && game.modules.wheel_of_islam) {
      const qs = game.modules.wheel_of_islam.questions;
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
            picked !== undefined && picked >= 0 && q.pilihan[picked] ? q.pilihan[picked] : "Tidak dijawab",
          correctAnswerLabel: q.pilihan[q.kunciIndex ?? 0] || "-",
          isCorrect,
          explanation: q.penjelasan || "-"
        });
      });
    }

    const safeTotal = Math.max(1, totalQuestions);
    const wrongCount = Math.max(0, totalQuestions - correctCount);
    const finalScore = Math.round((correctCount / safeTotal) * 100);
    const basePoints = correctCount * 10;
    const maxDurationSec = (game.durasiMenit || 10) * 60;
    const clampedSpent = Math.max(1, Number(timeSpentSeconds) || 60);
    const speedRatio = Math.max(0, (maxDurationSec - clampedSpent) / maxDurationSec);
    const speedBonus = correctCount > 0 ? Math.round(speedRatio * 30) : 0;
    const completionBonus = correctCount === totalQuestions ? 25 : correctCount > 0 ? 10 : 0;
    const totalPoints = basePoints + speedBonus + completionBonus;
    const starTier = computeStarTier(finalScore);

    const existingScores = readScoresFromStorage();
    const prevPoints = existingScores
      .filter((s) => s.studentIdentifier === studentIdentifier)
      .reduce((acc, s) => acc + s.totalPoints, 0);
    const cumulativePoints = prevPoints + totalPoints;
    const playerLevel = computePlayerLevel(cumulativePoints);

    const badgesEarned: string[] = [];
    if (finalScore === 100) badgesEarned.push("Juara Sempurna 100");
    if (starTier === "emas") badgesEarned.push("Bintang Emas PAI");
    if (speedBonus >= 20) badgesEarned.push("Pemikir Cepat");
    if (gameMode === "islamic_adventure" && correctCount === totalQuestions) {
      badgesEarned.push("Penjelajah Ilmu Sejati");
    }
    if (badgesEarned.length === 0) badgesEarned.push("Pembelajar Tekun");

    const record: PaiGameScoreRecord = {
      id: `score-offline-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sessionId: `sess-offline-${Date.now()}`,
      gameId: game.id,
      gameTitle: game.judulGame,
      judulMateri: game.judulMateri,
      gameMode,
      studentIdentifier,
      studentName,
      className: className || "-",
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

    if (!isPreview) {
      writeScoresToStorage([record, ...existingScores]);
    }

    return { result: record, cumulativePoints };
  },

  getResults(studentIdentifier?: string): {
    scores: PaiGameScoreRecord[];
    leaderboard: OfflineLeaderboardRow[];
  } {
    const allScores = readScoresFromStorage();
    const filteredScores = studentIdentifier
      ? allScores.filter((s) => s.studentIdentifier === studentIdentifier)
      : allScores;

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

    allScores.forEach((s) => {
      const row = byStudent.get(s.studentIdentifier) || {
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
      row.totalPoints += s.totalPoints;
      row.gamesPlayed += 1;
      row.scoreSum += s.finalScore;
      if (s.starTier === "emas") row.emasCount += 1;
      else if (s.starTier === "perak") row.perakCount += 1;
      else row.perungguCount += 1;
      s.badgesEarned.forEach((b) => row.badges.add(b));
      byStudent.set(s.studentIdentifier, row);
    });

    const leaderboard: OfflineLeaderboardRow[] = Array.from(byStudent.values())
      .map((item) => ({
        studentIdentifier: item.studentIdentifier,
        studentName: item.studentName,
        className: item.className,
        totalPoints: item.totalPoints,
        playerLevel: computePlayerLevel(item.totalPoints),
        gamesPlayed: item.gamesPlayed,
        averageScore: Math.round(item.scoreSum / Math.max(1, item.gamesPlayed)),
        emasCount: item.emasCount,
        perakCount: item.perakCount,
        perungguCount: item.perungguCount,
        badges: Array.from(item.badges)
      }))
      .sort((a, b) => b.totalPoints - a.totalPoints || b.averageScore - a.averageScore);

    return { scores: filteredScores, leaderboard };
  }
};

// ====================================================================
// OFFLINE PAI CURRICULUM GAME GENERATOR (6 MODES, ZERO NETWORK)
// ====================================================================

export function generateOfflinePaiGame(
  input: PaiGameGeneratorInput,
  guruNama: string,
  guruIdentifier: string
): PaiGameRecord {
  const materi = input.judulMateri.trim() || "Akidah dan Akhlak Mulia PAI";
  const subMateri = input.subMateri.trim() || materi;
  const lower = `${materi} ${subMateri}`.toLowerCase();

  const isAsmaul = lower.includes("asma") || lower.includes("alim") || lower.includes("sami");
  const isThaharah = lower.includes("thaharah") || lower.includes("wudhu") || lower.includes("najis") || lower.includes("suci");
  const isShalat = lower.includes("shalat") || lower.includes("salat") || lower.includes("jamaah") || lower.includes("sujud");
  const isRasul = lower.includes("rasul") || lower.includes("nabi") || lower.includes("rosul");

  const dalil = isThaharah || isShalat
    ? {
        sumber: "QS. Al-Maidah: 6",
        teksArab: "يَا أَيُّهَا الَّذِينَ آمَنُوا إِذَا قُمْتُمْ إِلَى الصَّلَاةِ فَاغْسِلُوا وُجُوهَكُمْ",
        transliterasi: "Ya ayyuhalladzina amanu idza qumtum ilash-shalati faghsilu wujuhakum...",
        terjemahan: "Wahai orang-orang yang beriman, apabila kamu hendak melaksanakan shalat, maka basuhlah wajahmu..."
      }
    : isRasul
    ? {
        sumber: "QS. Ali Imran: 31",
        teksArab: "قُلْ إِنْ كُنْتُمْ تُحِبُّونَ اللَّهَ فَاتَّبِعُونِي يُحْبِبْكُمُ اللَّهُ",
        transliterasi: "Qul in kuntum tuhibbunallaha fattabi'uni yuhbibkumullahu...",
        terjemahan: "Katakanlah (Muhammad), jika kamu mencintai Allah, ikutilah aku, niscaya Allah mencintaimu."
      }
    : {
        sumber: "QS. Al-Mujadilah: 11",
        teksArab: "يَرْفَعِ اللَّهُ الَّذِينَ آمَنُوا مِنْكُمْ وَالَّذِينَ أُوتُوا الْعِلْمَ دَرَجَاتٍ",
        transliterasi: "Yarfa'illahulladzina amanu minkum walladzina utul-'ilma darajat.",
        terjemahan: "Allah akan mengangkat (derajat) orang-orang yang beriman di antaramu dan orang-orang yang diberi ilmu beberapa derajat."
      };

  const bankQuiz: Omit<QuizChallengeQuestion, "id">[] = isAsmaul
    ? [
        {
          pertanyaan: "Asmaul Husna yang memiliki arti Allah Maha Mengetahui segala sesuatu yang tampak maupun tersembunyi adalah...",
          teksArab: "الْعَلِيمُ",
          transliterasi: "Al-'Alim",
          terjemahan: "Maha Mengetahui",
          pilihan: ["Al-'Alim", "As-Sami'", "Al-Bashir", "Al-Khabir"],
          kunciIndex: 0,
          penjelasan: "Al-'Alim berarti Allah Maha Mengetahui secara menyeluruh baik yang lahir maupun batin.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        },
        {
          pertanyaan: "Sikap meneladani Asmaul Husna Al-Khabir (Maha Teliti/Waspada) bagi pelajar SMP ditunjukkan melalui...",
          pilihan: [
            "Meneliti kembali kebenaran informasi sebelum menyebarkannya",
            "Menunda-nunda tugas kelompok",
            "Menyontek saat ulangan harian",
            "Mengabaikan nasihat orang tua"
          ],
          kunciIndex: 0,
          penjelasan: "Meneladani Al-Khabir menumbuhkan ketelitian, kehati-hatian, dan amanah dalam belajar.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        },
        {
          pertanyaan: "Makna Asmaul Husna As-Sami' adalah Allah Maha...",
          teksArab: "السَّمِيعُ",
          transliterasi: "As-Sami'",
          pilihan: ["Melihat", "Mendengar", "Mencipta", "Mengampuni"],
          kunciIndex: 1,
          penjelasan: "As-Sami' artinya Allah Maha Mendengar seluruh ucapan, doa, dan bisikan hati hamba-Nya.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        },
        {
          pertanyaan: "Karena meyakini Allah bersifat Al-Bashir (Maha Melihat), perilaku seorang pelajar ketika mengerjakan ujian adalah...",
          pilihan: [
            "Mengerjakan soal dengan jujur meski tanpa pengawasan ketat",
            "Bertanya jawaban kepada teman sebangku",
            "Membuka catatan secara diam-diam",
            "Merasa bebas karena guru sedang keluar kelas"
          ],
          kunciIndex: 0,
          penjelasan: "Keyakinan akan pengawasan Allah (Al-Bashir) melahirkan sifat mawas diri dan kejujuran.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        },
        {
          pertanyaan: "Jumlah seluruh Asmaul Husna yang wajib kita imani dan teladani berdasarkan hadis sahih adalah...",
          pilihan: ["77 nama", "88 nama", "99 nama", "100 nama"],
          kunciIndex: 2,
          penjelasan: "Asmaul Husna berjumlah 99 nama baik yang mencerminkan kesempurnaan sifat Allah SWT.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        }
      ]
    : isThaharah || isShalat
    ? [
        {
          pertanyaan: "Menurut istilah syariat Islam, bersuci dari hadas dan najis sebelum melaksanakan ibadah shalat disebut...",
          pilihan: ["Thaharah", "Tadabbur", "Tasamuh", "Qanaah"],
          kunciIndex: 0,
          penjelasan: "Thaharah berarti bersuci dari hadas kecil, hadas besar, dan najis sebagai syarat sah shalat.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        },
        {
          pertanyaan: "Air liur anjing termasuk kategori najis mughallazhah. Cara menyucikannya menurut syariat adalah...",
          pilihan: [
            "Dicuci tujuh kali dan salah satunya dicampur tanah",
            "Cukup dipercikkan air bersih satu kali",
            "Dibiarkan hingga kering terkena sinar matahari",
            "Dilap menggunakan tisu wangi"
          ],
          kunciIndex: 0,
          penjelasan: "Najis mughallazhah (berat) dibersihkan dengan 7 kali basuhan air suci, salah satunya dengan tanah.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        },
        {
          pertanyaan: "Apabila tidak menemukan air sama sekali atau dalam keadaan sakit yang dilarang terkena air, bersuci dapat diganti dengan...",
          pilihan: ["Tayamum", "Istinja'", "Mandi sunnah", "Dzikir saja"],
          kunciIndex: 0,
          penjelasan: "Tayamum menggunakan debu suci sebagai keringanan (rukhsah) pengganti wudhu atau mandi wajib.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        },
        {
          pertanyaan: "Keutamaan shalat berjamaah dibandingkan shalat sendirian (munfarid) menurut hadis Nabi SAW adalah...",
          pilihan: ["10 derajat", "17 derajat", "27 derajat", "50 derajat"],
          kunciIndex: 2,
          penjelasan: "Hadis riwayat Bukhari & Muslim menyebutkan shalat berjamaah lebih utama 27 derajat.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        },
        {
          pertanyaan: "Urutan rukun wudhu yang benar setelah membasuh muka dan kedua tangan hingga siku adalah...",
          pilihan: [
            "Mengusap sebagian kepala lalu membasuh kedua kaki hingga mata kaki",
            "Berkumur-kumur lalu mencuci telinga",
            "Membaca doa selesai wudhu langsung",
            "Membasuh kaki terlebih dahulu sebelum kepala"
          ],
          kunciIndex: 0,
          penjelasan: "Rukun wudhu: niat, membasuh wajah, membasuh tangan sampai siku, mengusap sebagian kepala, membasuh kaki, dan tertib.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        }
      ]
    : [
        {
          pertanyaan: `Tujuan utama mempelajari materi "${materi}" bagi pelajar muslim SMP Kelas ${input.kelas} adalah...`,
          teksArab: dalil.teksArab,
          transliterasi: dalil.transliterasi,
          terjemahan: dalil.terjemahan,
          pilihan: [
            "Mengamalkan ilmu secara ikhlas serta berakhlak mulia dalam kehidupan",
            "Sekadar menghafal definisi tanpa diamalkan",
            "Berdebat untuk mencari kemenangan pribadi",
            "Mengabaikan etika pergaulan di sekolah"
          ],
          kunciIndex: 0,
          penjelasan: `Pendidikan Agama Islam menekankan keseimbangan antara pemahaman dalil ${dalil.sumber} dan pengamalan akhlak mulia.`,
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        },
        {
          pertanyaan: "Perilaku terpuji yang mencerminkan pemahaman mendalam terhadap ajaran Islam di lingkungan sekolah adalah...",
          pilihan: [
            "Jujur, santun bertutur kata, dan hormat kepada guru serta teman",
            "Membanggakan diri di hadapan teman sebaya",
            "Membiarkan teman yang kesulitan belajar",
            "Tidak disiplin waktu saat masuk kelas"
          ],
          kunciIndex: 0,
          penjelasan: "Akhlakul karimah adalah buah nyata dari iman dan ilmu yang bermanfaat.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        },
        {
          pertanyaan: `Salah satu nilai utama dalam pembahasan "${subMateri}" adalah membiasakan niat karena Allah atau disebut...`,
          pilihan: ["Ikhlas", "Riya", "Takabur", "Ghibah"],
          kunciIndex: 0,
          penjelasan: "Ikhlas menjadikan setiap amal ibadah dan belajar bernilai pahala di sisi Allah SWT.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        },
        {
          pertanyaan: "Sumber hukum utama umat Islam yang menjadi pedoman kebenaran setiap materi keagamaan adalah...",
          pilihan: [
            "Al-Qur'an dan Hadis Nabi Muhammad SAW",
            "Tradisi masyarakat semata tanpa dalil",
            "Pendapat pribadi tanpa rujukan",
            "Kabar media sosial yang belum terverifikasi"
          ],
          kunciIndex: 0,
          penjelasan: "Al-Qur'an dan Sunnah/Hadis merupakan dua sumber pegangan utama agar umat Islam tidak tersesat.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        },
        {
          pertanyaan: "Sikap terbaik ketika mempelajari perbedaan pendapat dalam kajian fikih atau ilmu agama adalah...",
          pilihan: [
            "Tasamuh (toleran), saling menghormati, dan tetap menjaga persaudaraan",
            "Memaksakan pendapat sendiri dengan marah",
            "Menghina kelompok lain yang berbeda",
            "Memutuskan tali silaturahmi"
          ],
          kunciIndex: 0,
          penjelasan: "Islam mengajarkan tasamuh (toleransi) dan ukhuwah Islamiyah dalam menyikapi perbedaan.",
          tingkatKesulitan: input.tingkatKesulitan,
          kategori: subMateri
        }
      ];

  // Expand to requested jumlahSoal (5, 10, 15, or 20)
  const targetCount = input.jumlahSoal || 5;
  const quizQuestions: QuizChallengeQuestion[] = [];
  for (let i = 0; i < targetCount; i++) {
    const base = bankQuiz[i % bankQuiz.length];
    quizQuestions.push({
      ...base,
      id: `qc-${i + 1}`,
      pertanyaan:
        i < bankQuiz.length
          ? base.pertanyaan
          : `[Pendalaman #${i + 1}] ${base.pertanyaan}`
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
  const selectedModes: PaiGameType[] = input.jenisGame === "all" ? allModes : [input.jenisGame];

  const crossword = buildCrosswordGrid(
    isAsmaul
      ? [
          { kata: "ALALIM", petunjuk: "Allah Maha Mengetahui segala sesuatu", penjelasan: "Al-'Alim = Maha Mengetahui" },
          { kata: "ASSAMI", petunjuk: "Allah Maha Mendengar seluruh suara", penjelasan: "As-Sami' = Maha Mendengar" },
          { kata: "ALBASHIR", petunjuk: "Allah Maha Melihat segala perbuatan", penjelasan: "Al-Bashir = Maha Melihat" },
          { kata: "IKHLAS", petunjuk: "Beramal semata karena Allah SWT", penjelasan: "Ikhlas adalah inti ketulusan niat." },
          { kata: "JUJUR", petunjuk: "Berkata dan bertindak sesuai kebenaran", penjelasan: "Jujur meneladani pengawasan Allah." }
        ]
      : isThaharah || isShalat
      ? [
          { kata: "THAHARAH", petunjuk: "Bersuci dari hadas dan najis", penjelasan: "Thaharah adalah syarat sah ibadah." },
          { kata: "WUDHU", petunjuk: "Bersuci menggunakan air sebelum shalat", penjelasan: "Wudhu menyucikan hadas kecil." },
          { kata: "TAYAMUM", petunjuk: "Bersuci dengan debu suci pengganti air", penjelasan: "Rukhsah saat tidak ada air." },
          { kata: "JAMAAH", petunjuk: "Shalat bersama imam dan makmum", penjelasan: "Pahalanya 27 derajat." },
          { kata: "SUJUD", petunjuk: "Gerakan menempelkan dahi ke tempat shalat", penjelasan: "Posisi hamba paling dekat dengan Allah." }
        ]
      : [
          { kata: "AMANAH", petunjuk: "Sifat dapat dipercaya dalam menjalankan tugas", penjelasan: "Amanah termasuk sifat wajib Rasul." },
          { kata: "IKHLAS", petunjuk: "Memurnikan niat hanya kepada Allah SWT", penjelasan: "Ikhlas syarat diterimanya amal." },
          { kata: "TAQWA", petunjuk: "Taat perintah Allah dan menjauhi larangan", penjelasan: "Takwa adalah kemuliaan di sisi Allah." },
          { kata: "QURAN", petunjuk: "Kitab suci pedoman utama umat Islam", penjelasan: "Al-Qur'an mukjizat terbesar Nabi SAW." },
          { kata: "AKHLAK", petunjuk: "Budi pekerti dan perilaku mulia muslim", penjelasan: "Akhlak mulia mencerminkan iman." }
        ],
    `TTS PAI: ${materi}`
  );

  const memoryPairs: MemoryPairItem[] = isAsmaul
    ? [
        { id: "mem-1", jenis: "Asmaul Husna", kartuA: "Al-'Alim", teksArabA: "الْعَلِيمُ", kartuB: "Maha Mengetahui", penjelasan: "Allah mengetahui segala sesuatu tanpa batas." },
        { id: "mem-2", jenis: "Asmaul Husna", kartuA: "Al-Khabir", teksArabA: "الْخَبِيرُ", kartuB: "Maha Teliti / Waspada", penjelasan: "Allah Maha Mengetahui perkara tersembunyi." },
        { id: "mem-3", jenis: "Asmaul Husna", kartuA: "As-Sami'", teksArabA: "السَّمِيعُ", kartuB: "Maha Mendengar", penjelasan: "Allah mendengar doa dan bisikan hamba." },
        { id: "mem-4", jenis: "Asmaul Husna", kartuA: "Al-Bashir", teksArabA: "الْبَصِيرُ", kartuB: "Maha Melihat", penjelasan: "Allah melihat seluruh perbuatan makhluk." },
        { id: "mem-5", jenis: "Perilaku", kartuA: "Jujur", kartuB: "Menjaga kebenaran kata & amal", penjelasan: "Buah keimanan pada Asmaul Husna." },
        { id: "mem-6", jenis: "Perilaku", kartuA: "Mawas Diri", kartuB: "Berhati-hati dalam setiap tindakan", penjelasan: "Menyadari Allah selalu mengawasi." }
      ]
    : [
        { id: "mem-1", jenis: "Konsep PAI", kartuA: "Thaharah", teksArabA: "الطَّهَارَةُ", kartuB: "Bersuci dari hadas & najis", penjelasan: "Syarat sah pelaksanaan shalat." },
        { id: "mem-2", jenis: "Konsep PAI", kartuA: "Ikhlas", teksArabA: "الإِخْلَاصُ", kartuB: "Niat tulus semata karena Allah", penjelasan: "Pangkal diterimanya amal saleh." },
        { id: "mem-3", jenis: "Konsep PAI", kartuA: "Amanah", teksArabA: "الأَمَانَةُ", kartuB: "Dapat dipercaya menunaikan titipan", penjelasan: "Akhlak utama pelajar beriman." },
        { id: "mem-4", jenis: "Konsep PAI", kartuA: "Tasamuh", teksArabA: "التَّسَامُحُ", kartuB: "Sikap toleransi & saling menghargai", penjelasan: "Menjaga kerukunan umat." },
        { id: "mem-5", jenis: "Konsep PAI", kartuA: "Istiqamah", kartuB: "Teguh & konsisten dalam kebaikan", penjelasan: "Kunci keberhasilan ibadah." },
        { id: "mem-6", jenis: "Konsep PAI", kartuA: "Ukhuwah", kartuB: "Persaudaraan sesama muslim & manusia", penjelasan: "Memperkuat persatuan sekolah." }
      ];

  const dragItems: DragDropItem[] = isThaharah || isShalat
    ? [
        { id: "dd-1", teks: "Membaca niat wudhu dengan tulus karena Allah SWT", teksArab: "نَوَيْتُ الْوُضُوءَ", urutanBenar: 1, penjelasan: "Niat menjadi langkah pertama setiap ibadah." },
        { id: "dd-2", teks: "Membasuh seluruh bagian wajah secara merata", urutanBenar: 2, penjelasan: "Rukun kedua setelah niat adalah membasuh wajah." },
        { id: "dd-3", teks: "Membasuh kedua tangan hingga melewati siku", urutanBenar: 3, penjelasan: "Dilanjutkan membasuh kedua tangan kanan dan kiri." },
        { id: "dd-4", teks: "Mengusap sebagian kepala lalu membasuh kedua kaki hingga mata kaki", urutanBenar: 4, penjelasan: "Diakhiri tertib dan doa setelah wudhu." }
      ]
    : [
        { id: "dd-1", teks: `Memahami dasar dalil dan konsep ${materi}`, urutanBenar: 1, penjelasan: "Langkah awal adalah memahami landasan Al-Qur'an dan Hadis." },
        { id: "dd-2", teks: `Merenungkan hikmah serta keteladanan dalam ${subMateri}`, urutanBenar: 2, penjelasan: "Tadabbur makna memperdalam keyakinan hati." },
        { id: "dd-3", teks: "Membiasakan amal saleh secara jujur dan konsisten di sekolah", urutanBenar: 3, penjelasan: "Ilmu diwujudkan dalam perilaku nyata sehari-hari." },
        { id: "dd-4", teks: "Mengajak teman pada kebaikan dengan tutur kata santun", urutanBenar: 4, penjelasan: "Menebarkan manfaat bagi lingkungan sekitar." }
      ];

  const adventureLocations = [
    { lokasi: "Gerbang Sekolah SMP", narasi: "Pagi yang cerah di gerbang sekolah. Guru PAI menyambut dengan pertanyaan pembuka!" },
    { lokasi: "Taman Ilmu Pengetahuan", narasi: "Di taman sekolah yang teduh, teman-temanmu berdiskusi tentang dalil dan hikmah materi." },
    { lokasi: "Perpustakaan Islam", narasi: "Rak buku penuh khazanah keilmuan Islam menanti penjelajah ilmu sejati." },
    { lokasi: "Lingkungan Sosial & Kelas", narasi: "Saatnya menerapkan sikap akhlakul karimah di tengah pergaulan sehari-hari." },
    { lokasi: "Masjid Agung Sekolah", narasi: "Puncak perjalanan ilmu! Jawab tantangan akhir untuk meraih Mahkota Bintang Emas." }
  ];

  const wheelCategories = ["Dalil & Tafsir", "Konsep Inti", "Akhlak Mulia", "Praktik Ibadah", "Hikmah Kehidupan"];
  const wheelColors = ["#0B1B3B", "#0284C7", "#1D4ED8", "#D97706", "#0F2752"];

  const modules: PaiGameModulesBundle = {};
  if (selectedModes.includes("quiz_challenge")) {
    modules.quiz_challenge = {
      judul: `Quiz Challenge: ${materi}`,
      instruksi: "Pilih jawaban A, B, C, atau D yang paling tepat sebelum timer soal habis.",
      questions: quizQuestions
    };
  }
  if (selectedModes.includes("crossword")) {
    modules.crossword = crossword;
  }
  if (selectedModes.includes("memory_card")) {
    modules.memory_card = {
      judul: `Memory Card Islami: ${subMateri}`,
      instruksi: "Buka dua kartu tertutup dan temukan seluruh pasangan konsep dengan langkah seefisien mungkin.",
      pairs: memoryPairs
    };
  }
  if (selectedModes.includes("drag_drop")) {
    modules.drag_drop = {
      judul: `Drag & Drop Urutan: ${materi}`,
      mode: "urutan",
      instruksi: "Susun tahapan konsep atau ibadah secara berurutan dari Langkah 1 hingga Langkah 4.",
      zonaTarget: ["Langkah 1", "Langkah 2", "Langkah 3", "Langkah 4"],
      items: dragItems
    };
  }
  if (selectedModes.includes("islamic_adventure")) {
    modules.islamic_adventure = {
      judul: `Petualangan Ilmu: ${materi}`,
      instruksi: "Jelajahi 5 pos petualangan Islami dan kumpulkan bintang di setiap pos!",
      karakterPemain: "Pelajar Muslim SMP Penjelajah Ilmu",
      stages: adventureLocations.map((loc, idx) => {
        const q = quizQuestions[idx % quizQuestions.length];
        return {
          id: `adv-${idx + 1}`,
          level: idx + 1,
          lokasi: loc.lokasi,
          narasiLokasi: loc.narasi,
          pertanyaan: q.pertanyaan,
          teksArab: q.teksArab,
          transliterasi: q.transliterasi,
          terjemahan: q.terjemahan,
          pilihan: q.pilihan,
          kunciIndex: q.kunciIndex ?? 0,
          penjelasan: q.penjelasan || "",
          bintangReward: 3
        };
      })
    };
  }
  if (selectedModes.includes("wheel_of_islam")) {
    modules.wheel_of_islam = {
      judul: `Wheel of Islam: ${materi}`,
      instruksi: "Putar roda kategori Islami, lalu jawab pertanyaan sesuai segmen yang berhenti.",
      kategoriList: wheelCategories,
      questions: wheelCategories.map((kat, idx) => {
        const q = quizQuestions[idx % quizQuestions.length];
        return {
          id: `wh-${idx + 1}`,
          kategori: kat,
          warnaHex: wheelColors[idx % wheelColors.length],
          pertanyaan: q.pertanyaan,
          teksArab: q.teksArab,
          transliterasi: q.transliterasi,
          terjemahan: q.terjemahan,
          pilihan: q.pilihan,
          kunciIndex: q.kunciIndex ?? 0,
          penjelasan: q.penjelasan || "",
          poinBonus: 15
        };
      })
    };
  }

  const now = new Date().toISOString();
  const endDefault = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

  return {
    id: `paigame-offline-${Date.now()}`,
    createdByNama: guruNama || "Guru PAI",
    createdByIdentifier: guruIdentifier || "guru-pai",
    mataPelajaran: input.mataPelajaran,
    kelas: input.kelas,
    fase: input.fase,
    semester: input.semester,
    judulMateri: materi,
    subMateri,
    tujuanPembelajaran: input.tujuanPembelajaran,
    tingkatKesulitan: input.tingkatKesulitan,
    jumlahSoal: input.jumlahSoal,
    durasiMenit: input.durasiMenit,
    jenisGame: input.jenisGame,
    availableModes: selectedModes,
    judulGame: `${materi} — Smart Game PAI Kelas ${input.kelas}`,
    ringkasanMateri: `Permainan edukatif interaktif PAI Kelas ${input.kelas} (${input.semester}) untuk memperdalam pemahaman "${subMateri}" sesuai ${dalil.sumber}.`,
    dalilRujukan: dalil,
    modules,
    isPublished: false,
    targetKelas: [`Kelas ${input.kelas}`],
    startDate: now.slice(0, 16),
    endDate: endDefault.slice(0, 16),
    createdAt: now,
    updatedAt: now
  };
}
