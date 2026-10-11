import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://onldjfvnafymlmqknzzg.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ubGRqZnZuYWZ5bWxtcWtuenpnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY4MjkyOTQsImV4cCI6MjEwMjQwNTI5NH0.4zUb8SzPqq4m38b0u50cJRzZvs_gl9uaRUbddjneQQI';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function checkProfiles() {
  console.log('Inspecting all rows in public.profiles table...');
  const { data, error } = await supabase.from('profiles').select('*');
  if (error) {
    console.error('Error fetching profiles:', error);
  } else {
    console.log('All rows count:', data.length);
    data.forEach((p, index) => {
      console.log(`[${index}] id="${p.id}" | email="${p.email}" | name="${p.name}" | total_reps=${p.total_reps} | wins=${p.wins}`);
    });
  }
}

checkProfiles();
