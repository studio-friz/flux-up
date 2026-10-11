/* ==========================================================================
   FLUX UP - SOLO TRAINING VIEW COMPONENT (PUSH-UP PERSONAL BEST CHALLENGE)
   ========================================================================== */

import { i18n } from '../services/i18n.js';
import { audioService } from '../services/audioService.js';

export function renderSoloTrainingView(container, onStart, onStop) {
  container.innerHTML = `
    <div class="screen-view solo-training active" id="soloTrainingView">
      <div class="match-split-container">
        <div class="player-video-box full-screen">
          <video id="soloVideo" playsinline muted></video>
          <canvas id="soloCanvas"></canvas>

          <div class="pose-feedback-badge" id="soloFeedback">${i18n.t('soloCountdown')}</div>
          <div class="rep-flash" id="soloRepFlash">+1</div>
        </div>
      </div>

      <!-- Solo Training HUD Overlay -->
      <div class="solo-hud-overlay">
        <!-- Minimal top bar: timer only, top-right -->
        <div class="solo-timer-pill" id="soloTimerDisplay">00:00</div>

        <!-- Central Hero Rep Counter -->
        <div class="solo-hero-rep">
          <div class="solo-hero-number" id="soloRepsDisplay">0</div>
          <div class="solo-hero-label">${i18n.t('soloReps')}</div>
        </div>

        <!-- Minimal bottom controls -->
        <div class="solo-bottom-bar">
          <button class="solo-mini-btn solo-mini-pause" id="soloPauseBtn">⏸️</button>
          <button class="solo-mini-btn solo-mini-finish" id="soloFinishBtn">⏹️</button>
        </div>
      </div>

      <!-- Countdown Overlay -->
      <div class="match-countdown-overlay" id="soloCountdownOverlay">
        <div class="countdown-card-inner">
          <div class="countdown-title-badge">🏋️ ${i18n.t('soloTitle')}</div>
          <div class="cd-big-number" id="soloCdNumber">3</div>
          <div class="cd-status-text" id="soloCdStatus">${i18n.t('soloCountdown')}</div>
        </div>
      </div>
    </div>
  `;

  setTimeout(() => {
    const pauseBtn = document.getElementById('soloPauseBtn');
    const finishBtn = document.getElementById('soloFinishBtn');

    if (pauseBtn) {
      pauseBtn.addEventListener('click', () => {
        if (onStart && onStart.pause) onStart.pause();
        const isPaused = pauseBtn.dataset.paused === 'true';
        if (isPaused) {
          pauseBtn.textContent = '⏸️';
          pauseBtn.dataset.paused = 'false';
          pauseBtn.classList.remove('solo-mini-paused');
          if (onStart && onStart.resume) onStart.resume();
        } else {
          pauseBtn.textContent = '▶️';
          pauseBtn.dataset.paused = 'true';
          pauseBtn.classList.add('solo-mini-paused');
        }
      });
    }

    if (finishBtn) {
      finishBtn.addEventListener('click', () => {
        if (confirm('هل أنت متأكد من إنهاء الجلسة؟ 🏋️')) {
          if (onStop) onStop();
        }
      });
    }
  }, 0);
}

export function updateSoloHUD(reps, elapsedSeconds) {
  const repsElem = document.getElementById('soloRepsDisplay');
  const timerElem = document.getElementById('soloTimerDisplay');

  if (repsElem) repsElem.innerText = reps;

  if (timerElem) {
    const mins = Math.floor(elapsedSeconds / 60);
    const secs = elapsedSeconds % 60;
    timerElem.innerText = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
}

export function renderSoloResult(container, reps, elapsedSeconds, formAccuracy, isNewRecord, onTryAgain, onHome, personalBest = 0) {
  const mins = Math.floor(elapsedSeconds / 60);
  const secs = elapsedSeconds % 60;
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const caloriesBurned = Math.round(reps * 0.45);
  const repsPerMin = elapsedSeconds > 0 ? (reps / (elapsedSeconds / 60)).toFixed(1) : '0';

  if (isNewRecord) {
    audioService.playVictory();
  }

  container.innerHTML = `
    <div class="screen-view solo-result active">
      <div class="solo-result-banner ${isNewRecord ? 'new-record' : 'complete'}">
        ${isNewRecord ? i18n.t('soloNewRecord') : i18n.t('soloSessionComplete')}
      </div>

      <div class="solo-result-card">
        <div class="solo-result-main">
          <div class="solo-result-big-number" style="color: ${isNewRecord ? 'var(--accent-yellow)' : 'var(--player-color)'};">${reps}</div>
          <div class="solo-result-big-label">${i18n.t('soloResultReps')}</div>
        </div>

        <div class="solo-result-grid">
          <div class="solo-result-item">
            <span class="solo-result-val">${timeStr}</span>
            <span class="solo-result-lbl">${i18n.t('soloResultTime')}</span>
          </div>
          <div class="solo-result-item">
            <span class="solo-result-val">${formAccuracy}%</span>
            <span class="solo-result-lbl">${i18n.t('soloResultAccuracy')}</span>
          </div>
          <div class="solo-result-item">
            <span class="solo-result-val">${repsPerMin}</span>
            <span class="solo-result-lbl">${i18n.t('speedLabel')}</span>
          </div>
          <div class="solo-result-item">
            <span class="solo-result-val">${caloriesBurned}</span>
            <span class="solo-result-lbl">${i18n.t('caloriesLabel')}</span>
          </div>
        </div>

        ${isNewRecord
          ? `<div class="solo-result-record-msg">🏆 ${i18n.t('soloResultNewRecord')}</div>`
          : `<div class="solo-result-record-msg">${i18n.t('soloResultNotNewRecord', { count: Math.max(personalBest, reps) })}</div>`
        }
      </div>

      <div class="solo-result-actions">
        <button class="btn-primary-hero" id="soloTryAgainBtn">${i18n.t('soloTryAgain')}</button>
        <button class="btn-secondary-glass" id="soloHomeBtn">${i18n.t('soloBackHome')}</button>
      </div>
    </div>
  `;

  setTimeout(() => {
    const tryAgainBtn = document.getElementById('soloTryAgainBtn');
    const homeBtn = document.getElementById('soloHomeBtn');

    if (tryAgainBtn) tryAgainBtn.addEventListener('click', onTryAgain);
    if (homeBtn) homeBtn.addEventListener('click', onHome);
  }, 0);
}
