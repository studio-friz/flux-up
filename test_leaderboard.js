import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://onldjfvnafymlmqknzzg.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ubGRqZnZuYWZ5bWxtcWtuenpnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY4MjkyOTQsImV4cCI6MjEwMjQwNTI5NH0.4zUb8SzPqq4m38b0u50cJRzZvs_gl9uaRUbddjneQQI';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function testLeaderboardQuery() {
  console.log('Testing leaderboard query with filters...');
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('name, avatar_url, total_reps, wins, max_reps_match, email')
      .order('total_reps', { ascending: false })
      .limit(50);

    if (error) {
      console.error('❌ Leaderboard query error:', error);
    } else {
      console.log('✅ Leaderboard query success! Count:', data?.length);
      console.log('Leaderboard rows:', data);
    }
  } catch (e) {
    console.error('❌ Exception:', e);
  }
}

testLeaderboardQuery();
