import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://onldjfvnafymlmqknzzg.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ubGRqZnZuYWZ5bWxtcWtuenpnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY4MjkyOTQsImV4cCI6MjEwMjQwNTI5NH0.4zUb8SzPqq4m38b0u50cJRzZvs_gl9uaRUbddjneQQI';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function testLoadProfile(email) {
  console.log('Testing loadProfileFromSupabase for:', email);

  // Test 1: Or syntax without quotes
  const { data: data1, error: err1 } = await supabase
    .from('profiles')
    .select('*')
    .or(`id.eq.${email},email.eq.${email}`)
    .maybeSingle();

  console.log('Test 1 (.or without quotes):', { data1, error: err1?.message });

  // Test 2: Standard eq on email
  const { data: data2, error: err2 } = await supabase
    .from('profiles')
    .select('*')
    .eq('email', email)
    .maybeSingle();

  console.log('Test 2 (.eq email):', { data2, error: err2?.message });
}

testLoadProfile('yahyafri2017@gmail.com');
