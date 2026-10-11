/* ==========================================================================
   FLUX UP - ULTRA PREMIUM FRONT HOME SCREEN (TRANSLATED)
   ========================================================================== */

import { getProfileData, renderProfileModal } from './ProfileModal.js';
import { renderLeaderboardModal } from './LeaderboardModal.js';
import { i18n } from '../services/i18n.js';
import { audioService } from '../services/audioService.js';
import { getTierForReps, getNextTierInfo } from '../services/tierService.js';
import { authService } from '../services/authService.js';
import { renderAuthModal } from './AuthModal.js';
import { connectivityService } from '../services/connectivityService.js';

export function renderStartScreen(container, onStartMatch, onStartSoloTraining) {
  const profile = getProfileData();
  const userTier = getTierForReps(profile.totalReps);
  const nextInfo = getNextTierInfo(profile.totalReps);

  const isOnline = connectivityService.isOnline();
  const isGuest = authService.isGuestUser();

  // Lifetime Quick Stats Grid
  const winsVal = Number.isFinite(Number(profile.wins)) ? Number(profile.wins) : 0;
  const repsVal = Number.isFinite(Number(profile.totalReps)) ? Number(profile.totalReps) : 0;
  const bestVal = Number.isFinite(Number(profile.maxRepsMatch)) ? Number(profile.maxRepsMatch) : 0;

  container.innerHTML = `
    <div class="screen-view start-screen active">
      <!-- Offline / Guest Status Bar -->
      ${!isOnline || isGuest ? `
        <div class="offline-status-bar">
          ${!isOnline ? '<span class="offline-dot-live">📶 وضع دون إنترنت — البيانات محفوظة محلياً</span>' : ''}
          ${isGuest ? `
            <button class="upgrade-account-btn" id="btnUpgradeAccount">
              <span>${isOnline ? '🔐 سجّل بحساب Google لحفظ ترقيمك' : '🔐 تصميم حساب عند توفر الإنترنت'}</span>
            </button>
          ` : ''}
        </div>
      ` : ''}
      <!-- Top Control Bar -->
      <div class="home-top-bar">
        <!-- User Profile Pill -->
        <button class="profile-open-btn" id="btnOpenProfile" title="${i18n.t('profileTitle')}" style="border: 1px solid ${userTier.color};">
          <div class="tier-avatar-ring ${userTier.ringClass}" style="width:28px; height:28px; padding:2px;">
            <img src="${profile.avatar}" alt="${profile.name}" />
          </div>
          <span>${profile.name}</span>
          <span style="font-size:0.75rem;">${userTier.icon}</span>
        </button>

        <!-- Right Buttons Group -->
        <div class="top-bar-right-group">
          <button class="top-icon-btn" id="btnOpenLeaderboard" title="${i18n.t('leaderboardTitle')}">🏆</button>
          <button class="sound-toggle-btn-inline" id="soundToggle" title="🎵 تشغيل / كتم الموسيقى">🎵</button>
        </div>
      </div>

      <!-- Hero Branding Area -->
      <div class="brand-hero">
        <div class="brand-logo-badge">${i18n.t('heroBadge')}</div>
        <h1 class="brand-title">${i18n.t('brandTitle')}</h1>
        <p class="brand-subtitle">${i18n.t('brandSubtitle')}</p>
      </div>

      <!-- Hero Visual Card with Glowing Light Rings -->
      <div class="home-hero-card">
        <div class="hero-card-glow"></div>
        <div class="hero-card-content">
          <span class="hero-card-icon">🥊</span>
          <div class="hero-card-text">
            <span class="hero-card-title">${i18n.t('heroTitle')}</span>
            <span class="hero-card-desc">${i18n.t('heroDesc')}</span>
          </div>
        </div>
      </div>

      <!-- Lifetime Quick Stats Grid -->
      <div class="home-stats-card">
        <div class="stat-item">
          <span class="stat-val" style="color: var(--accent-yellow);">${winsVal}</span>
          <span class="stat-lbl">${i18n.t('wins')}</span>
        </div>
        <div class="stat-item">
          <span class="stat-val" style="color: ${userTier.color};">${repsVal}</span>
          <span class="stat-lbl">${i18n.t('totalReps')}</span>
        </div>
        <div class="stat-item">
          <span class="stat-val" style="color: var(--accent-green);">${bestVal}</span>
          <span class="stat-lbl">${i18n.t('bestMatch')}</span>
        </div>
      </div>

      <!-- Next Tier Progress Bar -->
      ${nextInfo.nextTier ? `
        <div style="width:92%; max-width:400px; margin: 0 auto 10px auto; padding: 8px 14px; background: rgba(255,255,255,0.04); border-radius: 12px; border: 1px solid rgba(255,255,255,0.1);">
          <div style="display:flex; justify-content: space-between; font-size: 0.78rem; font-weight:700; color: var(--text-muted); margin-bottom: 5px;">
            <span>الرتبة القادمة: <strong style="color:${nextInfo.nextTier.color}">${nextInfo.nextTier.icon} ${nextInfo.nextTier.name}</strong></span>
            <span>باقي: ${nextInfo.repsNeeded} تكرار 💥</span>
          </div>
          <div style="width: 100%; height: 7px; background: rgba(255,255,255,0.08); border-radius: 4px; overflow: hidden;">
            <div style="width: ${nextInfo.progressPct}%; height: 100%; background: ${nextInfo.nextTier.gradient}; border-radius: 4px; transition: width 0.5s ease; box-shadow: 0 0 8px ${nextInfo.nextTier.bgGlow};"></div>
          </div>
        </div>
      ` : ''}
      <div class="home-actions-group">
        <!-- Main Quick Match Action Button -->
        <button class="btn-primary-hero" id="btnStartGame">
          <span>${i18n.t('btnQuickMatch')}</span>
        </button>

        <!-- Solo Training Button -->
        <button class="btn-solo-training" id="btnSoloTraining">
          <span>${i18n.t('btnSoloTraining')}</span>
        </button>
      </div>
    </div>
  `;

  // Sound Toggle Button Handler
  const soundBtn = document.getElementById('soundToggle');
  if (soundBtn) {
    soundBtn.innerText = audioService.muted ? '🔇' : '🎵';
    soundBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      audioService.init();
      const isMuted = audioService.toggleMute();
      soundBtn.innerText = isMuted ? '🔇' : '🎵';
    });
  }

  // Auto-start BGM on first user click anywhere (Browser Autoplay Requirement)
  const enableAudioOnGesture = (e) => {
    if (e.target && e.target.closest('#soundToggle')) return;
    if (!audioService.muted && !audioService.bgmPlaying) {
      audioService.init();
      audioService.startBGM('lobby');
    }
  };
  window.addEventListener('pointerdown', enableAudioOnGesture, { once: true });

  // Start Battle Match Event
  document.getElementById('btnStartGame').addEventListener('click', () => {
    onStartMatch();
  });

  // Start Solo Training Event
  const soloBtn = document.getElementById('btnSoloTraining');
  if (soloBtn && onStartSoloTraining) {
    soloBtn.addEventListener('click', () => {
      onStartSoloTraining();
    });
  }

  // Open Profile Modal Event
  const openProfile = () => {
    renderProfileModal(container, () => {
      renderStartScreen(container, onStartMatch, onStartSoloTraining);
    });
  };

  const profileBtn = document.getElementById('btnOpenProfile');
  if (profileBtn) profileBtn.addEventListener('click', openProfile);
  const profileNavBtn = document.getElementById('btnProfileNav');
  if (profileNavBtn) profileNavBtn.addEventListener('click', openProfile);

  // Open Leaderboard Modal Event
  const openLeaderboard = () => {
    renderLeaderboardModal(container, () => {
      renderStartScreen(container, onStartMatch, onStartSoloTraining);
    });
  };

  const leaderboardBtn = document.getElementById('btnOpenLeaderboard');
  if (leaderboardBtn) leaderboardBtn.addEventListener('click', openLeaderboard);
  const leaderboardNavBtn = document.getElementById('btnLeaderboardNav');
  if (leaderboardNavBtn) leaderboardNavBtn.addEventListener('click', openLeaderboard);

  // Upgrade to Google Account Button
  const upgradeBtn = document.getElementById('btnUpgradeAccount');
  if (upgradeBtn && isGuest) {
    upgradeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!connectivityService.isOnline()) {
        alert('🛜 أنت في وضع دون إنترنت الآن. اتصل بالإنترنت ثم سجّل بحساب Google لحفظ ترقيمك عالمياً.');
        return;
      }
      renderAuthModal(container, () => {
        renderStartScreen(container, onStartMatch, onStartSoloTraining);
      }, false);
    });
  }
}
