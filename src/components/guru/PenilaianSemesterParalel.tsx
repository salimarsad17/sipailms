/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from "react";
import {
  Plus,
  Edit2,
  Trash2,
  Search,
  FileSpreadsheet,
  Printer,
  Check,
  X,
  Filter,
  BookOpen,
  Award,
  AlertCircle,
  CheckCircle2,
  Sliders,
  Download,
  Users,
  Calendar,
  Layers,
  Info,
  Zap,
  Target,
  Sparkles,
  RotateCcw,
  RefreshCw,
  Copy,
  AlertTriangle,
  Save,
  Wand2,
  CalendarDays,
  ExternalLink,
  Upload,
  FileUp,
  FileText
} from "lucide-react";
import * as XLSX from "xlsx";
import { Siswa, NilaiSemesterParalel, Kelas, RekapNilaiTotal } from "../../types";
import { LOGO_WAY_KANAN } from "../../assets/logoWayKananBase64";

interface PenilaianSemesterParalelProps {
  students: Siswa[];
  classes: Kelas[];
  nilaiParalelList: NilaiSemesterParalel[];
  onUpdateNilaiParalelList: (newList: NilaiSemesterParalel[]) => void;
  rekapNilai?: RekapNilaiTotal[];
}

export default function PenilaianSemesterParalel({
  students,
  classes,
  nilaiParalelList,
  onUpdateNilaiParalelList,
  rekapNilai
}: PenilaianSemesterParalelProps) {
  // Navigation & Filtering state
  const [selectedSemester, setSelectedSemester] = useState<"1" | "2">("1");
  const [selectedKelasParalel, setSelectedKelasParalel] = useState<string>("Semua");
  const [selectedMapel, setSelectedMapel] = useState<string>("PAI dan Budi Pekerti");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // CRUD Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingRecord, setEditingRecord] = useState<NilaiSemesterParalel | null>(null);

  // Print Mode State
  const [isPrintViewOpen, setIsPrintViewOpen] = useState<boolean>(false);
  const [printTanggalCetak, setPrintTanggalCetak] = useState<string>(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  });

  // Default initial dates array for UH 1 to 10
  const defaultUhDates = [
    "2026-07-20", "2026-08-03", "2026-08-18", "2026-09-01", "2026-09-15",
    "2026-09-29", "2026-10-13", "2026-10-27", "2026-11-10", "2026-11-24"
  ];

  // Default initial dates array for Tugas (T 1 to 5)
  const defaultTDates = [
    "2026-07-27", "2026-08-25", "2026-09-22", "2026-10-20", "2026-11-17"
  ];

  // Helper to ensure 10 UH dates array
  const ensure10UhDates = (dates?: string[]): string[] => {
    const arr = Array.isArray(dates) ? [...dates] : [];
    return Array.from({ length: 10 }, (_, i) => arr[i] || defaultUhDates[i] || "");
  };

  // Helper to ensure 5 Tugas dates array
  const ensure5TDates = (dates?: string[], fallbackUhDates?: string[]): string[] => {
    const arr = Array.isArray(dates) ? [...dates] : [];
    return Array.from({ length: 5 }, (_, i) => arr[i] || (fallbackUhDates && fallbackUhDates[10 + i]) || defaultTDates[i] || "");
  };

  // Helper to ensure 10 UH scores
  const ensure10Uh = (list?: number[]): number[] => {
    const arr = Array.isArray(list) ? [...list] : [];
    return Array.from({ length: 10 }, (_, i) => (typeof arr[i] === "number" ? arr[i] : 80));
  };

  // Helper to ensure 5 Tugas scores (with backward compatibility for previous 12 UH list)
  const ensure5T = (tList?: number[], uhList?: number[]): number[] => {
    if (Array.isArray(tList) && tList.length >= 5) {
      return tList.slice(0, 5);
    }
    const arr = Array.isArray(tList) ? [...tList] : [];
    const fb0 = (uhList && typeof uhList[10] === "number") ? uhList[10] : 82;
    const fb1 = (uhList && typeof uhList[11] === "number") ? uhList[11] : 85;
    return [
      typeof arr[0] === "number" ? arr[0] : fb0,
      typeof arr[1] === "number" ? arr[1] : fb1,
      typeof arr[2] === "number" ? arr[2] : 85,
      typeof arr[3] === "number" ? arr[3] : 85,
      typeof arr[4] === "number" ? arr[4] : 85
    ];
  };

  // Helper to get Indonesian day name and info
  const getDayInfo = (dateStr?: string) => {
    if (!dateStr) return { dayName: "-", isWeekend: false, isSunday: false, isSaturday: false, formatted: "Belum diatur" };
    try {
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        const dayIndex = d.getDay(); // 0 is Sunday, 6 is Saturday
        const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
        const dayName = days[dayIndex] || "-";
        const isSunday = dayIndex === 0;
        const isSaturday = dayIndex === 6;
        const isWeekend = isSunday || isSaturday;
        const formatted = d.toLocaleDateString("id-ID", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric"
        });
        return { dayName, isWeekend, isSunday, isSaturday, formatted };
      }
    } catch {}
    return { dayName: "-", isWeekend: false, isSunday: false, isSaturday: false, formatted: dateStr };
  };

  // Helper to add days skipping weekends if desired
  const addDaysToDate = (dateStr: string, days: number, skipWeekend: boolean = true): string => {
    if (!dateStr) return "";
    try {
      const parts = dateStr.split("-");
      if (parts.length !== 3) return dateStr;
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      d.setDate(d.getDate() + days);
      
      if (skipWeekend) {
        if (d.getDay() === 0) {
          d.setDate(d.getDate() + 1); // Minggu -> Senin
        } else if (d.getDay() === 6) {
          d.setDate(d.getDate() + 2); // Sabtu -> Senin
        }
      }
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    } catch {
      return dateStr;
    }
  };

  // Form State for Add/Edit
  const [formData, setFormData] = useState<{
    id: string;
    siswaNisn: string;
    siswaNama: string;
    kelasParalel: string;
    semester: "1" | "2";
    mapel: string;
    uhList: number[];
    tList: number[];
    uhDates: string[];
    tDates: string[];
    pts: number;
    ptsDate: string;
    pas: number;
    pasDate: string;
    kkm: number;
  }>({
    id: "",
    siswaNisn: "",
    siswaNama: "",
    kelasParalel: "7A",
    semester: "1",
    mapel: "PAI dan Budi Pekerti",
    uhList: [80, 85, 78, 82, 90, 88, 75, 80, 84, 86],
    tList: [85, 88, 86, 90, 88],
    uhDates: [...defaultUhDates],
    tDates: [...defaultTDates],
    pts: 80,
    ptsDate: "2026-10-05",
    pas: 85,
    pasDate: "2026-12-15",
    kkm: 75
  });

  // Quick Inline Table Edit Mode (Enabled by default for maximum speed)
  const [isQuickEditMode, setIsQuickEditMode] = useState<boolean>(true);
  // Responsive mobile view mode ("cards" vs "table")
  const [mobileViewMode, setMobileViewMode] = useState<"cards" | "table">("cards");
  const [expandedMobileCardId, setExpandedMobileCardId] = useState<string | null>(null);
  const [pendingConfirmAction, setPendingConfirmAction] = useState<{
    type: "delete" | "reset";
    id: string;
    nama: string;
  } | null>(null);

  // Batch Date Setter Modal State
  const [isBatchDateModalOpen, setIsBatchDateModalOpen] = useState<boolean>(false);
  const [batchUhDates, setBatchUhDates] = useState<string[]>([...defaultUhDates]);
  const [batchTDates, setBatchTDates] = useState<string[]>([...defaultTDates]);
  const [batchPtsDate, setBatchPtsDate] = useState<string>("2026-10-05");
  const [batchPasDate, setBatchPasDate] = useState<string>("2026-12-15");
  const [batchDateScope, setBatchDateScope] = useState<"current" | "level" | "all">("current");
  const [filterUhTab, setFilterUhTab] = useState<"all" | "uh" | "tugas" | "ujian">("all");
  const [showAutoRoutine, setShowAutoRoutine] = useState<boolean>(false);
  const [autoGenTarget, setAutoGenTarget] = useState<"uh" | "tugas">("uh");
  const [autoGenStartDate, setAutoGenStartDate] = useState<string>("2026-07-20");
  const [autoGenInterval, setAutoGenInterval] = useState<number>(14);
  const [autoGenSkipWeekend, setAutoGenSkipWeekend] = useState<boolean>(true);

  // Batch Score Setter Modal State
  const [isBatchScoreModalOpen, setIsBatchScoreModalOpen] = useState<boolean>(false);
  const [batchScoreTarget, setBatchScoreTarget] = useState<string>("all_formatif"); // "all_formatif" | "all_uh" | "all_t" | "uh1".."uh10" | "t1".."t5" | "pts" | "pas"
  const [batchScoreVal, setBatchScoreVal] = useState<number>(85);

  // Upload Nilai Modal States
  const [isUploadNilaiModalOpen, setIsUploadNilaiModalOpen] = useState<boolean>(false);
  const [uploadTab, setUploadTab] = useState<"file" | "paste">("file");
  const [uploadRawText, setUploadRawText] = useState<string>("");
  const [uploadParsedList, setUploadParsedList] = useState<NilaiSemesterParalel[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadTargetKelas, setUploadTargetKelas] = useState<string>("Semua");
  const lastUploadMatrixRef = React.useRef<unknown[][] | null>(null);

  const normalizeNisnMatch = (raw?: string): string => {
    const digits = (raw || "").replace(/[^0-9]/g, "");
    return digits ? digits.replace(/^0+/, "") || "0" : (raw || "").trim().toLowerCase();
  };

  const normalizeNameKey = (raw?: string): string =>
    (raw || "").trim().toLowerCase().replace(/\s+/g, " ");

  // Inline Direct Table Edit Handler
  const handleInlineScoreChange = (
    rec: NilaiSemesterParalel,
    field: "uh" | "t" | "pts" | "pas",
    index: number,
    newVal: number
  ) => {
    const score = isNaN(newVal) ? 0 : Math.min(100, Math.max(0, newVal));
    const recNisnKey = normalizeNisnMatch(rec.siswaNisn) || (rec.siswaNisn || "").trim();
    const updatedList = [...nilaiParalelList];
    const existingIdx = updatedList.findIndex(
      (r) =>
        r.id === rec.id ||
        ((normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim()) === recNisnKey &&
          isClassMatch(r.kelasParalel, rec.kelasParalel) &&
          r.semester === rec.semester &&
          r.mapel === rec.mapel)
    );

    let targetRec: NilaiSemesterParalel;
    if (existingIdx >= 0) {
      targetRec = { ...updatedList[existingIdx], isDeleted: false };
    } else {
      targetRec = { ...rec, isDeleted: false };
    }

    targetRec.uhList = ensure10Uh(targetRec.uhList);
    targetRec.tList = ensure5T(targetRec.tList, targetRec.uhList);

    if (field === "uh") {
      const newUh = [...targetRec.uhList];
      newUh[index] = score;
      targetRec.uhList = newUh;
    } else if (field === "t") {
      const newT = [...(targetRec.tList || [])];
      newT[index] = score;
      targetRec.tList = newT;
    } else if (field === "pts") {
      targetRec.pts = score;
    } else if (field === "pas") {
      targetRec.pas = score;
    }

    if (existingIdx >= 0) {
      updatedList[existingIdx] = targetRec;
    } else {
      updatedList.push(targetRec);
    }

    onUpdateNilaiParalelList(updatedList);
  };

  // Batch Fill UH/T/PTS/PAS Scores for entire class
  const handleSaveBatchScores = (e: React.FormEvent) => {
    e.preventDefault();
    const safeBatchVal = isNaN(batchScoreVal) ? 0 : Math.min(100, Math.max(0, batchScoreVal));
    const updatedList = [...nilaiParalelList];

    activeRecords.forEach((rec) => {
      const recNisn = (rec.siswaNisn || "").trim();
      const index = updatedList.findIndex(
        (r) =>
          r.id === rec.id ||
          ((r.siswaNisn || "").trim() === recNisn &&
            r.semester === rec.semester &&
            r.mapel === rec.mapel)
      );
      const targetRec = index >= 0 ? { ...updatedList[index], isDeleted: false } : { ...rec, isDeleted: false };
      targetRec.uhList = ensure10Uh(targetRec.uhList);
      targetRec.tList = ensure5T(targetRec.tList, targetRec.uhList);

      if (batchScoreTarget === "all_formatif") {
        targetRec.uhList = Array(10).fill(safeBatchVal);
        targetRec.tList = Array(5).fill(safeBatchVal);
      } else if (batchScoreTarget === "all_uh") {
        targetRec.uhList = Array(10).fill(safeBatchVal);
      } else if (batchScoreTarget === "all_t") {
        targetRec.tList = Array(5).fill(safeBatchVal);
      } else if (batchScoreTarget.startsWith("uh")) {
        const uhIdx = parseInt(batchScoreTarget.replace("uh", ""), 10) - 1;
        if (uhIdx >= 0 && uhIdx < 10) {
          const newUh = [...targetRec.uhList];
          newUh[uhIdx] = safeBatchVal;
          targetRec.uhList = newUh;
        }
      } else if (batchScoreTarget.startsWith("t")) {
        const tIdx = parseInt(batchScoreTarget.replace("t", ""), 10) - 1;
        if (tIdx >= 0 && tIdx < 5) {
          const newT = [...targetRec.tList];
          newT[tIdx] = safeBatchVal;
          targetRec.tList = newT;
        }
      } else if (batchScoreTarget === "pts") {
        targetRec.pts = safeBatchVal;
      } else if (batchScoreTarget === "pas") {
        targetRec.pas = safeBatchVal;
      }

      if (index >= 0) {
        updatedList[index] = targetRec;
      } else {
        updatedList.push(targetRec);
      }
    });

    onUpdateNilaiParalelList(updatedList);
    setIsBatchScoreModalOpen(false);
    showToast(`Berhasil menerapkan nilai ${safeBatchVal} untuk seluruh siswa Kelas ${selectedKelasParalel}`);
  };

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Helper to normalize and match class IDs flexibly (e.g. VII-A, Kelas 7 A, 7A -> 7A)
  const normalizeClassId = (rawId?: string): string => {
    if (!rawId) return "";
    let cleaned = rawId
      .toUpperCase()
      .trim()
      .replace(/^(KELAS|ROMBEL|KLS)\s+/i, "");
    cleaned = cleaned
      .replace(/\bVIII\b/g, "8")
      .replace(/^VIII(?=[\s\-._A-Z0-9])/g, "8")
      .replace(/\bVII\b/g, "7")
      .replace(/^VII(?=[\s\-._A-Z0-9])/g, "7")
      .replace(/\bIX\b/g, "9")
      .replace(/^IX(?=[\s\-._A-Z0-9])/g, "9");
    return cleaned.replace(/[\s\-._]+/g, "");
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

  // Available parallel classes dynamically derived strictly ONLY from Data Kelas (classes)
  const availableClassesList = useMemo(() => {
    const list: { id: string; nama: string; studentCount: number }[] = [];
    const addedKeys = new Set<string>();

    // Strictly ONLY from Data Kelas (classes)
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

  // Group parallel classes by grade level (Kelas 7, Kelas 8, Kelas 9, or others)
  const parallelClassGroups = useMemo(() => {
    const g7: typeof availableClassesList = [];
    const g8: typeof availableClassesList = [];
    const g9: typeof availableClassesList = [];
    const gOther: typeof availableClassesList = [];

    availableClassesList.forEach((item) => {
      const norm = normalizeClassId(item.id);
      const upper = (item.id + " " + item.nama).toUpperCase();
      if (norm.startsWith("7") || upper.includes("VII") || upper.includes("7")) {
        g7.push(item);
      } else if (norm.startsWith("8") || upper.includes("VIII") || upper.includes("8")) {
        g8.push(item);
      } else if (norm.startsWith("9") || upper.includes("IX") || upper.includes("9")) {
        g9.push(item);
      } else {
        gOther.push(item);
      }
    });

    const groups: { level: string; items: typeof availableClassesList }[] = [];
    if (g7.length > 0) groups.push({ level: "Kelas 7", items: g7 });
    if (g8.length > 0) groups.push({ level: "Kelas 8", items: g8 });
    if (g9.length > 0) groups.push({ level: "Kelas 9", items: g9 });
    if (gOther.length > 0) groups.push({ level: "Kelas Khusus / Lainnya", items: gOther });

    return groups;
  }, [availableClassesList]);

  // Ensure selectedKelasParalel resets to 'Semua' if the currently selected class is deleted/removed from Data Kelas
  useEffect(() => {
    if (selectedKelasParalel !== "Semua") {
      const exists = (classes || []).some((c) => isClassMatch(c.id, selectedKelasParalel));
      if (!exists) {
        setSelectedKelasParalel("Semua");
      }
    }
  }, [classes, selectedKelasParalel]);

  // Compatibility array for allParallelClasses
  const allParallelClasses = useMemo(() => {
    return parallelClassGroups.map((g) => ({
      level: g.level,
      items: g.items.map((i) => i.id),
    }));
  }, [parallelClassGroups]);

  const mapelOptions = [
    "PAI dan Budi Pekerti",
    "Al-Qur'an Hadis",
    "Akidah Akhlak",
    "Fiqih",
    "Sejarah Kebudayaan Islam"
  ];

  // Helper to compute average of Formatif (UH 1-10 and T 1-5)
  const computeRerataFormatif = (uhList?: number[], tList?: number[]): number => {
    const safeUh = ensure10Uh(uhList);
    const safeT = ensure5T(tList, uhList);
    const all = [...safeUh, ...safeT];
    const validScores = all.filter((s) => s > 0);
    if (validScores.length === 0) return 0;
    const sum = validScores.reduce((acc, curr) => acc + curr, 0);
    return Math.round(sum / validScores.length);
  };

  // Backward compatible alias for computeRerataUH
  const computeRerataUH = (uhList?: number[], tList?: number[]): number => {
    return computeRerataFormatif(uhList, tList);
  };

  // Helper to compute final grade
  const computeNilaiAkhir = (rerataUH: number, pts: number, pas: number): number => {
    if (rerataUH === 0 && pts === 0 && pas === 0) return 0;
    return Math.round((rerataUH + pts + pas) / 3);
  };

  // Helper to apply score text color based on 75 boundary
  // >= 75 is Black ('text-slate-900 font-bold')
  // < 75 is Red ('text-red-600 font-extrabold bg-red-50 px-1 py-0.5 rounded border border-red-200')
  const getScoreTextStyle = (score: number, kkm: number = 75): string => {
    if (score === 0) return "text-slate-400 font-normal";
    if (score >= kkm) {
      return "text-slate-900 font-bold";
    }
    return "text-red-600 font-extrabold bg-red-50/90 px-1 py-0.5 rounded border border-red-200/80";
  };

  const formatDateShort = (dateStr?: string) => {
    if (!dateStr) return "";
    const parts = dateStr.split("-");
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}`;
    }
    return dateStr;
  };

  const formatDateFullIndo = (dateStr?: string) => {
    if (!dateStr) return "-";
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
    } catch {
      return dateStr;
    }
  };

  const formatDateIndoLong = (dateStr?: string) => {
    if (!dateStr) return "-";
    try {
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        return d.toLocaleDateString("id-ID", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric"
        });
      }
      const d = new Date(dateStr);
      return d.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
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
          year: "numeric"
        });
      }
      const d = new Date(dateStr);
      return d.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric"
      });
    } catch {
      return dateStr;
    }
  };

  // Sync / generate records from DATA SISWA while preserving uploaded records
  const activeRecords = useMemo(() => {
    const validClassIds = (classes || []).map((c) => c.id);
    if (validClassIds.length === 0) return [];

    // Get students matching registered classes in Data Kelas and selected parallel class
    const matchingStudents = (students || []).filter((st) => {
      const isRegistered = validClassIds.some((cId) => isClassMatch(st.kelasId, cId));
      if (!isRegistered) return false;
      if (selectedKelasParalel === "Semua") return true;
      return isClassMatch(st.kelasId, selectedKelasParalel);
    });

    // Include stored records matching semester & mapel (preserving uploaded records even for external/newly imported students)
    let list = nilaiParalelList.filter((r) => {
      const isRegistered =
        validClassIds.some((cId) => isClassMatch(r.kelasParalel, cId)) ||
        r.id?.startsWith("nil_upl_");
      if (!isRegistered) return false;

      return (
        !r.isDeleted &&
        r.semester === selectedSemester &&
        (selectedKelasParalel === "Semua" || isClassMatch(r.kelasParalel, selectedKelasParalel)) &&
        r.mapel === selectedMapel
      );
    });

    // If some students from DATA SISWA are not in record list, auto-create initial entries unless previously deleted
    matchingStudents.forEach((st, idx) => {
      const stNisnKey = normalizeNisnMatch(st.nisn) || (st.nisn || "").trim();
      const wasDeleted = nilaiParalelList.some(
        (r) =>
          r.isDeleted &&
          (normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim()) === stNisnKey &&
          r.semester === selectedSemester &&
          r.mapel === selectedMapel
      );
      if (wasDeleted) return; // Do NOT resurrect deleted student!

      const exists = list.some(
        (r) => (normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim()) === stNisnKey
      );
      if (!exists) {
        const baseScore = 78 + ((idx * 3) % 15);
        const newRecord: NilaiSemesterParalel = {
          id: `nil_${st.nisn}_sem${selectedSemester}_${st.kelasId || "VII-A"}`,
          siswaNisn: st.nisn,
          siswaNama: st.nama,
          kelasParalel: st.kelasId || (selectedKelasParalel === "Semua" ? (availableClassesList[0]?.id || "VII-A") : selectedKelasParalel),
          semester: selectedSemester,
          mapel: selectedMapel,
          uhList: [80, 82, 85, 88, 90, 84, 82, 85, 86, 84], // 10 UH grades
          tList: [85, 88, 86, 90, 88], // 5 Tugas grades
          uhDates: [...defaultUhDates],
          tDates: [...defaultTDates],
          pts: Math.min(95, baseScore + 1),
          ptsDate: "2026-10-05",
          pas: Math.min(96, baseScore + 3),
          pasDate: "2026-12-15",
          kkm: 75
        };
        list.push(newRecord);
      }
    });

    // Ensure dates exist, student names & class match Data Siswa, and deduplicate by normalized (nisn, semester, mapel)
    const dedupMap = new Map<string, NilaiSemesterParalel>();
    list.forEach((r) => {
      const rNisnKey = normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim();
      const matchSt = students.find(
        (st) => (normalizeNisnMatch(st.nisn) || (st.nisn || "").trim()) === rNisnKey
      );
      const canonicalClass =
        availableClassesList.find((c) => isClassMatch(c.id, matchSt?.kelasId || r.kelasParalel))?.id ||
        matchSt?.kelasId ||
        r.kelasParalel;

      const normalizedRec: NilaiSemesterParalel = {
        ...r,
        siswaNisn: matchSt ? matchSt.nisn : r.siswaNisn,
        siswaNama: matchSt ? matchSt.nama : r.siswaNama,
        kelasParalel: canonicalClass,
        uhList: ensure10Uh(r.uhList),
        tList: ensure5T(r.tList, r.uhList),
        uhDates: ensure10UhDates(r.uhDates),
        tDates: ensure5TDates(r.tDates, r.uhDates),
        ptsDate: r.ptsDate || "2026-10-05",
        pasDate: r.pasDate || "2026-12-15"
      };
      const key = `${rNisnKey}::${r.semester}::${r.mapel}`;
      dedupMap.set(key, normalizedRec);
    });
    list = Array.from(dedupMap.values());

    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      list = list.filter(
        (r) =>
          r.siswaNama.toLowerCase().includes(query) ||
          r.siswaNisn.toLowerCase().includes(query) ||
          r.kelasParalel.toLowerCase().includes(query)
      );
    }

    return list.sort((a, b) => a.siswaNama.localeCompare(b.siswaNama, "id", { sensitivity: "base" }));
  }, [students, nilaiParalelList, selectedSemester, selectedKelasParalel, selectedMapel, searchQuery, classes, availableClassesList]);

  // Automatic persistence of missing students in nilaiParalelList
  useEffect(() => {
    if (!students || students.length === 0) return;
    const validClassIds = (classes || []).map((c) => c.id);
    if (validClassIds.length === 0) return;

    let needsUpdate = false;
    const updatedList = [...nilaiParalelList];

    students.forEach((st, idx) => {
      // Must only persist for students in classes registered in Data Kelas
      if (!validClassIds.some((cId) => isClassMatch(st.kelasId, cId))) return;

      const stNisnKey = normalizeNisnMatch(st.nisn) || (st.nisn || "").trim();
      const exists = updatedList.some(
        (r) =>
          !r.isDeleted &&
          (normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim()) === stNisnKey &&
          r.semester === selectedSemester &&
          r.mapel === selectedMapel
      );
      if (!exists) {
        const wasDeleted = updatedList.some(
          (r) =>
            r.isDeleted &&
            (normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim()) === stNisnKey &&
            r.semester === selectedSemester &&
            r.mapel === selectedMapel
        );
        if (!wasDeleted) {
          needsUpdate = true;
          const baseScore = 78 + ((idx * 3) % 15);
          updatedList.push({
            id: `nil_${st.nisn}_sem${selectedSemester}_${st.kelasId}`,
            siswaNisn: st.nisn,
            siswaNama: st.nama,
            kelasParalel: st.kelasId,
            semester: selectedSemester,
            mapel: selectedMapel,
            uhList: [80, 82, 85, 88, 90, 84, 82, 85, 86, 84],
            tList: [85, 88, 86, 90, 88],
            uhDates: [...defaultUhDates],
            tDates: [...defaultTDates],
            pts: Math.min(95, baseScore + 1),
            ptsDate: "2026-10-05",
            pas: Math.min(96, baseScore + 3),
            pasDate: "2026-12-15",
            kkm: 75
          });
        }
      }
    });

    if (needsUpdate) {
      onUpdateNilaiParalelList(updatedList);
    }
  }, [students, selectedSemester, selectedMapel, classes, nilaiParalelList]);

  // List of records explicitly deleted for this parallel class & semester
  const deletedRecords = useMemo(() => {
    return nilaiParalelList.filter(
      (r) =>
        r.isDeleted &&
        r.semester === selectedSemester &&
        r.kelasParalel === selectedKelasParalel &&
        r.mapel === selectedMapel
    );
  }, [nilaiParalelList, selectedSemester, selectedKelasParalel, selectedMapel]);

  // Open modal for new record
  const handleOpenAddModal = () => {
    setEditingRecord(null);
    const existingRef = activeRecords[0];
    const initialStudent =
      students.find((s) => selectedKelasParalel === "Semua" || isClassMatch(s.kelasId, selectedKelasParalel)) ||
      students[0];
    const resolvedKelas =
      availableClassesList.find((c) => isClassMatch(c.id, initialStudent?.kelasId))?.id ||
      (selectedKelasParalel !== "Semua" ? selectedKelasParalel : availableClassesList[0]?.id || "VII-A");
    const initNisn = (initialStudent?.nisn || "").trim();
    const existingStudentRec = nilaiParalelList.find(
      (r) =>
        !r.isDeleted &&
        (r.siswaNisn || "").trim() === initNisn &&
        r.semester === selectedSemester &&
        r.mapel === selectedMapel
    );

    setFormData({
      id: existingStudentRec?.id || `nil_${initNisn || Date.now()}_sem${selectedSemester}_${resolvedKelas}`,
      siswaNisn: initialStudent?.nisn || "0091122334",
      siswaNama: initialStudent?.nama || "Siswa Baru",
      kelasParalel: resolvedKelas,
      semester: selectedSemester,
      mapel: selectedMapel,
      uhList: existingStudentRec ? ensure10Uh(existingStudentRec.uhList) : [80, 80, 80, 80, 80, 80, 80, 80, 80, 80],
      tList: existingStudentRec ? ensure5T(existingStudentRec.tList, existingStudentRec.uhList) : [85, 85, 85, 85, 85],
      uhDates: ensure10UhDates(existingStudentRec?.uhDates || existingRef?.uhDates),
      tDates: ensure5TDates(existingStudentRec?.tDates || existingRef?.tDates, existingStudentRec?.uhDates || existingRef?.uhDates),
      pts: existingStudentRec?.pts ?? 80,
      ptsDate: existingStudentRec?.ptsDate || existingRef?.ptsDate || "2026-10-05",
      pas: existingStudentRec?.pas ?? 80,
      pasDate: existingStudentRec?.pasDate || existingRef?.pasDate || "2026-12-15",
      kkm: existingStudentRec?.kkm || 75
    });
    setIsModalOpen(true);
  };

  // Open modal for editing record
  const handleOpenEditModal = (rec: NilaiSemesterParalel) => {
    setEditingRecord(rec);
    setFormData({
      id: rec.id,
      siswaNisn: rec.siswaNisn,
      siswaNama: rec.siswaNama,
      kelasParalel: rec.kelasParalel,
      semester: rec.semester,
      mapel: rec.mapel,
      uhList: ensure10Uh(rec.uhList),
      tList: ensure5T(rec.tList, rec.uhList),
      uhDates: ensure10UhDates(rec.uhDates),
      tDates: ensure5TDates(rec.tDates, rec.uhDates),
      pts: rec.pts,
      ptsDate: rec.ptsDate || "2026-10-05",
      pas: rec.pas,
      pasDate: rec.pasDate || "2026-12-15",
      kkm: rec.kkm || 75
    });
    setIsModalOpen(true);
  };

  // Open Batch Date Setter Modal
  const handleOpenBatchDateModal = (focusIndex?: number, targetType: "uh" | "tugas" = "uh") => {
    const ref = activeRecords[0];
    const safeUh = ensure10UhDates(ref?.uhDates);
    const safeT = ensure5TDates(ref?.tDates, ref?.uhDates);
    setBatchUhDates(safeUh);
    setBatchTDates(safeT);
    setBatchPtsDate(ref?.ptsDate || "2026-10-05");
    setBatchPasDate(ref?.pasDate || "2026-12-15");
    setBatchDateScope("current");
    setAutoGenTarget(targetType);
    setAutoGenStartDate(targetType === "uh" ? (safeUh[0] || "2026-07-20") : (safeT[0] || "2026-07-27"));
    if (focusIndex !== undefined) {
      if (targetType === "uh") setFilterUhTab("uh");
      else setFilterUhTab("tugas");
    } else {
      setFilterUhTab("all");
    }
    setIsBatchDateModalOpen(true);
  };

  // Helper actions for individual UH date editing
  const handleUpdateSingleUhDate = (index: number, val: string) => {
    const updated = [...batchUhDates];
    updated[index] = val;
    setBatchUhDates(updated);
  };

  const handleSetSingleUhToday = (index: number) => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    handleUpdateSingleUhDate(index, `${y}-${m}-${d}`);
  };

  const handleAddDaysToSingleUh = (index: number, days: number) => {
    const base = batchUhDates[index] || (index > 0 ? batchUhDates[index - 1] : new Date().toISOString().split("T")[0]);
    const nextDate = addDaysToDate(base, days, true);
    handleUpdateSingleUhDate(index, nextDate);
  };

  const handleCopyPrevUhDate = (index: number) => {
    if (index === 0) return;
    const prev = batchUhDates[index - 1];
    if (prev) {
      handleUpdateSingleUhDate(index, prev);
    }
  };

  const handleClearSingleUhDate = (index: number) => {
    handleUpdateSingleUhDate(index, "");
  };

  // Helper actions for individual Tugas (T) date editing
  const handleUpdateSingleTDate = (index: number, val: string) => {
    const updated = [...batchTDates];
    updated[index] = val;
    setBatchTDates(updated);
  };

  const handleSetSingleTToday = (index: number) => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    handleUpdateSingleTDate(index, `${y}-${m}-${d}`);
  };

  const handleAddDaysToSingleT = (index: number, days: number) => {
    const base = batchTDates[index] || (index > 0 ? batchTDates[index - 1] : new Date().toISOString().split("T")[0]);
    const nextDate = addDaysToDate(base, days, true);
    handleUpdateSingleTDate(index, nextDate);
  };

  const handleCopyPrevTDate = (index: number) => {
    if (index === 0) return;
    const prev = batchTDates[index - 1];
    if (prev) {
      handleUpdateSingleTDate(index, prev);
    }
  };

  const handleClearSingleTDate = (index: number) => {
    handleUpdateSingleTDate(index, "");
  };

  // Bulk date helpers
  const handleGenerateRoutineDates = () => {
    if (!autoGenStartDate) {
      showToast("Silakan tentukan tanggal mulai terlebih dahulu.");
      return;
    }
    const newDates: string[] = [];
    let curDate = autoGenStartDate;

    try {
      const parts = curDate.split("-");
      let d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      if (autoGenSkipWeekend) {
        if (d.getDay() === 0) d.setDate(d.getDate() + 1);
        else if (d.getDay() === 6) d.setDate(d.getDate() + 2);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        curDate = `${y}-${m}-${day}`;
      }
    } catch {}

    newDates.push(curDate);

    const count = autoGenTarget === "uh" ? 10 : 5;
    for (let i = 1; i < count; i++) {
      curDate = addDaysToDate(curDate, autoGenInterval, autoGenSkipWeekend);
      newDates.push(curDate);
    }

    if (autoGenTarget === "uh") {
      setBatchUhDates(newDates);
      showToast("Jadwal UH 1 s/d UH 10 berhasil dibuat secara otomatis!");
    } else {
      setBatchTDates(newDates);
      showToast("Jadwal Tugas 1 s/d T 5 berhasil dibuat secara otomatis!");
    }
  };

  const handleResetToDefaultDates = () => {
    setBatchUhDates([...defaultUhDates]);
    setBatchTDates([...defaultTDates]);
    setBatchPtsDate("2026-10-05");
    setBatchPasDate("2026-12-15");
    showToast("Tanggal evaluasi dikembalikan ke standar kalender.");
  };

  const handleClearAllUhDates = () => {
    setBatchUhDates(Array(10).fill(""));
    setBatchTDates(Array(5).fill(""));
    showToast("Semua tanggal UH 1 s/d 10 & Tugas 1 s/d 5 dikosongkan.");
  };

  const handleSetAllToToday = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    const todayStr = `${y}-${m}-${d}`;
    setBatchUhDates(Array(10).fill(todayStr));
    setBatchTDates(Array(5).fill(todayStr));
    showToast("Seluruh tanggal evaluasi UH 1-10 & T 1-5 diisi tanggal hari ini.");
  };

  // Save Batch Dates with Scope Support
  const handleSaveBatchDates = (e: React.FormEvent) => {
    e.preventDefault();
    let updatedList = [...nilaiParalelList];

    // Determine target classes based on batchDateScope
    let targetClasses: string[] = [selectedKelasParalel];
    if (batchDateScope === "level") {
      const currentLevel = selectedKelasParalel.charAt(0);
      const group = allParallelClasses.find((g) => g.level.includes(currentLevel));
      if (group) {
        targetClasses = group.items;
      }
    } else if (batchDateScope === "all") {
      targetClasses = allParallelClasses.flatMap((g) => g.items);
    }

    let countUpdated = 0;

    targetClasses.forEach((cls) => {
      const classStudents = students.filter((st) => normalizeClassId(st.kelasId) === cls);
      classStudents.forEach((st) => {
        countUpdated++;
        const index = updatedList.findIndex(
          (r) =>
            r.siswaNisn === st.nisn &&
            r.kelasParalel === cls &&
            r.semester === selectedSemester &&
            r.mapel === selectedMapel
        );

        if (index >= 0) {
          updatedList[index] = {
            ...updatedList[index],
            uhDates: [...batchUhDates],
            tDates: [...batchTDates],
            ptsDate: batchPtsDate,
            pasDate: batchPasDate
          };
        } else {
          updatedList.push({
            id: `nil_${st.nisn}_sem${selectedSemester}_${cls}`,
            siswaNisn: st.nisn,
            siswaNama: st.nama,
            kelasParalel: cls,
            semester: selectedSemester,
            mapel: selectedMapel,
            uhList: [80, 80, 80, 80, 80, 80, 80, 80, 80, 80],
            tList: [85, 85, 85, 85, 85],
            uhDates: [...batchUhDates],
            tDates: [...batchTDates],
            pts: 80,
            ptsDate: batchPtsDate,
            pas: 80,
            pasDate: batchPasDate,
            kkm: 75
          });
        }
      });
    });

    onUpdateNilaiParalelList(updatedList);
    setIsBatchDateModalOpen(false);

    if (batchDateScope === "all") {
      showToast(`Berhasil menerapkan tanggal evaluasi untuk SELURUH kelas paralel (${countUpdated} data siswa)`);
    } else if (batchDateScope === "level") {
      showToast(`Berhasil menerapkan tanggal evaluasi untuk Tingkat Kelas ${selectedKelasParalel.charAt(0)} (${countUpdated} data siswa)`);
    } else {
      showToast(`Berhasil menerapkan tanggal evaluasi untuk Kelas ${selectedKelasParalel} (${countUpdated} data siswa)`);
    }
  };

  // Handle student selection change in modal
  const handleSelectStudentChange = (nisn: string) => {
    const cleanNisn = nisn.trim();
    const selectedSiswa = students.find((s) => (s.nisn || "").trim() === cleanNisn);
    if (selectedSiswa) {
      const resolvedKelas =
        availableClassesList.find((c) => isClassMatch(c.id, selectedSiswa.kelasId))?.id ||
        selectedSiswa.kelasId ||
        formData.kelasParalel;

      const existingRec = !editingRecord
        ? nilaiParalelList.find(
            (r) =>
              !r.isDeleted &&
              (r.siswaNisn || "").trim() === cleanNisn &&
              r.semester === formData.semester &&
              r.mapel === formData.mapel
          )
        : null;

      setFormData((prev) => ({
        ...prev,
        id: existingRec ? existingRec.id : prev.id,
        siswaNisn: selectedSiswa.nisn,
        siswaNama: selectedSiswa.nama,
        kelasParalel: resolvedKelas,
        uhList: existingRec ? ensure10Uh(existingRec.uhList) : prev.uhList,
        tList: existingRec ? ensure5T(existingRec.tList, existingRec.uhList) : prev.tList,
        pts: existingRec ? existingRec.pts : prev.pts,
        pas: existingRec ? existingRec.pas : prev.pas,
      }));
    }
  };

  // Update specific UH value in modal form
  const handleUhChange = (index: number, val: number) => {
    const safeVal = isNaN(val) ? 0 : Math.min(100, Math.max(0, val));
    const newUh = [...formData.uhList];
    newUh[index] = safeVal;
    setFormData((prev) => ({ ...prev, uhList: newUh }));
  };

  // Update specific Tugas value in modal form
  const handleTChange = (index: number, val: number) => {
    const safeVal = isNaN(val) ? 0 : Math.min(100, Math.max(0, val));
    const newT = [...formData.tList];
    newT[index] = safeVal;
    setFormData((prev) => ({ ...prev, tList: newT }));
  };

  // Update specific UH Date in modal form
  const handleUhDateChange = (index: number, val: string) => {
    const newDates = [...formData.uhDates];
    newDates[index] = val;
    setFormData((prev) => ({ ...prev, uhDates: newDates }));
  };

  // Update specific Tugas Date in modal form
  const handleTDateChange = (index: number, val: string) => {
    const newDates = [...formData.tDates];
    newDates[index] = val;
    setFormData((prev) => ({ ...prev, tDates: newDates }));
  };

  // Save Add/Edit Record
  const handleSaveRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.siswaNama.trim()) {
      showToast("Nama siswa tidak boleh kosong!");
      return;
    }

    const resolvedKelas =
      availableClassesList.find((c) => isClassMatch(c.id, formData.kelasParalel))?.id ||
      (formData.kelasParalel === "Semua" ? availableClassesList[0]?.id || "VII-A" : formData.kelasParalel);

    const recordToSave: NilaiSemesterParalel = {
      ...formData,
      kelasParalel: resolvedKelas,
      isDeleted: false,
      uhList: ensure10Uh(formData.uhList).map((n) => (isNaN(Number(n)) ? 0 : Math.min(100, Math.max(0, Number(n))))),
      tList: ensure5T(formData.tList, formData.uhList).map((n) => (isNaN(Number(n)) ? 0 : Math.min(100, Math.max(0, Number(n))))),
      pts: isNaN(Number(formData.pts)) ? 0 : Math.min(100, Math.max(0, Number(formData.pts))),
      pas: isNaN(Number(formData.pas)) ? 0 : Math.min(100, Math.max(0, Number(formData.pas))),
      kkm: isNaN(Number(formData.kkm)) ? 75 : Math.min(100, Math.max(0, Number(formData.kkm)))
    };

    const formNisn = (recordToSave.siswaNisn || "").trim();
    const updatedList = [...nilaiParalelList];
    const index = updatedList.findIndex(
      (r) =>
        r.id === recordToSave.id ||
        ((r.siswaNisn || "").trim() === formNisn &&
          r.semester === recordToSave.semester &&
          r.mapel === recordToSave.mapel)
    );

    if (index >= 0) {
      updatedList[index] = recordToSave;
      showToast(`Berhasil menyimpan perubahan nilai ${recordToSave.siswaNama}`);
    } else {
      updatedList.push(recordToSave);
      showToast(`Berhasil menambahkan data nilai ${recordToSave.siswaNama}`);
    }

    onUpdateNilaiParalelList(updatedList);
    setIsModalOpen(false);
  };

  // Execute confirmed delete or reset (no window.confirm)
  const executeConfirmedAction = () => {
    if (!pendingConfirmAction) return;
    const { type, id, nama } = pendingConfirmAction;
    if (type === "delete") {
      let found = false;
      const updatedList = nilaiParalelList.map((r) => {
        if (
          r.id === id ||
          (r.siswaNama === nama &&
            (selectedKelasParalel === "Semua" || isClassMatch(r.kelasParalel, selectedKelasParalel)) &&
            r.semester === selectedSemester &&
            r.mapel === selectedMapel)
        ) {
          found = true;
          return { ...r, isDeleted: true };
        }
        return r;
      });

      if (!found) {
        const targetRec = activeRecords.find((r) => r.id === id || r.siswaNama === nama);
        if (targetRec) {
          updatedList.push({ ...targetRec, isDeleted: true });
        }
      }

      onUpdateNilaiParalelList(updatedList);
      showToast(`Data nilai ${nama} berhasil dihapus.`);
    } else if (type === "reset") {
      const updatedList = [...nilaiParalelList];
      const index = updatedList.findIndex((r) => r.id === id);
      if (index >= 0) {
        updatedList[index] = {
          ...updatedList[index],
          uhList: Array(10).fill(0),
          tList: Array(5).fill(0),
          pts: 0,
          pas: 0
        };
      } else {
        const activeRec = activeRecords.find((r) => r.id === id);
        if (activeRec) {
          updatedList.push({
            ...activeRec,
            uhList: Array(10).fill(0),
            tList: Array(5).fill(0),
            pts: 0,
            pas: 0
          });
        }
      }
      onUpdateNilaiParalelList(updatedList);
      showToast(`Seluruh nilai ${nama} berhasil dikosongkan ke 0.`);
    }
    setPendingConfirmAction(null);
  };

  // Delete Record (opens inline confirmation instead of window.confirm)
  const handleDeleteRecord = (id: string, nama: string) => {
    setPendingConfirmAction({ type: "delete", id, nama });
  };

  // Reset / Kosongkan Nilai ke 0 (opens inline confirmation instead of window.confirm)
  const handleResetRecordScores = (id: string, nama: string) => {
    setPendingConfirmAction({ type: "reset", id, nama });
  };

  // Restore deleted student
  const handleRestoreRecord = (id: string, nama: string) => {
    const updatedList = nilaiParalelList.map((r) => {
      if (r.id === id) {
        return { ...r, isDeleted: false };
      }
      return r;
    });
    onUpdateNilaiParalelList(updatedList);
    showToast(`Data rekap nilai ${nama} berhasil dipulihkan.`);
  };

  // Export to Excel / CSV
  const handleExportExcel = () => {
    let csv = `REKAPITULASI PENILAIAN PER KELAS PARALEL - UPT SMPN 2 REBANG TANGKAS\n`;
    csv += `Kelas Paralel: ${selectedKelasParalel} | Semester: ${selectedSemester} | Mapel: ${selectedMapel}\n`;
    csv += `KKM Acuan: 75 | Tanggal Cetak: ${new Date().toLocaleDateString("id-ID")}\n\n`;

    // Table Header
    csv += `No,NISN,Nama Siswa,Kelas,Mapel,Semester,UH 1,UH 2,UH 3,UH 4,UH 5,UH 6,UH 7,UH 8,UH 9,UH 10,T 1,T 2,T 3,T 4,T 5,Rerata Formatif,PTS,PAS,Nilai Akhir,KKM,Ketuntasan\n`;

    activeRecords.forEach((r, idx) => {
      const rerataFormatif = computeRerataFormatif(r.uhList, r.tList);
      const nilaiAkhir = computeNilaiAkhir(rerataFormatif, r.pts, r.pas);
      const isTuntas = nilaiAkhir >= (r.kkm || 75);
      const statusText = isTuntas ? "TUNTAS" : "BELUM TUNTAS";

      const uhCols = ensure10Uh(r.uhList).join(",");
      const tCols = ensure5T(r.tList, r.uhList).join(",");
      csv += `${idx + 1},="${r.siswaNisn}",${r.siswaNama},${r.kelasParalel},${r.mapel},Semester ${r.semester},${uhCols},${tCols},${rerataFormatif},${r.pts},${r.pas},${nilaiAkhir},${r.kkm || 75},${statusText}\n`;
    });

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `PENILAIAN_PARALEL_${selectedKelasParalel}_SEM_${selectedSemester}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Upload / Import Nilai Paralel Helpers
  const clampScoreVal = (val: unknown, fallback = 0): number => {
    if (val === undefined || val === null || val === "") return fallback;
    const num = Number(String(val).replace(",", ".").trim());
    if (isNaN(num)) return fallback;
    return Math.min(100, Math.max(0, Math.round(num)));
  };

  const hasScoreInput = (val: unknown): boolean => {
    if (val === undefined || val === null) return false;
    const s = String(val).trim();
    if (s === "" || s === "-") return false;
    const num = Number(s.replace(",", "."));
    return !isNaN(num);
  };

  const cleanUploadedNisn = (raw: unknown): string => {
    return String(raw ?? "")
      .replace(/^="/, "")
      .replace(/"$/, "")
      .replace(/[^0-9]/g, "")
      .trim();
  };

  const parseParalelMatrixRows = (matrix: unknown[][], targetKelasOverride?: string) => {
    lastUploadMatrixRef.current = matrix;
    const effectiveTarget = targetKelasOverride ?? uploadTargetKelas;
    const rows = matrix
      .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "").trim()) : []))
      .filter((r) => r.some((c) => c !== ""));

    if (rows.length === 0) {
      setUploadError("Berkas atau data yang ditempel masih kosong.");
      setUploadParsedList([]);
      return;
    }

    let headerIdx = -1;
    let nisnCol = -1;
    let namaCol = -1;
    let kelasCol = -1;
    let semesterCol = -1;
    let mapelCol = -1;
    const uhCols: number[] = Array(10).fill(-1);
    const tCols: number[] = Array(5).fill(-1);
    let ptsCol = -1;
    let pasCol = -1;

    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const lowerRow = rows[i].map((c) => c.toLowerCase().trim());
      const looksLikeHeader = lowerRow.some(
        (c) =>
          c.includes("nisn") ||
          c.includes("nama") ||
          c.includes("peserta didik") ||
          /^uh\s*0*1$/i.test(c) ||
          /^ph\s*0*1$/i.test(c) ||
          c === "pts" ||
          c === "uts" ||
          c === "pas" ||
          c === "uas"
      );
      if (looksLikeHeader) {
        headerIdx = i;
        lowerRow.forEach((cell, idx) => {
          const compact = cell.replace(/\s+/g, "");
          if (cell.includes("nisn") && nisnCol === -1) nisnCol = idx;
          else if (
            (cell.includes("nama") || cell === "siswa" || cell.includes("peserta didik") || cell === "murid") &&
            namaCol === -1
          ) {
            namaCol = idx;
          } else if ((cell.includes("kelas") || cell.includes("rombel")) && kelasCol === -1) {
            kelasCol = idx;
          } else if (cell.includes("semester") && semesterCol === -1) {
            semesterCol = idx;
          } else if ((cell.includes("mapel") || cell.includes("mata pelajaran")) && mapelCol === -1) {
            mapelCol = idx;
          } else if (/^(uh|ph)0*([1-9]|10)$/.test(compact) || /^ulangan0*([1-9]|10)$/.test(compact)) {
            const uIdx = parseInt(compact.replace(/[^0-9]/g, ""), 10) - 1;
            if (uIdx >= 0 && uIdx < 10) uhCols[uIdx] = idx;
          } else if (/^t0*([1-5])$/.test(compact) || /^tugas0*([1-5])$/.test(compact)) {
            const tIdx = parseInt(compact.replace(/[^0-9]/g, ""), 10) - 1;
            if (tIdx >= 0 && tIdx < 5) tCols[tIdx] = idx;
          } else if (
            (compact === "pts" || compact === "uts" || cell.includes("tengah semester")) &&
            ptsCol === -1
          ) {
            ptsCol = idx;
          } else if (
            (compact === "pas" || compact === "uas" || compact === "sas" || cell.includes("akhir semester")) &&
            pasCol === -1
          ) {
            pasCol = idx;
          }
        });
        break;
      }
    }

    const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;
    const parsed: NilaiSemesterParalel[] = [];

    for (let i = startRow; i < rows.length; i++) {
      const cols = rows[i];
      const joined = cols.join(" ").toLowerCase();
      if (
        joined.includes("rekapitulasi penilaian") ||
        joined.includes("kkm acuan") ||
        joined.includes("rata-rata") ||
        joined.includes("mengetahui") ||
        joined.includes("kepala upt") ||
        joined.startsWith("nip.")
      ) {
        continue;
      }

      let rawNisn = "";
      let rawNama = "";
      let rawKelas = "";
      let rowSem: "1" | "2" = selectedSemester;
      let rowMapel = selectedMapel;
      let noColOffset = 0;

      if (headerIdx >= 0) {
        rawNisn = nisnCol >= 0 ? cleanUploadedNisn(cols[nisnCol]) : "";
        rawNama = namaCol >= 0 ? (cols[namaCol] || "").trim() : "";
        rawKelas = kelasCol >= 0 ? (cols[kelasCol] || "").trim() : "";
        if (semesterCol >= 0) {
          const semRaw = (cols[semesterCol] || "").toLowerCase();
          if (semRaw.includes("2") || semRaw.includes("genap")) rowSem = "2";
          else if (semRaw.includes("1") || semRaw.includes("ganjil")) rowSem = "1";
        }
        if (mapelCol >= 0 && cols[mapelCol]) rowMapel = cols[mapelCol].trim();
      } else {
        // Without header: support [NISN, Nama, Kelas, UH1..10, T1..5, PTS, PAS] (optional leading No column)
        const firstDigits = cleanUploadedNisn(cols[0]);
        const hasNoCol = cols.length >= 18 && firstDigits.length <= 3 && cleanUploadedNisn(cols[1]).length >= 4;
        noColOffset = hasNoCol ? 1 : 0;
        rawNisn = cleanUploadedNisn(cols[noColOffset]);
        rawNama = (cols[noColOffset + 1] || "").trim();
        rawKelas = (cols[noColOffset + 2] || "").trim();
      }

      if (!rawNisn && !rawNama) continue;
      if (/^(no|nomor)$/i.test(rawNama) || /^(nama|nama siswa)$/i.test(rawNama)) continue;

      const rawNisnKey = normalizeNisnMatch(rawNisn);
      const rawNameKey = normalizeNameKey(rawNama);
      const matchedStudent =
        (rawNisnKey !== ""
          ? students.find((s) => normalizeNisnMatch(s.nisn) === rawNisnKey)
          : undefined) ||
        (rawNameKey !== ""
          ? students.find((s) => normalizeNameKey(s.nama) === rawNameKey)
          : undefined);

      const fallbackClass =
        effectiveTarget && effectiveTarget !== "Semua"
          ? effectiveTarget
          : selectedKelasParalel !== "Semua"
          ? selectedKelasParalel
          : availableClassesList[0]?.id || classes[0]?.id || "VII-A";

      const rawOrMatchedClass = matchedStudent?.kelasId || rawKelas || fallbackClass;
      const canonicalClass =
        availableClassesList.find((c) => isClassMatch(c.id, rawOrMatchedClass))?.id || rawOrMatchedClass;

      if (
        effectiveTarget &&
        effectiveTarget !== "Semua" &&
        !isClassMatch(canonicalClass, effectiveTarget) &&
        (rawKelas !== "" || Boolean(matchedStudent?.kelasId))
      ) {
        continue;
      }

      const finalKelas =
        effectiveTarget && effectiveTarget !== "Semua" && !rawKelas && !matchedStudent?.kelasId
          ? effectiveTarget
          : canonicalClass;

      const finalNama = matchedStudent?.nama || rawNama || `Siswa ${rawNisn}`;
      const synthSlug = `${normalizeClassId(finalKelas)}_${normalizeNameKey(finalNama).replace(/[^a-z0-9]/g, "")}`;
      const finalNisn = matchedStudent?.nisn || rawNisn || `UPL_${synthSlug}`;
      const finalNisnKey = normalizeNisnMatch(finalNisn) || finalNisn;

      const existingMatch = nilaiParalelList.find(
        (r) =>
          ((normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim()) === finalNisnKey ||
            (rawNameKey !== "" && normalizeNameKey(r.siswaNama) === rawNameKey)) &&
          r.semester === rowSem &&
          r.mapel === rowMapel
      );

      const prevUh = ensure10Uh(existingMatch?.uhList);
      const prevT = ensure5T(existingMatch?.tList, existingMatch?.uhList);
      const prevPts = existingMatch?.pts ?? 80;
      const prevPas = existingMatch?.pas ?? 80;

      let uhList: number[];
      let tList: number[];
      let pts: number;
      let pas: number;

      if (headerIdx >= 0) {
        uhList = uhCols.map((cIdx, idx) =>
          cIdx >= 0 && hasScoreInput(cols[cIdx]) ? clampScoreVal(cols[cIdx], prevUh[idx]) : prevUh[idx]
        );
        tList = tCols.map((cIdx, idx) =>
          cIdx >= 0 && hasScoreInput(cols[cIdx]) ? clampScoreVal(cols[cIdx], prevT[idx]) : prevT[idx]
        );
        pts = ptsCol >= 0 && hasScoreInput(cols[ptsCol]) ? clampScoreVal(cols[ptsCol], prevPts) : prevPts;
        pas = pasCol >= 0 && hasScoreInput(cols[pasCol]) ? clampScoreVal(cols[pasCol], prevPas) : prevPas;
      } else {
        uhList = Array.from({ length: 10 }, (_, idx) =>
          hasScoreInput(cols[noColOffset + 3 + idx]) ? clampScoreVal(cols[noColOffset + 3 + idx], prevUh[idx]) : prevUh[idx]
        );
        tList = Array.from({ length: 5 }, (_, idx) =>
          hasScoreInput(cols[noColOffset + 13 + idx]) ? clampScoreVal(cols[noColOffset + 13 + idx], prevT[idx]) : prevT[idx]
        );
        pts = hasScoreInput(cols[noColOffset + 18]) ? clampScoreVal(cols[noColOffset + 18], prevPts) : prevPts;
        pas = hasScoreInput(cols[noColOffset + 19]) ? clampScoreVal(cols[noColOffset + 19], prevPas) : prevPas;
      }

      parsed.push({
        id: existingMatch?.id || `nil_upl_${finalNisn}_sem${rowSem}_${finalKelas}`,
        siswaNisn: finalNisn,
        siswaNama: finalNama,
        kelasParalel: finalKelas,
        semester: rowSem,
        mapel: rowMapel,
        uhList,
        tList,
        uhDates: existingMatch?.uhDates || [...defaultUhDates],
        tDates: existingMatch?.tDates || [...defaultTDates],
        pts,
        ptsDate: existingMatch?.ptsDate || "2026-10-05",
        pas,
        pasDate: existingMatch?.pasDate || "2026-12-15",
        kkm: existingMatch?.kkm || 75,
        isDeleted: false
      });
    }

    if (parsed.length === 0) {
      setUploadError(
        effectiveTarget && effectiveTarget !== "Semua"
          ? `Tidak ditemukan baris nilai siswa untuk Kelas ${effectiveTarget}. Pilih "Semua Kelas" atau periksa kolom Kelas pada berkas.`
          : "Tidak ditemukan baris nilai siswa yang valid. Silakan gunakan Template Excel/CSV yang tersedia."
      );
      setUploadParsedList([]);
      return;
    }

    setUploadError(null);
    setUploadParsedList(parsed);
  };

  const parseParalelTextData = (text: string, targetKelasOverride?: string) => {
    const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
    const matrix = lines.map((line) => {
      if (line.includes("\t")) return line.split("\t");
      if (line.includes(";")) return line.split(";");
      return line.split(",");
    });
    parseParalelMatrixRows(matrix, targetKelasOverride);
  };

  const handleUploadParalelFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const reader = new FileReader();

    if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")) {
      reader.onload = (ev) => {
        try {
          const data = new Uint8Array(ev.target?.result as ArrayBuffer);
          const wb = XLSX.read(data, { type: "array" });
          const sheet = wb.Sheets[wb.SheetNames[0]];
          const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
          setUploadRawText(`File Excel: ${file.name} (${matrix.length} baris)`);
          parseParalelMatrixRows(matrix);
        } catch {
          setUploadError("Gagal membaca file Excel. Pastikan format .xlsx atau .xls valid.");
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      reader.onload = (ev) => {
        const content = (ev.target?.result as string) || "";
        setUploadRawText(content);
        parseParalelTextData(content);
      };
      reader.readAsText(file);
    }
    e.target.value = "";
  };

  const getTemplateRecordsForTarget = () => {
    const targetCls = uploadTargetKelas !== "Semua" ? uploadTargetKelas : selectedKelasParalel;
    if (targetCls === "Semua") return activeRecords;

    const matchingFromRecords = activeRecords.filter((r) => isClassMatch(r.kelasParalel, targetCls));
    if (matchingFromRecords.length > 0) return matchingFromRecords;

    const matchingFromList = nilaiParalelList.filter(
      (r) =>
        !r.isDeleted &&
        r.semester === selectedSemester &&
        r.mapel === selectedMapel &&
        isClassMatch(r.kelasParalel, targetCls)
    );
    if (matchingFromList.length > 0) return matchingFromList;

    const matchingStudents = (students || []).filter((st) => isClassMatch(st.kelasId, targetCls));
    return matchingStudents.map((st) => ({
      id: `tpl_${st.nisn}`,
      siswaNisn: st.nisn,
      siswaNama: st.nama,
      kelasParalel: st.kelasId || targetCls,
      semester: selectedSemester,
      mapel: selectedMapel,
      uhList: Array(10).fill(80),
      tList: Array(5).fill(85),
      pts: 80,
      pas: 85,
      kkm: 75,
    }));
  };

  const handleDownloadTemplateParalelXls = () => {
    const targetCls = uploadTargetKelas !== "Semua" ? uploadTargetKelas : selectedKelasParalel;
    const headers = [
      "NISN",
      "Nama Siswa",
      "Kelas",
      "UH 1", "UH 2", "UH 3", "UH 4", "UH 5", "UH 6", "UH 7", "UH 8", "UH 9", "UH 10",
      "T 1", "T 2", "T 3", "T 4", "T 5",
      "PTS",
      "PAS"
    ];

    const templateRecs = getTemplateRecordsForTarget();
    const dataRows =
      templateRecs.length > 0
        ? templateRecs.map((r) => [
            r.siswaNisn,
            r.siswaNama,
            r.kelasParalel,
            ...ensure10Uh(r.uhList),
            ...ensure5T(r.tList, r.uhList),
            r.pts,
            r.pas
          ])
        : [
            [
              "0098765431",
              "Ahmad Fauzi",
              targetCls === "Semua" ? availableClassesList[0]?.id || "VII-A" : targetCls,
              85, 86, 84, 88, 87, 85, 84, 86, 88, 89,
              85, 88, 86, 90, 88,
              84,
              86
            ]
          ];

    const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
    ws["!cols"] = [
      { wch: 15 },
      { wch: 26 },
      { wch: 10 },
      ...Array(17).fill({ wch: 7 })
    ];
    const range = XLSX.utils.decode_range(ws["!ref"] || "A1:T2");
    for (let R = range.s.r + 1; R <= range.e.r; ++R) {
      const addr = XLSX.utils.encode_cell({ r: R, c: 0 });
      if (ws[addr]) ws[addr].t = "s";
    }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template_Nilai_Paralel");
    XLSX.writeFile(wb, `Template_Upload_Nilai_${targetCls}_Sem${selectedSemester}.xlsx`);
    showToast(`Template Excel Kelas ${targetCls} berhasil diunduh!`);
  };

  const handleDownloadTemplateParalelCsv = () => {
    const targetCls = uploadTargetKelas !== "Semua" ? uploadTargetKelas : selectedKelasParalel;
    const header =
      "NISN,Nama Siswa,Kelas,UH 1,UH 2,UH 3,UH 4,UH 5,UH 6,UH 7,UH 8,UH 9,UH 10,T 1,T 2,T 3,T 4,T 5,PTS,PAS\n";
    const templateRecs = getTemplateRecordsForTarget();
    const body =
      templateRecs.length > 0
        ? templateRecs
            .map(
              (r) =>
                `="${r.siswaNisn}",${r.siswaNama},${r.kelasParalel},${ensure10Uh(r.uhList).join(",")},${ensure5T(r.tList, r.uhList).join(",")},${r.pts},${r.pas}`
            )
            .join("\n")
        : `="0098765431",Ahmad Fauzi,${targetCls === "Semua" ? availableClassesList[0]?.id || "VII-A" : targetCls},85,86,84,88,87,85,84,86,88,89,85,88,86,90,88,84,86`;

    const blob = new Blob(["\uFEFF" + header + body], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Template_Upload_Nilai_${targetCls}_Sem${selectedSemester}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Template CSV Kelas ${targetCls} berhasil diunduh!`);
  };

  const handleConfirmUploadParalel = () => {
    if (uploadParsedList.length === 0) return;

    const updatedList = [...nilaiParalelList];
    uploadParsedList.forEach((imp) => {
      const impNisnKey = normalizeNisnMatch(imp.siswaNisn) || (imp.siswaNisn || "").trim();
      const idx = updatedList.findIndex(
        (r) =>
          r.id === imp.id ||
          ((normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim()) === impNisnKey &&
            r.semester === imp.semester &&
            r.mapel === imp.mapel)
      );
      if (idx >= 0) {
        updatedList[idx] = { ...updatedList[idx], ...imp, isDeleted: false };
      } else {
        updatedList.push(imp);
      }
    });

    onUpdateNilaiParalelList(updatedList);
    const total = uploadParsedList.length;
    if (uploadTargetKelas && uploadTargetKelas !== "Semua") {
      setSelectedKelasParalel(uploadTargetKelas);
    } else if (
      selectedKelasParalel !== "Semua" &&
      !uploadParsedList.some((r) => isClassMatch(r.kelasParalel, selectedKelasParalel))
    ) {
      setSelectedKelasParalel("Semua");
    }
    const firstSem = uploadParsedList[0]?.semester;
    if (firstSem && uploadParsedList.every((r) => r.semester === firstSem) && firstSem !== selectedSemester) {
      setSelectedSemester(firstSem);
    }

    setIsUploadNilaiModalOpen(false);
    setUploadRawText("");
    setUploadParsedList([]);
    setUploadError(null);
    lastUploadMatrixRef.current = null;
    showToast(`Berhasil mengupload & menyimpan ${total} data nilai siswa!`);
  };

  // Open Print PDF Dialog & Modal
  const handlePrintPdf = () => {
    setIsPrintViewOpen(true);
    showToast(`Membuka pratinjau cetak rekap nilai Kelas ${selectedKelasParalel}...`);
  };

  // Safe direct print execution with fallback
  const handleExecutePrint = () => {
    try {
      window.print();
    } catch (e) {
      console.warn("Direct window.print failed, opening in new window", e);
      handleOpenInNewWindowParalel();
    }
  };

  // Open standalone print preview in a new window (bypasses iframe restrictions)
  const handleOpenInNewWindowParalel = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      showToast("Pop-up diblokir oleh browser. Gunakan tombol Cetak Dokumen langsung.");
      return;
    }

    const tglFull = formatDateIndoLong(printTanggalCetak);
    const semText = selectedSemester === "1" ? "1 (Ganjil)" : "2 (Genap)";

    const tableRowsHtml = activeRecords
      .map((rec, i) => {
        const safeUhList = ensure10Uh(rec.uhList);
        const safeTList = ensure5T(rec.tList, rec.uhList);
        const rerataFormatif = computeRerataFormatif(safeUhList, safeTList);
        const nilaiAkhir = computeNilaiAkhir(rerataFormatif, rec.pts, rec.pas);
        const kkmVal = rec.kkm || 75;
        const isTuntas = nilaiAkhir >= kkmVal;

        const uhCells = safeUhList
          .map(
            (u) =>
              `<td style="border: 1px solid #000; padding: 3px 2px; text-align: center; font-size: 8pt; ${
                u < kkmVal ? "color: #dc2626; font-weight: bold;" : "color: #000;"
              }">${u}</td>`
          )
          .join("");

        const tCells = safeTList
          .map(
            (t) =>
              `<td style="border: 1px solid #000; padding: 3px 2px; text-align: center; font-size: 8pt; background: #f0f9ff; ${
                t < kkmVal ? "color: #dc2626; font-weight: bold;" : "color: #000;"
              }">${t}</td>`
          )
          .join("");

        return `
          <tr>
            <td style="border: 1px solid #000; padding: 4px 2px; text-align: center;">${i + 1}</td>
            <td style="border: 1px solid #000; padding: 4px 6px; text-align: left; font-weight: bold; white-space: nowrap;">${rec.siswaNama}</td>
            <td style="border: 1px solid #000; padding: 4px 4px; text-align: center; font-family: monospace;">${rec.siswaNisn}</td>
            ${uhCells}
            ${tCells}
            <td style="border: 1px solid #000; padding: 4px 2px; text-align: center; font-weight: bold; background: #ecfdf5;">${rerataFormatif}</td>
            <td style="border: 1px solid #000; padding: 4px 2px; text-align: center; ${rec.pts < kkmVal ? "color: #dc2626; font-weight: bold;" : ""}">${rec.pts}</td>
            <td style="border: 1px solid #000; padding: 4px 2px; text-align: center; ${rec.pas < kkmVal ? "color: #dc2626; font-weight: bold;" : ""}">${rec.pas}</td>
            <td style="border: 1px solid #000; padding: 4px 2px; text-align: center; font-weight: 900; background: #f8fafc; ${nilaiAkhir < kkmVal ? "color: #dc2626;" : ""}">${nilaiAkhir}</td>
            <td style="border: 1px solid #000; padding: 4px 2px; text-align: center; font-weight: bold;">${kkmVal}</td>
            <td style="border: 1px solid #000; padding: 4px 2px; text-align: center; font-size: 7.5pt; font-weight: bold; ${isTuntas ? "color: #065f46;" : "color: #dc2626;"}">
              ${isTuntas ? "Tuntas" : "Remedial"}
            </td>
          </tr>
        `;
      })
      .join("");

    const uhHeaders = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
      .map((num, idx) => {
        const dVal = activeRecords[0]?.uhDates?.[idx];
        return `
          <th style="border: 1px solid #000; padding: 2px; font-size: 7.5pt; min-width: 20px;">
            <div>UH${num}</div>
            <div style="font-size: 6pt; font-weight: normal; color: #334155;">${dVal ? formatDateShort(dVal) : "-"}</div>
          </th>
        `;
      })
      .join("");

    const tHeaders = [1, 2, 3, 4, 5]
      .map((num, idx) => {
        const dVal = activeRecords[0]?.tDates?.[idx];
        return `
          <th style="border: 1px solid #000; padding: 2px; font-size: 7.5pt; min-width: 20px; background: #e0f2fe;">
            <div>T${num}</div>
            <div style="font-size: 6pt; font-weight: normal; color: #334155;">${dVal ? formatDateShort(dVal) : "-"}</div>
          </th>
        `;
      })
      .join("");

    const ptsDateStr = activeRecords[0]?.ptsDate ? formatDateShort(activeRecords[0].ptsDate) : "";
    const pasDateStr = activeRecords[0]?.pasDate ? formatDateShort(activeRecords[0].pasDate) : "";

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8" />
        <title>Rekap Nilai PAI - Kelas ${selectedKelasParalel} - Semester ${selectedSemester}</title>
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
            font-size: 7.5pt;
            text-align: center;
          }
          .table-rekap th {
            border: 1px solid #000;
            background: #e2e8f0;
            padding: 3px 2px;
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
            <strong>Pratinjau Cetak Lembar Rekap Nilai PAI</strong> &bull; Kelas ${selectedKelasParalel} (Semester ${selectedSemester})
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

        <div class="doc-title">LAPORAN REKAPITULASI HASIL PENILAIAN PESERTA DIDIK</div>
        <div style="text-align: center; font-size: 8.5pt; margin-bottom: 6px; font-weight: bold; font-family: sans-serif;">
          Mata Pelajaran: ${selectedMapel} &bull; Tahun Ajaran 2026/2027
        </div>

        <table class="meta-box">
          <tr>
            <td style="width: 15%; font-weight: bold;">Kelas Paralel</td>
            <td style="width: 35%;">: Kelas ${selectedKelasParalel}</td>
            <td style="width: 15%; font-weight: bold;">Tanggal Cetak</td>
            <td style="width: 35%;">: ${tglFull}</td>
          </tr>
          <tr>
            <td style="font-weight: bold;">Semester</td>
            <td>: ${semText}</td>
            <td style="font-weight: bold;">Total Siswa</td>
            <td>: ${activeRecords.length} Murid</td>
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
              <th rowspan="2" style="width: 22px;">No</th>
              <th rowspan="2" style="min-width: 120px; text-align: left; padding-left: 5px;">Nama Siswa</th>
              <th rowspan="2" style="width: 60px;">NISN</th>
              <th colspan="10">Ulangan Harian (UH 1 s/d 10)</th>
              <th colspan="5" style="background: #e0f2fe;">Tugas (T 1 s/d 5)</th>
              <th rowspan="2" style="width: 32px; background: #d1fae5;">Rerata Form.</th>
              <th rowspan="2" style="width: 30px;">
                <div>PTS</div>
                ${ptsDateStr ? `<div style="font-size: 6pt; font-weight: normal;">${ptsDateStr}</div>` : ""}
              </th>
              <th rowspan="2" style="width: 30px;">
                <div>PAS</div>
                ${pasDateStr ? `<div style="font-size: 6pt; font-weight: normal;">${pasDateStr}</div>` : ""}
              </th>
              <th rowspan="2" style="width: 32px; background: #f1f5f9;">Nilai Akhir</th>
              <th rowspan="2" style="width: 26px;">KKM</th>
              <th rowspan="2" style="width: 40px;">Ket.</th>
            </tr>
            <tr>
              ${uhHeaders}
              ${tHeaders}
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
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
      {toastMessage && (
        <div className="fixed top-4 right-4 left-4 sm:left-auto z-50 bg-slate-900 text-white text-xs px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-emerald-500/40 animate-slideDown sm:max-w-md">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <p className="font-semibold">{toastMessage}</p>
        </div>
      )}

      {/* Main Feature Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-indigo-950 rounded-2xl p-4 sm:p-6 text-white shadow-lg space-y-3 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1 min-w-0">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-300 bg-emerald-900/60 px-3 py-1 rounded-full border border-emerald-500/30 inline-flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              Sistem Penilaian Akademik Paralel
            </span>
            <h2 className="text-lg sm:text-xl font-black tracking-tight text-white flex items-center gap-2">
              Rekapitulasi Nilai Per Kelas Paralel
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Pencatatan nilai terintegrasi dari DATA SISWA. Mendukung 10 Ulangan Harian (UH 1 - 10), 5 Tugas Terstruktur (T 1 - 5), PTS, PAS, Evaluasi KKM (75), serta Ekspor &amp; Upload Nilai.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <div className="bg-white/10 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/10 text-center">
              <span className="block text-[10px] text-slate-300 font-bold uppercase">Batas KKM</span>
              <span className="text-xs font-black text-amber-300">75 (Tuntas)</span>
            </div>
            <div className="bg-white/10 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/10 text-center">
              <span className="block text-[10px] text-slate-300 font-bold uppercase">Total Siswa</span>
              <span className="text-xs font-black text-emerald-300">{activeRecords.length} Murid</span>
            </div>
          </div>
        </div>
      </div>

      {/* Control Panel: Semester Selector & Parallel Class Level Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-5 shadow-sm space-y-4">
        {/* Row 1: Semester Switcher & Mapel Selector */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 sm:gap-4 border-b border-slate-100 pb-4">
          {/* Semester Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <span className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5 shrink-0">
              <Calendar className="w-4 h-4 text-emerald-700" />
              Pilih Semester:
            </span>
            <div className="bg-slate-100 p-1 rounded-xl grid grid-cols-2 sm:inline-flex items-center gap-1 border border-slate-200 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setSelectedSemester("1")}
                className={`px-3 sm:px-4 py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  selectedSemester === "1"
                    ? "bg-emerald-700 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                📘 <span className="truncate">Sem 1 (Ganjil)</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedSemester("2")}
                className={`px-3 sm:px-4 py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  selectedSemester === "2"
                    ? "bg-emerald-700 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                📙 <span className="truncate">Sem 2 (Genap)</span>
              </button>
            </div>
          </div>

          {/* Mapel Dropdown */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full lg:w-auto min-w-0">
            <span className="text-xs font-bold text-slate-600 whitespace-nowrap">Mata Pelajaran:</span>
            <select
              value={selectedMapel}
              onChange={(e) => setSelectedMapel(e.target.value)}
              className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-emerald-600 w-full lg:w-64 min-w-0"
            >
              {mapelOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Parallel Class Level Group Tabs */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block">
                Pilih Kelas (Sinkron Data Kelas &amp; Data Siswa):
              </span>
              <button
                type="button"
                onClick={() => setSelectedKelasParalel("Semua")}
                className={`py-1.5 px-3.5 rounded-xl text-xs font-black transition flex items-center gap-2 cursor-pointer shadow-xs ${
                  selectedKelasParalel === "Semua"
                    ? "bg-slate-900 text-amber-300 ring-2 ring-emerald-500 shadow-md"
                    : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span>🌟 Semua Kelas</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  selectedKelasParalel === "Semua" ? "bg-amber-400/20 text-amber-300" : "bg-emerald-50 text-emerald-800"
                }`}>
                  {availableClassesList.reduce((acc, c) => acc + c.studentCount, 0)} Siswa
                </span>
              </button>
            </div>

            <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full font-bold border border-emerald-200">
              {availableClassesList.reduce((acc, c) => acc + c.studentCount, 0)} Siswa Terdaftar • {availableClassesList.length} Rombel
            </span>
          </div>

          {parallelClassGroups.length === 0 ? (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-center text-xs text-amber-900 font-medium">
              Belum ada kelas yang diinput pada menu <strong>Data Administrasi &rarr; Data Kelas</strong>. Silakan tambahkan kelas terlebih dahulu agar muncul di penilaian.
            </div>
          ) : (
            <div className={`grid grid-cols-1 ${parallelClassGroups.length === 1 ? 'md:grid-cols-1' : parallelClassGroups.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-2.5 sm:gap-3`}>
              {parallelClassGroups.map((group) => (
                <div key={group.level} className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-slate-700 uppercase">{group.level}</span>
                    <span className="text-[9px] text-slate-500 font-bold">
                      {group.items.reduce((sum, item) => sum + item.studentCount, 0)} murid
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {group.items.map((item) => {
                      const isActive = selectedKelasParalel !== "Semua" && isClassMatch(selectedKelasParalel, item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedKelasParalel(item.id)}
                          className={`py-1.5 px-2 rounded-lg text-xs font-black text-center transition flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                            isActive
                              ? "bg-slate-900 text-amber-300 shadow-md ring-2 ring-emerald-500"
                              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300"
                          }`}
                          title={`${item.nama} (${item.studentCount} siswa)`}
                        >
                          <span className="leading-tight">{item.id}</span>
                          <span className={`text-[8.5px] font-semibold px-1 rounded-full ${
                            isActive ? "bg-amber-400/20 text-amber-300" : "bg-slate-100 text-slate-500"
                          }`}>
                            {item.studentCount} murid
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Row 3: Search & Actions Toolbar */}
        <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 pt-2">
          {/* Search Bar */}
          <div className="relative w-full xl:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari Siswa (Nama / NISN / Kelas)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
              >
                ×
              </button>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto xl:justify-end">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 bg-blue-50/90 border border-blue-200 rounded-xl p-1 shadow-xs w-full sm:w-auto">
              <select
                value={selectedKelasParalel}
                onChange={(e) => setSelectedKelasParalel(e.target.value)}
                aria-label="Pilih Kelas"
                title="Pilih Kelas untuk tampilan maupun Upload Nilai"
                className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white text-xs font-extrabold text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer w-full sm:w-auto min-w-0"
                id="select-kelas-upload-paralel"
              >
                <option value="Semua">Pilih Kelas (Semua)</option>
                {availableClassesList.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    Kelas {cls.id} ({cls.studentCount})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  setUploadError(null);
                  setUploadTargetKelas(selectedKelasParalel);
                  lastUploadMatrixRef.current = null;
                  setIsUploadNilaiModalOpen(true);
                }}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold rounded-lg transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer w-full sm:w-auto whitespace-nowrap"
                title="Upload / Impor Nilai dari Excel atau CSV"
                id="btn-upload-nilai-paralel"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>Upload Nilai</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setIsQuickEditMode(!isQuickEditMode)}
                className={`px-3 py-2 text-xs font-black rounded-xl transition flex items-center justify-center gap-1.5 shadow-sm border cursor-pointer ${
                  isQuickEditMode
                    ? "bg-emerald-600 text-white border-emerald-500 ring-2 ring-emerald-300"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300"
                }`}
                title="Aktifkan mode ketik nilai langsung di sel tabel tanpa modal"
              >
                <Zap className={`w-4 h-4 shrink-0 ${isQuickEditMode ? "text-amber-300" : "text-slate-600"}`} />
                <span className="truncate">{isQuickEditMode ? "Edit Langsung" : "Mode Edit"}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsBatchScoreModalOpen(true)}
                className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black rounded-xl transition flex items-center justify-center gap-1.5 shadow-sm border border-indigo-500 cursor-pointer"
                title="Isi nilai UH1-10, T1-5, PTS, atau PAS secara masal untuk seluruh siswa di kelas"
              >
                <Target className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="truncate">Nilai Massal</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenBatchDateModal()}
                className="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black rounded-xl transition flex items-center justify-center gap-1.5 shadow-sm border border-amber-400 cursor-pointer"
                title="Atur tanggal pelaksanaan UH1-10, PTS, dan PAS serentak untuk seluruh siswa kelas"
              >
                <Calendar className="w-4 h-4 text-slate-900 shrink-0" />
                <span className="truncate">Tgl Evaluasi</span>
              </button>

              <button
                type="button"
                onClick={handleOpenAddModal}
                className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold rounded-xl transition flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="truncate">Tambah Data</span>
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                title="Unduh Spreadsheet (.csv/.xlsx)"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate">Unduh Excel</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl border border-slate-200 transition flex items-center justify-center gap-1.5 cursor-pointer"
                title="Cetak Berkas PDF Laporan Nilai"
              >
                <Printer className="w-4 h-4 text-slate-600 shrink-0" />
                <span className="truncate">Cetak / PDF</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Matrix Table / Responsive Mobile Cards */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        {/* Table Summary Header */}
        <div className="p-3.5 sm:p-4 bg-slate-900 text-white flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 border-b border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="w-4 h-4 text-amber-400 shrink-0" />
            <h3 className="text-xs font-extrabold uppercase tracking-wide">
              Matriks Penilaian Kelas {selectedKelasParalel} – Semester {selectedSemester}
            </h3>
            <span className="text-[10px] bg-emerald-900/80 text-emerald-300 font-bold px-2 py-0.5 rounded border border-emerald-700/50">
              {selectedMapel}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 w-full lg:w-auto">
            {/* Mobile view switcher (<md) */}
            <div className="flex md:hidden items-center bg-slate-800 p-0.5 rounded-lg border border-slate-700">
              <button
                type="button"
                onClick={() => setMobileViewMode("cards")}
                className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition ${
                  mobileViewMode === "cards" ? "bg-emerald-600 text-white" : "text-slate-300"
                }`}
              >
                Tampilan Kartu
              </button>
              <button
                type="button"
                onClick={() => setMobileViewMode("table")}
                className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition ${
                  mobileViewMode === "table" ? "bg-emerald-600 text-white" : "text-slate-300"
                }`}
              >
                Tampilan Tabel
              </button>
            </div>

            {/* Color Legend */}
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
              <span className="text-slate-300 hidden sm:inline">Keterangan Nilai:</span>
              <span className="flex items-center gap-1 text-white bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                <span className="w-2 h-2 rounded-full bg-slate-900 border border-white"></span>
                ≥ 75 (Tuntas)
              </span>
              <span className="flex items-center gap-1 text-red-400 bg-red-950/60 px-2 py-0.5 rounded border border-red-800/50">
                <span className="w-2 h-2 rounded-full bg-red-500"></span>
                &lt; 75 (Remedial)
              </span>
            </div>
          </div>
        </div>

        {/* Deleted Students Restore Banner */}
        {deletedRecords.length > 0 && (
          <div className="p-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Terdapat <strong>{deletedRecords.length} siswa</strong> yang dihapus dari penilaian kelas {selectedKelasParalel}.
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {deletedRecords.map((dr) => (
                <button
                  key={dr.id}
                  onClick={() => handleRestoreRecord(dr.id, dr.siswaNama)}
                  className="px-2 py-1 bg-white hover:bg-amber-100 border border-amber-300 rounded text-[11px] font-bold text-amber-800 transition flex items-center gap-1 shadow-xs"
                  title={`Klik untuk memulihkan data nilai ${dr.siswaNama}`}
                >
                  <RotateCcw className="w-3 h-3 text-emerald-600" />
                  Pulihkan {dr.siswaNama.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Mobile Grade Cards (<md when mobileViewMode === "cards") */}
        {mobileViewMode === "cards" && (
          <div className="md:hidden divide-y divide-slate-200">
            {activeRecords.length === 0 ? (
              <div className="py-10 px-4 text-center text-slate-400 font-semibold space-y-1">
                <Info className="w-8 h-8 mx-auto text-slate-300" />
                <p className="text-xs">Belum ada data nilai untuk Kelas {selectedKelasParalel} Semester {selectedSemester}.</p>
                <p className="text-[11px]">Gunakan tombol <strong>Upload Nilai</strong> atau <strong>Tambah Data</strong>.</p>
              </div>
            ) : (
              activeRecords.map((rec, index) => {
                const safeUhList = ensure10Uh(rec.uhList);
                const safeTList = ensure5T(rec.tList, rec.uhList);
                const rerataFormatif = computeRerataFormatif(safeUhList, safeTList);
                const nilaiAkhir = computeNilaiAkhir(rerataFormatif, rec.pts, rec.pas);
                const kkmVal = rec.kkm || 75;
                const isTuntas = nilaiAkhir >= kkmVal;
                const isExpanded = expandedMobileCardId === rec.id;

                return (
                  <div key={`mcard-${rec.id}`} className="p-3.5 space-y-3 bg-white">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-black text-slate-400">#{index + 1}</span>
                          <h4 className="text-sm font-extrabold text-slate-900 truncate">{rec.siswaNama}</h4>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {rec.kelasParalel}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                          NISN: {rec.siswaNisn} • {rec.mapel}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isTuntas ? (
                          <span className="text-[9px] font-black uppercase text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300">
                            ✓ Tuntas
                          </span>
                        ) : (
                          <span className="text-[9px] font-black uppercase text-red-800 bg-red-100 px-2 py-0.5 rounded-full border border-red-300">
                            ⚠ Remedial
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Key Scores Summary Grid */}
                    <div className="grid grid-cols-4 gap-1.5 text-center bg-slate-50 p-2 rounded-xl border border-slate-200/70">
                      <div>
                        <span className="block text-[9px] font-bold text-slate-500">Formatif</span>
                        <span className={`text-xs font-black ${getScoreTextStyle(rerataFormatif, kkmVal)}`}>{rerataFormatif}</span>
                      </div>
                      <div>
                        <span className="block text-[9px] font-bold text-slate-500">PTS</span>
                        {isQuickEditMode ? (
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={rec.pts}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => handleInlineScoreChange(rec, "pts", 0, e.target.value === "" ? 0 : Number(e.target.value))}
                            className="w-12 p-0.5 text-center text-xs font-extrabold rounded border border-amber-300 bg-white mt-0.5"
                          />
                        ) : (
                          <span className={`text-xs font-black ${getScoreTextStyle(rec.pts, kkmVal)}`}>{rec.pts}</span>
                        )}
                      </div>
                      <div>
                        <span className="block text-[9px] font-bold text-slate-500">PAS</span>
                        {isQuickEditMode ? (
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={rec.pas}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => handleInlineScoreChange(rec, "pas", 0, e.target.value === "" ? 0 : Number(e.target.value))}
                            className="w-12 p-0.5 text-center text-xs font-extrabold rounded border border-amber-300 bg-white mt-0.5"
                          />
                        ) : (
                          <span className={`text-xs font-black ${getScoreTextStyle(rec.pas, kkmVal)}`}>{rec.pas}</span>
                        )}
                      </div>
                      <div className="bg-white rounded-lg py-0.5 border border-slate-200">
                        <span className="block text-[9px] font-bold text-slate-500">Akhir</span>
                        <span className={`text-xs font-black ${getScoreTextStyle(nilaiAkhir, kkmVal)}`}>{nilaiAkhir}</span>
                      </div>
                    </div>

                    {/* Expandable UH 1-10 & Tugas 1-5 */}
                    {isExpanded && (
                      <div className="space-y-2.5 pt-1">
                        <div>
                          <span className="text-[10px] font-extrabold text-emerald-800 uppercase block mb-1">
                            Ulangan Harian (UH 1–10)
                          </span>
                          <div className="grid grid-cols-5 gap-1.5">
                            {safeUhList.map((sc, sIdx) => (
                              <div key={`muh-${sIdx}`} className="bg-emerald-50/60 border border-emerald-200/70 rounded-lg p-1 text-center">
                                <span className="block text-[9px] font-bold text-emerald-900">UH{sIdx + 1}</span>
                                {isQuickEditMode ? (
                                  <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    value={sc}
                                    onFocus={(e) => e.target.select()}
                                    onChange={(e) =>
                                      handleInlineScoreChange(rec, "uh", sIdx, e.target.value === "" ? 0 : Number(e.target.value))
                                    }
                                    className="w-full text-center text-xs font-extrabold bg-white border border-emerald-300 rounded mt-0.5 py-0.5"
                                  />
                                ) : (
                                  <span className={`text-xs font-extrabold ${getScoreTextStyle(sc, kkmVal)}`}>{sc}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                        <div>
                          <span className="text-[10px] font-extrabold text-sky-800 uppercase block mb-1">
                            Tugas Terstruktur (T 1–5)
                          </span>
                          <div className="grid grid-cols-5 gap-1.5">
                            {safeTList.map((sc, tIdx) => (
                              <div key={`mt-${tIdx}`} className="bg-sky-50/70 border border-sky-200/70 rounded-lg p-1 text-center">
                                <span className="block text-[9px] font-bold text-sky-900">T{tIdx + 1}</span>
                                {isQuickEditMode ? (
                                  <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    value={sc}
                                    onFocus={(e) => e.target.select()}
                                    onChange={(e) =>
                                      handleInlineScoreChange(rec, "t", tIdx, e.target.value === "" ? 0 : Number(e.target.value))
                                    }
                                    className="w-full text-center text-xs font-extrabold bg-white border border-sky-300 rounded mt-0.5 py-0.5"
                                  />
                                ) : (
                                  <span className={`text-xs font-extrabold ${getScoreTextStyle(sc, kkmVal)}`}>{sc}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Card Footer Actions */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setExpandedMobileCardId(isExpanded ? null : rec.id)}
                        className="text-[11px] font-bold text-blue-700 hover:text-blue-800 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200"
                      >
                        {isExpanded ? "Sembunyikan Detail UH & T" : "Detail UH 1–10 & T 1–5"}
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(rec)}
                          className="p-1.5 text-slate-600 hover:text-emerald-700 bg-slate-100 hover:bg-emerald-50 rounded-lg transition"
                          title="Edit Data Nilai"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetRecordScores(rec.id, rec.siswaNama)}
                          className="p-1.5 text-slate-500 hover:text-amber-600 bg-slate-100 hover:bg-amber-50 rounded-lg transition"
                          title="Kosongkan Semua Nilai ke 0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(rec.id, rec.siswaNama)}
                          className="p-1.5 text-slate-500 hover:text-red-600 bg-slate-100 hover:bg-red-50 rounded-lg transition"
                          title="Hapus Rekap Nilai"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Horizontal scroll hint on small screens when table is shown */}
        <div className={`${mobileViewMode === "cards" ? "hidden md:hidden" : "flex md:hidden"} items-center justify-center bg-slate-50 text-slate-500 text-[10px] font-semibold py-1.5 px-3 border-b border-slate-200`}>
          ← Geser tabel ke samping untuk melihat semua kolom UH 1–10, Tugas, PTS &amp; PAS →
        </div>

        {/* Table Content */}
        <div className={`overflow-x-auto ${mobileViewMode === "cards" ? "hidden md:block" : "block"}`}>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              {/* Header Row 1 */}
              <tr className="bg-slate-100 text-slate-700 font-black border-b border-slate-200 uppercase text-[10px]">
                <th className="p-2.5 border-r border-slate-200 text-center w-10" rowSpan={2}>
                  No
                </th>
                <th className="p-2.5 border-r border-slate-200 min-w-[160px] md:sticky md:left-0 bg-slate-100 z-10" rowSpan={2}>
                  Nama Siswa
                </th>
                <th className="p-2.5 border-r border-slate-200 text-center w-16" rowSpan={2}>
                  Kelas
                </th>
                <th className="p-2.5 border-r border-slate-200 min-w-[120px]" rowSpan={2}>
                  Mapel
                </th>
                <th
                  className="p-2 text-center bg-emerald-100/70 text-emerald-950 border-r border-slate-200"
                  colSpan={10}
                >
                  Ulangan Harian (UH 1 s/d 10)
                </th>
                <th
                  className="p-2 text-center bg-sky-100/70 text-sky-950 border-r border-slate-200"
                  colSpan={5}
                >
                  Tugas (T 1 s/d 5)
                </th>
                <th className="p-1.5 border-r border-slate-200 text-center w-14 bg-emerald-100/90 text-emerald-950 font-black" rowSpan={2}>
                  Rerata Formatif
                </th>
                <th
                  className="p-2 text-center bg-amber-100/70 text-amber-950 border-r border-slate-200"
                  colSpan={2}
                >
                  Penilaian Sumatif
                </th>
                <th className="p-2.5 border-r border-slate-200 text-center w-20" rowSpan={2}>
                  Rerata Akhir
                </th>
                <th className="p-2.5 border-r border-slate-200 text-center w-24" rowSpan={2}>
                  KKM / Ketuntasan
                </th>
                <th className="p-2.5 text-center w-20" rowSpan={2}>
                  Aksi
                </th>
              </tr>

              {/* Header Row 2 with Execution Dates */}
              <tr className="bg-slate-50 text-slate-600 font-extrabold border-b border-slate-200 text-[9px] text-center">
                {/* UH 1 to 10 */}
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num, idx) => {
                  const dateVal = activeRecords[0]?.uhDates?.[idx];
                  return (
                    <th
                      key={`uh-${num}`}
                      onClick={() => handleOpenBatchDateModal(idx, "uh")}
                      className="p-1 border-r border-slate-200 w-9 sm:w-10 min-w-[36px] bg-emerald-50/50 hover:bg-emerald-100/80 cursor-pointer transition group"
                      title={dateVal ? `UH ${num}: Tanggal ${dateVal} (Klik untuk atur/edit tanggal)` : `UH ${num} (Klik untuk atur tanggal)`}
                    >
                      <div className="font-extrabold text-[9px] text-emerald-950 group-hover:text-emerald-700 flex items-center justify-center gap-0.5">
                        UH{num}
                      </div>
                      {dateVal ? (
                        <div className="text-[7.5px] text-emerald-800 font-semibold leading-none mt-0.5 group-hover:underline">
                          {formatDateShort(dateVal)}
                        </div>
                      ) : (
                        <div className="text-[7px] text-slate-400 leading-none mt-0.5 group-hover:text-emerald-700">+tgl</div>
                      )}
                    </th>
                  );
                })}
                {/* T 1 to 5 */}
                {[1, 2, 3, 4, 5].map((num, idx) => {
                  const dateVal = activeRecords[0]?.tDates?.[idx];
                  return (
                    <th
                      key={`t-${num}`}
                      onClick={() => handleOpenBatchDateModal(idx, "tugas")}
                      className="p-1 border-r border-slate-200 w-9 sm:w-10 min-w-[36px] bg-sky-50/70 hover:bg-sky-100/80 cursor-pointer transition group"
                      title={dateVal ? `Tugas ${num}: Tanggal ${dateVal} (Klik untuk atur/edit tanggal)` : `Tugas ${num} (Klik untuk atur tanggal)`}
                    >
                      <div className="font-extrabold text-[9px] text-sky-950 group-hover:text-sky-700 flex items-center justify-center gap-0.5">
                        T{num}
                      </div>
                      {dateVal ? (
                        <div className="text-[7.5px] text-sky-800 font-semibold leading-none mt-0.5 group-hover:underline">
                          {formatDateShort(dateVal)}
                        </div>
                      ) : (
                        <div className="text-[7px] text-slate-400 leading-none mt-0.5 group-hover:text-sky-700">+tgl</div>
                      )}
                    </th>
                  );
                })}
                <th
                  onClick={() => {
                    handleOpenBatchDateModal();
                    setFilterUhTab("ujian");
                  }}
                  className="p-1 border-r border-slate-200 w-11 bg-amber-50/80 hover:bg-amber-100 cursor-pointer transition text-amber-950 font-bold group"
                  title={activeRecords[0]?.ptsDate ? `PTS: Tanggal ${activeRecords[0].ptsDate} (Klik untuk atur/edit)` : "PTS (Klik untuk atur tanggal)"}
                >
                  <div className="font-extrabold text-[9px] group-hover:text-amber-700">PTS</div>
                  {activeRecords[0]?.ptsDate ? (
                    <div className="text-[7.5px] text-amber-800 font-semibold leading-none mt-0.5 group-hover:underline">
                      {formatDateShort(activeRecords[0].ptsDate)}
                    </div>
                  ) : (
                    <div className="text-[7px] text-slate-400 leading-none mt-0.5 group-hover:text-amber-700">+tgl</div>
                  )}
                </th>
                <th
                  onClick={() => {
                    handleOpenBatchDateModal();
                    setFilterUhTab("ujian");
                  }}
                  className="p-1 border-r border-slate-200 w-11 bg-amber-50/80 hover:bg-amber-100 cursor-pointer transition text-amber-950 font-bold group"
                  title={activeRecords[0]?.pasDate ? `PAS: Tanggal ${activeRecords[0].pasDate} (Klik untuk atur/edit)` : "PAS (Klik untuk atur tanggal)"}
                >
                  <div className="font-extrabold text-[9px] group-hover:text-amber-700">PAS</div>
                  {activeRecords[0]?.pasDate ? (
                    <div className="text-[7.5px] text-amber-800 font-semibold leading-none mt-0.5 group-hover:underline">
                      {formatDateShort(activeRecords[0].pasDate)}
                    </div>
                  ) : (
                    <div className="text-[7px] text-slate-400 leading-none mt-0.5 group-hover:text-amber-700">+tgl</div>
                  )}
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200 font-medium text-slate-800 text-[11px]">
              {activeRecords.length === 0 ? (
                <tr>
                  <td colSpan={25} className="py-12 text-center text-slate-400 font-semibold space-y-1">
                    <Info className="w-8 h-8 mx-auto text-slate-300" />
                    <p>Belum ada data nilai untuk Kelas {selectedKelasParalel} Semester {selectedSemester}.</p>
                    <p className="text-[10px]">Klik tombol <strong>+ Tambah Data Nilai</strong> untuk memulai pengisian.</p>
                  </td>
                </tr>
              ) : (
                activeRecords.map((rec, index) => {
                  const safeUhList = ensure10Uh(rec.uhList);
                  const safeTList = ensure5T(rec.tList, rec.uhList);
                  const rerataFormatif = computeRerataFormatif(safeUhList, safeTList);
                  const nilaiAkhir = computeNilaiAkhir(rerataFormatif, rec.pts, rec.pas);
                  const kkmVal = rec.kkm || 75;
                  const isTuntas = nilaiAkhir >= kkmVal;

                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/80 transition">
                      {/* No */}
                      <td className="p-2 border-r border-slate-200 text-center font-extrabold text-slate-500 bg-slate-50/50">
                        {index + 1}
                      </td>

                      {/* Nama Siswa */}
                      <td className="p-2 border-r border-slate-200 font-bold text-slate-900 md:sticky md:left-0 bg-white z-10">
                        <div className="truncate max-w-[180px]" title={rec.siswaNama}>
                          {rec.siswaNama}
                        </div>
                        <span className="text-[9px] text-slate-400 font-mono font-normal block">
                          NISN: {rec.siswaNisn}
                        </span>
                      </td>

                      {/* Kelas Paralel */}
                      <td className="p-2 border-r border-slate-200 text-center font-black text-slate-700 bg-slate-50/30">
                        {rec.kelasParalel}
                      </td>

                      {/* Mapel */}
                      <td className="p-2 border-r border-slate-200 text-[10px] text-slate-600 font-medium truncate max-w-[120px]">
                        {rec.mapel}
                      </td>

                      {/* UH 1 to 10 Columns with direct input editing */}
                      {safeUhList.map((score, scoreIdx) => {
                        const dVal = rec.uhDates?.[scoreIdx];
                        if (isQuickEditMode) {
                          return (
                            <td key={`uh-${scoreIdx}`} className="p-0.5 border-r border-slate-200 text-center">
                              <input
                                type="number"
                                min="0"
                                max="100"
                                value={score}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) =>
                                  handleInlineScoreChange(
                                    rec,
                                    "uh",
                                    scoreIdx,
                                    e.target.value === "" ? 0 : Number(e.target.value)
                                  )
                                }
                                className={`w-9 sm:w-10 p-1 text-center font-extrabold text-xs rounded border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                                  score < kkmVal
                                    ? "bg-red-50 text-red-600 border-red-300"
                                    : "bg-emerald-50/40 text-slate-900 border-slate-200"
                                }`}
                                title={`UH ${scoreIdx + 1}: ${score} ${dVal ? `(Tgl: ${formatDateShort(dVal)})` : ""}`}
                              />
                            </td>
                          );
                        }
                        return (
                          <td
                            key={`uh-${scoreIdx}`}
                            className="p-1 border-r border-slate-200 text-center text-[10px]"
                            title={`UH ${scoreIdx + 1}: ${score} ${dVal ? `| Tanggal: ${formatDateFullIndo(dVal)}` : ""}`}
                          >
                            <span className={getScoreTextStyle(score, kkmVal)}>
                              {score}
                            </span>
                          </td>
                        );
                      })}

                      {/* T 1 to 5 Columns with direct input editing */}
                      {safeTList.map((score, tIdx) => {
                        const dVal = rec.tDates?.[tIdx];
                        if (isQuickEditMode) {
                          return (
                            <td key={`t-${tIdx}`} className="p-0.5 border-r border-slate-200 text-center bg-sky-50/20">
                              <input
                                type="number"
                                min="0"
                                max="100"
                                value={score}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) =>
                                  handleInlineScoreChange(
                                    rec,
                                    "t",
                                    tIdx,
                                    e.target.value === "" ? 0 : Number(e.target.value)
                                  )
                                }
                                className={`w-9 sm:w-10 p-1 text-center font-extrabold text-xs rounded border focus:outline-none focus:ring-1 focus:ring-sky-500 ${
                                  score < kkmVal
                                    ? "bg-red-50 text-red-600 border-red-300"
                                    : "bg-sky-50/50 text-slate-900 border-slate-200"
                                }`}
                                title={`Tugas ${tIdx + 1}: ${score} ${dVal ? `(Tgl: ${formatDateShort(dVal)})` : ""}`}
                              />
                            </td>
                          );
                        }
                        return (
                          <td
                            key={`t-${tIdx}`}
                            className="p-1 border-r border-slate-200 text-center text-[10px] bg-sky-50/20"
                            title={`Tugas ${tIdx + 1}: ${score} ${dVal ? `| Tanggal: ${formatDateFullIndo(dVal)}` : ""}`}
                          >
                            <span className={getScoreTextStyle(score, kkmVal)}>
                              {score}
                            </span>
                          </td>
                        );
                      })}

                      {/* Rerata Formatif (UH 1-10 & T 1-5) */}
                      <td className="p-2 border-r border-slate-200 text-center bg-emerald-50/50">
                        <span className={getScoreTextStyle(rerataFormatif, kkmVal)}>
                          {rerataFormatif}
                        </span>
                      </td>

                      {/* PTS */}
                      <td
                        className="p-0.5 border-r border-slate-200 text-center bg-amber-50/30"
                        title={`PTS: ${rec.pts} ${rec.ptsDate ? `| Tanggal: ${formatDateFullIndo(rec.ptsDate)}` : ""}`}
                      >
                        {isQuickEditMode ? (
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={rec.pts}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              handleInlineScoreChange(
                                rec,
                                "pts",
                                0,
                                e.target.value === "" ? 0 : Number(e.target.value)
                              )
                            }
                            className={`w-11 p-1 text-center font-extrabold text-xs rounded border focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                              rec.pts < kkmVal
                                ? "bg-red-50 text-red-600 border-red-300"
                                : "bg-white text-amber-900 border-amber-300"
                            }`}
                          />
                        ) : (
                          <span className={getScoreTextStyle(rec.pts, kkmVal)}>
                            {rec.pts}
                          </span>
                        )}
                      </td>

                      {/* PAS */}
                      <td
                        className="p-0.5 border-r border-slate-200 text-center bg-amber-50/30"
                        title={`PAS: ${rec.pas} ${rec.pasDate ? `| Tanggal: ${formatDateFullIndo(rec.pasDate)}` : ""}`}
                      >
                        {isQuickEditMode ? (
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={rec.pas}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              handleInlineScoreChange(
                                rec,
                                "pas",
                                0,
                                e.target.value === "" ? 0 : Number(e.target.value)
                              )
                            }
                            className={`w-11 p-1 text-center font-extrabold text-xs rounded border focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                              rec.pas < kkmVal
                                ? "bg-red-50 text-red-600 border-red-300"
                                : "bg-white text-amber-900 border-amber-300"
                            }`}
                          />
                        ) : (
                          <span className={getScoreTextStyle(rec.pas, kkmVal)}>
                            {rec.pas}
                          </span>
                        )}
                      </td>

                      {/* Rerata Akhir */}
                      <td className="p-2 border-r border-slate-200 text-center font-black bg-slate-100/60">
                        <span className={`text-xs ${getScoreTextStyle(nilaiAkhir, kkmVal)}`}>
                          {nilaiAkhir}
                        </span>
                      </td>

                      {/* Ketuntasan KKM (75) */}
                      <td className="p-2 border-r border-slate-200 text-center">
                        {isTuntas ? (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300">
                            ✓ Tuntas
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase text-red-800 bg-red-100 px-2 py-0.5 rounded-full border border-red-300">
                            ⚠ Remedial
                          </span>
                        )}
                      </td>

                      {/* Action Buttons (CRUD) */}
                      <td className="p-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => handleOpenEditModal(rec)}
                            className="p-1 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded transition"
                            title="Edit Data Nilai"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleResetRecordScores(rec.id, rec.siswaNama)}
                            className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded transition"
                            title="Kosongkan Semua Nilai ke 0"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteRecord(rec.id, rec.siswaNama)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition"
                            title="Hapus Rekap Nilai"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: ADD / EDIT GRADE RECORD */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-700" />
                {editingRecord ? "Edit Nilai Murid" : "Tambah Input Nilai Murid Baru"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRecord} className="space-y-4 text-xs">
              {/* Select Student or Custom Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">
                    Pilih Dari DATA SISWA *
                  </label>
                  <select
                    value={formData.siswaNisn}
                    onChange={(e) => handleSelectStudentChange(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-semibold bg-slate-50 text-slate-800"
                  >
                    {students.map((st) => (
                      <option key={st.nisn} value={st.nisn}>
                        {st.nama} ({st.kelasId}) – {st.nisn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">
                    Nama Lengkap Siswa *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.siswaNama}
                    onChange={(e) => setFormData({ ...formData, siswaNama: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-semibold"
                  />
                </div>
              </div>

              {/* Class, Semester, Mapel */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Kelas Paralel</label>
                  <select
                    value={formData.kelasParalel}
                    onChange={(e) => setFormData({ ...formData, kelasParalel: e.target.value })}
                    className="w-full p-2 rounded-xl border border-slate-200 font-bold bg-slate-50"
                  >
                    {availableClassesList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nama} ({c.studentCount} Siswa)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Semester</label>
                  <select
                    value={formData.semester}
                    onChange={(e) => setFormData({ ...formData, semester: e.target.value as any })}
                    className="w-full p-2 rounded-xl border border-slate-200 font-bold bg-slate-50"
                  >
                    <option value="1">Semester 1 (Ganjil)</option>
                    <option value="2">Semester 2 (Genap)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Mapel</label>
                  <input
                    type="text"
                    value={formData.mapel}
                    onChange={(e) => setFormData({ ...formData, mapel: e.target.value })}
                    className="w-full p-2 rounded-xl border border-slate-200 font-semibold"
                  />
                </div>
              </div>

              {/* 10 UH Score & Date Inputs */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-extrabold uppercase text-emerald-800 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    Nilai & Tanggal Ulangan Harian (UH 1 s/d 10)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, uhList: Array(10).fill(75) }))}
                      className="text-[9px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold px-2 py-0.5 rounded border border-slate-200"
                    >
                      Isi 75
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, uhList: Array(10).fill(80) }))}
                      className="text-[9px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded border border-emerald-200"
                    >
                      Isi 80
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, uhList: Array(10).fill(85) }))}
                      className="text-[9px] bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold px-2 py-0.5 rounded border border-indigo-200"
                    >
                      Isi 85
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, uhList: Array(10).fill(90) }))}
                      className="text-[9px] bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded border border-amber-200"
                    >
                      Isi 90
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200 max-h-56 overflow-y-auto">
                  {ensure10Uh(formData.uhList).map((score, i) => (
                    <div key={`modal-uh-${i}`} className="bg-white p-2 rounded-lg border border-slate-200 shadow-2xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black text-emerald-900">UH {i + 1}</span>
                        <span className="text-[8px] text-slate-400 font-semibold">Tgl UH</span>
                      </div>
                      <div className="grid grid-cols-1 gap-1">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={score}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => handleUhChange(i, e.target.value === "" ? 0 : Number(e.target.value))}
                          placeholder="Nilai"
                          className={`w-full p-1 rounded-md border text-center font-bold text-xs ${
                            score < formData.kkm
                              ? "bg-red-50 text-red-600 border-red-300"
                              : "bg-white text-slate-900 border-slate-300"
                          }`}
                        />
                        <input
                          type="date"
                          value={formData.uhDates?.[i] || ""}
                          onChange={(e) => handleUhDateChange(i, e.target.value)}
                          className="w-full p-1 rounded-md border border-slate-200 text-[10px] font-medium text-slate-700 bg-slate-50 text-center"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 5 Tugas Score & Date Inputs */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-extrabold uppercase text-sky-900 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    Nilai & Tanggal Tugas Terstruktur (T 1 s/d 5)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, tList: Array(5).fill(75) }))}
                      className="text-[9px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold px-2 py-0.5 rounded border border-slate-200"
                    >
                      Isi 75
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, tList: Array(5).fill(80) }))}
                      className="text-[9px] bg-sky-50 hover:bg-sky-100 text-sky-800 font-bold px-2 py-0.5 rounded border border-sky-200"
                    >
                      Isi 80
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, tList: Array(5).fill(85) }))}
                      className="text-[9px] bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold px-2 py-0.5 rounded border border-indigo-200"
                    >
                      Isi 85
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, tList: Array(5).fill(90) }))}
                      className="text-[9px] bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded border border-amber-200"
                    >
                      Isi 90
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 bg-sky-50/50 p-2.5 rounded-xl border border-sky-200">
                  {ensure5T(formData.tList, formData.uhList).map((score, i) => (
                    <div key={`modal-t-${i}`} className="bg-white p-2 rounded-lg border border-sky-200 shadow-2xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black text-sky-950">Tugas {i + 1}</span>
                        <span className="text-[8px] text-slate-400 font-semibold">Tgl Tugas</span>
                      </div>
                      <div className="grid grid-cols-1 gap-1">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={score}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => handleTChange(i, e.target.value === "" ? 0 : Number(e.target.value))}
                          placeholder="Nilai"
                          className={`w-full p-1 rounded-md border text-center font-bold text-xs ${
                            score < formData.kkm
                              ? "bg-red-50 text-red-600 border-red-300"
                              : "bg-white text-slate-900 border-slate-300"
                          }`}
                        />
                        <input
                          type="date"
                          value={formData.tDates?.[i] || ""}
                          onChange={(e) => handleTDateChange(i, e.target.value)}
                          className="w-full p-1 rounded-md border border-slate-200 text-[10px] font-medium text-slate-700 bg-slate-50 text-center"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* PTS, PAS, KKM with Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="bg-amber-50/60 p-2.5 rounded-xl border border-amber-200 space-y-1.5">
                  <label className="block text-[10px] font-extrabold text-amber-950 flex items-center justify-between">
                    <span>PTS (Sumatif)</span>
                    <span className="text-[8px] text-amber-800 font-normal">Nilai & Tanggal</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={formData.pts}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        pts: Math.min(100, Math.max(0, e.target.value === "" ? 0 : Number(e.target.value)))
                      })
                    }
                    placeholder="Nilai PTS"
                    className="w-full p-1.5 rounded-lg border border-amber-300 font-extrabold text-amber-900 bg-white text-xs"
                  />
                  <input
                    type="date"
                    value={formData.ptsDate || ""}
                    onChange={(e) => setFormData({ ...formData, ptsDate: e.target.value })}
                    className="w-full p-1 rounded-lg border border-amber-200 text-[10px] text-slate-800 bg-white"
                  />
                </div>

                <div className="bg-amber-50/60 p-2.5 rounded-xl border border-amber-200 space-y-1.5">
                  <label className="block text-[10px] font-extrabold text-amber-950 flex items-center justify-between">
                    <span>PAS (Sumatif)</span>
                    <span className="text-[8px] text-amber-800 font-normal">Nilai & Tanggal</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={formData.pas}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        pas: Math.min(100, Math.max(0, e.target.value === "" ? 0 : Number(e.target.value)))
                      })
                    }
                    placeholder="Nilai PAS"
                    className="w-full p-1.5 rounded-lg border border-amber-300 font-extrabold text-amber-900 bg-white text-xs"
                  />
                  <input
                    type="date"
                    value={formData.pasDate || ""}
                    onChange={(e) => setFormData({ ...formData, pasDate: e.target.value })}
                    className="w-full p-1 rounded-lg border border-amber-200 text-[10px] text-slate-800 bg-white"
                  />
                </div>

                <div className="bg-slate-100 p-2.5 rounded-xl border border-slate-200 space-y-1.5">
                  <label className="block text-[10px] font-extrabold text-slate-700">Acuan KKM</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={formData.kkm}
                    onChange={(e) => setFormData({ ...formData, kkm: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg border border-slate-300 font-extrabold text-slate-900 bg-white text-xs"
                  />
                  <p className="text-[9px] text-slate-500 italic">Nilai di bawah KKM ditandai warna merah.</p>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold shadow-md"
                >
                  Simpan Data Nilai
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: BATCH EVALUATION DATE SETTER FOR CLASS */}
      {isBatchDateModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 my-6 max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-4 shrink-0">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="p-1.5 bg-amber-100 text-amber-800 rounded-xl">
                    <Calendar className="w-5 h-5 text-amber-700" />
                  </span>
                  <h3 className="text-base font-black text-slate-900">
                    Atur & Edit Tanggal Pelaksanaan Evaluasi (UH 1 - 12, PTS, PAS)
                  </h3>
                  <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 font-extrabold text-[11px] rounded-full border border-emerald-300">
                    Kelas {selectedKelasParalel}
                  </span>
                  <span className="px-2.5 py-0.5 bg-slate-100 text-slate-700 font-bold text-[11px] rounded-full">
                    Semester {selectedSemester}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Sesuaikan tanggal pelaksanaan untuk setiap Ulangan Harian (UH 1 s/d 12), PTS, dan PAS sesuai jadwal pembelajaran {selectedMapel}.
                </p>
              </div>
              <button
                onClick={() => setIsBatchDateModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form onSubmit={handleSaveBatchDates} className="space-y-4 overflow-y-auto pr-1 py-1 text-xs flex-1">
              {/* Quick Assistant & Generation Toolbar */}
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>Aksi Cepat & Generator Jadwal:</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowAutoRoutine(!showAutoRoutine)}
                      className={`px-3 py-1.5 rounded-xl font-extrabold text-[11px] transition flex items-center gap-1 border ${
                        showAutoRoutine
                          ? "bg-amber-500 text-slate-950 border-amber-400 shadow-sm"
                          : "bg-white hover:bg-slate-100 text-slate-700 border-slate-300"
                      }`}
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>{showAutoRoutine ? "Tutup Generator" : "Generator Otomatis (Rutin)"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetToDefaultDates}
                      className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] rounded-xl border border-slate-300 transition flex items-center gap-1"
                      title="Kembalikan ke susunan tanggal bawaan kurikulum semester"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                      <span>Bawaan</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSetAllToToday}
                      className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] rounded-xl border border-slate-300 transition flex items-center gap-1"
                      title="Isi seluruh UH 1 s/d 12 dengan tanggal hari ini"
                    >
                      <CalendarDays className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Hari Ini ke Semua</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAllUhDates}
                      className="px-2.5 py-1.5 bg-white hover:bg-red-50 text-red-600 font-bold text-[11px] rounded-xl border border-red-200 transition flex items-center gap-1"
                      title="Kosongkan seluruh tanggal UH"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-500" />
                      <span>Kosongkan</span>
                    </button>
                  </div>
                </div>

                {/* Generator Details Panel */}
                {showAutoRoutine && (
                  <div className="bg-amber-50/70 p-3.5 rounded-xl border border-amber-200 space-y-3 transition">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[11px] text-amber-950 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-amber-700" />
                        Atur Pola Berkala untuk UH 1 s/d UH 12:
                      </span>
                      <span className="text-[10px] text-amber-800">
                        Otomatis mengisi tanggal berurutan dari UH 1 ke UH 12
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-amber-900 mb-1">
                          Tanggal Mulai (UH 1):
                        </label>
                        <input
                          type="date"
                          value={autoGenStartDate}
                          onChange={(e) => setAutoGenStartDate(e.target.value)}
                          className="w-full p-1.5 rounded-lg border border-amber-300 bg-white font-bold text-xs text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-amber-900 mb-1">
                          Jeda Evaluasi:
                        </label>
                        <select
                          value={autoGenInterval}
                          onChange={(e) => setAutoGenInterval(Number(e.target.value))}
                          className="w-full p-1.5 rounded-lg border border-amber-300 bg-white font-bold text-xs text-slate-800"
                        >
                          <option value={7}>Setiap 1 Minggu (7 Hari)</option>
                          <option value={14}>Setiap 2 Minggu (14 Hari - Rekomendasi)</option>
                          <option value={21}>Setiap 3 Minggu (21 Hari)</option>
                          <option value={30}>Setiap 1 Bulan (30 Hari)</option>
                        </select>
                      </div>
                      <div className="flex flex-col justify-end space-y-2">
                        <label className="flex items-center gap-2 cursor-pointer text-[10px] font-bold text-amber-950 select-none">
                          <input
                            type="checkbox"
                            checked={autoGenSkipWeekend}
                            onChange={(e) => setAutoGenSkipWeekend(e.target.checked)}
                            className="rounded text-amber-600 focus:ring-amber-500 w-4 h-4"
                          />
                          <span>Hindari Libur (Sabtu/Ahad ➡️ Senin)</span>
                        </label>
                        <button
                          type="button"
                          onClick={handleGenerateRoutineDates}
                          className="w-full py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-lg shadow-sm border border-amber-400 transition flex items-center justify-center gap-1.5"
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                          <span>Terapkan Pola ke UH 1 - 12</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Tab Navigation Filter */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterUhTab("all")}
                    className={`px-3 py-1.5 rounded-xl font-extrabold text-[11px] transition ${
                      filterUhTab === "all"
                        ? "bg-slate-900 text-white shadow-sm"
                        : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                    }`}
                  >
                    Semua Evaluasi (12 UH & Ujian)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterUhTab("uh1-6")}
                    className={`px-3 py-1.5 rounded-xl font-extrabold text-[11px] transition ${
                      filterUhTab === "uh1-6"
                        ? "bg-emerald-700 text-white shadow-sm"
                        : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    UH 1 s/d 6 (Paruh Awal)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterUhTab("uh7-12")}
                    className={`px-3 py-1.5 rounded-xl font-extrabold text-[11px] transition ${
                      filterUhTab === "uh7-12"
                        ? "bg-emerald-700 text-white shadow-sm"
                        : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    UH 7 s/d 12 (Paruh Akhir)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterUhTab("ujian")}
                    className={`px-3 py-1.5 rounded-xl font-extrabold text-[11px] transition ${
                      filterUhTab === "ujian"
                        ? "bg-amber-600 text-white shadow-sm"
                        : "bg-amber-50 hover:bg-amber-100 text-amber-900"
                    }`}
                  >
                    PTS & PAS Saja
                  </button>
                </div>

                <span className="text-[10px] text-slate-400 font-bold">
                  Klik tombol aksi di setiap kartu untuk ubah cepat
                </span>
              </div>

              {/* UH 1-12 Dates Cards Grid */}
              {filterUhTab !== "ujian" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-black uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Tanggal Pelaksanaan Ulangan Harian (UH)</span>
                    </label>
                    <span className="text-[10px] text-slate-500 font-medium">
                      Format: Tanggal / Bulan / Tahun
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {batchUhDates.map((dVal, i) => {
                      // Filter checks
                      if (filterUhTab === "uh1-6" && i >= 6) return null;
                      if (filterUhTab === "uh7-12" && i < 6) return null;

                      const dayInfo = getDayInfo(dVal);

                      return (
                        <div
                          key={i}
                          className="bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-emerald-400 transition space-y-2 flex flex-col justify-between"
                        >
                          {/* Card Header: UH Badge & Day info */}
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-950 rounded-lg text-xs font-black border border-emerald-300">
                              UH {i + 1}
                            </span>

                            {/* Day Status Tag */}
                            {dayInfo.isSunday ? (
                              <span className="text-[9.5px] font-extrabold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                Ahad (Libur)
                              </span>
                            ) : dayInfo.isSaturday ? (
                              <span className="text-[9.5px] font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                Sabtu
                              </span>
                            ) : dVal ? (
                              <span className="text-[9.5px] font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                {dayInfo.dayName}
                              </span>
                            ) : (
                              <span className="text-[9.5px] font-bold text-slate-400 bg-slate-50 px-2 py-0.5 rounded-full italic">
                                Belum diatur
                              </span>
                            )}
                          </div>

                          {/* Date Input */}
                          <div className="space-y-1">
                            <input
                              type="date"
                              value={dVal || ""}
                              onChange={(e) => handleUpdateSingleUhDate(i, e.target.value)}
                              className="w-full p-2 rounded-xl border border-slate-300 text-xs font-black text-slate-900 bg-slate-50/50 hover:bg-white focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
                            />
                            <div className="text-[10px] font-medium text-slate-500 px-0.5 truncate" title={dayInfo.formatted}>
                              {dayInfo.formatted}
                            </div>
                          </div>

                          {/* Quick Mini Actions for this UH */}
                          <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-100 text-[9.5px]">
                            <button
                              type="button"
                              onClick={() => handleSetSingleUhToday(i)}
                              className="px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded"
                              title="Set ke tanggal hari ini"
                            >
                              Hari Ini
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAddDaysToSingleUh(i, 7)}
                              className="px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded"
                              title="Tambah 7 hari dari tanggal saat ini"
                            >
                              +7h
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAddDaysToSingleUh(i, 14)}
                              className="px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded"
                              title="Tambah 14 hari dari tanggal saat ini"
                            >
                              +14h
                            </button>
                            {i > 0 && (
                              <button
                                type="button"
                                onClick={() => handleCopyPrevUhDate(i)}
                                className="px-1.5 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded flex items-center gap-0.5"
                                title={`Salin tanggal dari UH ${i}`}
                              >
                                <Copy className="w-2.5 h-2.5" />
                                <span>Salin UH{i}</span>
                              </button>
                            )}
                            {dVal && (
                              <button
                                type="button"
                                onClick={() => handleClearSingleUhDate(i)}
                                className="px-1.5 py-0.5 hover:bg-red-50 text-red-600 font-bold rounded ml-auto"
                                title="Kosongkan tanggal UH ini"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* PTS & PAS Dates (Sumatif) */}
              {(filterUhTab === "all" || filterUhTab === "ujian") && (
                <div className="space-y-2 pt-2">
                  <label className="text-[11px] font-black uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-amber-600" />
                    <span>Tanggal Penilaian Sumatif (PTS & PAS)</span>
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* PTS Card */}
                    <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-amber-700" />
                          Penilaian Tengah Semester (PTS)
                        </span>
                        {getDayInfo(batchPtsDate).dayName !== "-" && (
                          <span className="text-[10px] font-extrabold text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full">
                            {getDayInfo(batchPtsDate).dayName}
                          </span>
                        )}
                      </div>
                      <input
                        type="date"
                        value={batchPtsDate || ""}
                        onChange={(e) => setBatchPtsDate(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-amber-300 text-xs font-black text-slate-900 bg-white focus:ring-2 focus:ring-amber-500"
                      />
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-medium text-amber-900">{getDayInfo(batchPtsDate).formatted}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            const y = now.getFullYear();
                            const m = String(now.getMonth() + 1).padStart(2, "0");
                            const d = String(now.getDate()).padStart(2, "0");
                            setBatchPtsDate(`${y}-${m}-${d}`);
                          }}
                          className="px-2 py-0.5 bg-amber-200 hover:bg-amber-300 text-amber-950 font-bold rounded-lg transition"
                        >
                          Hari Ini
                        </button>
                      </div>
                    </div>

                    {/* PAS Card */}
                    <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 text-amber-700" />
                          Penilaian Akhir Semester (PAS)
                        </span>
                        {getDayInfo(batchPasDate).dayName !== "-" && (
                          <span className="text-[10px] font-extrabold text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full">
                            {getDayInfo(batchPasDate).dayName}
                          </span>
                        )}
                      </div>
                      <input
                        type="date"
                        value={batchPasDate || ""}
                        onChange={(e) => setBatchPasDate(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-amber-300 text-xs font-black text-slate-900 bg-white focus:ring-2 focus:ring-amber-500"
                      />
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-medium text-amber-900">{getDayInfo(batchPasDate).formatted}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            const y = now.getFullYear();
                            const m = String(now.getMonth() + 1).padStart(2, "0");
                            const d = String(now.getDate()).padStart(2, "0");
                            setBatchPasDate(`${y}-${m}-${d}`);
                          }}
                          className="px-2 py-0.5 bg-amber-200 hover:bg-amber-300 text-amber-950 font-bold rounded-lg transition"
                        >
                          Hari Ini
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Scope Selector: Apply to Which Class? */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2">
                <label className="text-[11px] font-black text-slate-800 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-slate-600" />
                  <span>Jangkauan Penerapan Tanggal:</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label
                    className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                      batchDateScope === "current"
                        ? "bg-emerald-50 border-emerald-400 ring-1 ring-emerald-400"
                        : "bg-white border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <input
                      type="radio"
                      name="dateScope"
                      checked={batchDateScope === "current"}
                      onChange={() => setBatchDateScope("current")}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <div className="font-extrabold text-slate-900 text-[11px]">Hanya Kelas {selectedKelasParalel}</div>
                      <div className="text-[9.5px] text-slate-500">Khusus siswa di kelas aktif ini</div>
                    </div>
                  </label>

                  <label
                    className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                      batchDateScope === "level"
                        ? "bg-emerald-50 border-emerald-400 ring-1 ring-emerald-400"
                        : "bg-white border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <input
                      type="radio"
                      name="dateScope"
                      checked={batchDateScope === "level"}
                      onChange={() => setBatchDateScope("level")}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <div className="font-extrabold text-slate-900 text-[11px]">
                        Tingkat {selectedKelasParalel.charAt(0)} ({allParallelClasses.find(g => g.level.includes(selectedKelasParalel.charAt(0)))?.items.join(', ')})
                      </div>
                      <div className="text-[9.5px] text-slate-500">Seluruh kelas paralel jenjang ini</div>
                    </div>
                  </label>

                  <label
                    className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                      batchDateScope === "all"
                        ? "bg-emerald-50 border-emerald-400 ring-1 ring-emerald-400"
                        : "bg-white border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <input
                      type="radio"
                      name="dateScope"
                      checked={batchDateScope === "all"}
                      onChange={() => setBatchDateScope("all")}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <div className="font-extrabold text-slate-900 text-[11px]">Seluruh Kelas Paralel</div>
                      <div className="text-[9.5px] text-slate-500">Semua kelas (7A s/d 9D)</div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Modal Actions Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 shrink-0">
                <span className="text-[11px] text-amber-800 font-bold bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-600" />
                  <span>
                    {batchDateScope === "current" && `Berlaku untuk Kelas ${selectedKelasParalel} (${selectedMapel} - Semester ${selectedSemester})`}
                    {batchDateScope === "level" && `Berlaku serentak untuk seluruh Kelas Tingkat ${selectedKelasParalel.charAt(0)}`}
                    {batchDateScope === "all" && `Berlaku serentak untuk seluruh kelas (7A s.d. 9D)`}
                  </span>
                </span>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setIsBatchDateModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-extrabold hover:bg-slate-50 transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black shadow-md border border-emerald-600 transition flex items-center gap-2"
                  >
                    <Save className="w-4 h-4" />
                    <span>Simpan & Terapkan Tanggal</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: BATCH SCORE SETTER FOR CLASS */}
      {isBatchScoreModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Target className="w-4 h-4 text-indigo-600" />
                  Pengisian Nilai Massal Kelas {selectedKelasParalel}
                </h3>
                <p className="text-[11px] text-slate-500 font-medium">
                  Isi nilai UH (1-12), PTS, atau PAS secara cepat untuk seluruh {activeRecords.length} siswa di Kelas {selectedKelasParalel}
                </p>
              </div>
              <button
                onClick={() => setIsBatchScoreModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBatchScores} className="space-y-4 text-xs">
              {/* Target Selection */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-extrabold uppercase text-slate-700 block">
                  Pilih Target Kolom Evaluasi
                </label>
                <select
                  value={batchScoreTarget}
                  onChange={(e) => setBatchScoreTarget(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 font-bold text-slate-800 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-600"
                >
                  <option value="all_formatif">⚡ SEMUA FORMATIF (UH 1-10 & Tugas 1-5)</option>
                  <option value="all_uh">⚡ SELURUH UH (UH 1 s/d UH 10)</option>
                  <option value="all_t">⚡ SELURUH TUGAS (Tugas 1 s/d Tugas 5)</option>
                  <optgroup label="Ulangan Harian (UH)">
                    <option value="uh1">UH 1 (Ulangan Harian 1)</option>
                    <option value="uh2">UH 2 (Ulangan Harian 2)</option>
                    <option value="uh3">UH 3 (Ulangan Harian 3)</option>
                    <option value="uh4">UH 4 (Ulangan Harian 4)</option>
                    <option value="uh5">UH 5 (Ulangan Harian 5)</option>
                    <option value="uh6">UH 6 (Ulangan Harian 6)</option>
                    <option value="uh7">UH 7 (Ulangan Harian 7)</option>
                    <option value="uh8">UH 8 (Ulangan Harian 8)</option>
                    <option value="uh9">UH 9 (Ulangan Harian 9)</option>
                    <option value="uh10">UH 10 (Ulangan Harian 10)</option>
                  </optgroup>
                  <optgroup label="Tugas Terstruktur (T)">
                    <option value="t1">T 1 (Tugas 1)</option>
                    <option value="t2">T 2 (Tugas 2)</option>
                    <option value="t3">T 3 (Tugas 3)</option>
                    <option value="t4">T 4 (Tugas 4)</option>
                    <option value="t5">T 5 (Tugas 5)</option>
                  </optgroup>
                  <optgroup label="Penilaian Sumatif">
                    <option value="pts">PTS (Penilaian Tengah Semester)</option>
                    <option value="pas">PAS (Penilaian Akhir Semester)</option>
                  </optgroup>
                </select>
              </div>

              {/* Score Input */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-extrabold uppercase text-slate-700 block">
                  Nilai Yang Diterapkan (0 - 100)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={batchScoreVal}
                    onChange={(e) => setBatchScoreVal(Number(e.target.value))}
                    className="w-full p-3 rounded-xl border border-indigo-300 font-black text-lg text-indigo-950 bg-indigo-50/50 text-center focus:bg-white"
                  />
                  <div className="grid grid-cols-3 gap-1">
                    {[75, 80, 85, 88, 90, 95].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setBatchScoreVal(val)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-bold transition ${
                          batchScoreVal === val
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200"
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Info summary */}
              <div className="bg-indigo-50/70 p-3 rounded-xl border border-indigo-200 text-[11px] text-indigo-900 space-y-1">
                <div className="font-extrabold flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-indigo-600" />
                  <span>Ringkasan Penerapan Massal:</span>
                </div>
                <p>
                  Mengisi nilai <span className="font-black text-indigo-950">{batchScoreVal}</span> pada{" "}
                  <span className="font-bold underline">
                    {batchScoreTarget === "all_formatif"
                      ? "Seluruh Nilai Formatif (UH 1-10 & Tugas 1-5)"
                      : batchScoreTarget === "all_uh"
                      ? "Seluruh UH 1 s/d 10"
                      : batchScoreTarget === "all_t"
                      ? "Seluruh Tugas 1 s/d 5"
                      : batchScoreTarget.startsWith("uh")
                      ? `UH ${batchScoreTarget.replace("uh", "")}`
                      : batchScoreTarget.startsWith("t")
                      ? `Tugas ${batchScoreTarget.replace("t", "")}`
                      : batchScoreTarget.toUpperCase()}
                  </span>{" "}
                  untuk seluruh <span className="font-black">{activeRecords.length} siswa</span> di Kelas {selectedKelasParalel}.
                </p>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsBatchScoreModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black shadow-md border border-indigo-500"
                >
                  Terapkan Ke Seluruh Siswa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {isPrintViewOpen && (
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
              #printable-rekap-paralel, #printable-rekap-paralel * {
                visibility: visible !important;
              }
              #printable-rekap-paralel {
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
                    Pratinjau Dokumen Cetak Rekap Nilai Siswa
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Kelas Paralel {selectedKelasParalel} • Semester {selectedSemester} ({selectedSemester === "1" ? "Ganjil" : "Genap"})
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
                    value={printTanggalCetak}
                    onChange={(e) => setPrintTanggalCetak(e.target.value)}
                    className="text-xs font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      const y = now.getFullYear();
                      const m = String(now.getMonth() + 1).padStart(2, "0");
                      const d = String(now.getDate()).padStart(2, "0");
                      setPrintTanggalCetak(`${y}-${m}-${d}`);
                    }}
                    className="text-[10px] font-extrabold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-2 py-1 rounded transition cursor-pointer"
                  >
                    Hari Ini
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleOpenInNewWindowParalel}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer"
                  title="Buka dokumen di tab/jendela baru untuk cetak bebas batasan browser"
                >
                  <ExternalLink className="w-4 h-4 text-emerald-400" />
                  <span>Buka Jendela Baru</span>
                </button>

                <button
                  type="button"
                  onClick={handleExecutePrint}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer"
                  title="Cetak dokumen langsung"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Dokumen</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintViewOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition cursor-pointer"
                  title="Tutup Pratinjau"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Document Container */}
            <div id="printable-rekap-paralel" className="space-y-4 text-black font-sans">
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
                    LAPORAN REKAPITULASI HASIL PENILAIAN PESERTA DIDIK
                  </h3>
                  <p className="text-xs font-semibold text-slate-700">
                    Mata Pelajaran: {selectedMapel}
                  </p>
                </div>

                {/* Metadata Box with Tanggal Cetak */}
                <div className="bg-slate-50 border border-black p-2.5 rounded text-[10px] grid grid-cols-2 gap-2">
                  <div className="space-y-0.5">
                    <p>Kelas Paralel: <strong>{selectedKelasParalel}</strong></p>
                    <p>Semester: <strong>{selectedSemester === "1" ? "1 (Ganjil)" : "2 (Genap)"}</strong></p>
                    <p>Tahun Pelajaran: <strong>2026/2027</strong></p>
                    <p>Standar KKM: <strong>75 (Tuntas)</strong></p>
                  </div>
                  <div className="space-y-0.5 text-right">
                    <p>Tanggal Cetak: <strong className="text-black bg-amber-100/90 px-1.5 py-0.5 rounded border border-amber-300 font-bold">{formatDateIndoLong(printTanggalCetak)}</strong></p>
                    <p>Jumlah Siswa: <strong>{activeRecords.length} Murid</strong></p>
                    <p>Guru Pengampu: <strong>Sadiqul Alim, S.Pd.I., M.Pd.</strong></p>
                    <p>NIP: <strong>19790917 201407 1 004</strong></p>
                  </div>
                </div>
              </div>

              {/* Table Print with Dates */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-black text-[9px]">
                  <thead>
                    <tr className="bg-gray-200 text-center font-bold">
                      <th className="border border-black p-1 w-6" rowSpan={2}>No</th>
                      <th className="border border-black p-1 min-w-[130px]" rowSpan={2}>Nama Siswa</th>
                      <th className="border border-black p-1 w-20" rowSpan={2}>NISN</th>
                      <th className="border border-black p-1" colSpan={10}>
                        Ulangan Harian (UH 1 - 10)
                      </th>
                      <th className="border border-black p-1" colSpan={5}>
                        Tugas (T 1 - 5)
                      </th>
                      <th className="border border-black p-1 w-11" rowSpan={2}>Rerata Formatif</th>
                      <th className="border border-black p-1 w-11" rowSpan={2}>
                        <div>PTS</div>
                        {activeRecords[0]?.ptsDate && (
                          <div className="text-[7px] font-normal text-slate-700 mt-0.5">
                            {formatDateShort(activeRecords[0].ptsDate)}
                          </div>
                        )}
                      </th>
                      <th className="border border-black p-1 w-11" rowSpan={2}>
                        <div>PAS</div>
                        {activeRecords[0]?.pasDate && (
                          <div className="text-[7px] font-normal text-slate-700 mt-0.5">
                            {formatDateShort(activeRecords[0].pasDate)}
                          </div>
                        )}
                      </th>
                      <th className="border border-black p-1 w-11" rowSpan={2}>Nilai Akhir</th>
                      <th className="border border-black p-1 w-9" rowSpan={2}>KKM</th>
                      <th className="border border-black p-1 w-12" rowSpan={2}>Ket.</th>
                    </tr>
                    <tr className="bg-gray-100 text-center font-bold">
                      {/* UH 1 to 10 */}
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num, idx) => {
                        const dateVal = activeRecords[0]?.uhDates?.[idx];
                        return (
                          <th key={`print-uh-${num}`} className="border border-black p-0.5 min-w-[22px]">
                            <div className="font-extrabold text-[8.5px] leading-tight">UH{num}</div>
                            <div className="text-[6.5px] font-normal text-slate-700 leading-tight">
                              {dateVal ? formatDateShort(dateVal) : "-"}
                            </div>
                          </th>
                        );
                      })}
                      {/* T 1 to 5 */}
                      {[1, 2, 3, 4, 5].map((num, idx) => {
                        const dateVal = activeRecords[0]?.tDates?.[idx];
                        return (
                          <th key={`print-t-${num}`} className="border border-black p-0.5 min-w-[22px] bg-sky-50/50">
                            <div className="font-extrabold text-[8.5px] leading-tight">T{num}</div>
                            <div className="text-[6.5px] font-normal text-slate-700 leading-tight">
                              {dateVal ? formatDateShort(dateVal) : "-"}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {activeRecords.map((rec, i) => {
                      const safeUhList = ensure10Uh(rec.uhList);
                      const safeTList = ensure5T(rec.tList, rec.uhList);
                      const rerataFormatif = computeRerataFormatif(safeUhList, safeTList);
                      const nilaiAkhir = computeNilaiAkhir(rerataFormatif, rec.pts, rec.pas);
                      const kkmVal = rec.kkm || 75;
                      const isTuntas = nilaiAkhir >= kkmVal;

                      return (
                        <tr key={rec.id} className="text-center">
                          <td className="border border-black p-1">{i + 1}</td>
                          <td className="border border-black p-1 text-left font-bold">{rec.siswaNama}</td>
                          <td className="border border-black p-1 font-mono text-[8.5px]">{rec.siswaNisn}</td>
                          {/* UH 1-10 */}
                          {safeUhList.map((score, sIdx) => (
                            <td
                              key={`print-uh-${sIdx}`}
                              className={`border border-black p-0.5 ${
                                score >= kkmVal ? "text-black font-bold" : "text-red-600 font-black bg-red-50"
                              }`}
                            >
                              {score}
                            </td>
                          ))}
                          {/* T 1-5 */}
                          {safeTList.map((score, tIdx) => (
                            <td
                              key={`print-t-${tIdx}`}
                              className={`border border-black p-0.5 bg-sky-50/30 ${
                                score >= kkmVal ? "text-black font-bold" : "text-red-600 font-black bg-red-50"
                              }`}
                            >
                              {score}
                            </td>
                          ))}
                          <td className={`border border-black p-1 font-bold ${rerataFormatif >= kkmVal ? "text-black" : "text-red-600 font-black"}`}>
                            {rerataFormatif}
                          </td>
                          <td className={`border border-black p-1 ${rec.pts >= kkmVal ? "text-black font-bold" : "text-red-600 font-black"}`}>
                            {rec.pts}
                          </td>
                          <td className={`border border-black p-1 ${rec.pas >= kkmVal ? "text-black font-bold" : "text-red-600 font-black"}`}>
                            {rec.pas}
                          </td>
                          <td className={`border border-black p-1 font-black ${nilaiAkhir >= kkmVal ? "text-black" : "text-red-600"}`}>
                            {nilaiAkhir}
                          </td>
                          <td className="border border-black p-1 font-bold">{kkmVal}</td>
                          <td className={`border border-black p-1 text-[8px] font-bold ${isTuntas ? "text-emerald-800" : "text-red-600"}`}>
                            {isTuntas ? "Tuntas" : "Remedial"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Rincian Tanggal Pelaksanaan Penilaian Box */}
              <div className="border border-slate-400 p-2 rounded text-[8.5px] text-slate-800 bg-slate-50 space-y-1">
                <p className="font-bold text-[9px] uppercase tracking-wide text-black border-b border-slate-300 pb-0.5">
                  Jadwal Tanggal Pelaksanaan Penilaian Terdaftar:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n, i) => (
                    <div key={n}>
                      UH {n}: <strong>{formatDateFullIndo(activeRecords[0]?.uhDates?.[i])}</strong>
                    </div>
                  ))}
                  <div>PTS: <strong>{formatDateFullIndo(activeRecords[0]?.ptsDate)}</strong></div>
                  <div>PAS: <strong>{formatDateFullIndo(activeRecords[0]?.pasDate)}</strong></div>
                </div>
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
                    Rebang Tangkas, {formatDateIndoDateOnly(printTanggalCetak)}<br />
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
                <span>Dicetak pada: {formatDateIndoLong(printTanggalCetak)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Inline Confirmation Modal (Delete / Reset) */}
      {pendingConfirmAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className={`p-2.5 rounded-xl shrink-0 ${
                pendingConfirmAction.type === "delete" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
              }`}>
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-slate-900">
                  {pendingConfirmAction.type === "delete"
                    ? "Hapus Data Penilaian Siswa?"
                    : "Kosongkan Semua Nilai ke 0?"}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {pendingConfirmAction.type === "delete"
                    ? `Data nilai milik "${pendingConfirmAction.nama}" pada Kelas ${selectedKelasParalel} Semester ${selectedSemester} akan dihapus dari daftar aktif (dapat dipulihkan kembali).`
                    : `Seluruh skor UH 1–10, Tugas 1–5, PTS, dan PAS milik "${pendingConfirmAction.nama}" akan direset menjadi 0.`}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPendingConfirmAction(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeConfirmedAction}
                className={`px-4 py-2 text-white text-xs font-extrabold rounded-xl transition cursor-pointer shadow-sm ${
                  pendingConfirmAction.type === "delete"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-amber-600 hover:bg-amber-700"
                }`}
              >
                {pendingConfirmAction.type === "delete" ? "Ya, Hapus Data" : "Ya, Reset ke 0"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload & Import Nilai Paralel Modal */}
      {isUploadNilaiModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-4 sm:p-6 shadow-2xl space-y-4 text-left border border-slate-200 max-h-[92dvh] flex flex-col">
            <div className="flex items-start sm:items-center justify-between gap-2 border-b border-slate-100 pb-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 bg-blue-100 text-blue-700 rounded-xl shrink-0">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                    Upload &amp; Impor Nilai Semester ({uploadTargetKelas === "Semua" ? "Semua Kelas" : `Kelas ${uploadTargetKelas}`} • Sem {selectedSemester})
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-500 font-medium">
                    Unggah file Excel (.xlsx/.xls), CSV, atau tempel data nilai UH 1–10, Tugas 1–5, PTS, dan PAS
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsUploadNilaiModalOpen(false);
                  setUploadRawText("");
                  setUploadParsedList([]);
                  setUploadError(null);
                  lastUploadMatrixRef.current = null;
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
                    htmlFor="modal-pilih-kelas-paralel"
                    className="block font-extrabold text-slate-800 text-xs"
                  >
                    Pilih Kelas Target Upload Nilai
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Tentukan kelas agar template dan baris nilai tanpa kolom Kelas otomatis masuk ke kelas tersebut.
                  </p>
                </div>
                <select
                  id="modal-pilih-kelas-paralel"
                  value={uploadTargetKelas}
                  onChange={(e) => {
                    const nextKelas = e.target.value;
                    setUploadTargetKelas(nextKelas);
                    if (lastUploadMatrixRef.current) {
                      parseParalelMatrixRows(lastUploadMatrixRef.current, nextKelas);
                    } else if (uploadRawText.trim() && !uploadRawText.startsWith("File Excel:")) {
                      parseParalelTextData(uploadRawText, nextKelas);
                    }
                  }}
                  className="px-3 py-2 rounded-xl border border-blue-300 bg-white text-xs font-extrabold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer w-full sm:w-auto min-w-0 shrink-0"
                >
                  <option value="Semua">Semua Kelas (Sesuai Kolom / Data Siswa)</option>
                  {availableClassesList.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      Kelas {cls.id} ({cls.studentCount} Siswa)
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3.5 bg-blue-50/70 border border-blue-200/70 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <span className="font-bold text-blue-950 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4 h-4 text-blue-700" />
                    Template & Kompatibel Hasil Unduh Excel
                  </span>
                  <p className="text-[11px] text-blue-800 leading-relaxed">
                    Kolom: <code className="bg-blue-100 px-1 py-0.5 rounded font-mono font-bold">NISN, Nama Siswa, Kelas, UH 1..UH 10, T 1..T 5, PTS, PAS</code>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadTemplateParalelXls}
                    className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition cursor-pointer text-xs"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-amber-300" />
                    <span>Template XLS</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadTemplateParalelCsv}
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
                  onClick={() => setUploadTab("file")}
                  className={`py-2 px-4 font-bold border-b-2 transition flex items-center gap-1.5 ${
                    uploadTab === "file"
                      ? "border-blue-600 text-blue-700"
                      : "border-transparent text-slate-400 hover:text-slate-600"
                  }`}
                >
                  <FileUp className="w-4 h-4" />
                  <span>Pilih Berkas Excel / CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUploadTab("paste")}
                  className={`py-2 px-4 font-bold border-b-2 transition flex items-center gap-1.5 ${
                    uploadTab === "paste"
                      ? "border-blue-600 text-blue-700"
                      : "border-transparent text-slate-400 hover:text-slate-600"
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  <span>Tempel Data dari Excel</span>
                </button>
              </div>

              {uploadTab === "file" ? (
                <div className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-6 text-center space-y-3 bg-slate-50/50 transition">
                  <div className="p-3 bg-blue-100 text-blue-700 rounded-full w-12 h-12 mx-auto flex items-center justify-center">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="block font-bold text-slate-800 text-sm">
                      Pilih berkas nilai (.xlsx, .xls, .csv, atau .txt)
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Mendukung file hasil Unduh Excel, Template XLS/CSV, atau file Excel buatan sendiri
                    </span>
                  </div>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,.txt"
                    onChange={handleUploadParalelFile}
                    className="block w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-blue-600 file:text-white hover:file:bg-blue-700 file:cursor-pointer cursor-pointer"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="block font-bold text-slate-700">
                    Tempelkan Baris Data Nilai (Salin dari Excel / Google Sheets):
                  </label>
                  <textarea
                    rows={5}
                    value={uploadRawText}
                    onChange={(e) => {
                      setUploadRawText(e.target.value);
                      parseParalelTextData(e.target.value);
                    }}
                    placeholder={"0098765431\tAhmad Fauzi\tVII-A\t85\t86\t84\t88\t87\t85\t84\t86\t88\t89\t85\t88\t86\t90\t88\t84\t86"}
                    className="w-full p-3 font-mono text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              )}

              {uploadError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-2 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {uploadParsedList.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Pratinjau Data Nilai ({uploadParsedList.length} Siswa Terdeteksi)
                  </span>
                  <div className="max-h-52 overflow-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead className="bg-slate-100 text-slate-600 font-bold sticky top-0">
                        <tr>
                          <th className="p-2">No</th>
                          <th className="p-2">NISN</th>
                          <th className="p-2">Nama Siswa</th>
                          <th className="p-2">Kelas</th>
                          <th className="p-2 text-center">Rerata Formatif</th>
                          <th className="p-2 text-center">PTS</th>
                          <th className="p-2 text-center">PAS</th>
                          <th className="p-2 text-center">Nilai Akhir</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {uploadParsedList.map((rec, idx) => {
                          const rerataF = computeRerataFormatif(rec.uhList, rec.tList);
                          const na = computeNilaiAkhir(rerataF, rec.pts, rec.pas);
                          return (
                            <tr key={`${rec.id}-${idx}`} className="hover:bg-slate-50">
                              <td className="p-2 text-slate-400 font-bold">{idx + 1}</td>
                              <td className="p-2 font-mono font-bold text-slate-800">{rec.siswaNisn}</td>
                              <td className="p-2 font-bold text-slate-900">{rec.siswaNama}</td>
                              <td className="p-2">
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold">
                                  {rec.kelasParalel}
                                </span>
                              </td>
                              <td className="p-2 text-center font-semibold">{rerataF}</td>
                              <td className="p-2 text-center font-semibold">{rec.pts}</td>
                              <td className="p-2 text-center font-semibold">{rec.pas}</td>
                              <td className={`p-2 text-center font-black ${na >= 75 ? "text-emerald-700" : "text-red-600"}`}>
                                {na}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 shrink-0">
              <span className="text-slate-400 text-[11px] font-medium">
                {uploadParsedList.length > 0
                  ? `${uploadParsedList.length} nilai siswa siap diterapkan pada Semester ${selectedSemester}.`
                  : "Silakan pilih berkas atau tempel data terlebih dahulu."}
              </span>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsUploadNilaiModalOpen(false);
                    setUploadRawText("");
                    setUploadParsedList([]);
                    setUploadError(null);
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition text-xs"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={uploadParsedList.length === 0}
                  onClick={handleConfirmUploadParalel}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-bold rounded-xl shadow-md transition flex items-center gap-1.5 text-xs"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan Nilai ({uploadParsedList.length} Siswa)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
