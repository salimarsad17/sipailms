/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { Download, Smartphone, WifiOff, Share, PlusSquare, X } from "lucide-react";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";
import { usePWAInstall } from "../../hooks/usePWAInstall";

export const OfflineIndicator: React.FC = () => {
  const { isOnline } = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-50 w-full bg-amber-500 text-slate-950 px-3 sm:px-5 py-2 border-b border-amber-600/30 shadow-md print:hidden"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center sm:justify-between gap-2 text-xs font-bold">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-slate-950 text-amber-300 shrink-0">
            <WifiOff className="w-3.5 h-3.5" />
          </span>
          <span>
            Mode Offline Aktif — Seluruh fitur pembelajaran, buku, game lokal, dan data tetap berjalan normal & tersimpan di perangkat. Perubahan akan tersinkronisasi otomatis saat internet kembali terhubung.
          </span>
        </div>
      </div>
    </div>
  );
};

interface PWAInstallButtonProps {
  variant?: "header" | "login" | "sidebar";
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = "header",
  className = ""
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (!isInstallable && !isIOS) {
    return null;
  }

  const buttonClasses =
    variant === "login"
      ? "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black shadow-sm transition cursor-pointer"
      : variant === "sidebar"
      ? "w-full py-2.5 px-3 rounded-xl bg-emerald-800/70 hover:bg-emerald-700 text-amber-300 border border-emerald-600/50 text-xs font-black flex items-center justify-center gap-2 transition cursor-pointer"
      : "inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-amber-300 border border-emerald-700 text-[11px] font-black shadow-2xs transition cursor-pointer shrink-0";

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isInstallable) {
            install();
          } else if (isIOS) {
            setShowIOSGuide(true);
          }
        }}
        className={`${buttonClasses} ${className}`.trim()}
        title="Pasang aplikasi PAILMS agar bisa dibuka cepat dan offline"
      >
        {isIOS ? <Smartphone className="w-3.5 h-3.5 shrink-0" /> : <Download className="w-3.5 h-3.5 shrink-0" />}
        <span>{variant === "header" ? "Pasang Aplikasi" : "Install Aplikasi Offline"}</span>
      </button>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4 text-slate-800">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-900 text-amber-300 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Pasang di iPhone / iPad</h3>
                  <p className="text-[11px] text-slate-500 font-medium">Akses cepat & mode offline via Safari</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
                aria-label="Tutup panduan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-700 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <p className="flex items-center gap-2">
                <Share className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  1. Ketuk tombol <strong>Bagikan (Share)</strong> pada bilah bawah browser Safari.
                </span>
              </p>
              <p className="flex items-center gap-2">
                <PlusSquare className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  2. Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-950 text-amber-300 text-xs font-black transition cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};
