/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Play,
  ShieldCheck,
  Award,
  ArrowLeft,
} from "lucide-react";
import CbtExamWorkspace, { UnifiedCbtQuestion } from "./CbtExamWorkspace";
import {
  CbtExam,
  CbtStudent,
  ExamAttempt,
  ExamResultRecord,
  MatchingPairOption,
  QuestionOptionItem,
  SanitizedExamQuestion,
} from "../../types/cbt";
import { cbtSupabaseService } from "../../services/cbtSupabaseService";

interface CbtStudentExamRunnerProps {
  exam: CbtExam;
  student: CbtStudent;
  onExit: () => void;
  onCompleted: () => Promise<void>;
}

export default function CbtStudentExamRunner({
  exam,
  student,
  onExit,
  onCompleted,
}: CbtStudentExamRunnerProps) {
  const [phase, setPhase] = useState<"prestart" | "running" | "finished">("prestart");
  const [accessCode, setAccessCode] = useState("");
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [attempt, setAttempt] = useState<ExamAttempt | null>(null);
  const [questions, setQuestions] = useState<SanitizedExamQuestion[]>([]);
  const [answersMap, setAnswersMap] = useState<Record<string, Record<string, any>>>({});
  const [flaggedSet, setFlaggedSet] = useState<Set<string>>(new Set());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(exam.duration * 60);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [syncState, setSyncState] = useState<"synced" | "saving" | "offline">("synced");
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const [submitOutcome, setSubmitOutcome] = useState<{
    showResultToStudent?: boolean;
    hasPendingManual?: boolean;
    result: ExamResultRecord | null;
  } | null>(null);

  const hasAutoSubmittedRef = useRef(false);
  const perPage = exam.settings?.questions_per_page === 5 ? 5 : 1;

  const queueKey = attempt ? `cbt_offline_queue_${attempt.id}` : "";
  const localDraftKey = `cbt_active_session_${exam.id}_${student.id}`;

  // Monitor network reconnect & resync offline answers
  const flushOfflineQueue = useCallback(async () => {
    if (!attempt || !navigator.onLine) return;
    try {
      const raw = localStorage.getItem(`cbt_offline_queue_${attempt.id}`);
      if (!raw) return;
      const queued: Record<string, { answer: any; isFlagged: boolean; savedAt: string }> =
        JSON.parse(raw);
      const entries = Object.entries(queued);
      if (entries.length === 0) return;
      setSyncState("saving");
      for (const [qid, item] of entries) {
        await cbtSupabaseService.saveAnswer({
          attemptId: attempt.id,
          questionId: qid,
          answer: item.answer,
          isFlagged: item.isFlagged,
          flaggedQuestions: Array.from(flaggedSet),
        });
      }
      localStorage.removeItem(`cbt_offline_queue_${attempt.id}`);
      setSyncState("synced");
    } catch {
      setSyncState("offline");
    }
  }, [attempt, flaggedSet]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      flushOfflineQueue();
    };
    const onOffline = () => {
      setIsOnline(false);
      setSyncState("offline");
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [flushOfflineQueue]);

  // Resume session automatically if student reloaded browser during active attempt
  useEffect(() => {
    try {
      const savedSession = localStorage.getItem(localDraftKey);
      if (savedSession) {
        const parsed = JSON.parse(savedSession);
        if (parsed?.autoResume) {
          handleStartExam(undefined, true);
        }
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartExam = async (e?: React.FormEvent, isResume = false) => {
    if (e) e.preventDefault();
    setError("");
    setStarting(true);
    try {
      const data = await cbtSupabaseService.startExam(exam.id, isResume ? exam.access_code : accessCode);
      setAttempt(data.attempt);
      setQuestions(data.questions || []);

      const initialAns: Record<string, Record<string, any>> = {};
      (data.savedAnswers || []).forEach((sa) => {
        initialAns[sa.question_id] = sa.answer || {};
      });

      // Merge any unsynced offline local answers
      try {
        const offlineRaw = localStorage.getItem(`cbt_offline_queue_${data.attempt.id}`);
        if (offlineRaw) {
          const offlineParsed = JSON.parse(offlineRaw);
          Object.entries(offlineParsed).forEach(([qid, val]: [string, any]) => {
            initialAns[qid] = val.answer;
          });
        }
      } catch {
        // ignore
      }

      setAnswersMap(initialAns);
      setFlaggedSet(
        new Set<string>(
          Array.isArray(data.attempt.flagged_questions)
            ? data.attempt.flagged_questions.map(String)
            : []
        )
      );

      const startedMs = new Date(data.attempt.started_at).getTime();
      const totalSec = Number(data.exam.duration || exam.duration) * 60;
      const elapsedSec = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
      setSecondsLeft(Math.max(0, totalSec - elapsedSec));

      localStorage.setItem(localDraftKey, JSON.stringify({ autoResume: true, attemptId: data.attempt.id }));
      setPhase("running");
    } catch (err: any) {
      setError(err?.message || "Gagal memulai ujian. Periksa kode akses atau jadwal.");
    } finally {
      setStarting(false);
    }
  };

  const persistAnswer = async (questionId: string, newAnswer: Record<string, any>) => {
    setAnswersMap((prev) => ({ ...prev, [questionId]: newAnswer }));
    if (!attempt) return;

    const isFlagged = flaggedSet.has(questionId);
    // Always write offline fallback queue first
    try {
      const existing = JSON.parse(localStorage.getItem(queueKey) || "{}");
      existing[questionId] = {
        answer: newAnswer,
        isFlagged,
        savedAt: new Date().toISOString(),
      };
      localStorage.setItem(queueKey, JSON.stringify(existing));
    } catch {
      // ignore
    }

    if (!navigator.onLine) {
      setSyncState("offline");
      return;
    }

    setSyncState("saving");
    try {
      await cbtSupabaseService.saveAnswer({
        attemptId: attempt.id,
        questionId,
        answer: newAnswer,
        isFlagged,
        flaggedQuestions: Array.from(flaggedSet),
      });
      // Remove from offline queue on success
      try {
        const existing = JSON.parse(localStorage.getItem(queueKey) || "{}");
        delete existing[questionId];
        if (Object.keys(existing).length === 0) localStorage.removeItem(queueKey);
        else localStorage.setItem(queueKey, JSON.stringify(existing));
      } catch {
        // ignore
      }
      setSyncState("synced");
    } catch {
      setSyncState("offline");
    }
  };

  const toggleFlagQuestion = async (questionId: string) => {
    const next = new Set<string>(flaggedSet);
    if (next.has(questionId)) next.delete(questionId);
    else next.add(questionId);
    setFlaggedSet(next);
    if (!attempt || !navigator.onLine) return;
    try {
      await cbtSupabaseService.saveAnswer({
        attemptId: attempt.id,
        questionId,
        answer: answersMap[questionId] || {},
        isFlagged: next.has(questionId),
        flaggedQuestions: Array.from(next),
      });
    } catch {
      // ignore
    }
  };

  const handleSubmitExam = useCallback(async () => {
    if (!attempt || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      let bulkAnswers: any[] = [];
      try {
        const qRaw = localStorage.getItem(`cbt_offline_queue_${attempt.id}`);
        if (qRaw) {
          const parsed = JSON.parse(qRaw);
          bulkAnswers = Object.entries(parsed).map(([qid, v]: [string, any]) => ({
            questionId: qid,
            answer: v.answer,
            isFlagged: v.isFlagged,
            savedAt: v.savedAt,
          }));
        }
      } catch {
        // ignore
      }

      const res = await cbtSupabaseService.submitExam(attempt.id, bulkAnswers);
      localStorage.removeItem(`cbt_offline_queue_${attempt.id}`);
      localStorage.removeItem(localDraftKey);
      setSubmitOutcome({
        showResultToStudent: res.showResultToStudent,
        hasPendingManual: res.hasPendingManual,
        result: res.result,
      });
      setShowConfirmModal(false);
      setPhase("finished");
      await onCompleted();
    } catch (err: any) {
      setError(err?.message || "Gagal mengirim jawaban. Pastikan koneksi internet aktif.");
    } finally {
      setSubmitting(false);
    }
  }, [attempt, localDraftKey, onCompleted, submitting]);

  // Countdown Timer + Auto-submit when 0
  useEffect(() => {
    if (phase !== "running") return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!hasAutoSubmittedRef.current) {
            hasAutoSubmittedRef.current = true;
            handleSubmitExam();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, handleSubmitExam]);

  const formatCountdown = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n: number) => String(n).padStart(2, "0");
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  const isQuestionAnswered = (q: SanitizedExamQuestion) => {
    const ans = answersMap[q.id];
    if (!ans) return false;
    if (q.question_type === "pilihan_ganda" || q.question_type === "benar_salah") {
      return Boolean(ans.value);
    }
    if (q.question_type === "pilihan_ganda_kompleks") {
      return Array.isArray(ans.values) && ans.values.length > 0;
    }
    if (q.question_type === "menjodohkan") {
      return (
        Boolean(ans.pairs) &&
        Object.values(ans.pairs).some((v) => String(v || "").trim().length > 0)
      );
    }
    return Boolean(String(ans.text || "").trim());
  };

  const answeredCount = useMemo(
    () => questions.filter((q) => isQuestionAnswered(q)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questions, answersMap]
  );

  const visibleQuestions = useMemo(() => {
    if (perPage === 1) return questions.slice(currentIndex, currentIndex + 1);
    const pageStart = Math.floor(currentIndex / perPage) * perPage;
    return questions.slice(pageStart, pageStart + perPage);
  }, [questions, currentIndex, perPage]);

  // =================== PHASE 1: PRE-START CARD ===================
  if (phase === "prestart") {
    return (
      <div className="max-w-2xl mx-auto py-4 sm:py-8">
        <button
          type="button"
          onClick={onExit}
          className="mb-4 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-sky-600 flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Ujian</span>
        </button>

        <div className="rounded-2xl bg-white dark:bg-[#0B1B3B] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
          <div className="p-6 bg-gradient-to-r from-[#0B1B3B] to-[#13346E] text-white border-b border-amber-400/30">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              <span>Konfirmasi Peserta Ujian CBT</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold mt-1">{exam.title}</h2>
          </div>

          <form onSubmit={(e) => handleStartExam(e, false)} className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Nama Siswa</span>
                <strong className="text-[#0B1B3B] dark:text-white">{student.full_name}</strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Nomor Peserta</span>
                <strong className="font-mono-code text-sky-700 dark:text-sky-300">
                  {student.participant_number || `CBT-${student.nisn}`}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Kelas</span>
                <strong>{student.classes?.class_name || `Kelas ${exam.grade_level}`}</strong>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Jumlah Soal & Durasi</span>
                <strong className="tabular-nums">
                  {exam.settings?.question_count || 0} Soal • {exam.duration} Menit
                </strong>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold mb-1.5">
                Masukkan Kode Akses Ujian dari Guru
              </label>
              <input
                type="text"
                required
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                placeholder="Contoh: PAI2026"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-code text-base font-extrabold tracking-widest uppercase"
              />
            </div>

            <button
              type="submit"
              disabled={starting}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#0B1B3B] to-[#13346E] hover:from-[#102756] hover:to-[#183E85] text-white font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg border border-amber-400/40 cursor-pointer disabled:opacity-60"
            >
              <Play className="w-4 h-4 text-amber-400 fill-amber-400" />
              <span>{starting ? "Menyiapkan Soal Ujian..." : "MULAI UJIAN"}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // =================== PHASE 3: FINISHED SUMMARY ===================
  if (phase === "finished") {
    const res = submitOutcome?.result;
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="rounded-2xl bg-white dark:bg-[#0B1B3B] border border-slate-200 dark:border-slate-800 shadow-xl p-6 sm:p-8 text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Award className="w-9 h-9" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-extrabold text-[#0B1B3B] dark:text-white">
              Ujian Telah Dikirimkan
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Alhamdulillah, jawaban Anda untuk <strong>{exam.title}</strong> telah tersimpan aman di server.
            </p>
          </div>

          {submitOutcome?.showResultToStudent && res ? (
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-4 text-left">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">Nilai Akhir</span>
                <span className="font-display text-3xl font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                  {Number(res.final_score).toFixed(1)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold tabular-nums">
                  Benar: {res.total_correct}
                </div>
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-bold tabular-nums">
                  Salah: {res.total_wrong}
                </div>
                <div className="p-2.5 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold tabular-nums">
                  Kosong: {res.total_unanswered}
                </div>
              </div>
              <div className="flex items-center justify-between text-xs pt-1">
                <span>Status Ketuntasan (KKTP {res.kktp})</span>
                <strong
                  className={
                    res.completion_status === "Tuntas"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-amber-600 dark:text-amber-400"
                  }
                >
                  {res.completion_status}
                </strong>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 font-semibold">
              {submitOutcome?.hasPendingManual
                ? "Ujian mengandung soal Esai / Isian yang memerlukan koreksi Guru. Nilai akhir akan tampil setelah dikoreksi."
                : "Sesuai pengaturan Guru, hasil nilai akan dipublikasikan setelah ujian selesai diperiksa."}
            </div>
          )}

          <button
            type="button"
            onClick={onExit}
            className="w-full py-3 rounded-xl bg-[#0B1B3B] dark:bg-sky-600 text-white font-bold text-sm cursor-pointer"
          >
            Kembali ke Portal Siswa
          </button>
        </div>
      </div>
    );
  }

  // =================== PHASE 2: ACTIVE CBT EXAM RUNNER ===================
  const unifiedQuestions: UnifiedCbtQuestion[] = useMemo(
    () =>
      questions.map((q) => ({
        id: q.id,
        order: q.order,
        type: q.question_type,
        text: q.question_text,
        score: q.score,
        imageUrl: q.question_image || q.illustration_url || null,
        quranArabic: q.quran_arabic || null,
        quranTranslation: q.quran_translation || null,
        tableData: q.table_data || null,
        audioUrl: q.audio_url || null,
        videoUrl: q.video_url || null,
        options:
          q.question_type === "menjodohkan"
            ? undefined
            : (q.options as QuestionOptionItem[]),
        matchingPairs:
          q.question_type === "menjodohkan"
            ? (q.options as MatchingPairOption[]).map((pair) => ({
                id: pair.id,
                left: pair.left,
                rightPool: pair.rightPool || []
              }))
            : undefined,
        difficulty: q.difficulty
      })),
    [questions]
  );

  const visibleUnifiedQuestions = useMemo(() => {
    const visibleIds = new Set(visibleQuestions.map((v) => v.id));
    return unifiedQuestions.filter((u) => visibleIds.has(u.id));
  }, [unifiedQuestions, visibleQuestions]);

  return (
    <div className="space-y-4">
      <CbtExamWorkspace
        examTitle={exam.title}
        materiTitle={exam.material_name || exam.title}
        studentName={student.full_name}
        className={student.classes?.class_name || `Kelas ${exam.grade_level}`}
        subjectName="PAI"
        durationMinutes={exam.duration}
        secondsLeft={secondsLeft}
        questions={unifiedQuestions}
        visibleQuestions={visibleUnifiedQuestions}
        currentIndex={currentIndex}
        perPage={perPage}
        answersMap={answersMap}
        flaggedSet={flaggedSet}
        onSelectIndex={(idx) => setCurrentIndex(idx)}
        onPrev={() =>
          setCurrentIndex((prev) =>
            Math.max(0, Math.floor(prev / perPage) * perPage - perPage)
          )
        }
        onNext={() =>
          setCurrentIndex((prev) =>
            Math.min(
              Math.max(0, questions.length - 1),
              Math.floor(prev / perPage) * perPage + perPage
            )
          )
        }
        onAnswerChange={(qid, ans) => persistAnswer(qid, ans)}
        onToggleFlag={(qid) => toggleFlagQuestion(qid)}
        onFinishClick={() => setShowConfirmModal(true)}
        onExit={onExit}
        exitLabel="Menu Utama"
        syncStatus={syncState}
        isOnline={isOnline}
        errorMsg={error}
      />

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#0B1B3B] border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-400/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-display font-extrabold text-base">Konfirmasi Akhiri Ujian</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pastikan seluruh jawaban telah diperiksa sebelum dikirim.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 text-xs space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Soal Terjawab:</span>
                <strong>
                  {answeredCount} dari {questions.length}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Ditandai Ragu:</span>
                <strong>{flaggedSet.size} soal</strong>
              </div>
              <div className="flex justify-between">
                <span>Sisa Waktu:</span>
                <strong>{formatCountdown(secondsLeft)}</strong>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                Lanjutkan Ujian
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitExam}
                className="px-5 py-2 rounded-xl bg-[#0B1B3B] dark:bg-sky-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {submitting ? "Mengirim..." : "Ya, Kumpulkan Jawaban"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
