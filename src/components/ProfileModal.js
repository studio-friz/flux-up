/* ==========================================================================
   FLUX UP - USER PROFILE & SETTINGS MODAL (WITH 8 GLOWING RANK RINGS)
   ========================================================================== */

import { authService } from '../services/authService.js';
import { renderAuthModal } from './AuthModal.js';
import { uploadAvatarToSupabase, syncProfileToSupabase, deleteProfileFromSupabase } from '../services/supabaseClient.js';
import { i18n, LANGUAGES } from '../services/i18n.js';
import { renderLegalModal } from './LegalModal.js';
import { TIERS, getTierForReps, getNextTierInfo } from '../services/tierService.js';

import { getFullLeaderboard } from './LeaderboardModal.js';

export const DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80';

export const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
  'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=200&q=80',
  'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=200&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80'
];

export function getProfileData() {
  let profile = {
    id: null,
    name: 'الطلائع',
    avatar: DEFAULT_AVATAR,
    totalReps: 0,
    wins: 0,
    maxRepsMatch: 0,
    totalTimeSeconds: 0,
    bestStreak: 0,
    winStreak: 0,
    bestSoloReps: 0,
    bestSoloTime: 0,
    totalSoloSessions: 0,
    language: i18n.getLanguage()
  };

  const saved = localStorage.getItem('fluxup_profile');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      profile = { ...profile, ...parsed };
    } catch (e) {
      console.warn('Failed to parse local profile, using default.', e);
    }
  }

  // Generate stable persistent profile ID if not present
  if (!profile.id) {
    profile.id = profile.email || 'user_' + Math.random().toString(36).substring(2, 10);
    localStorage.setItem('fluxup_profile', JSON.stringify(profile));
  }

  // Ensure all numeric fields are strictly clean numbers
  profile.wins = Number.isFinite(Number(profile.wins)) ? Number(profile.wins) : 0;
  profile.totalReps = Number.isFinite(Number(profile.totalReps)) ? Number(profile.totalReps) : 0;
  profile.maxRepsMatch = Number.isFinite(Number(profile.maxRepsMatch)) ? Number(profile.maxRepsMatch) : 0;
  profile.totalTimeSeconds = Number.isFinite(Number(profile.totalTimeSeconds)) ? Number(profile.totalTimeSeconds) : 0;
  profile.bestStreak = Number.isFinite(Number(profile.bestStreak)) ? Number(profile.bestStreak) : 0;
  profile.winStreak = Number.isFinite(Number(profile.winStreak)) ? Number(profile.winStreak) : 0;
  profile.bestSoloReps = Number.isFinite(Number(profile.bestSoloReps)) ? Number(profile.bestSoloReps) : 0;
  profile.bestSoloTime = Number.isFinite(Number(profile.bestSoloTime)) ? Number(profile.bestSoloTime) : 0;
  profile.totalSoloSessions = Number.isFinite(Number(profile.totalSoloSessions)) ? Number(profile.totalSoloSessions) : 0;

  return profile;
}

export function saveProfileData(updates) {
  const current = getProfileData();
  const updated = { ...current, ...updates };
  localStorage.setItem('fluxup_profile', JSON.stringify(updated));

  // Sync to Supabase Cloud asynchronously
  syncProfileToSupabase(updated);

  return updated;
}

// Generates an offline-safe SVG avatar (no network needed) so the player's
// image always renders even when remote/uploaded avatars fail to load.
export function getFallbackAvatar(name, color = '#00F0FF') {
  const letter = (name && name.trim().length ? name.trim()[0] : 'F').toUpperCase();
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#00F0FF';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="${safeColor}" stop-opacity="0.85"/><stop offset="1" stop-color="${safeColor}" stop-opacity="0.45"/>` +
    `</linearGradient></defs>` +
    `<circle cx="50" cy="50" r="50" fill="url(#g)"/>` +
    `<circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.6)" stroke-width="2"/>` +
    `<text x="50" y="50" dy="0.35em" text-anchor="middle" font-family="Arial,sans-serif" font-weight="bold"` +
    ` font-size="46" fill="#ffffff">${letter}</text>` +
    `</svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

export function renderProfileModal(container, onCloseCallback) {
  // Remove any stale auth/profile modals to prevent duplicate-ID dead buttons
  document.querySelectorAll('#profileModal, #authModal').forEach((el) => el.remove());

  const profile = getProfileData();
  const authUser = authService.getUser();
  const currentLang = i18n.getLanguage();

  const userTier = getTierForReps(profile.totalReps);
  const nextTierInfo = getNextTierInfo(profile.totalReps);

  const modalElem = document.createElement('div');
  modalElem.className = 'screen-view profile-modal active';
  modalElem.id = 'profileModal';

  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return mins > 0 ? `${mins}m ${s}s` : `${s}s`;
  };

  modalElem.innerHTML = `
    <div class="profile-shell">
      <!-- HEADER -->
      <div class="profile-shell-header">
        <div class="profile-shell-titlebox">
          <span class="profile-shell-kicker">FLUX·UP</span>
          <h2 class="profile-shell-title">${i18n.t('profileTitle')}</h2>
        </div>
        <button class="close-btn" id="btnCloseProfile" aria-label="Close">✕</button>
      </div>

      <!-- HERO IDENTITY -->
      <div class="profile-hero" style="--tier:${userTier.color}; --tier-glow:${userTier.bgGlow};">
        <div class="profile-hero-ring ${userTier.ringClass}" id="avatarPreviewWrap">
          <img id="currentAvatarImg" src="${profile.avatar}" alt="Avatar" onerror="this.onerror=null; this.src='${getFallbackAvatar(profile.name, userTier.color)}';" />
          <div class="profile-hero-upload" id="avatarUploadOverlay">
            ${i18n.t('uploadPhotoBtn')}
            <input type="file" id="avatarFileInput" accept="image/*" style="display:none;" />
          </div>
        </div>

        <div class="profile-hero-info">
          <div class="profile-hero-tag" style="color:${userTier.color}; border:1.5px solid ${userTier.color}; background:${userTier.bgGlow};">
            ${userTier.icon} ${userTier.name}
          </div>
          <div class="profile-hero-name">${profile.name}</div>
          <div class="profile-hero-rank" id="userGlobalRankBadge">🏆 الترتيب: جاري...</div>

          <div class="profile-hero-account">
            ${authUser ? `
              <span class="p-chip verified">✓ ${authUser.email}</span>
              <button class="p-acc-btn logout" id="btnGoogleLogout">Logout</button>
            ` : `
              <span class="p-chip guest">Guest</span>
              <button class="p-acc-btn login" id="btnGoogleLogin">Connect Google 🌐</button>
            `}
          </div>
        </div>
      </div>

      <!-- PROGRESS / XP BAR -->
      <div class="profile-progress" style="--tier:${nextTierInfo.nextTier ? nextTierInfo.nextTier.color : userTier.color};">
        <div class="profile-progress-row">
          <span class="profile-progress-reps" style="color:${userTier.color}; text-shadow:0 0 18px ${userTier.bgGlow};">${profile.totalReps}</span>
          <span class="profile-progress-lbl">إجمالي العدّات 💥</span>
        </div>
        <div class="profile-progress-track">
          <div class="profile-progress-fill" style="width:${nextTierInfo.progressPct}%; background:${nextTierInfo.nextTier ? nextTierInfo.nextTier.gradient : userTier.gradient};"></div>
        </div>
        <div class="profile-progress-meta">
          ${nextTierInfo.nextTier ? `
            <span>التالي: <strong style="color:${nextTierInfo.nextTier.color}">${nextTierInfo.nextTier.icon} ${nextTierInfo.nextTier.name}</strong></span>
            <span>⏳ ${nextTierInfo.repsNeeded} تكرار</span>
          ` : `<span style="color:${userTier.color};">👑 أعلى رتبة!</span>`}
        </div>
      </div>

      <!-- STATS -->
      <div class="profile-stats">
        <div class="profile-stat">
          <span class="profile-stat-icon">🏆</span>
          <span class="profile-stat-val" style="color:var(--accent-yellow);">${profile.wins}</span>
          <span class="profile-stat-lbl">فوز</span>
        </div>
        <div class="profile-stat">
          <span class="profile-stat-icon">💥</span>
          <span class="profile-stat-val" style="color:var(--player-color);">${profile.totalReps}</span>
          <span class="profile-stat-lbl">عدّات</span>
        </div>
        <div class="profile-stat">
          <span class="profile-stat-icon">🚀</span>
          <span class="profile-stat-val" style="color:var(--accent-green);">${profile.maxRepsMatch}</span>
          <span class="profile-stat-lbl">أفضل مباراة</span>
        </div>
        <div class="profile-stat">
          <span class="profile-stat-icon">⏱️</span>
          <span class="profile-stat-val" style="color:#FF7B00;">${formatTime(profile.totalTimeSeconds)}</span>
          <span class="profile-stat-lbl">وقت التمرين</span>
        </div>
        <div class="profile-stat wide">
          <span class="profile-stat-icon">🔥</span>
          <span class="profile-stat-val" style="color:var(--opponent-color);">${profile.bestStreak}</span>
          <span class="profile-stat-lbl">أطول سلسلة انتصارات</span>
        </div>
      </div>

      <!-- CUSTOMIZATION -->
      <div class="profile-panel">
        <div class="profile-panel-title">🎨 تخصيص الشخصية</div>
        <div class="profile-presets">
          ${AVATAR_PRESETS.map((url, idx) => `
            <img class="preset-avatar-thumb ${url === profile.avatar ? 'selected' : ''}" data-url="${url}" src="${url}" alt="Preset ${idx + 1}" onerror="this.onerror=null; this.src='${getFallbackAvatar(profile.name, userTier.color)}';" />
          `).join('')}
        </div>
        <div class="profile-field">
          <label>${i18n.t('playerNameLabel')}</label>
          <input type="text" id="inputPlayerName" value="${profile.name}" maxlength="16" placeholder="Enter name..." />
        </div>
        <div class="profile-field">
          <label style="color:var(--accent-yellow); font-weight:700;">${i18n.t('appLanguageLabel')}</label>
          <select id="selectAppLanguage">
            ${LANGUAGES.map(lang => `
              <option value="${lang.code}" ${lang.code === currentLang ? 'selected' : ''}>${lang.name}</option>
            `).join('')}
          </select>
        </div>
        <div id="uploadStatusMsg"></div>
      </div>

      <!-- RANKS GALLERY (scrollable chips) -->
      <div class="profile-panel">
        <div class="profile-panel-title">🏅 رتب التصنيف</div>
        <div class="profile-ranks">
          ${TIERS.map(t => {
            const unlocked = profile.totalReps >= t.minReps;
            return `
              <div class="profile-rank-chip ${unlocked ? 'unlocked' : 'locked'}">
                <div class="profile-rank-ring" style="border:2px solid ${t.color}; box-shadow:0 0 10px ${t.bgGlow}; color:${t.color};">${t.icon}</div>
                <span class="profile-rank-name" style="color:${unlocked ? t.color : 'rgba(142,155,174,0.85)'};">${t.name}</span>
                <span class="profile-rank-req">${t.minReps === 0 ? 'مبتدئ' : `${t.minReps}+`}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- FOOTER ACTIONS -->
      <div class="profile-actions">
        <button class="p-action-btn legal-privacy" id="btnOpenPrivacyPolicy">🔒 سياسة الخصوصية</button>
        <button class="p-action-btn legal-terms" id="btnOpenTermsOfService">📜 شروط اللعبة</button>
      </div>

      <div class="profile-danger">
        <button class="p-danger-btn" id="btnDeleteAccount">⚠️ حذف الحساب نهائياً</button>
      </div>

      <div id="autoSaveStatus"></div>
    </div>
  `;

  container.appendChild(modalElem);

  // Dynamically compute and display the user's exact Global Rank Position
  (async () => {
    try {
      const leaderboard = await getFullLeaderboard();
      const userItem = leaderboard.find(p => p.isUser);
      const rankBadge = document.getElementById('userGlobalRankBadge');
      if (rankBadge && userItem) {
        rankBadge.innerHTML = `🏆 الترتيب العالمي: #${userItem.rank}`;
      }
    } catch (e) {
      console.warn('Rank calculation error:', e);
    }
  })();

  // Selected Avatar state
  let selectedAvatarUrl = profile.avatar;

  // Open Privacy Policy & Terms Handlers
  const openLegalModal = (type) => {
    if (container.contains(modalElem)) container.removeChild(modalElem);
    renderLegalModal(container, type, () => renderProfileModal(container, onCloseCallback));
  };

  const btnPrivacy = document.getElementById('btnOpenPrivacyPolicy');
  if (btnPrivacy) {
    btnPrivacy.addEventListener('click', () => openLegalModal('privacy'));
  }

  const btnTerms = document.getElementById('btnOpenTermsOfService');
  if (btnTerms) {
    btnTerms.addEventListener('click', () => openLegalModal('terms'));
  }

  // Delete Account Handler
  const deleteBtn = document.getElementById('btnDeleteAccount');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', async () => {
      if (confirm('هل أنت متاكد 100% من حذف حسابك وكافة إحصائياتك نهائياً من Supabase Cloud؟ لا يمكن التراجع عن هذا الإجراء!')) {
        const userEmail = authUser?.email || profile.email;
        deleteBtn.textContent = '⏳ جاري مسح كافة البيانات...';
        deleteBtn.disabled = true;

        if (userEmail) {
          await deleteProfileFromSupabase(userEmail);
        }

        localStorage.removeItem('fluxup_profile');
        localStorage.removeItem('flux_up_google_auth_v1');
        await authService.logout();

        if (modalElem && modalElem.parentNode) modalElem.parentNode.removeChild(modalElem);
        container.innerHTML = '';
        renderAuthModal(container, () => {
          window.location.reload();
        }, true);
      }
    });
  }

  // Auto-save helper
  async function autoSave() {
    try {
      const newName = document.getElementById('inputPlayerName')?.value.trim() || 'Player';
      const selectedLang = document.getElementById('selectAppLanguage')?.value || currentLang;
      const userEmail = authUser?.email || profile.email || '';

      const statusEl = document.getElementById('autoSaveStatus');
      if (statusEl) statusEl.textContent = '⏳ Saving...';
      const saved = saveProfileData({
        avatar: selectedAvatarUrl,
        name: newName,
        language: selectedLang,
        email: userEmail
      });
      const ok = await syncProfileToSupabase(saved);
      if (statusEl) statusEl.textContent = ok ? '✅ Saved to Cloud' : '💾 Saved Locally';
    } catch (e) {
      console.warn('autoSave error:', e);
    }
  }

  // Language Change Listener
  const langSelect = document.getElementById('selectAppLanguage');
  if (langSelect) {
    langSelect.addEventListener('change', (e) => {
      const selectedLang = e.target.value;
      i18n.setLanguage(selectedLang);
      autoSave();

      // Refresh Profile Modal to reflect new language
      if (modalElem && modalElem.parentNode) modalElem.parentNode.removeChild(modalElem);
      renderProfileModal(container, onCloseCallback);
    });
  }

  // Avatar preset selection
  modalElem.querySelectorAll('.preset-avatar-thumb').forEach(thumb => {
    thumb.addEventListener('click', () => {
      modalElem.querySelectorAll('.preset-avatar-thumb').forEach(t => t.classList.remove('selected'));
      thumb.classList.add('selected');
      selectedAvatarUrl = thumb.getAttribute('data-url');
      document.getElementById('currentAvatarImg').src = selectedAvatarUrl;
      autoSave();
    });
  });

  // Avatar upload overlay click
  document.getElementById('avatarUploadOverlay').addEventListener('click', () => {
    document.getElementById('avatarFileInput').click();
  });

  // File selected for upload
  document.getElementById('avatarFileInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const statusMsg = document.getElementById('uploadStatusMsg');
    statusMsg.textContent = '⏳ Uploading avatar...';

    const localUrl = URL.createObjectURL(file);
    document.getElementById('currentAvatarImg').src = localUrl;

    const userId = authUser?.email || authUser?.uid || 'user_' + Date.now();
    const publicUrl = await uploadAvatarToSupabase(file, userId);

    if (publicUrl) {
      selectedAvatarUrl = publicUrl;
      statusMsg.textContent = '✅ Avatar uploaded successfully!';
    } else {
      selectedAvatarUrl = localUrl;
      statusMsg.textContent = '⚠️ Saved locally';
    }
    autoSave();
  });

  // Google Login / Logout
  const loginBtn = document.getElementById('btnGoogleLogin');
  if (loginBtn) {
    loginBtn.addEventListener('click', () => {
      if (modalElem && modalElem.parentNode) modalElem.parentNode.removeChild(modalElem);
      renderAuthModal(container, () => renderProfileModal(container, onCloseCallback));
    });
  }

  const logoutBtn = document.getElementById('btnGoogleLogout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await authService.logout();
      if (modalElem && modalElem.parentNode) modalElem.parentNode.removeChild(modalElem);
      container.innerHTML = '';
      renderAuthModal(container, () => {
        window.location.reload();
      }, true);
    });
  }

  // Auto-save on name change (debounced)
  let nameTimer = null;
  document.getElementById('inputPlayerName').addEventListener('input', () => {
    clearTimeout(nameTimer);
    nameTimer = setTimeout(() => autoSave(), 600);
  });

  // Auto-save on close (instant close; cloud sync continues in background)
  document.getElementById('btnCloseProfile')?.addEventListener('click', () => {
    const newName = document.getElementById('inputPlayerName')?.value.trim() || 'Player';
    const selectedLang = document.getElementById('selectAppLanguage')?.value || currentLang;
    const userEmail = authUser?.email || profile.email || '';

    try {
      saveProfileData({
        avatar: selectedAvatarUrl,
        name: newName,
        language: selectedLang,
        email: userEmail
      });
    } catch (e) {}

    if (modalElem && modalElem.parentNode) modalElem.parentNode.removeChild(modalElem);
    if (onCloseCallback) onCloseCallback();
  });
}
