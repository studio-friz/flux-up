/* ==========================================================================
   FLUX UP - AUTH SERVICE (REFACTORED)
   Native Google Sign-In (No Browser) via @capgo/capacitor-social-login
   ========================================================================== */

import {
  loginWithNativeGoogle,
  loginWithGoogleIdToken,
  loginWithEmailPassword,
  registerWithEmailPassword,
  syncProfileToSupabase,
  loadProfileFromSupabase,
  getSupabaseSession,
  supabase
} from './supabaseClient.js';

const DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80';

class AuthService {
  constructor() {
    this.currentUser = this.loadUser();
    this.authListeners = [];
    this._initSession();
  }

  /* ---- Helper: Create standardized user object ---- */
  _createUserObj({ name, email, avatar, uid, jwt } = {}) {
    return {
      name: name || email?.split('@')[0] || 'Player',
      email: email || '',
      avatar: avatar || DEFAULT_AVATAR,
      verified: true,
      uid: uid || 'user_' + Date.now(),
      ...(jwt ? { jwt } : {}),
      loginTime: new Date().toISOString()
    };
  }

  /* ---- Helper: Extract user obj from Supabase session user ---- */
  _userObjFromSession(sessionUser) {
    if (!sessionUser) return null;
    const meta = sessionUser.user_metadata || {};
    return this._createUserObj({
      name: meta.full_name || sessionUser.email?.split('@')[0],
      email: sessionUser.email,
      avatar: meta.avatar_url || meta.picture,
      uid: sessionUser.id
    });
  }

  async _initSession() {
    await this.ensureSessionRestored();

    // Listen for Supabase auth state changes
    try {
      supabase.auth.onAuthStateChange(async (event, session) => {
        if (session?.user) {
          const userObj = this._userObjFromSession(session.user);
          this.saveUser(userObj);
          await this.syncUserCloudProfile(userObj);
          this.notifyListeners(userObj);
        }
      });
    } catch (e) {
      console.warn('Auth state listener setup error:', e);
    }
  }

  async syncUserCloudProfile(userData) {
    if (!userData?.email) return;

    try {
      const cloudData = await loadProfileFromSupabase(userData.email);
      const savedProfile = JSON.parse(localStorage.getItem('fluxup_profile') || '{}');

      if (cloudData) {
        // Restore/Merge Cloud profile stats from Supabase DB
        const mergedProfile = {
          ...savedProfile,
          id: cloudData.id || userData.email,
          name: cloudData.name || userData.name || savedProfile.name || 'Player',
          avatar: cloudData.avatar_url || userData.avatar || savedProfile.avatar,
          email: userData.email,
          totalReps: Math.max(Number(cloudData.total_reps) || 0, Number(savedProfile.totalReps) || 0),
          wins: Math.max(Number(cloudData.wins) || 0, Number(savedProfile.wins) || 0),
          maxRepsMatch: Math.max(Number(cloudData.max_reps_match) || 0, Number(savedProfile.maxRepsMatch) || 0),
          totalTimeSeconds: Math.max(Number(cloudData.total_time_sec) || 0, Number(savedProfile.totalTimeSeconds) || 0),
          bestStreak: Math.max(Number(cloudData.best_streak) || 0, Number(savedProfile.bestStreak) || 0),
          winStreak: Math.max(Number(cloudData.win_streak) || 0, Number(savedProfile.winStreak) || 0),
          bestSoloReps: Math.max(Number(cloudData.best_solo_reps) || 0, Number(savedProfile.bestSoloReps) || 0),
          bestSoloTime: Math.max(Number(cloudData.best_solo_time) || 0, Number(savedProfile.bestSoloTime) || 0),
          totalSoloSessions: Math.max(Number(cloudData.total_solo_sessions) || 0, Number(savedProfile.totalSoloSessions) || 0),
          isGoogleAuth: true
        };
        localStorage.setItem('fluxup_profile', JSON.stringify(mergedProfile));
        // Push merged state back to cloud DB
        await syncProfileToSupabase(mergedProfile);
      } else {
        // First time in cloud -> create cloud profile from current profile state
        const newProfile = {
          ...savedProfile,
          id: userData.email,
          name: userData.name || savedProfile.name || 'Player',
          avatar: userData.avatar || savedProfile.avatar,
          email: userData.email,
          isGoogleAuth: true
        };
        localStorage.setItem('fluxup_profile', JSON.stringify(newProfile));
        await syncProfileToSupabase(newProfile);
      }
    } catch (e) {
      console.warn('syncUserCloudProfile error:', e);
    }
  }

  async ensureSessionRestored() {
    // 1. Check if returning from Google OAuth redirect with id_token in URL fragment
    if (window.location.hash?.includes('id_token=')) {
      try {
        const hashParams = new URLSearchParams(window.location.hash.substring(1));
        const idToken = hashParams.get('id_token');
        if (idToken) {
          console.log('🔑 Detected Google ID Token in URL fragment! Authenticating user...');
          const user = await this.handleGoogleCredentialResponse(idToken);
          // Clean up URL fragment without reloading page
          window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
          if (user) return user;
        }
      } catch (e) {
        console.warn('URL hash id_token extraction error:', e);
      }
    }

    // 2. Check Supabase active session
    try {
      const session = await getSupabaseSession();
      if (session?.user) {
        const userObj = this._userObjFromSession(session.user);
        this.saveUser(userObj);
        await this.syncUserCloudProfile(userObj);
      }
    } catch (e) {
      console.warn('Session restore error:', e);
    }
    return this.currentUser;
  }

  onAuthChange(callback) {
    this.authListeners.push(callback);
  }

  notifyListeners(user) {
    this.authListeners.forEach(cb => {
      try { cb(user); } catch (e) {
        console.warn('Auth listener error:', e);
      }
    });
  }

  loadUser() {
    try {
      const saved = localStorage.getItem('flux_up_google_auth_v1');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  }

  saveUser(userData) {
    this.currentUser = userData;
    if (userData) {
      localStorage.setItem('flux_up_google_auth_v1', JSON.stringify(userData));

      // Sync name + avatar to profile
      const savedProfile = JSON.parse(localStorage.getItem('fluxup_profile') || '{}');
      const updatedProfile = {
        ...savedProfile,
        name: userData.name,
        avatar: userData.avatar,
        email: userData.email,
        isGoogleAuth: true
      };
      localStorage.setItem('fluxup_profile', JSON.stringify(updatedProfile));
    } else {
      localStorage.removeItem('flux_up_google_auth_v1');
      const savedProfile = JSON.parse(localStorage.getItem('fluxup_profile') || '{}');
      delete savedProfile.isGoogleAuth;
      localStorage.setItem('fluxup_profile', JSON.stringify(savedProfile));
    }
    return this.currentUser;
  }

  /**
   * ✅ NATIVE Google Sign-In (No Browser)
   * Shows Android native account picker -> gets ID token -> exchanges with Supabase
   */
  async loginWithGoogle() {
    const res = await loginWithNativeGoogle();
    if (res?.data?.session?.user) {
      const userObj = this._userObjFromSession(res.data.session.user);
      this.saveUser(userObj);
      await this.syncUserCloudProfile(userObj);
      this.notifyListeners(userObj);
      return { user: userObj, error: null };
    }
    return { user: null, error: res?.error || 'فشل تسجيل الدخول' };
  }

  async loginWithEmail(email, password) {
    const res = await loginWithEmailPassword(email, password);
    if (res.error) return res;

    if (res.data?.user) {
      const userObj = this._userObjFromSession(res.data.user);
      this.saveUser(userObj);
      await this.syncUserCloudProfile(userObj);
      this.notifyListeners(userObj);
      return { user: userObj, error: null };
    }
    return { user: null, error: 'فشل تسجيل الدخول' };
  }

  async registerWithEmail(email, password, name) {
    const res = await registerWithEmailPassword(email, password, name);
    if (res.error) return res;

    if (res.data?.user) {
      const userObj = this._createUserObj({
        name: name || res.data.user.user_metadata?.full_name || email.split('@')[0],
        email: res.data.user.email,
        uid: res.data.user.id
      });
      this.saveUser(userObj);
      await this.syncUserCloudProfile(userObj);
      this.notifyListeners(userObj);
      return { user: userObj, error: null };
    }
    return { user: null, error: 'فشل إنشاء الحساب' };
  }

  async loginWithDirectProfile(name, email) {
    const cleanName = name?.trim() || 'Player';
    const cleanEmail = email?.trim() || `player_${Date.now()}@fluxup.app`;
    const userObj = this._createUserObj({
      name: cleanName,
      email: cleanEmail
    });
    this.saveUser(userObj);
    await this.syncUserCloudProfile(userObj);
    this.notifyListeners(userObj);
    return userObj;
  }

  async handleGoogleCredentialResponse(jwtToken) {
    try {
      // Authenticate with Supabase using Google ID Token
      const supabaseAuthResult = await loginWithGoogleIdToken(jwtToken);
      
      let userMeta = null;
      let userId = null;
      if (supabaseAuthResult?.session?.user) {
        userMeta = supabaseAuthResult.session.user.user_metadata;
        userId = supabaseAuthResult.session.user.id;
      }

      const base64Url = jwtToken.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
      );
      const payload = JSON.parse(jsonPayload);

      const googleUser = this._createUserObj({
        name: userMeta?.full_name || payload.name || payload.email?.split('@')[0],
        email: userMeta?.email || payload.email,
        avatar: userMeta?.avatar_url || payload.picture,
        uid: userId || payload.sub,
        jwt: jwtToken
      });

      const savedUser = this.saveUser(googleUser);
      await this.syncUserCloudProfile(googleUser);
      this.notifyListeners(savedUser);
      return savedUser;
    } catch (e) {
      console.warn('Google credential handling error:', e);
      return null;
    }
  }

  async logout() {
    try { await supabase.auth.signOut(); } catch (e) {
      console.warn('Sign out error:', e);
    }
    localStorage.removeItem('flux_up_google_auth_v1');
    localStorage.removeItem('fluxup_profile');
    this.currentUser = null;
    return null;
  }

  getUser() {
    return this.currentUser || this.loadUser();
  }

  isAuthenticated() {
    return !!this.getUser();
  }

  isGuestUser() {
    const user = this.getUser();
    if (!user) return true;
    const email = (user.email || '').toLowerCase();
    return email.includes('@fluxup.app');
  }

  /**
   * ✅ OFFLINE GUEST LOGIN
   * Creates a local guest profile so the app starts even without internet.
   * No network calls are made. Any existing guest profile is preserved.
   */
  ensureGuest() {
    const existing = this.getUser();
    if (existing && !this.isGuestUser()) {
      // Already logged into a real account -> no guest needed
      return existing;
    }
    if (existing && this.isGuestUser()) {
      // Reuse the existing guest profile so progress is not lost
      return existing;
    }

    // Create a fresh local guest profile
    const guestName = 'لاعب_' + Math.floor(Math.random() * 9000 + 1000);
    const email = `guest_${Date.now()}@fluxup.app`;

    // Synchronous local save to guarantee it works offline
    const userObj = this._createUserObj({ name: guestName, email });
    this.currentUser = userObj;
    localStorage.setItem('flux_up_google_auth_v1', JSON.stringify(userObj));

    const savedProfile = JSON.parse(localStorage.getItem('fluxup_profile') || '{}');
    const updatedProfile = {
      ...savedProfile,
      name: userObj.name,
      avatar: userObj.avatar,
      email: userObj.email,
      isGoogleAuth: true
    };
    if (!updatedProfile.id) updatedProfile.id = userObj.email;
    localStorage.setItem('fluxup_profile', JSON.stringify(updatedProfile));

    return userObj;
  }
}

export const authService = new AuthService();
