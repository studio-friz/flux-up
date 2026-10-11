/* ==========================================================================
   FLUX UP - PUBLIC PLAYER PROFILE MODAL COMPONENT (عرض ملف أي لاعب)
   ========================================================================== */

import { getTierForReps } from '../services/tierService.js';
import { i18n } from '../services/i18n.js';

export function renderPublicPlayerProfileModal(container, playerInfo) {
  // Remove any existing instance to prevent duplicate-ID dead buttons
  document.querySelectorAll('#publicPlayerProfileModal').forEach((el) => el.remove());

  const reps = playerInfo.score || playerInfo.total_reps || 0;
  const wins = playerInfo.wins || 0;
  const maxReps = playerInfo.max_reps_match || playerInfo.maxReps || reps;
  const streak = playerInfo.best_streak || playerInfo.win_streak || 0;
  const timeSecs = playerInfo.total_time_sec || 0;

  const tier = getTierForReps(reps);
  const cleanName = (playerInfo.name || 'Player').replace(/\s*\(.*?\)/g, '').trim();
  const avatarUrl = playerInfo.avatar || playerInfo.avatar_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80';

  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return mins > 0 ? `${mins}m ${s}s` : `${s}s`;
  };

  const modalElem = document.createElement('div');
  modalElem.className = 'screen-view profile-modal active';
  modalElem.id = 'publicPlayerProfileModal';
  modalElem.style.zIndex = '1100';

  modalElem.innerHTML = `
    <div class="profile-modal-card" style="border: 1.5px solid ${tier.color}; box-shadow: 0 0 30px ${tier.bgGlow};">
      <div class="profile-modal-header">
        <h2>${cleanName} 👤</h2>
        <button class="close-btn" id="btnClosePublicPlayerProfile">✕</button>
      </div>

      <!-- Player Avatar & Glowing Rank Ring -->
      <div style="display:flex; flex-direction:column; align-items:center; margin: 15px 0 10px 0; gap: 8px;">
        <div class="tier-avatar-ring ${tier.ringClass}" style="width: 95px; height: 95px; padding: 4.5px;">
          <img src="${avatarUrl}" alt="${cleanName}" style="border-radius:50%; width:100%; height:100%; object-fit:cover;" />
        </div>

        <div style="background: ${tier.bgGlow}; color: ${tier.color}; border: 1.5px solid ${tier.color}; padding: 6px 16px; border-radius: 20px; font-family: var(--font-hud); font-size: 0.95rem; font-weight: 800; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 0 15px ${tier.bgGlow}; margin-top: 4px;">
          ${tier.icon} ${tier.name}
        </div>

        <!-- ★ TOTAL REPS COUNTER (العدّاد الكبير) ★ -->
        <div style="display:flex; align-items:baseline; justify-content:center; gap:8px; margin-top:8px;">
          <span style="font-family: var(--font-hud); font-size: 2.8rem; font-weight: 900; color: ${tier.color}; text-shadow: 0 0 22px ${tier.bgGlow}; letter-spacing: 2px; line-height:1;">${reps}</span>
          <span style="font-family: var(--font-ui); font-size: 0.85rem; font-weight: 700; color: var(--text-muted);">إجمالي العدّات 💥</span>
        </div>
      </div>

      <!-- Player Stats Grid -->
      <div class="profile-stats-grid">
        <div class="p-stat-box" style="background: rgba(255,193,7,0.08); border-color: rgba(255,193,7,0.3);">
          <span class="p-stat-val" style="color: var(--accent-yellow);">${wins}</span>
          <span class="p-stat-lbl">${i18n.t('wins')}</span>
        </div>
        <div class="p-stat-box" style="background: rgba(0,210,255,0.08); border-color: rgba(0,210,255,0.3);">
          <span class="p-stat-val" style="color: var(--player-color);">${reps}</span>
          <span class="p-stat-lbl">${i18n.t('totalReps')}</span>
        </div>
        <div class="p-stat-box" style="background: rgba(0,255,136,0.08); border-color: rgba(0,255,136,0.3);">
          <span class="p-stat-val" style="color: var(--accent-green);">${maxReps}</span>
          <span class="p-stat-lbl">${i18n.t('bestMatch')}</span>
        </div>
        <div class="p-stat-box" style="background: rgba(255,123,0,0.08); border-color: rgba(255,123,0,0.3);">
          <span class="p-stat-val" style="color: #FF7B00;">${formatTime(timeSecs)}</span>
          <span class="p-stat-lbl">${i18n.t('workoutTime')}</span>
        </div>
        <div class="p-stat-box" style="grid-column: span 2; background: rgba(176,6,255,0.08); border-color: rgba(176,6,255,0.3);">
          <span class="p-stat-val" style="color: #E056FD;">${streak}</span>
          <span class="p-stat-lbl">${i18n.t('longestStreak')}</span>
        </div>
      </div>

      <!-- Action Button -->
      <div style="width: 100%; margin-top: 15px;">
        <button class="btn-primary" id="btnClosePlayerModalView" style="width:100%; border-radius:20px;">
          <span>${i18n.t('closeBtn')}</span>
        </button>
      </div>
    </div>
  `;

  container.appendChild(modalElem);

  const closeModal = () => {
    if (container.contains(modalElem)) container.removeChild(modalElem);
  };

  document.getElementById('btnClosePublicPlayerProfile').addEventListener('click', closeModal);
  document.getElementById('btnClosePlayerModalView').addEventListener('click', closeModal);
}
