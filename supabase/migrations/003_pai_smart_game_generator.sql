-- ============================================================================
-- PAI SMART GAME GENERATOR - UPT SMPN 2 REBANG TANGKAS
-- Skema Database Supabase (10 Tabel Utama + Relasi + RLS + Storage)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper: Cek apakah user saat ini adalah Guru/Admin
CREATE OR REPLACE FUNCTION public.is_pai_game_teacher()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('guru', 'admin')
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL DEFAULT 'siswa' CHECK (role IN ('guru', 'siswa', 'admin')),
  class_id UUID,
  grade_level TEXT CHECK (grade_level IN ('VII', 'VIII', 'IX')),
  avatar_url TEXT,
  total_points INTEGER NOT NULL DEFAULT 0,
  player_level TEXT NOT NULL DEFAULT 'Pemula',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS grade_level TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS total_points INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS player_level TEXT NOT NULL DEFAULT 'Pemula';

-- 2. CLASSES
CREATE TABLE IF NOT EXISTS public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_name TEXT NOT NULL,
  grade_level TEXT NOT NULL CHECK (grade_level IN ('VII', 'VIII', 'IX')),
  academic_year TEXT NOT NULL DEFAULT '2025/2026',
  homeroom_teacher TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_name, academic_year)
);

-- 3. PAI_MATERIALS
CREATE TABLE IF NOT EXISTS public.pai_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  subject_name TEXT NOT NULL DEFAULT 'Pendidikan Agama Islam',
  grade_level TEXT NOT NULL CHECK (grade_level IN ('VII', 'VIII', 'IX')),
  phase TEXT NOT NULL DEFAULT 'D' CHECK (phase IN ('D', 'E')),
  semester TEXT NOT NULL CHECK (semester IN ('Ganjil', 'Genap')),
  title TEXT NOT NULL,
  sub_material TEXT NOT NULL,
  learning_objective TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'Sedang' CHECK (difficulty IN ('Mudah', 'Sedang', 'Sulit')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. GAMES
CREATE TABLE IF NOT EXISTS public.games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id UUID REFERENCES public.pai_materials(id) ON DELETE CASCADE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  game_type TEXT NOT NULL CHECK (
    game_type IN (
      'quiz_challenge',
      'crossword',
      'memory_card',
      'drag_drop',
      'islamic_adventure',
      'wheel_of_islam',
      'all'
    )
  ),
  grade_level TEXT NOT NULL CHECK (grade_level IN ('VII', 'VIII', 'IX')),
  phase TEXT NOT NULL DEFAULT 'D' CHECK (phase IN ('D', 'E')),
  semester TEXT NOT NULL CHECK (semester IN ('Ganjil', 'Genap')),
  difficulty TEXT NOT NULL DEFAULT 'Sedang' CHECK (difficulty IN ('Mudah', 'Sedang', 'Sulit')),
  question_count INTEGER NOT NULL DEFAULT 10,
  duration_minutes INTEGER NOT NULL DEFAULT 10,
  thumbnail_url TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. GAME_QUESTIONS (Kunci jawaban & pembahasan tersimpan terpisah dan dilindungi RLS)
CREATE TABLE IF NOT EXISTS public.game_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  game_mode TEXT NOT NULL CHECK (
    game_mode IN (
      'quiz_challenge',
      'crossword',
      'memory_card',
      'drag_drop',
      'islamic_adventure',
      'wheel_of_islam'
    )
  ),
  question_order INTEGER NOT NULL DEFAULT 1,
  difficulty TEXT NOT NULL DEFAULT 'Sedang' CHECK (difficulty IN ('Mudah', 'Sedang', 'Sulit')),
  category TEXT,
  prompt_text TEXT NOT NULL,
  arabic_text TEXT,
  transliteration TEXT,
  translation TEXT,
  options_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  correct_answer JSONB NOT NULL,
  explanation TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 10,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. GAME_ASSIGNMENTS (Penugasan ke kelas beserta jadwal mulai & selesai)
CREATE TABLE IF NOT EXISTS public.game_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  class_id UUID REFERENCES public.classes(id) ON DELETE CASCADE,
  target_grade TEXT NOT NULL CHECK (target_grade IN ('VII', 'VIII', 'IX', 'SEMUA')),
  target_class_name TEXT NOT NULL DEFAULT 'SEMUA',
  start_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  end_date TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. GAME_SESSIONS
CREATE TABLE IF NOT EXISTS public.game_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  student_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_identifier TEXT NOT NULL,
  student_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  game_mode TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  duration_seconds INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed'))
);

-- 8. GAME_ANSWERS
CREATE TABLE IF NOT EXISTS public.game_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  question_id UUID REFERENCES public.game_questions(id) ON DELETE SET NULL,
  question_key TEXT NOT NULL,
  submitted_answer JSONB NOT NULL,
  is_correct BOOLEAN NOT NULL DEFAULT false,
  points_earned INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. GAME_SCORES (Hanya dapat ditulis oleh server tervalidasi / guru, tidak bisa diubah siswa)
CREATE TABLE IF NOT EXISTS public.game_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL UNIQUE REFERENCES public.game_sessions(id) ON DELETE CASCADE,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  student_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_identifier TEXT NOT NULL,
  student_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  game_mode TEXT NOT NULL,
  total_questions INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  final_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
  base_points INTEGER NOT NULL DEFAULT 0,
  speed_bonus INTEGER NOT NULL DEFAULT 0,
  completion_bonus INTEGER NOT NULL DEFAULT 0,
  total_points INTEGER NOT NULL DEFAULT 0,
  star_tier TEXT NOT NULL DEFAULT 'perunggu' CHECK (star_tier IN ('emas', 'perak', 'perunggu')),
  time_spent_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. ACHIEVEMENTS
CREATE TABLE IF NOT EXISTS public.achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_identifier TEXT NOT NULL,
  badge_code TEXT NOT NULL,
  badge_name TEXT NOT NULL,
  badge_description TEXT,
  star_tier TEXT CHECK (star_tier IN ('emas', 'perak', 'perunggu')),
  points_awarded INTEGER NOT NULL DEFAULT 0,
  earned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_identifier, badge_code)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_pai_games_grade ON public.games(grade_level, is_published);
CREATE INDEX IF NOT EXISTS idx_pai_game_questions_game ON public.game_questions(game_id, game_mode);
CREATE INDEX IF NOT EXISTS idx_pai_game_assignments_game ON public.game_assignments(game_id, target_grade, is_active);
CREATE INDEX IF NOT EXISTS idx_pai_game_scores_game ON public.game_scores(game_id, final_score DESC);
CREATE INDEX IF NOT EXISTS idx_pai_game_scores_student ON public.game_scores(student_identifier, created_at DESC);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pai_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;

-- Profiles: Baca profil sendiri atau guru membaca semua
DROP POLICY IF EXISTS "pai_profiles_read" ON public.profiles;
CREATE POLICY "pai_profiles_read" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_pai_game_teacher());

-- Materials: Guru kelola penuh sesuai pembuat/kewenangan, siswa baca materi terpublikasi
DROP POLICY IF EXISTS "pai_materials_teacher" ON public.pai_materials;
CREATE POLICY "pai_materials_teacher" ON public.pai_materials
  FOR ALL TO authenticated
  USING (public.is_pai_game_teacher() AND (created_by IS NULL OR created_by = auth.uid()))
  WITH CHECK (public.is_pai_game_teacher());

DROP POLICY IF EXISTS "pai_materials_student_read" ON public.pai_materials;
CREATE POLICY "pai_materials_student_read" ON public.pai_materials
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.games g
      WHERE g.material_id = pai_materials.id AND g.is_published = true
    )
  );

-- Games: Guru kelola miliknya, siswa hanya lihat game published yang ditugaskan ke kelasnya
DROP POLICY IF EXISTS "pai_games_teacher_manage" ON public.games;
CREATE POLICY "pai_games_teacher_manage" ON public.games
  FOR ALL TO authenticated
  USING (public.is_pai_game_teacher() AND (created_by IS NULL OR created_by = auth.uid()))
  WITH CHECK (public.is_pai_game_teacher());

DROP POLICY IF EXISTS "pai_games_student_assigned" ON public.games;
CREATE POLICY "pai_games_student_assigned" ON public.games
  FOR SELECT TO authenticated
  USING (
    is_published = true
    AND EXISTS (
      SELECT 1
      FROM public.game_assignments ga
      JOIN public.profiles p ON p.id = auth.uid()
      WHERE ga.game_id = games.id
        AND ga.is_active = true
        AND NOW() BETWEEN ga.start_date AND ga.end_date
        AND (ga.target_grade = 'SEMUA' OR ga.target_grade = p.grade_level)
    )
  );

-- Game Questions: KETAT! Siswa TIDAK BOLEH membaca langsung agar correct_answer tidak bocor sebelum selesai.
DROP POLICY IF EXISTS "pai_game_questions_teacher_only" ON public.game_questions;
CREATE POLICY "pai_game_questions_teacher_only" ON public.game_questions
  FOR ALL TO authenticated
  USING (public.is_pai_game_teacher())
  WITH CHECK (public.is_pai_game_teacher());

-- Game Assignments: Guru kelola, siswa lihat penugasan aktif untuk kelasnya
DROP POLICY IF EXISTS "pai_game_assignments_teacher" ON public.game_assignments;
CREATE POLICY "pai_game_assignments_teacher" ON public.game_assignments
  FOR ALL TO authenticated
  USING (public.is_pai_game_teacher())
  WITH CHECK (public.is_pai_game_teacher());

DROP POLICY IF EXISTS "pai_game_assignments_student" ON public.game_assignments;
CREATE POLICY "pai_game_assignments_student" ON public.game_assignments
  FOR SELECT TO authenticated
  USING (
    is_active = true
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (game_assignments.target_grade = 'SEMUA' OR game_assignments.target_grade = p.grade_level)
    )
  );

-- Game Sessions & Answers: Siswa baca sesi miliknya, guru baca semua
DROP POLICY IF EXISTS "pai_game_sessions_read" ON public.game_sessions;
CREATE POLICY "pai_game_sessions_read" ON public.game_sessions
  FOR SELECT TO authenticated
  USING (student_id = auth.uid() OR public.is_pai_game_teacher());

DROP POLICY IF EXISTS "pai_game_answers_read" ON public.game_answers;
CREATE POLICY "pai_game_answers_read" ON public.game_answers
  FOR SELECT TO authenticated
  USING (
    public.is_pai_game_teacher()
    OR EXISTS (
      SELECT 1 FROM public.game_sessions gs
      WHERE gs.id = game_answers.session_id
        AND gs.student_id = auth.uid()
        AND gs.status = 'completed'
    )
  );

-- Game Scores: Siswa dapat melihat papan peringkat & skornya, tetapi TIDAK BOLEH INSERT/UPDATE/DELETE langsung (validasi server)
DROP POLICY IF EXISTS "pai_game_scores_read_all" ON public.game_scores;
CREATE POLICY "pai_game_scores_read_all" ON public.game_scores
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "pai_game_scores_teacher_manage" ON public.game_scores;
CREATE POLICY "pai_game_scores_teacher_manage" ON public.game_scores
  FOR ALL TO authenticated
  USING (public.is_pai_game_teacher())
  WITH CHECK (public.is_pai_game_teacher());

-- Achievements: Siswa baca miliknya / leaderboard, penulisan melalui server/guru
DROP POLICY IF EXISTS "pai_achievements_read_all" ON public.achievements;
CREATE POLICY "pai_achievements_read_all" ON public.achievements
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "pai_achievements_teacher_manage" ON public.achievements;
CREATE POLICY "pai_achievements_teacher_manage" ON public.achievements
  FOR ALL TO authenticated
  USING (public.is_pai_game_teacher())
  WITH CHECK (public.is_pai_game_teacher());

-- Supabase Storage Bucket untuk aset gambar game PAI
INSERT INTO storage.buckets (id, name, public)
VALUES ('pai-game-assets', 'pai-game-assets', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "pai_game_assets_public_read" ON storage.objects;
CREATE POLICY "pai_game_assets_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'pai-game-assets');

DROP POLICY IF EXISTS "pai_game_assets_teacher_upload" ON storage.objects;
CREATE POLICY "pai_game_assets_teacher_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'pai-game-assets' AND public.is_pai_game_teacher());
