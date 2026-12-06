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

  // Helper to normalize and match class IDs flexibly (e.g. VII-A vs 7A)
  const normalizeClassId = (rawId?: string): string => {
    if (!rawId) return "";
    const cleaned = rawId.toUpperCase().trim();
    if (cleaned.startsWith("VII-")) return "7" + cleaned.replace("VII-", "");
    if (cleaned.startsWith("VIII-")) return "8" + cleaned.replace("VIII-", "");
    if (cleaned.startsWith("IX-")) return "9" + cleaned.replace("IX-", "");
    if (cleaned.startsWith("VII ")) return "7" + cleaned.replace("VII ", "");
    if (cleaned.startsWith("VIII ")) return "8" + cleaned.replace("VIII ", "");
    if (cleaned.startsWith("IX ")) return "9" + cleaned.replace("IX ", "");
    if (cleaned.startsWith("KELAS ")) return cleaned.replace("KELAS ", "").replace("-", "").trim();
    return cleaned.replace("-", "").replace(/\s+/g, "");
  };

  const isClassMatch = (classA?: string, classB?: string): boolean => {
    if (!classA || !classB) return false;
    const a = classA.trim().toLowerCase();
    const b = classB.trim().toLowerCase();
    if (a === b) return true;
    const normA = normalizeClassId(classA);
    const normB = normalizeClassId(classB);
    return Boolean(normA && normB && normA === normB);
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
  const [rekapToast, setRekapToast] = useState<string | null>(null);

  const showRekapToast = (msg: string) => {
    setRekapToast(msg);
    setTimeout(() => setRekapToast(null), 4000);
  };

  const clampScore = (val: unknown, fallback = 0): number => {
    if (val === undefined || val === null || val === "") return fallback;
    const num = Number(String(val).replace(",", ".").trim());
    if (isNaN(num)) return fallback;
    return Math.min(100, Math.max(0, Math.round(num)));
  };

  const cleanNisnCell = (raw: unknown): string => {
    return String(raw ?? "")
      .replace(/^="/, "")
      .replace(/"$/, "")
      .replace(/[^0-9]/g, "")
      .trim();
  };

  const parseRekapMatrixRows = (matrix: unknown[][]) => {
    const rows = matrix
      .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "").trim()) : []))
      .filter((r) => r.some((c) => c !== ""));

    if (rows.length === 0) {
      setUploadRekapError("Berkas atau teks masih kosong.");
      setUploadParsedRecords([]);
      return;
    }

    // Find header row index if present
    let headerIdx = -1;
    let colMap = {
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
      wudhu: -1
    };

    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const lowerRow = rows[i].map((c) => c.toLowerCase());
      const hasNisn = lowerRow.some((c) => c.includes("nisn"));
      const hasNama = lowerRow.some((c) => c.includes("nama"));
      if (hasNisn || hasNama) {
        headerIdx = i;
        lowerRow.forEach((cell, idx) => {
          if (cell.includes("nisn") && colMap.nisn === -1) colMap.nisn = idx;
          else if ((cell.includes("nama") || cell === "siswa") && colMap.nama === -1) colMap.nama = idx;
          else if ((cell.includes("kelas") || cell.includes("rombel")) && colMap.kelas === -1) colMap.kelas = idx;
          else if (cell.includes("kuis") && colMap.kuis === -1) colMap.kuis = idx;
          else if (cell.includes("tugas") && colMap.tugas === -1) colMap.tugas = idx;
          else if (cell.includes("diskusi") && colMap.diskusi === -1) colMap.diskusi = idx;
          else if (cell.includes("pts") && colMap.pts === -1) colMap.pts = idx;
          else if (cell.includes("pas") && colMap.pas === -1) colMap.pas = idx;
          else if ((cell.includes("hafalan") || cell.includes("juz")) && colMap.hafalan === -1) colMap.hafalan = idx;
          else if (cell.includes("sholat") && colMap.sholat === -1) colMap.sholat = idx;
          else if (cell.includes("wudhu") && colMap.wudhu === -1) colMap.wudhu = idx;
        });
        break;
      }
    }

    const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;
    const parsed: RekapNilaiTotal[] = [];

    for (let i = startRow; i < rows.length; i++) {
      const cols = rows[i];
      const joinedLower = cols.join(" ").toLowerCase();
      if (
        joinedLower.includes("rata-rata") ||
        joinedLower.includes("mengetahui") ||
        joinedLower.includes("kepala upt") ||
        joinedLower.includes("=== kelompok") ||
        joinedLower.startsWith("nip.")
      ) {
        continue;
      }

      let rawNisn = "";
      let rawNama = "";
      let rawKelas = "";
      let kuis = 0, tugas = 0, diskusi = 0, pts = 0, pas = 0, hafalan = 0, sholat = 0, wudhu = 0;

      if (headerIdx >= 0) {
        rawNisn = colMap.nisn >= 0 ? cleanNisnCell(cols[colMap.nisn]) : "";
        rawNama = colMap.nama >= 0 ? (cols[colMap.nama] || "").trim() : "";
        rawKelas = colMap.kelas >= 0 ? (cols[colMap.kelas] || "").trim() : "";
        kuis = colMap.kuis >= 0 ? clampScore(cols[colMap.kuis]) : 80;
        tugas = colMap.tugas >= 0 ? clampScore(cols[colMap.tugas]) : 80;
        diskusi = colMap.diskusi >= 0 ? clampScore(cols[colMap.diskusi]) : 80;
        pts = colMap.pts >= 0 ? clampScore(cols[colMap.pts]) : 80;
        pas = colMap.pas >= 0 ? clampScore(cols[colMap.pas]) : 80;
        hafalan = colMap.hafalan >= 0 ? clampScore(cols[colMap.hafalan]) : 80;
        sholat = colMap.sholat >= 0 ? clampScore(cols[colMap.sholat]) : 80;
        wudhu = colMap.wudhu >= 0 ? clampScore(cols[colMap.wudhu]) : 80;
      } else {
        // Without header: check if first column is sequential row number ("1", "2"...) or NISN
        const firstDigits = cleanNisnCell(cols[0]);
        const hasNoCol = cols.length >= 11 && firstDigits.length <= 3 && cleanNisnCell(cols[1]).length >= 4;
        const offset = hasNoCol ? 1 : 0;
        rawNisn = cleanNisnCell(cols[offset]);
        rawNama = (cols[offset + 1] || "").trim();
        rawKelas = (cols[offset + 2] || "").trim();
        kuis = clampScore(cols[offset + 3], 80);
        tugas = clampScore(cols[offset + 4], 80);
        diskusi = clampScore(cols[offset + 5], 80);
        pts = clampScore(cols[offset + 6], 80);
        pas = clampScore(cols[offset + 7], 80);
        hafalan = clampScore(cols[offset + 8], 80);
        sholat = clampScore(cols[offset + 9], 80);
        wudhu = clampScore(cols[offset + 10], 80);
      }

      if (!rawNisn && !rawNama) continue;

      const matchedStudent =
        students.find((s) => cleanNisnCell(s.nisn) === rawNisn && rawNisn !== "") ||
        students.find((s) => s.nama.trim().toLowerCase() === rawNama.toLowerCase());

      const finalNisn = matchedStudent?.nisn || rawNisn;
      const finalNama = matchedStudent?.nama || rawNama;
      const finalKelas = matchedStudent?.kelasId || rawKelas || (selectedClass !== "Semua" ? selectedClass : classes[0]?.id || "VII-A");

      if (!finalNisn || !finalNama) continue;

      parsed.push({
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

    if (parsed.length === 0) {
      setUploadRekapError("Tidak ditemukan baris nilai siswa yang valid. Gunakan template Excel/CSV yang tersedia.");
      setUploadParsedRecords([]);
      return;
    }

    setUploadRekapError(null);
    setUploadParsedRecords(parsed);
  };

  const parseRekapTextData = (text: string) => {
    const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
    const matrix = lines.map((line) => {
      if (line.includes("\t")) return line.split("\t");
      if (line.includes(";")) return line.split(";");
      return line.split(",");
    });
    parseRekapMatrixRows(matrix);
  };

  const handleUploadRekapFile = (e: React.ChangeEvent<HTMLInputElement>) => {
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
          setUploadRekapRawText(`File Excel: ${file.name} (${matrix.length} baris)`);
          parseRekapMatrixRows(matrix);
        } catch {
          setUploadRekapError("Gagal membaca file Excel. Pastikan format .xlsx atau .xls valid.");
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

  const handleDownloadTemplateRekapXls = () => {
    const sourceRows = (filteredRecords.length > 0 ? filteredRecords : mergedRecords).slice(0, 50);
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
            Kelas: "VII-A",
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
    XLSX.writeFile(wb, `Template_Upload_Rekap_Nilai_${selectedClass}.xlsx`);
    showRekapToast("Template Excel Rekap Nilai berhasil diunduh!");
  };

  const handleDownloadTemplateRekapCsv = () => {
    const header = "NISN,Nama Siswa,Kelas,Formatif Kuis,Formatif Tugas,Formatif Diskusi,Sumatif PTS,Sumatif PAS,Hafalan Juz Amma,Praktik Sholat,Praktik Wudhu\n";
    const sourceRows = (filteredRecords.length > 0 ? filteredRecords : mergedRecords).slice(0, 50);
    const body = sourceRows.length > 0
      ? sourceRows
          .map(
            (r) =>
              `="${r.siswaNisn}",${r.siswaNama},${r.kelasId},${r.formatifKuis},${r.formatifTugas},${r.formatifDiskusi},${r.sumatifPts},${r.sumatifPas},${r.hafalanJuzAmmaScore},${r.praktikSholat},${r.praktikWudhu}`
          )
          .join("\n")
      : `="0098765431",Ahmad Fauzi,VII-A,85,88,84,82,86,90,88,89`;
    const blob = new Blob(["\uFEFF" + header + body], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Template_Upload_Rekap_Nilai_${selectedClass}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showRekapToast("Template CSV Rekap Nilai berhasil diunduh!");
  };

  const handleConfirmUploadRekap = () => {
    if (uploadParsedRecords.length === 0) return;
    if (onBulkUpdateNilai) {
      onBulkUpdateNilai(uploadParsedRecords);
    } else {
      uploadParsedRecords.forEach((rec) => onUpdateNilai(rec));
    }
    const count = uploadParsedRecords.length;
    setIsUploadRekapOpen(false);
    setUploadRekapRawText("");
    setUploadParsedRecords([]);
    setUploadRekapError(null);
    showRekapToast(`Berhasil mengunggah dan menyimpan ${count} data rekap nilai siswa!`);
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
    return classStudents.map((st) => {
      const cleanNisn = (st.nisn || "").trim();
      const existing = rekapNilai.find((r) => (r.siswaNisn || "").trim() === cleanNisn);
      if (existing) {
        return {
          ...existing,
          siswaNama: st.nama, // ALWAYS strictly use the latest student name from Data Siswa
          kelasId: st.kelasId, // ALWAYS strictly use the latest class assignment from Data Siswa
        };
      }
      return {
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
      };
    });
  }, [classStudents, rekapNilai]);

  // Ensure any students missing from rekapNilai are automatically registered and saved in one batch
  useEffect(() => {
    if (!students || students.length === 0) return;
    const existingNisns = new Set(rekapNilai.map((r) => (r.siswaNisn || "").trim()));
    const missingRecords: RekapNilaiTotal[] = [];
    students.forEach((st, idx) => {
      const cleanNisn = (st.nisn || "").trim();
      if (!cleanNisn || existingNisns.has(cleanNisn)) return;
      existingNisns.add(cleanNisn);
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

  const handleDeleteNilaiClick = (rec: RekapNilaiTotal) => {
    if (
      confirm(
        `Apakah Anda yakin ingin menghapus / mengosongkan nilai untuk ${rec.siswaNama}?\n\nNilai formatif, sumatif, hafalan, dan praktik siswa ini akan direset ke 0 dan perubahan otomatis tersimpan ke basis data Supabase Cloud & database lokal.`
      )
    ) {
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
    }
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
    const unifiedList = allUnified.filter((r) => validClassIds.some((cId) => isClassMatch(r.kelasId, cId)));
    const inputtedClasses = (classes || [])
      .map((c) => c.id)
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
          .filter((r) => r.kelasId === cId)
          .sort((a, b) => a.siswaNama.localeCompare(b.siswaNama, "id", { sensitivity: "base" }));
        if (classRekap.length === 0) return;

        const wali = classes.find((c) => c.id === cId)?.waliKelasNama || "-";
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
          .filter((r) => r.kelasId === cId)
          .sort((a, b) => a.siswaNama.localeCompare(b.siswaNama, "id", { sensitivity: "base" }));
        if (classRekap.length === 0) return;

        const wali = classes.find((c) => c.id === cId)?.waliKelasNama || "-";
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
        .filter((r) => r.kelasId === selectedClass)
        .sort((a, b) => a.siswaNama.localeCompare(b.siswaNama, "id", { sensitivity: "base" }));
      const wali = classes.find((c) => c.id === selectedClass)?.waliKelasNama || "-";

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
      alert("Pop-up diblokir oleh browser. Mohon izinkan pop-up untuk mencetak dokumen.");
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
    <div className="space-y-6">
      {/* Sub-menu Tab Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-2 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <button
            onClick={() => setViewMode("paralel")}
            className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 ${
              viewMode === "paralel"
                ? "bg-slate-900 text-amber-300 shadow-md ring-2 ring-emerald-500"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Layers className="w-4 h-4 text-amber-400" />
            <span>📊 Penilaian Semester & Paralel (7A-D, 8A-D, 9A-D)</span>
          </button>

          <button
            onClick={() => setViewMode("lms")}
            className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 ${
              viewMode === "lms"
                ? "bg-slate-900 text-amber-300 shadow-md ring-2 ring-emerald-500"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <BookOpen className="w-4 h-4 text-emerald-400" />
            <span>📝 Review Penilaian LMS & Papan Master Rekap</span>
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
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 bg-white rounded-2xl border border-slate-100 p-6 shadow-sm flex flex-col justify-between">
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
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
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
                    className="w-full p-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-bold"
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
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div>
            <h4 className="text-base font-bold text-slate-900">Papan Rekapitulasi Nilai PAI</h4>
            <p className="text-xs text-slate-400">Rangkuman nilai formatif, sumatif, hafalan, dan praktik kelas.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari nama..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-4 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-emerald-500/30 focus:border-emerald-600 focus:outline-none w-36"
              />
            </div>

            {/* Class filter */}
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="p-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none bg-white"
            >
              <option value="Semua">
                Semua Kelas ({availableClasses.reduce((sum, c) => sum + c.studentCount, 0)} Siswa)
              </option>
              {availableClasses.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.nama} ({cls.studentCount} Siswa)
                </option>
              ))}
            </select>

            {/* Upload Nilai */}
            <button
              type="button"
              onClick={() => {
                setUploadRekapError(null);
                setIsUploadRekapOpen(true);
              }}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition cursor-pointer"
              id="btn-upload-rekap-nilai"
              title="Upload / Impor Nilai dari Excel atau CSV"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Nilai</span>
            </button>

            {/* Export Excel */}
            <button
              onClick={handleExportExcel}
              className="px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold rounded-lg border border-emerald-100/50 flex items-center gap-1 transition cursor-pointer"
              id="btn-export-excel"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Ekspor ERapor
            </button>

            {/* Print Rekap */}
            <button
              onClick={() => setIsPrintLmsOpen(true)}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg border border-slate-200 flex items-center gap-1.5 transition cursor-pointer"
              id="btn-print-rekap-lms"
            >
              <Printer className="w-4 h-4 text-slate-600" />
              Cetak Rekap
            </button>
          </div>
        </div>

        {/* Master Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-100">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-400 font-bold border-b border-slate-100 uppercase">
                <th className="p-3 w-28">NISN</th>
                <th className="p-3 min-w-[150px]">Nama Siswa</th>
                <th className="p-3 text-center w-20">Kelas</th>
                <th className="p-3 text-center bg-blue-50/20 text-blue-700">Kuis (Form)</th>
                <th className="p-3 text-center bg-blue-50/20 text-blue-700">Tugas (Form)</th>
                <th className="p-3 text-center bg-blue-50/20 text-blue-700">Diskusi (Form)</th>
                <th className="p-3 text-center bg-amber-50/10 text-amber-800">PTS (Sum)</th>
                <th className="p-3 text-center bg-amber-50/10 text-amber-800">PAS (Sum)</th>
                <th className="p-3 text-center bg-emerald-50/10 text-emerald-800">Hafalan Juz Amma</th>
                <th className="p-3 text-center bg-emerald-50/10 text-emerald-800">Praktik Sholat</th>
                <th className="p-3 text-center bg-emerald-50/10 text-emerald-800">Praktik Wudhu</th>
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
                    <td className="p-3">
                      <div className="text-sm font-semibold text-slate-900">{rec.siswaNama}</div>
                      <div className="text-[10px] text-slate-400 font-medium">Data Siswa Terverifikasi</div>
                    </td>
                    <td className="p-3 text-center">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                        {rec.kelasId || "-"}
                      </span>
                    </td>

                    {/* Formative Kuis */}
                    <td className="p-3 text-center bg-blue-50/10">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.formatifKuis ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, formatifKuis: parseInputScore(e.target.value) })}
                          className="w-12 p-1 border border-emerald-400 rounded text-center text-xs font-bold bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      ) : (
                        rec.formatifKuis
                      )}
                    </td>

                    {/* Formative Tugas */}
                    <td className="p-3 text-center bg-blue-50/10">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.formatifTugas ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, formatifTugas: parseInputScore(e.target.value) })}
                          className="w-12 p-1 border border-emerald-400 rounded text-center text-xs font-bold bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      ) : (
                        rec.formatifTugas
                      )}
                    </td>

                    {/* Formative Diskusi */}
                    <td className="p-3 text-center bg-blue-50/10">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.formatifDiskusi ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, formatifDiskusi: parseInputScore(e.target.value) })}
                          className="w-12 p-1 border border-emerald-400 rounded text-center text-xs font-bold bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      ) : (
                        rec.formatifDiskusi
                      )}
                    </td>

                    {/* Sumative PTS */}
                    <td className="p-3 text-center bg-amber-50/5">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.sumatifPts ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, sumatifPts: parseInputScore(e.target.value) })}
                          className="w-12 p-1 border border-amber-400 rounded text-center text-xs font-bold bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      ) : (
                        rec.sumatifPts
                      )}
                    </td>

                    {/* Sumative PAS */}
                    <td className="p-3 text-center bg-amber-50/5">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.sumatifPas ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, sumatifPas: parseInputScore(e.target.value) })}
                          className="w-12 p-1 border border-amber-400 rounded text-center text-xs font-bold bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      ) : (
                        rec.sumatifPas
                      )}
                    </td>

                    {/* Juz Amma recitation */}
                    <td className="p-3 text-center bg-emerald-50/5 font-bold text-emerald-800">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.hafalanJuzAmmaScore ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, hafalanJuzAmmaScore: parseInputScore(e.target.value) })}
                          className="w-12 p-1 border border-emerald-400 rounded text-center text-xs font-bold bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      ) : (
                        <div className="flex flex-col items-center">
                          <span>{rec.hafalanJuzAmmaScore}</span>
                          {recKhusus && (
                            <span className="text-[8px] text-slate-400 font-medium font-sans">
                              {recKhusus.surahJuzAmma} ({recKhusus.kelancaran === "Lancar" ? "Lcr" : "Sdg"})
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Practice Sholat */}
                    <td className="p-3 text-center bg-emerald-50/5">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.praktikSholat ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, praktikSholat: parseInputScore(e.target.value) })}
                          className="w-12 p-1 border border-emerald-400 rounded text-center text-xs font-bold bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      ) : (
                        rec.praktikSholat
                      )}
                    </td>

                    {/* Practice Wudhu */}
                    <td className="p-3 text-center bg-emerald-50/5">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={editedRecord?.praktikWudhu ?? 0}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={handleEditKeyDown}
                          onChange={(e) => setEditedRecord({ ...editedRecord!, praktikWudhu: parseInputScore(e.target.value) })}
                          className="w-12 p-1 border border-emerald-400 rounded text-center text-xs font-bold bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      ) : (
                        rec.praktikWudhu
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

      {/* Upload & Import Rekap Nilai Modal */}
      {isUploadRekapOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-4 sm:p-6 shadow-2xl space-y-4 text-left border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    Upload & Impor Rekap Nilai PAI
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
                }}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto pr-1 flex-1 text-xs">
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
                      Pilih berkas nilai (.xlsx, .xls, .csv, atau .txt)
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Bisa langsung mengunggah file hasil Unduh Template atau file hasil Ekspor ERapor
                    </span>
                  </div>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,.txt"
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
                      setUploadRekapRawText(e.target.value);
                      parseRekapTextData(e.target.value);
                    }}
                    placeholder={"0098765431\tAhmad Fauzi\tVII-A\t85\t88\t84\t82\t86\t90\t88\t89"}
                    className="w-full p-3 font-mono text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              )}

              {uploadRekapError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-2 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{uploadRekapError}</span>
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
                          <th className="p-2 text-center">Kuis</th>
                          <th className="p-2 text-center">Tugas</th>
                          <th className="p-2 text-center">Diskusi</th>
                          <th className="p-2 text-center">PTS</th>
                          <th className="p-2 text-center">PAS</th>
                          <th className="p-2 text-center">Hafalan</th>
                          <th className="p-2 text-center">Sholat</th>
                          <th className="p-2 text-center">Wudhu</th>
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
                            <td className="p-2 text-center font-semibold">{rec.formatifKuis}</td>
                            <td className="p-2 text-center font-semibold">{rec.formatifTugas}</td>
                            <td className="p-2 text-center font-semibold">{rec.formatifDiskusi}</td>
                            <td className="p-2 text-center font-semibold">{rec.sumatifPts}</td>
                            <td className="p-2 text-center font-semibold">{rec.sumatifPas}</td>
                            <td className="p-2 text-center font-semibold text-emerald-700">{rec.hafalanJuzAmmaScore}</td>
                            <td className="p-2 text-center font-semibold">{rec.praktikSholat}</td>
                            <td className="p-2 text-center font-semibold">{rec.praktikWudhu}</td>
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
