-- ==========================================================================
-- FLUX UP - FULL SUPABASE CLOUD DATABASE SETUP & LEADERBOARD SYSTEM SCRIPT
-- Run this in: Supabase Dashboard > SQL Editor > New Query > Run
-- ==========================================================================

-- 1. Create Profiles Table (Stores player reps, wins, streaks, ranks & avatars)
CREATE TABLE IF NOT EXISTS public.profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Player',
  avatar_url TEXT,
  email TEXT,
  total_reps INTEGER DEFAULT 0,
  wins INTEGER DEFAULT 0,
  max_reps_match INTEGER DEFAULT 0,
  total_time_sec INTEGER DEFAULT 0,
  best_streak INTEGER DEFAULT 0,
  win_streak INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Create Rooms Table (For live 1v1 multiplayer matchmaking and room codes)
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

-- 3. Grant Explicit Table Permissions to anon (Unauthenticated APIs) and authenticated roles
GRANT ALL ON TABLE public.profiles TO anon, authenticated, postgres, service_role;
GRANT ALL ON TABLE public.rooms TO anon, authenticated, postgres, service_role;

-- 4. Row Level Security Policies for PROFILES Table (Ensures saving & fetching always works)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public select profiles" ON public.profiles;
CREATE POLICY "Public select profiles" ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert profiles" ON public.profiles;
CREATE POLICY "Public insert profiles" ON public.profiles FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public update profiles" ON public.profiles;
CREATE POLICY "Public update profiles" ON public.profiles FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public delete profiles" ON public.profiles;
CREATE POLICY "Public delete profiles" ON public.profiles FOR DELETE USING (true);

-- 5. Row Level Security Policies for ROOMS Table
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public select rooms" ON public.rooms;
CREATE POLICY "Public select rooms" ON public.rooms FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert rooms" ON public.rooms;
CREATE POLICY "Public insert rooms" ON public.rooms FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public update rooms" ON public.rooms;
CREATE POLICY "Public update rooms" ON public.rooms FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public delete rooms" ON public.rooms;
CREATE POLICY "Public delete rooms" ON public.rooms FOR DELETE USING (true);

-- 6. Enable Realtime Broadcasting for Rooms Table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_rel 
    WHERE prpubid = (SELECT oid FROM pg_publication WHERE pubname = 'supabase_realtime')
      AND prrelid = 'public.rooms'::regclass
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
  END IF;
EXCEPTION
  WHEN OTHERS THEN NULL;
END $$;

-- 7. High-Performance Indexes for Leaderboard & Search Speed
CREATE INDEX IF NOT EXISTS profiles_total_reps_idx ON public.profiles (total_reps DESC);
CREATE INDEX IF NOT EXISTS profiles_wins_idx ON public.profiles (wins DESC);
CREATE INDEX IF NOT EXISTS profiles_email_idx ON public.profiles (email);
CREATE INDEX IF NOT EXISTS rooms_updated_at_idx ON public.rooms (updated_at DESC);

-- 8. Storage Bucket Setup for Avatars (Public Bucket)
INSERT INTO storage.buckets (id, name, public) 
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public select avatars" ON storage.objects;
CREATE POLICY "Public select avatars" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Public insert avatars" ON storage.objects;
CREATE POLICY "Public insert avatars" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Public update avatars" ON storage.objects;
CREATE POLICY "Public update avatars" ON storage.objects FOR UPDATE USING (bucket_id = 'avatars');

-- 9. Automatic Profile Synchronization Trigger on Supabase Auth Sign-Up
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

-- Trigger execution
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

