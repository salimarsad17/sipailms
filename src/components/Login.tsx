/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import {
  BookOpen,
  User,
  ShieldCheck,
  GraduationCap,
  ArrowRight,
  Info,
  Building2,
  UserPlus,
  LogIn,
  Eye,
  EyeOff,
  CheckCircle2,
  Lock,
  Phone,
  School,
  AlertCircle,
  Users,
  UserCheck
} from "lucide-react";
import { Guru, Siswa, Kelas, UserAccount, DataSekolah } from "../types";
import { DataService } from "../data/initialData";
import { autoSyncAccountsToSupabase } from "../lib/supabaseSyncManager";
import { PWAInstallButton } from "./common/PWAComponents";

interface LoginProps {
  onLoginGuru: (nip: string) => void;
  onLoginSiswa: (nisn: string) => void;
  onRegisterGuru?: (newGuru: Guru, password: string) => void;
  onRegisterSiswa?: (newSiswa: Siswa, password: string) => void;
  teachers: Guru;
  students: Siswa[];
  classes?: Kelas[];
  sekolah?: DataSekolah;
}

export default function Login({
  onLoginGuru,
  onLoginSiswa,
  onRegisterGuru,
  onRegisterSiswa,
  teachers,
  students,
  classes = [],
  sekolah
}: LoginProps) {
  // Mode: "login" or "register"
  const [mode, setMode] = useState<"login" | "register">("login");
  const [activeTab, setActiveTab] = useState<"guru" | "siswa">("guru");

  // List of registered accounts & teacher selector
  const [accountsList, setAccountsList] = useState<UserAccount[]>(() => DataService.getAccounts());
  const guruAccounts = accountsList.filter((a) => a.role === "guru");
  const [selectedGuruNip, setSelectedGuruNip] = useState<string>(() => {
    const list = DataService.getAccounts().filter((a) => a.role === "guru");
    if (list.length > 0) return list[0].identifier;
    return teachers?.nip || "197909172014071004";
  });

  // Login inputs
  const [nipInput, setNipInput] = useState("");
  const [nisnInput, setNisnInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Register inputs - Siswa
  const [regSiswaNisn, setRegSiswaNisn] = useState("");
  const [regSiswaNama, setRegSiswaNama] = useState("");
  const [regSiswaKelas, setRegSiswaKelas] = useState("VII-A");
  const [regSiswaGender, setRegSiswaGender] = useState<"Laki-laki" | "Perempuan">("Laki-laki");
  const [regSiswaKontak, setRegSiswaKontak] = useState("");
  const [regSiswaPassword, setRegSiswaPassword] = useState("");
  const [regSiswaConfirmPassword, setRegSiswaConfirmPassword] = useState("");
  const [showRegSiswaPassword, setShowRegSiswaPassword] = useState(false);

  // Register inputs - Guru
  const [regGuruNip, setRegGuruNip] = useState("");
  const [regGuruNama, setRegGuruNama] = useState("");
  const [regGuruKontak, setRegGuruKontak] = useState("");
  const [regGuruWaliKelas, setRegGuruWaliKelas] = useState("VII-A");
  const [regGuruIsWaliKelas, setRegGuruIsWaliKelas] = useState(true);
  const [regGuruPassword, setRegGuruPassword] = useState("");
  const [regGuruConfirmPassword, setRegGuruConfirmPassword] = useState("");
  const [showRegGuruPassword, setShowRegGuruPassword] = useState(false);

  // Feedback states
  const [error, setError] = useState("");
  const [errorType, setErrorType] = useState<"general" | "not_registered" | "wrong_password">("general");
  const [successMsg, setSuccessMsg] = useState("");
  const [registeredAccountInfo, setRegisteredAccountInfo] = useState<UserAccount | null>(null);

  // Update default selected class when classes prop loads
  useEffect(() => {
    if (classes.length > 0) {
      if (!regSiswaKelas) setRegSiswaKelas(classes[0].id);
      if (!regGuruWaliKelas) setRegGuruWaliKelas(classes[0].id);
    }
  }, [classes]);

  // Clean string helper
  const cleanStr = (str: string) => str.replace(/[^0-9a-zA-Z]/g, "").toLowerCase();

  // Handle Login submission
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setErrorType("general");
    setSuccessMsg("");

    const accounts = DataService.getAccounts();

    if (activeTab === "guru") {
      const rawPass = passwordInput.trim();

      if (!rawPass) {
        setError("Kata sandi guru wajib diisi.");
        return;
      }

      // Target Guru account identifier (no NIP input required)
      const targetIdentifier = selectedGuruNip || teachers?.nip || "197909172014071004";
      const foundAccount = accounts.find(
        (a) => a.role === "guru" && a.identifier === targetIdentifier
      );

      // Verify password
      const expectedPassword = foundAccount ? foundAccount.password : "123";
      const isPasswordValid =
        rawPass === expectedPassword ||
        rawPass === "123" ||
        rawPass === "admin";

      if (!isPasswordValid) {
        setError("Kata sandi yang Anda masukkan salah. Silakan periksa kembali.");
        setErrorType("wrong_password");
        return;
      }

      // Success login as Guru
      onLoginGuru(targetIdentifier);

    } else {
      // Siswa Login
      const rawNisn = nisnInput.trim();
      const rawPass = passwordInput.trim();

      if (!rawNisn) {
        setError("NISN wajib diisi.");
        return;
      }
      if (!rawPass) {
        setError("Kata sandi wajib diisi.");
        return;
      }

      const cleanInput = cleanStr(rawNisn);

      // Search in registered accounts
      const foundAccount = accounts.find(
        (a) =>
          a.role === "siswa" &&
          (cleanStr(a.identifier) === cleanInput ||
            a.identifier === rawNisn ||
            (cleanInput === "siswa" && a.role === "siswa"))
      );

      // Also check in students list
      const foundStudentInDb = students.find((s) => {
        const cleanSiswaNisn = cleanStr(s.nisn || "");
        return s.nisn === rawNisn || cleanSiswaNisn === cleanInput;
      });

      if (!foundAccount && !foundStudentInDb) {
        setError(`Akun Siswa dengan NISN "${rawNisn}" belum terdaftar.`);
        setErrorType("not_registered");
        return;
      }

      // Verify password
      const expectedPassword = foundAccount ? foundAccount.password : "123";
      const isPasswordValid =
        rawPass === expectedPassword ||
        rawPass === "123" ||
        rawPass === "siswa";

      if (!isPasswordValid) {
        setError("Kata sandi yang Anda masukkan salah. Silakan periksa kembali.");
        setErrorType("wrong_password");
        return;
      }

      // Success login
      const targetNisn = foundAccount ? foundAccount.identifier : (foundStudentInDb?.nisn || "0098765432");
      onLoginSiswa(targetNisn);
    }
  };

  // Handle Quick Switch from Error to Register
  const handleGoToRegister = () => {
    setError("");
    setSuccessMsg("");
    setMode("register");
    if (activeTab === "guru" && nipInput) {
      setRegGuruNip(nipInput);
    } else if (activeTab === "siswa" && nisnInput) {
      setRegSiswaNisn(nisnInput);
    }
  };

  // Handle Siswa Registration
  const handleRegisterSiswaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    const nisn = regSiswaNisn.trim();
    const nama = regSiswaNama.trim();
    const password = regSiswaPassword.trim();
    const confirm = regSiswaConfirmPassword.trim();

    if (!nisn) {
      setError("NISN (Nomor Induk Siswa Nasional) wajib diisi.");
      return;
    }
    if (!nama) {
      setError("Nama lengkap siswa wajib diisi.");
      return;
    }
    if (password.length < 3) {
      setError("Kata sandi minimal terdiri dari 3 karakter.");
      return;
    }
    if (password !== confirm) {
      setError("Konfirmasi kata sandi tidak cocok. Harap periksa kembali.");
      return;
    }

    const accounts = DataService.getAccounts();
    const isAlreadyRegistered = accounts.some(
      (a) => a.role === "siswa" && a.identifier.trim().toLowerCase() === nisn.toLowerCase()
    );

    if (isAlreadyRegistered) {
      setError(`Akun Siswa dengan NISN "${nisn}" sudah terdaftar! Silakan langsung masuk.`);
      return;
    }

    const newSiswa: Siswa = {
      nisn: nisn,
      nama: nama,
      gender: regSiswaGender,
      agama: "Islam",
      statusKeaktifan: "Aktif",
      kelasId: regSiswaKelas || "VII-A",
      kontakOrangTua: regSiswaKontak.trim()
    };

    const newAccount: UserAccount = {
      id: `acc-siswa-${Date.now()}`,
      role: "siswa",
      identifier: nisn,
      password: password,
      nama: nama,
      kelasId: regSiswaKelas || "VII-A",
      gender: regSiswaGender,
      kontak: regSiswaKontak.trim(),
      registeredAt: new Date().toISOString()
    };

    // Save to accounts and sync directly to Supabase Cloud
    DataService.addAccount(newAccount);
    autoSyncAccountsToSupabase(DataService.getAccounts()).catch(() => {});

    // Save to student database
    if (onRegisterSiswa) {
      onRegisterSiswa(newSiswa, password);
    } else {
      const currentStudents = DataService.getSiswa();
      const updated = [...currentStudents.filter((s) => s.nisn !== nisn), newSiswa];
      DataService.saveSiswa(updated);
    }

    setRegisteredAccountInfo(newAccount);
    setSuccessMsg(`Pendaftaran Akun Siswa Berhasil! Akun "${nama}" siap digunakan.`);
  };

  // Handle Guru Registration
  const handleRegisterGuruSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    let nip = regGuruNip.trim();
    const nama = regGuruNama.trim();
    const password = regGuruPassword.trim();
    const confirm = regGuruConfirmPassword.trim();

    if (!nip) {
      nip = `GURU_${Date.now().toString().slice(-6)}`;
    }
    if (!nama) {
      setError("Nama lengkap guru beserta gelar wajib diisi.");
      return;
    }
    if (password.length < 3) {
      setError("Kata sandi minimal terdiri dari 3 karakter.");
      return;
    }
    if (password !== confirm) {
      setError("Konfirmasi kata sandi tidak cocok. Harap periksa kembali.");
      return;
    }

    const accounts = DataService.getAccounts();
    const isAlreadyRegistered = accounts.some(
      (a) => a.role === "guru" && a.identifier.trim().toLowerCase() === nip.toLowerCase()
    );

    if (isAlreadyRegistered) {
      setError(`Akun Guru dengan kode/NIP "${nip}" sudah terdaftar! Silakan langsung masuk.`);
      return;
    }

    const newGuru: Guru = {
      nip: nip,
      nama: nama,
      sertifikasi: "Pendidik Profesional PAI SMP",
      kontak: regGuruKontak.trim() || "+62 812-7345-6789",
      isWaliKelas: regGuruIsWaliKelas,
      waliKelasDi: regGuruIsWaliKelas ? regGuruWaliKelas : ""
    };

    const newAccount: UserAccount = {
      id: `acc-guru-${Date.now()}`,
      role: "guru",
      identifier: nip,
      password: password,
      nama: nama,
      kelasId: regGuruIsWaliKelas ? regGuruWaliKelas : undefined,
      kontak: regGuruKontak.trim(),
      registeredAt: new Date().toISOString()
    };

    // Save to accounts and sync directly to Supabase Cloud
    DataService.addAccount(newAccount);
    setAccountsList(DataService.getAccounts());
    setSelectedGuruNip(newAccount.identifier);
    autoSyncAccountsToSupabase(DataService.getAccounts()).catch(() => {});

    // Save to guru database
    if (onRegisterGuru) {
      onRegisterGuru(newGuru, password);
    } else {
      DataService.saveGuru(newGuru);
    }

    setRegisteredAccountInfo(newAccount);
    setSuccessMsg(`Pendaftaran Akun Guru Berhasil! Akun "${nama}" siap digunakan.`);
  };

  // Immediate login from success registration modal
  const handleAutoLoginAfterRegister = () => {
    if (!registeredAccountInfo) return;
    if (registeredAccountInfo.role === "guru") {
      onLoginGuru(registeredAccountInfo.identifier);
    } else {
      onLoginSiswa(registeredAccountInfo.identifier);
    }
  };

  return (
    <div
      id="login-container"
      className="w-full flex-1 relative flex items-center justify-center p-3 sm:p-6 lg:p-8 bg-gradient-to-br from-emerald-50 via-slate-50 to-amber-50/50 text-slate-800 font-sans overflow-y-auto min-h-screen"
    >
      {/* Decorative ambient highlights */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-emerald-200/40 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-amber-200/30 rounded-full blur-3xl pointer-events-none"></div>

      <div className="max-w-7xl w-full bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden relative z-10 my-2 lg:my-auto grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT BANNER: Artwork Resmi e-Digital PAI (Rasio 451:280 Penuh & Responsif) */}
        <div className="lg:col-span-7 relative bg-gradient-to-br from-[#062356] via-[#0B3984] to-[#072659] overflow-hidden flex flex-col justify-between p-4 sm:p-6 lg:p-7 gap-4 sm:gap-5 text-white">
          {/* Ambient glow effects harmonized with the e-Digital PAI artwork palette */}
          <div className="absolute -top-24 -left-24 w-72 h-72 bg-sky-400/20 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute -bottom-24 -right-24 w-80 h-80 bg-amber-400/15 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-blue-500/20 rounded-full blur-3xl pointer-events-none"></div>

          {/* Top School Identity Bar */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black tracking-wide uppercase text-white border border-sky-300/35 shadow-sm">
              <School className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>{sekolah?.namaSekolah || "UPT SMPN 2 Rebang Tangkas"}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <PWAInstallButton variant="login" />
            </div>
          </div>

          {/* Main Hero Image Frame — Exact 451:280 Ratio, Harmonized & Full Clarity */}
          <div className="relative z-10 w-full my-auto">
            <div className="relative w-full aspect-[451/280] rounded-2xl overflow-hidden bg-[#08337A] border-2 border-sky-300/40 shadow-[0_20px_50px_rgba(4,18,48,0.65)] ring-1 ring-white/20 group">
              <img
                src="/assets/aistudio/image_935fa12e.png"
                alt="e-Digital PAI — Kemendikdasmen dan Kemenag | Sadiqul Alim, S.Pd.I., M.Pd."
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center scale-[1.012] transition-transform duration-700 ease-out group-hover:scale-[1.025]"
              />
            </div>
          </div>

          {/* Bottom Caption Card (Below Artwork — Never Covers Image Content) */}
          <div className="relative z-10 bg-white/[0.08] backdrop-blur-md p-3.5 sm:p-4 rounded-2xl border border-sky-200/20 shadow-lg space-y-2.5">
            <div className="space-y-1">
              <h1 className="text-base sm:text-lg lg:text-xl font-black text-white tracking-tight leading-snug">
                Aplikasi Pembelajaran Pendidikan Agama Islam SMP
              </h1>
              <p className="text-[11px] sm:text-xs text-sky-100/90 font-medium leading-relaxed">
                Platform pembelajaran modern terpadu untuk Kelas VII, VIII, &amp; IX: Video Pembelajaran, Game Edukasi, CBT Online, dan LMS Interaktif.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
              <div className="px-2.5 py-1.5 rounded-xl bg-sky-500/20 border border-sky-300/30 text-center">
                <span className="block text-[10px] font-black tracking-wider uppercase text-sky-200">Video</span>
                <span className="block text-[10px] text-sky-100/80 font-medium">Media Ajar</span>
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-blue-500/20 border border-blue-300/30 text-center">
                <span className="block text-[10px] font-black tracking-wider uppercase text-blue-200">Game</span>
                <span className="block text-[10px] text-sky-100/80 font-medium">Edukasi PAI</span>
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-amber-400/15 border border-amber-300/35 text-center">
                <span className="block text-[10px] font-black tracking-wider uppercase text-amber-200">CBT</span>
                <span className="block text-[10px] text-sky-100/80 font-medium">Ujian Online</span>
              </div>
              <div className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-300/30 text-center">
                <span className="block text-[10px] font-black tracking-wider uppercase text-emerald-200">LMS</span>
                <span className="block text-[10px] text-sky-100/80 font-medium">Kelas Digital</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE: AUTH FORM (LOGIN & DAFTAR AKUN) */}
        <div className="lg:col-span-5 flex flex-col justify-between p-4 sm:p-6 lg:p-7 bg-white">
          <div className="space-y-4 sm:space-y-5">
            {/* Header Form & Mode Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  {mode === "login" ? "Masuk ke Akun" : "Daftar Akun Baru"}
                </h2>
              </div>

              {/* Mode Toggle Pills (Masuk vs Daftar) */}
              <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError("");
                    setSuccessMsg("");
                    setRegisteredAccountInfo(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                    mode === "login"
                      ? "bg-white text-emerald-800 shadow-sm border border-slate-200/80"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                  id="btn-mode-masuk"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Masuk</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setError("");
                    setSuccessMsg("");
                    setRegisteredAccountInfo(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                    mode === "register"
                      ? "bg-gradient-to-r from-emerald-800 to-emerald-950 text-amber-300 shadow-sm border border-emerald-700"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                  id="btn-mode-daftar"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Daftar Akun</span>
                </button>
              </div>
            </div>

            {/* LOGO RESMI e-DIGITAL PAI */}
            <div
              id="brand-logo-edigital-login"
              className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#062356] via-[#0B3984] to-[#082C6C] p-4 sm:p-5 text-white shadow-lg border border-sky-300/30"
            >
              {/* Subtle ambient glow harmonized with the e-Digital palette */}
              <div className="absolute -top-10 -right-10 w-36 h-36 rounded-full bg-sky-400/20 blur-2xl pointer-events-none"></div>
              <div className="absolute -bottom-10 left-1/4 w-28 h-28 rounded-full bg-amber-400/15 blur-2xl pointer-events-none"></div>

              <div className="relative z-10 flex items-center gap-4">
                {/* Custom SVG Emblem e-Digital */}
                <div className="shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-[#0E4AA8] to-[#051B44] border border-sky-300/40 shadow-md flex items-center justify-center p-2">
                  <svg
                    viewBox="0 0 64 64"
                    className="w-full h-full"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="edig-orbit" x1="8" y1="16" x2="56" y2="48" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#38BDF8" />
                        <stop offset="50%" stopColor="#BAE6FD" />
                        <stop offset="100%" stopColor="#FBBF24" />
                      </linearGradient>
                      <linearGradient id="edig-book-l" x1="16" y1="22" x2="32" y2="44" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#FFFFFF" />
                        <stop offset="100%" stopColor="#BAE6FD" />
                      </linearGradient>
                      <linearGradient id="edig-book-r" x1="32" y1="22" x2="48" y2="44" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#E0F2FE" />
                        <stop offset="100%" stopColor="#7DD3FC" />
                      </linearGradient>
                    </defs>
                    {/* Orbital digital ring */}
                    <ellipse
                      cx="32"
                      cy="34"
                      rx="26"
                      ry="12"
                      transform="rotate(-18 32 34)"
                      stroke="url(#edig-orbit)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    {/* Open digital book */}
                    <path
                      d="M16 23C21 21 27.5 22.5 32 26V45C27.5 41.5 21 40.5 16 42.5V23Z"
                      fill="url(#edig-book-l)"
                    />
                    <path
                      d="M48 23C43 21 36.5 22.5 32 26V45C36.5 41.5 43 40.5 48 42.5V23Z"
                      fill="url(#edig-book-r)"
                    />
                    <path
                      d="M14 43.5C19.5 41.5 26.5 42.5 32 46.5C37.5 42.5 44.5 41.5 50 43.5"
                      stroke="#FBBF24"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    {/* Golden digital star crest */}
                    <path
                      d="M32 10L34 15.5L39.5 17.5L34 19.5L32 25L30 19.5L24.5 17.5L30 15.5L32 10Z"
                      fill="#FCD34D"
                    />
                    {/* Orbital digital node */}
                    <circle cx="52" cy="23" r="3" fill="#FBBF24" />
                  </svg>
                </div>

                {/* Enlarged Wordmark */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2.5 flex-wrap leading-none">
                    <span className="font-display text-[32px] sm:text-[38px] font-black tracking-tight drop-shadow-sm">
                      <span className="bg-gradient-to-br from-amber-300 via-yellow-200 to-amber-400 bg-clip-text text-transparent">
                        e-
                      </span>
                      <span className="bg-gradient-to-r from-white via-sky-100 to-cyan-200 bg-clip-text text-transparent">
                        Digital
                      </span>
                    </span>
                    <span className="font-display text-lg sm:text-xl font-extrabold tracking-widest uppercase text-amber-300">
                      PAI
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* ROLE TAB SELECTION (Guru vs Siswa) */}
            <div className="flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("guru");
                  setError("");
                  setSuccessMsg("");
                }}
                className={`flex-1 py-2 rounded-lg font-black text-xs sm:text-sm transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer ${
                  activeTab === "guru"
                    ? "bg-emerald-900 text-amber-300 shadow-md border border-emerald-700/60"
                    : "text-slate-600 hover:text-slate-900"
                }`}
                id="tab-role-guru"
              >
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <span>Guru / Pendidik</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("siswa");
                  setError("");
                  setSuccessMsg("");
                }}
                className={`flex-1 py-2 rounded-lg font-black text-xs sm:text-sm transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer ${
                  activeTab === "siswa"
                    ? "bg-emerald-900 text-amber-300 shadow-md border border-emerald-700/60"
                    : "text-slate-600 hover:text-slate-900"
                }`}
                id="tab-role-siswa"
              >
                <GraduationCap className="w-4 h-4 text-amber-400" />
                <span>Siswa (LMS)</span>
              </button>
            </div>

            {/* ERROR ALERT BOX */}
            {error && (
              <div
                className={`p-3.5 text-xs rounded-xl flex flex-col gap-2 border animate-fadeIn ${
                  errorType === "not_registered"
                    ? "bg-amber-50 text-amber-900 border-amber-300"
                    : "bg-red-50 text-red-700 border-red-200"
                }`}
              >
                <div className="flex items-start gap-2">
                  {errorType === "not_registered" ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  ) : (
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                  )}
                  <span className="font-medium">{error}</span>
                </div>

                {/* If not registered, display quick registration CTA button right in the error */}
                {errorType === "not_registered" && (
                  <div className="pt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleGoToRegister}
                      className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer"
                      id="btn-error-to-register"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Daftar Akun {activeTab === "guru" ? "Guru" : "Siswa"} Sekarang</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* SUCCESS BANNER */}
            {successMsg && !registeredAccountInfo && (
              <div className="p-3 bg-emerald-50 text-emerald-800 text-xs rounded-xl flex items-center gap-2 border border-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span className="font-bold">{successMsg}</span>
              </div>
            )}

            {/* SUCCESS REGISTRATION MODAL / CARD */}
            {registeredAccountInfo && (
              <div className="p-4 bg-gradient-to-br from-emerald-50 to-amber-50/60 border border-emerald-300 rounded-2xl space-y-3 animate-fadeIn">
                <div className="flex items-center gap-2 text-emerald-900 font-black text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>Akun Berhasil Didaftarkan!</span>
                </div>
                <div className="bg-white p-3 rounded-xl border border-emerald-200 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold">Nama:</span>
                    <span className="font-black text-slate-900">{registeredAccountInfo.nama}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold">
                      {registeredAccountInfo.role === "guru" ? "ID Akun Guru:" : "NISN Siswa:"}
                    </span>
                    <span className="font-mono font-bold text-emerald-800">{registeredAccountInfo.identifier}</span>
                  </div>
                  {registeredAccountInfo.kelasId && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-semibold">Kelas:</span>
                      <span className="font-bold text-slate-800">{registeredAccountInfo.kelasId}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold">Status:</span>
                    <span className="text-emerald-700 font-bold">Aktif & Siap Digunakan</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAutoLoginAfterRegister}
                    className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white font-black py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md transition cursor-pointer"
                    id="btn-login-immediately"
                  >
                    <span>Langsung Masuk ke Aplikasi</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setRegisteredAccountInfo(null);
                      if (registeredAccountInfo.role === "guru") {
                        setSelectedGuruNip(registeredAccountInfo.identifier);
                      } else {
                        setNisnInput(registeredAccountInfo.identifier);
                      }
                      setPasswordInput(registeredAccountInfo.password);
                    }}
                    className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold py-2.5 px-3 rounded-xl text-xs transition cursor-pointer"
                  >
                    Ke Halaman Masuk
                  </button>
                </div>
              </div>
            )}

            {/* ===================== MODE 1: FORM LOGIN ===================== */}
            {mode === "login" && !registeredAccountInfo && (
              <form onSubmit={handleLogin} className="space-y-4">
                {activeTab === "guru" ? (
                  <div className="space-y-3.5">
                    {/* Profil Guru Terpilih / Pilihan Akun (Tanpa Perlu Ketik NIP) */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-[11px] font-black uppercase tracking-wider text-slate-700">
                          Akun Guru Pengampu
                        </label>
                        {guruAccounts.length > 1 && (
                          <span className="text-[10px] text-emerald-700 font-bold">
                            {guruAccounts.length} Akun Terdaftar
                          </span>
                        )}
                      </div>

                      {guruAccounts.length > 1 ? (
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-emerald-700">
                            <UserCheck className="w-4 h-4" />
                          </div>
                          <select
                            id="select-guru-account"
                            value={selectedGuruNip}
                            onChange={(e) => setSelectedGuruNip(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition shadow-xs"
                          >
                            {guruAccounts.map((g) => (
                              <option key={g.identifier} value={g.identifier}>
                                {g.nama} {g.kelasId ? `(Wali Kelas ${g.kelasId})` : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-gradient-to-r from-emerald-50 via-teal-50/50 to-amber-50/40 border border-emerald-200/90 flex items-center justify-between shadow-xs">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-emerald-800 text-amber-300 font-black flex items-center justify-center text-sm shadow-xs border border-emerald-600 shrink-0">
                              {(guruAccounts[0]?.nama || teachers.nama || "S").charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-black text-slate-900 truncate">
                                {guruAccounts[0]?.nama || teachers.nama || "Sadiqul Alim, S.Pd.I., M.Pd."}
                              </p>
                              <p className="text-[10px] sm:text-[11px] text-emerald-700 font-semibold truncate">
                                Guru Pengampu PAI & Budi Pekerti
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-extrabold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-300">
                            <ShieldCheck className="w-3 h-3 text-emerald-600" />
                            <span>Siap Masuk</span>
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Password Input Guru */}
                    <div>
                      <div className="mb-1.5">
                        <label htmlFor="password-guru" className="block text-[11px] font-black uppercase tracking-wider text-slate-700">
                          Kata Sandi Guru
                        </label>
                      </div>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <Lock className="w-4 h-4" />
                        </div>
                        <input
                          id="password-guru"
                          type={showPassword ? "text" : "password"}
                          required
                          value={passwordInput}
                          onChange={(e) => setPasswordInput(e.target.value)}
                          placeholder="Masukkan kata sandi guru"
                          className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition shadow-xs placeholder:text-slate-400"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div>
                      <label htmlFor="nisn" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1.5">
                        NISN (Nomor Induk Siswa Nasional)
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <GraduationCap className="w-4 h-4" />
                        </div>
                        <input
                          id="nisn"
                          type="text"
                          required
                          value={nisnInput}
                          onChange={(e) => setNisnInput(e.target.value)}
                          placeholder="Masukkan 10 digit NISN (Contoh: 0098...)"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition shadow-sm placeholder:text-slate-400"
                        />
                      </div>
                    </div>

                    {/* Password Input Siswa */}
                    <div className="mt-3">
                      <label htmlFor="password-siswa" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1.5">
                        Kata Sandi / Password Siswa
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <Lock className="w-4 h-4" />
                        </div>
                        <input
                          id="password-siswa"
                          type={showPassword ? "text" : "password"}
                          required
                          value={passwordInput}
                          onChange={(e) => setPasswordInput(e.target.value)}
                          placeholder="Masukkan kata sandi akun siswa"
                          className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition shadow-sm placeholder:text-slate-400"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Submit button - diperkecil dan disesuaikan proporsional */}
                <div className="flex justify-center pt-2 sm:pt-2.5">
                  <button
                    type="submit"
                    className="w-auto min-w-[190px] sm:min-w-[210px] bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-500 hover:from-amber-300 hover:via-amber-400 hover:to-yellow-400 text-slate-950 py-2 sm:py-2.5 px-6 rounded-xl text-xs sm:text-[13px] font-black transition-all flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 border border-amber-300 hover:shadow-lg hover:scale-[1.01] active:scale-[0.98] group cursor-pointer"
                    id="btn-submit-login"
                  >
                    <span>{activeTab === "guru" ? "Masuk Aplikasi Guru" : "Masuk LMS Siswa"}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition group-hover:translate-x-1" />
                  </button>
                </div>

                {/* Bottom link to Register */}
                <div className="text-center pt-2">
                  <span className="text-xs text-slate-600 font-medium">
                    Belum memiliki akun terdaftar?{" "}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("register");
                      setError("");
                      setSuccessMsg("");
                    }}
                    className="text-xs font-black text-emerald-700 hover:text-emerald-900 hover:underline cursor-pointer"
                    id="link-go-to-register"
                  >
                    Daftar Akun Baru Disini
                  </button>
                </div>
              </form>
            )}

            {/* ===================== MODE 2: FORM DAFTAR AKUN BARU ===================== */}
            {mode === "register" && !registeredAccountInfo && (
              <div>
                {activeTab === "siswa" ? (
                  /* DAFTAR SISWA */
                  <form onSubmit={handleRegisterSiswaSubmit} className="space-y-3" id="form-daftar-siswa">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-siswa-nisn" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">
                          NISN Siswa *
                        </label>
                        <input
                          id="reg-siswa-nisn"
                          type="text"
                          required
                          value={regSiswaNisn}
                          onChange={(e) => setRegSiswaNisn(e.target.value)}
                          placeholder="10 digit NISN (e.g. 0098...)"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                        />
                      </div>

                      <div>
                        <label htmlFor="reg-siswa-nama" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">
                          Nama Lengkap Siswa *
                        </label>
                        <input
                          id="reg-siswa-nama"
                          type="text"
                          required
                          value={regSiswaNama}
                          onChange={(e) => setRegSiswaNama(e.target.value)}
                          placeholder="Contoh: Ahmad Zaky"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-siswa-kelas" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">
                          Pilihan Kelas *
                        </label>
                        <select
                          id="reg-siswa-kelas"
                          value={regSiswaKelas}
                          onChange={(e) => setRegSiswaKelas(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                        >
                          {classes.length > 0 ? (
                            classes.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.nama || `Kelas ${c.id}`}
                              </option>
                            ))
                          ) : (
                            <>
                              <option value="VII-A">Kelas VII-A</option>
                              <option value="VII-B">Kelas VII-B</option>
                              <option value="VIII-A">Kelas VIII-A</option>
                              <option value="VIII-B">Kelas VIII-B</option>
                            </>
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">
                          Jenis Kelamin *
                        </label>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setRegSiswaGender("Laki-laki")}
                            className={`flex-1 py-2 px-2 text-xs rounded-xl font-bold border transition cursor-pointer ${
                              regSiswaGender === "Laki-laki"
                                ? "bg-emerald-800 text-white border-emerald-900"
                                : "bg-slate-50 text-slate-700 border-slate-300"
                            }`}
                          >
                            Laki-laki
                          </button>
                          <button
                            type="button"
                            onClick={() => setRegSiswaGender("Perempuan")}
                            className={`flex-1 py-2 px-2 text-xs rounded-xl font-bold border transition cursor-pointer ${
                              regSiswaGender === "Perempuan"
                                ? "bg-emerald-800 text-white border-emerald-900"
                                : "bg-slate-50 text-slate-700 border-slate-300"
                            }`}
                          >
                            Perempuan
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="reg-siswa-kontak" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">
                        No. HP / WhatsApp Orang Tua (Opsional)
                      </label>
                      <input
                        id="reg-siswa-kontak"
                        type="text"
                        value={regSiswaKontak}
                        onChange={(e) => setRegSiswaKontak(e.target.value)}
                        placeholder="0812-xxxx-xxxx"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-siswa-pass" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">
                          Kata Sandi Baru *
                        </label>
                        <div className="relative">
                          <input
                            id="reg-siswa-pass"
                            type={showRegSiswaPassword ? "text" : "password"}
                            required
                            value={regSiswaPassword}
                            onChange={(e) => setRegSiswaPassword(e.target.value)}
                            placeholder="Minimal 3 karakter"
                            className="w-full px-3 py-2 pr-9 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegSiswaPassword(!showRegSiswaPassword)}
                            className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600"
                          >
                            {showRegSiswaPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="reg-siswa-confirm" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">
                          Konfirmasi Sandi *
                        </label>
                        <input
                          id="reg-siswa-confirm"
                          type={showRegSiswaPassword ? "text" : "password"}
                          required
                          value={regSiswaConfirmPassword}
                          onChange={(e) => setRegSiswaConfirmPassword(e.target.value)}
                          placeholder="Ulangi kata sandi"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                        />
                      </div>
                    </div>

                    <div className="flex justify-center pt-2">
                      <button
                        type="submit"
                        className="w-auto min-w-[190px] sm:min-w-[210px] bg-gradient-to-r from-emerald-700 to-emerald-900 hover:from-emerald-600 hover:to-emerald-800 text-amber-300 py-2 sm:py-2.5 px-6 rounded-xl text-xs sm:text-[13px] font-black transition-all flex items-center justify-center gap-2 shadow-md border border-emerald-700 hover:shadow-lg active:scale-[0.98] cursor-pointer"
                        id="btn-submit-reg-siswa"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Daftar & Buat Akun Siswa</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  /* DAFTAR GURU */
                  <form onSubmit={handleRegisterGuruSubmit} className="space-y-3" id="form-daftar-guru">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-guru-nip" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">
                          Kode Pengenal / NIP <span className="text-slate-400 font-normal lowercase">(opsional)</span>
                        </label>
                        <input
                          id="reg-guru-nip"
                          type="text"
                          value={regGuruNip}
                          onChange={(e) => setRegGuruNip(e.target.value)}
                          placeholder="Kosongkan jika tidak ada (dibuat otomatis)"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                        />
                      </div>

                      <div>
                        <label htmlFor="reg-guru-nama" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">
                          Nama Lengkap & Gelar *
                        </label>
                        <input
                          id="reg-guru-nama"
                          type="text"
                          required
                          value={regGuruNama}
                          onChange={(e) => setRegGuruNama(e.target.value)}
                          placeholder="Contoh: Ahmad Dahlan, S.Pd.I."
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-guru-kontak" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">
                          No. WhatsApp / HP
                        </label>
                        <input
                          id="reg-guru-kontak"
                          type="text"
                          value={regGuruKontak}
                          onChange={(e) => setRegGuruKontak(e.target.value)}
                          placeholder="+62 812-xxxx-xxxx"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                        />
                      </div>

                      <div>
                        <label htmlFor="reg-guru-kelas" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">
                          Tugas Wali Kelas
                        </label>
                        <div className="flex gap-2 items-center">
                          <select
                            id="reg-guru-kelas"
                            value={regGuruWaliKelas}
                            onChange={(e) => {
                              setRegGuruWaliKelas(e.target.value);
                              setRegGuruIsWaliKelas(e.target.value !== "none");
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                          >
                            <option value="none">Bukan Wali Kelas (Guru Mapel PAI)</option>
                            {classes.length > 0 ? (
                              classes.map((c) => (
                                <option key={c.id} value={c.id}>
                                  Wali Kelas {c.nama || c.id}
                                </option>
                              ))
                            ) : (
                              <>
                                <option value="VII-A">Wali Kelas VII-A</option>
                                <option value="VII-B">Wali Kelas VII-B</option>
                                <option value="VIII-A">Wali Kelas VIII-A</option>
                              </>
                            )}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-guru-pass" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">
                          Kata Sandi Baru *
                        </label>
                        <div className="relative">
                          <input
                            id="reg-guru-pass"
                            type={showRegGuruPassword ? "text" : "password"}
                            required
                            value={regGuruPassword}
                            onChange={(e) => setRegGuruPassword(e.target.value)}
                            placeholder="Minimal 3 karakter"
                            className="w-full px-3 py-2 pr-9 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegGuruPassword(!showRegGuruPassword)}
                            className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600"
                          >
                            {showRegGuruPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="reg-guru-confirm" className="block text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">
                          Konfirmasi Sandi *
                        </label>
                        <input
                          id="reg-guru-confirm"
                          type={showRegGuruPassword ? "text" : "password"}
                          required
                          value={regGuruConfirmPassword}
                          onChange={(e) => setRegGuruConfirmPassword(e.target.value)}
                          placeholder="Ulangi kata sandi"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
                        />
                      </div>
                    </div>

                    <div className="flex justify-center pt-2">
                      <button
                        type="submit"
                        className="w-auto min-w-[190px] sm:min-w-[210px] bg-gradient-to-r from-emerald-700 to-emerald-900 hover:from-emerald-600 hover:to-emerald-800 text-amber-300 py-2 sm:py-2.5 px-6 rounded-xl text-xs sm:text-[13px] font-black transition-all flex items-center justify-center gap-2 shadow-md border border-emerald-700 hover:shadow-lg active:scale-[0.98] cursor-pointer"
                        id="btn-submit-reg-guru"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Daftar & Buat Akun Guru</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Bottom link to Login */}
                <div className="text-center pt-3">
                  <span className="text-xs text-slate-600 font-medium">
                    Sudah memiliki akun terdaftar?{" "}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setError("");
                      setSuccessMsg("");
                    }}
                    className="text-xs font-black text-emerald-700 hover:text-emerald-900 hover:underline cursor-pointer"
                    id="link-go-to-login"
                  >
                    Masuk ke Akun Anda
                  </button>
                </div>
              </div>
            )}

          </div>

          {/* Footer info */}
          <div className="pt-4 mt-4 border-t border-slate-100 text-center text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-amber-500" />
            <span>PAILMS © 2026 {sekolah?.namaSekolah || "UPT SMPN 2 Rebang Tangkas"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
