/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import mammoth from "mammoth";
import {
  DifficultyLevel,
  GradeLevel,
  QuestionBankItem,
  QuestionOptionItem,
  QuestionTableData,
  QuestionType,
  SemesterType,
} from "../types/cbt";
import { SharedMediaSoalItem, SharedMediaSoalType } from "./sharedMediaAjarStorage";

export interface ParsedCbtQuestionDraft {
  numberHint?: number;
  type: QuestionType;
  questionText: string;
  options: QuestionOptionItem[];
  correctOptionKey?: string;
  correctComplexKeys?: string[];
  matchingPairs?: { id: string; left: string; right: string }[];
  shortAnswerAccepted?: string[];
  essayRubric?: string;
  explanation?: string;
  score?: number;
  difficulty?: DifficultyLevel;
  imageUrl?: string;
  quranArabic?: string;
  quranTranslation?: string;
  tableData?: QuestionTableData;
}

export interface CbtDocumentParseResult {
  fileName: string;
  sourceKind: "docx" | "doc" | "pdf" | "json" | "csv" | "text";
  extractedText: string;
  questions: ParsedCbtQuestionDraft[];
  warnings: string[];
  richContext?: ParseRichContext;
}

export interface ParseRichContext {
  images?: Map<string, string>;
  tables?: Map<string, QuestionTableData>;
}

function isSchoolHeaderLine(line: string): boolean {
  return /^(PEMERINTAH|DINAS|UPT\s+SMP|SMP\s+NEGERI|MADRASAH|KEMENTERIAN|PENILAIAN|ULANGAN|ASESMEN|UJIAN|MATA\s+PELAJARAN|KELAS|SEMESTER|TAHUN\s+PELAJARAN|HARI\s*\/?\s*TANGGAL|ALOKASI\s+WAKTU|WAKTU|PETUNJUK\s+UMUM)/i.test(
    line.trim()
  );
}

const VALID_QUESTION_TYPES: QuestionType[] = [
  "pilihan_ganda",
  "pilihan_ganda_kompleks",
  "benar_salah",
  "menjodohkan",
  "isian_singkat",
  "esai",
];

// Helper: Compress large embedded raster images from Word so localStorage / DB stay fast
async function compressDataUrlIfLarge(
  contentType: string,
  base64: string
): Promise<string> {
  const rawUrl = `data:${contentType};base64,${base64}`;
  if (
    typeof document === "undefined" ||
    base64.length < 180_000 ||
    contentType.includes("svg")
  ) {
    return rawUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxWidth = 900;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL("image/jpeg", 0.78);
        resolve(compressed.length < rawUrl.length ? compressed : rawUrl);
      } catch {
        resolve(rawUrl);
      }
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

function isMostlyArabicLine(line: string): boolean {
  const arabicMatches = line.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) || [];
  if (arabicMatches.length < 5) return false;
  const nonSpaceLen = line.replace(/\s+/g, "").length;
  return nonSpaceLen > 0 && arabicMatches.length / nonSpaceLen >= 0.35;
}

function detectSectionTypeHeader(line: string): QuestionType | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 110 || trimmed.includes("?")) return null;

  const cleaned = trimmed
    .replace(/^([IVXLCDM]+|[A-F]|\d+|BAGIAN\s+[A-Z0-9]+|SOAL\s+BAGIAN\s+[A-Z0-9]+)\s*[\.\):\-–]\s*/i, "")
    .replace(/^[*_#\s]+|[*_#\s:]+$/g, "")
    .toUpperCase();

  // Ignore if it looks like a full question sentence
  if (trimmed.endsWith("...") || trimmed.endsWith("….")) return null;

  if (
    /^(PILIHAN\s+GANDA\s+KOMPLEKS|PG\s+KOMPLEKS|SOAL\s+PILIHAN\s+GANDA\s+KOMPLEKS)/.test(
      cleaned
    ) ||
    /PILIHLAH\s+(LEBIH\s+DARI\s+SATU|DUA\s+ATAU\s+LEBIH|BEBERAPA)\s+JAWABAN/.test(cleaned)
  ) {
    return "pilihan_ganda_kompleks";
  }
  if (
    /^(PILIHAN\s+GANDA|SOAL\s+PILIHAN\s+GANDA|PG)$/.test(cleaned) ||
    /^PILIHLAH\s+(SALAH\s+SATU\s+)?JAWABAN\s+YANG\s+(PALING\s+)?(BENAR|TEPAT)/.test(
      cleaned
    )
  ) {
    return "pilihan_ganda";
  }
  if (/^(BENAR\s*[/\-ATAU]+\s*SALAH|SOAL\s+BENAR\s*[/\-ATAU]+\s*SALAH|B\s*\/\s*S)/.test(cleaned)) {
    return "benar_salah";
  }
  if (/^(MENJODOHKAN|SOAL\s+MENJODOHKAN|PASANGKAN|JODOHKANLAH)/.test(cleaned)) {
    return "menjodohkan";
  }
  if (/^(ISIAN\s+SINGKAT|SOAL\s+ISIAN(\s+SINGKAT)?|ISILAH\s+TITIK)/.test(cleaned)) {
    return "isian_singkat";
  }
  if (
    /^(ESSAY|ESAI|URAIAN|SOAL\s+(ESSAY|ESAI|URAIAN)|JAWABLAH\s+PERTANYAAN\s+(BERIKUT|URAIAN))/.test(
      cleaned
    )
  ) {
    return "esai";
  }
  return null;
}

function isAnswerKeySectionHeader(line: string): boolean {
  const upper = line
    .trim()
    .replace(/^[*_#\s\-–=]+|[*_#\s\-–=:]+$/g, "")
    .toUpperCase();
  return /^(KUNCI\s+JAWABAN(\s+(SOAL|UJIAN|CBT|PG|ESAI|URAIAN))?|KUNCI\s*&\s*PEMBAHASAN|PEDOMAN\s+PENSKORAN(\s+DAN\s+KUNCI)?|DAFTAR\s+KUNCI\s+JAWABAN)$/.test(
    upper
  );
}

// Split inline multi-column options on a single line: "A. Satu   B. Dua   C. Tiga"
function expandInlineOptionLine(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed) return [];

  // Do not break URLs or tokens
  if (/^\[\[.*\]\]$/.test(trimmed)) return [trimmed];

  // Check if line contains multiple option tokens separated by whitespace or tabs
  // e.g. "A. Teks 1   B. Teks 2", "(A) Teks 1 (B) Teks 2", or "a) Teks 1  b) Teks 2"
  const optionStartRegex = /^(?:[A-Ea-e][\.\)]|\([A-Ea-e]\))\s+/;
  if (optionStartRegex.test(trimmed)) {
    const parts = trimmed
      .split(/\s{2,}(?=(?:[A-Ea-e][\.\)]|\([A-Ea-e]\))\s+)/)
      .flatMap((part) =>
        part.split(/\t+(?=(?:[A-Ea-e][\.\)]|\([A-Ea-e]\))\s+)/)
      )
      .flatMap((part) =>
        /^\([A-Ea-e]\)/.test(part)
          ? part.split(/\s+(?=\([B-Eb-e]\)\s+)/)
          : [part]
      )
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 1) return parts;
  }

  // Handle "1. Pertanyaan ... A. Opsi 1  B. Opsi 2"
  const inlineFirstOptIdx = trimmed.search(/\s+(?:A[\.\)]|\(A\))\s+/);
  if (/^\d+[\.\)]\s+/.test(trimmed) && inlineFirstOptIdx > 4) {
    const qPart = trimmed.slice(0, inlineFirstOptIdx).trim();
    const optPart = trimmed.slice(inlineFirstOptIdx).trim();
    return [qPart, ...expandInlineOptionLine(optPart)];
  }

  return [trimmed];
}

// Extract text inside an HTML element while keeping <br> line breaks
function getCleanNodeText(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
  clone.querySelectorAll("img").forEach((img) => {
    const token = img.getAttribute("data-cbt-token");
    img.replaceWith(token ? `\n${token}\n` : "");
  });
  return (clone.textContent || "")
    .replace(/\u00A0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .trim();
}

function isWholeElementMarkedBoldOrCorrect(el: Element): boolean {
  const txt = getCleanNodeText(el).replace(/^[A-Ea-e][\.\)]\s*|\([A-Ea-e]\)\s*/, "").trim();
  if (!txt) return false;
  if (/\*$/.test(txt) || /\(\s*(kunci|benar)\s*\)$/i.test(txt)) return true;
  const strongs = Array.from(el.querySelectorAll("strong, b, u"));
  if (strongs.length === 0) return false;
  const strongLen = strongs.reduce(
    (sum, node) => sum + (node.textContent || "").trim().length,
    0
  );
  return strongLen >= Math.max(4, Math.floor(txt.length * 0.75));
}

function classifyWordTable(
  rows: string[][],
  activeSectionType: QuestionType | null
): "question_bank" | "answer_key" | "matching" | "kop_header" | "stimulus" {
  if (rows.length === 0) return "stimulus";
  const allJoined = rows.map((r) => r.join(" ")).join(" ").toUpperCase();
  if (
    rows.length <= 8 &&
    /(PEMERINTAH\s+KABUPATEN|DINAS\s+PENDIDIKAN|NAMA\s+SEKOLAH|MATA\s+PELAJARAN|TAHUN\s+PELAJARAN|ALOKASI\s+WAKTU)/.test(
      allJoined
    ) &&
    !/(PERTANYAAN|KUNCI|OPSI\s*A)/.test(allJoined)
  ) {
    return "kop_header";
  }

  const header = rows[0].map((c) => c.trim().toLowerCase());
  const joinedHeader = header.join(" | ");

  // 1. Answer key table: No | Kunci / Jawaban
  const hasNoCol = header.some((h) => /^(no|nomor|#)$/.test(h));
  const hasKeyCol = header.some((h) => /(kunci|jawaban)/.test(h));
  const hasQuestionCol = header.some((h) => /(pertanyaan|soal|uraian)/.test(h));

  if (hasQuestionCol && rows.length >= 2) {
    return "question_bank";
  }

  if (hasNoCol && hasKeyCol && header.length <= 4 && !hasQuestionCol) {
    return "answer_key";
  }

  // Also check 2-col repeating answer table like: No | Kunci | No | Kunci
  if (header.filter((h) => /^(no|nomor)$/.test(h)).length >= 2) {
    return "answer_key";
  }

  // 2. Matching table inside Menjodohkan section OR explicit matching header
  if (
    header.length >= 2 &&
    header.length <= 3 &&
    (/(pernyataan|premis|soal|istilah|kiri)/.test(joinedHeader) &&
      /(pasangan|jodoh|jawaban|arti|kanan|pengertian)/.test(joinedHeader))
  ) {
    return "matching";
  }
  if (
    activeSectionType === "menjodohkan" &&
    header.length === 2 &&
    rows.length >= 2
  ) {
    return "matching";
  }

  return "stimulus";
}

function extractLinesAndRichContextFromHtml(html: string): {
  lines: string[];
  richContext: ParseRichContext;
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const images = new Map<string, string>();
  const tables = new Map<string, QuestionTableData>();
  const lines: string[] = [];

  let imgIdx = 0;
  let tableIdx = 0;
  let activeSectionType: QuestionType | null = null;

  // Replace all <img> elements with persistent tokens first
  Array.from(doc.querySelectorAll("img")).forEach((img) => {
    const src = img.getAttribute("src") || "";
    if (src.startsWith("data:image/")) {
      const token = `[[IMG_TOKEN_${imgIdx++}]]`;
      images.set(token, src);
      img.setAttribute("data-cbt-token", token);
    }
  });

  const walkList = (listEl: Element, depth: number) => {
    const isOrdered = listEl.tagName.toLowerCase() === "ol";
    const olType = (listEl.getAttribute("type") || "").trim();
    const items = Array.from(listEl.children).filter(
      (c) => c.tagName.toLowerCase() === "li"
    );

    items.forEach((li, index) => {
      // Collect nested sub-lists separately
      const childLists = Array.from(li.children).filter((c) => {
        const t = c.tagName.toLowerCase();
        return t === "ol" || t === "ul";
      });

      const liClone = li.cloneNode(true) as Element;
      liClone.querySelectorAll("ol, ul").forEach((sub) => sub.remove());
      const rawItemText = getCleanNodeText(liClone);

      if (rawItemText) {
        const subLines = rawItemText.split("\n").map((s) => s.trim()).filter(Boolean);
        subLines.forEach((sl, sIdx) => {
          if (sIdx === 0 && isOrdered) {
            const alreadyNumbered = /^\d+[\.\)]\s+/.test(sl);
            const alreadyAlpha = /^(?:[A-Ea-e][\.\)]|\([A-Ea-e]\))\s+/.test(sl);

            const secDetected = depth === 0 ? detectSectionTypeHeader(sl) : null;
            if (secDetected) {
              activeSectionType = secDetected;
            }

            if (!alreadyNumbered && !alreadyAlpha && !secDetected) {
              const isAlphaList =
                olType.toLowerCase() === "a" || (depth > 0 && index < 5);
              if (isAlphaList) {
                const letter = String.fromCharCode(65 + (index % 26));
                const boldTag = isWholeElementMarkedBoldOrCorrect(liClone)
                  ? " [[BOLD_OPTION]]"
                  : "";
                lines.push(`${letter}. ${sl}${boldTag}`);
              } else {
                lines.push(`${index + 1}. ${sl}`);
              }
              return;
            }
          }
          lines.push(sl);
        });
      }

      childLists.forEach((childList) => walkList(childList, depth + 1));
    });
  };

  const walkNode = (node: Element) => {
    const tag = node.tagName.toLowerCase();
    if (tag === "ol" || tag === "ul") {
      walkList(node, 0);
      return;
    }

    if (tag === "table") {
      const trs = Array.from(node.querySelectorAll("tr"));
      const rawRows: string[][] = trs
        .map((tr) =>
          Array.from(tr.children).map((cell) =>
            getCleanNodeText(cell)
              .replace(/[ \t]+/g, " ")
              .replace(/\n{3,}/g, "\n\n")
              .trim()
          )
        )
        .filter((row) => row.some((c) => c.length > 0));

      if (rawRows.length === 0) return;

      const kind = classifyWordTable(rawRows, activeSectionType);
      if (kind === "kop_header") {
        return;
      }
      if (kind === "question_bank") {
        const headers = rawRows[0].map((h) => h.trim().toLowerCase());
        const findCol = (re: RegExp) => headers.findIndex((h) => re.test(h));
        const colNo = findCol(/^(no|nomor|#)$/);
        const colType = findCol(/(jenis|tipe)/);
        const colQ = findCol(/(pertanyaan|soal|uraian)/);
        const colA = findCol(/(opsi\s*a|^a$)/);
        const colB = findCol(/(opsi\s*b|^b$)/);
        const colC = findCol(/(opsi\s*c|^c$)/);
        const colD = findCol(/(opsi\s*d|^d$)/);
        const colE = findCol(/(opsi\s*e|^e$)/);
        const colKey = findCol(/(kunci|jawaban)/);
        const colExp = findCol(/(pembahasan|penjelasan)/);
        const colDalil = findCol(/(dalil|ayat|arab)/);
        const colScore = findCol(/(bobot|skor|nilai)/);

        for (let r = 1; r < rawRows.length; r++) {
          const row = rawRows[r];
          const qTxt = colQ >= 0 ? row[colQ] || "" : "";
          if (!qTxt) continue;
          const noTxt = colNo >= 0 ? row[colNo].replace(/[^\d]/g, "") : "";
          const numPrefix = noTxt ? `${noTxt}. ` : `${r}. `;
          const rawTypeTxt = colType >= 0 ? (row[colType] || "").toLowerCase() : "";
          let tagPrefix = "";
          if (rawTypeTxt.includes("kompleks")) tagPrefix = "[PG_KOMPLEKS] ";
          else if (rawTypeTxt.includes("benar")) tagPrefix = "[BENAR_SALAH] ";
          else if (rawTypeTxt.includes("jodoh")) tagPrefix = "[MENJODOHKAN] ";
          else if (rawTypeTxt.includes("isian")) tagPrefix = "[ISIAN] ";
          else if (rawTypeTxt.includes("esai") || rawTypeTxt.includes("essay") || rawTypeTxt.includes("uraian")) {
            tagPrefix = "[ESSAY] ";
          }

          lines.push(`${numPrefix}${tagPrefix}${qTxt}`);
          if (colDalil >= 0 && row[colDalil]) lines.push(`DALIL: ${row[colDalil]}`);
          if (colA >= 0 && row[colA]) lines.push(`A. ${row[colA]}`);
          if (colB >= 0 && row[colB]) lines.push(`B. ${row[colB]}`);
          if (colC >= 0 && row[colC]) lines.push(`C. ${row[colC]}`);
          if (colD >= 0 && row[colD]) lines.push(`D. ${row[colD]}`);
          if (colE >= 0 && row[colE]) lines.push(`E. ${row[colE]}`);
          if (colKey >= 0 && row[colKey]) lines.push(`KUNCI: ${row[colKey]}`);
          if (colExp >= 0 && row[colExp]) lines.push(`PEMBAHASAN: ${row[colExp]}`);
          if (colScore >= 0 && row[colScore]) lines.push(`BOBOT: ${row[colScore]}`);
        }
      } else if (kind === "answer_key") {
        lines.push("KUNCI JAWABAN");
        const header = rawRows[0].map((h) => h.trim().toLowerCase());
        const startRow = header.some((h) => /^(no|nomor|#)$/.test(h) || /(kunci|jawaban)/.test(h))
          ? 1
          : 0;
        for (let r = startRow; r < rawRows.length; r++) {
          const row = rawRows[r];
          for (let c = 0; c + 1 < row.length; c += 2) {
            const no = row[c].replace(/[^\d]/g, "");
            const ans = row[c + 1]?.trim();
            if (no && ans) {
              lines.push(`${no}. ${ans}`);
            }
          }
        }
      } else if (kind === "matching") {
        const header = rawRows[0].map((h) => h.trim().toLowerCase());
        const hasHeader =
          /(pernyataan|premis|soal|istilah|kiri)/.test(header[0] || "") ||
          /(pasangan|jodoh|jawaban|arti|kanan)/.test(header[1] || "");
        const startRow = hasHeader ? 1 : 0;
        for (let r = startRow; r < rawRows.length; r++) {
          const row = rawRows[r];
          // Support 2-col (Left | Right) or 3-col (No | Left | Right)
          const left = row.length >= 3 ? row[1] : row[0];
          const right = row.length >= 3 ? row[2] : row[1];
          if (left && right) {
            lines.push(`[[JODOH_PAIR: ${left} => ${right}]]`);
          }
        }
      } else {
        const token = `[[TABLE_TOKEN_${tableIdx++}]]`;
        const colCount = Math.max(...rawRows.map((r) => r.length));
        const normalizedRows = rawRows.map((r) => {
          const copy = [...r];
          while (copy.length < colCount) copy.push("");
          return copy;
        });
        const headers = normalizedRows[0];
        const bodyRows = normalizedRows.length > 1 ? normalizedRows.slice(1) : [];
        tables.set(token, { headers, rows: bodyRows });
        lines.push(token);
      }
      return;
    }

    if (["p", "h1", "h2", "h3", "h4", "h5", "blockquote"].includes(tag)) {
      const txt = getCleanNodeText(node);
      if (txt) {
        txt
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((part) => {
            const sec = detectSectionTypeHeader(part);
            if (sec) activeSectionType = sec;
            const boldHint =
              /^(?:[A-Ea-e][\.\)]|\([A-Ea-e]\))\s+/.test(part) &&
              isWholeElementMarkedBoldOrCorrect(node)
                ? " [[BOLD_OPTION]]"
                : "";
            lines.push(`${part}${boldHint}`);
          });
      }
      return;
    }

    // Generic container (div, section, etc.)
    Array.from(node.children).forEach((child) => walkNode(child));
  };

  Array.from(doc.body.children).forEach((child) => walkNode(child));

  return { lines, richContext: { images, tables } };
}

async function extractDocxFile(file: File): Promise<CbtDocumentParseResult> {
  const arrayBuffer = await file.arrayBuffer();
  const warnings: string[] = [];

  const result = await mammoth.convertToHtml(
    { arrayBuffer },
    {
      includeDefaultStyleMap: true,
      convertImage: mammoth.images.imgElement(async (image: any) => {
        const base64 = await image.read("base64");
        const contentType = image.contentType || "image/png";
        const safeUrl = await compressDataUrlIfLarge(contentType, base64);
        return { src: safeUrl };
      }),
    }
  );

  const html = result?.value || "";
  if (!html.trim()) {
    warnings.push("Isi dokumen Word (.docx) kosong atau tidak dapat dibaca.");
    return {
      fileName: file.name,
      sourceKind: "docx",
      extractedText: "",
      questions: [],
      warnings,
    };
  }

  const { lines, richContext } = extractLinesAndRichContextFromHtml(html);
  const extractedText = lines.join("\n");
  const questions = parseCbtQuestionText(extractedText, richContext);

  if (questions.length === 0) {
    warnings.push(
      "Teks Word terbaca, namun pola nomor soal belum terdeteksi otomatis. Anda dapat menyesuaikan susunannya di kotak naskah lalu klik Proses & Impor."
    );
  }

  return {
    fileName: file.name,
    sourceKind: "docx",
    extractedText: stripInternalHintTagsForDisplay(extractedText),
    questions,
    warnings,
    richContext,
  };
}

function stripInternalHintTagsForDisplay(raw: string): string {
  return raw
    .replace(/\s*\[\[BOLD_OPTION\]\]/g, " *")
    .replace(/\[\[JODOH_PAIR:\s*(.*?)\s*=>\s*(.*?)\]\]/g, "$1 -> $2");
}

async function extractLegacyDocFile(file: File): Promise<CbtDocumentParseResult> {
  const buffer = await file.arrayBuffer();
  const warnings: string[] = [];
  const bytes = new Uint8Array(buffer);

  // Check if zipped OOXML disguised as .doc
  if (bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
    return extractDocxFile(file);
  }

  const utf8Text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  // Check if HTML / Word XML saved as .doc
  if (
    /<html[\s>]/i.test(utf8Text) ||
    /<w:document/i.test(utf8Text) ||
    /<table[\s>]/i.test(utf8Text)
  ) {
    const { lines, richContext } = extractLinesAndRichContextFromHtml(utf8Text);
    const extractedText = lines.join("\n");
    const questions = parseCbtQuestionText(extractedText, richContext);
    return {
      fileName: file.name,
      sourceKind: "doc",
      extractedText: stripInternalHintTagsForDisplay(extractedText),
      questions,
      warnings,
      richContext,
    };
  }

  // Try RTF or plain readable runs inside legacy binary .doc
  let candidate = "";
  if (utf8Text.trimStart().startsWith("{\\rtf")) {
    candidate = utf8Text
      .replace(/\\par\b/g, "\n")
      .replace(/\\tab\b/g, " ")
      .replace(/\\'([0-9a-fA-F]{2})/g, (_m, hex) =>
        String.fromCharCode(parseInt(hex, 16))
      )
      .replace(/\\[a-zA-Z]+-?\d* ?/g, "")
      .replace(/[{}]/g, "");
  } else {
    // Extract readable ASCII / Latin + UTF-16LE sequences from OLE2 binary .doc
    const runs: string[] = [];
    const asciiMatches: string[] =
      utf8Text.match(/[A-Za-z0-9\u00C0-\u024F\u0600-\u06FF.,?!:;()\[\]\-/'\" \t\r\n]{12,}/g) ?? [];
    asciiMatches.forEach((seg: string) => {
      if (!/(Microsoft Word|Normal\.dotm|Times New Roman|Root Entry|WordDocument)/i.test(seg)) {
        runs.push(seg.trim());
      }
    });
    candidate = runs.join("\n");
  }

  const questions = parseCbtQuestionText(candidate);
  if (questions.length === 0) {
    warnings.push(
      "Format .doc lama memakai biner terkompresi. Disarankan 'Save As' ke .docx atau .pdf di Microsoft Word agar gambar, tabel, dan seluruh susunan soal terbaca sempurna."
    );
  }

  return {
    fileName: file.name,
    sourceKind: "doc",
    extractedText: candidate,
    questions,
    warnings,
  };
}

async function extractPdfFile(file: File): Promise<CbtDocumentParseResult> {
  const warnings: string[] = [];
  const [pdfjsLib, pdfjsWorker] = await Promise.all([
    import("pdfjs-dist/build/pdf.mjs"),
    import("pdfjs-dist/build/pdf.worker.mjs"),
  ]);
  (globalThis as any).pdfjsWorker = pdfjsWorker;

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
  });
  const pdf = await loadingTask.promise;

  const pageTexts: string[] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const items = (textContent.items || []) as Array<{
      str: string;
      transform: number[];
      width?: number;
      hasEOL?: boolean;
    }>;

    // Group items by Y coordinate so same visual row stays intact
    interface YBucket {
      y: number;
      chunks: { x: number; width: number; str: string }[];
    }
    const buckets: YBucket[] = [];

    for (const item of items) {
      const str = item.str || "";
      if (!str.trim()) continue;
      const x = Array.isArray(item.transform) ? item.transform[4] : 0;
      const y = Array.isArray(item.transform) ? item.transform[5] : 0;
      const width = item.width || 0;

      const found = buckets.find((b) => Math.abs(b.y - y) <= 3.5);
      if (found) {
        found.chunks.push({ x, width, str });
      } else {
        buckets.push({ y, chunks: [{ x, width, str }] });
      }
    }

    // Sort top-to-bottom (higher Y is higher on PDF page)
    buckets.sort((a, b) => b.y - a.y);

    const pageLines: string[] = [];
    let prevBucketY: number | null = null;
    for (const bucket of buckets) {
      const joinedBucketStr = bucket.chunks.map((c) => c.str).join("");
      const hasArabicChars = /[\u0600-\u06FF]/.test(joinedBucketStr);
      const hasLatinWords = /[A-Za-z]{2,}/.test(joinedBucketStr);
      const isPureArabicRow = hasArabicChars && !hasLatinWords;

      let line = "";
      if (isPureArabicRow) {
        bucket.chunks.sort((a, b) => b.x - a.x);
        let prevLeftX: number | null = null;
        for (const ch of bucket.chunks) {
          if (prevLeftX !== null) {
            const gap = prevLeftX - (ch.x + ch.width);
            if (gap > 1.5 && !line.endsWith(" ") && !ch.str.startsWith(" ")) {
              line += " ";
            }
          }
          line += ch.str;
          prevLeftX = ch.x;
        }
      } else {
        bucket.chunks.sort((a, b) => a.x - b.x);
        let prevEndX: number | null = null;
        for (const ch of bucket.chunks) {
          if (prevEndX !== null) {
            const gap = ch.x - prevEndX;
            const trimmedChunk = ch.str.trim();
            const isOptionPrefix = /^(?:[A-Ea-e][\.\)]|\([A-Ea-e]\))(?:\s|$)/.test(trimmedChunk);
            if (gap > 16 || (isOptionPrefix && gap > 8)) {
              line += "   ";
            } else if (gap > 1.5 && !line.endsWith(" ") && !ch.str.startsWith(" ")) {
              line += " ";
            }
          }
          line += ch.str;
          prevEndX = ch.x + ch.width;
        }
      }

      const trimmedLine = line.trim();
      if (!trimmedLine) continue;

      if (prevBucketY !== null && prevBucketY - bucket.y > 22 && pageLines.length > 0) {
        pageLines.push("");
      }
      pageLines.push(trimmedLine);
      prevBucketY = bucket.y;
    }

    pageTexts.push(pageLines.join("\n"));
  }

  const extractedText = pageTexts.filter(Boolean).join("\n\n");
  if (!extractedText.trim()) {
    warnings.push(
      "File PDF tidak mengandung teks terdeteksi (kemungkinan hasil scan gambar). Konversi PDF berbasis teks atau file Word (.docx) agar soal dapat dibaca otomatis."
    );
  }

  const questions = parseCbtQuestionText(extractedText);
  if (extractedText.trim() && questions.length === 0) {
    warnings.push(
      "Teks PDF berhasil diekstrak, namun pola nomor soal belum terdeteksi otomatis. Periksa dan rapikan teks di area pratinjau sebelum mengimpor."
    );
  }

  return {
    fileName: file.name,
    sourceKind: "pdf",
    extractedText,
    questions,
    warnings,
  };
}

function parseJsonQuestionPayload(rawText: string): ParsedCbtQuestionDraft[] {
  const parsed = JSON.parse(rawText);
  const items = Array.isArray(parsed) ? parsed : [parsed];
  return items.map((item, idx) => {
    const rawTipe = String(item.type || item.tipe || "pilihan_ganda").toLowerCase();
    const mappedType: QuestionType =
      rawTipe === "essay"
        ? "esai"
        : VALID_QUESTION_TYPES.includes(rawTipe as QuestionType)
        ? (rawTipe as QuestionType)
        : "pilihan_ganda";

    let options: QuestionOptionItem[] = [];
    if (Array.isArray(item.options)) {
      options = item.options.map((o: any, oIdx: number) =>
        typeof o === "string"
          ? { key: String.fromCharCode(65 + oIdx), text: o }
          : { key: String(o.key || String.fromCharCode(65 + oIdx)), text: String(o.text || "") }
      );
    } else if (Array.isArray(item.pilihan)) {
      options = item.pilihan.map((txt: string, oIdx: number) => ({
        key: String.fromCharCode(65 + oIdx),
        text: String(txt),
      }));
    }

    const correctKey =
      typeof item.kunci === "number"
        ? String.fromCharCode(65 + item.kunci)
        : typeof item.kunci === "string"
        ? item.kunci.toUpperCase()
        : item.kunciBenarSalah || undefined;

    const correctComplex = Array.isArray(item.kunciKompleks)
      ? item.kunciKompleks.map((idxOrKey: any) =>
          typeof idxOrKey === "number"
            ? String.fromCharCode(65 + idxOrKey)
            : String(idxOrKey).toUpperCase()
        )
      : undefined;

    const pairs = Array.isArray(item.pasanganJodoh)
      ? item.pasanganJodoh.map((p: any, pIdx: number) => ({
          id: p.id || `pair-${idx}-${pIdx}`,
          left: String(p.kiri || p.left || ""),
          right: String(p.kanan || p.right || ""),
        }))
      : undefined;

    const accepted = Array.isArray(item.kunciIsian)
      ? item.kunciIsian.map(String)
      : item.kunciIsian
      ? String(item.kunciIsian)
          .split("|")
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;

    return {
      numberHint: idx + 1,
      type: mappedType,
      questionText: String(item.pertanyaan || item.question_text || item.soal || `Soal ${idx + 1}`),
      options,
      correctOptionKey: correctKey,
      correctComplexKeys: correctComplex,
      matchingPairs: pairs,
      shortAnswerAccepted: accepted,
      essayRubric: item.kunciEssay || item.jawaban || undefined,
      explanation: item.pembahasan || item.explanation || item.dalil || undefined,
      score: Number(item.bobotNilai || item.score || 10) || 10,
      imageUrl: item.gambarUrl || item.question_image || undefined,
      quranArabic: item.dalilArab || item.quran_arabic || undefined,
      quranTranslation: item.dalilTerjemahan || item.quran_translation || undefined,
      tableData: item.tableData || item.table_data || undefined,
    };
  });
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function tryParseCsvQuestions(rawText: string): ParsedCbtQuestionDraft[] | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;
  const first = lines[0];
  const delimiter = first.includes(";") ? ";" : first.includes("\t") ? "\t" : ",";
  if (!first.includes(delimiter)) return null;

  const headers = parseCsvLine(first, delimiter).map((h) => h.toLowerCase());
  const qIdx = headers.findIndex((h) => /(pertanyaan|soal|question)/.test(h));
  if (qIdx < 0) return null;

  const findIdx = (re: RegExp) => headers.findIndex((h) => re.test(h));
  const typeIdx = findIdx(/(jenis|tipe|type)/);
  const aIdx = findIdx(/(opsi\s*a|^a$)/);
  const bIdx = findIdx(/(opsi\s*b|^b$)/);
  const cIdx = findIdx(/(opsi\s*c|^c$)/);
  const dIdx = findIdx(/(opsi\s*d|^d$)/);
  const eIdx = findIdx(/(opsi\s*e|^e$)/);
  const keyIdx = findIdx(/(kunci|jawaban)/);
  const expIdx = findIdx(/(pembahasan|penjelasan)/);
  const scoreIdx = findIdx(/(bobot|skor|nilai)/);

  const output: ParsedCbtQuestionDraft[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i], delimiter);
    const qText = cols[qIdx]?.trim();
    if (!qText) continue;

    const opts: QuestionOptionItem[] = [
      { key: "A", text: aIdx >= 0 ? cols[aIdx] || "" : "" },
      { key: "B", text: bIdx >= 0 ? cols[bIdx] || "" : "" },
      { key: "C", text: cIdx >= 0 ? cols[cIdx] || "" : "" },
      { key: "D", text: dIdx >= 0 ? cols[dIdx] || "" : "" },
      { key: "E", text: eIdx >= 0 ? cols[eIdx] || "" : "" },
    ].filter((o) => o.text.trim().length > 0);

    const rawKey = keyIdx >= 0 ? (cols[keyIdx] || "").trim() : "";
    const rawType = typeIdx >= 0 ? (cols[typeIdx] || "").toLowerCase() : "";

    let type: QuestionType = "pilihan_ganda";
    if (rawType.includes("kompleks")) type = "pilihan_ganda_kompleks";
    else if (rawType.includes("benar")) type = "benar_salah";
    else if (rawType.includes("jodoh")) type = "menjodohkan";
    else if (rawType.includes("isian")) type = "isian_singkat";
    else if (rawType.includes("esai") || rawType.includes("essay") || rawType.includes("uraian")) {
      type = "esai";
    } else if (opts.length === 0) {
      type = rawKey.length > 45 ? "esai" : "isian_singkat";
    }

    output.push({
      numberHint: i,
      type,
      questionText: qText,
      options:
        type === "benar_salah"
          ? [
              { key: "BENAR", text: "Benar" },
              { key: "SALAH", text: "Salah" },
            ]
          : opts,
      correctOptionKey:
        type === "benar_salah"
          ? rawKey.toUpperCase().includes("SALAH")
            ? "SALAH"
            : "BENAR"
          : type === "pilihan_ganda"
          ? (rawKey.toUpperCase().match(/[A-E]/)?.[0] || "A")
          : undefined,
      correctComplexKeys:
        type === "pilihan_ganda_kompleks"
          ? rawKey
              .toUpperCase()
              .split(/[,;\s]+/)
              .map((k) => k.trim())
              .filter((k) => /^[A-E]$/.test(k))
          : undefined,
      shortAnswerAccepted:
        type === "isian_singkat"
          ? rawKey
              .split("|")
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
      essayRubric: type === "esai" ? rawKey || undefined : undefined,
      explanation: expIdx >= 0 ? cols[expIdx] || undefined : undefined,
      score: scoreIdx >= 0 ? Number(cols[scoreIdx]) || 10 : 10,
    });
  }

  return output.length > 0 ? output : null;
}

export function parseCbtQuestionText(
  rawText: string,
  richContext?: ParseRichContext
): ParsedCbtQuestionDraft[] {
  const trimmedRaw = rawText.trim();
  if (!trimmedRaw) return [];

  // 1. JSON check
  if (trimmedRaw.startsWith("[") || trimmedRaw.startsWith("{")) {
    try {
      return parseJsonQuestionPayload(trimmedRaw);
    } catch {
      // Fallback to text line parser
    }
  }

  // 2. CSV check
  const csvResult = tryParseCsvQuestions(trimmedRaw);
  if (csvResult) return csvResult;

  // 3. Multi-format Text / Word / PDF Line Parser
  const rawLines = trimmedRaw.split(/\r?\n/);
  const lines: string[] = [];
  for (const rLine of rawLines) {
    const expanded = expandInlineOptionLine(rLine);
    lines.push(...expanded);
  }

  interface MutableDraft {
    numberHint?: number;
    explicitType?: QuestionType;
    sectionDefaultType: QuestionType | null;
    questionLines: string[];
    arabicLines: string[];
    quranTranslation?: string;
    options: QuestionOptionItem[];
    boldHintKeys: string[];
    matchingPairs: { id: string; left: string; right: string }[];
    rawKey?: string;
    explanation?: string;
    score?: number;
    difficulty?: DifficultyLevel;
    imageUrl?: string;
    tableData?: QuestionTableData;
    lastSubNumber?: number;
  }

  const rawDrafts: MutableDraft[] = [];
  let current: MutableDraft | null = null;
  let activeSectionType: QuestionType | null = null;
  let lastAddedOptionIndex = -1;
  let inAnswerKeySection = false;
  const trailingAnswerKeys = new Map<number, string[]>();

  // Stimulus buffer before next numbered question (e.g. image/table placed right above Q1/Qn)
  let pendingImageUrl: string | undefined;
  let pendingTableData: QuestionTableData | undefined;
  let pendingArabicLines: string[] = [];
  let seenAnyQuestionOrSection = false;

  const consumePendingIntoCurrent = (draft: MutableDraft) => {
    if (pendingImageUrl && !draft.imageUrl) {
      draft.imageUrl = pendingImageUrl;
    }
    if (pendingTableData && !draft.tableData) {
      draft.tableData = pendingTableData;
    }
    if (pendingArabicLines.length > 0) {
      draft.arabicLines.unshift(...pendingArabicLines);
    }
    pendingImageUrl = undefined;
    pendingTableData = undefined;
    pendingArabicLines = [];
  };

  const flush = () => {
    if (!current) return;
    if (
      current.questionLines.some((l) => l.trim().length > 0) ||
      current.arabicLines.length > 0 ||
      current.options.length > 0 ||
      current.matchingPairs.length > 0
    ) {
      rawDrafts.push(current);
    }
    current = null;
    lastAddedOptionIndex = -1;
  };

  const ensureCurrent = (num?: number, explicitType?: QuestionType): MutableDraft => {
    if (!current) {
      current = {
        numberHint: num,
        explicitType,
        sectionDefaultType: activeSectionType,
        questionLines: [],
        arabicLines: [],
        options: [],
        boldHintKeys: [],
        matchingPairs: [],
        lastSubNumber: 0,
      };
      consumePendingIntoCurrent(current);
    }
    return current;
  };

  const parseTagFromLine = (
    line: string
  ): { tagType?: QuestionType; cleaned: string } => {
    const tagPatterns: [RegExp, QuestionType][] = [
      [/\[(PG_KOMPLEKS|PG\s+KOMPLEKS|PILIHAN_GANDA_KOMPLEKS|PILIHAN\s+GANDA\s+KOMPLEKS)\]/gi, "pilihan_ganda_kompleks"],
      [/\[(PG|PILIHAN_GANDA|PILIHAN\s+GANDA)\]/gi, "pilihan_ganda"],
      [/\[(BENAR_SALAH|BENAR\/SALAH|BENAR\s+SALAH|B\/S)\]/gi, "benar_salah"],
      [/\[(MENJODOHKAN|JODOHKAN|PASANGAN)\]/gi, "menjodohkan"],
      [/\[(ISIAN|ISIAN_SINGKAT|ISIAN\s+SINGKAT)\]/gi, "isian_singkat"],
      [/\[(ESSAY|ESAI|URAIAN)\]/gi, "esai"],
    ];
    for (const [re, qType] of tagPatterns) {
      if (re.test(line)) {
        return {
          tagType: qType,
          cleaned: line.replace(re, "").trim(),
        };
      }
    }
    return { cleaned: line };
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (
        current &&
        current.options.length === 0 &&
        current.questionLines.length > 0 &&
        current.questionLines[current.questionLines.length - 1] !== ""
      ) {
        current.questionLines.push("");
      }
      continue;
    }

    // Check internal image / table tokens first
    if (/^\[\[IMG_TOKEN_\d+\]\]$/.test(line)) {
      const imgData = richContext?.images?.get(line);
      if (imgData) {
        if (current) {
          current.imageUrl = current.imageUrl || imgData;
        } else {
          pendingImageUrl = imgData;
        }
      }
      continue;
    }

    if (/^\[\[TABLE_TOKEN_\d+\]\]$/.test(line)) {
      const tbl = richContext?.tables?.get(line);
      if (tbl) {
        if (current) {
          if (!current.tableData) {
            current.tableData = tbl;
          } else {
            // Preserve extra table content as formatted rows instead of dropping it
            const hdr = tbl.headers.join(" | ");
            if (hdr.trim()) current.questionLines.push(hdr);
            tbl.rows.forEach((r) => current?.questionLines.push(r.join(" | ")));
          }
        } else {
          pendingTableData = tbl;
        }
      }
      continue;
    }

    const jodohTokenMatch = line.match(/^\[\[JODOH_PAIR:\s*(.*?)\s*=>\s*(.*?)\]\]$/);
    if (jodohTokenMatch) {
      seenAnyQuestionOrSection = true;
      const target = ensureCurrent(rawDrafts.length + 1, "menjodohkan");
      target.explicitType = "menjodohkan";
      target.matchingPairs.push({
        id: `p-${target.matchingPairs.length + 1}`,
        left: jodohTokenMatch[1].trim(),
        right: jodohTokenMatch[2].trim(),
      });
      if (target.questionLines.length === 0) {
        target.questionLines.push("Pasangkan pernyataan di sebelah kiri dengan pasangan yang tepat di sebelah kanan.");
      }
      continue;
    }

    // Answer key section at end of document
    if (isAnswerKeySectionHeader(line)) {
      flush();
      inAnswerKeySection = true;
      pendingImageUrl = undefined;
      pendingTableData = undefined;
      pendingArabicLines = [];
      continue;
    }

    if (inAnswerKeySection) {
      // Split multi-column answer keys: "1. A   2. C   3. B"
      const pairRegex = /(\d+)\s*[\.\):\-]?\s+([A-Ea-e](?:\s*[,&]\s*[A-Ea-e])*|BENAR|SALAH|[^\d\n]{1,60}?)(?=\s{2,}\d+[\.\):\-]?\s+|$)/gi;
      let match: RegExpExecArray | null;
      let matchedAny = false;
      while ((match = pairRegex.exec(line)) !== null) {
        const qNum = parseInt(match[1], 10);
        const ans = match[2].trim();
        if (qNum > 0 && ans) {
          const list = trailingAnswerKeys.get(qNum) || [];
          list.push(ans);
          trailingAnswerKeys.set(qNum, list);
          matchedAny = true;
        }
      }
      if (!matchedAny) {
        const single = line.match(/^(\d+)\s*[\.\):\-]\s*(.+)$/);
        if (single) {
          const qNum = parseInt(single[1], 10);
          const list = trailingAnswerKeys.get(qNum) || [];
          list.push(single[2].trim());
          trailingAnswerKeys.set(qNum, list);
        }
      }
      continue;
    }

    // Section heading detection
    const sectionDetected = detectSectionTypeHeader(line);
    if (sectionDetected) {
      flush();
      activeSectionType = sectionDetected;
      seenAnyQuestionOrSection = true;
      pendingImageUrl = undefined;
      pendingTableData = undefined;
      pendingArabicLines = [];
      continue;
    }

    // Explicit tag or numbered question detection (e.g., "1. ...", "1) ...", "(1) ...")
    const { tagType, cleaned } = parseTagFromLine(line);
    const numMatch = cleaned.match(/^(?:(?:NO|SOAL)\.?\s*)?(?:\((\d{1,3})\)|(\d{1,3})\s*[\.\)])\s*(.*)$/i);

    if (tagType || numMatch) {
      const rawNumStr = numMatch ? (numMatch[1] || numMatch[2]) : undefined;
      const numVal = rawNumStr ? parseInt(rawNumStr, 10) : undefined;
      const bodyAfterNum = numMatch ? (numMatch[3] || "").trim() : cleaned;

      // Avoid breaking numbered sub-statements INSIDE a current question (e.g., 1. ..., 2. ..., 3. ..., 4. ... before A./B./C./D.)
      const nonEmptyQLines = (current?.questionLines || []).filter((l) => l.trim().length > 0);
      const lastQLine = nonEmptyQLines[nonEmptyQLines.length - 1] || "";
      const hasSubListCue =
        /:\s*$/.test(lastQLine) ||
        /(perhatikan|simak|bacalah|berikut|di\s+bawah\s+ini|pernyataan|data|ciri|langkah|tabel|contoh|hikmah|akhlak|sifat)[^?]*[.!:]?\s*$/i.test(
          lastQLine
        );
      const continuingSubList =
        !tagType &&
        current &&
        current.options.length === 0 &&
        !current.rawKey &&
        numVal !== undefined &&
        (current.lastSubNumber || 0) > 0 &&
        numVal === (current.lastSubNumber || 0) + 1 &&
        numVal <= 8;

      const startingSubList =
        !tagType &&
        current &&
        current.options.length === 0 &&
        !current.rawKey &&
        numVal !== undefined &&
        numVal === 1 &&
        nonEmptyQLines.length > 0 &&
        (hasSubListCue || !/^\s*$/.test(lastQLine)) &&
        numVal !== (current.numberHint || 0) + 1;

      const midSubItemWithCue =
        !tagType &&
        current &&
        current.options.length === 0 &&
        !current.rawKey &&
        numVal !== undefined &&
        numVal <= 6 &&
        hasSubListCue &&
        numVal !== (current.numberHint || 0) + 1;

      if ((continuingSubList || startingSubList || midSubItemWithCue) && current && numVal !== undefined) {
        current.questionLines.push(cleaned);
        current.lastSubNumber = numVal;
        lastAddedOptionIndex = -1;
        continue;
      }

      flush();
      seenAnyQuestionOrSection = true;
      current = {
        numberHint: numVal ?? rawDrafts.length + 1,
        explicitType: tagType,
        sectionDefaultType: activeSectionType,
        questionLines: bodyAfterNum ? [bodyAfterNum] : [],
        arabicLines: [],
        options: [],
        boldHintKeys: [],
        matchingPairs: [],
        lastSubNumber: 0,
      };
      consumePendingIntoCurrent(current);
      lastAddedOptionIndex = -1;
      continue;
    }

    // Lines before any question has started
    if (!current) {
      // School Kop / letterhead resets pre-question logo image/table buffer
      if (isSchoolHeaderLine(line)) {
        if (!seenAnyQuestionOrSection) {
          pendingImageUrl = undefined;
          pendingTableData = undefined;
        }
        continue;
      }
      if (isMostlyArabicLine(line)) {
        pendingArabicLines.push(line);
      }
      continue;
    }

    // Handle metadata prefixes inside question
    const upper = line.toUpperCase();

    if (/^(KUNCI(\s+JAWABAN)?|JAWABAN?|PEDOMAN(\s+PENSKORAN)?)\s*:/i.test(line)) {
      current.rawKey = line
        .replace(/^(KUNCI(\s+JAWABAN)?|JAWABAN?|PEDOMAN(\s+PENSKORAN)?)\s*:\s*/i, "")
        .trim();
      lastAddedOptionIndex = -1;
      continue;
    }

    if (/^(PEMBAHASAN|PENJELASAN|KETERANGAN)\s*:/i.test(line)) {
      current.explanation = line
        .replace(/^(PEMBAHASAN|PENJELASAN|KETERANGAN)\s*:\s*/i, "")
        .trim();
      lastAddedOptionIndex = -1;
      continue;
    }

    if (/^(DALIL|AYAT|ARAB)\s*:/i.test(line)) {
      const ar = line.replace(/^(DALIL|AYAT|ARAB)\s*:\s*/i, "").trim();
      if (ar) current.arabicLines.push(ar);
      lastAddedOptionIndex = -1;
      continue;
    }

    if (/^(TERJEMAHAN|ARTI(\s+AYAT)?)\s*:/i.test(line)) {
      current.quranTranslation = line
        .replace(/^(TERJEMAHAN|ARTI(\s+AYAT)?)\s*:\s*/i, "")
        .trim();
      lastAddedOptionIndex = -1;
      continue;
    }

    if (/^(BOBOT|SKOR|NILAI)\s*:/i.test(line)) {
      const n = parseFloat(line.replace(/[^\d.]/g, ""));
      if (!Number.isNaN(n) && n > 0) current.score = n;
      lastAddedOptionIndex = -1;
      continue;
    }

    if (/^(KESULITAN|LEVEL|TINGKAT)\s*:/i.test(line)) {
      if (/mudah/i.test(line)) current.difficulty = "Mudah";
      else if (/sulit|hots/i.test(line)) current.difficulty = "Sulit";
      else current.difficulty = "Sedang";
      lastAddedOptionIndex = -1;
      continue;
    }

    // Matching pair lines inside Menjodohkan question: "Kiri -> Kanan" or "Kiri => Kanan" or "Kiri = Kanan"
    const arrowMatch = line.match(/^(?:[-•*]\s*)?(.+?)\s*(?:->|=>|→|↔|=)\s*(.+)$/);
    if (
      arrowMatch &&
      (current.explicitType === "menjodohkan" ||
        current.sectionDefaultType === "menjodohkan" ||
        line.includes("->") ||
        line.includes("=>") ||
        line.includes("→"))
    ) {
      current.matchingPairs.push({
        id: `p-${current.matchingPairs.length + 1}`,
        left: arrowMatch[1].trim(),
        right: arrowMatch[2].trim(),
      });
      lastAddedOptionIndex = -1;
      continue;
    }

    // Multiple Choice Options: A. ..., a) ..., (A) ...
    const optMatch = line.match(/^(?:\(([A-Ea-e])\)\s*|([A-Ea-e])[\.\)]\s+)(.+)$/);
    if (optMatch) {
      const key = (optMatch[1] || optMatch[2]).toUpperCase();
      let text = optMatch[3].trim();
      const hasBoldMark =
        text.includes("[[BOLD_OPTION]]") ||
        /\*$/.test(text) ||
        /\(\s*(kunci|benar)\s*\)$/i.test(text);

      text = text
        .replace(/\s*\[\[BOLD_OPTION\]\]\s*/g, "")
        .replace(/\s*\*$/, "")
        .replace(/\s*\(\s*(kunci|benar)\s*\)$/i, "")
        .trim();

      if (hasBoldMark && !current.boldHintKeys.includes(key)) {
        current.boldHintKeys.push(key);
      }

      const existingIdx = current.options.findIndex((o) => o.key === key);
      if (existingIdx >= 0) {
        current.options[existingIdx] = { key, text };
        lastAddedOptionIndex = existingIdx;
      } else {
        current.options.push({ key, text });
        lastAddedOptionIndex = current.options.length - 1;
      }
      continue;
    }

    // Arabic Qur'an / Hadis line before options
    if (isMostlyArabicLine(line) && current.options.length === 0) {
      current.arabicLines.push(line);
      lastAddedOptionIndex = -1;
      continue;
    }

    // Wrapped continuation of previous option vs question body
    if (
      lastAddedOptionIndex >= 0 &&
      current.options[lastAddedOptionIndex] &&
      !upper.startsWith("PEMBAHASAN:") &&
      !upper.startsWith("KUNCI:")
    ) {
      const sep = /^(\d+[\.\)]|[-•*])\s+/.test(line) ? "\n" : " ";
      current.options[lastAddedOptionIndex].text =
        `${current.options[lastAddedOptionIndex].text}${sep}${line}`.trim();
    } else {
      current.questionLines.push(line);
    }
  }

  flush();

  // Map end-of-document answer keys onto parsed questions cleanly (preserving multi-section keys)
  if (trailingAnswerKeys.size > 0) {
    const keyCursor = new Map<number, number>();
    rawDrafts.forEach((d, idx) => {
      const num = d.numberHint ?? idx + 1;
      const list = trailingAnswerKeys.get(num);
      if (!d.rawKey && list && list.length > 0) {
        const cursor = keyCursor.get(num) || 0;
        const val = list[Math.min(cursor, list.length - 1)];
        keyCursor.set(num, cursor + 1);
        d.rawKey = val;
      }
    });
  }

  // Finalize & normalize each question into exact CBT QuestionType
  return rawDrafts
    .map((d, idx): ParsedCbtQuestionDraft | null => {
      const qText = d.questionLines
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .replace(/\s*\[\[BOLD_OPTION\]\]\s*/g, "")
        .trim();
      const quranArabic = d.arabicLines.join("\n").trim() || undefined;
      if (!qText && !quranArabic && d.matchingPairs.length === 0 && !d.imageUrl && !d.tableData) {
        return null;
      }

      const finalQuestionText =
        qText ||
        (quranArabic
          ? "Perhatikan ayat Al-Qur'an / Hadis di atas, lalu jawablah pertanyaan berikut dengan tepat!"
          : `Soal ${idx + 1}`);

      const rawKey = (d.rawKey || "").trim();
      const keyUpper = rawKey.toUpperCase();

      // Determine final QuestionType cleanly ("untuk semua susunannya menyesuaikan")
      let finalType: QuestionType =
        d.explicitType || d.sectionDefaultType || "pilihan_ganda";

      if (d.matchingPairs.length >= 2) {
        finalType = "menjodohkan";
      } else if (d.options.length > 0) {
        const onlyBenarSalahOpts =
          d.options.length === 2 &&
          /benar/i.test(d.options[0].text) &&
          /salah/i.test(d.options[1].text);

        if (onlyBenarSalahOpts || finalType === "benar_salah") {
          finalType = "benar_salah";
        } else {
          const multiKeys = keyUpper
            .replace(/\bDAN\b/g, ",")
            .split(/[,;&\s]+/)
            .map((k) => k.trim())
            .filter((k) => /^[A-E]$/.test(k));

          if (
            finalType === "pilihan_ganda_kompleks" ||
            multiKeys.length > 1 ||
            d.boldHintKeys.length > 1
          ) {
            finalType = "pilihan_ganda_kompleks";
          } else {
            finalType = "pilihan_ganda";
          }
        }
      } else {
        // No A-E options
        if (finalType === "benar_salah" || /^(BENAR|SALAH)$/i.test(keyUpper)) {
          finalType = "benar_salah";
        } else if (finalType === "isian_singkat") {
          finalType = "isian_singkat";
        } else if (finalType === "esai") {
          finalType = "esai";
        } else if (
          rawKey.includes("|") ||
          /[_.]{4,}/.test(finalQuestionText) ||
          (rawKey.length > 0 && rawKey.length <= 40 && rawKey.split(/\s+/).length <= 4)
        ) {
          finalType = "isian_singkat";
        } else {
          finalType = "esai";
        }
      }

      if (finalType === "menjodohkan") {
        return {
          numberHint: d.numberHint ?? idx + 1,
          type: "menjodohkan",
          questionText: finalQuestionText,
          options: [],
          matchingPairs: d.matchingPairs,
          explanation: d.explanation,
          score: d.score || 10,
          difficulty: d.difficulty || "Sedang",
          imageUrl: d.imageUrl,
          quranArabic,
          quranTranslation: d.quranTranslation,
          tableData: d.tableData,
        };
      }

      if (finalType === "benar_salah") {
        const bsKey: "BENAR" | "SALAH" =
          keyUpper.includes("SALAH") ||
          keyUpper === "S" ||
          (keyUpper === "B" && d.options[1]?.key === "B" && /salah/i.test(d.options[1]?.text || ""))
            ? "SALAH"
            : "BENAR";
        const bsOptions =
          d.options.length === 2
            ? [
                { key: "BENAR", text: d.options[0].text || "Pernyataan Benar / Sesuai" },
                { key: "SALAH", text: d.options[1].text || "Pernyataan Salah / Tidak Sesuai" },
              ]
            : [
                { key: "BENAR", text: "Pernyataan Benar / Sesuai" },
                { key: "SALAH", text: "Pernyataan Salah / Tidak Sesuai" },
              ];
        return {
          numberHint: d.numberHint ?? idx + 1,
          type: "benar_salah",
          questionText: finalQuestionText,
          options: bsOptions,
          correctOptionKey: bsKey,
          explanation: d.explanation,
          score: d.score || 10,
          difficulty: d.difficulty || "Sedang",
          imageUrl: d.imageUrl,
          quranArabic,
          quranTranslation: d.quranTranslation,
          tableData: d.tableData,
        };
      }

      if (finalType === "pilihan_ganda_kompleks") {
        const parsedMulti = keyUpper
          .replace(/\bDAN\b/g, ",")
          .split(/[,;&\s]+/)
          .map((k) => k.trim())
          .filter((k) => /^[A-E]$/.test(k));
        const keys =
          parsedMulti.length > 0
            ? parsedMulti
            : d.boldHintKeys.length > 0
            ? d.boldHintKeys
            : ["A"];
        return {
          numberHint: d.numberHint ?? idx + 1,
          type: "pilihan_ganda_kompleks",
          questionText: finalQuestionText,
          options: d.options,
          correctComplexKeys: Array.from(new Set(keys)),
          explanation: d.explanation,
          score: d.score || 10,
          difficulty: d.difficulty || "Sedang",
          imageUrl: d.imageUrl,
          quranArabic,
          quranTranslation: d.quranTranslation,
          tableData: d.tableData,
        };
      }

      if (finalType === "pilihan_ganda") {
        const singleLetter =
          keyUpper.match(/[A-E]/)?.[0] || d.boldHintKeys[0] || d.options[0]?.key || "A";
        return {
          numberHint: d.numberHint ?? idx + 1,
          type: "pilihan_ganda",
          questionText: finalQuestionText,
          options:
            d.options.length >= 1
              ? d.options
              : [
                  { key: "A", text: "Opsi A" },
                  { key: "B", text: "Opsi B" },
                  { key: "C", text: "Opsi C" },
                  { key: "D", text: "Opsi D" },
                ],
          correctOptionKey: singleLetter,
          explanation: d.explanation,
          score: d.score || 10,
          difficulty: d.difficulty || "Sedang",
          imageUrl: d.imageUrl,
          quranArabic,
          quranTranslation: d.quranTranslation,
          tableData: d.tableData,
        };
      }

      if (finalType === "isian_singkat") {
        const accepted = rawKey
          ? rawKey
              .split("|")
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
        return {
          numberHint: d.numberHint ?? idx + 1,
          type: "isian_singkat",
          questionText: finalQuestionText,
          options: [],
          shortAnswerAccepted: accepted.length > 0 ? accepted : ["-"],
          explanation: d.explanation,
          score: d.score || 10,
          difficulty: d.difficulty || "Sedang",
          imageUrl: d.imageUrl,
          quranArabic,
          quranTranslation: d.quranTranslation,
          tableData: d.tableData,
        };
      }

      // Esai
      return {
        numberHint: d.numberHint ?? idx + 1,
        type: "esai",
        questionText: finalQuestionText,
        options: [],
        essayRubric: rawKey || d.explanation || "Pedoman penskoran jawaban uraian.",
        explanation: d.explanation,
        score: d.score || 20,
        difficulty: d.difficulty || "Sedang",
        imageUrl: d.imageUrl,
        quranArabic,
        quranTranslation: d.quranTranslation,
        tableData: d.tableData,
      };
    })
    .filter((x): x is ParsedCbtQuestionDraft => x !== null);
}

export async function parseCbtQuestionFile(
  file: File
): Promise<CbtDocumentParseResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".docx")) {
    return extractDocxFile(file);
  }
  if (lower.endsWith(".doc")) {
    return extractLegacyDocFile(file);
  }
  if (lower.endsWith(".pdf")) {
    return extractPdfFile(file);
  }

  const text = await file.text();
  const sourceKind = lower.endsWith(".json")
    ? "json"
    : lower.endsWith(".csv")
    ? "csv"
    : "text";
  const questions = parseCbtQuestionText(text);
  const warnings =
    questions.length === 0
      ? ["Berkas terbaca namun belum ada soal yang terdeteksi otomatis. Periksa format naskah."]
      : [];

  return {
    fileName: file.name,
    sourceKind,
    extractedText: text,
    questions,
    warnings,
  };
}

export function draftsToQuestionBankPayloads(
  drafts: ParsedCbtQuestionDraft[],
  defaults: {
    created_by: string;
    grade_level: GradeLevel;
    semester: SemesterType;
    chapter_title?: string;
    sub_material?: string;
  }
): Partial<QuestionBankItem>[] {
  return drafts.map((d) => {
    let optionsPayload: any[] = [];
    let correctPayload: Record<string, any> = {};

    if (d.type === "pilihan_ganda") {
      optionsPayload =
        d.options.length >= 1
          ? d.options
          : [
              { key: "A", text: "Opsi A" },
              { key: "B", text: "Opsi B" },
              { key: "C", text: "Opsi C" },
              { key: "D", text: "Opsi D" },
            ];
      correctPayload = { value: d.correctOptionKey || "A" };
    } else if (d.type === "pilihan_ganda_kompleks") {
      optionsPayload =
        d.options.length >= 1
          ? d.options
          : [
              { key: "A", text: "Opsi A" },
              { key: "B", text: "Opsi B" },
              { key: "C", text: "Opsi C" },
              { key: "D", text: "Opsi D" },
            ];
      correctPayload = {
        values: d.correctComplexKeys?.length ? d.correctComplexKeys : ["A"],
      };
    } else if (d.type === "benar_salah") {
      optionsPayload =
        d.options.length === 2
          ? [
              { key: "BENAR", text: d.options[0].text || "Benar" },
              { key: "SALAH", text: d.options[1].text || "Salah" },
            ]
          : [
              { key: "BENAR", text: "Benar" },
              { key: "SALAH", text: "Salah" },
            ];
      correctPayload = {
        value: d.correctOptionKey === "SALAH" ? "SALAH" : "BENAR",
      };
    } else if (d.type === "menjodohkan") {
      optionsPayload = (d.matchingPairs || []).map((p, idx) => ({
        id: p.id || `p${idx + 1}`,
        left: p.left,
        right: p.right,
      }));
      const pairsMap: Record<string, string> = {};
      optionsPayload.forEach((p) => {
        pairsMap[p.id] = p.right;
      });
      correctPayload = { pairs: pairsMap };
    } else if (d.type === "isian_singkat") {
      correctPayload = {
        accepted: d.shortAnswerAccepted?.length ? d.shortAnswerAccepted : ["-"],
      };
    } else {
      correctPayload = {
        rubric: d.essayRubric || d.explanation || "Pedoman penskoran esai.",
      };
    }

    return {
      created_by: defaults.created_by,
      subject_name: "Pendidikan Agama Islam",
      grade_level: defaults.grade_level,
      semester: defaults.semester,
      chapter_title: defaults.chapter_title?.trim() || null,
      sub_material: defaults.sub_material?.trim() || null,
      difficulty: d.difficulty || "Sedang",
      question_type: d.type,
      score: Number(d.score || (d.type === "esai" ? 20 : 10)),
      question_text: d.questionText,
      question_image: d.imageUrl || null,
      table_data: d.tableData || null,
      quran_arabic: d.quranArabic || null,
      quran_translation: d.quranTranslation || null,
      options: optionsPayload,
      correct_answer: correctPayload,
      explanation: d.explanation || null,
    };
  });
}

export function draftsToLmsSoalItems(
  drafts: ParsedCbtQuestionDraft[]
): SharedMediaSoalItem[] {
  const stamp = Date.now();
  return drafts.map((d, idx) => {
    const tipe: SharedMediaSoalType = d.type === "esai" ? "essay" : d.type;
    const rawOptTexts = d.options.map((o) => o.text);
    const optTexts =
      rawOptTexts.length >= 1
        ? rawOptTexts
        : ["Opsi A", "Opsi B", "Opsi C", "Opsi D"];

    const keyLetterToIdx = (letter?: string) => {
      const code = (letter || "A").toUpperCase().charCodeAt(0) - 65;
      return code >= 0 && code < Math.max(1, optTexts.length) ? code : 0;
    };

    return {
      id: `imp-${stamp}-${idx}`,
      tipe,
      pertanyaan: d.questionText,
      pilihan:
        tipe === "pilihan_ganda" || tipe === "pilihan_ganda_kompleks"
          ? optTexts
          : undefined,
      kunci: tipe === "pilihan_ganda" ? keyLetterToIdx(d.correctOptionKey) : undefined,
      kunciKompleks:
        tipe === "pilihan_ganda_kompleks"
          ? (d.correctComplexKeys || ["A"]).map(keyLetterToIdx)
          : undefined,
      kunciBenarSalah:
        tipe === "benar_salah"
          ? d.correctOptionKey === "SALAH"
            ? "SALAH"
            : "BENAR"
          : undefined,
      pasanganJodoh:
        tipe === "menjodohkan"
          ? (d.matchingPairs || []).map((p, pIdx) => ({
              id: p.id || `pair-${stamp}-${idx}-${pIdx}`,
              kiri: p.left,
              kanan: p.right,
            }))
          : undefined,
      kunciIsian:
        tipe === "isian_singkat"
          ? d.shortAnswerAccepted?.length
            ? d.shortAnswerAccepted
            : ["-"]
          : undefined,
      kunciEssay:
        tipe === "essay"
          ? d.essayRubric || "Pedoman penskoran uraian."
          : undefined,
      pembahasan: d.explanation || "",
      bobotNilai: d.score || (tipe === "essay" ? 20 : 10),
      gambarUrl: d.imageUrl,
      dalilArab: d.quranArabic,
      dalilTerjemahan: d.quranTranslation,
      tableData: d.tableData,
    };
  });
}
