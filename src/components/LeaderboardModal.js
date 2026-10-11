/* ==========================================================================
   FLUX UP - REAL SUPABASE GLOBAL LEADERBOARD (WITH PLAYER PROFILE CLICK)
   ========================================================================== */

import { getProfileData } from './ProfileModal.js';
import { fetchLeaderboardFromSupabase } from '../services/supabaseClient.js';
import { authService } from '../services/authService.js';
import { i18n } from '../services/i18n.js';
import { getTierForReps } from '../services/tierService.js';
import { renderPublicPlayerProfileModal } from './PlayerProfileModal.js';
import { renderAuthModal } from './AuthModal.js';

export async function getFullLeaderboard() {
  const currentProfile = getProfileData();
  const authUser = authService.getUser();
  const userEmail = authUser?.email || currentProfile.email;

  // 1. Fetch real accounts from Supabase Cloud DB (Dual-Engine SDK + Direct REST)
  const realCloudData = (await fetchLeaderboardFromSupabase()) || [];

  let rawList = [];

  if (realCloudData && realCloudData.length > 0) {
    // Filter to only include real users connected with Google/real email accounts (excluding guests/fake bots)
    const realAccountsOnly = realCloudData.filter(row => {
      if (!row || !row.email) return false;
      const email = row.email.toLowerCase().trim();
      return email.includes('@') && !email.includes('@fluxup.app');
    });

    // Map real database records
    rawList = realAccountsOnly.map(row => {
      const isUser = (userEmail && row.email && row.email.toLowerCase() === userEmail.toLowerCase()) ||
                     (row.name && row.name.trim().toLowerCase() === currentProfile.name.trim().toLowerCase());
      const reps = Number(row.total_reps) || 0;
      const activeAvatar = isUser ? (currentProfile.avatar || row.avatar_url) : (row.avatar_url || currentProfile.avatar);
      const tier = getTierForReps(reps);

      return {
        isUser,
        name: isUser ? `${currentProfile.name} ${i18n.t('youTag')}` : row.name || 'Player',
        score: reps,
        wins: Number(row.wins) || 0,
        max_reps_match: Number(row.max_reps_match) || reps,
        total_time_sec: Number(row.total_time_sec) || 0,
        best_streak: Number(row.best_streak) || 0,
        avatar: activeAvatar,
        tier: tier,
        country: '🌐'
      };
    });
  }

  // Ensure current user is included if authenticated with real email
  const hasUser = rawList.some(item => item.isUser);
  if (!hasUser && userEmail && !userEmail.includes('@fluxup.app')) {
    const userReps = Number(currentProfile.totalReps) || 0;
    rawList.push({
      isUser: true,
      name: `${currentProfile.name} ${i18n.t('youTag')}`,
      score: userReps,
      wins: Number(currentProfile.wins) || 0,
      max_reps_match: Number(currentProfile.maxRepsMatch) || userReps,
      total_time_sec: Number(currentProfile.totalTimeSeconds) || 0,
      best_streak: Number(currentProfile.bestStreak) || 0,
      avatar: currentProfile.avatar,
      tier: getTierForReps(userReps),
      country: '🌐'
    });
  }

  // Sort descending by score (total_reps)
  rawList.sort((a, b) => b.score - a.score);

  // Assign Ranks
  rawList.forEach((item, idx) => {
    item.rank = idx + 1;
  });

  return rawList;
}

export async function renderLeaderboardModal(container, onCloseCallback) {
  // Remove any existing instance to prevent duplicate-ID dead buttons
  document.querySelectorAll('#leaderboardModal').forEach((el) => el.remove());

  const modalElem = document.createElement('div');
  modalElem.className = 'screen-view leaderboard-modal active';
  modalElem.id = 'leaderboardModal';

  // Initial Loading View
  modalElem.innerHTML = `
    <div class="leaderboard-modal-card">
      <div class="leaderboard-header">
        <div class="lb-title-group">
          <h2>${i18n.t('leaderboardTitle')}</h2>
          <span class="lb-subtitle">${i18n.t('leaderboardSub')}</span>
        </div>
        <button class="close-btn" id="btnCloseLeaderboard">✕</button>
      </div>
      <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding: 40px 0; gap: 12px;">
        <div class="auth-spinner"></div>
        <span style="color: var(--accent-yellow); font-size: 0.85rem;">Supabase Cloud...</span>
      </div>
    </div>
  `;

  container.appendChild(modalElem);

  document.getElementById('btnCloseLeaderboard').addEventListener('click', () => {
    if (container.contains(modalElem)) container.removeChild(modalElem);
    if (onCloseCallback) onCloseCallback();
  });

  // Fetch real data asynchronously
  let leaderboard = [];
  try {
    leaderboard = await getFullLeaderboard();
  } catch (err) {
    console.warn('Leaderboard fetch error:', err);
    if (!container.contains(modalElem)) return;
    const card = modalElem.querySelector('.leaderboard-modal-card');
    if (card) {
      const spinnerRow = card.querySelector('div[style*="align-items:center"]');
      if (spinnerRow) {
        spinnerRow.innerHTML = `
          <span style="color:#FF6B6B; font-size:0.85rem; text-align:center;">⚠️ تعذر الاتصال بقاعدة البيانات<br>تحقق من اتصال الإنترنت وحاول مجدداً</span>
          <button class="btn-primary" id="btnRetryLeaderboard" style="padding:9px 24px; border-radius:22px; font-size:0.85rem;">🔄 إعادة المحاولة</button>
        `;
        document.getElementById('btnRetryLeaderboard')?.addEventListener('click', () => {
          renderLeaderboardModal(container, onCloseCallback);
        });
      }
    }
    return;
  }
  if (!container.contains(modalElem)) return;
  const userRankItem = leaderboard.find(item => item.isUser);

  const top3 = leaderboard.slice(0, 3);
  const restList = leaderboard.slice(3);

  const authUser = authService.getUser();
  const currentProfile = getProfileData();
  const isGuest = !authUser || !authUser.email || authUser.email.includes('@fluxup.app') || !currentProfile.isGoogleAuth;

  // Update Modal Content with EXACT Database Records & Glowing Rank Rings
  modalElem.querySelector('.leaderboard-modal-card').innerHTML = `
    <div class="leaderboard-header">
      <div class="lb-title-group">
        <h2>${i18n.t('leaderboardTitle')}</h2>
        <span class="lb-subtitle">${i18n.t('leaderboardSub')}</span>
      </div>
      <button class="close-btn" id="btnCloseLeaderboard">✕</button>
    </div>

    ${isGuest ? `
      <!-- Guest Google Linking Call-to-Action Banner -->
      <div class="guest-leaderboard-banner" style="background: linear-gradient(135deg, rgba(255, 230, 0, 0.12), rgba(0, 240, 255, 0.12)); border: 1.5px dashed var(--accent-yellow); border-radius: 16px; padding: 12px 14px; margin-bottom: 10px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px;">
        <div style="font-size: 0.82rem; font-weight: 700; color: #FFF; line-height: 1.4;">
          ⚡ أنت تلعب حالياً كـ <strong>ضيف</strong>!<br>لظهور اسمك وإنجازاتك في التصنيف العالمي، قم بربط حسابك بـ Google لمزامنة جميع بياناتك تلقائياً.
        </div>
        <button class="btn-primary" id="btnLinkGoogleAccount" style="padding: 8px 20px; border-radius: 22px; font-size: 0.85rem; background: linear-gradient(135deg, #4285F4 0%, #0072FF 100%); box-shadow: 0 4px 15px rgba(66, 133, 244, 0.4); display: flex; align-items: center; justify-content: center; gap: 8px; font-weight: 800; cursor: pointer; border: none; color: #FFF;">
          <svg viewBox="0 0 24 24" style="width:18px; height:18px; flex-shrink:0;"><path fill="#FFF" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#FFF" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FFF" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#FFF" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
          <span>ربط الحساب بـ Google والمزامنة ⚡</span>
        </button>
      </div>
    ` : `
      <!-- Live Supabase Status Badge -->
      <div style="display:flex; justify-content:center; align-items:center; gap: 6px; font-size: 0.72rem; color: #00FF88; background: rgba(0,255,136,0.06); padding: 4px 10px; border-radius: 20px; border: 1px solid rgba(0,255,136,0.2); margin-bottom: 8px;">
        <span>🌐 Live Leaderboard: ${leaderboard.length} Accounts (إضغط لفتح الملف الشخصي)</span>
      </div>
    `}

    <!-- Top 3 Podium Section with Glowing Rank Rings -->
    <div class="podium-section">
      <!-- 2nd Place -->
      ${top3[1] ? `
        <div class="podium-card silver lb-clickable-player" data-rank="${top3[1].rank}" style="cursor:pointer;">
          <div class="podium-avatar-wrapper tier-avatar-ring ${top3[1].tier.ringClass}">
            <span class="podium-rank-badge">#2</span>
            <img src="${top3[1].avatar}" alt="${top3[1].name}" />
          </div>
          <span class="podium-name">${top3[1].name}</span>
          <span style="font-size:0.68rem; font-weight:800; color:${top3[1].tier.color}; margin-top:2px;">${top3[1].tier.name}</span>
          <span class="podium-score">${top3[1].score} 💥</span>
        </div>
      ` : ''}

      <!-- 1st Place (Gold Champion) -->
      ${top3[0] ? `
        <div class="podium-card gold lb-clickable-player" data-rank="${top3[0].rank}" style="cursor:pointer;">
          <div class="crown-icon">👑</div>
          <div class="podium-avatar-wrapper gold-ring tier-avatar-ring ${top3[0].tier.ringClass}">
            <span class="podium-rank-badge gold-badge">#1</span>
            <img src="${top3[0].avatar}" alt="${top3[0].name}" />
          </div>
          <span class="podium-name gold-name">${top3[0].name}</span>
          <span style="font-size:0.72rem; font-weight:800; color:${top3[0].tier.color}; margin-top:2px;">${top3[0].tier.name}</span>
          <span class="podium-score gold-score">${top3[0].score} 💥</span>
        </div>
      ` : ''}

      <!-- 3rd Place -->
      ${top3[2] ? `
        <div class="podium-card bronze lb-clickable-player" data-rank="${top3[2].rank}" style="cursor:pointer;">
          <div class="podium-avatar-wrapper tier-avatar-ring ${top3[2].tier.ringClass}">
            <span class="podium-rank-badge">#3</span>
            <img src="${top3[2].avatar}" alt="${top3[2].name}" />
          </div>
          <span class="podium-name">${top3[2].name}</span>
          <span style="font-size:0.68rem; font-weight:800; color:${top3[2].tier.color}; margin-top:2px;">${top3[2].tier.name}</span>
          <span class="podium-score">${top3[2].score} 💥</span>
        </div>
      ` : ''}
    </div>

    <!-- Remaining Ranked Players List -->
    <div class="leaderboard-list">
      ${restList.map(item => `
        <div class="lb-row-card lb-clickable-player ${item.tier.ringClass.replace('ring-', 'tier-card-')} ${item.isUser ? 'user-highlight' : ''}" data-rank="${item.rank}" style="cursor:pointer;">
          <div class="lb-row-left">
            <span class="lb-rank-num">#${item.rank}</span>
            <div class="lb-avatar tier-avatar-ring ${item.tier.ringClass}">
              <img src="${item.avatar}" alt="${item.name}" />
            </div>
            <div class="lb-player-info">
              <span class="lb-player-name">${item.name}</span>
              <span class="lb-tier-badge" style="background:${item.tier.bgGlow}; color:${item.tier.color}; border: 1px solid ${item.tier.color}; font-weight:800;">${item.tier.name}</span>
            </div>
          </div>
          <div class="lb-row-right">
            <span class="lb-score-val" style="color:${item.tier.color};">${item.score}</span>
            <span class="lb-score-lbl">reps</span>
          </div>
        </div>
      `).join('')}
    </div>

    <!-- Sticky Bottom Player Rank Bar -->
    ${userRankItem ? `
      <div class="user-sticky-rank-bar lb-clickable-player" data-rank="${userRankItem.rank}" style="border-top: 2px solid ${userRankItem.tier.color}; cursor:pointer;">
        <div class="user-rank-info">
          <span class="user-rank-badge" style="background:${userRankItem.tier.bgGlow}; color:${userRankItem.tier.color};">${userRankItem.tier.name} #${userRankItem.rank}</span>
          <span class="user-rank-name">${userRankItem.name}</span>
        </div>
        <span class="user-rank-score">${userRankItem.score} 💥</span>
      </div>
    ` : ''}
  `;

  // Bind Guest Link Google Account Button
  document.getElementById('btnLinkGoogleAccount')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (container.contains(modalElem)) container.removeChild(modalElem);
    renderAuthModal(
      container,
      () => { renderLeaderboardModal(container, onCloseCallback); },
      false,
      'قم بربط حسابك بـ Google لنقل إنجازاتك من الضيف إلى حسابك الدائم والظهور في التصنيف العالمي 🏆'
    );
  });

  // Attach Click Listener to Open Public Player Profile Modal
  modalElem.querySelectorAll('.lb-clickable-player').forEach(card => {
    card.addEventListener('click', (e) => {
      e.stopPropagation();
      const rankNum = Number(card.getAttribute('data-rank'));
      const playerItem = leaderboard.find(p => p.rank === rankNum);
      if (playerItem) {
        const rootContainer = document.getElementById('app') || modalElem.parentNode || container;
        renderPublicPlayerProfileModal(rootContainer, playerItem);
      }
    });
  });

  // Re-bind close event
  document.getElementById('btnCloseLeaderboard').addEventListener('click', () => {
    if (container.contains(modalElem)) container.removeChild(modalElem);
    if (onCloseCallback) onCloseCallback();
  });
}
