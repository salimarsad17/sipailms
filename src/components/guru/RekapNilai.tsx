/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from "react";
import {
  FileSpreadsheet,
  Edit2,
  Check,
  Search,
  Filter,
  Volume2,
  CheckCircle,
  Clock,
  MessageSquare,
  Play,
  Pause,
  Award,
  BookOpen,
  Layers,
  Printer,
  Calendar,
  X,
  Trash2,
  AlertTriangle,
  RotateCcw,
  ExternalLink,
  Upload,
  FileUp,
  FileText,
  AlertCircle,
  CheckCircle2,
  Save
} from "lucide-react";
import { RekapNilaiTotal, Siswa, Kelas, PengumpulanTugas, NilaiKhususPai, NilaiSemesterParalel } from "../../types";
import { LOGO_WAY_KANAN } from "../../assets/logoWayKananBase64";
import * as XLSX from "xlsx";
import {
  getUnifiedRekapNilaiList,
  REKAP_PAI_HEADERS,
  formatRekapRow,
  formatRekapSummaryRow
} from "../../lib/rekapExportHelpers";
import PenilaianSemesterParalel from "./PenilaianSemesterParalel";

interface RekapNilaiProps {
  rekapNilai: RekapNilaiTotal[];
  onUpdateNilai: (updated: RekapNilaiTotal) => void;
  onBulkUpdateNilai?: (records: RekapNilaiTotal[]) => void;
  onDeleteNilai?: (siswaNisn: string) => void;
  students: Siswa[];
  classes: Kelas[];
  submissions: PengumpulanTugas[];
  onGradeSubmission: (subId: string, score: number, comment: string) => void;
  nilaiKhusus: NilaiKhususPai[];
  onUpdateNilaiKhusus: (updated: NilaiKhususPai) => void;
  activeSubmissionIdToGrade?: string; // Preselected submission from dashboard
  onClearActiveSubmissionId: () => void;
  nilaiParalelList?: NilaiSemesterParalel[];
  onUpdateNilaiParalelList?: (newList: NilaiSemesterParalel[]) => void;
}

export default function RekapNilai({
  rekapNilai,
  onUpdateNilai,
  onBulkUpdateNilai,
  onDeleteNilai,
  students,
  classes,
  submissions,
  onGradeSubmission,
  nilaiKhusus,
  onUpdateNilaiKhusus,
  activeSubmissionIdToGrade,
  onClearActiveSubmissionId,
  nilaiParalelList = [],
  onUpdateNilaiParalelList = () => {}
}: RekapNilaiProps) {
  // Navigation mode tab ("paralel" or "lms")
  const [viewMode, setViewMode] = useState<"paralel" | "lms">("paralel");

  const [selectedClass, setSelectedClass] = useState("Semua");
  const [searchQuery, setSearchQuery] = useState("");

  // Helper to normalize and match class IDs flexibly (e.g. VII-A, Kelas 7 A, VII/A, 7A -> 7A)
  const normalizeClassId = (rawId?: string): string => {
    if (!rawId) return "";
    let cleaned = rawId
      .replace(/\u00A0/g, " ")
      .toUpperCase()
      .trim()
      .replace(/^(KELAS|ROMBEL|KLS)[\s:.\-/]+/i, "");
    cleaned = cleaned
      .replace(/\bVIII\b/g, "8")
      .replace(/^VIII(?=[\s\-._/:,A-Z0-9])/g, "8")
      .replace(/\bVII\b/g, "7")
      .replace(/^VII(?=[\s\-._/:,A-Z0-9])/g, "7")
      .replace(/\bIX\b/g, "9")
      .replace(/^IX(?=[\s\-._/:,A-Z0-9])/g, "9");
    return cleaned.replace(/[\s\-._/:,()]+/g, "");
  };

  const isClassMatch = (classA?: string, classB?: string): boolean => {
    if (!classA || !classB) return false;
    if (classA === "Semua" || classB === "Semua") return true;
    const a = classA.trim().toLowerCase();
    const b = classB.trim().toLowerCase();
    if (a === b) return true;
    const normA = normalizeClassId(classA);
    const normB = normalizeClassId(classB);
    return Boolean(normA && normB && normA === normB);
  };

  const normalizeNisnMatch = (raw?: string): string => {
    const trimmed = (raw || "").trim();
    if (!trimmed) return "";
    if (trimmed.toUpperCase().startsWith("UPL_")) return trimmed.toLowerCase();
    const digits = trimmed.replace(/[^0-9]/g, "");
    if (!digits) return trimmed.toLowerCase();
    const withoutLeadingZeros = digits.replace(/^0+/, "");
    return withoutLeadingZeros || "";
  };

  const normalizeNameKey = (raw?: string): string =>
    (raw || "")
      .replace(/\u00A0/g, " ")
      .toLowerCase()
      .replace(/[.,'`"()\-_/]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const compactAlphaNumName = (raw?: string): string =>
    (raw || "").toLowerCase().replace(/[^a-z0-9]/g, "");

  const getRekapIdentityKey = (r: { siswaNisn?: string; siswaNama?: string; kelasId?: string }): string => {
    const norm = normalizeNisnMatch(r.siswaNisn);
    if (norm) return norm;
    const nameKey = normalizeNameKey(r.siswaNama);
    const clsKey = normalizeClassId(r.kelasId);
    return nameKey ? `name:${clsKey}:${nameKey}` : "";
  };

  // Derived strictly ONLY from Data Kelas (classes)
  const availableClasses = useMemo(() => {
    const list: { id: string; nama: string; studentCount: number }[] = [];
    const addedKeys = new Set<string>();

    (classes || []).forEach((c) => {
      if (!c.id) return;
      const count = (students || []).filter((s) => isClassMatch(s.kelasId, c.id)).length;
      const item = {
        id: c.id,
        nama: c.nama || `Kelas ${c.id}`,
        studentCount: count,
      };
      if (!addedKeys.has(c.id.toLowerCase())) {
        addedKeys.add(c.id.toLowerCase());
        list.push(item);
      }
    });

    return list;
  }, [classes, students]);

  // Ensure selectedClass resets to 'Semua' if the currently selected class is deleted/removed from Data Kelas
  useEffect(() => {
    if (selectedClass !== "Semua") {
      const exists = (classes || []).some((c) => isClassMatch(c.id, selectedClass));
      if (!exists) {
        setSelectedClass("Semua");
      }
    }
  }, [classes, selectedClass]);

  // Editing state for Rekap Nilai Table
  const [editingStudentNisn, setEditingStudentNisn] = useState<string | null>(null);
  const [editedRecord, setEditedRecord] = useState<RekapNilaiTotal | null>(null);
  const [pendingDeleteRekap, setPendingDeleteRekap] = useState<RekapNilaiTotal | null>(null);
  const [mobileLmsCardView, setMobileLmsCardView] = useState<"cards" | "table">("cards");

  // LMS Grading state
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string>(activeSubmissionIdToGrade || "");
  const [lmsScore, setLmsScore] = useState<number>(85);
  const [lmsComment, setLmsComment] = useState<string>("");
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioPlaybackProgress, setAudioPlaybackProgress] = useState(30);

  // Print Mode State for LMS View
  const [isPrintLmsOpen, setIsPrintLmsOpen] = useState(false);

  // Upload Nilai Modal States
  const [isUploadRekapOpen, setIsUploadRekapOpen] = useState(false);
  const [uploadRekapTab, setUploadRekapTab] = useState<"file" | "paste">("file");
  const [uploadRekapRawText, setUploadRekapRawText] = useState("");
  const [uploadParsedRecords, setUploadParsedRecords] = useState<RekapNilaiTotal[]>([]);
  const [uploadRekapError, setUploadRekapError] = useState<string | null>(null);
  const [uploadRekapSkippedInfo, setUploadRekapSkippedInfo] = useState<string | null>(null);
  const [uploadTargetClass, setUploadTargetClass] = useState<string>("Semua");
  const lastRekapMatrixRef = React.useRef<unknown[][] | null>(null);
  const lastRekapSheetsRef = React.useRef<{ sheetName: string; matrix: unknown[][] }[] | null>(null);
  const [rekapToast, setRekapToast] = useState<string | null>(null);

  const showRekapToast = (msg: string) => {
    setRekapToast(msg);
    setTimeout(() => setRekapToast(null), 4000);
  };

  const cellToCleanString = (val: unknown): string => {
    if (val === undefined || val === null) return "";
    if (typeof val === "number") {
      if (!isFinite(val)) return "";
      if (Number.isInteger(val) && Math.abs(val) >= 1e9) {
        return val.toFixed(0);
      }
      return String(val);
    }
    return String(val)
      .replace(/^\uFEFF/, "")
      .replace(/\u00A0/g, " ")
      .trim();
  };

  const clampScore = (val: unknown, fallback = 0): number => {
    const raw = cellToCleanString(val).replace(/%$/, "").replace(",", ".").trim();
    if (!raw) return fallback;
    const num = Number(raw);
    if (isNaN(num)) return fallback;
    return Math.min(100, Math.max(0, Math.round(num)));
  };

  const cleanNisnCell = (raw: unknown): string => {
    let s = cellToCleanString(raw)
      .replace(/^="/, "")
      .replace(/^'/, "")
      .replace(/"$/, "")
      .trim();
    if (/^\d+(?:[.,]\d+)?[eE][+-]?\d+$/.test(s)) {
      const n = Number(s.replace(",", "."));
      if (isFinite(n)) s = Math.round(n).toFixed(0);
    }
    const digits = s.replace(/[^0-9]/g, "").trim();
    if (!digits || /^0+$/.test(digits)) return "";
    return digits;
  };

  const hasScoreInput = (val: unknown): boolean => {
    const s = cellToCleanString(val).replace(/%$/, "");
    if (!s || s === "-") return false;
    const num = Number(s.replace(",", "."));
    return !isNaN(num);
  };

  // True quote-aware RFC-4180 parser handling embedded newlines inside quoted cells
  const parseDelimitedTextToMatrix = (text: string): string[][] => {
    const cleanText = text.replace(/^\uFEFF/, "");
    if (!cleanText.trim()) return [];

    let inQ = false;
    let tabCount = 0;
    let semiCount = 0;
    let commaCount = 0;
    const scanLen = Math.min(cleanText.length, 4000);
    for (let i = 0; i < scanLen; i++) {
      const ch = cleanText[i];
      if (ch === '"') inQ = !inQ;
      else if (!inQ) {
        if (ch === "\t") tabCount++;
        else if (ch === ";") semiCount++;
        else if (ch === ",") commaCount++;
      }
    }

    const delimiter =
      tabCount >= semiCount && tabCount >= commaCount && tabCount > 0
        ? "\t"
        : semiCount >= commaCount && semiCount > 0
        ? ";"
        : ",";

    const matrix: string[][] = [];
    let row: string[] = [];
    let current = "";
    let insideQuotes = false;

    for (let i = 0; i < cleanText.length; i++) {
      const ch = cleanText[i];
      const next = cleanText[i + 1];

      if (ch === '"') {
        if (insideQuotes && next === '"') {
          current += '"';
          i++;
        } else {
          insideQuotes = !insideQuotes;
        }
      } else if (ch === delimiter && !insideQuotes) {
        row.push(current.trim());
        current = "";
      } else if ((ch === "\r" || ch === "\n") && !insideQuotes) {
        if (ch === "\r" && next === "\n") i++;
        row.push(current.trim());
        if (row.some((c) => c !== "")) {
          matrix.push(row);
        }
        row = [];
        current = "";
      } else {
        current += ch;
      }
    }

    if (current || row.length > 0) {
      row.push(current.trim());
      if (row.some((c) => c !== "")) {
        matrix.push(row);
      }
    }

    return matrix;
  };

  const sheetToMatrixWithMerges = (ws: XLSX.WorkSheet): unknown[][] => {
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "", raw: true });
    const merges = ws["!merges"] || [];
    merges.forEach((m) => {
      const anchorVal = matrix[m.s.r]?.[m.s.c];
      const anchorStr = cellToCleanString(anchorVal);
      if (!anchorStr) return;

      const isVerticalMerge = m.e.r > m.s.r;
      const isHeaderGroupHorizontalMerge =
        m.s.r <= 25 &&
        m.e.c > m.s.c &&
        /ulangan|uh|ph|tugas|sumatif|formatif|penilaian|nilai|pts|pas|hafalan|sholat|wudhu/i.test(anchorStr);

      if (isVerticalMerge || isHeaderGroupHorizontalMerge) {
        for (let r = m.s.r; r <= m.e.r; r++) {
          if (!matrix[r]) continue;
          for (let c = m.s.c; c <= m.e.c; c++) {
            if (r === m.s.r && c === m.s.c) continue;
            if (cellToCleanString(matrix[r][c]) === "") {
              matrix[r][c] = anchorVal;
            }
          }
        }
      }
    });
    return matrix;
  };

  type RekapColMap = {
    nisn: number;
    nama: number;
    kelas: number;
    kuis: number;
    tugas: number;
    diskusi: number;
    pts: number;
    pas: number;
    hafalan: number;
    sholat: number;
    wudhu: number;
    rerataFormatif: number;
    uhCols: number[];
    tCols: number[];
  };

  const createEmptyRekapColMap = (): RekapColMap => ({
    nisn: -1,
    nama: -1,
    kelas: -1,
    kuis: -1,
    tugas: -1,
    diskusi: -1,
    pts: -1,
    pas: -1,
    hafalan: -1,
    sholat: -1,
    wudhu: -1,
    rerataFormatif: -1,
    uhCols: Array(10).fill(-1),
    tCols: Array(5).fill(-1)
  });

  const isMetadataNamaLabel = (cell: string): boolean =>
    /nama\s*(sekolah|madrasah|instansi|lembaga|guru|pendidik|pengampu|kepala|wali|mapel|mata pelajaran|kabupaten|kota|provinsi)/i.test(
      cell
    );

  const stripHeaderDateSuffix = (raw: string): string =>
    raw
      .split(/[\r\n]+/)[0]
      .replace(/\([^)]*\)/g, " ")
      .replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const mapRekapColumnsFromRow = (lowerRow: string[], colMap: RekapColMap) => {
    lowerRow.forEach((cellRaw, idx) => {
      const cell = cellRaw.toLowerCase().trim();
      if (!cell || cell.length > 60) return;

      const cleanedTitle = stripHeaderDateSuffix(cell);
      const compact = cleanedTitle.replace(/[\s\-_.:()]/g, "");
      if (!compact) return;

      if (
        (cell.includes("nisn") ||
          /\bnis\b/.test(cleanedTitle) ||
          cleanedTitle.includes("no induk") ||
          cleanedTitle.includes("nomor induk")) &&
        colMap.nisn === -1
      ) {
        colMap.nisn = idx;
      } else if (
        !isMetadataNamaLabel(cleanedTitle) &&
        (cleanedTitle.includes("nama siswa") ||
          cleanedTitle.includes("nama peserta") ||
          cleanedTitle.includes("nama lengkap") ||
          cleanedTitle.includes("peserta didik") ||
          cleanedTitle === "nama" ||
          cleanedTitle === "siswa" ||
          cleanedTitle === "murid") &&
        colMap.nama === -1
      ) {
        colMap.nama = idx;
      } else if (
        (cleanedTitle === "kelas" ||
          cleanedTitle.includes("kelas") ||
          cleanedTitle.includes("rombel") ||
          cleanedTitle === "kls") &&
        !cleanedTitle.includes("wali kelas") &&
        colMap.kelas === -1
      ) {
        colMap.kelas = idx;
      } else if (
        /^(nilai)?(uh|ph|ulanganharian|ulangan|penilaianharian|formatif|tp|lm)0*([1-9]|10)$/.test(compact)
      ) {
        const uIdx = parseInt(compact.replace(/[^0-9]/g, ""), 10) - 1;
        if (uIdx >= 0 && uIdx < 10 && colMap.uhCols[uIdx] === -1) {
          colMap.uhCols[uIdx] = idx;
        }
      } else if (/^(nilai)?(t|tugas|tugasterstruktur|lkpd|pr|portofolio)0*([1-5])$/.test(compact)) {
        const tIdx = parseInt(compact.replace(/[^0-9]/g, ""), 10) - 1;
        if (tIdx >= 0 && tIdx < 5 && colMap.tCols[tIdx] === -1) {
          colMap.tCols[tIdx] = idx;
        }
      } else if (
        (cleanedTitle.includes("kuis") ||
          cleanedTitle.includes("quiz") ||
          compact === "nilaiformatif" ||
          compact === "nilaiuh" ||
          compact === "uh") &&
        colMap.kuis === -1
      ) {
        colMap.kuis = idx;
      } else if (
        (cleanedTitle.includes("tugas") ||
          cleanedTitle.includes("penugasan") ||
          compact === "lkpd") &&
        colMap.tugas === -1
      ) {
        colMap.tugas = idx;
      } else if (
        (compact === "rerataformatif" || compact === "reratauh" || compact === "ratauh") &&
        colMap.rerataFormatif === -1
      ) {
        colMap.rerataFormatif = idx;
      } else if (
        (cleanedTitle.includes("diskusi") ||
          cleanedTitle.includes("keaktifan") ||
          cleanedTitle.includes("observasi")) &&
        colMap.diskusi === -1
      ) {
        colMap.diskusi = idx;
      } else if (
        (compact === "pts" ||
          compact === "sts" ||
          compact === "uts" ||
          compact === "ats" ||
          compact === "nilaipts" ||
          compact === "nilaists" ||
          compact === "sumatifpts" ||
          cleanedTitle.includes("tengah semester")) &&
        colMap.pts === -1
      ) {
        colMap.pts = idx;
      } else if (
        (compact === "pas" ||
          compact === "sas" ||
          compact === "uas" ||
          compact === "aas" ||
          compact === "nilaipas" ||
          compact === "nilaisas" ||
          compact === "sumatifpas" ||
          cleanedTitle.includes("akhir semester")) &&
        colMap.pas === -1
      ) {
        colMap.pas = idx;
      } else if (
        (cleanedTitle.includes("hafalan") ||
          cleanedTitle.includes("juz") ||
          cleanedTitle.includes("tahfid") ||
          cleanedTitle.includes("setoran")) &&
        colMap.hafalan === -1
      ) {
        colMap.hafalan = idx;
      } else if ((cleanedTitle.includes("sholat") || cleanedTitle.includes("salat")) && colMap.sholat === -1) {
        colMap.sholat = idx;
      } else if (
        (cleanedTitle.includes("wudhu") || cleanedTitle.includes("wudu") || cleanedTitle.includes("thaharah")) &&
        colMap.wudhu === -1
      ) {
        colMap.wudhu = idx;
      }
    });
  };

  const countMappedRekapCols = (c: RekapColMap): number => {
    let score = 0;
    if (c.nisn >= 0) score++;
    if (c.nama >= 0) score++;
    if (c.kelas >= 0) score++;
    if (c.kuis >= 0) score++;
    if (c.tugas >= 0) score++;
    if (c.diskusi >= 0) score++;
    if (c.pts >= 0) score++;
    if (c.pas >= 0) score++;
    if (c.hafalan >= 0) score++;
    if (c.sholat >= 0) score++;
    if (c.wudhu >= 0) score++;
    if (c.rerataFormatif >= 0) score++;
    score += c.uhCols.filter((x) => x >= 0).length;
    score += c.tCols.filter((x) => x >= 0).length;
    return score;
  };

  const detectRekapHeaderAt = (rows: string[][], fromIdx: number, maxScan: number) => {
    let bestIdx = -1;
    let bestCols = createEmptyRekapColMap();
    let bestScore = 0;
    let bestStartRow = fromIdx;
    let bestHasIdentity = false;
    let bestHasScore = false;

    const limit = Math.min(rows.length, fromIdx + maxScan);
    for (let i = fromIdx; i < limit; i++) {
      const lowerRow = rows[i].map((c) => c.toLowerCase().trim());
      const candidateCols = createEmptyRekapColMap();
      mapRekapColumnsFromRow(lowerRow, candidateCols);

      let usedNextRow = false;
      if (i + 1 < rows.length) {
        const nextLower = rows[i + 1].map((c) => c.toLowerCase().trim());
        const nextHasNisnDigits =
          candidateCols.nisn >= 0 && cleanNisnCell(rows[i + 1][candidateCols.nisn]).length >= 4;

        let carriedGroup = "";
        const combinedSubRow = nextLower.map((subCell, colIdx) => {
          const parentCell = stripHeaderDateSuffix(lowerRow[colIdx] || "");
          if (/ulangan|uh\b|ph\b|penilaian harian|formatif/i.test(parentCell)) {
            carriedGroup = "uh";
          } else if (/tugas|lkpd|portofolio/i.test(parentCell)) {
            carriedGroup = "t";
          } else if (parentCell && !/sumatif|penilaian|nilai/i.test(parentCell)) {
            carriedGroup = "";
          }
          const bareNum = subCell.replace(/[\s.]/g, "");
          if (carriedGroup === "uh" && /^(?:[1-9]|10)$/.test(bareNum)) {
            return `uh ${bareNum}`;
          }
          if (carriedGroup === "t" && /^[1-5]$/.test(bareNum)) {
            return `t ${bareNum}`;
          }
          return subCell;
        });

        const isNextSubHeader =
          !nextHasNisnDigits &&
          combinedSubRow.some((c) => {
            const compact = stripHeaderDateSuffix(c).replace(/[\s\-_.:()]/g, "");
            return (
              c.includes("kuis") ||
              c.includes("tugas") ||
              compact === "pts" ||
              compact === "sts" ||
              compact === "pas" ||
              compact === "sas" ||
              /^(uh|ph|formatif|sumatif|tp|lm)0*([1-9]|10)$/.test(compact) ||
              /^(t|tugas|lkpd|pr)0*([1-5])$/.test(compact)
            );
          });
        if (isNextSubHeader) {
          mapRekapColumnsFromRow(combinedSubRow, candidateCols);
          usedNextRow = true;
        }
      }

      const colScore = countMappedRekapCols(candidateCols);
      const hasIdentityCol = candidateCols.nisn >= 0 || candidateCols.nama >= 0;
      const hasScoreCol =
        candidateCols.kuis >= 0 ||
        candidateCols.tugas >= 0 ||
        candidateCols.diskusi >= 0 ||
        candidateCols.pts >= 0 ||
        candidateCols.pas >= 0 ||
        candidateCols.hafalan >= 0 ||
        candidateCols.sholat >= 0 ||
        candidateCols.wudhu >= 0 ||
        candidateCols.rerataFormatif >= 0 ||
        candidateCols.uhCols.some((x) => x >= 0) ||
        candidateCols.tCols.some((x) => x >= 0);

      if (colScore >= 2 && (hasIdentityCol || hasScoreCol) && colScore > bestScore) {
        bestScore = colScore;
        bestIdx = i;
        bestCols = candidateCols;
        bestStartRow = usedNextRow ? i + 2 : i + 1;
        bestHasIdentity = hasIdentityCol;
        bestHasScore = hasScoreCol;
        if (hasIdentityCol && hasScoreCol && colScore >= 4) {
          break;
        }
      }
    }

    return {
      headerIdx: bestIdx,
      colMap: bestCols,
      startRow: bestStartRow,
      score: bestScore,
      hasIdentityCol: bestHasIdentity,
      hasScoreCol: bestHasScore
    };
  };

  const extractBannerClassHint = (cols: string[]): string => {
    const nonEmpty = cols.map((c) => c.trim()).filter(Boolean);
    if (nonEmpty.length === 0 || nonEmpty.length > 3) return "";
    const joined = nonEmpty.join(" ");
    const match = joined.match(/(?:KELOMPOK\s+ROMBEL\s+KELAS|ROMBEL|KELAS)\s*[:\-]?\s*([A-Z0-9VIIX\-.\s/]{2,12})/i);
    if (!match) return "";
    const candidate = match[1].trim();
    return availableClasses.find((c) => isClassMatch(c.id, candidate))?.id || "";
  };

  const findMatchingStudentRecord = (
    rawNisnKey: string,
    rawNama: string,
    hintClass: string
  ): Siswa | undefined => {
    if (rawNisnKey) {
      const nisnMatches = students.filter((s) => normalizeNisnMatch(s.nisn) === rawNisnKey);
      if (nisnMatches.length === 1) return nisnMatches[0];
      if (nisnMatches.length > 1) {
        return (
          (hintClass ? nisnMatches.find((s) => isClassMatch(s.kelasId, hintClass)) : undefined) ||
          nisnMatches[0]
        );
      }
    }

    const normName = normalizeNameKey(rawNama);
    if (normName) {
      if (hintClass) {
        const classMatch = students.find(
          (s) => isClassMatch(s.kelasId, hintClass) && normalizeNameKey(s.nama) === normName
        );
        if (classMatch) return classMatch;
      }
      const globalMatches = students.filter((s) => normalizeNameKey(s.nama) === normName);
      if (globalMatches.length === 1) return globalMatches[0];
      if (globalMatches.length > 1 && !hintClass) return globalMatches[0];

      if (hintClass) {
        const compactTarget = compactAlphaNumName(rawNama);
        if (compactTarget.length >= 4) {
          const compactMatches = students.filter(
            (s) => isClassMatch(s.kelasId, hintClass) && compactAlphaNumName(s.nama) === compactTarget
          );
          if (compactMatches.length === 1) return compactMatches[0];
        }
      }
    }
    return undefined;
  };

  const parseRekapSheetList = (
    sheets: { sheetName: string; matrix: unknown[][] }[],
    targetClassOverride?: string
  ) => {
    lastRekapSheetsRef.current = sheets;
    if (sheets.length > 0) lastRekapMatrixRef.current = sheets[0].matrix;

    const effectiveTarget = targetClassOverride ?? uploadTargetClass;
    const parsedMap = new Map<string, RekapNilaiTotal>();
    const skippedClasses = new Set<string>();
    let totalRawRowsDetected = 0;

    sheets.forEach(({ sheetName, matrix }) => {
      const rows = matrix
        .map((r) => (Array.isArray(r) ? r.map((c) => cellToCleanString(c)) : []))
        .filter((r) => r.some((c) => c !== ""));

      if (rows.length === 0) return;

      const sheetMatchedClass =
        availableClasses.find((c) => isClassMatch(c.id, sheetName))?.id || "";

      const detected = detectRekapHeaderAt(rows, 0, 25);
      let headerIdx = detected.headerIdx;
      let colMap = detected.colMap;
      let startRow = headerIdx >= 0 ? detected.startRow : 0;
      let currentSectionClass = "";

      for (let i = 0; i < startRow; i++) {
        const hint = extractBannerClassHint(rows[i]);
        if (hint) currentSectionClass = hint;
      }

      for (let i = startRow; i < rows.length; i++) {
        const cols = rows[i];

        const bannerHint = extractBannerClassHint(cols);
        if (bannerHint) {
          currentSectionClass = bannerHint;
          continue;
        }

        // Re-detect mid-sheet section headers (e.g. Master Semua Kelas multi-table sheets)
        const midCheck = detectRekapHeaderAt(rows, i, 1);
        if (midCheck.headerIdx === i && midCheck.score >= 3 && midCheck.hasIdentityCol && midCheck.hasScoreCol) {
          headerIdx = i;
          colMap = midCheck.colMap;
          if (midCheck.startRow > i + 1) i++;
          continue;
        }

        const joinedLower = cols.join(" ").toLowerCase().trim();
        if (
          joinedLower.includes("rata-rata") ||
          joinedLower.includes("nilai tertinggi") ||
          joinedLower.includes("nilai terendah") ||
          joinedLower.includes("=== kelompok") ||
          /^(mengetahui|kepala upt|guru mata pelajaran|nip\.)/i.test(joinedLower) ||
          joinedLower.includes("kepala upt smpn") ||
          joinedLower.includes("rekapitulasi penilaian") ||
          joinedLower.includes("kkm acuan")
        ) {
          continue;
        }

        let rawNisn = "";
        let rawNama = "";
        let rawKelas = "";
        let noColOffset = 0;

        if (headerIdx >= 0) {
          rawNisn = colMap.nisn >= 0 ? cleanNisnCell(cols[colMap.nisn]) : "";
          rawNama = colMap.nama >= 0 ? (cols[colMap.nama] || "").trim() : "";
          rawKelas = colMap.kelas >= 0 ? (cols[colMap.kelas] || "").trim() : "";
        } else {
          const firstTrimmed = (cols[0] || "").trim();
          const looksLikeRowNum = /^\d{1,3}\.?$/.test(firstTrimmed);
          const col1LooksNisnOrEmpty = !cols[1] || cleanNisnCell(cols[1]).length >= 4 || /^\d+$/.test(cols[1].trim());
          const col2HasLetters = /[a-zA-Z]{2,}/.test(cols[2] || "");
          const hasNoCol = cols.length >= 6 && looksLikeRowNum && (col1LooksNisnOrEmpty || col2HasLetters);
          noColOffset = hasNoCol ? 1 : 0;
          rawNisn = cleanNisnCell(cols[noColOffset]);
          rawNama = (cols[noColOffset + 1] || "").trim();
          rawKelas = (cols[noColOffset + 2] || "").trim();
        }

        if (!rawNisn && !rawNama) continue;
        if (
          /^(no|nomor|nisn|nis|jumlah|total|rata-rata)$/i.test(rawNama) ||
          /^(nama|nama siswa|peserta didik|nama lengkap)$/i.test(rawNama) ||
          /^(nisn|nis|no)$/i.test(rawNisn)
        ) {
          continue;
        }

        totalRawRowsDetected++;

        const rawNisnKey = normalizeNisnMatch(rawNisn);
        const hintClass =
          rawKelas ||
          currentSectionClass ||
          sheetMatchedClass ||
          (effectiveTarget && effectiveTarget !== "Semua" ? effectiveTarget : "");

        const matchedStudent = findMatchingStudentRecord(rawNisnKey, rawNama, hintClass);

        const fallbackClass =
          effectiveTarget && effectiveTarget !== "Semua"
            ? effectiveTarget
            : currentSectionClass ||
              sheetMatchedClass ||
              (selectedClass !== "Semua" ? selectedClass : classes[0]?.id || "VII-A");

        const rawOrResolvedClass =
          rawKelas ||
          currentSectionClass ||
          sheetMatchedClass ||
          (effectiveTarget && effectiveTarget !== "Semua" ? effectiveTarget : matchedStudent?.kelasId) ||
          fallbackClass;
        const canonicalClass =
          availableClasses.find((c) => isClassMatch(c.id, rawOrResolvedClass))?.id || rawOrResolvedClass;

        if (
          effectiveTarget &&
          effectiveTarget !== "Semua" &&
          !isClassMatch(canonicalClass, effectiveTarget)
        ) {
          skippedClasses.add(canonicalClass);
          continue;
        }

        const finalKelas = canonicalClass;
        const finalNama = matchedStudent?.nama || rawNama || `Siswa ${rawNisn}`;
        const synthSlug = `${normalizeClassId(finalKelas)}_${compactAlphaNumName(finalNama)}`;
        const finalNisn = matchedStudent?.nisn || rawNisn || `UPL_${synthSlug}`;
        const finalNisnKey = getRekapIdentityKey({ siswaNisn: finalNisn, siswaNama: finalNama, kelasId: finalKelas }) || finalNisn;
        const rawNameKey = normalizeNameKey(rawNama);

        const existingRekap = rekapNilai.find(
          (r) =>
            getRekapIdentityKey(r) === finalNisnKey ||
            (rawNameKey !== "" &&
              normalizeNameKey(r.siswaNama) === rawNameKey &&
              isClassMatch(r.kelasId, finalKelas))
        );

        let kuis = existingRekap?.formatifKuis ?? 0;
        let tugas = existingRekap?.formatifTugas ?? 0;
        let diskusi = existingRekap?.formatifDiskusi ?? 0;
        let pts = existingRekap?.sumatifPts ?? 0;
        let pas = existingRekap?.sumatifPas ?? 0;
        let hafalan = existingRekap?.hafalanJuzAmmaScore ?? 0;
        let sholat = existingRekap?.praktikSholat ?? 0;
        let wudhu = existingRekap?.praktikWudhu ?? 0;

        if (headerIdx >= 0) {
          if (colMap.kuis >= 0 && hasScoreInput(cols[colMap.kuis])) {
            kuis = clampScore(cols[colMap.kuis], kuis);
          } else {
            const filledUh = colMap.uhCols
              .filter((cIdx) => cIdx >= 0 && hasScoreInput(cols[cIdx]))
              .map((cIdx) => clampScore(cols[cIdx], 0));
            const nonZeroUh = filledUh.filter((v) => v > 0);
            if (nonZeroUh.length > 0) {
              kuis = Math.round(nonZeroUh.reduce((a, b) => a + b, 0) / nonZeroUh.length);
            } else if (filledUh.length > 0) {
              kuis = 0;
            } else if (colMap.rerataFormatif >= 0 && hasScoreInput(cols[colMap.rerataFormatif])) {
              kuis = clampScore(cols[colMap.rerataFormatif], kuis);
            }
          }

          if (colMap.tugas >= 0 && hasScoreInput(cols[colMap.tugas])) {
            tugas = clampScore(cols[colMap.tugas], tugas);
          } else {
            const filledT = colMap.tCols
              .filter((cIdx) => cIdx >= 0 && hasScoreInput(cols[cIdx]))
              .map((cIdx) => clampScore(cols[cIdx], 0));
            const nonZeroT = filledT.filter((v) => v > 0);
            if (nonZeroT.length > 0) {
              tugas = Math.round(nonZeroT.reduce((a, b) => a + b, 0) / nonZeroT.length);
            } else if (filledT.length > 0) {
              tugas = 0;
            }
          }

          if (colMap.diskusi >= 0 && hasScoreInput(cols[colMap.diskusi])) diskusi = clampScore(cols[colMap.diskusi], diskusi);
          if (colMap.pts >= 0 && hasScoreInput(cols[colMap.pts])) pts = clampScore(cols[colMap.pts], pts);
          if (colMap.pas >= 0 && hasScoreInput(cols[colMap.pas])) pas = clampScore(cols[colMap.pas], pas);
          if (colMap.hafalan >= 0 && hasScoreInput(cols[colMap.hafalan])) hafalan = clampScore(cols[colMap.hafalan], hafalan);
          if (colMap.sholat >= 0 && hasScoreInput(cols[colMap.sholat])) sholat = clampScore(cols[colMap.sholat], sholat);
          if (colMap.wudhu >= 0 && hasScoreInput(cols[colMap.wudhu])) wudhu = clampScore(cols[colMap.wudhu], wudhu);
        } else {
          if (hasScoreInput(cols[noColOffset + 3])) kuis = clampScore(cols[noColOffset + 3], kuis);
          if (hasScoreInput(cols[noColOffset + 4])) tugas = clampScore(cols[noColOffset + 4], tugas);
          if (hasScoreInput(cols[noColOffset + 5])) diskusi = clampScore(cols[noColOffset + 5], diskusi);
          if (hasScoreInput(cols[noColOffset + 6])) pts = clampScore(cols[noColOffset + 6], pts);
          if (hasScoreInput(cols[noColOffset + 7])) pas = clampScore(cols[noColOffset + 7], pas);
          if (hasScoreInput(cols[noColOffset + 8])) hafalan = clampScore(cols[noColOffset + 8], hafalan);
          if (hasScoreInput(cols[noColOffset + 9])) sholat = clampScore(cols[noColOffset + 9], sholat);
          if (hasScoreInput(cols[noColOffset + 10])) wudhu = clampScore(cols[noColOffset + 10], wudhu);
        }

        parsedMap.set(finalNisnKey, {
          siswaNisn: finalNisn,
          siswaNama: finalNama,
          kelasId: finalKelas,
          formatifKuis: kuis,
          formatifTugas: tugas,
          formatifDiskusi: diskusi,
          sumatifPts: pts,
          sumatifPas: pas,
          hafalanJuzAmmaScore: hafalan,
          praktikSholat: sholat,
          praktikWudhu: wudhu
        });
      }
    });

    const parsed = Array.from(parsedMap.values());
    if (parsed.length === 0) {
      setUploadRekapSkippedInfo(null);
      if (effectiveTarget && effectiveTarget !== "Semua" && skippedClasses.size > 0) {
        setUploadRekapError(
          `Ditemukan ${totalRawRowsDetected} baris nilai untuk kelas ${Array.from(skippedClasses).join(", ")}, tidak sesuai filter Kelas ${effectiveTarget}.`
        );
      } else {
        setUploadRekapError(
          effectiveTarget && effectiveTarget !== "Semua"
            ? `Tidak ditemukan baris nilai siswa untuk Kelas ${effectiveTarget}. Pilih "Semua Kelas" atau periksa kolom Kelas pada berkas.`
            : "Tidak ditemukan baris nilai siswa yang valid. Gunakan template Excel/CSV yang tersedia."
        );
      }
      setUploadParsedRecords([]);
      return;
    }

    if (effectiveTarget && effectiveTarget !== "Semua" && skippedClasses.size > 0) {
      setUploadRekapSkippedInfo(
        `Rombel lain (${Array.from(skippedClasses).join(", ")}) tidak dimuat karena filter target Kelas ${effectiveTarget}.`
      );
    } else {
      setUploadRekapSkippedInfo(null);
    }
    setUploadRekapError(null);
    setUploadParsedRecords(parsed);
  };

  const parseRekapMatrixRows = (matrix: unknown[][], targetClassOverride?: string) => {
    parseRekapSheetList([{ sheetName: "", matrix }], targetClassOverride);
  };

  const parseRekapTextData = (text: string, targetClassOverride?: string) => {
    const matrix = parseDelimitedTextToMatrix(text);
    parseRekapSheetList([{ sheetName: "", matrix }], targetClassOverride);
  };

  const handleUploadRekapFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const reader = new FileReader();

    if (
      lowerName.endsWith(".xlsx") ||
      lowerName.endsWith(".xls") ||
      lowerName.endsWith(".xlsm") ||
      lowerName.endsWith(".xlsb") ||
      lowerName.endsWith(".ods")
    ) {
      reader.onload = (ev) => {
        try {
          const data = new Uint8Array(ev.target?.result as ArrayBuffer);
          const wb = XLSX.read(data, { type: "array" });
          const sheets = wb.SheetNames.map((name) => ({
            sheetName: name,
            matrix: sheetToMatrixWithMerges(wb.Sheets[name])
          })).filter((s) => s.matrix.length > 0);
          const totalRows = sheets.reduce((sum, s) => sum + s.matrix.length, 0);
          setUploadRekapRawText(`File Excel: ${file.name} (${sheets.length} sheet, ${totalRows} baris)`);
          parseRekapSheetList(sheets);
        } catch {
          setUploadRekapError("Gagal membaca file Excel. Pastikan format .xlsx/.xls/.ods valid dan tidak terproteksi.");
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      reader.onload = (ev) => {
        const content = (ev.target?.result as string) || "";
        setUploadRekapRawText(content);
        parseRekapTextData(content);
      };
      reader.readAsText(file);
    }
    e.target.value = "";
  };

  const getTemplateRekapSourceRows = () => {
    const targetCls = uploadTargetClass !== "Semua" ? uploadTargetClass : selectedClass;
    const basePool = mergedRecords.length > 0 ? mergedRecords : filteredRecords;
    const scoped =
      targetCls === "Semua"
        ? basePool
        : basePool.filter((r) => isClassMatch(r.kelasId, targetCls));
    return scoped.slice(0, 50);
  };

  const handleDownloadTemplateRekapXls = () => {
    const targetCls = uploadTargetClass !== "Semua" ? uploadTargetClass : selectedClass;
    const sourceRows = getTemplateRekapSourceRows();
    const rows = sourceRows.length > 0
      ? sourceRows.map((r) => ({
          NISN: r.siswaNisn,
          "Nama Siswa": r.siswaNama,
          Kelas: r.kelasId,
          "Formatif Kuis": r.formatifKuis,
          "Formatif Tugas": r.formatifTugas,
          "Formatif Diskusi": r.formatifDiskusi,
          "Sumatif PTS": r.sumatifPts,
          "Sumatif PAS": r.sumatifPas,
          "Hafalan Juz Amma": r.hafalanJuzAmmaScore,
          "Praktik Sholat": r.praktikSholat,
          "Praktik Wudhu": r.praktikWudhu
        }))
      : [
          {
            NISN: "0098765431",
            "Nama Siswa": "Ahmad Fauzi",
            Kelas: targetCls === "Semua" ? classes[0]?.id || "VII-A" : targetCls,
            "Formatif Kuis": 85,
            "Formatif Tugas": 88,
            "Formatif Diskusi": 84,
            "Sumatif PTS": 82,
            "Sumatif PAS": 86,
            "Hafalan Juz Amma": 90,
            "Praktik Sholat": 88,
            "Praktik Wudhu": 89
          }
        ];

    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [
      { wch: 15 },
      { wch: 26 },
      { wch: 10 },
      { wch: 14 },
      { wch: 14 },
      { wch: 15 },
      { wch: 13 },
      { wch: 13 },
      { wch: 17 },
      { wch: 15 },
      { wch: 15 }
    ];
    const range = XLSX.utils.decode_range(ws["!ref"] || "A1:K2");
    for (let R = range.s.r + 1; R <= range.e.r; ++R) {
      const addr = XLSX.utils.encode_cell({ r: R, c: 0 });
      if (ws[addr]) ws[addr].t = "s";
    }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template_Rekap_Nilai");
    XLSX.writeFile(wb, `Template_Upload_Rekap_Nilai_${targetCls}.xlsx`);
    showRekapToast(`Template Excel Kelas ${targetCls} berhasil diunduh!`);
  };

  const handleDownloadTemplateRekapCsv = () => {
    const targetCls = uploadTargetClass !== "Semua" ? uploadTargetClass : selectedClass;
    const header = "NISN,Nama Siswa,Kelas,Formatif Kuis,Formatif Tugas,Formatif Diskusi,Sumatif PTS,Sumatif PAS,Hafalan Juz Amma,Praktik Sholat,Praktik Wudhu\n";
    const sourceRows = getTemplateRekapSourceRows();
    const body = sourceRows.length > 0
      ? sourceRows
          .map(
            (r) =>
              `="${r.siswaNisn}",${r.siswaNama},${r.kelasId},${r.formatifKuis},${r.formatifTugas},${r.formatifDiskusi},${r.sumatifPts},${r.sumatifPas},${r.hafalanJuzAmmaScore},${r.praktikSholat},${r.praktikWudhu}`
          )
          .join("\n")
      : `="0098765431",Ahmad Fauzi,${targetCls === "Semua" ? classes[0]?.id || "VII-A" : targetCls},85,88,84,82,86,90,88,89`;
    const blob = new Blob(["\uFEFF" + header + body], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Template_Upload_Rekap_Nilai_${targetCls}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showRekapToast(`Template CSV Kelas ${targetCls} berhasil diunduh!`);
  };

  const handleConfirmUploadRekap = () => {
    if (uploadParsedRecords.length === 0) return;
    if (onBulkUpdateNilai) {
      onBulkUpdateNilai(uploadParsedRecords);
    } else {
      uploadParsedRecords.forEach((rec) => onUpdateNilai(rec));
    }
    const count = uploadParsedRecords.length;
    const distinctClasses = new Set(uploadParsedRecords.map((r) => normalizeClassId(r.kelasId)));
    if (uploadTargetClass && uploadTargetClass !== "Semua") {
      setSelectedClass(uploadTargetClass);
    } else if (
      distinctClasses.size > 1 ||
      (selectedClass !== "Semua" &&
        !uploadParsedRecords.some((r) => isClassMatch(r.kelasId, selectedClass)))
    ) {
      setSelectedClass("Semua");
    }
    setIsUploadRekapOpen(false);
    setUploadRekapRawText("");
    setUploadParsedRecords([]);
    setUploadRekapError(null);
    setUploadRekapSkippedInfo(null);
    lastRekapMatrixRef.current = null;
    lastRekapSheetsRef.current = null;
    showRekapToast(`Berhasil mengunggah dan menyimpan ${count} data rekap nilai siswa secara permanen!`);
  };
  const [printTanggalCetakLms, setPrintTanggalCetakLms] = useState<string>(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  });

  const formatDateIndoFull = (dateStr?: string) => {
    if (!dateStr) return "-";
    try {
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        return d.toLocaleDateString("id-ID", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        });
      }
      const d = new Date(dateStr);
      return d.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  const formatDateIndoDateOnly = (dateStr?: string) => {
    if (!dateStr) return "-";
    try {
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        return d.toLocaleDateString("id-ID", {
          day: "numeric",
          month: "long",
          year: "numeric",
        });
      }
      const d = new Date(dateStr);
      return d.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  // Merge students list with rekapNilai records strictly filtered to registered classes in Data Kelas
  const classStudents = useMemo(() => {
    const validClassIds = (classes || []).map((c) => c.id);
    const validStudents = (students || []).filter((st) =>
      validClassIds.some((cId) => isClassMatch(st.kelasId, cId))
    );

    if (selectedClass === "Semua") {
      return validStudents;
    }
    return validStudents.filter(
      (st) => st.kelasId === selectedClass || isClassMatch(st.kelasId, selectedClass)
    );
  }, [students, selectedClass, classes]);

  const mergedRecords: RekapNilaiTotal[] = useMemo(() => {
    const seenKeys = new Set<string>();
    const list: RekapNilaiTotal[] = [];

    classStudents.forEach((st) => {
      const idKey = getRekapIdentityKey({ siswaNisn: st.nisn, siswaNama: st.nama, kelasId: st.kelasId });
      const existing = rekapNilai.find(
        (r) =>
          (idKey && getRekapIdentityKey(r) === idKey) ||
          (normalizeNameKey(r.siswaNama) !== "" &&
            normalizeNameKey(r.siswaNama) === normalizeNameKey(st.nama) &&
            isClassMatch(r.kelasId, st.kelasId))
      );
      if (idKey) seenKeys.add(idKey);
      if (existing) {
        const existingKey = getRekapIdentityKey(existing);
        if (existingKey) seenKeys.add(existingKey);
        list.push({
          ...existing,
          siswaNisn: st.nisn,
          siswaNama: st.nama,
          kelasId: st.kelasId,
        });
      } else {
        list.push({
          siswaNisn: st.nisn,
          siswaNama: st.nama,
          kelasId: st.kelasId,
          formatifKuis: 80,
          formatifTugas: 80,
          formatifDiskusi: 80,
          sumatifPts: 80,
          sumatifPas: 80,
          hafalanJuzAmmaScore: 80,
          praktikSholat: 80,
          praktikWudhu: 80,
        });
      }
    });

    // Include ALL uploaded rekap records whose identity isn't in classStudents yet
    rekapNilai.forEach((r) => {
      const idKey = getRekapIdentityKey(r);
      if (!idKey || seenKeys.has(idKey)) return;
      const classMatchesFilter =
        selectedClass === "Semua" ? true : isClassMatch(r.kelasId, selectedClass);
      if (classMatchesFilter) {
        seenKeys.add(idKey);
        list.push(r);
      }
    });

    return list;
  }, [classStudents, rekapNilai, classes, selectedClass]);

  // Ensure any students missing from rekapNilai are automatically registered and saved in one batch
  useEffect(() => {
    if (!students || students.length === 0) return;
    const existingKeys = new Set(
      rekapNilai.map((r) => getRekapIdentityKey(r)).filter(Boolean)
    );
    const missingRecords: RekapNilaiTotal[] = [];
    students.forEach((st, idx) => {
      const idKey = getRekapIdentityKey({ siswaNisn: st.nisn, siswaNama: st.nama, kelasId: st.kelasId });
      if (!idKey || existingKeys.has(idKey)) return;
      existingKeys.add(idKey);
      const baseScore = 78 + ((idx * 3) % 15);
      missingRecords.push({
        siswaNisn: st.nisn,
        siswaNama: st.nama,
        kelasId: st.kelasId,
        formatifKuis: Math.min(95, baseScore + (idx % 4)),
        formatifTugas: Math.min(96, baseScore + 2),
        formatifDiskusi: Math.min(98, baseScore + 4),
        sumatifPts: Math.min(94, baseScore),
        sumatifPas: Math.min(95, baseScore + 3),
        hafalanJuzAmmaScore: Math.min(98, baseScore + 5),
        praktikSholat: Math.min(97, baseScore + 6),
        praktikWudhu: Math.min(96, baseScore + 4)
      });
    });

    if (missingRecords.length > 0) {
      if (onBulkUpdateNilai) {
        onBulkUpdateNilai(missingRecords);
      } else {
        missingRecords.forEach((rec) => onUpdateNilai(rec));
      }
    }
  }, [students, rekapNilai]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return mergedRecords
      .filter((rec) => {
        if (!q) return true;
        return (
          rec.siswaNama.toLowerCase().includes(q) ||
          rec.siswaNisn.toLowerCase().includes(q) ||
          (rec.kelasId && rec.kelasId.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.siswaNama.localeCompare(b.siswaNama, "id", { sensitivity: "base" }));
  }, [mergedRecords, searchQuery]);

  // Filter submissions for the active class that are still UNGRADED
  const pendingSubmissions = submissions.filter(
    (sub) => sub.nilai === undefined || sub.nilai === null
  );

  const selectedSubObj = submissions.find((s) => s.id === selectedSubmissionId);

  // Auto-fill existing score and comment when selecting a submission
  useEffect(() => {
    if (selectedSubObj) {
      if (selectedSubObj.nilai !== undefined && selectedSubObj.nilai !== null) {
        setLmsScore(selectedSubObj.nilai);
      } else {
        setLmsScore(85);
      }
      setLmsComment(selectedSubObj.komentarGuru || "");
    }
  }, [selectedSubmissionId, selectedSubObj?.id, selectedSubObj?.nilai]);

  const handleEditClick = (rec: RekapNilaiTotal) => {
    setEditingStudentNisn(rec.siswaNisn);
    setEditedRecord({ ...rec });
  };

  const handleSaveClick = () => {
    if (editedRecord) {
      const normalized: RekapNilaiTotal = {
        ...editedRecord,
        formatifKuis: clampScore(editedRecord.formatifKuis),
        formatifTugas: clampScore(editedRecord.formatifTugas),
        formatifDiskusi: clampScore(editedRecord.formatifDiskusi),
        sumatifPts: clampScore(editedRecord.sumatifPts),
        sumatifPas: clampScore(editedRecord.sumatifPas),
        hafalanJuzAmmaScore: clampScore(editedRecord.hafalanJuzAmmaScore),
        praktikSholat: clampScore(editedRecord.praktikSholat),
        praktikWudhu: clampScore(editedRecord.praktikWudhu)
      };
      onUpdateNilai(normalized);
      showRekapToast(`Nilai ${normalized.siswaNama} berhasil disimpan dan disinkronkan!`);
      setEditingStudentNisn(null);
      setEditedRecord(null);
    }
  };

  const handleCancelEdit = () => {
    setEditingStudentNisn(null);
    setEditedRecord(null);
  };

  const executeConfirmDeleteRekap = () => {
    if (!pendingDeleteRekap) return;
    const rec = pendingDeleteRekap;
    if (onDeleteNilai) {
      onDeleteNilai(rec.siswaNisn);
    } else {
      const cleared: RekapNilaiTotal = {
        ...rec,
        formatifKuis: 0,
        formatifTugas: 0,
        formatifDiskusi: 0,
        sumatifPts: 0,
        sumatifPas: 0,
        hafalanJuzAmmaScore: 0,
        praktikSholat: 0,
        praktikWudhu: 0
      };
      onUpdateNilai(cleared);
    }
    showRekapToast(`Nilai ${rec.siswaNama} berhasil direset ke 0.`);
    setPendingDeleteRekap(null);
  };

  const handleDeleteNilaiClick = (rec: RekapNilaiTotal) => {
    setPendingDeleteRekap(rec);
  };

  const handleGradeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubmissionId) return;
    const clampedScore = clampScore(lmsScore, 85);
    onGradeSubmission(selectedSubmissionId, clampedScore, lmsComment);

    const targetSub = submissions.find((s) => s.id === selectedSubmissionId);
    if (targetSub) {
      const targetNisn = (targetSub.siswaNisn || "").trim();
      const studentObj = students.find((st) => (st.nisn || "").trim() === targetNisn);
      showRekapToast(
        `Nilai ${clampedScore} untuk ${studentObj?.nama || targetSub.siswaNama} tersimpan dan tersinkronisasi ke Rekap Nilai!`
      );
    } else {
      showRekapToast("Tugas berhasil dinilai dan tersinkronisasi ke Rekap Nilai!");
    }

    setSelectedSubmissionId("");
    setLmsScore(85);
    setLmsComment("");
    onClearActiveSubmissionId();
  };

  const handleAudioPlayToggle = () => {
    setIsPlayingAudio(!isPlayingAudio);
    if (!isPlayingAudio) {
      const interval = setInterval(() => {
        setAudioPlaybackProgress((prev) => {
          if (prev >= 100) {
            clearInterval(interval);
            setIsPlayingAudio(false);
            return 100;
          }
          return prev + 5;
        });
      }, 300);
    }
  };

  // Automated Excel format exporter
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const dateStr = new Date().toISOString().slice(0, 10);
    const todayFormatted = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    const cleanSheetTab = (tabName: string) =>
      tabName.replace(/[\\/?*[\]:]/g, "-").trim().slice(0, 30);

    const headers = REKAP_PAI_HEADERS;

    const allUnified = getUnifiedRekapNilaiList(rekapNilai, students);
    const validClassIds = (classes || []).map((c) => c.id);
    const unifiedList = allUnified.filter(
      (r) =>
        validClassIds.length === 0 ||
        validClassIds.some((cId) => isClassMatch(r.kelasId, cId)) ||
        (r.siswaNisn || "").toUpperCase().startsWith("UPL_")
    );
    const extraClassesFromUpload = unifiedList
      .map((r) => (r.kelasId || "").trim())
      .filter((cId) => cId && !validClassIds.some((vc) => isClassMatch(vc, cId)));
    const candidateClasses = Array.from(new Set([...validClassIds, ...extraClassesFromUpload]));
    const inputtedClasses = candidateClasses
      .filter((cId) => unifiedList.some((r) => isClassMatch(r.kelasId, cId)))
      .sort();

    if (selectedClass === "Semua") {
      // Tab 1: Master Sheet (Grouped by each inputted class)
      const masterRows: (string | number)[][] = [
        ["BUKU REKAPITULASI NILAI PENDIDIKAN AGAMA ISLAM & BUDI PEKERTI (SEMUA KELAS) - UPT SMPN 2 REBANG TANGKAS"],
        [`Tahun Ajaran 2025/2026 • KKTP Acuan: 75 • Total: ${unifiedList.length} Siswa (${inputtedClasses.length} Rombel Terdata) • Tanggal Ekspor: ${todayFormatted}`],
        []
      ];

      inputtedClasses.forEach((cId) => {
        const classRekap = unifiedList
          .filter((r) => isClassMatch(r.kelasId, cId))
          .sort((a, b) => a.siswaNama.localeCompare(b.siswaNama, "id", { sensitivity: "base" }));
        if (classRekap.length === 0) return;

        const wali = classes.find((c) => isClassMatch(c.id, cId))?.waliKelasNama || "-";
        masterRows.push([`=== KELOMPOK ROMBEL KELAS ${cId} (Wali Kelas: ${wali} • Total: ${classRekap.length} Siswa) ===`]);
        masterRows.push(headers);

        classRekap.forEach((r, idx) => masterRows.push(formatRekapRow(r, idx)));
        masterRows.push(formatRekapSummaryRow(classRekap, cId));
        masterRows.push([]);
      });

      if (unifiedList.length > 0) {
        masterRows.push(formatRekapSummaryRow(unifiedList, "Semua Kelas"));
      }

      masterRows.push([]);
      masterRows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "Mengetahui,", "", "Guru Mata Pelajaran PAI,"]);
      masterRows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "Kepala UPT SMPN 2 Rebang Tangkas,", "", ""]);
      masterRows.push([]);
      masterRows.push([]);
      masterRows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "Drs. H. Mulyadi, M.M.", "", "Sadiqul Alim, S.Pd.I., M.Pd."]);
      masterRows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "NIP. 19700318 199503 1 002", "", "NIP. 19790917 201407 1 004"]);

      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(masterRows), "Master Semua Kelas");

      // Tab 2..N: Individual sheet for each inputted class
      inputtedClasses.forEach((cId) => {
        const classRekap = unifiedList
          .filter((r) => isClassMatch(r.kelasId, cId))
          .sort((a, b) => a.siswaNama.localeCompare(b.siswaNama, "id", { sensitivity: "base" }));
        if (classRekap.length === 0) return;

        const wali = classes.find((c) => isClassMatch(c.id, cId))?.waliKelasNama || "-";
        const classRows: (string | number)[][] = [
          [`BUKU REKAPITULASI NILAI PAI & BUDI PEKERTI - KELAS ${cId}`],
          ["UPT SMP NEGERI 2 REBANG TANGKAS"],
          [`Wali Kelas: ${wali} • Rombel: ${cId} • KKTP: 75 • Jumlah: ${classRekap.length} Siswa • Tanggal: ${todayFormatted}`],
          [],
          headers
        ];

        classRekap.forEach((r, idx) => classRows.push(formatRekapRow(r, idx)));
        classRows.push([]);
        classRows.push(formatRekapSummaryRow(classRekap, cId));
        classRows.push([]);
        classRows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "Mengetahui,", "", "Guru Mata Pelajaran PAI,"]);
        classRows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "Kepala UPT SMPN 2 Rebang Tangkas,", "", ""]);
        classRows.push([]);
        classRows.push([]);
        classRows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "Drs. H. Mulyadi, M.M.", "", "Sadiqul Alim, S.Pd.I., M.Pd."]);
        classRows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "NIP. 19700318 199503 1 002", "", "NIP. 19790917 201407 1 004"]);

        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(classRows), cleanSheetTab(`Kelas ${cId}`));
      });
    } else {
      const classRekap = unifiedList
        .filter((r) => isClassMatch(r.kelasId, selectedClass))
        .sort((a, b) => a.siswaNama.localeCompare(b.siswaNama, "id", { sensitivity: "base" }));
      const wali = classes.find((c) => isClassMatch(c.id, selectedClass))?.waliKelasNama || "-";

      const rows: (string | number)[][] = [
        [`BUKU REKAPITULASI NILAI PAI & BUDI PEKERTI - KELAS ${selectedClass}`],
        ["UPT SMP NEGERI 2 REBANG TANGKAS"],
        [`Wali Kelas: ${wali} • Rombel: ${selectedClass} • KKTP: 75 • Jumlah: ${classRekap.length} Siswa • Tanggal: ${todayFormatted}`],
        [],
        headers
      ];

      classRekap.forEach((r, idx) => rows.push(formatRekapRow(r, idx)));
      if (classRekap.length > 0) {
        rows.push([]);
        rows.push(formatRekapSummaryRow(classRekap, selectedClass));
        rows.push([]);
        rows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "Mengetahui,", "", "Guru Mata Pelajaran PAI,"]);
        rows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "Kepala UPT SMPN 2 Rebang Tangkas,", "", ""]);
        rows.push([]);
        rows.push([]);
        rows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "Drs. H. Mulyadi, M.M.", "", "Sadiqul Alim, S.Pd.I., M.Pd."]);
        rows.push(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "NIP. 19700318 199503 1 002", "", "NIP. 19790917 201407 1 004"]);
      }

      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), cleanSheetTab(`Kelas ${selectedClass}`));
    }

    XLSX.writeFile(wb, `REKAP_NILAI_PAI_${selectedClass}_${dateStr}.xlsx`);
  };

  // Safe direct print execution with fallback for LMS Rekap
  const handleExecutePrintRekap = () => {
    try {
      window.print();
    } catch (e) {
      console.warn("Direct window.print failed, opening in new window", e);
      handleOpenInNewWindowRekap();
    }
  };

  // Open standalone print preview in a new window for LMS Rekap
  const handleOpenInNewWindowRekap = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      showRekapToast("Pop-up diblokir oleh browser. Gunakan tombol Cetak Dokumen langsung.");
      return;
    }

    const tglFull = formatDateIndoFull(printTanggalCetakLms);

    const rowsHtml = filteredRecords
      .map((rec, idx) => {
        const avg = Math.round(
          (rec.formatifKuis +
            rec.formatifTugas +
            rec.formatifDiskusi +
            rec.sumatifPts +
            rec.sumatifPas) /
            5
        );
        const predikat = avg >= 88 ? "Sangat Baik" : avg >= 75 ? "Baik" : "Perlu Bimbingan";
        const isTuntas = avg >= 75;

        return `
          <tr>
            <td style="border: 1px solid #000; padding: 4px; text-align: center;">${idx + 1}</td>
            <td style="border: 1px solid #000; padding: 4px; text-align: center; font-family: monospace;">${rec.siswaNisn}</td>
            <td style="border: 1px solid #000; padding: 4px 6px; text-align: left; font-weight: bold; white-space: nowrap;">${rec.siswaNama}</td>
            <td style="border: 1px solid #000; padding: 4px; text-align: center; font-weight: bold; background: #f8fafc;">${rec.kelasId || "-"}</td>
            <td style="border: 1px solid #000; padding: 4px; text-align: center;">${rec.formatifKuis}</td>
            <td style="border: 1px solid #000; padding: 4px; text-align: center;">${rec.formatifTugas}</td>
            <td style="border: 1px solid #000; padding: 4px; text-align: center;">${rec.formatifDiskusi}</td>
            <td style="border: 1px solid #000; padding: 4px; text-align: center;">${rec.sumatifPts}</td>
            <td style="border: 1px solid #000; padding: 4px; text-align: center;">${rec.sumatifPas}</td>
            <td style="border: 1px solid #000; padding: 4px; text-align: center;">${rec.hafalanJuzAmmaScore}</td>
            <td style="border: 1px solid #000; padding: 4px; text-align: center;">${rec.praktikSholat}</td>
            <td style="border: 1px solid #000; padding: 4px; text-align: center;">${rec.praktikWudhu}</td>
            <td style="border: 1px solid #000; padding: 4px; text-align: center; font-weight: bold; ${
              isTuntas ? "color: #000;" : "color: #dc2626;"
            }">${avg}</td>
            <td style="border: 1px solid #000; padding: 4px; text-align: center; font-size: 8pt; font-weight: bold; ${
              isTuntas ? "color: #065f46;" : "color: #dc2626;"
            }">${predikat}</td>
          </tr>
        `;
      })
      .join("");

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8" />
        <title>Rekapitulasi Nilai PAI - Kelas ${selectedClass}</title>
        <style>
          @page {
            size: A4 landscape;
            margin: 8mm 10mm 8mm 10mm;
          }
          * {
            box-sizing: border-box;
          }
          body {
            font-family: 'Times New Roman', Times, serif;
            font-size: 8.5pt;
            color: #000;
            line-height: 1.25;
            margin: 0;
            padding: 10px;
            background: #fff;
          }
          .no-print-bar {
            background: #0f172a;
            color: #fff;
            padding: 10px 16px;
            border-radius: 8px;
            margin-bottom: 12px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-family: sans-serif;
          }
          .btn-print {
            background: #059669;
            color: #fff;
            border: none;
            padding: 8px 16px;
            border-radius: 6px;
            font-weight: bold;
            font-size: 13px;
            cursor: pointer;
          }
          .btn-print:hover {
            background: #047857;
          }
          .kop-table {
            width: 100%;
            border-collapse: collapse;
            border-bottom: 3px double #000;
            padding-bottom: 5px;
            margin-bottom: 10px;
          }
          .kop-title-1 { font-size: 11pt; font-weight: bold; text-align: center; text-transform: uppercase; margin: 0; }
          .kop-title-2 { font-size: 13pt; font-weight: 900; text-align: center; text-transform: uppercase; margin: 2px 0; }
          .kop-sub { font-size: 8.5pt; text-align: center; font-style: italic; margin: 0; font-family: sans-serif; }
          .doc-title { font-size: 11.5pt; font-weight: bold; text-align: center; text-transform: uppercase; margin: 6px 0 2px 0; text-decoration: underline; }
          .meta-box {
            width: 100%;
            border: 1px solid #000;
            border-collapse: collapse;
            margin-bottom: 8px;
            font-size: 8pt;
            font-family: sans-serif;
          }
          .meta-box td {
            padding: 2.5px 6px;
          }
          .table-rekap {
            width: 100%;
            border-collapse: collapse;
            font-size: 8pt;
            text-align: center;
          }
          .table-rekap th {
            border: 1px solid #000;
            background: #e2e8f0;
            padding: 4px 3px;
            font-weight: bold;
          }
          .table-rekap td {
            border: 1px solid #000;
          }
          .sig-table {
            width: 100%;
            margin-top: 16px;
            border-collapse: collapse;
            font-size: 8.5pt;
            font-family: sans-serif;
            page-break-inside: avoid;
          }
          .sig-table td {
            text-align: center;
            vertical-align: top;
            width: 50%;
          }
          @media print {
            .no-print-bar {
              display: none !important;
            }
            body {
              padding: 0 !important;
            }
            table {
              page-break-inside: auto;
            }
            tr {
              page-break-inside: avoid;
              page-break-after: auto;
            }
            thead {
              display: table-header-group;
            }
          }
        </style>
      </head>
      <body>
        <div class="no-print-bar">
          <div>
            <strong>Pratinjau Cetak Rekapitulasi Nilai PAI</strong> &bull; Kelas ${selectedClass} (Tahun Pelajaran 2026/2027)
          </div>
          <button class="btn-print" onclick="window.print()">Cetak Dokumen Sekarang (Print / PDF)</button>
        </div>

        <table class="kop-table">
          <tr>
            <td style="width: 65px; text-align: center; vertical-align: middle;">
              <img src="${LOGO_WAY_KANAN}" alt="Logo" style="width: 55px; height: auto;" />
            </td>
            <td style="text-align: center; vertical-align: middle;">
              <p class="kop-title-1">PEMERINTAH KABUPATEN WAY KANAN &bull; DINAS PENDIDIKAN</p>
              <p class="kop-title-2">UPT SMP NEGERI 2 REBANG TANGKAS</p>
              <p class="kop-sub">Alamat: Jl. Lintas Rebang Tangkas, Rebang Tangkas, Way Kanan, Lampung 34791 &bull; NPSN: 10806877</p>
            </td>
            <td style="width: 65px;"></td>
          </tr>
        </table>

        <div class="doc-title">LAPORAN REKAPITULASI EVALUASI BELAJAR PAI & BUDI PEKERTI</div>
        <div style="text-align: center; font-size: 8.5pt; margin-bottom: 6px; font-weight: bold; font-family: sans-serif;">
          Tahun Pelajaran 2026/2027 &bull; Semester 1 (Ganjil)
        </div>

        <table class="meta-box">
          <tr>
            <td style="width: 15%; font-weight: bold;">Rombongan Belajar</td>
            <td style="width: 35%;">: Kelas ${selectedClass}</td>
            <td style="width: 15%; font-weight: bold;">Tanggal Cetak</td>
            <td style="width: 35%;">: ${tglFull}</td>
          </tr>
          <tr>
            <td style="font-weight: bold;">Mata Pelajaran</td>
            <td>: Pendidikan Agama Islam & Budi Pekerti</td>
            <td style="font-weight: bold;">Total Siswa</td>
            <td>: ${filteredRecords.length} Murid</td>
          </tr>
          <tr>
            <td style="font-weight: bold;">Standar KKM</td>
            <td>: 75 (Tuntas)</td>
            <td style="font-weight: bold;">Guru Pengampu</td>
            <td>: Sadiqul Alim, S.Pd.I., M.Pd. (NIP. 19790917 201407 1 004)</td>
          </tr>
        </table>

        <table class="table-rekap">
          <thead>
            <tr>
              <th style="width: 25px;">No</th>
              <th style="width: 75px;">NISN</th>
              <th style="min-width: 140px; text-align: left; padding-left: 6px;">Nama Siswa</th>
              <th style="width: 50px;">Kelas</th>
              <th style="width: 45px;">Kuis</th>
              <th style="width: 45px;">Tugas</th>
              <th style="width: 45px;">Diskusi</th>
              <th style="width: 45px;">PTS</th>
              <th style="width: 45px;">PAS</th>
              <th style="width: 50px;">Hafalan</th>
              <th style="width: 50px;">Sholat</th>
              <th style="width: 50px;">Wudhu</th>
              <th style="width: 55px; background: #e2e8f0;">Nilai Akhir</th>
              <th style="width: 70px;">Predikat</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <table class="sig-table">
          <tr>
            <td>
              <p>Mengetahui,<br /><strong>Kepala UPT SMPN 2 Rebang Tangkas</strong></p>
              <div style="height: 45px;"></div>
              <p style="font-weight: bold; text-decoration: underline; margin: 0;">Drs. H. Mulyadi, M.M.</p>
              <p style="margin: 2px 0 0 0; font-size: 8pt; color: #334155;">NIP. 19700318 199503 1 002</p>
            </td>
            <td>
              <p>Rebang Tangkas, ${tglFull}<br /><strong>Guru Mata Pelajaran PAI</strong></p>
              <div style="height: 45px;"></div>
              <p style="font-weight: bold; text-decoration: underline; margin: 0;">Sadiqul Alim, S.Pd.I., M.Pd.</p>
              <p style="margin: 2px 0 0 0; font-size: 8pt; color: #334155;">NIP. 19790917 201407 1 004</p>
            </td>
          </tr>
        </table>

        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 500);
          };
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  return (
    <div className="space-y-4 sm:space-y-6 max-w-full overflow-x-hidden">
      {/* Toast Notification */}
      {rekapToast && (
        <div className="fixed top-4 right-4 left-4 sm:left-auto z-50 bg-slate-900 text-white text-xs px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-emerald-500/40 animate-slideDown sm:max-w-md">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <p className="font-semibold">{rekapToast}</p>
        </div>
      )}

      {/* Sub-menu Tab Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-2 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
        <div className="grid grid-cols-1 sm:inline-flex items-center gap-1.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setViewMode("paralel")}
            className={`px-3 sm:px-4 py-2.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer ${
              viewMode === "paralel"
                ? "bg-slate-900 text-amber-300 shadow-md ring-2 ring-emerald-500"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Layers className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">📊 Penilaian Semester &amp; Paralel</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode("lms")}
            className={`px-3 sm:px-4 py-2.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer ${
              viewMode === "lms"
                ? "bg-slate-900 text-amber-300 shadow-md ring-2 ring-emerald-500"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">📝 Review LMS &amp; Master Rekap</span>
          </button>
        </div>

        <span className="text-[10px] font-bold text-slate-400 hidden lg:inline-block px-3">
          UPT SMPN 2 Rebang Tangkas
        </span>
      </div>

      {viewMode === "paralel" ? (
        <PenilaianSemesterParalel
          students={students}
          classes={classes}
          nilaiParalelList={nilaiParalelList}
          onUpdateNilaiParalelList={onUpdateNilaiParalelList}
          rekapNilai={rekapNilai}
        />
      ) : (
        <>
          {/* SECTION 1: LMS GRADING TERMINAL PORTAL */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        <div className="lg:col-span-1 bg-white rounded-2xl border border-slate-100 p-4 sm:p-6 shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <BookOpen className="w-4.5 h-4.5 text-emerald-600" />
              Terminal Penilaian LMS Siswa
            </h4>
            <p className="text-xs text-slate-400">
              Ulas lembar pengerjaan kuis, setoran file, dan rekaman audio hafalan Juz Amma siswa di sini secara real-time.
            </p>

            <div className="space-y-2">
              <label className="block text-[10px] font-bold text-slate-400 uppercase">
                Pilih Tugas Terkumpul:
              </label>
              <select
                value={selectedSubmissionId}
                onChange={(e) => setSelectedSubmissionId(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 text-xs text-slate-700 font-semibold focus:outline-none"
                id="select-pending-task"
              >
                <option value="">-- {pendingSubmissions.length} Tugas Menunggu Penilaian --</option>
                {submissions.map((sub) => {
                  const currentNama = students.find((s) => s.nisn === sub.siswaNisn)?.nama || sub.siswaNama;
                  return (
                    <option key={sub.id} value={sub.id}>
                      {currentNama} - {sub.tugasJudul} ({sub.nilai !== undefined ? `Sudah Dinilai: ${sub.nilai}` : "Belum Dinilai"})
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-50 text-[11px] text-slate-500">
            Nilai yang Anda masukkan akan langsung tersinkronisasi ke rekap akademik dan buku rapor masing-masing siswa.
          </div>
        </div>

        {/* ACTIVE SUBMISSION REVIEWER */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-100 p-4 sm:p-6 shadow-sm">
          {selectedSubObj ? (
            <div className="space-y-4 animate-fadeIn">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Review Tugas: {selectedSubObj.tugasJudul}
                  </h4>
                  <span className="text-[10px] text-emerald-800 font-bold uppercase">
                    Siswa: {students.find((s) => s.nisn === selectedSubObj.siswaNisn)?.nama || selectedSubObj.siswaNama} ({selectedSubObj.kelasId}) • NISN: {selectedSubObj.siswaNisn}
                  </span>
                </div>
                <span className="self-start sm:self-center text-[10px] font-mono text-slate-400">
                  Dikumpulkan: {selectedSubObj.tanggalKumpul}
                </span>
              </div>

              {/* Submitted Content Display */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    Konten Hasil Pengumpulan Siswa
                  </span>
                  {(selectedSubObj.tugasId.includes("ringkasan") || selectedSubObj.tugasJudul.toLowerCase().includes("ringkasan")) && (
                    <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full border border-amber-200 flex items-center gap-1">
                      🎥 Tugas Ringkasan Video Bab
                    </span>
                  )}
                </div>

                {/* Simulated Audio Setoran Hafalan */}
                {selectedSubObj.tipePengumpulan === "Audio" ? (
                  <div className="p-4 rounded-xl bg-emerald-700 text-white space-y-3 shadow-md shadow-emerald-700/10">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Volume2 className="w-5 h-5 text-amber-300" />
                        <span className="text-xs font-bold font-sans">Setoran_Suara_Hafalan_AdDuha.mp3</span>
                      </div>
                      <span className="text-[10px] font-mono opacity-80">{selectedSubObj.audioDuration || "01:15"}</span>
                    </div>

                    {/* Audio wave simulation */}
                    <div className="h-10 flex items-center justify-between gap-1 px-2">
                      {[30, 60, 45, 90, 70, 40, 20, 65, 80, 50, 95, 30, 40, 75, 85, 20, 60, 45, 30, 50, 85, 60].map((h, i) => (
                        <div
                          key={i}
                          className={`flex-1 rounded-full transition-all duration-300 ${
                            i * 5 < audioPlaybackProgress ? "bg-amber-400" : "bg-emerald-600"
                          }`}
                          style={{ height: `${h}%` }}
                        ></div>
                      ))}
                    </div>

                    <div className="flex items-center gap-4">
                      <button
                        onClick={handleAudioPlayToggle}
                        type="button"
                        className="w-10 h-10 rounded-full bg-white text-emerald-800 flex items-center justify-center hover:scale-105 active:scale-95 transition"
                      >
                        {isPlayingAudio ? (
                          <Pause className="w-4 h-4 fill-emerald-800" />
                        ) : (
                          <Play className="w-4 h-4 fill-emerald-800 ml-0.5" />
                        )}
                      </button>
                      <div className="flex-1 text-[10px] leading-relaxed text-emerald-100">
                        {isPlayingAudio ? "Sedang memutar lantunan hafalan siswa..." : "Tekan putar untuk menguji pelafalan Makhraj & Tajwid siswa."}
                      </div>
                    </div>
                  </div>
                ) : selectedSubObj.tipePengumpulan === "File" ? (
                  <div className="p-3.5 bg-white border border-slate-200 rounded-lg flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 truncate max-w-[240px]">
                      📂 {selectedSubObj.fileName || "Lembar_Kerja_PAI.jpg"}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      ({selectedSubObj.fileSize || "1.2 MB"})
                    </span>
                  </div>
                ) : null}

                <div className="text-xs text-slate-700 font-semibold leading-relaxed bg-white/70 p-3 rounded border border-slate-150 whitespace-pre-line">
                  {selectedSubObj.kontenTeks}
                </div>
              </div>

              {/* Evaluation Form */}
              <form onSubmit={handleGradeSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">
                    Beri Nilai (Skala 0-100)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    value={lmsScore}
                    onChange={(e) => setLmsScore(Number(e.target.value))}
                    className="score-input w-full p-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-extrabold text-slate-900"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">
                    Catatan Evaluasi / Komentar Guru
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Sangat lancar, tajwidnya luar biasa bagus..."
                    value={lmsComment}
                    onChange={(e) => setLmsComment(e.target.value)}
                    className="w-full p-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3 flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubmissionId("");
                      onClearActiveSubmissionId();
                    }}
                    className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-semibold rounded-lg hover:bg-slate-50 transition"
                  >
                    Batal Ulas
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg transition shadow-md"
                    id="btn-save-grading"
                  >
                    Kirim & Input Nilai
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <Volume2 className="w-12 h-12 text-slate-300 mb-2" />
              <p className="text-xs text-slate-500 font-bold">Ulasan Lembar Jawaban & Audio</p>
              <p className="text-[10px] text-slate-400 mt-1">
                Pilih salah satu tugas siswa di menu kiri untuk memulai penilaian interaktif.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* SECTION 2: REKAP NILAI MASTER BOARD */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <h4 className="text-base font-bold text-slate-900">Papan Rekapitulasi Nilai PAI</h4>
            <p className="text-xs text-slate-400">Rangkuman nilai formatif, sumatif, hafalan, dan praktik kelas ({filteredRecords.length} siswa).</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto xl:justify-end">
            {/* Search */}
            <div className="relative w-full sm:w-44">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari nama / NISN..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-4 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-emerald-500/30 focus:border-emerald-600 focus:outline-none w-full"
              />
            </div>

            {/* Pilih Kelas + Upload Nilai */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 bg-blue-50/80 border border-blue-200 rounded-lg p-1 w-full sm:w-auto">
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                aria-label="Pilih Kelas"
                title="Pilih Kelas untuk tampilan maupun Upload Nilai"
                className="px-2 py-1.5 rounded-md border border-blue-200 text-xs font-bold text-slate-800 focus:outline-none bg-white cursor-pointer w-full sm:w-auto min-w-0"
                id="select-kelas-rekap-pai"
              >
                <option value="Semua">
                  Pilih Kelas (Semua • {availableClasses.reduce((sum, c) => sum + c.studentCount, 0)} Siswa)
                </option>
                {availableClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.nama} ({cls.studentCount} Siswa)
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  setUploadRekapError(null);
                  setUploadRekapSkippedInfo(null);
                  setUploadTargetClass(selectedClass);
                  lastRekapMatrixRef.current = null;
                  lastRekapSheetsRef.current = null;
                  setIsUploadRekapOpen(true);
                }}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-md shadow-xs flex items-center justify-center gap-1.5 transition cursor-pointer w-full sm:w-auto whitespace-nowrap"
                id="btn-upload-rekap-nilai"
                title="Upload / Impor Nilai dari Excel atau CSV"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>Upload Nilai</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
              {/* Export Excel */}
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold rounded-lg border border-emerald-100/50 flex items-center justify-center gap-1 transition cursor-pointer"
                id="btn-export-excel"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span className="truncate">Ekspor ERapor</span>
              </button>

              {/* Print Rekap */}
              <button
                type="button"
                onClick={() => setIsPrintLmsOpen(true)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg border border-slate-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
                id="btn-print-rekap-lms"
              >
                <Printer className="w-4 h-4 text-slate-600 shrink-0" />
                <span className="truncate">Cetak Rekap</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile View Switcher (<md) */}
        <div className="flex md:hidden items-center justify-between gap-2 bg-slate-50 p-1.5 rounded-xl border border-slate-200">
          <span className="text-[11px] font-bold text-slate-600 px-2">Tampilan Mobile:</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMobileLmsCardView("cards")}
              className={`px-3 py-1 rounded-lg text-[11px] font-bold transition ${
                mobileLmsCardView === "cards" ? "bg-slate-900 text-amber-300 shadow-xs" : "text-slate-600"
              }`}
            >
              Kartu Siswa
            </button>
            <button
              type="button"
              onClick={() => setMobileLmsCardView("table")}
              className={`px-3 py-1 rounded-lg text-[11px] font-bold transition ${
                mobileLmsCardView === "table" ? "bg-slate-900 text-amber-300 shadow-xs" : "text-slate-600"
              }`}
            >
              Tabel Penuh
            </button>
          </div>
        </div>

        {/* Mobile Grade Cards (<md when mobileLmsCardView === "cards") */}
        {mobileLmsCardView === "cards" && (
          <div className="md:hidden space-y-3">
            {filteredRecords.length === 0 ? (
              <div className="py-10 px-4 text-center text-slate-400 text-xs border border-slate-100 rounded-xl">
                Belum ada data nilai siswa untuk filter kelas/pencarian ini.
              </div>
            ) : (
              filteredRecords.map((rec) => {
                const isEditing = editingStudentNisn === rec.siswaNisn;
                const parseCardScore = (raw: string) =>
                  raw === "" ? 0 : Math.min(100, Math.max(0, Number(raw)));
                const avgScore = Math.round(
                  (rec.formatifKuis +
                    rec.formatifTugas +
                    rec.formatifDiskusi +
                    rec.sumatifPts +
                    rec.sumatifPas +
                    rec.hafalanJuzAmmaScore +
                    rec.praktikSholat +
                    rec.praktikWudhu) /
                    8
                );

                return (
                  <div key={`mrekap-${rec.siswaNisn}`} className="border border-slate-200 rounded-xl p-3.5 space-y-2.5 bg-white shadow-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h5 className="text-sm font-extrabold text-slate-900 truncate">{rec.siswaNama}</h5>
                          <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {rec.kelasId || "-"}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono">NISN: {rec.siswaNisn}</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                        avgScore >= 75 ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"
                      }`}>
                        Rata: {avgScore}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                      {[
                        { label: "Kuis", key: "formatifKuis" as const, val: rec.formatifKuis },
                        { label: "Tugas", key: "formatifTugas" as const, val: rec.formatifTugas },
                        { label: "Diskusi", key: "formatifDiskusi" as const, val: rec.formatifDiskusi },
                        { label: "PTS", key: "sumatifPts" as const, val: rec.sumatifPts },
                        { label: "PAS", key: "sumatifPas" as const, val: rec.sumatifPas },
                        { label: "Hafalan", key: "hafalanJuzAmmaScore" as const, val: rec.hafalanJuzAmmaScore },
                        { label: "Sholat", key: "praktikSholat" as const, val: rec.praktikSholat },
                        { label: "Wudhu", key: "praktikWudhu" as const, val: rec.praktikWudhu }
                      ].map((item) => (
                        <div key={item.key} className="bg-slate-50 border border-slate-200/70 rounded-lg p-1.5">
                          <span className="block text-[9px] font-bold text-slate-500">{item.label}</span>
                          {isEditing ? (
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={editedRecord?.[item.key] ?? 0}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => setEditedRecord({ ...editedRecord!, [item.key]: parseCardScore(e.target.value) })}
                              className="score-input w-full h-8 px-1 mt-1 border border-emerald-400 rounded-md text-center text-[13px] font-extrabold text-slate-900 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          ) : (
                            <span className={`block mt-0.5 text-sm font-black tabular-nums ${item.val < 75 ? "text-red-600" : "text-slate-900"}`}>
                              {item.val}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            onClick={handleCancelEdit}
                            className="px-3 py-1 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveClick}
                            className="px-3 py-1 bg-emerald-700 text-white text-xs font-bold rounded-lg flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" /> Simpan
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleEditClick(rec)}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-xs font-bold rounded-lg flex items-center gap-1"
                          >
                            <Edit2 className="w-3 h-3" /> Edit Nilai
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteNilaiClick(rec)}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-600 text-xs font-bold rounded-lg flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Reset
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Horizontal scroll hint on small screens when table is active */}
        <div className={`${mobileLmsCardView === "cards" ? "hidden md:hidden" : "flex md:hidden"} items-center justify-center bg-slate-50 text-slate-500 text-[10px] font-semibold py-1.5 px-3 rounded-lg border border-slate-200`}>
          ← Geser tabel ke samping untuk melihat semua kolom nilai →
        </div>

        {/* Master Table */}
        <div className={`overflow-x-auto rounded-xl border border-slate-100 ${mobileLmsCardView === "cards" ? "hidden md:block" : "block"}`}>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-400 font-bold border-b border-slate-100 uppercase">
                <th className="p-3 w-28">NISN</th>
                <th className="p-3 min-w-[150px] md:sticky md:left-0 bg-slate-50 z-10">Nama Siswa</th>
                <th className="p-3 text-center w-20">Kelas</th>
                <th className="p-3 text-center min-w-[78px] bg-blue-50/20 text-blue-700">Kuis (Form)</th>
                <th className="p-3 text-center min-w-[78px] bg-blue-50/20 text-blue-700">Tugas (Form)</th>
                <th className="p-3 text-center min-w-[78px] bg-blue-50/20 text-blue-700">Diskusi (Form)</th>
                <th className="p-3 text-center min-w-[78px] bg-amber-50/10 text-amber-800">PTS (Sum)</th>
                <th className="p-3 text-center min-w-[78px] bg-amber-50/10 text-amber-800">PAS (Sum)</th>
                <th className="p-3 text-center min-w-[84px] bg-emerald-50/10 text-emerald-800">Hafalan Juz Amma</th>
                <th className="p-3 text-center min-w-[78px] bg-emerald-50/10 text-emerald-800">Praktik Sholat</th>
                <th className="p-3 text-center min-w-[78px] bg-emerald-50/10 text-emerald-800">Praktik Wudhu</th>
                <th className="p-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
              {filteredRecords.map((rec) => {
                const isEditing = editingStudentNisn === rec.siswaNisn;
                const recKhusus = nilaiKhusus.find((nk) => (nk.siswaNisn || "").trim() === (rec.siswaNisn || "").trim());
                const handleEditKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSaveClick();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    handleCancelEdit();
                  }
                };
                const parseInputScore = (raw: string) =>
                  raw === "" ? 0 : Math.min(100, Math.max(0, Number(raw)));

                return (
                  <tr key={rec.siswaNisn} className="hover:bg-slate-50/30 transition">
                    <td className="p-3 font-mono font-bold text-slate-900">{rec.siswaNisn}</td>
                    <td className="p-3 md:sticky md:left-0 bg-white z-10">
                      <div className="text-sm font-semibold text-slate-900">{rec.siswaNama}</div>
                      <div className="text-[10px] text-slate-400 font-medium">Data Siswa Terverifikasi</div>
                    </td>
                    <td className="p-3 text-center">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                        {rec.kelasId || "-"}
                      </span>
                    </td>

                    {/* Formative Kuis */}
                    <td className="p-2.5 text-center bg-blue-50/10">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.formatifKuis ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, formatifKuis: parseInputScore(e.target.value) })}
                          className="score-input w-16 h-8 px-1.5 border border-emerald-400 rounded-md text-center text-[13px] font-extrabold text-slate-900 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      ) : (
                        <span className="text-[13px] font-bold text-slate-900 tabular-nums">{rec.formatifKuis}</span>
                      )}
                    </td>

                    {/* Formative Tugas */}
                    <td className="p-2.5 text-center bg-blue-50/10">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.formatifTugas ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, formatifTugas: parseInputScore(e.target.value) })}
                          className="score-input w-16 h-8 px-1.5 border border-emerald-400 rounded-md text-center text-[13px] font-extrabold text-slate-900 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      ) : (
                        <span className="text-[13px] font-bold text-slate-900 tabular-nums">{rec.formatifTugas}</span>
                      )}
                    </td>

                    {/* Formative Diskusi */}
                    <td className="p-2.5 text-center bg-blue-50/10">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.formatifDiskusi ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, formatifDiskusi: parseInputScore(e.target.value) })}
                          className="score-input w-16 h-8 px-1.5 border border-emerald-400 rounded-md text-center text-[13px] font-extrabold text-slate-900 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      ) : (
                        <span className="text-[13px] font-bold text-slate-900 tabular-nums">{rec.formatifDiskusi}</span>
                      )}
                    </td>

                    {/* Sumative PTS */}
                    <td className="p-2.5 text-center bg-amber-50/5">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.sumatifPts ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, sumatifPts: parseInputScore(e.target.value) })}
                          className="score-input w-16 h-8 px-1.5 border border-amber-400 rounded-md text-center text-[13px] font-extrabold text-slate-900 bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      ) : (
                        <span className="text-[13px] font-bold text-slate-900 tabular-nums">{rec.sumatifPts}</span>
                      )}
                    </td>

                    {/* Sumative PAS */}
                    <td className="p-2.5 text-center bg-amber-50/5">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.sumatifPas ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, sumatifPas: parseInputScore(e.target.value) })}
                          className="score-input w-16 h-8 px-1.5 border border-amber-400 rounded-md text-center text-[13px] font-extrabold text-slate-900 bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      ) : (
                        <span className="text-[13px] font-bold text-slate-900 tabular-nums">{rec.sumatifPas}</span>
                      )}
                    </td>

                    {/* Juz Amma recitation */}
                    <td className="p-2.5 text-center bg-emerald-50/5 font-bold text-emerald-800">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.hafalanJuzAmmaScore ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, hafalanJuzAmmaScore: parseInputScore(e.target.value) })}
                          className="score-input w-16 h-8 px-1.5 border border-emerald-400 rounded-md text-center text-[13px] font-extrabold text-slate-900 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      ) : (
                        <div className="flex flex-col items-center">
                          <span className="text-[13px] font-bold text-emerald-800 tabular-nums">{rec.hafalanJuzAmmaScore}</span>
                          {recKhusus && (
                            <span className="text-[8px] text-slate-400 font-medium font-sans">
                              {recKhusus.surahJuzAmma} ({recKhusus.kelancaran === "Lancar" ? "Lcr" : "Sdg"})
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Practice Sholat */}
                    <td className="p-2.5 text-center bg-emerald-50/5">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.praktikSholat ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, praktikSholat: parseInputScore(e.target.value) })}
                          className="score-input w-16 h-8 px-1.5 border border-emerald-400 rounded-md text-center text-[13px] font-extrabold text-slate-900 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      ) : (
                        <span className="text-[13px] font-bold text-slate-900 tabular-nums">{rec.praktikSholat}</span>
                      )}
                    </td>

                    {/* Practice Wudhu */}
                    <td className="p-2.5 text-center bg-emerald-50/5">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.praktikWudhu ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, praktikWudhu: parseInputScore(e.target.value) })}
                          className="score-input w-16 h-8 px-1.5 border border-emerald-400 rounded-md text-center text-[13px] font-extrabold text-slate-900 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      ) : (
                        <span className="text-[13px] font-bold text-slate-900 tabular-nums">{rec.praktikWudhu}</span>
                      )}
                    </td>

                    {/* Action buttons */}
                    <td className="p-3 text-center">
                      {isEditing ? (
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={handleSaveClick}
                            className="p-1 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded transition"
                            title="Simpan Nilai"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={handleCancelEdit}
                            className="p-1 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded transition"
                            title="Batal Edit"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditClick(rec)}
                            className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded transition"
                            title="Ubah Nilai"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteNilaiClick(rec)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition"
                            title="Hapus / Kosongkan Nilai Siswa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Print Modal for LMS View Mode */}
      {isPrintLmsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fadeIn print:p-0 print:bg-white print:static print:inset-auto">
          {/* CSS Print Styles Override */}
          <style>{`
            @page {
              size: A4 landscape;
              margin: 8mm 10mm 8mm 10mm;
            }
            @media print {
              body * {
                visibility: hidden !important;
              }
              #printable-rekap-lms, #printable-rekap-lms * {
                visibility: visible !important;
              }
              #printable-rekap-lms {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                margin: 0 !important;
                padding: 10px 14px !important;
                background: #ffffff !important;
                color: #000000 !important;
                box-shadow: none !important;
                border: none !important;
              }
              .print\\:hidden {
                display: none !important;
              }
              table {
                page-break-inside: auto;
                width: 100% !important;
              }
              tr {
                page-break-inside: avoid !important;
                page-break-after: auto !important;
              }
              thead {
                display: table-header-group !important;
              }
            }
          `}</style>

          <div className="bg-white rounded-2xl max-w-7xl w-full p-6 shadow-2xl space-y-5 border border-slate-200 print:shadow-none print:border-none print:p-0 print:max-w-none my-8">
            {/* Modal Toolbar Header (Hidden in Print) */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-200 pb-4 print:hidden">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-emerald-100 text-emerald-800 rounded-xl">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                    Pratinjau Cetak Rekapitulasi Nilai PAI
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Kelas: {selectedClass} • Tahun Pelajaran 2026/2027
                  </p>
                </div>
              </div>

              {/* Tanggal Cetak Setting & Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <span className="text-[11px] font-bold text-slate-600">Tanggal Cetak:</span>
                  <input
                    type="date"
                    value={printTanggalCetakLms}
                    onChange={(e) => setPrintTanggalCetakLms(e.target.value)}
                    className="text-xs font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      const y = now.getFullYear();
                      const m = String(now.getMonth() + 1).padStart(2, "0");
                      const d = String(now.getDate()).padStart(2, "0");
                      setPrintTanggalCetakLms(`${y}-${m}-${d}`);
                    }}
                    className="text-[10px] font-extrabold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-2 py-1 rounded transition cursor-pointer"
                  >
                    Hari Ini
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleOpenInNewWindowRekap}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer"
                  title="Buka dokumen di tab/jendela baru untuk cetak bebas batasan browser"
                >
                  <ExternalLink className="w-4 h-4 text-emerald-400" />
                  <span>Buka Jendela Baru</span>
                </button>

                <button
                  type="button"
                  onClick={handleExecutePrintRekap}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer"
                  title="Cetak dokumen langsung"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Dokumen</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintLmsOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition cursor-pointer"
                  title="Tutup Pratinjau"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Document Container */}
            <div id="printable-rekap-lms" className="space-y-4 text-black font-sans">
              {/* Header Kop Sekolah */}
              <div className="border-b-4 border-double border-black pb-3">
                <div className="flex items-center justify-between gap-4">
                  <img
                    src={LOGO_WAY_KANAN}
                    alt="Logo Kabupaten Way Kanan"
                    className="w-16 h-auto max-h-20 object-contain shrink-0"
                  />
                  <div className="text-center space-y-1 flex-1">
                    <h1 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                      PEMERINTAH KABUPATEN WAY KANAN – DINAS PENDIDIKAN
                    </h1>
                    <h2 className="text-base sm:text-lg font-black uppercase tracking-wide text-black">
                      UPT SMP NEGERI 2 REBANG TANGKAS
                    </h2>
                    <p className="text-[11px] italic font-serif text-slate-600">
                      Jl. Lintas Rebang Tangkas, Rebang Tangkas, Kabupaten Way Kanan, Lampung 34791
                    </p>
                  </div>
                  <div className="w-16 shrink-0 hidden sm:block" aria-hidden="true" />
                </div>
              </div>

              {/* Document Title & Metadata */}
              <div className="space-y-2">
                <div className="text-center">
                  <h3 className="text-sm font-bold uppercase underline tracking-wide">
                    LAPORAN REKAPITULASI EVALUASI BELAJAR PAI & BUDI PEKERTI
                  </h3>
                  <p className="text-xs font-semibold text-slate-700">
                    Kelas: {selectedClass} • Tahun Pelajaran 2026/2027
                  </p>
                </div>

                {/* Metadata Box with Tanggal Cetak */}
                <div className="bg-slate-50 border border-black p-2.5 rounded text-[10px] grid grid-cols-2 gap-2">
                  <div className="space-y-0.5">
                    <p>Mata Pelajaran: <strong>Pendidikan Agama Islam & Budi Pekerti</strong></p>
                    <p>Kelas: <strong>{selectedClass}</strong></p>
                    <p>Semester: <strong>1 (Ganjil)</strong></p>
                    <p>Standar KKM: <strong>75 (Tuntas)</strong></p>
                  </div>
                  <div className="space-y-0.5 text-right">
                    <p>Tanggal Cetak: <strong className="text-black bg-amber-100/90 px-1.5 py-0.5 rounded border border-amber-300 font-bold">{formatDateIndoFull(printTanggalCetakLms)}</strong></p>
                    <p>Total Peserta Didik: <strong>{filteredRecords.length} Siswa</strong></p>
                    <p>Guru Pengampu: <strong>Sadiqul Alim, S.Pd.I., M.Pd.</strong></p>
                    <p>NIP: <strong>19790917 201407 1 004</strong></p>
                  </div>
                </div>
              </div>

              {/* Master Table */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-black text-[9.5px]">
                  <thead>
                    <tr className="bg-gray-200 text-center font-bold">
                      <th className="border border-black p-1 w-7">No</th>
                      <th className="border border-black p-1 w-20">NISN</th>
                      <th className="border border-black p-1 min-w-[140px]">Nama Siswa</th>
                      <th className="border border-black p-1 w-14">Kelas</th>
                      <th className="border border-black p-1 w-12">Kuis</th>
                      <th className="border border-black p-1 w-12">Tugas</th>
                      <th className="border border-black p-1 w-12">Diskusi</th>
                      <th className="border border-black p-1 w-12">PTS</th>
                      <th className="border border-black p-1 w-12">PAS</th>
                      <th className="border border-black p-1 w-14">Hafalan</th>
                      <th className="border border-black p-1 w-14">Sholat</th>
                      <th className="border border-black p-1 w-14">Wudhu</th>
                      <th className="border border-black p-1 w-14">Nilai Akhir</th>
                      <th className="border border-black p-1 w-16">Predikat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.map((rec, idx) => {
                      const avg = Math.round(
                        (rec.formatifKuis +
                          rec.formatifTugas +
                          rec.formatifDiskusi +
                          rec.sumatifPts +
                          rec.sumatifPas) / 5
                      );
                      const predikat = avg >= 88 ? "Sangat Baik" : avg >= 75 ? "Baik" : "Perlu Bimbingan";

                      return (
                        <tr key={rec.siswaNisn} className="text-center">
                          <td className="border border-black p-1">{idx + 1}</td>
                          <td className="border border-black p-1 font-mono">{rec.siswaNisn}</td>
                          <td className="border border-black p-1 text-left font-bold">{rec.siswaNama}</td>
                          <td className="border border-black p-1 font-bold bg-slate-50">{rec.kelasId || "-"}</td>
                          <td className="border border-black p-1">{rec.formatifKuis}</td>
                          <td className="border border-black p-1">{rec.formatifTugas}</td>
                          <td className="border border-black p-1">{rec.formatifDiskusi}</td>
                          <td className="border border-black p-1">{rec.sumatifPts}</td>
                          <td className="border border-black p-1">{rec.sumatifPas}</td>
                          <td className="border border-black p-1">{rec.hafalanJuzAmmaScore}</td>
                          <td className="border border-black p-1">{rec.praktikSholat}</td>
                          <td className="border border-black p-1">{rec.praktikWudhu}</td>
                          <td className={`border border-black p-1 font-black ${avg >= 75 ? "text-black" : "text-red-600"}`}>
                            {avg}
                          </td>
                          <td className={`border border-black p-1 text-[8.5px] font-bold ${avg >= 75 ? "text-emerald-800" : "text-red-600"}`}>
                            {predikat}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Signature Block */}
              <div className="grid grid-cols-2 gap-8 text-xs pt-4 font-sans break-inside-avoid">
                <div className="text-center space-y-12">
                  <p>Mengetahui,<br />Kepala UPT SMPN 2 Rebang Tangkas</p>
                  <p className="font-bold underline">
                    Drs. H. Mulyadi, M.M.<br />
                    <span className="font-normal text-[10px]">NIP. 19700318 199503 1 002</span>
                  </p>
                </div>
                <div className="text-center space-y-12">
                  <p>
                    Rebang Tangkas, {formatDateIndoDateOnly(printTanggalCetakLms)}<br />
                    Guru Mata Pelajaran PAI & Budi Pekerti
                  </p>
                  <p className="font-bold underline">
                    Sadiqul Alim, S.Pd.I., M.Pd.<br />
                    <span className="font-normal text-[10px]">NIP. 19790917 201407 1 004</span>
                  </p>
                </div>
              </div>

              {/* Footer Note */}
              <div className="pt-2 border-t border-slate-300 text-[8px] text-slate-500 flex justify-between items-center">
                <span>Dokumen Resmi Rekap Nilai Akademik PAI • UPT SMPN 2 Rebang Tangkas</span>
                <span>Dicetak pada: {formatDateIndoFull(printTanggalCetakLms)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification for Rekap Nilai */}
      {rekapToast && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-emerald-500/40 animate-slideDown max-w-md">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <p className="font-semibold">{rekapToast}</p>
        </div>
      )}

      {/* Inline Confirmation Modal (Reset / Hapus Nilai) */}
      {pendingDeleteRekap && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-slate-900">
                  Reset / Hapus Nilai Siswa?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Apakah Anda yakin ingin mengosongkan/menghapus nilai rekap milik <strong>{pendingDeleteRekap.siswaNama}</strong> ({pendingDeleteRekap.kelasId}) ke 0?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPendingDeleteRekap(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeConfirmDeleteRekap}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold rounded-xl transition cursor-pointer shadow-sm"
              >
                Ya, Reset Nilai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload & Import Rekap Nilai Modal */}
      {isUploadRekapOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-4 sm:p-6 shadow-2xl space-y-4 text-left border border-slate-200 max-h-[92dvh] flex flex-col">
            <div className="flex items-start sm:items-center justify-between gap-2 border-b border-slate-100 pb-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 bg-blue-100 text-blue-700 rounded-xl shrink-0">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                    Upload &amp; Impor Rekap Nilai PAI ({uploadTargetClass === "Semua" ? "Semua Kelas" : `Kelas ${uploadTargetClass}`})
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-500 font-medium">
                    Unggah file Excel (.xlsx/.xls), CSV, atau tempel data nilai untuk memperbarui rekap siswa secara massal
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsUploadRekapOpen(false);
                  setUploadRekapRawText("");
                  setUploadParsedRecords([]);
                  setUploadRekapError(null);
                  setUploadRekapSkippedInfo(null);
                  lastRekapMatrixRef.current = null;
                  lastRekapSheetsRef.current = null;
                }}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto pr-1 flex-1 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <label
                    htmlFor="modal-pilih-kelas-rekap"
                    className="block font-extrabold text-slate-800 text-xs"
                  >
                    Pilih Kelas Target Upload Nilai
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Pilih kelas agar template dan data unggahan tanpa kolom Kelas diarahkan ke kelas tersebut.
                  </p>
                </div>
                <select
                  id="modal-pilih-kelas-rekap"
                  value={uploadTargetClass}
                  onChange={(e) => {
                    const nextCls = e.target.value;
                    setUploadTargetClass(nextCls);
                    if (lastRekapSheetsRef.current) {
                      parseRekapSheetList(lastRekapSheetsRef.current, nextCls);
                    } else if (lastRekapMatrixRef.current) {
                      parseRekapMatrixRows(lastRekapMatrixRef.current, nextCls);
                    } else if (uploadRekapRawText.trim() && !uploadRekapRawText.startsWith("File Excel:")) {
                      parseRekapTextData(uploadRekapRawText, nextCls);
                    }
                  }}
                  className="px-3 py-2 rounded-xl border border-blue-300 bg-white text-xs font-extrabold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer w-full sm:w-auto min-w-0 shrink-0"
                >
                  <option value="Semua">Semua Kelas (Sesuai Kolom / Data Siswa)</option>
                  {availableClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.nama} ({cls.studentCount} Siswa)
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3.5 bg-blue-50/70 border border-blue-200/70 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <span className="font-bold text-blue-950 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4 h-4 text-blue-700" />
                    Mendukung Template & File Hasil Ekspor ERapor
                  </span>
                  <p className="text-[11px] text-blue-800 leading-relaxed">
                    Kolom: <code className="bg-blue-100 px-1 py-0.5 rounded font-mono font-bold">NISN, Nama Siswa, Kelas, Kuis, Tugas, Diskusi, PTS, PAS, Hafalan, Sholat, Wudhu</code>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadTemplateRekapXls}
                    className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition cursor-pointer text-xs"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-amber-300" />
                    <span>Template XLS</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadTemplateRekapCsv}
                    className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-bold border border-slate-300 rounded-lg shadow-xs flex items-center gap-1 transition cursor-pointer text-xs"
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-600" />
                    <span>Template CSV</span>
                  </button>
                </div>
              </div>

              <div className="flex border-b border-slate-200">
                <button
                  type="button"
                  onClick={() => setUploadRekapTab("file")}
                  className={`py-2 px-4 font-bold border-b-2 transition flex items-center gap-1.5 ${
                    uploadRekapTab === "file"
                      ? "border-blue-600 text-blue-700"
                      : "border-transparent text-slate-400 hover:text-slate-600"
                  }`}
                >
                  <FileUp className="w-4 h-4" />
                  <span>Pilih Berkas Excel / CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUploadRekapTab("paste")}
                  className={`py-2 px-4 font-bold border-b-2 transition flex items-center gap-1.5 ${
                    uploadRekapTab === "paste"
                      ? "border-blue-600 text-blue-700"
                      : "border-transparent text-slate-400 hover:text-slate-600"
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  <span>Tempel Data dari Excel</span>
                </button>
              </div>

              {uploadRekapTab === "file" ? (
                <div className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-6 text-center space-y-3 bg-slate-50/50 transition">
                  <div className="p-3 bg-blue-100 text-blue-700 rounded-full w-12 h-12 mx-auto flex items-center justify-center">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="block font-bold text-slate-800 text-sm">
                      Pilih berkas nilai (.xlsx, .xls, .ods, .csv, atau .txt)
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Bisa langsung mengunggah file hasil Unduh Template, Ekspor ERapor, atau file Excel multi-sheet
                    </span>
                  </div>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.xlsm,.xlsb,.ods,.csv,.txt"
                    onChange={handleUploadRekapFile}
                    className="block w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-blue-600 file:text-white hover:file:bg-blue-700 file:cursor-pointer cursor-pointer"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="block font-bold text-slate-700">
                    Tempel Baris Data Nilai (Salin dari Excel / Google Sheets):
                  </label>
                  <textarea
                    rows={5}
                    value={uploadRekapRawText}
                    onChange={(e) => {
                      lastRekapSheetsRef.current = null;
                      lastRekapMatrixRef.current = null;
                      setUploadRekapRawText(e.target.value);
                      parseRekapTextData(e.target.value);
                    }}
                    placeholder={"0098765431\tAhmad Fauzi\tVII-A\t85\t88\t84\t82\t86\t90\t88\t89"}
                    className="w-full p-3 font-mono text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              )}

              {uploadRekapError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-medium">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{uploadRekapError}</span>
                  </div>
                  {uploadTargetClass !== "Semua" && (lastRekapSheetsRef.current || lastRekapMatrixRef.current || uploadRekapRawText.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setUploadTargetClass("Semua");
                        if (lastRekapSheetsRef.current) {
                          parseRekapSheetList(lastRekapSheetsRef.current, "Semua");
                        } else if (lastRekapMatrixRef.current) {
                          parseRekapMatrixRows(lastRekapMatrixRef.current, "Semua");
                        } else if (uploadRekapRawText.trim()) {
                          parseRekapTextData(uploadRekapRawText, "Semua");
                        }
                      }}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg shrink-0 cursor-pointer"
                    >
                      Muat Semua Kelas dari Berkas
                    </button>
                  )}
                </div>
              )}

              {uploadRekapSkippedInfo && !uploadRekapError && (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-medium">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                    <span>{uploadRekapSkippedInfo}</span>
                  </div>
                  {(lastRekapSheetsRef.current || lastRekapMatrixRef.current || uploadRekapRawText.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setUploadTargetClass("Semua");
                        if (lastRekapSheetsRef.current) {
                          parseRekapSheetList(lastRekapSheetsRef.current, "Semua");
                        } else if (lastRekapMatrixRef.current) {
                          parseRekapMatrixRows(lastRekapMatrixRef.current, "Semua");
                        } else if (uploadRekapRawText.trim()) {
                          parseRekapTextData(uploadRekapRawText, "Semua");
                        }
                      }}
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-lg shrink-0 cursor-pointer"
                    >
                      Muat Semua Kelas dari Berkas
                    </button>
                  )}
                </div>
              )}

              {uploadParsedRecords.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Pratinjau Data Nilai ({uploadParsedRecords.length} Siswa Siap Disimpan)
                  </span>
                  <div className="max-h-52 overflow-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead className="bg-slate-100 text-slate-600 font-bold sticky top-0">
                        <tr>
                          <th className="p-2">No</th>
                          <th className="p-2">NISN</th>
                          <th className="p-2">Nama Siswa</th>
                          <th className="p-2">Kelas</th>
                          <th className="p-2 text-center min-w-[54px]">Kuis</th>
                          <th className="p-2 text-center min-w-[54px]">Tugas</th>
                          <th className="p-2 text-center min-w-[54px]">Diskusi</th>
                          <th className="p-2 text-center min-w-[54px]">PTS</th>
                          <th className="p-2 text-center min-w-[54px]">PAS</th>
                          <th className="p-2 text-center min-w-[58px]">Hafalan</th>
                          <th className="p-2 text-center min-w-[54px]">Sholat</th>
                          <th className="p-2 text-center min-w-[54px]">Wudhu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {uploadParsedRecords.map((rec, idx) => (
                          <tr key={`${rec.siswaNisn}-${idx}`} className="hover:bg-slate-50">
                            <td className="p-2 text-slate-400 font-bold">{idx + 1}</td>
                            <td className="p-2 font-mono font-bold text-slate-800">{rec.siswaNisn}</td>
                            <td className="p-2 font-bold text-slate-900">{rec.siswaNama}</td>
                            <td className="p-2">
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold">
                                {rec.kelasId}
                              </span>
                            </td>
                            <td className="p-2 text-center text-xs font-extrabold text-slate-900 tabular-nums">{rec.formatifKuis}</td>
                            <td className="p-2 text-center text-xs font-extrabold text-slate-900 tabular-nums">{rec.formatifTugas}</td>
                            <td className="p-2 text-center text-xs font-extrabold text-slate-900 tabular-nums">{rec.formatifDiskusi}</td>
                            <td className="p-2 text-center text-xs font-extrabold text-slate-900 tabular-nums">{rec.sumatifPts}</td>
                            <td className="p-2 text-center text-xs font-extrabold text-slate-900 tabular-nums">{rec.sumatifPas}</td>
                            <td className="p-2 text-center text-xs font-extrabold text-emerald-700 tabular-nums">{rec.hafalanJuzAmmaScore}</td>
                            <td className="p-2 text-center text-xs font-extrabold text-slate-900 tabular-nums">{rec.praktikSholat}</td>
                            <td className="p-2 text-center text-xs font-extrabold text-slate-900 tabular-nums">{rec.praktikWudhu}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 shrink-0">
              <span className="text-slate-400 text-[11px] font-medium">
                {uploadParsedRecords.length > 0
                  ? `${uploadParsedRecords.length} nilai siswa siap diperbarui.`
                  : "Pilih file atau tempel data terlebih dahulu."}
              </span>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsUploadRekapOpen(false);
                    setUploadRekapRawText("");
                    setUploadParsedRecords([]);
                    setUploadRekapError(null);
                    setUploadRekapSkippedInfo(null);
                    lastRekapMatrixRef.current = null;
                    lastRekapSheetsRef.current = null;
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition text-xs"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={uploadParsedRecords.length === 0}
                  onClick={handleConfirmUploadRekap}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-bold rounded-xl shadow-md transition flex items-center gap-1.5 text-xs"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan Nilai ({uploadParsedRecords.length} Siswa)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
