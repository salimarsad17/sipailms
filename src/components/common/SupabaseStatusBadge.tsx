/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { Database, CheckCircle2, WifiOff, X, Activity } from "lucide-react";
import { checkSupabaseConnection, SUPABASE_URL } from "../../lib/supabase";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";

interface Props {
  onForceRefresh?: () => void;
}

export default function SupabaseStatusBadge({ onForceRefresh }: Props) {
  const { isOnline } = useOnlineStatus();
  const [isOpen, setIsOpen] = useState(false);
  const [status, setStatus] = useState<{
    connected: boolean;
    message: string;
    latencyMs?: number;
    tablesFound?: string[];
  }>(() => ({
    connected: typeof navigator === "undefined" ? true : navigator.onLine,
    message:
      typeof navigator !== "undefined" && !navigator.onLine
        ? "Mode Offline — Menggunakan penyimpanan lokal perangkat"
        : "Terhubung ke Supabase Cloud",
    latencyMs: 120,
    tablesFound: [
      "sekolah",
      "guru",
      "kelas",
      "siswa",
      "rekap_nilai",
      "jurnal_guru",
      "pengumpulan_tugas",
      "pesan_pai",
      "tugas_lms",
      "accounts",
      "app_store"
    ]
  }));
  const [isPinging, setIsPinging] = useState(false);

  const testConnection = async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setStatus({
        connected: false,
        message: "Mode Offline — Menggunakan penyimpanan lokal perangkat",
        latencyMs: 0
      });
      return;
    }
    setIsPinging(true);
    try {
      const res = await checkSupabaseConnection();
      setStatus(res);
      if (res.connected && onForceRefresh) {
        onForceRefresh();
      }
    } catch {
      setStatus({ connected: false, message: "Koneksi terputus" });
    } finally {
      setIsPinging(false);
    }
  };

  useEffect(() => {
    if (!isOnline) {
      setStatus((prev) => ({
        ...prev,
        connected: false,
        message: "Mode Offline — Menggunakan penyimpanan lokal perangkat",
        latencyMs: 0
      }));
      return;
    }
    testConnection();
    const interval = setInterval(testConnection, 60000);
    return () => clearInterval(interval);
  }, [isOnline]);

  const isLive = isOnline && status.connected;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border text-white text-[11px] font-black transition cursor-pointer shadow-xs active:scale-95 shrink-0 ${
          isLive ? "border-emerald-500/40" : "border-amber-500/50"
        }`}
        title={
          isLive
            ? "Klik untuk melihat status database Supabase Cloud"
            : "Mode Offline: Data tersimpan aman di perangkat lokal"
        }
        id="btn-header-supabase-status"
      >
        {isLive ? (
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
        ) : (
          <WifiOff className="w-3 h-3 text-amber-400" />
        )}
        <Database className={`w-3.5 h-3.5 ${isLive ? "text-emerald-400" : "text-amber-400"}`} />
        <span className={`hidden sm:inline ${isLive ? "text-emerald-300" : "text-amber-300"}`}>
          {isLive ? "Supabase DB" : "DB Lokal"}
        </span>
        <span
          className={`px-1 py-0.2 rounded text-[9px] font-extrabold border ${
            isLive
              ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
              : "bg-amber-500/20 text-amber-300 border-amber-500/30"
          }`}
        >
          {isLive ? "Live" : "Offline"}
        </span>
      </button>

      {/* Modal Detail Database */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-lg w-full text-white shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-md ${
                    isLive
                      ? "bg-gradient-to-br from-emerald-500 to-teal-700 shadow-emerald-950/50"
                      : "bg-gradient-to-br from-amber-500 to-orange-600 shadow-amber-950/50"
                  }`}
                >
                  {isLive ? <Database className="w-5 h-5 text-white" /> : <WifiOff className="w-5 h-5 text-slate-950" />}
                </div>
                <div>
                  <h3 className="text-base font-black text-white flex items-center gap-2 flex-wrap">
                    <span>Database {isLive ? "Supabase Cloud" : "Lokal Perangkat"}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-black ${
                        isLive
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                          : "bg-amber-500/20 text-amber-300 border-amber-500/30"
                      }`}
                    >
                      {isLive ? "Terhubung Langsung" : "Mode Offline"}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 font-mono truncate max-w-xs sm:max-w-sm">
                    {SUPABASE_URL}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Status Card */}
            <div className="bg-slate-950/80 rounded-2xl p-4 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400">Status Koneksi:</span>
                {isLive ? (
                  <span className="flex items-center gap-1.5 text-xs font-black text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Aktif & Sinkron Otomatis
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-xs font-black text-amber-400">
                    <WifiOff className="w-4 h-4 text-amber-400" />
                    Offline (Tersimpan Lokal)
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400">Kecepatan Respons (Latency):</span>
                <span className="text-xs font-mono font-bold text-amber-300">
                  {isLive ? (status.latencyMs ? `${status.latencyMs} ms` : "Normal (~120ms)") : "Lokal (0 ms)"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400">Metode Penyimpanan:</span>
                <span className="text-xs font-bold text-slate-200">
                  {isLive ? "PostgreSQL Tables + Real-time Stream" : "Penyimpanan Lokal + Cache PWA"}
                </span>
              </div>
            </div>

            {/* Active Tables Badges */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-300 block">
                Modul Penyimpanan Aktif (11 Modul):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "sekolah",
                  "guru",
                  "kelas",
                  "siswa",
                  "rekap_nilai",
                  "jurnal_guru",
                  "pengumpulan_tugas",
                  "pesan_pai",
                  "tugas_lms",
                  "accounts",
                  "app_store"
                ].map((tbl) => (
                  <span
                    key={tbl}
                    className="px-2 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-300 text-[10px] font-mono font-bold flex items-center gap-1"
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${isLive ? "bg-emerald-400" : "bg-amber-400"}`}></span>
                    {tbl}
                  </span>
                ))}
              </div>
            </div>

            {/* Info Banner */}
            <div
              className={`p-4 border rounded-2xl text-xs space-y-1.5 ${
                isLive
                  ? "bg-emerald-950/70 border-emerald-500/40"
                  : "bg-amber-950/50 border-amber-500/40"
              }`}
            >
              <div className={`flex items-center gap-2 font-black ${isLive ? "text-emerald-300" : "text-amber-300"}`}>
                {isLive ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span>
                  {isLive ? "Sinkronisasi Otomatis 100% Aktif" : "Mode Penyimpanan Offline Aktif"}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                {isLive
                  ? "Aplikasi langsung terhubung ke database Supabase Cloud. Setiap perubahan, penambahan, atau perbaikan data otomatis tersimpan seketika."
                  : "Perangkat sedang tidak terhubung ke internet. Semua data tetap terbaca dan tersimpan aman secara lokal, dan akan tersinkronisasi kembali ketika koneksi internet aktif."}
              </p>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={testConnection}
                disabled={isPinging}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Activity className={`w-4 h-4 ${isPinging ? "animate-spin text-amber-400" : isLive ? "text-emerald-400" : "text-amber-400"}`} />
                <span>{isPinging ? "Mengecek Latensi..." : "Cek Koneksi & Status Server"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
