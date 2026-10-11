/* ==========================================================================
   FLUX UP - AUTOMATIC SUPABASE REALTIME MULTIPLAYER MATCHMAKING (i18n)
   ========================================================================== */

import { OPPONENT_ROSTER } from '../services/opponentAI.js';
import { audioService } from '../services/audioService.js';
import { realtimeMultiplayer } from '../services/realtimeMultiplayer.js';
import { getProfileData } from './ProfileModal.js';
import { supabase } from '../services/supabaseClient.js';
import { i18n } from '../services/i18n.js';
import { connectivityService } from '../services/connectivityService.js';

export async function startMatchmaking(container, onMatchFound, onCancel) {
  const currentProfile = getProfileData();
  let isCancelled = false;
  let searchTimerInterval = null;
  let countdownInterval = null;
  let dbPollInterval = null;

  let searchSecondsLeft = 30; // 30-second full search timer

  container.innerHTML = `
    <div class="screen-view matchmaking-screen active">
      <div class="radar-container">
        <div class="radar-ring"></div>
        <div class="radar-ring"></div>
        <div class="radar-ring"></div>
        <div class="radar-center-avatar">
          <img src="${currentProfile.avatar}" alt="You" />
        </div>
      </div>

      <div class="match-status-title" id="matchStatusText">${i18n.t('searchingRoom')}</div>

      <div class="match-found-card" id="matchCard">
        <div class="opp-details">
          <div class="opp-avatar">
            <img id="oppAvatarImg" src="" alt="Opponent" />
          </div>
          <div style="text-align: right;">
            <div class="opp-name" id="oppNameText">...</div>
            <div class="opp-rank" id="oppRankText">PLAYER</div>
          </div>
        </div>
        <div style="font-family: var(--font-hud); font-weight: 800; color: var(--opponent-color);">VS</div>
      </div>

      <!-- Cancel Search Button -->
      <button class="btn-cancel-search" id="btnCancelMatchmaking">
        <span>${i18n.t('cancelSearch')}</span>
      </button>
    </div>
  `;

  // Attach Cancel Click Event
  const cancelBtn = document.getElementById('btnCancelMatchmaking');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', async () => {
      isCancelled = true;
      if (searchTimerInterval) clearInterval(searchTimerInterval);
      if (countdownInterval) clearInterval(countdownInterval);
      if (dbPollInterval) clearInterval(dbPollInterval);

      const userHostId = currentProfile.email || currentProfile.name;
      await realtimeMultiplayer.deleteRoom(null, userHostId);
      await realtimeMultiplayer.leaveChannel(true);

      audioService.playBeep(false);
      if (onCancel) onCancel();
    });
  }

  audioService.playBeep(false);

  // Build & launch helpers (defined early so the offline path below can use them)
  const buildAIOpponent = () => {
    const fallbackBot = OPPONENT_ROSTER[Math.floor(Math.random() * OPPONENT_ROSTER.length)];
    return {
      ...fallbackBot,
      rank: 'AI BOT 🤖',
      isRealMultiplayer: false
    };
  };

  // Helper function to launch match with matched opponent
  const launchMatchWithOpponent = (opponentData) => {
    if (isCancelled) return;
    if (searchTimerInterval) clearInterval(searchTimerInterval);
    if (dbPollInterval) clearInterval(dbPollInterval);

    const statusText = document.getElementById('matchStatusText');
    const matchCard = document.getElementById('matchCard');
    const oppAvatarImg = document.getElementById('oppAvatarImg');
    const oppNameText = document.getElementById('oppNameText');
    const oppRankText = document.getElementById('oppRankText');

    if (oppAvatarImg) oppAvatarImg.src = opponentData.avatar;
    if (oppNameText) oppNameText.innerText = opponentData.name;
    if (oppRankText) oppRankText.innerText = opponentData.rank;

    if (statusText) {
      if (opponentData.isRealMultiplayer) {
        statusText.innerHTML = `<span style="color: var(--accent-green);">${i18n.t('matchedHuman')}</span>`;
      } else {
        statusText.innerHTML = `<span style="color: var(--accent-yellow); font-size: 0.9rem;">${i18n.t('fallbackAI')}</span>`;
      }
    }

    if (matchCard) matchCard.classList.add('visible');
    audioService.playWhistle();

    // Hand off immediately to match screen countdown overlay with camera warm-up
    setTimeout(() => {
      if (!isCancelled && onMatchFound) {
        onMatchFound(opponentData);
      }
    }, 1200);
  };

  // OFFLINE MODE: Skip the online room search entirely and go straight to an
  // AI opponent so the app is fully playable without internet.
  if (!connectivityService.isOnline()) {
    launchMatchWithOpponent(buildAIOpponent());
    const statusText = document.getElementById('matchStatusText');
    if (statusText) statusText.innerText = i18n.t('offlineAIMatch');
    return;
  }

  // 1. Try finding or creating a quick room in Supabase DB.
  //    A hard timeout guarantees the radar screen can NEVER hang forever
  //    (e.g. when the network is unreachable but the browser still reports
  //    "online"). On failure/timeout we fall back to an AI opponent.
  const roomInfo = await Promise.race([
    realtimeMultiplayer.findOrCreateQuickRoom(currentProfile),
    new Promise((resolve) => setTimeout(() => resolve(null), 8000))
  ]);

  if (isCancelled) return;

  // Online search failed or timed out -> start an AI match right away.
  if (!roomInfo) {
    launchMatchWithOpponent(buildAIOpponent());
    return;
  }

  // SCENARIO A: Phone 2 joined Phone 1's existing room!
  if (roomInfo && !roomInfo.isHost && roomInfo.host) {
    const realOpponent = {
      id: 'real_' + Date.now(),
      name: roomInfo.host.name,
      avatar: roomInfo.host.avatar,
      rank: 'REAL PLAYER 🌐',
      isRealMultiplayer: true,
      roomId: roomInfo.id
    };

    // Broadcast join event over WebSocket
    realtimeMultiplayer.connectRealtimeChannel(roomInfo.id);
    realtimeMultiplayer.broadcastPlayerJoined(roomInfo.id, currentProfile);

    launchMatchWithOpponent(realOpponent);
    return;
  }

  // SCENARIO B: Phone 1 created a new room & is waiting for Phone 2 to join
  const statusText = document.getElementById('matchStatusText');
  if (statusText) {
    statusText.innerText = i18n.t('waitingOpponent', { sec: searchSecondsLeft });
  }

  const roomId = roomInfo ? roomInfo.id : 'QM_' + Date.now();

  // Connect WebSockets Channel to listen for Phone 2 joining
  realtimeMultiplayer.connectRealtimeChannel(roomId, {
    onOpponentJoined: (guestData) => {
      const realOpponent = {
        id: 'real_' + Date.now(),
        name: guestData.name,
        avatar: guestData.avatar,
        rank: 'REAL PLAYER 🌐',
        isRealMultiplayer: true,
        roomId: roomId
      };
      launchMatchWithOpponent(realOpponent);
    }
  });

  // DB Polling as secondary backup for guest join
  dbPollInterval = setInterval(async () => {
    if (isCancelled) {
      clearInterval(dbPollInterval);
      return;
    }
    try {
      const { data: roomData } = await supabase
        .from('rooms')
        .select('*')
        .eq('id', roomId)
        .single();

      if (roomData && roomData.guest_name) {
        clearInterval(dbPollInterval);
        const realOpponent = {
          id: 'real_' + Date.now(),
          name: roomData.guest_name,
          avatar: roomData.guest_avatar || currentProfile.avatar,
          rank: 'REAL PLAYER 🌐',
          isRealMultiplayer: true,
          roomId: roomId
        };
        launchMatchWithOpponent(realOpponent);
      }
    } catch (e) {}
  }, 1000);

  // 30-Second Search Timer Countdown
  searchTimerInterval = setInterval(() => {
    if (isCancelled) {
      clearInterval(searchTimerInterval);
      return;
    }

    searchSecondsLeft--;
    const matchCard = document.getElementById('matchCard');
    if (statusText && searchSecondsLeft > 0 && (!matchCard || !matchCard.classList.contains('visible'))) {
      statusText.innerText = i18n.t('waitingOpponent', { sec: searchSecondsLeft });
    }

    // If 30 seconds pass and no phone joined -> AI Fallback & Delete Waiting Room!
    if (searchSecondsLeft <= 0) {
      clearInterval(searchTimerInterval);
      clearInterval(dbPollInterval);
      realtimeMultiplayer.deleteRoom(roomId);

      const fallbackBot = OPPONENT_ROSTER[Math.floor(Math.random() * OPPONENT_ROSTER.length)];
      const aiOpponent = {
        ...fallbackBot,
        rank: 'AI BOT 🤖',
        isRealMultiplayer: false
      };

      launchMatchWithOpponent(aiOpponent);
    }
  }, 1000);
}
