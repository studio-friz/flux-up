/* ==========================================================================
   FLUX UP - REAL SUPABASE CLOUD DB + STORAGE CLIENT
   Native Google Sign-In (No Browser) via @capgo/capacitor-social-login
   ========================================================================== */

import { createClient } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';

// ✅ REAL PROJECT ID - DO NOT CHANGE
const REAL_URL = 'https://onldjfvnafymlmqknzzg.supabase.co';
const REAL_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ubGRqZnZuYWZ5bWxtcWtuenpnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY4MjkyOTQsImV4cCI6MjEwMjQwNTI5NH0.4zUb8SzPqq4m38b0u50cJRzZvs_gl9uaRUbddjneQQI';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || REAL_URL;
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || REAL_KEY;
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '66232632527-v434gh2ggvm89p4f5vqpshj9g1k3q0k3.apps.googleusercontent.com';

// Debug: log which URL is being used
console.log('🔗 Supabase URL:', SUPABASE_URL);

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce'
  }
});

/**
 * Upload avatar image file to Supabase Storage `avatars` bucket
 */
export async function uploadAvatarToSupabase(file, userId) {
  try {
    const ext = file.name.split('.').pop() || 'jpg';
    const fileName = `avatar_${userId}_${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(fileName, file, { upsert: true, contentType: file.type });

    if (uploadError) throw uploadError;

    const { data: urlData } = supabase.storage
      .from('avatars')
      .getPublicUrl(fileName);

    return urlData?.publicUrl || null;
  } catch (err) {
    console.warn('Avatar upload error:', err?.message || err);
    return null;
  }
}

/**
 * Sync full profile data to Supabase `profiles` table (Triple Fallback: RPC -> SDK -> Direct REST)
 */
export async function syncProfileToSupabase(profileData) {
  if (!profileData || !profileData.email || profileData.email.includes('@fluxup.app')) {
    return false;
  }

  const profileId = profileData.email || profileData.id;

  // Method 1: Try atomic PL/pgSQL RPC function
  try {
    const { error: rpcErr } = await supabase.rpc('upsert_player_profile', {
      p_id: profileId,
      p_name: profileData.name || 'Player',
      p_avatar: profileData.avatar,
      p_email: profileData.email,
      p_reps: Number(profileData.totalReps) || 0,
      p_wins: Number(profileData.wins) || 0,
      p_max_reps: Number(profileData.maxRepsMatch) || 0,
      p_time: Number(profileData.totalTimeSeconds) || 0,
      p_best_streak: Number(profileData.bestStreak) || 0,
      p_win_streak: Number(profileData.winStreak) || 0
    });

    if (!rpcErr) {
      console.log('✅ Cloud profile synced via Supabase RPC function:', profileId);
      await syncSoloRecordsToSupabase(profileId, profileData);
      return true;
    }
  } catch (rpcEx) {
    console.warn('⚠️ RPC profile sync failed, trying table upsert:', rpcEx?.message || rpcEx);
  }

  // Method 2: Standard Table upsert
  const body = {
    id: profileId,
    name: profileData.name || 'Player',
    avatar_url: profileData.avatar,
    email: profileData.email,
    total_reps: Number(profileData.totalReps) || 0,
    wins: Number(profileData.wins) || 0,
    max_reps_match: Number(profileData.maxRepsMatch) || 0,
    total_time_sec: Number(profileData.totalTimeSeconds) || 0,
    best_streak: Number(profileData.bestStreak) || 0,
    win_streak: Number(profileData.winStreak) || 0,
    updated_at: new Date().toISOString()
  };

  try {
    const { error } = await supabase
      .from('profiles')
      .upsert(body, { onConflict: 'id' });

    if (!error) {
      console.log('✅ Cloud profile synced via Supabase JS SDK:', profileId);
      // Supplemental sync of solo training records (non-fatal if columns missing)
      await syncSoloRecordsToSupabase(profileId, profileData);
      return true;
    }
  } catch (sdkErr) {
    console.warn('⚠️ SDK profile sync failed, attempting direct REST fetch:', sdkErr?.message || sdkErr);
  }

  // Method 3: Direct REST fetch fallback
  try {
    const url = `${SUPABASE_URL}/rest/v1/profiles`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates'
      },
      body: JSON.stringify(body)
    });

    if (res.ok) {
      console.log('✅ Cloud profile synced via direct REST API:', profileId);
      await syncSoloRecordsToSupabase(profileId, profileData);
      return true;
    }
  } catch (restErr) {
    console.warn('⚠️ Direct REST profile sync failed:', restErr?.message || restErr);
  }

  return false;
}

/**
 * Supplemental sync of solo training records to the `best_solo_reps`,
 * `best_solo_time` and `total_solo_sessions` columns. Wrapped to never fail
 * the main profile sync when those columns do not yet exist in the DB.
 */
async function syncSoloRecordsToSupabase(profileId, profileData) {
  const soloBody = {
    best_solo_reps: Number(profileData.bestSoloReps) || 0,
    best_solo_time: Number(profileData.bestSoloTime) || 0,
    total_solo_sessions: Number(profileData.totalSoloSessions) || 0,
    updated_at: new Date().toISOString()
  };

  try {
    const { error } = await supabase
      .from('profiles')
      .update(soloBody)
      .eq('id', profileId);
    if (!error) console.log('✅ Solo training records synced to cloud.');
  } catch (sdkErr) {
    console.warn('⚠️ Solo records SDK sync skipped:', sdkErr?.message || sdkErr);
  }

  try {
    const url = `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(profileId)}`;
    const res = await fetch(url, {
      method: 'PATCH',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify(soloBody)
    });

    if (res.ok) {
      console.log('✅ Solo training records synced via direct REST API.');
      return true;
    }
  } catch (restErr) {
    console.warn('⚠️ Solo records REST sync skipped:', restErr?.message || restErr);
  }

  return false;
}

/**
 * Load profile data from Supabase by email or id
 */
export async function loadProfileFromSupabase(emailOrId) {
  if (!emailOrId) return null;

  // Method 1: Supabase JS SDK
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .or(`id.eq.${emailOrId},email.eq.${emailOrId}`)
      .limit(1)
      .maybeSingle();

    if (!error && data) return data;
  } catch (err) {
    console.warn('⚠️ SDK loadProfile failed, trying REST fallback:', err?.message || err);
  }

  // Method 2: Direct REST fetch fallback
  try {
    const query = encodeURIComponent(emailOrId);
    const url = `${SUPABASE_URL}/rest/v1/profiles?or=(id.eq.${query},email.eq.${query})&limit=1`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    if (res.ok) {
      const list = await res.json();
      if (Array.isArray(list) && list.length > 0) return list[0];
    }
  } catch (restErr) {
    console.warn('⚠️ Direct REST loadProfile failed:', restErr?.message || restErr);
  }

  return null;
}

/**
 * Delete profile data completely from Supabase `profiles` table
 */
export async function deleteProfileFromSupabase(emailOrId) {
  if (!emailOrId) return false;
  try {
    const { error } = await supabase
      .from('profiles')
      .delete()
      .or(`id.eq.${emailOrId},email.eq.${emailOrId}`);

    if (error) throw error;
    console.log('🗑️ Profile completely deleted from Supabase Cloud DB:', emailOrId);
    return true;
  } catch (err) {
    console.warn('Delete profile error:', err?.message || err);
    return false;
  }
}

/**
 * Fetch real global leaderboard from Supabase (Triple Engine: RPC -> SDK -> Direct REST API)
 */
export async function fetchLeaderboardFromSupabase() {
  // Method 1: Try atomic PL/pgSQL RPC function
  try {
    const { data: rpcData, error: rpcErr } = await supabase.rpc('get_global_leaderboard');
    if (!rpcErr && Array.isArray(rpcData) && rpcData.length > 0) {
      console.log('✅ Global Leaderboard loaded via Supabase RPC function:', rpcData.length, 'players');
      return rpcData;
    }
  } catch (e) {}

  // Method 2: Supabase JS SDK
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('name, avatar_url, total_reps, wins, max_reps_match, email')
      .order('total_reps', { ascending: false })
      .limit(50);

    if (!error && Array.isArray(data) && data.length > 0) {
      console.log('✅ Global Leaderboard loaded via Supabase SDK:', data.length, 'players');
      return data;
    }
  } catch (sdkErr) {
    console.warn('⚠️ SDK fetchLeaderboard failed, switching to REST API fallback:', sdkErr?.message || sdkErr);
  }

  // Method 3: Direct REST fetch fallback
  try {
    const url = `${SUPABASE_URL}/rest/v1/profiles?select=name,avatar_url,total_reps,wins,max_reps_match,email&order=total_reps.desc&limit=50`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        console.log('✅ Global Leaderboard loaded via Direct REST API:', data.length, 'players');
        return data;
      }
    }
  } catch (restErr) {
    console.warn('⚠️ Direct REST fetchLeaderboard failed:', restErr?.message || restErr);
  }

  return [];
}

/**
 * Sign in to Supabase using Google ID Token (No redirect, in-app auth)
 */
export async function loginWithGoogleIdToken(idToken) {
  try {
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken
    });

    if (error) {
      console.error('❌ Supabase signInWithIdToken error:', error.message);
      return null;
    }

    return data;
  } catch (err) {
    console.error('❌ Supabase signInWithIdToken exception:', err);
    return null;
  }
}

/**
 * ✅ NATIVE Google Sign-In (No Browser!)
 * Uses @capgo/capacitor-social-login to show the Android native account picker
 * Then exchanges the ID token with Supabase via signInWithIdToken
 */
let _socialLoginModule = null;
let _googleInitialized = false;
let _gisScriptPromise = null;

/**
 * Generate a nonce pair for OIDC:
 * - `nonce` (raw) goes to supabase.auth.signInWithIdToken()
 * - `hashedNonce` (SHA-256 hex) goes to Google, which embeds it in the ID token
 * Supabase hashes the raw nonce and compares it with the token claim.
 * If SubtleCrypto is unavailable the pair is null and nonce is skipped on both sides.
 */
async function generateNoncePair() {
  const subtle = window.crypto?.subtle;
  if (!window.crypto?.getRandomValues || !subtle) {
    return { nonce: null, hashedNonce: null };
  }
  const values = new Uint8Array(32);
  window.crypto.getRandomValues(values);
  const nonce = Array.from(values, b => b.toString(16).padStart(2, '0')).join('');
  const hashBuffer = await subtle.digest('SHA-256', new TextEncoder().encode(nonce));
  const hashedNonce = Array.from(new Uint8Array(hashBuffer), b => b.toString(16).padStart(2, '0')).join('');
  return { nonce, hashedNonce };
}

/**
 * Load Google Identity Services script (web only)
 */
function loadGisScript() {
  if (_gisScriptPromise) return _gisScriptPromise;
  _gisScriptPromise = new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('تعذر تحميل Google Identity Services'));
    document.head.appendChild(script);
  });
  return _gisScriptPromise;
}

/**
 * 🌐 WEB Google Sign-In (Google Identity Services Token Client Popup)
 * Opens Google's official interactive account selector popup window.
 * Fetches user profile directly from Google userinfo API.
 */
async function loginWithGoogleWeb() {
  try {
    await loadGisScript();

    const userInfo = await new Promise((resolve, reject) => {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: 'email profile openid',
        callback: async (response) => {
          if (response?.error) {
            reject(new Error('إلغاء أو فشل تسجيل الدخول: ' + response.error));
            return;
          }
          if (response?.access_token) {
            try {
              // Fetch user profile from Google UserInfo API
              const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { Authorization: `Bearer ${response.access_token}` }
              });
              if (res.ok) {
                const info = await res.json();
                resolve(info);
              } else {
                reject(new Error('تعذر جلب معلومات حساب Google'));
              }
            } catch (err) {
              reject(err);
            }
          } else {
            reject(new Error('لم يتم استلام رمز الوصول من Google'));
          }
        }
      });

      tokenClient.requestAccessToken({ prompt: 'select_account' });
    });

    console.log('✅ Google UserInfo fetched via GIS Popup:', userInfo);

    const googleUser = {
      name: userInfo.name || userInfo.email?.split('@')[0] || 'Player',
      email: userInfo.email,
      avatar: userInfo.picture || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80',
      verified: true,
      uid: userInfo.sub || 'user_' + Date.now(),
      loginTime: new Date().toISOString()
    };

    return { data: { session: { user: googleUser } }, error: null };
  } catch (err) {
    console.error('❌ Web Google Sign-In error:', err?.message || err);
    return { data: null, error: err?.message || 'فشل تسجيل الدخول عبر Google' };
  }
}

export async function loginWithNativeGoogle() {
  try {
    // 🌐 WEB FALLBACK: Google Identity Services popup (no native plugin needed)
    if (!Capacitor.isNativePlatform()) {
      return await loginWithGoogleWeb();
    }

    // Cache the import (only load once)
    if (!_socialLoginModule) {
      _socialLoginModule = await import('@capgo/capacitor-social-login');
    }
    const { SocialLogin } = _socialLoginModule;

    // Initialize only once
    if (!_googleInitialized) {
      await SocialLogin.initialize({
        google: {
          webClientId: GOOGLE_CLIENT_ID,
        }
      });
      _googleInitialized = true;
    }

    // Native Google SDK also embeds the SHA-256 hash; Supabase needs the raw nonce
    const { nonce, hashedNonce } = await generateNoncePair();

    // Guard: the pending promise must never hang forever. If Google's native
    // picker loops (reauth failure) or never calls back, reject after 60s so the
    // user is never left stuck on the loading spinner.
    const loginPromise = SocialLogin.login({
      provider: 'google',
      options: {
        ...(nonce ? { nonce: hashedNonce } : {})
      }
    });
    const result = await Promise.race([
      loginPromise,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('انتهت مهلة تسجيل الدخول، يرجى إعادة المحاولة')), 60000)
      )
    ]);

    console.log('✅ Native Google Sign-In result:', result);

    // Extract ID token from the result
    const idToken = result?.result?.idToken;

    if (!idToken) {
      console.error('❌ No ID token received from native Google Sign-In');
      return { data: null, error: 'لم يتم استلام رمز من Google' };
    }

    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
      ...(nonce ? { nonce } : {})
    });

    if (error) {
      console.error('❌ Supabase signInWithIdToken error:', error.message);
      return { data: null, error: error.message };
    }

    console.log('✅ Supabase session created successfully!');
    return { data, error: null };
  } catch (err) {
    console.error('❌ Native Google Sign-In error:', err);
    return { data: null, error: err?.message || 'فشل تسجيل الدخول' };
  }
}

/**
 * In-App Email & Password Sign-In (No browser redirects)
 */
export async function loginWithEmailPassword(email, password) {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });
    if (error) throw error;
    return { data, error: null };
  } catch (err) {
    return { data: null, error: err.message || 'فشل تسجيل الدخول' };
  }
}

/**
 * In-App Email & Password Registration (No browser redirects)
 */
export async function registerWithEmailPassword(email, password, name) {
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name }
      }
    });
    if (error) throw error;
    return { data, error: null };
  } catch (err) {
    return { data: null, error: err.message || 'فشل إنشاء الحساب' };
  }
}

/**
 * Get current Supabase session
 */
export async function getSupabaseSession() {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    return session;
  } catch (e) {
    return null;
  }
}
