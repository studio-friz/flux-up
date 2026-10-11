/* ==========================================================================
   FLUX UP - RESULT SUMMARY MODAL COMPONENT (i18n TRANSLATED)
   ========================================================================== */

import { audioService } from '../services/audioService.js';
import { getProfileData, saveProfileData } from './ProfileModal.js';
import { i18n } from '../services/i18n.js';

export function renderResultModal(
  container,
  playerScore,
  opponentScore,
  formAccuracy,
  opponent,
  onPlayAgain,
  onReturnHome,
  forcedOutcome = null
) {
  let outcome = 'DRAW';
  let bannerClass = 'draw';
  let bannerText = i18n.t('drawBanner');

  if (forcedOutcome === 'VICTORY') {
    outcome = 'VICTORY';
    bannerClass = 'victory';
    bannerText = i18n.t('victorySurrenderBanner');
    audioService.playVictory();
  } else if (forcedOutcome === 'DEFEAT') {
    outcome = 'DEFEAT';
    bannerClass = 'defeat';
    bannerText = i18n.t('defeatBanner');
  } else if (playerScore > opponentScore) {
    outcome = 'VICTORY';
    bannerClass = 'victory';
    bannerText = i18n.t('victoryBanner');
    audioService.playVictory();
  } else if (opponentScore > playerScore) {
    outcome = 'DEFEAT';
    bannerClass = 'defeat';
    bannerText = i18n.t('defeatBanner');
  }

  // Pure effort-based rank points
  const repDiff = playerScore - opponentScore;
  let rankPointsChange = 0;

  if (outcome === 'VICTORY') {
    rankPointsChange = playerScore + (repDiff > 0 ? repDiff : 0);
  } else if (outcome === 'DEFEAT') {
    const diff = Math.abs(opponentScore - playerScore);
    rankPointsChange = -diff;
  }

  // Save Stats to Profile (Cumulative Reps for Tiers & Medals)
  const profile = getProfileData();
  const newWins = outcome === 'VICTORY' ? profile.wins + 1 : profile.wins;
  const newStreak = outcome === 'VICTORY' ? profile.winStreak + 1 : 0;
  const newBestStreak = Math.max(profile.bestStreak, newStreak);
  const newMaxReps = Math.max(profile.maxRepsMatch, playerScore);
  const newTotalReps = (profile.totalReps || 0) + (playerScore || 0);
  const newTime = (profile.totalTimeSeconds || 0) + 120; // 2 minutes match

  saveProfileData({
    wins: newWins,
    winStreak: newStreak,
    bestStreak: newBestStreak,
    maxRepsMatch: newMaxReps,
    totalReps: newTotalReps,
    totalTimeSeconds: newTime
  });

  const caloriesBurned = Math.round(playerScore * 0.45);
  const repsPerMin = (playerScore / 2).toFixed(1); // 2 minute match

  const pointsChangeText = rankPointsChange > 0
    ? `<span style="color: var(--accent-green);">+${rankPointsChange} Rank Points ⚡</span>`
    : rankPointsChange < 0
    ? `<span style="color: #FF4444;">${rankPointsChange} Rank Points 🔻</span>`
    : `<span style="color: var(--text-muted);">0 Points ⚖️</span>`;

  container.innerHTML = `
    <div class="screen-view result-modal active">
      <div class="result-banner ${bannerClass}">${bannerText}</div>

      <!-- Rank Points Difference Banner -->
      <div style="text-align: center; font-family: var(--font-hud); font-size: 0.95rem; font-weight: 700; margin-bottom: 4px;">
        ${i18n.t('rankPointsLabel')} ${pointsChangeText}
      </div>

      <div class="result-scores-row">
        <!-- Player Result -->
        <div class="result-score-card ${outcome === 'VICTORY' ? 'winner' : ''}">
          <div class="result-score-val" style="color: var(--player-color);">${playerScore}</div>
          <div class="result-score-lbl">${profile.name} ${i18n.t('youTag')}</div>
        </div>

        <div style="font-family: var(--font-hud); font-size: 1.5rem; color: var(--text-muted);">VS</div>

        <!-- Opponent Result -->
        <div class="result-score-card ${outcome === 'DEFEAT' ? 'winner' : ''}">
          <div class="result-score-val" style="color: var(--opponent-color);">${opponentScore}</div>
          <div class="result-score-lbl">${opponent.name}</div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="grid-stat-box">
          <span class="grid-stat-val">${formAccuracy}%</span>
          <span class="grid-stat-lbl">${i18n.t('accuracyLabel')}</span>
        </div>
        <div class="grid-stat-box">
          <span class="grid-stat-val">${repsPerMin}/min</span>
          <span class="grid-stat-lbl">${i18n.t('speedLabel')}</span>
        </div>
        <div class="grid-stat-box">
          <span class="grid-stat-val">${caloriesBurned} kcal</span>
          <span class="grid-stat-lbl">${i18n.t('caloriesLabel')}</span>
        </div>
        <div class="grid-stat-box">
          <span class="grid-stat-val">120 s</span>
          <span class="grid-stat-lbl">${i18n.t('matchDurationLabel')}</span>
        </div>
      </div>

      <div style="width: 100%; display: flex; flex-direction: column; gap: 10px; margin-top: 10px;">
        <button class="btn-primary" id="btnRematch">
          <span>${i18n.t('btnRematch')}</span>
        </button>
        <button class="btn-primary" id="btnHome" style="background: rgba(255,255,255,0.08); color: #FFF; box-shadow: none;">
          <span>${i18n.t('btnHome')}</span>
        </button>
      </div>
    </div>
  `;

  document.getElementById('btnRematch').addEventListener('click', () => onPlayAgain());
  document.getElementById('btnHome').addEventListener('click', () => onReturnHome());
}
