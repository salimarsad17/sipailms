/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import {
  BookOpen,
  FileText,
  Video,
  Download,
  Upload,
  Mic,
  Square,
  Play,
  CheckCircle,
  HelpCircle,
  ArrowRight,
  Sparkles,
  Info,
  Pause,
  Check,
  XCircle,
  Award,
  Zap,
  RotateCcw,
  Sliders,
  Settings,
  Send,
  Edit3,
  Copy,
  CheckCheck,
  MessageSquare,
  Clock,
  Layers,
  Eye,
  Maximize2
} from "lucide-react";
import { Siswa, TugasLms, PengumpulanTugas, BabPelajaran, RekapNilaiTotal } from "../../types";
import SoalLKPDGuru from "./SoalLKPDGuru";
import { DataService } from "../../data/initialData";
import MediaFileViewerModal, { MediaViewerData, getEmbedInfo } from "../common/MediaFileViewerModal";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";

interface LmsClassroomProps {
  siswa: Siswa;
  tasks: TugasLms[];
  submissions: PengumpulanTugas[];
  onAddSubmission: (newSub: PengumpulanTugas) => void;
  babPelajaran: BabPelajaran[];
  rekapNilai: RekapNilaiTotal[];
  onUpdateRekapNilai: (updatedRec: RekapNilaiTotal) => void;
  onUpdateBabPelajaran?: (updatedBabList: BabPelajaran[]) => void;
}

export default function LmsClassroom({
  siswa,
  tasks,
  submissions,
  onAddSubmission,
  babPelajaran = [],
  rekapNilai,
  onUpdateRekapNilai,
  onUpdateBabPelajaran
}: LmsClassroomProps) {
  const { isOnline } = useOnlineStatus();
  const studentGrade = siswa.kelasId.split("-")[0] || "VII";
  const filteredBabPelajaran = babPelajaran.filter((b) => {
    if (!b.kelasId) return true; // fallback
    return b.kelasId === studentGrade;
  });

  // Use first chapter as active tab default, fallback to first in filtered
  const initialActiveBab = filteredBabPelajaran[0]?.id || "bab1";
  const [activeBab, setActiveBab] = useState<string>(initialActiveBab);
  const [activeTaskToSubmit, setActiveTaskToSubmit] = useState<string>("");
  const [isVideoPlayingInApp, setIsVideoPlayingInApp] = useState(false);

  // Sync activeBab when filteredBabPelajaran changes to guarantee it's always valid
  useEffect(() => {
    if (filteredBabPelajaran.length > 0) {
      const exists = filteredBabPelajaran.some((b) => b.id === activeBab);
      if (!exists) {
        setActiveBab(filteredBabPelajaran[0].id);
      }
    }
  }, [filteredBabPelajaran, activeBab]);

  interface QuizScoreRecord {
    babId: string;
    score: number;
    answers: Record<string, string>;
    submittedAt: string;
  }

  // Student Quiz States loaded persistently
  const [savedScores, setSavedScores] = useState<Record<string, QuizScoreRecord>>(() => {
    const stored = localStorage.getItem(`quiz_scores_${siswa.nisn}`);
    return stored ? JSON.parse(stored) : {};
  });

  const [studentAnswers, setStudentAnswers] = useState<Record<string, string>>({});
  const [quizSubmitted, setQuizSubmitted] = useState<boolean>(false);
  const [quizScore, setQuizScore] = useState<number | null>(null);

  // Sync quiz states when active chapter or savedScores changes
  useEffect(() => {
    const saved = savedScores[activeBab];
    if (saved) {
      setStudentAnswers(saved.answers || {});
      setQuizSubmitted(true);
      setQuizScore(saved.score);
    } else {
      setStudentAnswers({});
      setQuizSubmitted(false);
      setQuizScore(null);
    }
  }, [activeBab, savedScores]);

  const [lmsContentFilter, setLmsContentFilter] = useState<"semua" | "lkpd" | "materi" | "kuis" | "tugas">("semua");
  const [appToast, setAppToast] = useState<{ message: string; type: "success" | "info" | "warning" } | null>(null);

  const showNotification = (message: string, type: "success" | "info" | "warning" = "info") => {
    setAppToast({ message, type });
    setTimeout(() => {
      setAppToast(null);
    }, 4500);
  };

  const handleQuizSubmit = () => {
    const listSoal = currentBabData?.soalList || [];
    if (listSoal.length === 0) return;

    // Check if all questions are answered
    const totalSoal = listSoal.length;
    const answeredCount = Object.keys(studentAnswers).filter(k => studentAnswers[k]).length;
    if (answeredCount < totalSoal) {
      if (!confirm("Beberapa pertanyaan belum dijawab. Apakah Anda yakin ingin mengumpulkan kuis sekarang?")) {
        return;
      }
    }

    // Calculate score
    let correctCount = 0;
    listSoal.forEach((soal) => {
      if (studentAnswers[soal.id] === soal.jawabanBenar) {
        correctCount += 1;
      }
    });

    const finalScore = Math.round((correctCount / totalSoal) * 100);
    setQuizScore(finalScore);
    setQuizSubmitted(true);

    const newRecord: QuizScoreRecord = {
      babId: currentBabData.id,
      score: finalScore,
      answers: studentAnswers,
      submittedAt: new Date().toISOString().replace("T", " ").substring(0, 16)
    };

    const updated = {
      ...savedScores,
      [currentBabData.id]: newRecord
    };
    setSavedScores(updated);
    localStorage.setItem(`quiz_scores_${siswa.nisn}`, JSON.stringify(updated));

    // Recalculate average quiz score across all chapters with quizzes and update centralized gradebook
    const quizzesWithQuestions = filteredBabPelajaran.filter((b) => b.soalList && b.soalList.length > 0);
    const updatedQuizScoresList = quizzesWithQuestions
      .map((b) => (b.id === currentBabData.id ? finalScore : updated[b.id]?.score))
      .filter((score) => score !== undefined && score !== null) as number[];
    const newAverage = updatedQuizScoresList.length > 0
      ? Math.round(updatedQuizScoresList.reduce((sum, score) => sum + score, 0) / updatedQuizScoresList.length)
      : 80;

    const studentRekap = rekapNilai.find((r) => r.siswaNisn === siswa.nisn);
    if (studentRekap && onUpdateRekapNilai) {
      onUpdateRekapNilai({
        ...studentRekap,
        formatifKuis: newAverage
      });
    }

    showNotification(`Alhamdulillah! Kuis selesai. Nilai Anda: ${finalScore} / 100 (${correctCount} jawaban benar dari ${totalSoal} soal).`, "success");
  };

  const handleSaveQuizScoreFromLkpd = (score: number) => {
    const newRecord: QuizScoreRecord = {
      babId: currentBabData.id,
      score: score,
      answers: {},
      submittedAt: new Date().toISOString().replace("T", " ").substring(0, 16)
    };
    const updated = {
      ...savedScores,
      [currentBabData.id]: newRecord
    };
    setSavedScores(updated);
    localStorage.setItem(`quiz_scores_${siswa.nisn}`, JSON.stringify(updated));

    const quizzesWithQuestions = filteredBabPelajaran.filter((b) => b.soalList && b.soalList.length > 0);
    const updatedQuizScoresList = quizzesWithQuestions
      .map((b) => (b.id === currentBabData.id ? score : updated[b.id]?.score))
      .filter((s) => s !== undefined && s !== null) as number[];
    const newAverage = updatedQuizScoresList.length > 0
      ? Math.round(updatedQuizScoresList.reduce((sum, s) => sum + s, 0) / updatedQuizScoresList.length)
      : score;

    const studentRekap = rekapNilai.find((r) => r.siswaNisn === siswa.nisn);
    if (studentRekap && onUpdateRekapNilai) {
      onUpdateRekapNilai({
        ...studentRekap,
        formatifKuis: newAverage
      });
    }
  };

  const handleResetQuiz = () => {
    if (confirm("Apakah Anda yakin ingin mengulang kuis ini? Nilai kuis sebelumnya akan direset.")) {
      const updated = { ...savedScores };
      delete updated[currentBabData.id];
      setSavedScores(updated);
      localStorage.setItem(`quiz_scores_${siswa.nisn}`, JSON.stringify(updated));

      // Recalculate average quiz score across all chapters with quizzes and update centralized gradebook
      const quizzesWithQuestions = filteredBabPelajaran.filter((b) => b.soalList && b.soalList.length > 0);
      const updatedQuizScoresList = quizzesWithQuestions
        .map((b) => updated[b.id]?.score)
        .filter((score) => score !== undefined && score !== null) as number[];
      const newAverage = updatedQuizScoresList.length > 0
        ? Math.round(updatedQuizScoresList.reduce((sum, score) => sum + score, 0) / updatedQuizScoresList.length)
        : 80;

      const studentRekap = rekapNilai.find((r) => r.siswaNisn === siswa.nisn);
      if (studentRekap && onUpdateRekapNilai) {
        onUpdateRekapNilai({
          ...studentRekap,
          formatifKuis: newAverage
        });
      }

      setStudentAnswers({});
      setQuizSubmitted(false);
      setQuizScore(null);
    }
  };

  // Submission Form states
  const [submissionType, setSubmissionType] = useState<"Teks" | "File" | "Audio">("Teks");
  const [textAnswer, setTextAnswer] = useState("");
  const [selectedFileName, setSelectedFileName] = useState("");
  const [fileSize, setFileSize] = useState("");
  const [selectedFileDataUrl, setSelectedFileDataUrl] = useState<string>("");
  const [selectedFileMime, setSelectedFileMime] = useState<string>("");
  const realFileInputRef = useRef<HTMLInputElement>(null);

  // File Viewer & Media Player Modal State
  const [viewerMedia, setViewerMedia] = useState<MediaViewerData | null>(null);
  const [isViewerOpen, setIsViewerOpen] = useState(false);

  // Voice Recorder Simulator states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedAudioFile, setRecordedAudioFile] = useState<string | null>(null);
  const [recordingIntervalId, setRecordingIntervalId] = useState<any>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [previewProgress, setPreviewProgress] = useState(0);

  // Tasks for student's class
  const classTasks = tasks.filter((t) => t.kelasId === siswa.kelasId);

  // Filter tasks based on selected bab for viewing materials
  const getBabLabelForTask = (babId: string) => {
    const bab = babPelajaran.find(b => b.id === babId);
    if (!bab) return "Thaharah";
    const parts = bab.judul.split(":");
    return parts[1] ? parts[1].trim() : bab.judul;
  };

  const tasksForActiveBab = classTasks.filter((t) => {
    const label = getBabLabelForTask(activeBab).toLowerCase();
    return t.bab.toLowerCase().includes(label) || t.bab.toLowerCase().includes(activeBab.toLowerCase());
  });

  // Real File selection from device
  const handleRealFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFileName(file.name);
    setSelectedFileMime(file.type || "application/octet-stream");
    const mb = file.size / (1024 * 1024);
    setFileSize(mb < 0.1 ? `${Math.round(file.size / 1024)} KB` : `${mb.toFixed(1)} MB`);

    const reader = new FileReader();
    reader.onload = (event) => {
      setSelectedFileDataUrl((event.target?.result as string) || "");
    };
    reader.readAsDataURL(file);
  };

  // Preview currently selected file before submitting
  const handlePreviewCurrentSelection = () => {
    if (!selectedFileName && !selectedFileDataUrl) return;
    setViewerMedia({
      title: "Pratinjau Berkas Tugas yang Dipilih",
      fileName: selectedFileName,
      fileSize: fileSize || "1 MB",
      fileDataUrl: selectedFileDataUrl,
      fileMimeType: selectedFileMime,
      tipePengumpulan: "File",
      studentName: siswa.nama,
      studentNisn: siswa.nisn,
      className: siswa.kelasId
    });
    setIsViewerOpen(true);
  };

  // View submitted task (work of the student)
  const handleViewSubmittedWork = (sub: PengumpulanTugas, task: TugasLms) => {
    setViewerMedia({
      title: task.judul,
      fileName: sub.fileName || `${task.judul}.${sub.tipePengumpulan === "Audio" ? "mp3" : "jpg"}`,
      fileSize: sub.fileSize || (sub.tipePengumpulan === "Audio" ? "2.5 MB" : "1.4 MB"),
      fileDataUrl: sub.fileDataUrl,
      fileMimeType: sub.fileMimeType,
      tipePengumpulan: sub.tipePengumpulan,
      textContent: sub.kontenTeks,
      studentName: siswa.nama,
      studentNisn: siswa.nisn,
      className: siswa.kelasId,
      uploadedAt: sub.tanggalKumpul,
      audioDuration: sub.audioDuration || "01:15"
    });
    setIsViewerOpen(true);
  };

  // View supporting attachment from teacher
  const handleViewTaskAttachment = (task: TugasLms) => {
    if (!task.filePendukung) return;
    setViewerMedia({
      title: task.judul,
      fileName: task.filePendukung,
      fileSize: "1.2 MB",
      fileDataUrl: task.fileDataUrl,
      fileMimeType: task.fileMimeType || "application/pdf",
      textContent: `Lampiran Panduan Resmi Tugas LMS: ${task.judul}\nBab: ${task.bab}\nKelas: ${task.kelasId}\n\nPetunjuk:\n${task.deskripsi}`,
      className: task.kelasId,
      uploadedAt: task.deadline
    });
    setIsViewerOpen(true);
  };

  // Simulator: File selection fallback
  const handleFileChoose = () => {
    if (realFileInputRef.current) {
      realFileInputRef.current.click();
    }
  };

  // Simulator: Voice Recorder start
  const handleStartRecording = () => {
    setIsRecording(true);
    setRecordingSeconds(0);
    setRecordedAudioFile(null);

    const interval = setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);

    setRecordingIntervalId(interval);
  };

  // Simulator: Voice Recorder stop
  const handleStopRecording = () => {
    if (recordingIntervalId) {
      clearInterval(recordingIntervalId);
    }
    setIsRecording(false);
    setRecordingIntervalId(null);

    // Formulate final duration e.g. "01:24"
    const min = String(Math.floor(recordingSeconds / 60)).padStart(2, "0");
    const sec = String(recordingSeconds % 60).padStart(2, "0");
    setRecordedAudioFile(`${min}:${sec}`);
  };

  const handlePlayPreviewToggle = () => {
    setIsPlayingPreview(!isPlayingPreview);
    if (!isPlayingPreview) {
      const interval = setInterval(() => {
        setPreviewProgress((prev) => {
          if (prev >= 100) {
            clearInterval(interval);
            setIsPlayingPreview(false);
            return 100;
          }
          return prev + 10;
        });
      }, 200);
    }
  };

  // Submit Handler
  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTaskToSubmit) return;

    const taskObj = tasks.find((t) => t.id === activeTaskToSubmit);
    if (!taskObj) return;

    let submissionContent = textAnswer;
    let fileNameArg = undefined;
    let fileSizeArg = undefined;
    let audioDurArg = undefined;

    if (submissionType === "File") {
      if (!selectedFileName) {
        showNotification("Harap unggah/pilih berkas lembar kerja Anda!", "warning");
        return;
      }
      submissionContent = textAnswer.trim()
        ? textAnswer.trim()
        : `Telah melampirkan lembar kerja berkas: ${selectedFileName} (${fileSize || "1.4 MB"}).`;
      fileNameArg = selectedFileName;
      fileSizeArg = fileSize;
    } else if (submissionType === "Audio") {
      if (!recordedAudioFile) {
        showNotification("Harap rekam setoran suara Anda terlebih dahulu!", "warning");
        return;
      }
      submissionContent = textAnswer.trim()
        ? textAnswer.trim()
        : `Assalamualaikum Wr Wb pak guru, saya mengirimkan rekaman suara setoran hafalan Juz Amma PAI saya. Mohon dinilai nggih pak.`;
      fileNameArg = `setoran_hafalan_${siswa.nama.toLowerCase().replace(/\s+/g, "_")}.mp3`;
      fileSizeArg = "2.3 MB";
      audioDurArg = recordedAudioFile;
    } else {
      if (!textAnswer.trim()) {
        showNotification("Harap ketik jawaban teks Anda!", "warning");
        return;
      }
    }

    const sub: PengumpulanTugas = {
      id: "p-" + Date.now(),
      tugasId: activeTaskToSubmit,
      tugasJudul: taskObj.judul,
      siswaNisn: siswa.nisn,
      siswaNama: siswa.nama,
      kelasId: siswa.kelasId,
      tanggalKumpul: new Date().toISOString().replace("T", " ").substring(0, 16),
      tipePengumpulan: submissionType,
      kontenTeks: submissionContent,
      fileName: fileNameArg,
      fileSize: fileSizeArg,
      fileDataUrl: submissionType === "File" ? selectedFileDataUrl : undefined,
      fileMimeType: submissionType === "File" ? selectedFileMime : undefined,
      audioDuration: audioDurArg
    };

    onAddSubmission(sub);
    showNotification("Alhamdulillah! Tugas PAI Anda berhasil dikumpulkan.", "success");

    // Reset Form
    setActiveTaskToSubmit("");
    setTextAnswer("");
    setSelectedFileName("");
    setRecordedAudioFile(null);
  };

  const getSubmissionForTask = (taskId: string) => {
    return submissions.find((s) => s.tugasId === taskId && s.siswaNisn === siswa.nisn);
  };

  const currentBabData = filteredBabPelajaran.find((b) => b.id === activeBab) || filteredBabPelajaran[0];

  if (!currentBabData) {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 p-8 shadow-sm text-center">
        <p className="text-sm font-bold text-slate-500">Belum ada bab pelajaran yang diunggah oleh guru untuk kelas Anda.</p>
      </div>
    );
  }

  const quizzesWithQuestions = filteredBabPelajaran.filter((b) => b.soalList && b.soalList.length > 0);
  const totalQuizzes = quizzesWithQuestions.length;
  const completedQuizzes = quizzesWithQuestions.filter((b) => savedScores[b.id]).length;

  const quizScoresList = quizzesWithQuestions
    .map((b) => savedScores[b.id]?.score)
    .filter((score) => score !== undefined && score !== null) as number[];
  const averageQuizScore = quizScoresList.length > 0
    ? Math.round(quizScoresList.reduce((sum, score) => sum + score, 0) / quizScoresList.length)
    : 0;

  const embedInfo = getEmbedInfo(currentBabData.video.source);

  // Video Summary Task States & Handlers
  const videoSummaryTaskId = `ringkasan-video-${currentBabData.id}`;
  const existingVideoSummary = submissions.find(
    (s) =>
      (s.tugasId === videoSummaryTaskId || s.tugasId === `video-${currentBabData.id}`) &&
      s.siswaNisn === siswa.nisn
  );

  const [videoSummaryDraft, setVideoSummaryDraft] = useState<string>("");
  const [isEditingVideoSummary, setIsEditingVideoSummary] = useState<boolean>(false);
  const [summaryToast, setSummaryToast] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);

  // Sync draft and editing state when active bab or existing submission changes
  useEffect(() => {
    if (existingVideoSummary) {
      setVideoSummaryDraft(existingVideoSummary.kontenTeks);
      setIsEditingVideoSummary(false);
    } else {
      const savedDraft = localStorage.getItem(`draft_summary_${siswa.nisn}_${currentBabData.id}`) || "";
      setVideoSummaryDraft(savedDraft);
      setIsEditingVideoSummary(true);
    }
  }, [activeBab, existingVideoSummary?.id, existingVideoSummary?.kontenTeks, siswa.nisn, currentBabData.id]);

  const handleSaveSummaryDraft = (text: string) => {
    setVideoSummaryDraft(text);
    localStorage.setItem(`draft_summary_${siswa.nisn}_${currentBabData.id}`, text);
  };

  const handleApplySummaryTemplate = () => {
    const template = `📌 [1. RANGKUMAN INTISARI VIDEO]:\n- Video ini menjelaskan tentang ...\n- Poin pokok materi yang dipelajari adalah ...\n\n💡 [2. HIKMAH & PELAJARAN YANG DIPETIK]:\n- Hikmah dan nilai akhlak yang saya peroleh adalah ...\n\n🎯 [3. KOMITMEN PENERAPAN DALAM KEHIDUPAN SEHARI-HARI]:\n- Saya akan mengamalkan nilai ini dengan cara ...`;
    if (!videoSummaryDraft.trim()) {
      handleSaveSummaryDraft(template);
    } else {
      if (confirm("Apakah Anda ingin mengganti teks dengan format rangka ringkasan terstruktur?")) {
        handleSaveSummaryDraft(template);
      }
    }
  };

  const handleSubmitVideoSummary = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanText = videoSummaryDraft.trim();
    if (!cleanText || cleanText.length < 15) {
      showNotification("Harap tuliskan ringkasan atau kesimpulan video terlebih dahulu (minimal 15 karakter)!", "warning");
      return;
    }

    const newSub: PengumpulanTugas = {
      id: existingVideoSummary ? existingVideoSummary.id : ("sub-vsum-" + currentBabData.id + "-" + Date.now()),
      tugasId: videoSummaryTaskId,
      tugasJudul: `Ringkasan Video: ${currentBabData.video.judul} (${currentBabData.judul.split(":")[0] || currentBabData.judul})`,
      siswaNisn: siswa.nisn,
      siswaNama: siswa.nama,
      kelasId: siswa.kelasId,
      tanggalKumpul: new Date().toISOString().replace("T", " ").substring(0, 16),
      tipePengumpulan: "Teks",
      kontenTeks: cleanText,
      nilai: existingVideoSummary?.nilai,
      komentarGuru: existingVideoSummary?.komentarGuru
    };

    onAddSubmission(newSub);
    localStorage.removeItem(`draft_summary_${siswa.nisn}_${currentBabData.id}`);
    setIsEditingVideoSummary(false);
    setSummaryToast("Alhamdulillah! Ringkasan video Anda berhasil dikirim ke Guru PAI untuk dinilai.");
    setTimeout(() => setSummaryToast(null), 5000);
  };

  const handleCopySummary = () => {
    if (existingVideoSummary?.kontenTeks) {
      navigator.clipboard.writeText(existingVideoSummary.kontenTeks);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    }
  };

  const handleCancelEditSummary = () => {
    if (existingVideoSummary) {
      setVideoSummaryDraft(existingVideoSummary.kontenTeks);
      setIsEditingVideoSummary(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 relative">
      {/* Global In-App Toast Notification */}
      {appToast && (
        <div className="fixed top-20 right-4 z-50 max-w-sm sm:max-w-md p-4 rounded-xl shadow-2xl border flex items-center justify-between gap-3 animate-slideDown bg-slate-900 text-white border-slate-700">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-amber-400 shrink-0" />
            <span className="text-xs font-bold leading-snug">{appToast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setAppToast(null)}
            className="text-slate-400 hover:text-white text-xs font-bold px-2 py-1 rounded bg-slate-800"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Chapter selections (Left pane) */}
      <div className="lg:col-span-1 space-y-4">
        {/* Papan Skor Kuis PAI Widget */}
        {totalQuizzes > 0 && (
          <div className="bg-gradient-to-br from-emerald-800 to-emerald-950 rounded-2xl p-4 text-white shadow-md space-y-3 relative overflow-hidden text-left animate-fadeIn">
            <div className="absolute right-0 bottom-0 translate-x-3 translate-y-3 opacity-10">
              <Award className="w-16 h-16" />
            </div>
            
            <div className="relative z-10 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-extrabold uppercase bg-amber-400 text-emerald-950 px-2 py-0.5 rounded-full inline-block">
                  Papan Nilai Kuis
                </span>
              </div>
              <h4 className="text-xs font-black tracking-tight leading-normal text-white">
                Hasil Latihan Soal PAI
              </h4>
              <p className="text-[9px] text-emerald-200/95 font-medium leading-relaxed">
                Nilai kuis pilihan ganda yang Anda peroleh secara akumulatif.
              </p>
              
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
                <div className="bg-white/5 p-2 rounded-xl border border-white/5">
                  <span className="block text-[8px] text-emerald-300 font-bold uppercase">Kuis Selesai</span>
                  <span className="block text-sm font-black text-white mt-0.5">
                    {completedQuizzes} <span className="text-[10px] font-normal text-emerald-200">/ {totalQuizzes}</span>
                  </span>
                </div>
                <div className="bg-white/5 p-2 rounded-xl border border-white/5">
                  <span className="block text-[8px] text-emerald-300 font-bold uppercase">Rerata Nilai</span>
                  <span className="block text-sm font-black text-amber-300 mt-0.5">
                    {completedQuizzes > 0 ? averageQuizScore : "-"} <span className="text-[10px] font-normal text-amber-200">/ 100</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm space-y-3">
          <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider text-left">
            Daftar Bab Pembelajaran PAI
          </span>

          <div className="space-y-2">
            {filteredBabPelajaran.map((bab) => {
              const quizRecord = savedScores[bab.id];
              const hasQuiz = bab.soalList && bab.soalList.length > 0;

              return (
                <button
                  key={bab.id}
                  onClick={() => {
                    setActiveBab(bab.id);
                    setIsVideoPlayingInApp(false);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition flex flex-col gap-1.5 ${
                    activeBab === bab.id
                      ? "bg-emerald-700 text-white border-emerald-700 shadow-md shadow-emerald-800/10"
                      : "bg-slate-50 border-slate-100 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <div className="flex items-center gap-2 w-full min-w-0">
                    <BookOpen className={`w-4 h-4 shrink-0 ${activeBab === bab.id ? "text-emerald-100" : "text-emerald-700"}`} />
                    <span className="truncate font-bold text-xs">{bab.judul.split(":")[0] || bab.judul}</span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold border flex items-center gap-1 shrink-0 ${
                      activeBab === bab.id
                        ? "bg-emerald-800/80 border-emerald-600 text-emerald-100"
                        : "bg-teal-50 border-teal-200 text-teal-800"
                    }`}>
                      ✨ LKPD Guru
                    </span>
                    {hasQuiz && (
                      <div className="flex items-center gap-1.5">
                        {quizRecord ? (
                          <span className={`text-[9px] px-2 py-0.5 rounded-full font-extrabold border flex items-center gap-1 shrink-0 ${
                            activeBab === bab.id
                              ? "bg-emerald-800/60 border-emerald-600 text-emerald-100"
                              : "bg-emerald-50 border-emerald-100 text-emerald-800"
                          }`}>
                            ✓ Skor: {quizRecord.score}/100
                          </span>
                        ) : (
                          <span className={`text-[9px] px-2 py-0.5 rounded-full font-extrabold border flex items-center gap-1 shrink-0 ${
                            activeBab === bab.id
                              ? "bg-amber-600/50 border-amber-500 text-amber-100"
                              : "bg-amber-50 border-amber-100 text-amber-800"
                          }`}>
                            📝 Kuis ({bab.soalList.length} Soal)
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Informative widget */}
        <div className="p-4 bg-amber-50/40 rounded-xl border border-amber-100/50 text-[11px] text-amber-800 space-y-1">
          <span className="font-extrabold block">Tip Setoran Hafalan:</span>
          <p className="leading-relaxed font-semibold">
            Gunakan perekam suara interaktif di sebelah kanan untuk menyetor tugas juz amma Anda langsung ke pak guru Sadiqul Alim.
          </p>
        </div>
      </div>

      {/* Materials & Tasks (Right pane) */}
      <div className="lg:col-span-3 space-y-6">
        {/* Quick Nav / Tab Filter */}
        <div className="flex items-center justify-between gap-3 bg-white p-2.5 rounded-2xl border border-slate-200/80 shadow-xs flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => setLmsContentFilter("semua")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                lmsContentFilter === "semua"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Semua Bagian</span>
            </button>

            <button
              onClick={() => setLmsContentFilter("lkpd")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition flex items-center gap-1.5 ${
                lmsContentFilter === "lkpd"
                  ? "bg-emerald-700 text-white shadow-xs"
                  : "text-emerald-900 bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-300/80"
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-emerald-700" />
              <span>Soal &amp; LKPD Guru (HOTS)</span>
              <span className="text-[9px] bg-amber-400 text-emerald-950 font-black px-1.5 py-0.2 rounded-full">
                Resmi
              </span>
            </button>

            <button
              onClick={() => setLmsContentFilter("materi")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                lmsContentFilter === "materi"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Materi &amp; Video</span>
            </button>

            <button
              onClick={() => setLmsContentFilter("kuis")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                lmsContentFilter === "kuis"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Kuis Pilihan Ganda</span>
            </button>

            <button
              onClick={() => setLmsContentFilter("tugas")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                lmsContentFilter === "tugas"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Tugas LMS</span>
            </button>
          </div>

          <div className="text-[11px] text-slate-500 font-medium hidden sm:block">
            Materi: <strong className="text-emerald-800 font-bold">{currentBabData.judul.split(":")[0] || currentBabData.judul}</strong>
          </div>
        </div>

        {/* Active lesson materials block */}
        {(lmsContentFilter === "semua" || lmsContentFilter === "materi") && (
        <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 leading-snug">
              {currentBabData.judul}
            </h3>
            <span className="text-[10px] font-extrabold uppercase bg-emerald-50 text-emerald-800 px-2.5 py-0.5 rounded-full">
              Materi Terarsip
            </span>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed font-semibold">
            {currentBabData.deskripsi}
          </p>

          {/* Reading Materials list */}
          <div className="space-y-2">
            <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">
              Bahan Bacaan & Dokumen Pendukung (PDF):
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentBabData.dokumen && currentBabData.dokumen.map((doc, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-slate-50 hover:bg-slate-100/70 rounded-xl border border-slate-100 flex items-center justify-between text-xs font-semibold text-slate-700 transition"
                >
                  <span className="truncate max-w-[180px]">📄 {doc.judul}</span>
                  <button
                    onClick={() => showNotification(`Mengunduh modul materi: ${doc.judul}... Berhasil disimpan.`, "success")}
                    className="p-1.5 text-emerald-800 hover:bg-emerald-50 rounded"
                    title="Unduh PDF"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Berkas LKPD Resmi Siswa dari Guru */}
          {(() => {
            const allBerkas = DataService.getBerkasLKPD();
            const relevantBerkas = allBerkas.filter(
              (b) =>
                (b.babId === currentBabData.id ||
                  b.babJudul === currentBabData.judul ||
                  (currentBabData.berkasLkpdList && currentBabData.berkasLkpdList.some((item) => item.id === b.id))) &&
                b.statusLms !== "Draft"
            );
            if (relevantBerkas.length === 0) return null;

            return (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="block text-[10px] font-black text-emerald-900 uppercase tracking-wide flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-emerald-700" />
                    Lembar Kerja Peserta Didik (LKPD) dari Guru:
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">
                    {relevantBerkas.length} Berkas Tersedia
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {relevantBerkas.map((lkpd) => (
                    <div
                      key={lkpd.id}
                      className="p-3 bg-emerald-50/70 hover:bg-emerald-100/60 rounded-xl border border-emerald-200/80 flex items-center justify-between text-xs font-semibold text-slate-800 transition shadow-xs"
                    >
                      <div className="space-y-0.5 truncate pr-2">
                        <div className="font-extrabold text-slate-900 truncate">
                          📄 {lkpd.judulLkpd}
                        </div>
                        <div className="text-[10px] text-emerald-800 font-bold">
                          {lkpd.tipeFile.toUpperCase()} • {lkpd.ukuran} • {lkpd.kategori || "Praktik & Tugas"}
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          if (lkpd.fileDataUrl) {
                            const a = document.createElement("a");
                            a.href = lkpd.fileDataUrl;
                            a.download = lkpd.namaBerkas || `${lkpd.judulLkpd}.docx`;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                          } else {
                            const blob = new Blob([lkpd.textContent || lkpd.judulLkpd], { type: "text/plain;charset=utf-8" });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = lkpd.namaBerkas || `${lkpd.judulLkpd}.txt`;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            URL.revokeObjectURL(url);
                          }
                        }}
                        className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 transition shadow-xs cursor-pointer"
                        title="Unduh Berkas LKPD Resmi"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Unduh LKPD</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Video Lesson with Real In-App PLAY and STOP Controls */}
          <div className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between">
              <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
                <Video className="w-3.5 h-3.5 text-emerald-600" />
                Media Pembelajaran Video:
              </span>
              <button
                type="button"
                onClick={() => {
                  setViewerMedia({
                    title: `Video Pembelajaran: ${currentBabData.video.judul}`,
                    fileName: `${currentBabData.video.judul}.mp4`,
                    fileSize: "Video Pembelajaran PAI",
                    videoUrl: currentBabData.video.source,
                    audioDuration: currentBabData.video.duration || "Bebas",
                    fileMimeType: "video/mp4",
                    tipePengumpulan: "File",
                    textContent: `Video Pembelajaran PAI: ${currentBabData.video.judul}\nBab: ${currentBabData.judul}\nDurasi: ${currentBabData.video.duration || "Bebas"}\nSumber: ${currentBabData.video.source}\n\nMedia video resmi mata pelajaran PAI SMPN 2 Rebang Tangkas.`
                  });
                  setIsViewerOpen(true);
                }}
                className="text-[10px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 px-2 py-1 rounded-md flex items-center gap-1 transition cursor-pointer"
                title="Buka dalam jendela pemutar video lengkap dengan tombol Play, Pause, Stop, dan Kecepatan"
              >
                <Maximize2 className="w-3 h-3" />
                <span>Buka Pemutar Lengkap (Play & Stop)</span>
              </button>
            </div>

            {isVideoPlayingInApp && embedInfo && embedInfo.embedUrl ? (
              <div className="rounded-xl border border-slate-700/60 overflow-hidden bg-slate-950 text-white shadow-xl">
                {/* Playing Header Bar */}
                <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                    </span>
                    <span className="text-xs font-bold text-emerald-400">
                      Sedang Memutar Video
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">
                      • {currentBabData.video.judul}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsVideoPlayingInApp(false)}
                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold rounded-lg shadow-sm transition flex items-center gap-1 cursor-pointer"
                      title="Hentikan pemutaran video dan matikan suara"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>STOP (Berhenti)</span>
                    </button>
                  </div>
                </div>

                {/* Video / Iframe Stream */}
                <div className="relative aspect-video bg-black flex items-center justify-center">
                  {!isOnline && embedInfo.type !== "direct" ? (
                    <div className="w-full h-full bg-slate-900 flex flex-col items-center justify-center p-6 text-center text-white space-y-2.5">
                      <Video className="w-10 h-10 text-amber-400" />
                      <h4 className="text-sm font-black text-amber-300">Mode Offline — Video Streaming</h4>
                      <p className="text-xs text-slate-300 max-w-md leading-relaxed">
                        Pemutaran video daring membutuhkan koneksi internet. Anda tetap dapat mempelajari rangkuman materi BAB, mengerjakan Kuis Interaktif, dan mengisi LKPD secara offline.
                      </p>
                    </div>
                  ) : (
                    <iframe
                      src={embedInfo.embedUrl}
                      className="w-full h-full"
                      title={currentBabData.video.judul}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allowFullScreen
                    ></iframe>
                  )}
                </div>

                {/* Video Control Bar below video */}
                <div className="p-3 bg-slate-900/95 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="text-left">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-amber-400 block">
                      Video Aktif Diputar
                    </span>
                    <span className="text-xs font-bold text-white block truncate max-w-[260px] sm:max-w-md">
                      {currentBabData.video.judul}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsVideoPlayingInApp(false)}
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg shadow transition flex items-center gap-1.5 cursor-pointer active:scale-95"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Berhenti (STOP)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsVideoPlayingInApp(false);
                        setTimeout(() => setIsVideoPlayingInApp(true), 150);
                      }}
                      className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition flex items-center gap-1 cursor-pointer"
                      title="Putar video dari awal"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Ulangi</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setViewerMedia({
                          title: `Video Pembelajaran: ${currentBabData.video.judul}`,
                          fileName: `${currentBabData.video.judul}.mp4`,
                          fileSize: "Video Pembelajaran PAI",
                          videoUrl: currentBabData.video.source,
                          audioDuration: currentBabData.video.duration || "Bebas",
                          fileMimeType: "video/mp4",
                          tipePengumpulan: "File",
                          textContent: `Video Pembelajaran PAI: ${currentBabData.video.judul}\nBab: ${currentBabData.judul}\nDurasi: ${currentBabData.video.duration || "Bebas"}\nSumber: ${currentBabData.video.source}`
                        });
                        setIsViewerOpen(true);
                      }}
                      className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm transition flex items-center gap-1 cursor-pointer"
                      title="Buka jendela layar penuh dengan kontrol Play/Stop"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Pemutar Penuh</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-900 text-white relative aspect-video flex flex-col justify-between p-4 group shadow-md">
                {/* Status Badges Header */}
                <div className="flex items-center justify-between relative z-10">
                  <div className="flex items-center gap-1.5 bg-slate-950/70 border border-slate-700/60 px-2.5 py-1 rounded-full text-[10px] font-bold text-slate-300">
                    <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                    <span>Status: Berhenti (Siap Diputar)</span>
                  </div>
                  <span className="bg-slate-950/75 border border-slate-700/60 px-2.5 py-1 rounded-full text-[10px] font-mono text-amber-300 font-bold">
                    ⏱ {currentBabData.video.duration || "Bebas"}
                  </span>
                </div>

                {/* Big Interactive Play Button Center */}
                <div className="absolute inset-0 bg-slate-950/50 flex flex-col items-center justify-center gap-2 transition group-hover:bg-slate-950/60">
                  <button
                    type="button"
                    onClick={() => {
                      setIsVideoPlayingInApp(true);
                      showNotification(`Memulai pemutaran video: ${currentBabData.video.judul}`, "info");
                    }}
                    className="w-16 h-16 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shadow-xl transform active:scale-95 group-hover:scale-105 transition cursor-pointer border-2 border-emerald-400/40"
                    title="Klik untuk memutar video di dalam aplikasi"
                  >
                    <Play className="w-7 h-7 fill-white ml-1" />
                  </button>
                  <span className="text-[11px] font-bold text-emerald-300 tracking-wide bg-slate-950/80 px-3 py-1 rounded-full border border-emerald-500/30">
                    KLIK UNTUK PUTAR VIDEO (PLAY)
                  </span>
                </div>

                {/* Bottom Information & Controls */}
                <div className="relative z-10 text-left bg-gradient-to-t from-slate-950/95 via-slate-950/80 to-transparent p-2.5 -mx-4 -mb-4 rounded-b-xl">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-amber-400 tracking-wider block">
                        Video Penjelasan Guru PAI
                      </span>
                      <h4 className="text-sm font-bold font-sans text-white">
                        {currentBabData.video.judul}
                      </h4>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        <span className="text-[10px] text-slate-300">
                          Sumber: {currentBabData.video.source}
                        </span>
                        {embedInfo && (
                          <a
                            href={currentBabData.video.source}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[10px] text-amber-300 font-bold hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            (Buka di Tab Baru ↗)
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsVideoPlayingInApp(true);
                          showNotification(`Memutar video pembelajaran: ${currentBabData.video.judul}`, "info");
                        }}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg shadow flex items-center gap-1.5 cursor-pointer transition active:scale-95"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Putar Video (Play)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setViewerMedia({
                            title: `Video Pembelajaran: ${currentBabData.video.judul}`,
                            fileName: `${currentBabData.video.judul}.mp4`,
                            fileSize: "Video Pembelajaran PAI",
                            videoUrl: currentBabData.video.source,
                            audioDuration: currentBabData.video.duration || "Bebas",
                            fileMimeType: "video/mp4",
                            tipePengumpulan: "File",
                            textContent: `Video Pembelajaran PAI: ${currentBabData.video.judul}\nBab: ${currentBabData.judul}\nDurasi: ${currentBabData.video.duration || "Bebas"}\nSumber: ${currentBabData.video.source}`
                          });
                          setIsViewerOpen(true);
                        }}
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-lg border border-slate-700 flex items-center gap-1 cursor-pointer transition"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Pemutar Penuh</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* KOTAK RINGKASAN & KESIMPULAN VIDEO PEMBELAJARAN SISWA */}
            <div id="kotak-ringkasan-video" className="mt-5 pt-4 border-t border-slate-100 space-y-3.5 text-left">
              {/* Box Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 shadow-xs">
                    <FileText className="w-4 h-4 text-emerald-700" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      Kotak Ringkasan & Kesimpulan Video
                      <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
                        Tugas Terintegrasi Guru
                      </span>
                    </h4>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Tuliskan intisari materi dan kesimpulan dari video di atas agar dapat dikirim dan dinilai oleh Guru PAI.
                    </span>
                  </div>
                </div>

                {/* Status Badges */}
                <div className="self-start sm:self-center flex items-center gap-1.5 shrink-0">
                  {existingVideoSummary ? (
                    existingVideoSummary.nilai !== undefined && existingVideoSummary.nilai !== null ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-black bg-emerald-100 text-emerald-950 border border-emerald-300 px-3 py-1 rounded-full shadow-xs">
                        <Award className="w-3.5 h-3.5 text-emerald-700" />
                        Sudah Dinilai: {existingVideoSummary.nilai}/100
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200 px-2.5 py-0.5 rounded-full">
                        <Clock className="w-3 h-3 text-amber-600" />
                        Menunggu Penilaian Guru
                      </span>
                    )
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-0.5 rounded-full">
                      Belum Mengirim Ringkasan
                    </span>
                  )}
                </div>
              </div>

              {/* Toast Feedback */}
              {summaryToast && (
                <div className="p-3 bg-emerald-800 text-white text-xs rounded-xl shadow-md flex items-center justify-between gap-2 animate-fadeIn border border-emerald-600">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-200 shrink-0" />
                    <span className="font-semibold">{summaryToast}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSummaryToast(null)}
                    className="text-emerald-200 hover:text-white text-xs font-bold px-1.5"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Teacher Evaluation Result Card (When Graded) */}
              {existingVideoSummary && existingVideoSummary.nilai !== undefined && existingVideoSummary.nilai !== null && (
                <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-50 via-teal-50/70 to-emerald-50/40 border border-emerald-200/90 shadow-xs space-y-2.5 animate-fadeIn">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/60 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold uppercase bg-emerald-700 text-white px-2.5 py-0.5 rounded-full">
                        Hasil Penilaian Guru
                      </span>
                      <span className="text-xs font-bold text-emerald-950 font-sans">
                        Pemeriksaan Ringkasan Video Materi
                      </span>
                    </div>
                    <div className="flex items-center gap-1 bg-white px-3 py-1 rounded-full border border-emerald-200 shadow-xs">
                      <span className="text-[10px] font-bold text-slate-500">Nilai Anda:</span>
                      <span className="text-sm font-black text-emerald-800">{existingVideoSummary.nilai}</span>
                      <span className="text-[10px] font-bold text-slate-400">/ 100</span>
                    </div>
                  </div>

                  {existingVideoSummary.komentarGuru && (
                    <div className="bg-white/95 p-3 rounded-lg border border-emerald-100 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 text-emerald-800 font-bold text-[10px] uppercase tracking-wide">
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                        Catatan & Masukan Pembinaan Guru PAI:
                      </div>
                      <p className="text-slate-700 font-medium italic leading-relaxed pl-5">
                        "{existingVideoSummary.komentarGuru}"
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* View Mode (Already Submitted & not in edit mode) */}
              {existingVideoSummary && !isEditingVideoSummary ? (
                <div className="bg-slate-50/70 rounded-xl border border-slate-200/80 p-4 space-y-3 animate-fadeIn">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 border-b border-slate-200/60 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-700">Teks Kesimpulan Siswa:</span>
                      <span>Dikumpulkan: {existingVideoSummary.tanggalKumpul}</span>
                    </div>
                    <span className="bg-slate-200/70 text-slate-700 px-2 py-0.5 rounded font-mono text-[9px]">
                      {existingVideoSummary.kontenTeks.split(/\s+/).filter(Boolean).length} kata
                    </span>
                  </div>

                  <div className="text-xs text-slate-800 font-medium leading-relaxed whitespace-pre-line bg-white p-3.5 rounded-lg border border-slate-200 shadow-xs">
                    {existingVideoSummary.kontenTeks}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition"
                    >
                      {copiedSummary ? (
                        <>
                          <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700 font-bold">Ringkasan Tersalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                          <span>Salin Catatan Ringkasan</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsEditingVideoSummary(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Perbarui / Edit Ringkasan
                    </button>
                  </div>
                </div>
              ) : (
                /* Form / Writing Mode (Empty or Edit Mode) */
                <form onSubmit={handleSubmitVideoSummary} className="space-y-3 animate-fadeIn">
                  {/* Guideline bar with prompt buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">
                        Panduan Ringkasan:
                      </span>
                      <span className="text-[10px] font-medium bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded-md">
                        1. Intisari Materi
                      </span>
                      <span className="text-[10px] font-medium bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded-md">
                        2. Hikmah Akhlak
                      </span>
                      <span className="text-[10px] font-medium bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded-md">
                        3. Pengamalan Sehari-hari
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleApplySummaryTemplate}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg transition"
                    >
                      <Sparkles className="w-3 h-3 text-emerald-600" />
                      Gunakan Format Rangka
                    </button>
                  </div>

                  {/* Textarea */}
                  <div className="space-y-1">
                    <textarea
                      rows={6}
                      value={videoSummaryDraft}
                      onChange={(e) => handleSaveSummaryDraft(e.target.value)}
                      placeholder="Tonton tayangan video di atas, kemudian tuliskan intisari materi pokok, hikmah yang dipetik, dan kesimpulan penerapannya dalam kehidupan sehari-hari di sini..."
                      className="w-full p-3.5 text-xs text-slate-800 bg-white rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition leading-relaxed font-medium placeholder:text-slate-400"
                    />
                    
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-slate-400 font-mono">
                      <span>
                        {videoSummaryDraft.trim().split(/\s+/).filter(Boolean).length} kata • {videoSummaryDraft.length} karakter
                        {videoSummaryDraft.trim().split(/\s+/).filter(Boolean).length < 10 && (
                          <span className="text-amber-600 font-sans ml-2 font-semibold">
                            (Disarankan minimal 10 kata agar ringkasan berbobot)
                          </span>
                        )}
                      </span>
                      <span className="text-slate-400 font-sans italic">
                        Draft otomatis tersimpan di peramban Anda
                      </span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    {isEditingVideoSummary && existingVideoSummary && (
                      <button
                        type="button"
                        onClick={handleCancelEditSummary}
                        className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg transition"
                      >
                        Batal
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={!videoSummaryDraft.trim() || videoSummaryDraft.trim().length < 15}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition shadow-sm ${
                        !videoSummaryDraft.trim() || videoSummaryDraft.trim().length < 15
                          ? "bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-200"
                          : "bg-emerald-700 hover:bg-emerald-800 text-white shadow-emerald-800/10 active:scale-98"
                      }`}
                    >
                      <Send className="w-3.5 h-3.5" />
                      {existingVideoSummary ? "Simpan & Kirim Pembaruan Ringkasan ke Guru" : "Kirim Ringkasan ke Guru PAI"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
        )}

        {/* Soal LKPD Guru Section (Kurikulum Merdeka) */}
        {(lmsContentFilter === "semua" || lmsContentFilter === "lkpd") && (
          <SoalLKPDGuru
            bab={currentBabData}
            siswa={siswa}
            onUpdateBabPelajaran={onUpdateBabPelajaran}
            allBabPelajaran={babPelajaran}
            onAddSubmission={onAddSubmission}
            savedQuizScore={savedScores[currentBabData.id] ? {
              score: savedScores[currentBabData.id].score,
              tanggal: savedScores[currentBabData.id].submittedAt
            } : undefined}
            onSaveQuizScore={handleSaveQuizScoreFromLkpd}
          />
        )}

        {/* Kuis Pilihan Ganda Interaktif Section (Siswa) */}
        {(lmsContentFilter === "semua" || lmsContentFilter === "kuis") && (
        <div className="bg-gradient-to-br from-indigo-50/60 via-white to-emerald-50/30 rounded-2xl border border-indigo-100/90 p-6 shadow-sm space-y-6 animate-fadeIn">
          {/* LKPD Integration Banner */}
          <div className="bg-white/80 border border-emerald-200/80 p-3 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-xs">
            <div className="flex items-center gap-2 text-emerald-950 font-semibold">
              <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>Kuis pilihan ganda ini sinkron dengan Lembar Kerja Peserta Didik (LKPD) dari Guru PAI.</span>
            </div>
            <button
              type="button"
              onClick={() => setLmsContentFilter("lkpd")}
              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg shrink-0 text-[11px] transition shadow-xs flex items-center gap-1.5 w-fit"
            >
              <span>Buka Soal LKPD Lengkap (Esai &amp; Diskusi)</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {/* Section Header */}
          <div className="border-b border-slate-100 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-left">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-700 text-white rounded-xl shadow-sm">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span>Kuis LMS Interaktif Bab {currentBabData.judul.split(":")[1]?.trim() || currentBabData.judul}</span>
                  <span className="bg-emerald-100 text-emerald-800 text-[9px] font-black px-2 py-0.5 rounded-full border border-emerald-200 uppercase">
                    Kurikulum Merdeka
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 font-medium leading-normal mt-0.5">
                  Kerjakan latihan kuis pilihan ganda yang telah disiapkan oleh Guru PAI untuk menguji pemahaman materi bab ini.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {quizSubmitted ? (
                <span className={`text-[11px] font-black px-4 py-1.5 rounded-full border shadow-sm flex items-center gap-1.5 ${
                  quizScore !== null && quizScore >= 75
                    ? "bg-emerald-100 border-emerald-300 text-emerald-900"
                    : "bg-amber-100 border-amber-300 text-amber-900"
                }`}>
                  Nilai Anda: {quizScore} / 100
                </span>
              ) : (
                <span className="text-[10px] font-extrabold uppercase bg-indigo-50 text-indigo-800 px-3.5 py-1.5 rounded-full border border-indigo-200">
                  {currentBabData.soalList && currentBabData.soalList.length > 0
                    ? `${currentBabData.soalList.length} Soal Ditampilkan`
                    : "Belum Ada Soal"}
                </span>
              )}
            </div>
          </div>

          {/* Empty state if no questions yet */}
          {(!currentBabData.soalList || currentBabData.soalList.length === 0) && (
            <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-6 text-center space-y-2">
              <HelpCircle className="w-8 h-8 text-amber-600 mx-auto" />
              <h4 className="text-xs font-bold text-slate-800">
                Belum Ada Soal Kuis Terlampir pada Bab Ini
              </h4>
              <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                Guru PAI belum melampirkan latihan kuis pilihan ganda untuk bab ini. Silakan pelajari bahan bacaan atau video materi terlebih dahulu.
              </p>
            </div>
          )}

          {/* Score Message celebration */}
          {quizSubmitted && quizScore !== null && (
            <div className={`p-4 rounded-xl border flex items-start gap-3 text-left ${
              quizScore >= 75
                ? "bg-emerald-50/80 border-emerald-200 text-emerald-900"
                : "bg-amber-50/80 border-amber-200 text-amber-900"
            }`}>
              <Sparkles className={`w-5 h-5 shrink-0 ${quizScore >= 75 ? "text-emerald-700" : "text-amber-700"}`} />
              <div className="space-y-1">
                <span className="text-xs font-black">
                  {quizScore >= 75 ? "Maa Sha Allah! Luar Biasa!" : "Belajar Lagi Yuk!"}
                </span>
                <p className="text-[11px] font-semibold leading-relaxed opacity-90">
                  {quizScore >= 75
                    ? "Anda telah memahami materi bab ini dengan sangat baik. Pelajari pembahasan kunci jawaban di bawah untuk memperdalam ilmu!"
                    : "Jangan berkecil hati. Periksa pembahasan tiap soal di bawah untuk mempelajari letak kesalahanmu, lalu coba lagi!"}
                </p>
              </div>
            </div>
          )}

          {/* Questions List */}
          {currentBabData.soalList && currentBabData.soalList.length > 0 && (
            <div className="space-y-5 text-left">
              {currentBabData.soalList.map((soal, sIdx) => {
                const selectedAns = studentAnswers[soal.id];
                const isCorrect = selectedAns === soal.jawabanBenar;

                return (
                  <div key={soal.id} className="p-4.5 rounded-xl bg-white border border-slate-200 shadow-sm space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-indigo-700 bg-indigo-50 border border-indigo-100 w-6 h-6 rounded-lg flex items-center justify-center shrink-0">
                          {sIdx + 1}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500">
                          Soal {sIdx + 1} dari {currentBabData.soalList.length}
                        </span>
                      </div>

                      {/* Difficulty Level Tag */}
                      {soal.tingkatKesulitan && (
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border flex items-center gap-1 w-fit ${
                          soal.tingkatKesulitan === "HOTS"
                            ? "bg-rose-50 text-rose-800 border-rose-200"
                            : soal.tingkatKesulitan === "Sedang"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-emerald-50 text-emerald-800 border-emerald-200"
                        }`}>
                          {soal.tingkatKesulitan === "HOTS" ? "🔴 HOTS (Analisis & Kasus)" : soal.tingkatKesulitan === "Sedang" ? "🟡 Standar Penerapan" : "🟢 Tingkat Dasar"}
                        </span>
                      )}
                    </div>

                    <h4 className="text-xs font-bold text-slate-800 leading-relaxed">
                      {soal.pertanyaan}
                    </h4>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {["A", "B", "C", "D"].map((optLetter, optIdx) => {
                        const optText = soal.pilihan[optIdx] || "";
                        const isThisSelected = selectedAns === optLetter;
                        const isThisCorrectOption = soal.jawabanBenar === optLetter;

                        let btnStyle = "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100/80";
                        if (quizSubmitted) {
                          if (isThisCorrectOption) {
                            btnStyle = "bg-emerald-100/80 border-emerald-400 text-emerald-950 font-bold shadow-sm";
                          } else if (isThisSelected && !isCorrect) {
                            btnStyle = "bg-rose-50 border-rose-300 text-rose-900";
                          } else {
                            btnStyle = "bg-slate-50/60 border-slate-100 text-slate-400 opacity-60";
                          }
                        } else if (isThisSelected) {
                          btnStyle = "bg-indigo-600 border-indigo-600 text-white font-bold shadow-sm";
                        }

                        return (
                          <button
                            key={optLetter}
                            type="button"
                            disabled={quizSubmitted}
                            onClick={() => setStudentAnswers({ ...studentAnswers, [soal.id]: optLetter })}
                            className={`p-3 text-xs rounded-xl border flex items-center justify-between text-left transition ${btnStyle}`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 pr-2">
                              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-black shrink-0 ${
                                isThisSelected && !quizSubmitted
                                  ? "bg-white text-indigo-800"
                                  : isThisCorrectOption && quizSubmitted
                                  ? "bg-emerald-700 text-white"
                                  : isThisSelected && quizSubmitted && !isCorrect
                                  ? "bg-rose-600 text-white"
                                  : "bg-slate-200 text-slate-600"
                              }`}>
                                {optLetter}
                              </span>
                              <span className="truncate">{optText}</span>
                            </div>

                            {quizSubmitted && (
                              <div className="shrink-0">
                                {isThisCorrectOption && (
                                  <Check className="w-4 h-4 text-emerald-800 stroke-[3]" />
                                )}
                                {isThisSelected && !isCorrect && isThisCorrectOption === false && (
                                  <XCircle className="w-4 h-4 text-rose-600" />
                                )}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Pembahasan & Penjelasan Kunci Jawaban when quiz is submitted */}
                    {quizSubmitted && (
                      <div className="mt-2 p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1 text-left">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
                          <Info className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span>Pembahasan & Kunci Jawaban (Pilihan {soal.jawabanBenar}):</span>
                        </div>
                        <p className="text-[11px] text-slate-600 font-medium leading-relaxed pl-5">
                          {soal.pembahasan || `Jawaban yang tepat adalah opsi ${soal.jawabanBenar}.`}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Quiz submission button / restart button */}
          {currentBabData.soalList && currentBabData.soalList.length > 0 && (
            <div className="pt-2 flex items-center justify-end gap-3">
              {quizSubmitted ? (
                <button
                  type="button"
                  onClick={handleResetQuiz}
                  className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition flex items-center gap-1.5"
                >
                  Coba Kerjakan Ulang Kuis Ini
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleQuizSubmit}
                  className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black rounded-xl shadow-md hover:shadow-lg transition flex items-center gap-2"
                >
                  <CheckCircle className="w-4 h-4" />
                  Kirim & Koreksi Jawaban
                </button>
              )}
            </div>
          )}
        </div>
        )}

        {/* Tasks and submission console */}
        {(lmsContentFilter === "semua" || lmsContentFilter === "tugas") && (
        <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
            Daftar Tugas LMS Bab Ini
          </h3>

          <div className="space-y-4">
            {/* Featured Video Summary Task Item */}
            <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-50/60 to-teal-50/40 border border-emerald-200/80 space-y-2 text-left shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9px] font-extrabold uppercase bg-emerald-700 text-white px-2 py-0.5 rounded-full">
                      Tugas Video
                    </span>
                    <h4 className="text-xs font-bold text-slate-900">
                      Ringkasan & Kesimpulan Video: {currentBabData.video.judul}
                    </h4>
                  </div>
                  <span className="text-[10px] text-slate-500 block">
                    Media Video Pembelajaran ({currentBabData.video.duration || "PAI"}) • Dikerjakan langsung di kotak ringkasan
                  </span>
                </div>

                <div className="self-start sm:self-center flex items-center gap-1.5">
                  {existingVideoSummary ? (
                    <>
                      <span className="inline-flex items-center gap-0.5 text-[9px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-full">
                        <CheckCircle className="w-3 h-3 text-emerald-600" />
                        Sudah Dikumpul
                      </span>
                      {existingVideoSummary.nilai !== undefined && existingVideoSummary.nilai !== null ? (
                        <span className="text-[10px] font-extrabold bg-amber-400 text-emerald-950 px-2.5 py-1 rounded-full shadow-xs">
                          Nilai Guru: {existingVideoSummary.nilai}/100 ⭐
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                          Menunggu Penilaian Guru
                        </span>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const el = document.getElementById("kotak-ringkasan-video");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                      }}
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded-lg transition shadow-xs"
                    >
                      Tulis Ringkasan ↑
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-600 font-medium pt-1 border-t border-emerald-100/60">
                <span>Tugas menuliskan intisari materi dan kesimpulan di bawah video pembelajaran.</span>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById("kotak-ringkasan-video");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="text-emerald-700 hover:text-emerald-800 font-bold hover:underline shrink-0 ml-2"
                >
                  {existingVideoSummary ? "Lihat / Edit di Bawah Video ↑" : "Buka Kotak Ringkasan ↑"}
                </button>
              </div>
            </div>

            {tasksForActiveBab.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4 bg-slate-50 rounded-xl">
                Tidak ada tugas dokumen/audio tambahan untuk Bab ini di LMS.
              </p>
            ) : (
              tasksForActiveBab.map((task) => {
                const subObj = getSubmissionForTask(task.id);
                const isSubmitting = activeTaskToSubmit === task.id;

                return (
                  <div key={task.id} className="p-4 rounded-xl bg-slate-50/50 border border-slate-100 space-y-3 text-left">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-slate-900">{task.judul}</h4>
                        <span className="text-[10px] text-slate-400 block mt-0.5">Batas Pengumpulan: {task.deadline}</span>
                      </div>

                      {subObj ? (
                        <div className="self-start sm:self-center flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-100 px-2 py-0.5 rounded-full">
                            <CheckCircle className="w-3 h-3 text-emerald-600" />
                            Sudah Dikumpul
                          </span>
                          {subObj.nilai !== undefined ? (
                            <span className="text-[10px] font-extrabold bg-amber-400 text-emerald-950 px-2 py-0.5 rounded-full">
                              Nilai: {subObj.nilai}
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                              Menunggu Penilaian
                            </span>
                          )}

                          {/* Tombol Lihat / Putar Berkas Pengumpulan Siswa */}
                          <button
                            type="button"
                            onClick={() => handleViewSubmittedWork(subObj, task)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-1 transition cursor-pointer shadow-2xs hover:scale-105 active:scale-95 ${
                              subObj.tipePengumpulan === "Audio"
                                ? "bg-purple-600 hover:bg-purple-700 text-white"
                                : subObj.tipePengumpulan === "File"
                                ? "bg-blue-600 hover:bg-blue-700 text-white"
                                : "bg-emerald-600 hover:bg-emerald-700 text-white"
                            }`}
                            title="Buka / putar berkas yang telah dikumpulkan"
                          >
                            {subObj.tipePengumpulan === "Audio" ? (
                              <>
                                <Play className="w-3 h-3 fill-white" />
                                <span>Putar Audio Setoran</span>
                              </>
                            ) : subObj.tipePengumpulan === "File" ? (
                              <>
                                <Eye className="w-3 h-3" />
                                <span>Lihat File Tugas</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3 h-3" />
                                <span>Baca Jawaban</span>
                              </>
                            )}
                          </button>
                        </div>
                      ) : (
                        !isSubmitting && (
                          <button
                            onClick={() => {
                              setActiveTaskToSubmit(task.id);
                              setRecordedAudioFile(null);
                            }}
                            className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded-lg transition"
                          >
                            Kerjakan Tugas &rarr;
                          </button>
                        )
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500 leading-relaxed font-semibold">
                      {task.deskripsi}
                    </p>

                    {/* Lampiran Panduan Guru jika tersedia */}
                    {task.filePendukung && (
                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-[10px] font-bold text-slate-400 uppercase">Lampiran Guru:</span>
                        <button
                          type="button"
                          onClick={() => handleViewTaskAttachment(task)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-200 transition cursor-pointer"
                        >
                          <Eye className="w-3 h-3 text-emerald-600" />
                          <span>Lihat File: {task.filePendukung}</span>
                        </button>
                      </div>
                    )}

                    {/* SUBMISSION FORM CONSOLE */}
                    {isSubmitting && (
                      <form onSubmit={handleTaskSubmit} className="pt-4 border-t border-slate-200/60 space-y-4 animate-fadeIn">
                        <div className="bg-emerald-50/30 p-3 rounded-xl border border-emerald-100/50 flex flex-col gap-2">
                          <span className="text-[10px] font-bold text-slate-400 uppercase">
                            Pilih Metode Pengumpulan:
                          </span>
                          <div className="flex gap-2">
                            {(["Teks", "File", "Audio"] as const).map((t) => (
                              <button
                                key={t}
                                type="button"
                                onClick={() => setSubmissionType(t)}
                                className={`px-3 py-1 text-[10px] font-bold rounded transition border ${
                                  submissionType === t
                                    ? "bg-emerald-700 text-white border-emerald-700"
                                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                                }`}
                              >
                                {t === "Teks" ? "Ketik Jawaban" : t === "File" ? "Unggah Lembar Kerja" : "Rekam Suara (Setoran Hafalan)"}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* SUBMISSION INTERACTIVE INTERFACES */}
                        {submissionType === "Teks" ? (
                          <div className="space-y-1">
                            <label className="block text-[10px] text-slate-400 font-bold uppercase">
                              Jawaban Teks Anda:
                            </label>
                            <textarea
                              required
                              placeholder="Ketikkan lembar jawaban tugas Anda secara terperinci di sini..."
                              value={textAnswer}
                              onChange={(e) => setTextAnswer(e.target.value)}
                              className="w-full p-3 rounded-xl border border-slate-200 focus:outline-none bg-white text-xs text-slate-800 min-h-[100px]"
                            />
                          </div>
                        ) : submissionType === "File" ? (
                          <div className="space-y-3">
                            <label className="block text-[10px] text-slate-400 font-bold uppercase">
                              Unggah Dokumen / Foto Folio / Berkas:
                            </label>

                            <input
                              ref={realFileInputRef}
                              type="file"
                              accept="image/*,audio/*,video/*,.pdf,.doc,.docx,.xlsx"
                              onChange={handleRealFileSelect}
                              className="hidden"
                            />

                            <div
                              className="border-2 border-dashed border-slate-200 hover:border-emerald-500/50 rounded-xl p-6 bg-white text-center cursor-pointer transition flex flex-col items-center justify-center space-y-2 group"
                              onClick={() => realFileInputRef.current?.click()}
                            >
                              <Upload className="w-8 h-8 text-slate-300 group-hover:text-emerald-600 transition" />
                              <span className="text-xs font-bold text-slate-700">
                                {selectedFileName ? `Terpilih: ${selectedFileName}` : "Klik untuk memilih berkas dari perangkat Anda"}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {fileSize ? `Ukuran: ${fileSize}` : "Mendukung JPG, PNG, PDF, Audio, Video, Word maks 15MB"}
                              </span>
                            </div>

                            {/* Pratinjau Berkas Terpilih dengan Tombol Lihat / Putar */}
                            {selectedFileName && (
                              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs animate-fadeIn">
                                <div className="flex items-center gap-2 truncate">
                                  <span className="text-emerald-700 font-black">✔ Berkas Siap:</span>
                                  <span className="font-bold text-slate-800 truncate">{selectedFileName}</span>
                                  <span className="text-slate-400 font-mono text-[10px]">({fileSize || "1.4 MB"})</span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={handlePreviewCurrentSelection}
                                    className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer transition shadow-2xs"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>Lihat / Putar Berkas</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => realFileInputRef.current?.click()}
                                    className="text-[10px] font-bold text-slate-600 hover:underline cursor-pointer"
                                  >
                                    Ganti
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          /* EXTRAORDINARY VOICE RECORDER SIMULATOR */
                          <div className="p-4 rounded-xl bg-slate-900 text-white space-y-4">
                            <div className="flex items-center justify-between border-b border-white/10 pb-2">
                              <span className="text-[10px] font-bold uppercase text-emerald-400 flex items-center gap-1.5">
                                <span className={`w-2 h-2 rounded-full bg-red-600 ${isRecording ? "animate-pulse" : ""}`}></span>
                                Perekam Suara Hafalan PAI (Setoran Hafalan)
                              </span>
                              {isRecording && (
                                <span className="text-xs font-mono font-bold text-red-500">
                                  Recording: {String(Math.floor(recordingSeconds / 60)).padStart(2, "0")}:{String(recordingSeconds % 60).padStart(2, "0")}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center justify-center gap-4 py-3">
                              {!isRecording && !recordedAudioFile ? (
                                <button
                                  type="button"
                                  onClick={handleStartRecording}
                                  className="w-14 h-14 rounded-full bg-emerald-600 text-white flex items-center justify-center hover:bg-emerald-700 hover:scale-105 active:scale-95 transition"
                                  title="Mulai Rekam"
                                >
                                  <Mic className="w-6 h-6 fill-white" />
                                </button>
                              ) : isRecording ? (
                                <button
                                  type="button"
                                  onClick={handleStopRecording}
                                  className="w-14 h-14 rounded-full bg-red-600 text-white flex items-center justify-center hover:bg-red-700 hover:scale-105 active:scale-95 transition"
                                  title="Berhenti & Simpan"
                                >
                                  <Square className="w-5 h-5 fill-white" />
                                </button>
                              ) : (
                                /* Audio Saved Preview controls */
                                <div className="w-full space-y-3">
                                  <div className="flex items-center gap-3 bg-white/5 p-3 rounded-xl border border-white/5">
                                    <button
                                      type="button"
                                      onClick={handlePlayPreviewToggle}
                                      className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center"
                                    >
                                      {isPlayingPreview ? (
                                        <Pause className="w-4 h-4 fill-white" />
                                      ) : (
                                        <Play className="w-4 h-4 fill-white ml-0.5" />
                                      )}
                                    </button>
                                    <div className="flex-1 space-y-1">
                                      <span className="block text-[10px] text-slate-300 font-bold">setoran_suara_ad_duha_simulated.mp3</span>
                                      <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                                        <div className="h-full bg-emerald-400" style={{ width: `${previewProgress}%` }}></div>
                                      </div>
                                    </div>
                                    <span className="text-[10px] font-mono font-bold text-slate-300">{recordedAudioFile}</span>
                                  </div>

                                  <div className="flex justify-center">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRecordedAudioFile(null);
                                        setPreviewProgress(0);
                                      }}
                                      className="text-[10px] font-bold text-red-400 hover:text-red-500 underline"
                                    >
                                      Hapus & Rekam Ulang
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>

                            <p className="text-[10px] text-slate-400 text-center leading-relaxed font-semibold">
                              Pelafalan Juz Amma terekam secara kompresi tinggi (.mp3) untuk menjaga kejernihan suara saat diulas pak guru.
                            </p>
                          </div>
                        )}

                        <div className="flex justify-end gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setActiveTaskToSubmit("")}
                            className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-50 transition"
                          >
                            Batal
                          </button>
                          <button
                            type="submit"
                            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg transition shadow-md"
                          >
                            Kirim Jawaban Ke LMS
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
        )}
      </div>

      {/* Universal Media File Viewer & Player Modal */}
      <MediaFileViewerModal
        isOpen={isViewerOpen}
        onClose={() => setIsViewerOpen(false)}
        data={viewerMedia}
      />
    </div>
  );
}
