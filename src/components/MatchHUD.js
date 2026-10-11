/* ==========================================================================
   FLUX UP - MATCH HUD COMPONENT (i18n TRANSLATED)
   ========================================================================== */

import { getProfileData } from './ProfileModal.js';
import { i18n } from '../services/i18n.js';

export function createMatchHUD(opponent, onExitMatch) {
  const profile = getProfileData();

  const hudElem = document.createElement('div');
  hudElem.className = 'hud-container';
  hudElem.id = 'matchHUD';

  // Render 14 segment tug-of-war bar HTML
  let segmentsHtml = '';
  for (let i = 0; i < 14; i++) {
    segmentsHtml += `<div class="tug-segment" id="tugSeg_${i}"></div>`;
  }

  hudElem.innerHTML = `
    <div class="hud-top-row">
      <!-- Player Profile (YOU) -->
      <div class="hud-profile player">
        <div class="avatar-ring player">
          <img src="${profile.avatar}" alt="${profile.name}" />
        </div>
        <div class="score-display" id="hudPlayerScore">0</div>
        <div class="profile-info">
          <span class="profile-name">${profile.name}</span>
        </div>
      </div>

      <!-- Match Timer & Exit Button -->
      <div class="hud-center">
        <div class="hud-timer" id="hudMatchTimer">120s</div>
        <button class="hud-exit-btn" id="btnExitMatch">${i18n.t('exitMatch')}</button>
      </div>

      <!-- Opponent Profile -->
      <div class="hud-profile opponent">
        <div class="avatar-ring opponent">
          <img src="${opponent.avatar}" alt="${opponent.name}" />
        </div>
        <div class="score-display" id="hudOpponentScore">0</div>
        <div class="profile-info">
          <span class="profile-name">${opponent.name}</span>
        </div>
      </div>
    </div>

    <!-- Segmented Tug-Of-War Progress Bar -->
    <div class="tug-bar-container">
      <div class="tug-segments">
        ${segmentsHtml}
      </div>
    </div>
  `;

  // Attach Exit/Surrender Click Event
  setTimeout(() => {
    const exitBtn = hudElem.querySelector('#btnExitMatch');
    if (exitBtn) {
      exitBtn.addEventListener('click', () => {
        if (confirm('هل أنت تأكد من الانسحاب من المباراة؟ سيتم احتساب الفوز للمنافس 🚪')) {
          if (onExitMatch) onExitMatch();
        }
      });
    }
  }, 0);

  return hudElem;
}

export function updateHUD(playerScore, opponentScore, timeLeftSeconds) {
  const playerScoreElem = document.getElementById('hudPlayerScore');
  const oppScoreElem = document.getElementById('hudOpponentScore');
  const timerElem = document.getElementById('hudMatchTimer');

  if (playerScoreElem) playerScoreElem.innerText = playerScore;
  if (oppScoreElem) oppScoreElem.innerText = opponentScore;

  if (timerElem) {
    timerElem.innerText = `${timeLeftSeconds}s`;
    if (timeLeftSeconds <= 10) {
      timerElem.classList.add('urgent');
    } else {
      timerElem.classList.remove('urgent');
    }
  }

  // Update 14-segment Tug of War balance bar
  const totalReps = playerScore + opponentScore;
  const numSegments = 14;

  for (let i = 0; i < numSegments; i++) {
    const segElem = document.getElementById(`tugSeg_${i}`);
    if (!segElem) continue;

    segElem.className = 'tug-segment';

    if (totalReps === 0) {
      if (i < 7) segElem.classList.add('active-player');
      else segElem.classList.add('active-opponent');
    } else {
      const playerRatio = playerScore / totalReps;
      const playerSegmentThreshold = Math.round(playerRatio * numSegments);

      if (i < playerSegmentThreshold) {
        segElem.classList.add('active-player');
      } else {
        segElem.classList.add('active-opponent');
      }
    }
  }
}
