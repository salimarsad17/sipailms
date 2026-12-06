/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import {
  LayoutDashboard,
  Database,
  BookOpen,
  Book,
  PenTool,
  Award,
  LogOut,
  Calendar,
  User,
  Users,
  GraduationCap,
  Sparkles,
  Info,
  Sliders,
  Clock,
  Heart,
  UserCheck,
  IdCard,
  Globe,
  Link2,
  Menu,
  X,
  ChevronRight,
  FileSpreadsheet,
  Bot,
  Settings,
  MessageSquare,
  CheckSquare,
  RefreshCw,
  ShieldCheck,
  MonitorPlay
} from "lucide-react";

import { DataService } from "./data/initialData";
import {
  Guru,
  Kelas,
  Siswa,
  PerangkatAjar,
  JurnalMengajar,
  CatatanSikapSiswa,
  TugasLms,
  PengumpulanTugas,
  JurnalIbadahHarian,
  NilaiKhususPai,
  RekapNilaiTotal,
  NilaiSemesterParalel,
  BabPelajaran,
  UserAccount,
  JadwalPelajaranItem,
  DataSekolah,
  PesanPai
} from "./types";

// Import sub-components
import Login from "./components/Login";
import GuruDashboard from "./components/guru/GuruDashboard";
import DataDasar from "./components/guru/DataDasar";
import PerangkatAjarView from "./components/guru/PerangkatAjar";
import TugasLmsView from "./components/guru/TugasLmsView";
import BukuPelajaranView from "./components/guru/BukuPelajaranView";
import MediaAjarView from "./components/guru/MediaAjarView";
import JurnalGuruSiswa from "./components/guru/JurnalGuruSiswa";
import RekapNilai from "./components/guru/RekapNilai";
import PendampinganMurid from "./components/guru/PendampinganMurid";
import LinkLayanan from "./components/guru/LinkLayanan";
import { Masterku } from "./components/guru/Masterku";
import { purgeGoogleSheetsConnection } from "./lib/disconnectGoogleSheets";
import PesanGuruView from "./components/guru/PesanGuruView";

import SiswaDashboard from "./components/siswa/SiswaDashboard";
import SiswaMediaAjarView from "./components/siswa/SiswaMediaAjarView";
import LmsClassroom from "./components/siswa/LmsClassroom";
import IbadahMandiri from "./components/siswa/IbadahMandiri";
import BukuNilaiSiswa from "./components/siswa/BukuNilaiSiswa";
import PesanSiswaView from "./components/siswa/PesanSiswaView";
import AkunSiswaView from "./components/siswa/AkunSiswaView";
import PengaturanAkun from "./components/common/PengaturanAkun";
import GuruPhotoFrame from "./components/common/GuruPhotoFrame";
import NotificationBell from "./components/common/NotificationBell";
import RunningTextTicker from "./components/common/RunningTextTicker";
import { OfflineIndicator, PWAInstallButton } from "./components/common/PWAComponents";
import { supabase } from "./lib/supabase";
import {
  fetchFullDatasetsFromSupabase,
  fetchJurnalFromSupabase,
  fetchPengumpulanFromSupabase,
  fetchPesanFromSupabase,
  autoSyncJurnalToSupabase,
  autoSyncPengumpulanToSupabase,
  autoSyncPesanToSupabase,
  autoSyncSekolahToSupabase,
  autoSyncGuruToSupabase,
  autoSyncKelasToSupabase,
  autoSyncSiswaToSupabase,
  autoSyncRekapNilaiToSupabase,
  autoSyncNilaiParalelToSupabase,
  autoSyncTugasToSupabase,
  autoSyncAccountsToSupabase,
  autoSyncPerangkatToSupabase,
  autoSyncAttitudeToSupabase,
  autoSyncWorshipToSupabase,
  autoSyncNilaiKhususToSupabase,
  autoSyncJadwalToSupabase,
  autoSyncBabPelajaranToSupabase,
  deleteSiswaFromSupabase,
  deleteAccountFromSupabase,
  deleteKelasFromSupabase,
  deleteTugasFromSupabase,
  deleteJurnalFromSupabase,
  deletePesanFromSupabase
} from "./lib/supabaseSyncManager";
import { SharedMediaAjarStorage, SHARED_MEDIA_UPDATED_EVENT } from "./services/sharedMediaAjarStorage";
import CbtApp from "./components/cbt/CbtApp";

export default function App() {
  const [isCbtSmartMode, setIsCbtSmartMode] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("app") === "cbt") return true;
      return sessionStorage.getItem("pai_cbt_smart_mode") === "true";
    } catch {
      return false;
    }
  });

  const closeCbtSmart = () => {
    try {
      sessionStorage.removeItem("pai_cbt_smart_mode");
    } catch {
      // ignore
    }
    setIsCbtSmartMode(false);
  };
  // Session Authentication state - defaults to GUEST so every user entering the app lands on the login page first
  const [role, setRole] = useState<"GUEST" | "GURU" | "SISWA">(() => {
    try {
      const saved = sessionStorage.getItem("pai_lms_active_role");
      if (saved === "GURU" || saved === "SISWA") {
        return saved;
      }
    } catch {}
    return "GUEST";
  });
  const [loggedGuruNip, setLoggedGuruNip] = useState<string>(() => {
    try {
      const saved = sessionStorage.getItem("pai_lms_logged_guru_nip") || localStorage.getItem("pai_lms_logged_guru_nip");
      if (saved) return saved;
    } catch {}
    return "197909172014071004";
  });
  const [loggedSiswaNisn, setLoggedSiswaNisn] = useState<string>(() => {
    try {
      const saved = sessionStorage.getItem("pai_lms_logged_siswa_nisn") || localStorage.getItem("pai_lms_logged_siswa_nisn");
      if (saved) return saved;
    } catch {}
    return "0098765432";
  });

  // DB States synchronized with LocalStorage
  const [guruData, setGuruData] = useState<Guru>(DataService.getGuru());
  const [sekolah, setSekolah] = useState<DataSekolah>(() => DataService.getSekolah());
  const [classes, setClasses] = useState<Kelas[]>(DataService.getKelas());
  const [students, setStudents] = useState<Siswa[]>(DataService.getSiswa());
  const [perangkatAjar, setPerangkatAjar] = useState<PerangkatAjar[]>(DataService.getPerangkatAjar());
  const [jurnals, setJurnals] = useState<JurnalMengajar[]>(DataService.getJurnalMengajar());
  const [attitudes, setAttitudes] = useState<CatatanSikapSiswa[]>(DataService.getCatatanSikap());
  const [tasks, setTasks] = useState<TugasLms[]>(DataService.getTugas());
  const [submissions, setSubmissions] = useState<PengumpulanTugas[]>(DataService.getPengumpulan());
  const [worships, setWorships] = useState<JurnalIbadahHarian[]>(DataService.getIbadah());
  const [nilaiKhusus, setNilaiKhusus] = useState<NilaiKhususPai[]>(DataService.getNilaiKhusus());
  const [rekapNilai, setRekapNilai] = useState<RekapNilaiTotal[]>(DataService.getRekapNilai());
  const [nilaiParalelList, setNilaiParalelList] = useState<NilaiSemesterParalel[]>(DataService.getNilaiSemesterParalel());
  const [babPelajaran, setBabPelajaran] = useState<BabPelajaran[]>(DataService.getBabPelajaran());
  const [jadwalList, setJadwalList] = useState<JadwalPelajaranItem[]>(DataService.getJadwalPelajaran());
  const [pesanList, setPesanList] = useState<PesanPai[]>(() => DataService.getPesan());
  const [selectedStudentForGuruChat, setSelectedStudentForGuruChat] = useState<string>("");
  const [guruCount, setGuruCount] = useState<number>(() => DataService.getJumlahGuru());
  const [accountsCount, setAccountsCount] = useState<number>(() => DataService.getJumlahAkun());

  const handleSendPesan = (newPesan: PesanPai) => {
    const updated = DataService.addPesan(newPesan);
    setPesanList(updated);
    autoSyncPesanToSupabase(newPesan).catch(() => {});
  };

  const handleMarkPesanAsRead = (ids: string[]) => {
    const updated = DataService.markPesanAsRead(ids);
    setPesanList(updated);
  };

  const handleDeletePesan = (id: string) => {
    const updated = DataService.deletePesan(id);
    setPesanList(updated);
    deletePesanFromSupabase(id).catch(() => {});
  };

  const handleUpdateJadwalList = (updated: JadwalPelajaranItem[]) => {
    setJadwalList(updated);
    DataService.saveJadwalPelajaran(updated);
    autoSyncJadwalToSupabase(updated).catch(() => {});
  };

  const handleUpdateSekolah = (updated: DataSekolah) => {
    setSekolah(updated);
    DataService.saveSekolah(updated);
    autoSyncSekolahToSupabase(updated).catch(() => {});
  };

  const paralelSyncTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const rekapSyncTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const normalizeNisnMatch = (raw?: string): string => {
    const digits = (raw || "").replace(/[^0-9]/g, "");
    return digits ? digits.replace(/^0+/, "") || "0" : (raw || "").trim().toLowerCase();
  };

  const markNilaiLocalWrite = () => {
    try {
      localStorage.setItem("pai_lms_nilai_last_write_ts", String(Date.now()));
    } catch {}
  };

  const calcNonZeroAvg = (arr?: number[]): number => {
    if (!Array.isArray(arr) || arr.length === 0) return 0;
    const valid = arr.filter((n) => typeof n === "number" && !isNaN(n) && n > 0);
    if (valid.length === 0) return 0;
    return Math.round(valid.reduce((a, b) => a + b, 0) / valid.length);
  };

  const handleUpdateNilaiParalelList = (updated: NilaiSemesterParalel[]) => {
    // Deduplicate by normalized nisn + semester + mapel keeping latest entry
    const dedupMap = new Map<string, NilaiSemesterParalel>();
    updated.forEach((rec) => {
      const nKey = normalizeNisnMatch(rec.siswaNisn) || (rec.siswaNisn || "").trim();
      const key = `${nKey}_${rec.semester || "1"}_${(rec.mapel || "PAI dan Budi Pekerti").trim()}`;
      dedupMap.set(key, rec);
    });
    const cleanUpdated = Array.from(dedupMap.values());

    markNilaiLocalWrite();
    DataService.saveNilaiSemesterParalel(cleanUpdated);

    const changedByNisn = new Map<string, NilaiSemesterParalel>();
    setNilaiParalelList((prevParalel) => {
      const prevByKey = new Map<string, NilaiSemesterParalel>();
      prevParalel.forEach((r) => {
        const nKey = normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim();
        const key = `${nKey}_${r.semester || "1"}_${(r.mapel || "PAI dan Budi Pekerti").trim()}`;
        prevByKey.set(key, r);
      });

      cleanUpdated.forEach((rec) => {
        if (rec.isDeleted) return;
        const rawNisn = (rec.siswaNisn || "").trim();
        const nKey = normalizeNisnMatch(rawNisn) || rawNisn;
        if (!nKey) return;
        const key = `${nKey}_${rec.semester || "1"}_${(rec.mapel || "PAI dan Budi Pekerti").trim()}`;
        const prevRec = prevByKey.get(key);
        const isModified =
          !prevRec ||
          prevRec.pts !== rec.pts ||
          prevRec.pas !== rec.pas ||
          JSON.stringify(prevRec.uhList || []) !== JSON.stringify(rec.uhList || []) ||
          JSON.stringify(prevRec.tList || []) !== JSON.stringify(rec.tList || []);
        if (isModified) {
          changedByNisn.set(nKey, rec);
        }
      });

      return cleanUpdated;
    });

    const isBulkOrStructuralChange =
      changedByNisn.size > 1 || Math.abs(cleanUpdated.length - nilaiParalelList.length) > 0;

    if (paralelSyncTimerRef.current) clearTimeout(paralelSyncTimerRef.current);
    if (isBulkOrStructuralChange) {
      autoSyncNilaiParalelToSupabase(cleanUpdated).catch(() => {});
    } else {
      paralelSyncTimerRef.current = setTimeout(() => {
        autoSyncNilaiParalelToSupabase(cleanUpdated).catch(() => {});
      }, 250);
    }

    if (changedByNisn.size > 0) {
      setRekapNilai((prevRekap) => {
        const nextMap = new Map<string, RekapNilaiTotal>();
        prevRekap.forEach((r) => {
          const k = normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim();
          if (k) nextMap.set(k, r);
        });

        changedByNisn.forEach((pRec, nKey) => {
          const existing = nextMap.get(nKey);
          const avgUh = calcNonZeroAvg(pRec.uhList);
          const avgTugas = calcNonZeroAvg(pRec.tList);
          const studentRef = students.find(
            (s) => (normalizeNisnMatch(s.nisn) || (s.nisn || "").trim()) === nKey
          );

          if (existing) {
            nextMap.set(nKey, {
              ...existing,
              siswaNisn: studentRef?.nisn || existing.siswaNisn || pRec.siswaNisn,
              siswaNama: studentRef?.nama || pRec.siswaNama || existing.siswaNama,
              kelasId: studentRef?.kelasId || pRec.kelasParalel || existing.kelasId,
              formatifKuis: avgUh,
              formatifTugas: avgTugas,
              sumatifPts: Math.min(100, Math.max(0, Number(pRec.pts) || 0)),
              sumatifPas: Math.min(100, Math.max(0, Number(pRec.pas) || 0))
            });
          } else {
            nextMap.set(nKey, {
              siswaNisn: studentRef?.nisn || pRec.siswaNisn,
              siswaNama: studentRef?.nama || pRec.siswaNama,
              kelasId: studentRef?.kelasId || pRec.kelasParalel,
              formatifKuis: avgUh,
              formatifTugas: avgTugas,
              formatifDiskusi: 80,
              sumatifPts: Math.min(100, Math.max(0, Number(pRec.pts) || 0)),
              sumatifPas: Math.min(100, Math.max(0, Number(pRec.pas) || 0)),
              hafalanJuzAmmaScore: 80,
              praktikSholat: 80,
              praktikWudhu: 80
            });
          }
        });

        const nextRekap = Array.from(nextMap.values());
        DataService.saveRekapNilai(nextRekap);
        if (rekapSyncTimerRef.current) clearTimeout(rekapSyncTimerRef.current);
        if (changedByNisn.size > 1) {
          autoSyncRekapNilaiToSupabase(nextRekap).catch(() => {});
        } else {
          rekapSyncTimerRef.current = setTimeout(() => {
            autoSyncRekapNilaiToSupabase(nextRekap).catch(() => {});
          }, 250);
        }
        return nextRekap;
      });
    }
  };

  const handleUpdateBabPelajaran = (updatedBab: BabPelajaran[]) => {
    setBabPelajaran(updatedBab);
    DataService.saveBabPelajaran(updatedBab);
    autoSyncBabPelajaranToSupabase(updatedBab).catch(() => {});
  };

  // Navigation Panel Tabs
  const [guruActiveTab, setGuruActiveTab] = useState<
    "dashboard" | "master" | "pesan" | "perangkat" | "tugas-lms" | "buku-pelajaran" | "media-ajar" | "jurnal" | "nilai" | "wali" | "masterku" | "link" | "pengaturan"
  >("dashboard");
  const [siswaActiveTab, setSiswaActiveTab] = useState<
    "dashboard" | "pesan" | "lms" | "buku-pelajaran" | "media-ajar" | "ibadah" | "nilai" | "masterku" | "akun"
  >("dashboard");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const sortStudentsByName = (list: Siswa[]): Siswa[] => {
    return [...list].sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }));
  };

  const handleUpdateStudents = (updatedStudents: Siswa[]) => {
    const sorted = sortStudentsByName(updatedStudents);
    setStudents(sorted);
    DataService.saveSiswa(sorted);

    const activeNisns = new Set(sorted.map((s) => (s.nisn || "").trim()));

    // 1. Synchronize names and classes in rekapNilai state, add missing students, and purge deleted students
    const existingRekapMap = new Map<string, RekapNilaiTotal>(
      rekapNilai.map((r) => [(r.siswaNisn || "").trim(), r])
    );
    const updatedRekap: RekapNilaiTotal[] = sorted.map((st, idx) => {
      const cleanNisn = (st.nisn || "").trim();
      const existing = existingRekapMap.get(cleanNisn);
      if (existing) {
        return {
          ...existing,
          siswaNama: st.nama,
          kelasId: st.kelasId
        };
      }
      const baseScore = 78 + ((idx * 3) % 15);
      return {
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
      };
    });
    setRekapNilai(updatedRekap);
    DataService.saveRekapNilai(updatedRekap);

    // 2. Synchronize names and classes in nilaiParalelList state, add missing students, mark deleted students as isDeleted
    const existingParalelMap = new Map<string, NilaiSemesterParalel>(
      nilaiParalelList.filter((r) => !r.isDeleted).map((r) => [(r.siswaNisn || "").trim(), r])
    );
    const updatedParalel = nilaiParalelList.map((rec) => {
      const recNisn = (rec.siswaNisn || "").trim();
      if (!activeNisns.has(recNisn)) {
        return { ...rec, isDeleted: true };
      }
      const match = sorted.find((s) => s.nisn === rec.siswaNisn);
      if (match) {
        return {
          ...rec,
          siswaNama: match.nama,
          kelasParalel: match.kelasId
        };
      }
      return rec;
    });

    // Add any new students not yet in nilaiParalelList
    sorted.forEach((st, idx) => {
      const cleanNisn = (st.nisn || "").trim();
      if (!existingParalelMap.has(cleanNisn)) {
        const baseScore = 78 + ((idx * 3) % 15);
        updatedParalel.push({
          id: `nil_${st.nisn}_sem1_${st.kelasId || "VII-A"}`,
          siswaNisn: st.nisn,
          siswaNama: st.nama,
          kelasParalel: st.kelasId || "VII-A",
          semester: "1",
          mapel: "PAI dan Budi Pekerti",
          uhList: [80, 82, 78, 85, 88, 90, 82, 85, 86, 84],
          tList: [85, 88, 86, 90, 88],
          uhDates: [
            "2026-07-20", "2026-08-03", "2026-08-18", "2026-09-01", "2026-09-15",
            "2026-09-29", "2026-10-13", "2026-10-27", "2026-11-10", "2026-11-24"
          ],
          tDates: [
            "2026-07-27", "2026-08-25", "2026-09-22", "2026-10-20", "2026-11-17"
          ],
          pts: Math.min(95, baseScore + 1),
          ptsDate: "2026-10-05",
          pas: Math.min(96, baseScore + 3),
          pasDate: "2026-12-15",
          kkm: 75
        });
      }
    });
    setNilaiParalelList(updatedParalel);
    DataService.saveNilaiSemesterParalel(updatedParalel);

    // Synchronize accounts: keep all teachers and ensure all active students are recorded in accounts
    const currentAccounts = DataService.getAccounts();
    const existingAccMap = new Map<string, UserAccount>(
      currentAccounts.map((a) => [`${a.role}:${(a.identifier || "").trim().toLowerCase()}`, a])
    );
    const nonSiswaAccounts = currentAccounts.filter((a) => a.role !== "siswa");
    const updatedSiswaAccounts: UserAccount[] = sorted.map((st) => {
      const key = `siswa:${(st.nisn || "").trim().toLowerCase()}`;
      const existing = existingAccMap.get(key);
      if (existing) {
        return {
          ...existing,
          nama: st.nama,
          kelasId: st.kelasId
        };
      }
      return {
        id: `acc-siswa-${st.nisn}`,
        role: "siswa",
        identifier: st.nisn,
        password: "123",
        nama: st.nama,
        kelasId: st.kelasId,
        registeredAt: new Date().toISOString()
      };
    });
    const updatedAccounts = [...nonSiswaAccounts, ...updatedSiswaAccounts];
    DataService.saveAccounts(updatedAccounts);
    autoSyncAccountsToSupabase(updatedAccounts).catch(() => {});

    autoSyncSiswaToSupabase(sorted).catch(() => {});
    autoSyncRekapNilaiToSupabase(updatedRekap).catch(() => {});
    autoSyncNilaiParalelToSupabase(updatedParalel).catch(() => {});
  };

  const handleSaveStudentEdit = (oldNisn: string, updatedStudent: Siswa) => {
    const cleanOld = (oldNisn || "").trim();
    const cleanNew = (updatedStudent.nisn || "").trim();
    if (!cleanNew || !updatedStudent.nama.trim()) return;

    const normalizedStudent: Siswa = {
      ...updatedStudent,
      nisn: cleanNew,
      nama: updatedStudent.nama.trim()
    };

    const hasOldMatch = students.some((s) => (s.nisn || "").trim() === cleanOld);
    const updatedStudentsList = sortStudentsByName(
      hasOldMatch
        ? students.map((s) => ((s.nisn || "").trim() === cleanOld ? normalizedStudent : s))
        : [...students, normalizedStudent]
    );

    if (!cleanOld || cleanOld === cleanNew) {
      handleUpdateStudents(updatedStudentsList);
      return;
    }

    // NISN changed: cascade migrate all linked records so no grades/history/accounts are lost
    setStudents(updatedStudentsList);
    DataService.saveSiswa(updatedStudentsList);

    const updatedRekap = rekapNilai.map((rec) =>
      (rec.siswaNisn || "").trim() === cleanOld
        ? {
            ...rec,
            siswaNisn: cleanNew,
            siswaNama: normalizedStudent.nama,
            kelasId: normalizedStudent.kelasId
          }
        : rec
    );
    const hasNewRekap = updatedRekap.some((r) => (r.siswaNisn || "").trim() === cleanNew);
    if (!hasNewRekap) {
      updatedRekap.push({
        siswaNisn: cleanNew,
        siswaNama: normalizedStudent.nama,
        kelasId: normalizedStudent.kelasId,
        formatifKuis: 80,
        formatifTugas: 82,
        formatifDiskusi: 84,
        sumatifPts: 80,
        sumatifPas: 83,
        hafalanJuzAmmaScore: 85,
        praktikSholat: 86,
        praktikWudhu: 84
      });
    }
    setRekapNilai(updatedRekap);
    DataService.saveRekapNilai(updatedRekap);

    const updatedParalel = nilaiParalelList.map((rec) =>
      !rec.isDeleted && (rec.siswaNisn || "").trim() === cleanOld
        ? {
            ...rec,
            siswaNisn: cleanNew,
            siswaNama: normalizedStudent.nama,
            kelasParalel: normalizedStudent.kelasId
          }
        : rec
    );
    setNilaiParalelList(updatedParalel);
    DataService.saveNilaiSemesterParalel(updatedParalel);

    const updatedAttitudes = attitudes.map((a) =>
      (a.siswaNisn || "").trim() === cleanOld
        ? {
            ...a,
            siswaNisn: cleanNew,
            siswaNama: normalizedStudent.nama,
            kelasId: normalizedStudent.kelasId
          }
        : a
    );
    setAttitudes(updatedAttitudes);
    DataService.saveCatatanSikap(updatedAttitudes);

    const updatedWorships = worships.map((w) =>
      (w.siswaNisn || "").trim() === cleanOld
        ? {
            ...w,
            siswaNisn: cleanNew,
            siswaNama: normalizedStudent.nama,
            kelasId: normalizedStudent.kelasId
          }
        : w
    );
    setWorships(updatedWorships);
    DataService.saveIbadah(updatedWorships);

    const updatedNilaiKhusus = nilaiKhusus.map((nk) =>
      (nk.siswaNisn || "").trim() === cleanOld
        ? {
            ...nk,
            siswaNisn: cleanNew,
            siswaNama: normalizedStudent.nama,
            kelasId: normalizedStudent.kelasId
          }
        : nk
    );
    setNilaiKhusus(updatedNilaiKhusus);
    DataService.saveNilaiKhusus(updatedNilaiKhusus);

    const updatedSubmissions = submissions.map((sub) =>
      (sub.siswaNisn || "").trim() === cleanOld
        ? {
            ...sub,
            siswaNisn: cleanNew,
            siswaNama: normalizedStudent.nama,
            kelasId: normalizedStudent.kelasId
          }
        : sub
    );
    setSubmissions(updatedSubmissions);
    DataService.savePengumpulan(updatedSubmissions);

    const updatedPesan = pesanList.map((m) => {
      const next = { ...m };
      let changed = false;
      if (m.senderRole === "SISWA" && (m.senderId || "").trim() === cleanOld) {
        next.senderId = cleanNew;
        next.senderNama = normalizedStudent.nama;
        changed = true;
      }
      if ((m.recipientId || "").trim() === cleanOld) {
        next.recipientId = cleanNew;
        next.recipientNama = normalizedStudent.nama;
        changed = true;
      }
      return changed ? next : m;
    });
    setPesanList(updatedPesan);
    DataService.savePesan(updatedPesan);

    // Migrate login account preserving custom password
    const currentAccounts = DataService.getAccounts();
    const oldAcc = currentAccounts.find(
      (a) => a.role === "siswa" && (a.identifier || "").trim().toLowerCase() === cleanOld.toLowerCase()
    );
    const filteredAccounts = currentAccounts.filter(
      (a) =>
        !(
          a.role === "siswa" &&
          ((a.identifier || "").trim().toLowerCase() === cleanOld.toLowerCase() ||
            (a.identifier || "").trim().toLowerCase() === cleanNew.toLowerCase())
        )
    );
    const migratedAccount: UserAccount = oldAcc
      ? {
          ...oldAcc,
          identifier: cleanNew,
          nama: normalizedStudent.nama,
          kelasId: normalizedStudent.kelasId,
          kontak: normalizedStudent.kontakOrangTua || oldAcc.kontak
        }
      : {
          id: `acc-siswa-${cleanNew}`,
          role: "siswa",
          identifier: cleanNew,
          password: "123",
          nama: normalizedStudent.nama,
          kelasId: normalizedStudent.kelasId,
          gender: normalizedStudent.gender,
          kontak: normalizedStudent.kontakOrangTua,
          registeredAt: new Date().toISOString()
        };
    const updatedAccounts = [...filteredAccounts, migratedAccount];
    DataService.saveAccounts(updatedAccounts);
    setAccountsCount(updatedAccounts.length);

    // Migrate Guru Wali meeting records
    const updatedPertemuan = DataService.getPertemuanMurid().map((p) =>
      (p.siswaNisn || "").trim() === cleanOld
        ? {
            ...p,
            siswaNisn: cleanNew,
            siswaNama: normalizedStudent.nama,
            kelasId: normalizedStudent.kelasId
          }
        : p
    );
    DataService.savePertemuanMurid(updatedPertemuan);

    // Migrate student-specific localStorage caches
    try {
      const oldCard = localStorage.getItem(`sipailms_kartu_pelajar_${cleanOld}`);
      if (oldCard) {
        localStorage.setItem(`sipailms_kartu_pelajar_${cleanNew}`, oldCard);
        localStorage.removeItem(`sipailms_kartu_pelajar_${cleanOld}`);
      }
      const oldQuiz = localStorage.getItem(`quiz_scores_${cleanOld}`);
      if (oldQuiz) {
        localStorage.setItem(`quiz_scores_${cleanNew}`, oldQuiz);
        localStorage.removeItem(`quiz_scores_${cleanOld}`);
      }
    } catch {
      // ignore storage errors
    }

    // Keep logged-in student session intact if they edited their own NISN
    if (loggedSiswaNisn.trim() === cleanOld) {
      setLoggedSiswaNisn(cleanNew);
      try {
        sessionStorage.setItem("pai_lms_logged_siswa_nisn", cleanNew);
        localStorage.setItem("pai_lms_logged_siswa_nisn", cleanNew);
      } catch {
        // ignore storage errors
      }
    }

    // Sync to Supabase (remove old NISN row then upsert updated list)
    deleteSiswaFromSupabase(cleanOld, updatedStudentsList).catch(() => {});
    deleteAccountFromSupabase(undefined, cleanOld).catch(() => {});
    autoSyncSiswaToSupabase(updatedStudentsList).catch(() => {});
    autoSyncAccountsToSupabase(updatedAccounts).catch(() => {});
    autoSyncRekapNilaiToSupabase(updatedRekap).catch(() => {});
    autoSyncNilaiParalelToSupabase(updatedParalel).catch(() => {});
    autoSyncAttitudeToSupabase(updatedAttitudes).catch(() => {});
    autoSyncWorshipToSupabase(updatedWorships).catch(() => {});
    autoSyncNilaiKhususToSupabase(updatedNilaiKhusus).catch(() => {});
    autoSyncPengumpulanToSupabase(updatedSubmissions).catch(() => {});
    autoSyncPesanToSupabase(updatedPesan).catch(() => {});
  };

  const handleUpdateSingleSiswa = (updatedStudent: Siswa, oldNisn?: string) => {
    handleSaveStudentEdit(oldNisn || updatedStudent.nisn, updatedStudent);
  };

  const handleDeleteStudent = (targetNisn: string) => {
    const cleanNisn = (targetNisn || "").trim();
    const updatedStudents = students.filter((s) => (s.nisn || "").trim() !== cleanNisn);
    setStudents(updatedStudents);
    DataService.saveSiswa(updatedStudents);

    // Cascade purge across all tables
    const updatedRekap = rekapNilai.filter((rec) => (rec.siswaNisn || "").trim() !== cleanNisn);
    setRekapNilai(updatedRekap);
    DataService.saveRekapNilai(updatedRekap);

    const updatedParalel = nilaiParalelList.map((rec) => {
      if ((rec.siswaNisn || "").trim() === cleanNisn) {
        return { ...rec, isDeleted: true };
      }
      return rec;
    });
    setNilaiParalelList(updatedParalel);
    DataService.saveNilaiSemesterParalel(updatedParalel);

    const updatedAttitudes = attitudes.filter((a) => (a.siswaNisn || "").trim() !== cleanNisn);
    setAttitudes(updatedAttitudes);
    DataService.saveCatatanSikap(updatedAttitudes);

    const updatedWorships = worships.filter((w) => (w.siswaNisn || "").trim() !== cleanNisn);
    setWorships(updatedWorships);
    DataService.saveIbadah(updatedWorships);

    const updatedSubmissions = submissions.filter((sub) => (sub.siswaNisn || "").trim() !== cleanNisn);
    setSubmissions(updatedSubmissions);
    DataService.savePengumpulan(updatedSubmissions);

    const currentAccounts = DataService.getAccounts();
    const updatedAccounts = currentAccounts.filter(
      (acc) => !(acc.role === "siswa" && (acc.identifier || "").trim().toLowerCase() === cleanNisn.toLowerCase())
    );
    DataService.saveAccounts(updatedAccounts);

    const pertemuan = DataService.getPertemuanMurid().filter((p) => (p.siswaNisn || "").trim() !== cleanNisn);
    DataService.savePertemuanMurid(pertemuan);

    deleteSiswaFromSupabase(cleanNisn, updatedStudents).catch(() => {});
    autoSyncRekapNilaiToSupabase(updatedRekap).catch(() => {});
    autoSyncNilaiParalelToSupabase(updatedParalel).catch(() => {});
  };

  const handleDeleteAttitude = (id: string) => {
    const updated = attitudes.filter((a) => a.id !== id);
    setAttitudes(updated);
    DataService.saveCatatanSikap(updated);
    autoSyncAttitudeToSupabase(updated).catch(() => {});
  };

  // Preselected grading ID to route directly from notification panel
  const [activeSubmissionIdToGrade, setActiveSubmissionIdToGrade] = useState<string>("");

  // Sync all core datasets from Supabase Cloud
  const syncFromSupabaseNow = async () => {
    try {
      const full = await fetchFullDatasetsFromSupabase();
      if (!full) return;

      if (full.sekolah) {
        setSekolah(full.sekolah);
        DataService.saveSekolah(full.sekolah);
      }
      if (full.guru) {
        setGuruData(full.guru);
        DataService.saveGuru(full.guru);
      }
      if (full.kelas && full.kelas.length > 0) {
        setClasses(full.kelas);
        DataService.saveKelas(full.kelas);
      }
      if (full.students && full.students.length > 0) {
        const sorted = sortStudentsByName(full.students);
        setStudents(sorted);
        DataService.saveSiswa(sorted);
      }
      const lastNilaiWriteTs = Number(localStorage.getItem("pai_lms_nilai_last_write_ts") || "0");
      const hasRecentLocalNilaiWrite =
        !isNaN(lastNilaiWriteTs) && lastNilaiWriteTs > 0 && Date.now() - lastNilaiWriteTs < 15000;

      if (hasRecentLocalNilaiWrite) {
        autoSyncRekapNilaiToSupabase(DataService.getRekapNilai()).catch(() => {});
        autoSyncNilaiParalelToSupabase(DataService.getNilaiSemesterParalel()).catch(() => {});
      } else {
        if (full.rekapNilai && full.rekapNilai.length > 0) {
          setRekapNilai(full.rekapNilai);
          DataService.saveRekapNilai(full.rekapNilai);
        }
        if (full.nilaiParalelList && full.nilaiParalelList.length > 0) {
          setNilaiParalelList(full.nilaiParalelList);
          DataService.saveNilaiSemesterParalel(full.nilaiParalelList);
        }
      }
      if (full.jurnals && full.jurnals.length > 0) {
        setJurnals(full.jurnals);
        DataService.saveJurnalMengajar(full.jurnals);
      }
      if (full.tasks && full.tasks.length > 0) {
        setTasks(full.tasks);
        DataService.saveTugas(full.tasks);
      }
      if (full.submissions && full.submissions.length > 0) {
        setSubmissions(full.submissions);
        DataService.savePengumpulan(full.submissions);
      }
      if (full.pesanList && full.pesanList.length > 0) {
        setPesanList(full.pesanList);
        DataService.savePesan(full.pesanList);
      }
      if (full.accounts && full.accounts.length > 0) {
        const localAccounts = DataService.getAccounts();
        const map = new Map<string, UserAccount>(
          localAccounts.map((a) => [`${a.role}:${(a.identifier || "").trim().toLowerCase()}`, a])
        );
        full.accounts.forEach((acc) => {
          const key = `${acc.role}:${(acc.identifier || "").trim().toLowerCase()}`;
          if (!map.has(key)) {
            localAccounts.push(acc);
          } else {
            const idx = localAccounts.findIndex(
              (a) => a.role === acc.role && a.identifier.trim().toLowerCase() === acc.identifier.trim().toLowerCase()
            );
            if (idx >= 0) {
              localAccounts[idx] = { ...localAccounts[idx], ...acc };
            }
          }
        });
        DataService.saveAccounts(localAccounts);
      }
      if (full.perangkatAjar && full.perangkatAjar.length > 0) {
        setPerangkatAjar(full.perangkatAjar);
        DataService.savePerangkatAjar(full.perangkatAjar);
      }
      if (full.attitudes && full.attitudes.length > 0) {
        setAttitudes(full.attitudes);
        DataService.saveCatatanSikap(full.attitudes);
      }
      if (full.worships && full.worships.length > 0) {
        setWorships(full.worships);
        DataService.saveIbadah(full.worships);
      }
      if (full.nilaiKhusus && full.nilaiKhusus.length > 0) {
        setNilaiKhusus(full.nilaiKhusus);
        DataService.saveNilaiKhusus(full.nilaiKhusus);
      }
      if (full.jadwalList && full.jadwalList.length > 0) {
        setJadwalList(full.jadwalList);
        DataService.saveJadwalPelajaran(full.jadwalList);
      }
      if (full.babPelajaran && full.babPelajaran.length > 0) {
        setBabPelajaran(full.babPelajaran);
        DataService.saveBabPelajaran(full.babPelajaran);
      }
      if (full.sharedMediaItems && full.sharedMediaItems.length > 0) {
        SharedMediaAjarStorage.hydrateSharedItemsFromCloud(full.sharedMediaItems);
      }
      if (full.sharedMediaSubmissions && full.sharedMediaSubmissions.length > 0) {
        SharedMediaAjarStorage.hydrateSubmissionsFromCloud(full.sharedMediaSubmissions);
      }
    } catch (err) {
      console.warn("[Supabase] Data fetch notice:", err);
    }
  };

  // Initial Background Load & Realtime Sync from Supabase for all database modules
  useEffect(() => {
    let isMounted = true;
    purgeGoogleSheetsConnection();
    if (typeof navigator === "undefined" || navigator.onLine !== false) {
      syncFromSupabaseNow();
    }

    const handleBackOnline = () => {
      if (isMounted) {
        syncFromSupabaseNow();
      }
    };
    window.addEventListener("online", handleBackOnline);

    // Subscribe to Supabase realtime changes for pesan_pai, jurnal_guru, pengumpulan_tugas
    const channel = supabase
      .channel("pailms_realtime_sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pesan_pai" },
        async () => {
          if (typeof navigator !== "undefined" && !navigator.onLine) return;
          const fresh = await fetchPesanFromSupabase();
          if (isMounted && fresh) {
            setPesanList(fresh);
            DataService.savePesan(fresh);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "jurnal_guru" },
        async () => {
          if (typeof navigator !== "undefined" && !navigator.onLine) return;
          const fresh = await fetchJurnalFromSupabase();
          if (isMounted && fresh) {
            setJurnals(fresh);
            DataService.saveJurnalMengajar(fresh);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pengumpulan_tugas" },
        async () => {
          if (typeof navigator !== "undefined" && !navigator.onLine) return;
          const fresh = await fetchPengumpulanFromSupabase();
          if (isMounted && fresh) {
            setSubmissions(fresh);
            DataService.savePengumpulan(fresh);
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      window.removeEventListener("online", handleBackOnline);
      supabase.removeChannel(channel);
    };
  }, []);

  // Synchronize student stats on classes total
  useEffect(() => {
    const updatedClasses = classes.map((c) => {
      const classStudentsCount = students.filter((s) => s.kelasId === c.id && s.statusKeaktifan === "Aktif").length;
      return { ...c, totalSiswa: classStudentsCount };
    });
    // check difference to prevent endless cycles
    if (JSON.stringify(updatedClasses) !== JSON.stringify(classes)) {
      setClasses(updatedClasses);
      DataService.saveKelas(updatedClasses);
    }
  }, [students]);

  // Synchronize rekapNilai & nilaiParalelList automatically with Data Siswa & Data Kelas on load or change
  useEffect(() => {
    if (!students || students.length === 0) return;

    setRekapNilai((prevRekap) => {
      let rekapChanged = false;
      const rekapMap = new Map<string, RekapNilaiTotal>();
      prevRekap.forEach((r) => {
        const k = normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim();
        if (k) rekapMap.set(k, r);
      });

      const usedKeys = new Set<string>();
      const newRekap: RekapNilaiTotal[] = [];

      students.forEach((st, idx) => {
        const cleanNisn = (st.nisn || "").trim();
        const normKey = normalizeNisnMatch(cleanNisn) || cleanNisn;
        const existing = rekapMap.get(normKey);
        if (existing) {
          usedKeys.add(normKey);
          if (
            existing.siswaNisn !== st.nisn ||
            existing.siswaNama !== st.nama ||
            existing.kelasId !== st.kelasId
          ) {
            rekapChanged = true;
            newRekap.push({ ...existing, siswaNisn: st.nisn, siswaNama: st.nama, kelasId: st.kelasId });
          } else {
            newRekap.push(existing);
          }
        } else {
          rekapChanged = true;
          usedKeys.add(normKey);
          const baseScore = 78 + ((idx * 3) % 15);
          newRekap.push({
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
        }
      });

      // Preserve any uploaded/external rekap records whose NISN is not in Data Siswa
      rekapMap.forEach((rec, key) => {
        if (!usedKeys.has(key)) {
          newRekap.push(rec);
        }
      });

      if (!rekapChanged && newRekap.length === prevRekap.length) {
        return prevRekap;
      }
      DataService.saveRekapNilai(newRekap);
      return newRekap;
    });

    setNilaiParalelList((prevParalel) => {
      let paralelChanged = false;
      const paralelMap = new Map<string, NilaiSemesterParalel>();
      prevParalel
        .filter((r) => !r.isDeleted)
        .forEach((r) => {
          const nKey = normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim();
          paralelMap.set(`${nKey}_${r.semester || "1"}`, r);
        });

      const updatedParalelList = [...prevParalel];
      students.forEach((st, idx) => {
        const cleanNisn = (st.nisn || "").trim();
        const nKey = normalizeNisnMatch(cleanNisn) || cleanNisn;
        const key = `${nKey}_1`;
        const existing = paralelMap.get(key);
        if (existing) {
          if (
            existing.siswaNisn !== st.nisn ||
            existing.siswaNama !== st.nama ||
            existing.kelasParalel !== st.kelasId
          ) {
            paralelChanged = true;
            const idxInList = updatedParalelList.findIndex((r) => r.id === existing.id);
            if (idxInList >= 0) {
              updatedParalelList[idxInList] = {
                ...existing,
                siswaNisn: st.nisn,
                siswaNama: st.nama,
                kelasParalel: st.kelasId
              };
            }
          }
        } else {
          const wasDeleted = updatedParalelList.some(
            (r) =>
              r.isDeleted &&
              (normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim()) === nKey &&
              (r.semester || "1") === "1"
          );
          if (wasDeleted) return;
          paralelChanged = true;
          const baseScore = 78 + ((idx * 3) % 15);
          updatedParalelList.push({
            id: `nil_${st.nisn}_sem1_${st.kelasId || "VII-A"}`,
            siswaNisn: st.nisn,
            siswaNama: st.nama,
            kelasParalel: st.kelasId || "VII-A",
            semester: "1",
            mapel: "PAI dan Budi Pekerti",
            uhList: [80, 82, 78, 85, 88, 90, 82, 85, 86, 84],
            tList: [85, 88, 86, 90, 88],
            uhDates: [
              "2026-07-20", "2026-08-03", "2026-08-18", "2026-09-01", "2026-09-15",
              "2026-09-29", "2026-10-13", "2026-10-27", "2026-11-10", "2026-11-24"
            ],
            tDates: [
              "2026-07-27", "2026-08-25", "2026-09-22", "2026-10-20", "2026-11-17"
            ],
            pts: Math.min(95, baseScore + 1),
            ptsDate: "2026-10-05",
            pas: Math.min(96, baseScore + 3),
            pasDate: "2026-12-15",
            kkm: 75
          });
        }
      });

      if (!paralelChanged) return prevParalel;
      DataService.saveNilaiSemesterParalel(updatedParalelList);
      return updatedParalelList;
    });
  }, [students]);

  // Storage synchronization across tabs/windows
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (!e.key) return;
      if (e.key === "pai_lms_sekolah_data") setSekolah(DataService.getSekolah());
      if (e.key === "pai_lms_guru_data") setGuruData(DataService.getGuru());
      if (e.key === "pai_lms_kelas_data") setClasses(DataService.getKelas());
      if (e.key === "pai_lms_siswa_data") setStudents(DataService.getSiswa());
      if (e.key === "pai_lms_rekap_nilai_data") setRekapNilai(DataService.getRekapNilai());
      if (e.key === "pai_lms_nilai_paralel_data") setNilaiParalelList(DataService.getNilaiSemesterParalel());
      if (e.key === "pai_lms_jurnal_guru_data") setJurnals(DataService.getJurnalMengajar());
      if (e.key === "pai_lms_catatan_sikap_data") setAttitudes(DataService.getCatatanSikap());
      if (e.key === "pai_lms_jadwal_pelajaran_data") setJadwalList(DataService.getJadwalPelajaran());
      if (e.key === "pai_lms_accounts_data" || e.key === "pai_lms_guru_data") {
        setGuruCount(DataService.getJumlahGuru());
        setAccountsCount(DataService.getJumlahAkun());
      }
    };

    const handleAccountsCustomEvent = () => {
      setGuruCount(DataService.getJumlahGuru());
      setAccountsCount(DataService.getJumlahAkun());
    };

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("sipailms_accounts_updated", handleAccountsCustomEvent);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("sipailms_accounts_updated", handleAccountsCustomEvent);
    };
  }, []);

  // Auth logins & registration
  const handleLoginGuru = (nip: string) => {
    const acc = DataService.getAccounts().find(
      (a) => a.role === "guru" && a.identifier.trim().toLowerCase() === nip.trim().toLowerCase()
    );
    if (acc && acc.nama) {
      const currentGuru = DataService.getGuru();
      const updatedGuru: Guru = {
        nip: acc.identifier,
        nama: acc.nama,
        sertifikasi: currentGuru.sertifikasi || "Pendidik Profesional PAI SMP",
        kontak: acc.kontak || guruData.kontak,
        isWaliKelas: Boolean(acc.kelasId),
        waliKelasDi: acc.kelasId || guruData.waliKelasDi || "VII-A"
      };
      setGuruData(updatedGuru);
      DataService.saveGuru(updatedGuru);
    }
    setLoggedGuruNip(nip);
    setRole("GURU");
    setGuruActiveTab("dashboard");
    try {
      sessionStorage.setItem("pai_lms_active_role", "GURU");
      sessionStorage.setItem("pai_lms_logged_guru_nip", nip);
      localStorage.removeItem("pai_lms_active_role");
    } catch {}
  };

  const handleLoginSiswa = (nisn: string) => {
    const acc = DataService.getAccounts().find(
      (a) => a.role === "siswa" && a.identifier.trim().toLowerCase() === nisn.trim().toLowerCase()
    );
    if (acc && !students.some((s) => s.nisn === acc.identifier)) {
      const newSiswaObj: Siswa = {
        nisn: acc.identifier,
        nama: acc.nama,
        gender: acc.gender || "Laki-laki",
        agama: "Islam",
        statusKeaktifan: "Aktif",
        kelasId: acc.kelasId || "VII-A",
        kontakOrangTua: acc.kontak || ""
      };
      const updated = sortStudentsByName([...students, newSiswaObj]);
      setStudents(updated);
      DataService.saveSiswa(updated);
    }
    setLoggedSiswaNisn(nisn);
    setRole("SISWA");
    setSiswaActiveTab("dashboard");
    try {
      sessionStorage.setItem("pai_lms_active_role", "SISWA");
      sessionStorage.setItem("pai_lms_logged_siswa_nisn", nisn);
      localStorage.removeItem("pai_lms_active_role");
    } catch {}
  };

  const handleRegisterGuru = (newGuru: Guru, password: string) => {
    const cleanGuru: Guru = {
      ...newGuru
    };
    delete cleanGuru.fotoProfil;
    const newAcc: UserAccount = {
      id: `acc-guru-${Date.now()}`,
      role: "guru",
      identifier: cleanGuru.nip,
      password: password,
      nama: cleanGuru.nama,
      kelasId: cleanGuru.waliKelasDi,
      kontak: cleanGuru.kontak,
      registeredAt: new Date().toISOString()
    };
    DataService.addAccount(newAcc);
    setGuruData(cleanGuru);
    DataService.saveGuru(cleanGuru);
    setGuruCount(DataService.getJumlahGuru());
    autoSyncGuruToSupabase(cleanGuru).catch(() => {});
    autoSyncAccountsToSupabase(DataService.getAccounts()).catch(() => {});
  };

  const handleRegisterSiswa = (newSiswa: Siswa, password: string) => {
    const newAcc: UserAccount = {
      id: `acc-siswa-${Date.now()}`,
      role: "siswa",
      identifier: newSiswa.nisn,
      password: password,
      nama: newSiswa.nama,
      kelasId: newSiswa.kelasId,
      gender: newSiswa.gender,
      kontak: newSiswa.kontakOrangTua,
      registeredAt: new Date().toISOString()
    };
    DataService.addAccount(newAcc);
    autoSyncAccountsToSupabase(DataService.getAccounts()).catch(() => {});

    const exists = students.some((s) => s.nisn === newSiswa.nisn);
    let updated: Siswa[];
    if (exists) {
      updated = students.map((s) => (s.nisn === newSiswa.nisn ? { ...s, ...newSiswa } : s));
    } else {
      updated = sortStudentsByName([...students, newSiswa]);
    }
    handleUpdateStudents(updated);
  };

  const handleLogOut = () => {
    setRole("GUEST");
    setLoggedGuruNip("");
    setLoggedSiswaNisn("");
    setActiveSubmissionIdToGrade("");
    try {
      sessionStorage.removeItem("pai_lms_active_role");
      sessionStorage.removeItem("pai_lms_logged_guru_nip");
      sessionStorage.removeItem("pai_lms_logged_siswa_nisn");
      localStorage.removeItem("pai_lms_active_role");
      localStorage.setItem("pai_lms_active_role", "GUEST");
    } catch {}
  };

  // State Writers with LocalStorage sync
  const handleUpdateGuru = (updated: Guru) => {
    setGuruData(updated);
    DataService.saveGuru(updated);
    autoSyncGuruToSupabase(updated).catch(() => {});
  };

  const handleUpdateClasses = (updatedClasses: Kelas[]) => {
    setClasses(updatedClasses);
    DataService.saveKelas(updatedClasses);
    autoSyncKelasToSupabase(updatedClasses).catch(() => {});
  };

  const handleAddStudent = (newStudent: Siswa) => {
    const updated = sortStudentsByName([...students, newStudent]);
    setStudents(updated);
    DataService.saveSiswa(updated);
    autoSyncSiswaToSupabase(updated).catch(() => {});

    // Prepare their empty grade rekap automatically!
    const emptyRekap: RekapNilaiTotal = {
      siswaNisn: newStudent.nisn,
      siswaNama: newStudent.nama,
      kelasId: newStudent.kelasId,
      formatifKuis: 80,
      formatifTugas: 80,
      formatifDiskusi: 80,
      sumatifPts: 80,
      sumatifPas: 80,
      hafalanJuzAmmaScore: 80,
      praktikSholat: 80,
      praktikWudhu: 80
    };
    const updatedRekap = [...rekapNilai, emptyRekap];
    setRekapNilai(updatedRekap);
    DataService.saveRekapNilai(updatedRekap);
    autoSyncRekapNilaiToSupabase(updatedRekap).catch(() => {});

    // Prepare their parallel semester grade
    const newParalel: NilaiSemesterParalel = {
      id: `nil_${newStudent.nisn}_sem1_${newStudent.kelasId || "VII-A"}`,
      siswaNisn: newStudent.nisn,
      siswaNama: newStudent.nama,
      kelasParalel: newStudent.kelasId || "VII-A",
      semester: "1",
      mapel: "PAI dan Budi Pekerti",
      uhList: [80, 80, 80, 80, 80, 80, 80, 80, 80, 80],
      tList: [80, 80, 80, 80, 80],
      uhDates: [
        "2026-07-20", "2026-08-03", "2026-08-18", "2026-09-01", "2026-09-15",
        "2026-09-29", "2026-10-13", "2026-10-27", "2026-11-10", "2026-11-24"
      ],
      tDates: [
        "2026-07-27", "2026-08-25", "2026-09-22", "2026-10-20", "2026-11-17"
      ],
      pts: 80,
      ptsDate: "2026-10-05",
      pas: 80,
      pasDate: "2026-12-15",
      kkm: 75
    };
    const updatedParalel = [...nilaiParalelList, newParalel];
    setNilaiParalelList(updatedParalel);
    DataService.saveNilaiSemesterParalel(updatedParalel);
    autoSyncNilaiParalelToSupabase(updatedParalel).catch(() => {});

    // Automatically register student user account
    const newAcc: UserAccount = {
      id: `acc-siswa-${newStudent.nisn}`,
      role: "siswa",
      identifier: newStudent.nisn,
      password: "123",
      nama: newStudent.nama,
      kelasId: newStudent.kelasId,
      registeredAt: new Date().toISOString()
    };
    DataService.addAccount(newAcc);
    autoSyncAccountsToSupabase(DataService.getAccounts()).catch(() => {});
  };

  const handleBulkAddStudents = (newStudentsList: Siswa[]) => {
    const updated = sortStudentsByName([...students, ...newStudentsList]);
    setStudents(updated);
    DataService.saveSiswa(updated);
    autoSyncSiswaToSupabase(updated).catch(() => {});

    const newRekaps: RekapNilaiTotal[] = newStudentsList.map((st) => ({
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
      praktikWudhu: 80
    }));

    const updatedRekap = [...rekapNilai, ...newRekaps];
    setRekapNilai(updatedRekap);
    DataService.saveRekapNilai(updatedRekap);
    autoSyncRekapNilaiToSupabase(updatedRekap).catch(() => {});

    const newParalels: NilaiSemesterParalel[] = newStudentsList.map((st) => ({
      id: `nil_${st.nisn}_sem1_${st.kelasId || "VII-A"}`,
      siswaNisn: st.nisn,
      siswaNama: st.nama,
      kelasParalel: st.kelasId || "VII-A",
      semester: "1",
      mapel: "PAI dan Budi Pekerti",
      uhList: [80, 80, 80, 80, 80, 80, 80, 80, 80, 80],
      tList: [80, 80, 80, 80, 80],
      uhDates: [
        "2026-07-20", "2026-08-03", "2026-08-18", "2026-09-01", "2026-09-15",
        "2026-09-29", "2026-10-13", "2026-10-27", "2026-11-10", "2026-11-24"
      ],
      tDates: [
        "2026-07-27", "2026-08-25", "2026-09-22", "2026-10-20", "2026-11-17"
      ],
      pts: 80,
      ptsDate: "2026-10-05",
      pas: 80,
      pasDate: "2026-12-15",
      kkm: 75
    }));
    const updatedParalel = [...nilaiParalelList, ...newParalels];
    setNilaiParalelList(updatedParalel);
    DataService.saveNilaiSemesterParalel(updatedParalel);
    autoSyncNilaiParalelToSupabase(updatedParalel).catch(() => {});

    newStudentsList.forEach((st) => {
      DataService.addAccount({
        id: `acc-siswa-${st.nisn}`,
        role: "siswa",
        identifier: st.nisn,
        password: "123",
        nama: st.nama,
        kelasId: st.kelasId,
        registeredAt: new Date().toISOString()
      });
    });
    autoSyncAccountsToSupabase(DataService.getAccounts()).catch(() => {});
  };

  const handleToggleStudentStatus = (nisn: string) => {
    const updated = sortStudentsByName(
      students.map((s) => {
        if (s.nisn === nisn) {
          return {
            ...s,
            statusKeaktifan: (s.statusKeaktifan === "Aktif" ? "Tidak Aktif" : "Aktif") as "Aktif" | "Tidak Aktif"
          };
        }
        return s;
      })
    );
    setStudents(updated);
    DataService.saveSiswa(updated);
    autoSyncSiswaToSupabase(updated).catch(() => {});
  };

  const handleAddPerangkat = (newPa: PerangkatAjar) => {
    const updated = [newPa, ...perangkatAjar];
    setPerangkatAjar(updated);
    DataService.savePerangkatAjar(updated);
    autoSyncPerangkatToSupabase(updated).catch(() => {});
  };

  const handleEditPerangkat = (updatedPa: PerangkatAjar) => {
    const updated = perangkatAjar.map((pa) => pa.id === updatedPa.id ? updatedPa : pa);
    setPerangkatAjar(updated);
    DataService.savePerangkatAjar(updated);
    autoSyncPerangkatToSupabase(updated).catch(() => {});
  };

  const handleDeletePerangkat = (id: string) => {
    const updated = perangkatAjar.filter((pa) => pa.id !== id);
    setPerangkatAjar(updated);
    DataService.savePerangkatAjar(updated);
    autoSyncPerangkatToSupabase(updated).catch(() => {});
  };

  const handleAddJurnal = (newJm: JurnalMengajar) => {
    const updated = [newJm, ...jurnals];
    setJurnals(updated);
    DataService.saveJurnalMengajar(updated);
    autoSyncJurnalToSupabase(newJm).catch(() => {});
  };

  const handleUpdateJurnal = (updatedJm: JurnalMengajar) => {
    const updated = jurnals.map((j) => (j.id === updatedJm.id ? updatedJm : j));
    setJurnals(updated);
    DataService.saveJurnalMengajar(updated);
    autoSyncJurnalToSupabase(updatedJm).catch(() => {});
  };

  const handleDeleteJurnal = (id: string) => {
    const updated = jurnals.filter((j) => j.id !== id);
    setJurnals(updated);
    DataService.saveJurnalMengajar(updated);
    deleteJurnalFromSupabase(id).catch(() => {});
  };

  const handleAddAttitude = (newCs: CatatanSikapSiswa) => {
    const updated = [newCs, ...attitudes];
    setAttitudes(updated);
    DataService.saveCatatanSikap(updated);
    autoSyncAttitudeToSupabase(updated).catch(() => {});
  };

  const syncGradedSubmissionToScores = (gradedSub: PengumpulanTugas, allSubmissions: PengumpulanTugas[]) => {
    if (gradedSub.nilai === undefined || gradedSub.nilai === null || isNaN(Number(gradedSub.nilai))) return;
    const nisnKey = (gradedSub.siswaNisn || "").trim();
    if (!nisnKey) return;

    const scoreVal = Math.min(100, Math.max(0, Math.round(Number(gradedSub.nilai))));
    const isHafalan =
      gradedSub.tipePengumpulan === "Audio" ||
      gradedSub.tugasId === "tugas-1" ||
      (gradedSub.tugasJudul || "").toLowerCase().includes("hafalan");

    // Calculate average graded non-hafalan task score for this student
    const studentTaskScores = allSubmissions
      .filter(
        (s) =>
          (s.siswaNisn || "").trim() === nisnKey &&
          s.nilai !== undefined &&
          s.nilai !== null &&
          s.tipePengumpulan !== "Audio" &&
          s.tugasId !== "tugas-1" &&
          !(s.tugasJudul || "").toLowerCase().includes("hafalan")
      )
      .map((s) => Number(s.nilai));
    const avgTaskScore =
      studentTaskScores.length > 0
        ? Math.round(studentTaskScores.reduce((a, b) => a + b, 0) / studentTaskScores.length)
        : scoreVal;

    const studentRef = students.find((s) => (s.nisn || "").trim() === nisnKey);

    setRekapNilai((prev) => {
      const idx = prev.findIndex((r) => (r.siswaNisn || "").trim() === nisnKey);
      let next: RekapNilaiTotal[];
      if (idx >= 0) {
        next = [...prev];
        next[idx] = {
          ...next[idx],
          ...(isHafalan ? { hafalanJuzAmmaScore: scoreVal } : { formatifTugas: avgTaskScore })
        };
      } else {
        next = [
          ...prev,
          {
            siswaNisn: nisnKey,
            siswaNama: studentRef?.nama || gradedSub.siswaNama,
            kelasId: studentRef?.kelasId || gradedSub.kelasId,
            formatifKuis: 80,
            formatifTugas: isHafalan ? 80 : avgTaskScore,
            formatifDiskusi: 80,
            sumatifPts: 80,
            sumatifPas: 80,
            hafalanJuzAmmaScore: isHafalan ? scoreVal : 80,
            praktikSholat: 80,
            praktikWudhu: 80
          }
        ];
      }
      DataService.saveRekapNilai(next);
      autoSyncRekapNilaiToSupabase(next).catch(() => {});
      return next;
    });

    if (!isHafalan) {
      setNilaiParalelList((prev) => {
        const idx = prev.findIndex((r) => !r.isDeleted && (r.siswaNisn || "").trim() === nisnKey);
        if (idx < 0) return prev;
        const next = [...prev];
        const target = { ...next[idx] };
        const tArr = Array.isArray(target.tList) && target.tList.length >= 5 ? [...target.tList] : [85, 85, 85, 85, 85];
        tArr[0] = scoreVal;
        target.tList = tArr;
        next[idx] = target;
        DataService.saveNilaiSemesterParalel(next);
        autoSyncNilaiParalelToSupabase(next).catch(() => {});
        return next;
      });
    }
  };

  const handleAddSubmission = (newSub: PengumpulanTugas) => {
    const index = submissions.findIndex(
      (s) => s.id === newSub.id || (s.tugasId === newSub.tugasId && s.siswaNisn === newSub.siswaNisn)
    );
    let updated: PengumpulanTugas[];
    if (index >= 0) {
      updated = [...submissions];
      updated[index] = { ...updated[index], ...newSub };
    } else {
      updated = [newSub, ...submissions];
    }
    setSubmissions(updated);
    DataService.savePengumpulan(updated);
    autoSyncPengumpulanToSupabase(newSub).catch(() => {});
    if (newSub.nilai !== undefined && newSub.nilai !== null) {
      syncGradedSubmissionToScores(newSub, updated);
    }
  };

  const handleGradeSubmission = (subId: string, score: number, comment: string) => {
    const updated = submissions.map((sub) => {
      if (sub.id === subId) {
        return { ...sub, nilai: score, komentarGuru: comment };
      }
      return sub;
    });
    setSubmissions(updated);
    DataService.savePengumpulan(updated);
    const graded = updated.find((s) => s.id === subId);
    if (graded) {
      autoSyncPengumpulanToSupabase(graded).catch(() => {});
      syncGradedSubmissionToScores(graded, updated);
    }
  };

  const handleAddTask = (newTask: TugasLms) => {
    const updated = [newTask, ...tasks];
    setTasks(updated);
    DataService.saveTugas(updated);
    autoSyncTugasToSupabase(updated).catch(() => {});
  };

  const handleUpdateTask = (updatedTask: TugasLms) => {
    const updated = tasks.map((t) => (t.id === updatedTask.id ? updatedTask : t));
    setTasks(updated);
    DataService.saveTugas(updated);
    autoSyncTugasToSupabase(updated).catch(() => {});
  };

  const handleDeleteTask = (taskId: string) => {
    const updated = tasks.filter((t) => t.id !== taskId);
    setTasks(updated);
    DataService.saveTugas(updated);
    deleteTugasFromSupabase(taskId, updated).catch(() => {});
  };

  const handleAddWorship = (newWorship: JurnalIbadahHarian) => {
    // Check if record exists for today
    const index = worships.findIndex((w) => w.siswaNisn === newWorship.siswaNisn && w.tanggal === newWorship.tanggal);
    let updated = [...worships];
    if (index >= 0) {
      updated[index] = newWorship;
    } else {
      updated = [newWorship, ...updated];
    }
    setWorships(updated);
    DataService.saveIbadah(updated);
    autoSyncWorshipToSupabase(updated).catch(() => {});
  };

  const syncRekapUpdatesToParalel = (updatedRecords: RekapNilaiTotal[]) => {
    if (!updatedRecords || updatedRecords.length === 0) return;
    const byNisn = new Map<string, RekapNilaiTotal>();
    updatedRecords.forEach((r) => {
      const k = normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim();
      if (k) byNisn.set(k, r);
    });

    setNilaiParalelList((prev) => {
      let changed = false;
      const seenKeys = new Set<string>();
      const next = prev.map((pRec) => {
        if (pRec.isDeleted) return pRec;
        const k = normalizeNisnMatch(pRec.siswaNisn) || (pRec.siswaNisn || "").trim();
        seenKeys.add(k);
        const r = byNisn.get(k);
        if (!r) return pRec;
        const newPts = Math.min(100, Math.max(0, Number(r.sumatifPts) || 0));
        const newPas = Math.min(100, Math.max(0, Number(r.sumatifPas) || 0));
        if (pRec.pts !== newPts || pRec.pas !== newPas) {
          changed = true;
          return { ...pRec, pts: newPts, pas: newPas };
        }
        return pRec;
      });
      if (!changed) return prev;
      DataService.saveNilaiSemesterParalel(next);
      autoSyncNilaiParalelToSupabase(next).catch(() => {});
      return next;
    });
  };

  const handleUpdateNilai = (updatedRec: RekapNilaiTotal) => {
    const cleanTargetNisn = (updatedRec.siswaNisn || "").trim();
    const normTargetNisn = normalizeNisnMatch(cleanTargetNisn) || cleanTargetNisn;
    const normalizedRec: RekapNilaiTotal = { ...updatedRec, siswaNisn: cleanTargetNisn };

    markNilaiLocalWrite();
    setRekapNilai((prev) => {
      const exists = prev.some(
        (rec) => (normalizeNisnMatch(rec.siswaNisn) || (rec.siswaNisn || "").trim()) === normTargetNisn
      );
      const updated = exists
        ? prev.map((rec) =>
            (normalizeNisnMatch(rec.siswaNisn) || (rec.siswaNisn || "").trim()) === normTargetNisn
              ? normalizedRec
              : rec
          )
        : [...prev, normalizedRec];
      DataService.saveRekapNilai(updated);
      autoSyncRekapNilaiToSupabase(updated).catch(() => {});
      return updated;
    });
    syncRekapUpdatesToParalel([normalizedRec]);
  };

  const handleBulkUpdateNilai = (importedRecords: RekapNilaiTotal[]) => {
    if (!importedRecords || importedRecords.length === 0) return;
    markNilaiLocalWrite();
    setRekapNilai((prev) => {
      const recordMap = new Map<string, RekapNilaiTotal>();
      prev.forEach((r) => {
        const k = normalizeNisnMatch(r.siswaNisn) || (r.siswaNisn || "").trim();
        if (k) recordMap.set(k, r);
      });
      importedRecords.forEach((imp) => {
        const rawKey = (imp.siswaNisn || "").trim();
        const key = normalizeNisnMatch(rawKey) || rawKey;
        if (key) {
          recordMap.set(key, { ...imp, siswaNisn: rawKey });
        }
      });
      const merged = Array.from(recordMap.values());
      DataService.saveRekapNilai(merged);
      autoSyncRekapNilaiToSupabase(merged).catch(() => {});
      return merged;
    });
    syncRekapUpdatesToParalel(importedRecords);
  };

  const handleDeleteNilai = (nisn: string) => {
    const normTarget = normalizeNisnMatch(nisn) || (nisn || "").trim();
    markNilaiLocalWrite();
    setRekapNilai((prev) => {
      const updated = prev.map((rec) => {
        if ((normalizeNisnMatch(rec.siswaNisn) || (rec.siswaNisn || "").trim()) === normTarget) {
          return {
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
        }
        return rec;
      });
      DataService.saveRekapNilai(updated);
      autoSyncRekapNilaiToSupabase(updated).catch(() => {});
      return updated;
    });
  };

  const handleUpdateNilaiKhusus = (updatedNk: NilaiKhususPai) => {
    const updated = nilaiKhusus.map((nk) => (nk.siswaNisn === updatedNk.siswaNisn ? updatedNk : nk));
    setNilaiKhusus(updated);
    DataService.saveNilaiKhusus(updated);
    autoSyncNilaiKhususToSupabase(updated).catch(() => {});
  };

  // Direct LMS grading router from stats card
  const handleGradeClickFromDashboard = (submissionId: string) => {
    setActiveSubmissionIdToGrade(submissionId);
    setGuruActiveTab("nilai");
  };

  // Reset entire application database mock helper
  const handleResetApp = () => {
    if (confirm("Apakah Anda yakin ingin mengatur ulang semua data simulasi ke setelan awal?")) {
      DataService.resetAll();
    }
  };



  // Pre-calculated stats for Teacher Dashboard
  const currentMonthJurnals = jurnals.filter((j) => j.tanggal.startsWith("2026-07"));
  const totalStudentsInMonth = classes.reduce((sum, c) => sum + c.totalSiswa, 0);

  const attendanceTotalPercent = currentMonthJurnals.length > 0
    ? Math.round(
        (currentMonthJurnals.reduce((sum, j) => sum + j.kehadiranHadir, 0) /
          (currentMonthJurnals.length * totalStudentsInMonth)) *
          1000
      ) / 10
    : 95.4;

  const pendingSubmissions = submissions.filter((s) => s.nilai === undefined || s.nilai === null);

  // Active student object with fallback to registered account
  const registeredSiswaAccount = DataService.getAccounts().find(
    (a) => a.role === "siswa" && a.identifier.trim().toLowerCase() === loggedSiswaNisn.trim().toLowerCase()
  );
  const activeSiswaObj =
    students.find((s) => s.nisn === loggedSiswaNisn) ||
    (registeredSiswaAccount
      ? {
          nisn: registeredSiswaAccount.identifier,
          nama: registeredSiswaAccount.nama,
          gender: registeredSiswaAccount.gender || "Laki-laki",
          agama: "Islam",
          statusKeaktifan: "Aktif" as const,
          kelasId: registeredSiswaAccount.kelasId || "VII-A",
          kontakOrangTua: registeredSiswaAccount.kontak || ""
        }
      : undefined);

  // Unread messages counts
  const unreadGuruPesanCount = pesanList.filter((m) => m.senderRole === "SISWA" && !m.isRead).length;
  const unreadSiswaPesanCount = pesanList.filter(
    (m) =>
      m.senderRole === "GURU" &&
      !m.isRead &&
      (m.recipientId === activeSiswaObj?.nisn ||
        m.recipientRole === "SEMUA_SISWA" ||
        m.recipientId === `KELAS:${activeSiswaObj?.kelasId}` ||
        m.recipientId === "ALL")
  ).length;

  const [pendingSiswaMediaCount, setPendingSiswaMediaCount] = useState<number>(0);

  useEffect(() => {
    const computePendingMedia = () => {
      if (!activeSiswaObj) {
        setPendingSiswaMediaCount(0);
        return;
      }
      const items = SharedMediaAjarStorage.getItemsForStudent(activeSiswaObj.kelasId);
      const subs = SharedMediaAjarStorage.getSubmissionsForStudent(activeSiswaObj.nisn);
      const pending = items.filter((m) => !subs.some((s) => s.sharedMediaId === m.id)).length;
      setPendingSiswaMediaCount(pending);
    };
    computePendingMedia();
    window.addEventListener(SHARED_MEDIA_UPDATED_EVENT, computePendingMedia);
    window.addEventListener("storage", computePendingMedia);
    return () => {
      window.removeEventListener(SHARED_MEDIA_UPDATED_EVENT, computePendingMedia);
      window.removeEventListener("storage", computePendingMedia);
    };
  }, [activeSiswaObj?.kelasId, activeSiswaObj?.nisn]);

  const renderNavItems = (isMobile: boolean = false) => {
    const onItemClick = (callback: () => void) => {
      callback();
      if (isMobile) {
        setIsMobileMenuOpen(false);
      }
    };

    if (role === "GURU") {
      return (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 shadow-inner flex items-center gap-3">
            <GuruPhotoFrame size="md" name={guruData.nama} showUploadTrigger={true} />
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-black text-amber-400 uppercase tracking-widest block flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span> Profil Pendidik
              </span>
              <span className="block text-xs font-black text-white truncate">{guruData.nama}</span>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 font-extrabold text-[9px] border border-emerald-800/60">
                  Guru PAI Utama
                </span>
                <span className="text-[9px] font-mono text-slate-400">NIP: {guruData.nip}</span>
              </div>
            </div>
          </div>

          <div>
            <span className="block px-2 text-[10px] font-black text-slate-400 uppercase tracking-wider mb-2">
              Menu Utama Aplikasi
            </span>
            <div className="space-y-1.5">
              <button
                onClick={() => onItemClick(() => setGuruActiveTab("dashboard"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  guruActiveTab === "dashboard"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
              >
                <LayoutDashboard className={`w-5 h-5 shrink-0 ${guruActiveTab === "dashboard" ? "text-amber-400" : "text-slate-400"}`} />
                <span>Dashboard Guru</span>
              </button>

              <button
                onClick={() => onItemClick(() => setGuruActiveTab("pesan"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center justify-between transition-all cursor-pointer ${
                  guruActiveTab === "pesan"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
                id="sidebar-btn-guru-pesan"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <MessageSquare className={`w-5 h-5 shrink-0 ${guruActiveTab === "pesan" ? "text-amber-400" : "text-amber-400/90"}`} />
                  <div className="flex flex-col min-w-0">
                    <span className="flex items-center gap-1.5">
                      Pesan & Tanya Jawab
                    </span>
                    <span className="text-[10px] font-normal text-slate-400 truncate max-w-[150px]">
                      Komunikasi Materi PAI
                    </span>
                  </div>
                </div>
                {unreadGuruPesanCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] shrink-0 animate-pulse">
                    {unreadGuruPesanCount}
                  </span>
                )}
              </button>

              <button
                onClick={() => onItemClick(() => setGuruActiveTab("master"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  guruActiveTab === "master"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
                id="sidebar-btn-data-administrasi"
              >
                <Database className={`w-5 h-5 shrink-0 ${guruActiveTab === "master" ? "text-amber-400" : "text-slate-400"}`} />
                <span>Data Administrasi</span>
              </button>

              <button
                onClick={() => onItemClick(() => setGuruActiveTab("perangkat"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  guruActiveTab === "perangkat"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
              >
                <BookOpen className={`w-5 h-5 shrink-0 ${guruActiveTab === "perangkat" ? "text-amber-400" : "text-slate-400"}`} />
                <span>Perangkat Ajar PAI</span>
              </button>

              <button
                onClick={() => onItemClick(() => setGuruActiveTab("tugas-lms"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center justify-between transition-all cursor-pointer ${
                  guruActiveTab === "tugas-lms"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
                id="sidebar-btn-tugas-lms"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CheckSquare className={`w-5 h-5 shrink-0 ${guruActiveTab === "tugas-lms" ? "text-amber-400" : "text-emerald-400"}`} />
                  <div className="flex flex-col min-w-0">
                    <span className="flex items-center gap-1.5">
                      Tugas LMS
                    </span>
                    <span className="text-[10px] font-normal text-slate-400 truncate max-w-[150px]">
                      Kelola Bab & Generator
                    </span>
                  </div>
                </div>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-black uppercase tracking-wider border border-emerald-500/30">
                  LMS
                </span>
              </button>

              <button
                onClick={() => onItemClick(() => setGuruActiveTab("buku-pelajaran"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  guruActiveTab === "buku-pelajaran"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
                id="sidebar-btn-buku-pelajaran"
              >
                <Book className={`w-5 h-5 shrink-0 ${guruActiveTab === "buku-pelajaran" ? "text-amber-400" : "text-emerald-400"}`} />
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span>Buku Pelajaran</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-black uppercase tracking-wider border border-emerald-500/30">
                      7, 8, 9
                    </span>
                  </div>
                  <span className="text-[10px] font-medium text-slate-400 truncate max-w-[170px]">
                    Sem 1 & 2 • Cover & Isi
                  </span>
                </div>
              </button>

              <button
                onClick={() => onItemClick(() => setGuruActiveTab("media-ajar"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  guruActiveTab === "media-ajar"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
                id="sidebar-btn-media-ajar"
              >
                <MonitorPlay className={`w-5 h-5 shrink-0 ${guruActiveTab === "media-ajar" ? "text-amber-400" : "text-emerald-400"}`} />
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span>Media Ajar</span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black uppercase tracking-wider">
                      3 Kategori
                    </span>
                  </div>
                  <span className="text-[10px] font-medium text-slate-400 truncate max-w-[170px]">
                    Video, Game & CBT
                  </span>
                </div>
              </button>

              <button
                onClick={() => onItemClick(() => setGuruActiveTab("jurnal"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  guruActiveTab === "jurnal"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
              >
                <PenTool className={`w-5 h-5 shrink-0 ${guruActiveTab === "jurnal" ? "text-amber-400" : "text-slate-400"}`} />
                <span>Jurnal Guru & Siswa</span>
              </button>

              <button
                onClick={() => onItemClick(() => setGuruActiveTab("nilai"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  guruActiveTab === "nilai"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
              >
                <Award className={`w-5 h-5 shrink-0 ${guruActiveTab === "nilai" ? "text-amber-400" : "text-slate-400"}`} />
                <span>Rekap Nilai PAI</span>
              </button>

              <button
                onClick={() => onItemClick(() => setGuruActiveTab("wali"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  guruActiveTab === "wali"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
              >
                <UserCheck className={`w-5 h-5 shrink-0 ${guruActiveTab === "wali" ? "text-amber-400" : "text-amber-400/80"}`} />
                <span>Guru Wali</span>
              </button>

              <button
                onClick={() => onItemClick(() => setGuruActiveTab("masterku"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  guruActiveTab === "masterku"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
              >
                <Sparkles className={`w-5 h-5 shrink-0 ${guruActiveTab === "masterku" ? "text-amber-400" : "text-amber-400/90"}`} />
                <div className="flex flex-col min-w-0">
                  <span className="flex items-center gap-1.5">
                    Masterku
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black uppercase tracking-wider">
                      Khazanah
                    </span>
                  </span>
                  <span className="text-[10px] font-normal text-slate-400 truncate max-w-[170px]">
                    Qur'an, Hadist, Buku, Kisah
                  </span>
                </div>
              </button>

              <button
                onClick={() => onItemClick(() => setGuruActiveTab("link"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  guruActiveTab === "link"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
              >
                <Globe className={`w-5 h-5 shrink-0 ${guruActiveTab === "link" ? "text-amber-400" : "text-emerald-400"}`} />
                <span className="truncate">Link Layanan (SIAGA/GTK)</span>
              </button>

              <button
                onClick={() => onItemClick(() => setGuruActiveTab("pengaturan"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  guruActiveTab === "pengaturan"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
                id="sidebar-btn-pengaturan"
              >
                <Settings className={`w-5 h-5 shrink-0 ${guruActiveTab === "pengaturan" ? "text-amber-400" : "text-slate-400"}`} />
                <div className="flex flex-col min-w-0">
                  <span className="flex items-center gap-1.5">
                    Pengaturan
                    <span className="px-1.5 py-0.5 rounded bg-amber-400/90 text-slate-950 text-[9px] font-black uppercase tracking-wider">
                      Akun
                    </span>
                  </span>
                  <span className="text-[10px] font-normal text-slate-400 truncate max-w-[170px]">
                    Nama Akun & Password
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      );
    } else {
      return (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 shadow-inner">
            <span className="text-[10px] font-black text-amber-400 uppercase tracking-widest mb-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span> Identitas Siswa
            </span>
            <span className="block text-sm font-black text-white truncate">{activeSiswaObj?.nama}</span>
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
              <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 font-extrabold text-[10px] border border-emerald-800/60">
                Kelas {activeSiswaObj?.kelasId}
              </span>
              <span className="text-[10px] font-mono text-slate-400">NISN: {activeSiswaObj?.nisn}</span>
            </div>
          </div>

          <div>
            <span className="block px-2 text-[10px] font-black text-slate-400 uppercase tracking-wider mb-2">
              Menu Siswa
            </span>
            <div className="space-y-1.5">
              <button
                onClick={() => onItemClick(() => setSiswaActiveTab("dashboard"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  siswaActiveTab === "dashboard"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
              >
                <LayoutDashboard className={`w-5 h-5 shrink-0 ${siswaActiveTab === "dashboard" ? "text-amber-400" : "text-slate-400"}`} />
                <span>Dashboard Utama</span>
              </button>

              <button
                onClick={() => onItemClick(() => setSiswaActiveTab("pesan"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center justify-between transition-all cursor-pointer ${
                  siswaActiveTab === "pesan"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
                id="sidebar-btn-siswa-pesan"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <MessageSquare className={`w-5 h-5 shrink-0 ${siswaActiveTab === "pesan" ? "text-amber-400" : "text-amber-400/90"}`} />
                  <div className="flex flex-col min-w-0">
                    <span className="flex items-center gap-1.5">
                      Pesan Guru PAI
                    </span>
                    <span className="text-[10px] font-normal text-slate-400 truncate max-w-[150px]">
                      Tanya Materi & Bimbingan
                    </span>
                  </div>
                </div>
                {unreadSiswaPesanCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] shrink-0 animate-pulse">
                    {unreadSiswaPesanCount}
                  </span>
                )}
              </button>

              <button
                onClick={() => onItemClick(() => setSiswaActiveTab("lms"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  siswaActiveTab === "lms"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
              >
                <BookOpen className={`w-5 h-5 shrink-0 ${siswaActiveTab === "lms" ? "text-amber-400" : "text-slate-400"}`} />
                <span>Ruang Kelas LMS PAI</span>
              </button>

              <button
                onClick={() => onItemClick(() => setSiswaActiveTab("buku-pelajaran"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  siswaActiveTab === "buku-pelajaran"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
                id="sidebar-btn-siswa-buku-pelajaran"
              >
                <Book className={`w-5 h-5 shrink-0 ${siswaActiveTab === "buku-pelajaran" ? "text-amber-400" : "text-emerald-400"}`} />
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span>Buku Pelajaran</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-black uppercase tracking-wider border border-emerald-500/30">
                      7, 8, 9
                    </span>
                  </div>
                  <span className="text-[10px] font-normal text-slate-400 truncate max-w-[170px]">
                    Buku Siswa Kemendikbud
                  </span>
                </div>
              </button>

              <button
                onClick={() => onItemClick(() => setSiswaActiveTab("media-ajar"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center justify-between transition-all cursor-pointer ${
                  siswaActiveTab === "media-ajar"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
                id="sidebar-btn-siswa-media-ajar"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <MonitorPlay className={`w-5 h-5 shrink-0 ${siswaActiveTab === "media-ajar" ? "text-amber-400" : "text-emerald-400"}`} />
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span>Media Ajar</span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black uppercase tracking-wider">
                        Tugas & Play
                      </span>
                    </div>
                    <span className="text-[10px] font-normal text-slate-400 truncate max-w-[155px]">
                      Video, Game & CBT Guru
                    </span>
                  </div>
                </div>
                {pendingSiswaMediaCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] shrink-0">
                    {pendingSiswaMediaCount}
                  </span>
                )}
              </button>

              <button
                onClick={() => onItemClick(() => setSiswaActiveTab("ibadah"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  siswaActiveTab === "ibadah"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
              >
                <Heart className={`w-5 h-5 shrink-0 ${siswaActiveTab === "ibadah" ? "text-amber-400" : "text-slate-400"}`} />
                <span>Jurnal Ibadah Mandiri</span>
              </button>

              <button
                onClick={() => onItemClick(() => setSiswaActiveTab("nilai"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  siswaActiveTab === "nilai"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
              >
                <Award className={`w-5 h-5 shrink-0 ${siswaActiveTab === "nilai" ? "text-amber-400" : "text-slate-400"}`} />
                <span>Buku Nilai Siswa</span>
              </button>

              <button
                onClick={() => onItemClick(() => setSiswaActiveTab("masterku"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  siswaActiveTab === "masterku"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
              >
                <Sparkles className={`w-5 h-5 shrink-0 ${siswaActiveTab === "masterku" ? "text-amber-400" : "text-amber-400/90"}`} />
                <div className="flex flex-col min-w-0">
                  <span className="flex items-center gap-1.5">
                    Masterku
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black uppercase tracking-wider">
                      Khazanah
                    </span>
                  </span>
                  <span className="text-[10px] font-normal text-slate-400 truncate max-w-[170px]">
                    Qur'an, Hadist, Buku, Kisah
                  </span>
                </div>
              </button>

              <button
                onClick={() => onItemClick(() => setSiswaActiveTab("akun"))}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all cursor-pointer ${
                  siswaActiveTab === "akun"
                    ? "bg-gradient-to-r from-emerald-800 to-emerald-900 text-white font-extrabold shadow-md shadow-emerald-950/50 border-l-4 border-amber-400"
                    : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                }`}
                id="sidebar-btn-siswa-akun"
              >
                <IdCard className={`w-5 h-5 shrink-0 ${siswaActiveTab === "akun" ? "text-amber-400" : "text-slate-400"}`} />
                <div className="flex flex-col min-w-0">
                  <span className="flex items-center gap-1.5">
                    Akun Saya
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-black uppercase tracking-wider border border-emerald-500/30">
                      Profil
                    </span>
                  </span>
                  <span className="text-[10px] font-normal text-slate-400 truncate max-w-[170px]">
                    Kredensial & Info Akun
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      );
    }
  };

  if (isCbtSmartMode) {
    return (
      <>
        <OfflineIndicator />
        <CbtApp onBackToPailms={closeCbtSmart} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <OfflineIndicator />
      {/* GLOBAL BANNER HEADER & RUNNING TEXT MOTTO (Hanya tampil setelah login) */}
      {role !== "GUEST" && (
        <div className="sticky top-0 z-30 print:hidden">
          <header className="bg-white border-b border-slate-200/80 px-3.5 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between shadow-xs relative z-30">
            <div className="flex items-center gap-2 sm:gap-3.5">
              {/* Hamburger Menu Toggle on Mobile */}
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="p-2 -ml-1 text-slate-700 hover:text-emerald-800 hover:bg-slate-100 rounded-xl md:hidden transition cursor-pointer"
                aria-label="Menu Navigasi"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5 text-emerald-800" /> : <Menu className="w-5 h-5" />}
              </button>

              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-br from-emerald-800 to-emerald-950 text-amber-400 flex items-center justify-center font-black text-lg sm:text-xl shadow-md shadow-emerald-900/20 border border-emerald-700/40 shrink-0">
                🕌
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <h1 className="text-sm sm:text-base font-black tracking-tight text-slate-900 leading-none truncate">
                    PAILMS
                  </h1>
                  <span className="bg-amber-400/90 text-slate-950 font-black text-[8px] sm:text-[9px] px-1 sm:px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0">
                    V2.6
                  </span>
                </div>
                <span className="text-[9px] sm:text-[11px] text-emerald-800 font-extrabold uppercase tracking-wider block mt-0.5 truncate max-w-[140px] xs:max-w-[180px] sm:max-w-none">
                  {sekolah.namaSekolah || "UPT SMPN 2 REBANG TANGKAS"}
                </span>
              </div>
            </div>

            {/* Global Toolbar */}
            <div className="flex items-center gap-1.5 sm:gap-3">
              <PWAInstallButton variant="header" />
              <NotificationBell
                role={role}
                currentUserId={role === "GURU" ? guruData.nip : (activeSiswaObj?.nisn || "")}
                pesanList={pesanList}
                onOpenPesan={(targetStudentNisn) => {
                  if (role === "GURU") {
                    if (targetStudentNisn) setSelectedStudentForGuruChat(targetStudentNisn);
                    setGuruActiveTab("pesan");
                  } else {
                    setSiswaActiveTab("pesan");
                  }
                }}
                onMarkAllAsRead={() => {
                  const unreadIds = pesanList
                    .filter((m) => {
                      if (m.isRead) return false;
                      if (role === "GURU") return m.senderRole === "SISWA";
                      return (
                        m.senderRole === "GURU" &&
                        (m.recipientId === activeSiswaObj?.nisn ||
                          m.recipientRole === "SEMUA_SISWA" ||
                          m.recipientId === `KELAS:${activeSiswaObj?.kelasId}` ||
                          m.recipientId === "ALL")
                      );
                    })
                    .map((m) => m.id);
                  if (unreadIds.length > 0) {
                    handleMarkPesanAsRead(unreadIds);
                  }
                }}
              />

              <div className="flex items-center gap-2 bg-emerald-50 pl-2 pr-3 py-1.5 rounded-full text-xs font-bold text-emerald-900 border border-emerald-200 shadow-2xs">
                {role === "GURU" ? (
                  <GuruPhotoFrame size="sm" name={guruData.nama} showUploadTrigger={false} />
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse ring-2 ring-amber-300/50"></span>
                )}
                <span className="truncate max-w-[170px] sm:max-w-xs">
                  Aktif: <strong className="text-slate-900 font-extrabold">{role === "GURU" ? "Guru PAI" : `Siswa (${activeSiswaObj?.nama})`}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleLogOut}
                  className="ml-1 p-1 hover:bg-emerald-100 rounded-lg text-slate-500 hover:text-red-700 transition cursor-pointer flex items-center gap-1"
                  title="Keluar dari Akun (Logout)"
                  id="btn-header-logout"
                >
                  <LogOut className="w-3.5 h-3.5 text-slate-600 hover:text-red-600" />
                  <span className="hidden sm:inline text-[11px] font-bold text-slate-700 hover:text-red-700">Keluar</span>
                </button>
              </div>
            </div>
          </header>

          {/* RUNNING TEXT MOTTO: GURU KREATIF SISWA AKTIF */}
          <RunningTextTicker customText="Guru Kreatif Siswa Aktif" />
        </div>
      )}

      {/* MOBILE DRAWER OVERLAY (SLIDE OVER) */}
      {role !== "GUEST" && isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileMenuOpen(false)}
          />

          {/* Drawer Body */}
          <div className="relative w-72 max-w-[85vw] bg-slate-900 text-slate-300 flex flex-col h-full shadow-2xl z-50 overflow-y-auto justify-between border-r border-slate-800 animate-fadeIn">
            <div>
              {/* Drawer Header */}
              <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-800 to-emerald-950 text-amber-400 flex items-center justify-center font-black text-sm border border-emerald-700/50 shrink-0">
                    🕌
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-white leading-none">PAILMS</h2>
                    <span className="text-[10px] text-amber-400 font-bold block mt-0.5">UPT SMPN 2 Rebang Tangkas</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer transition"
                  aria-label="Tutup Menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Menu Items */}
              <div className="p-4">
                {renderNavItems(true)}
              </div>
            </div>

            {/* Drawer Footer with Logout and Credit */}
            <div className="p-4 border-t border-slate-800 bg-slate-950/90 space-y-2.5">
              <PWAInstallButton variant="sidebar" />
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  handleLogOut();
                }}
                className="w-full py-2.5 px-3 bg-red-950/60 hover:bg-red-900 text-red-200 text-xs font-black rounded-xl flex items-center justify-center gap-2 border border-red-800/60 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar dari Aplikasi</span>
              </button>
              <div className="text-[10px] text-slate-500 text-center font-medium">
                {sekolah.namaSekolah || "UPT SMPN 2 Rebang Tangkas"} • PAILMS v2.6
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RENDER BODY DISPATCHER */}
      {role === "GUEST" ? (
        <Login
          onLoginGuru={handleLoginGuru}
          onLoginSiswa={handleLoginSiswa}
          onRegisterGuru={handleRegisterGuru}
          onRegisterSiswa={handleRegisterSiswa}
          teachers={guruData}
          students={students}
          classes={classes}
          sekolah={sekolah}
        />
      ) : (
        <div className="flex-1 flex flex-col md:flex-row min-w-0">
          {/* DESKTOP SIDEBAR NAVIGATION PANEL */}
          <aside className="hidden md:flex md:w-64 lg:w-72 bg-slate-900 text-slate-300 flex-col shrink-0 border-r border-slate-800 justify-between print:hidden shadow-lg sticky top-20 h-[calc(100vh-5rem)] overflow-y-auto">
            {/* Desktop Nav Items */}
            <div className="p-4 space-y-5">
              {renderNavItems(false)}
            </div>

            {/* Desktop Sidebar Logout & PWA Install Button */}
            <div className="p-4 border-t border-slate-800 space-y-2.5">
              <PWAInstallButton variant="sidebar" />
              <button
                type="button"
                onClick={handleLogOut}
                className="w-full py-2.5 px-3 bg-red-950/40 hover:bg-red-900/60 text-red-300 text-xs font-bold rounded-xl flex items-center justify-center gap-2 border border-red-800/40 transition cursor-pointer"
                title="Keluar dari akun aplikasi"
                id="btn-sidebar-desktop-logout"
              >
                <LogOut className="w-4 h-4 text-red-400" />
                <span>Keluar dari Aplikasi</span>
              </button>
            </div>

            {/* Bottom Credit line inside Desktop Sidebar */}
            <div className="p-4 border-t border-slate-800 text-xs text-slate-400 font-medium bg-slate-950/50">
              <span className="text-slate-300 font-bold block">{sekolah.namaSekolah || "UPT SMPN 2 Rebang Tangkas"}</span>
              <span className="block text-[11px] text-amber-400 font-bold mt-0.5">PAILMS v2.6</span>
            </div>
          </aside>

          {/* MAIN PAGE PANEL CONTAINER */}
          <main className="flex-1 p-3 sm:p-5 md:p-7 overflow-y-auto max-w-7xl mx-auto w-full pb-24 md:pb-8 min-w-0">
            {role === "GURU" ? (
              /* GURU MAIN ROUTING SWITCHES */
              <div>
                {guruActiveTab === "dashboard" && (
                  <GuruDashboard
                    guru={guruData}
                    classes={classes}
                    attendanceRate={attendanceTotalPercent}
                    jurnals={jurnals}
                    pendingSubmissions={pendingSubmissions}
                    onNavigate={(tab, subTab) => {
                      setGuruActiveTab(tab as any);
                    }}
                    onGradeClick={handleGradeClickFromDashboard}
                    jadwalList={jadwalList}
                    onUpdateJadwalList={handleUpdateJadwalList}
                    pesanList={pesanList}
                    students={students}
                    guruCount={guruCount}
                    accountsCount={accountsCount}
                  />
                )}

                {guruActiveTab === "pesan" && (
                  <PesanGuruView
                    guru={guruData}
                    students={students}
                    classes={classes}
                    pesanList={pesanList}
                    onSendPesan={handleSendPesan}
                    onMarkAsRead={handleMarkPesanAsRead}
                    onDeletePesan={handleDeletePesan}
                    initialSelectedStudentNisn={selectedStudentForGuruChat}
                  />
                )}

                {guruActiveTab === "master" && (
                  <DataDasar
                    guru={guruData}
                    onUpdateGuru={handleUpdateGuru}
                    classes={classes}
                    onUpdateClasses={handleUpdateClasses}
                    students={students}
                    onUpdateStudents={handleUpdateStudents}
                    onEditStudent={handleSaveStudentEdit}
                    onAddStudent={handleAddStudent}
                    onBulkAddStudents={handleBulkAddStudents}
                    onToggleStudentStatus={handleToggleStudentStatus}
                    attitudes={attitudes}
                    worships={worships}
                    rekapNilai={rekapNilai}
                    sekolah={sekolah}
                    onUpdateSekolah={handleUpdateSekolah}
                    onDeleteStudent={handleDeleteStudent}
                  />
                )}

                {guruActiveTab === "perangkat" && (
                  <PerangkatAjarView
                    items={perangkatAjar}
                    onAddItem={handleAddPerangkat}
                    onEditItem={handleEditPerangkat}
                    onDeleteItem={handleDeletePerangkat}
                    babPelajaran={babPelajaran}
                    onUpdateBabPelajaran={handleUpdateBabPelajaran}
                    onNavigateToTugasLms={() => setGuruActiveTab("tugas-lms")}
                  />
                )}

                {guruActiveTab === "tugas-lms" && (
                  <TugasLmsView
                    babPelajaran={babPelajaran}
                    onUpdateBabPelajaran={handleUpdateBabPelajaran}
                    classes={classes}
                    students={students}
                    tasks={tasks}
                    submissions={submissions}
                    onGradeSubmission={handleGradeSubmission}
                    onAddTask={handleAddTask}
                    onUpdateTask={handleUpdateTask}
                    onDeleteTask={handleDeleteTask}
                    onAddSubmission={handleAddSubmission}
                    onSendMessage={(recipientId, recipientNama, kelasId, text) => {
                      const newMsg: PesanPai = {
                        id: "msg-" + Date.now(),
                        senderRole: "GURU",
                        senderId: guruData.nip,
                        senderNama: guruData.nama,
                        recipientRole: "SISWA",
                        recipientId,
                        recipientNama,
                        kelasId,
                        topikMateri: "Tanya Tugas LMS",
                        isiPesan: text,
                        waktu: new Date().toISOString(),
                        isRead: false
                      };
                      const updated = [newMsg, ...pesanList];
                      setPesanList(updated);
                      DataService.savePesan(updated);
                    }}
                    guruNama={guruData?.nama}
                    guruNip={guruData?.nip}
                    sekolahNama={sekolah?.namaSekolah}
                    onNavigateToPerangkat={() => setGuruActiveTab("perangkat")}
                  />
                )}

                {guruActiveTab === "buku-pelajaran" && (
                  <BukuPelajaranView
                    guruNama={guruData?.nama}
                    namaSekolah={sekolah?.namaSekolah}
                    role="GURU"
                  />
                )}

                {guruActiveTab === "media-ajar" && (
                  <MediaAjarView
                    guruNama={guruData?.nama}
                    namaSekolah={sekolah?.namaSekolah}
                    classes={classes}
                  />
                )}

                {guruActiveTab === "jurnal" && (
                  <JurnalGuruSiswa
                    jurnals={jurnals}
                    onAddJurnal={handleAddJurnal}
                    onUpdateJurnal={handleUpdateJurnal}
                    onDeleteJurnal={handleDeleteJurnal}
                    attitudes={attitudes}
                    onAddAttitude={handleAddAttitude}
                    onDeleteAttitude={handleDeleteAttitude}
                    students={students}
                    classes={classes}
                  />
                )}

                {guruActiveTab === "nilai" && (
                  <RekapNilai
                    rekapNilai={rekapNilai}
                    onUpdateNilai={handleUpdateNilai}
                    onBulkUpdateNilai={handleBulkUpdateNilai}
                    onDeleteNilai={handleDeleteNilai}
                    students={students}
                    classes={classes}
                    submissions={submissions}
                    onGradeSubmission={handleGradeSubmission}
                    nilaiKhusus={nilaiKhusus}
                    onUpdateNilaiKhusus={handleUpdateNilaiKhusus}
                    activeSubmissionIdToGrade={activeSubmissionIdToGrade}
                    onClearActiveSubmissionId={() => setActiveSubmissionIdToGrade("")}
                    nilaiParalelList={nilaiParalelList}
                    onUpdateNilaiParalelList={handleUpdateNilaiParalelList}
                  />
                )}

                {guruActiveTab === "wali" && (
                  <PendampinganMurid
                    guru={guruData}
                    students={students}
                    classes={classes}
                    onUpdateStudents={handleUpdateStudents}
                    onEditStudent={handleSaveStudentEdit}
                    onDeleteStudent={handleDeleteStudent}
                    sekolah={sekolah}
                  />
                )}

                {guruActiveTab === "masterku" && (
                  <Masterku
                    role="GURU"
                    guruNama={guruData?.nama}
                    namaSekolah={sekolah?.namaSekolah}
                    tahunPelajaran={sekolah?.tahunAjaran}
                  />
                )}

                {guruActiveTab === "link" && (
                  <LinkLayanan />
                )}

                {guruActiveTab === "pengaturan" && (
                  <PengaturanAkun
                    currentUser={{
                      role: "GURU",
                      identifier: guruData.nip,
                      nama: guruData.nama
                    }}
                    sekolah={sekolah}
                    guru={guruData}
                    students={students}
                    classes={classes}
                    rekapNilai={rekapNilai}
                    nilaiParalelList={nilaiParalelList}
                  />
                )}
              </div>
            ) : (
              /* SISWA MAIN ROUTING SWITCHES */
              <div>
                {activeSiswaObj ? (
                  <div>
                    {siswaActiveTab === "dashboard" && (
                      <SiswaDashboard
                        siswa={activeSiswaObj}
                        tasks={tasks}
                        submissions={submissions}
                        onNavigate={(tab) => setSiswaActiveTab(tab as any)}
                        jadwalList={jadwalList}
                        pesanList={pesanList}
                        studentsCount={students.length}
                        rombelCount={classes.length || 8}
                        kelasCount={classes.length}
                        guruCount={guruCount}
                        accountsCount={accountsCount}
                        rekapNilai={rekapNilai}
                        onUpdateRekapNilai={handleUpdateNilai}
                      />
                    )}

                    {siswaActiveTab === "pesan" && (
                      <PesanSiswaView
                        siswa={activeSiswaObj}
                        guru={guruData}
                        pesanList={pesanList}
                        onSendPesan={handleSendPesan}
                        onMarkAsRead={handleMarkPesanAsRead}
                      />
                    )}

                    {siswaActiveTab === "lms" && (
                      <LmsClassroom
                        siswa={activeSiswaObj}
                        tasks={tasks}
                        submissions={submissions}
                        onAddSubmission={handleAddSubmission}
                        babPelajaran={babPelajaran}
                        rekapNilai={rekapNilai}
                        onUpdateRekapNilai={handleUpdateNilai}
                        onUpdateBabPelajaran={handleUpdateBabPelajaran}
                      />
                    )}

                    {siswaActiveTab === "buku-pelajaran" && (
                      <BukuPelajaranView
                        guruNama={guruData?.nama}
                        namaSekolah={sekolah?.namaSekolah}
                        role="SISWA"
                      />
                    )}

                    {siswaActiveTab === "media-ajar" && (
                      <SiswaMediaAjarView
                        siswa={activeSiswaObj}
                        schoolName={sekolah?.namaSekolah}
                        rekapNilai={rekapNilai}
                        onUpdateRekapNilai={handleUpdateNilai}
                      />
                    )}

                    {siswaActiveTab === "ibadah" && (
                      <IbadahMandiri
                        siswa={activeSiswaObj}
                        worships={worships}
                        onAddWorship={handleAddWorship}
                      />
                    )}

                    {siswaActiveTab === "nilai" && (
                      <BukuNilaiSiswa
                        siswa={activeSiswaObj}
                        tasks={tasks}
                        submissions={submissions}
                        rekapNilai={rekapNilai}
                        nilaiKhusus={nilaiKhusus}
                        nilaiParalelList={nilaiParalelList}
                        classes={classes}
                      />
                    )}

                    {siswaActiveTab === "masterku" && (
                      <Masterku
                        role="SISWA"
                        guruNama={guruData?.nama}
                        namaSekolah={sekolah?.namaSekolah}
                        tahunPelajaran={sekolah?.tahunAjaran}
                      />
                    )}

                    {siswaActiveTab === "akun" && (
                      <AkunSiswaView
                        siswa={activeSiswaObj}
                        sekolah={sekolah}
                        classes={classes}
                        onUpdateSiswa={handleUpdateSingleSiswa}
                        onNavigateToPesan={() => setSiswaActiveTab("pesan")}
                        onNavigateToDashboard={() => setSiswaActiveTab("dashboard")}
                      />
                    )}
                  </div>
                ) : (
                  <div className="p-8 bg-red-50 text-red-800 text-xs rounded-xl font-bold border border-red-100">
                    Siswa tidak ditemukan. Harap keluar dan masuk kembali menggunakan NISN yang valid.
                  </div>
                )}
              </div>
            )}
          </main>

          {/* MOBILE BOTTOM NAVIGATION BAR */}
          {role !== "GUEST" && (
            <nav
              id="mobile-bottom-nav"
              className="fixed bottom-0 left-0 right-0 z-30 bg-slate-950/95 backdrop-blur-md border-t border-slate-800/90 px-1 py-1 flex items-center justify-around md:hidden shadow-2xl safe-area-bottom"
            >
              {role === "GURU" ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setGuruActiveTab("dashboard");
                      setIsMobileMenuOpen(false);
                    }}
                    className={`flex-1 py-1 px-0.5 flex flex-col items-center justify-center min-h-[46px] rounded-xl transition cursor-pointer ${
                      guruActiveTab === "dashboard"
                        ? "text-amber-400 font-black bg-emerald-950/60 border-t-2 border-amber-400"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    <span className="text-[10px] tracking-tight mt-0.5">Dasbor</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setGuruActiveTab("tugas-lms");
                      setIsMobileMenuOpen(false);
                    }}
                    className={`flex-1 py-1 px-0.5 flex flex-col items-center justify-center min-h-[46px] rounded-xl transition cursor-pointer ${
                      guruActiveTab === "tugas-lms"
                        ? "text-amber-400 font-black bg-emerald-950/60 border-t-2 border-amber-400"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <GraduationCap className="w-4 h-4 text-emerald-400" />
                    <span className="text-[10px] tracking-tight mt-0.5">Tugas LMS</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setGuruActiveTab("perangkat");
                      setIsMobileMenuOpen(false);
                    }}
                    className={`flex-1 py-1 px-0.5 flex flex-col items-center justify-center min-h-[46px] rounded-xl transition cursor-pointer ${
                      guruActiveTab === "perangkat"
                        ? "text-amber-400 font-black bg-emerald-950/60 border-t-2 border-amber-400"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    <span className="text-[10px] tracking-tight mt-0.5">Perangkat</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setGuruActiveTab("pesan");
                      setIsMobileMenuOpen(false);
                    }}
                    className={`flex-1 py-1 px-0.5 flex flex-col items-center justify-center min-h-[46px] rounded-xl transition cursor-pointer relative ${
                      guruActiveTab === "pesan"
                        ? "text-amber-400 font-black bg-emerald-950/60 border-t-2 border-amber-400"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <div className="relative">
                      <MessageSquare className="w-4 h-4" />
                      {unreadGuruPesanCount > 0 && (
                        <span className="absolute -top-1.5 -right-2.5 bg-amber-400 text-slate-950 font-black text-[8px] w-3.5 h-3.5 rounded-full flex items-center justify-center">
                          {unreadGuruPesanCount}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] tracking-tight mt-0.5">Pesan</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setGuruActiveTab("nilai");
                      setIsMobileMenuOpen(false);
                    }}
                    className={`flex-1 py-1 px-0.5 flex flex-col items-center justify-center min-h-[46px] rounded-xl transition cursor-pointer ${
                      guruActiveTab === "nilai"
                        ? "text-amber-400 font-black bg-emerald-950/60 border-t-2 border-amber-400"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <Award className="w-4 h-4" />
                    <span className="text-[10px] tracking-tight mt-0.5">Nilai</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsMobileMenuOpen(true)}
                    className={`flex-1 py-1 px-0.5 flex flex-col items-center justify-center min-h-[46px] rounded-xl transition cursor-pointer ${
                      isMobileMenuOpen || ["buku-pelajaran", "media-ajar", "jurnal", "wali", "masterku", "link", "pengaturan"].includes(guruActiveTab)
                        ? "text-amber-400 font-black bg-emerald-950/60 border-t-2 border-amber-400"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <Menu className="w-4 h-4" />
                    <span className="text-[10px] tracking-tight mt-0.5">Menu</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setSiswaActiveTab("dashboard");
                      setIsMobileMenuOpen(false);
                    }}
                    className={`flex-1 py-1 px-0.5 flex flex-col items-center justify-center min-h-[46px] rounded-xl transition cursor-pointer ${
                      siswaActiveTab === "dashboard"
                        ? "text-amber-400 font-black bg-emerald-950/60 border-t-2 border-amber-400"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    <span className="text-[10px] tracking-tight mt-0.5">Beranda</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSiswaActiveTab("media-ajar");
                      setIsMobileMenuOpen(false);
                    }}
                    className={`flex-1 py-1 px-0.5 flex flex-col items-center justify-center min-h-[46px] rounded-xl transition cursor-pointer relative ${
                      siswaActiveTab === "media-ajar"
                        ? "text-amber-400 font-black bg-emerald-950/60 border-t-2 border-amber-400"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <div className="relative">
                      <MonitorPlay className="w-4 h-4 text-emerald-400" />
                      {pendingSiswaMediaCount > 0 && (
                        <span className="absolute -top-1.5 -right-2.5 bg-amber-400 text-slate-950 font-black text-[8px] w-3.5 h-3.5 rounded-full flex items-center justify-center">
                          {pendingSiswaMediaCount}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] tracking-tight mt-0.5">Media Ajar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSiswaActiveTab("lms");
                      setIsMobileMenuOpen(false);
                    }}
                    className={`flex-1 py-1 px-0.5 flex flex-col items-center justify-center min-h-[46px] rounded-xl transition cursor-pointer ${
                      siswaActiveTab === "lms"
                        ? "text-amber-400 font-black bg-emerald-950/60 border-t-2 border-amber-400"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    <span className="text-[10px] tracking-tight mt-0.5">LMS PAI</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSiswaActiveTab("pesan");
                      setIsMobileMenuOpen(false);
                    }}
                    className={`flex-1 py-1 px-0.5 flex flex-col items-center justify-center min-h-[46px] rounded-xl transition cursor-pointer relative ${
                      siswaActiveTab === "pesan"
                        ? "text-amber-400 font-black bg-emerald-950/60 border-t-2 border-amber-400"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <div className="relative">
                      <MessageSquare className="w-4 h-4" />
                      {unreadSiswaPesanCount > 0 && (
                        <span className="absolute -top-1.5 -right-2.5 bg-amber-400 text-slate-950 font-black text-[8px] w-3.5 h-3.5 rounded-full flex items-center justify-center">
                          {unreadSiswaPesanCount}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] tracking-tight mt-0.5">Pesan</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSiswaActiveTab("nilai");
                      setIsMobileMenuOpen(false);
                    }}
                    className={`flex-1 py-1 px-0.5 flex flex-col items-center justify-center min-h-[46px] rounded-xl transition cursor-pointer ${
                      siswaActiveTab === "nilai"
                        ? "text-amber-400 font-black bg-emerald-950/60 border-t-2 border-amber-400"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <Award className="w-4 h-4" />
                    <span className="text-[10px] tracking-tight mt-0.5">Nilai</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsMobileMenuOpen(true)}
                    className={`flex-1 py-1 px-0.5 flex flex-col items-center justify-center min-h-[46px] rounded-xl transition cursor-pointer ${
                      isMobileMenuOpen || ["buku-pelajaran", "ibadah", "masterku", "akun"].includes(siswaActiveTab)
                        ? "text-amber-400 font-black bg-emerald-950/60 border-t-2 border-amber-400"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <Menu className="w-4 h-4" />
                    <span className="text-[10px] tracking-tight mt-0.5">Menu</span>
                  </button>
                </>
              )}
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
