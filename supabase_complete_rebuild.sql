-- ==========================================================================
-- FLUX UP - COMPLETE DATABASE REBUILD & ZERO-FAIL LEADERBOARD SYSTEM
-- Run this in: Supabase Dashboard > SQL Editor > New Query > Run
-- ==========================================================================

-- 1. DROP EXISTING CONFLICTING TRIGGERS & FUNCTIONS (Fresh Clean Start)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;
DROP FUNCTION IF EXISTS public.upsert_player_profile CASCADE;
DROP FUNCTION IF EXISTS public.get_global_leaderboard CASCADE;

-- 2. Create Profiles Table (Stores player reps, wins, streaks, ranks & avatars)
CREATE TABLE IF NOT EXISTS public.profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Player',
  avatar_url TEXT DEFAULT 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80',
  email TEXT,
  total_reps INTEGER DEFAULT 0,
  wins INTEGER DEFAULT 0,
  max_reps_match INTEGER DEFAULT 0,
  total_time_sec INTEGER DEFAULT 0,
  best_streak INTEGER DEFAULT 0,
  win_streak INTEGER DEFAULT 0,
  best_solo_reps INTEGER DEFAULT 0,
  best_solo_time INTEGER DEFAULT 0,
  total_solo_sessions INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Create Rooms Table (For live 1v1 multiplayer matchmaking)
CREATE TABLE IF NOT EXISTS public.rooms (
  id TEXT PRIMARY KEY,
  host_id TEXT NOT NULL,
  host_name TEXT NOT NULL,
  host_avatar TEXT,
  guest_id TEXT,
  guest_name TEXT,
  guest_avatar TEXT,
  status TEXT DEFAULT 'WAITING',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Grant Explicit Table Permissions to anon and authenticated roles
GRANT ALL ON TABLE public.profiles TO anon, authenticated, postgres, service_role;
GRANT ALL ON TABLE public.rooms TO anon, authenticated, postgres, service_role;

-- 5. Row Level Security Policies for PROFILES Table (Full Read/Write Access)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public select profiles" ON public.profiles;
CREATE POLICY "Public select profiles" ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert profiles" ON public.profiles;
CREATE POLICY "Public insert profiles" ON public.profiles FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public update profiles" ON public.profiles;
CREATE POLICY "Public update profiles" ON public.profiles FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public delete profiles" ON public.profiles;
CREATE POLICY "Public delete profiles" ON public.profiles FOR DELETE USING (true);

-- 6. Row Level Security Policies for ROOMS Table
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public select rooms" ON public.rooms;
CREATE POLICY "Public select rooms" ON public.rooms FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert rooms" ON public.rooms;
CREATE POLICY "Public insert rooms" ON public.rooms FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public update rooms" ON public.rooms;
CREATE POLICY "Public update rooms" ON public.rooms FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public delete rooms" ON public.rooms;
CREATE POLICY "Public delete rooms" ON public.rooms FOR DELETE USING (true);

-- 7. High-Performance Indexes for Leaderboard & Search Speed
CREATE INDEX IF NOT EXISTS profiles_total_reps_idx ON public.profiles (total_reps DESC);
CREATE INDEX IF NOT EXISTS profiles_wins_idx ON public.profiles (wins DESC);
CREATE INDEX IF NOT EXISTS profiles_email_idx ON public.profiles (email);
CREATE INDEX IF NOT EXISTS rooms_updated_at_idx ON public.rooms (updated_at DESC);

-- 8. Enable Realtime Broadcasting for Rooms & Profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_rel 
    WHERE prpubid = (SELECT oid FROM pg_publication WHERE pubname = 'supabase_realtime')
      AND prrelid = 'public.rooms'::regclass
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_rel 
    WHERE prpubid = (SELECT oid FROM pg_publication WHERE pubname = 'supabase_realtime')
      AND prrelid = 'public.profiles'::regclass
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
  END IF;
EXCEPTION
  WHEN OTHERS THEN NULL;
END $$;

-- 9. Storage Bucket Setup for Avatars (Public Bucket)
INSERT INTO storage.buckets (id, name, public) 
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public select avatars" ON storage.objects;
CREATE POLICY "Public select avatars" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Public insert avatars" ON storage.objects;
CREATE POLICY "Public insert avatars" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Public update avatars" ON storage.objects;
CREATE POLICY "Public update avatars" ON storage.objects FOR UPDATE USING (bucket_id = 'avatars');

-- 10. Atomic PL/pgSQL Function: Upsert Player Profile (Guarantees Highest Stats Kept)
CREATE OR REPLACE FUNCTION public.upsert_player_profile(
  p_id TEXT,
  p_name TEXT,
  p_avatar TEXT,
  p_email TEXT,
  p_reps INTEGER DEFAULT 0,
  p_wins INTEGER DEFAULT 0,
  p_max_reps INTEGER DEFAULT 0,
  p_time INTEGER DEFAULT 0,
  p_best_streak INTEGER DEFAULT 0,
  p_win_streak INTEGER DEFAULT 0
) RETURNS BOOLEAN AS $$
DECLARE
  target_id TEXT;
BEGIN
  target_id := COALESCE(p_email, p_id);
  IF target_id IS NULL OR target_id = '' THEN
    RETURN FALSE;
  END IF;
  
  INSERT INTO public.profiles (
    id, name, avatar_url, email, total_reps, wins, max_reps_match, total_time_sec, best_streak, win_streak, updated_at
  ) VALUES (
    target_id,
    COALESCE(p_name, 'Player'),
    COALESCE(p_avatar, 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80'),
    p_email,
    GREATEST(COALESCE(p_reps, 0), 0),
    GREATEST(COALESCE(p_wins, 0), 0),
    GREATEST(COALESCE(p_max_reps, 0), 0),
    GREATEST(COALESCE(p_time, 0), 0),
    GREATEST(COALESCE(p_best_streak, 0), 0),
    GREATEST(COALESCE(p_win_streak, 0), 0),
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    name = COALESCE(EXCLUDED.name, public.profiles.name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
    email = COALESCE(EXCLUDED.email, public.profiles.email),
    total_reps = GREATEST(EXCLUDED.total_reps, public.profiles.total_reps),
    wins = GREATEST(EXCLUDED.wins, public.profiles.wins),
    max_reps_match = GREATEST(EXCLUDED.max_reps_match, public.profiles.max_reps_match),
    total_time_sec = GREATEST(EXCLUDED.total_time_sec, public.profiles.total_time_sec),
    best_streak = GREATEST(EXCLUDED.best_streak, public.profiles.best_streak),
    win_streak = GREATEST(EXCLUDED.win_streak, public.profiles.win_streak),
    updated_at = NOW();
    
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 11. Atomic PL/pgSQL Function: Instant Leaderboard Fetch
CREATE OR REPLACE FUNCTION public.get_global_leaderboard()
RETURNS TABLE (
  id TEXT,
  name TEXT,
  avatar_url TEXT,
  email TEXT,
  total_reps INTEGER,
  wins INTEGER,
  max_reps_match INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    p.id,
    p.name,
    p.avatar_url,
    p.email,
    p.total_reps,
    p.wins,
    p.max_reps_match
  FROM public.profiles p
  ORDER BY p.total_reps DESC
  LIMIT 50;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.upsert_player_profile TO anon, authenticated, postgres, service_role;
GRANT EXECUTE ON FUNCTION public.get_global_leaderboard TO anon, authenticated, postgres, service_role;

-- 12. Automatic Profile Synchronization Trigger on Supabase Auth Sign-Up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, name, avatar_url, email)
  VALUES (
    COALESCE(NEW.email, NEW.id),
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture'),
    NEW.email
  )
  ON CONFLICT (id) DO UPDATE
  SET
    name = COALESCE(EXCLUDED.name, public.profiles.name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
    email = EXCLUDED.email,
    updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==========================================================================
-- SOLO TRAINING RECORDS (Adds columns for existing databases)
-- ==========================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS best_solo_reps INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS best_solo_time INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_solo_sessions INTEGER DEFAULT 0;
