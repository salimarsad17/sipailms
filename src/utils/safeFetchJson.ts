/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export async function safeFetchJson<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit & { timeoutMs?: number }
): Promise<{ ok: boolean; status: number; data: T }> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("Sedang dalam mode offline. Fitur ini membutuhkan koneksi internet atau akan menggunakan data lokal.");
  }

  const { timeoutMs = 90000, ...fetchInit } = init || {};
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(input, {
      ...fetchInit,
      signal: fetchInit.signal || controller.signal
    });

    const rawText = await res.text();
    const trimmed = rawText.trim();

    if (!trimmed) {
      if (!res.ok) {
        throw new Error(`Server mengembalikan respons kosong (HTTP ${res.status}).`);
      }
      return { ok: res.ok, status: res.status, data: {} as T };
    }

    if (trimmed.startsWith("<") || trimmed.toLowerCase().startsWith("<!doctype")) {
      throw new Error(
        `Server API sedang sibuk atau endpoint mengembalikan HTML (HTTP ${res.status}). Silakan klik "Generate Ulang" untuk mencoba lagi.`
      );
    }

    let parsed: any;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error(
        `Respons server bukan JSON yang valid (HTTP ${res.status}): ${trimmed.slice(0, 120)}`
      );
    }

    if (!res.ok) {
      throw new Error(
        parsed?.error || parsed?.message || `Permintaan gagal (HTTP ${res.status}).`
      );
    }

    return { ok: res.ok, status: res.status, data: parsed as T };
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error(
        "Waktu tunggu generate habis (timeout). Coba pilih jumlah soal lebih ringkas atau klik Generate Ulang."
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutHandle);
  }
}
