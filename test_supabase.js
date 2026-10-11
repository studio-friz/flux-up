import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://onldjfvnafymlmqknzzg.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ubGRqZnZuYWZ5bWxtcWtuenpnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY4MjkyOTQsImV4cCI6MjEwMjQwNTI5NH0.4zUb8SzPqq4m38b0u50cJRzZvs_gl9uaRUbddjneQQI';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function testConnection() {
  console.log('Testing Supabase connection to:', SUPABASE_URL);
  
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .limit(10);
      
    if (error) {
      console.error('❌ Supabase profiles error:', error);
    } else {
      console.log('✅ Supabase profiles fetch success! Count:', data?.length);
      console.log('Profiles data:', JSON.stringify(data, null, 2));
    }
  } catch (err) {
    console.error('❌ Exception querying Supabase:', err);
  }
}

testConnection();
