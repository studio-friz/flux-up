/* ==========================================================================
   FLUX UP - MAIN APPLICATION ENTRY & REALTIME MULTIPLAYER ROUTER
   ========================================================================== */

import { renderStartScreen } from './components/StartScreen.js';
import { startMatchmaking } from './components/Matchmaking.js';
import { createMatchHUD, updateHUD } from './components/MatchHUD.js';
import { renderResultModal } from './components/ResultModal.js';
import { renderSoloTrainingView, updateSoloHUD, renderSoloResult } from './components/SoloTrainingView.js';

import { PoseDetectorService } from './services/poseDetector.js';
import { PushUpCounter } from './services/exerciseCounter.js';
import { SoloTrainingCounter } from './services/soloTrainingCounter.js';
import { OpponentAI } from './services/opponentAI.js';
import { audioService } from './services/audioService.js';
import { realtimeMultiplayer } from './services/realtimeMultiplayer.js';
import { supabase } from './services/supabaseClient.js';

import { authService } from './services/authService.js';
import { renderAuthModal } from './components/AuthModal.js';

import { getProfileData, saveProfileData } from './components/ProfileModal.js';
import { admobService } from './services/admobService.js';

class FluxUpApp {
  constructor() {
    this.appContainer = document.getElementById('app');
    this.currentView = 'START';
    
    this.poseDetector = null;
    this.exerciseCounter = null;
    this.opponentAI = null;
    
    this.playerScore = 0;
    this.opponentScore = 0;
    this.matchTimer = 120; // 2 minutes (120s)
    this.timerInterval = null;
    this.heartbeatInterval = null;
    this.roomMonitorInterval = null;
    this.lastOpponentHeartbeat = Date.now();
    this.currentOpponent = null;
    this.hasEndedMatch = false;
    
    this.init();
  }

  async init() {
    await authService.ensureSessionRestored();

    // Always have a usable profile: auto-create a local guest if no account
    if (!authService.getUser()) {
      authService.ensureGuest();
    }

    // Initialize Google AdMob Service & Preload Interstitial Ad
    admobService.init();

    // Background pre-warm MediaPipe Pose model binaries for zero-lag start
    PoseDetectorService.prewarm();

    // Open the camera in the background right away so it is ready the moment
    // the player enters a battle — no waiting, no losing to others.
    PoseDetectorService.prepareCameraBackup();

    authService.onAuthChange((user) => {
      if (user && (this.currentView === 'AUTH' || this.currentView === 'START')) {
        console.log('🔄 Profile cloud stats synced! Refreshing start screen...');
        this.showStartScreen();
      }
    });

    // Always show the start screen (works offline without sign-in).
    // A local guest account is auto-created above if no account exists.
    this.showStartScreen();
  }

  showStartScreen() {
    this.currentView = 'START';
    this.cleanupMatch();
    this.cleanupSoloTraining();
    renderStartScreen(
      this.appContainer,
      () => this.showMatchmaking(),
      () => this.startSoloTraining()
    );

    // Start Lobby BGM upon user gesture
    document.addEventListener('pointerdown', () => {
      if (!audioService.bgmPlaying && !audioService.muted) {
        audioService.startBGM('lobby');
      }
    }, { once: true });
  }

  showMatchmaking() {
    // Show Full-Screen AdMob Interstitial Ad before entering competition/matchmaking
    admobService.showInterstitialAd(() => {
      startMatchmaking(
        this.appContainer,
        (opponent) => {
          this.startBattleMatch(opponent);
        },
        () => {
          this.showStartScreen();
        }
      );
    });
  }

  async startBattleMatch(opponent) {
    this.currentOpponent = opponent;
    this.playerScore = 0;
    this.opponentScore = 0;
    this.matchTimer = 120;
    this.hasEndedMatch = false;

    const profile = getProfileData();

    // Switch to fast-paced Battle BGM!
    audioService.stopBGM();
    audioService.startBGM('battle');

    // Render Full-Screen Camera View with Realtime Pose Tracking Overlay Canvas & Countdown Screen
    this.appContainer.innerHTML = `
      <div class="screen-view match-view active" id="matchView">
        <div class="match-split-container">
          <div class="player-video-box full-screen">
            <video id="playerVideo" playsinline muted></video>
            <canvas id="playerCanvas"></canvas>

            <div class="pose-feedback-badge" id="poseFeedback">استعد على الأرض للقيام بالبوش اب 🧘‍♂️</div>
            <div class="rep-flash" id="repFlash">+1 PUSH-UP!</div>
          </div>
        </div>

        <!-- High Energy Match Start Countdown Overlay (Replaces Ugly Gray Video Screen) -->
        <div class="match-countdown-overlay" id="matchCountdownOverlay">
          <div class="countdown-card-inner">
            <div class="countdown-title-badge">⚡ BATTLE MATCH STARTING</div>
            <div class="countdown-vs-avatars">
              <div class="cd-avatar-ring player">
                <img src="${profile.avatar}" alt="You" />
              </div>
              <div class="cd-vs-badge">VS</div>
              <div class="cd-avatar-ring opponent">
                <img src="${opponent ? opponent.avatar : ''}" alt="Opponent" />
              </div>
            </div>
            <div class="cd-big-number" id="cdNumber">3</div>
            <div class="cd-status-text" id="cdStatusText">استعد بوضعية البوش اب على الأرض 🧘‍♂️</div>
          </div>
        </div>
      </div>
    `;

    // Append floating Match HUD matching reference screenshot design (with exit handler)
    const hudElem = createMatchHUD(opponent, () => this.handleSurrender());
    document.getElementById('matchView').appendChild(hudElem);
    updateHUD(0, 0, 120);

    // Initialize High-Precision Push-Up Counter Engine
    this.exerciseCounter = new PushUpCounter(
      (reps, isPerfect) => this.handlePlayerRep(reps, isPerfect),
      (msg, type) => this.handlePoseFeedback(msg, type)
    );

    // Initialize Video Camera Feed & Visual Skeleton Tracker in background
    const videoElem = document.getElementById('playerVideo');
    const canvasElem = document.getElementById('playerCanvas');

    this.poseDetector = new PoseDetectorService(
      videoElem,
      canvasElem,
      (landmarks) => {
        if (landmarks && this.exerciseCounter) {
          this.exerciseCounter.processPose(landmarks);
        }
      }
    );

    // 1. Initial Loading Stage: Show Camera Warmup status while video opens
    const cdNumElem = document.getElementById('cdNumber');
    const cdStatusElem = document.getElementById('cdStatusText');

    if (cdNumElem) cdNumElem.innerHTML = '📷';
    if (cdStatusElem) cdStatusElem.textContent = 'جاري تشغيل الكاميرا وتجهيز التتبع... ⚡';

    // Initialize & start camera feed
    await this.poseDetector.initialize();
    await this.poseDetector.startCamera();

    // Wait until video stream is 100% active and rendering frames
    await new Promise((resolve) => {
      const checkVideoReady = () => {
        if (videoElem && videoElem.readyState >= 2 && videoElem.videoWidth > 0) {
          resolve();
        } else {
          setTimeout(checkVideoReady, 100);
        }
      };
      checkVideoReady();
      setTimeout(resolve, 3500); // 3.5s maximum fallback timeout
    });

    // 2. Camera is Active -> Start 3-2-1 Countdown Sequence!
    if (cdStatusElem) cdStatusElem.textContent = 'استعد بوضعية البوش اب على الأرض 🧘‍♂️';
    if (cdNumElem) cdNumElem.textContent = '3';

    await new Promise((resolve) => {
      let count = 3;
      let finished = false;
      audioService.playBeep(false);

      const finishCountdown = () => {
        if (finished) return;
        finished = true;
        clearInterval(interval);
        const overlay = document.getElementById('matchCountdownOverlay');
        if (overlay) {
          overlay.classList.add('fade-out');
          setTimeout(() => overlay.remove(), 400);
        }
        resolve();
      };

      const interval = setInterval(() => {
        count--;
        if (count > 0) {
          if (cdNumElem) cdNumElem.textContent = count;
          audioService.playBeep(count === 1);
        } else if (count === 0) {
          if (cdNumElem) {
            cdNumElem.textContent = 'ابدأ 🥊';
            cdNumElem.style.color = 'var(--accent-green)';
          }
          if (cdStatusElem) cdStatusElem.textContent = 'انطلق للبوش اب الآن! 🔥';
          audioService.playWhistle();
          finishCountdown();
        } else {
          finishCountdown();
        }
      }, 950);

      // Hard safety timeout so the countdown can NEVER stall
      setTimeout(finishCountdown, 4500);
    });

    // Check if Realtime WebSocket Multiplayer match
    if (opponent && opponent.isRealMultiplayer && opponent.roomId) {
      console.log('🌐 Connected to Live Realtime Room:', opponent.roomId);
      this.lastOpponentHeartbeat = Date.now();

      // 1. Connect WebSockets Channel for instant score & surrender events
      realtimeMultiplayer.connectRealtimeChannel(opponent.roomId, {
        onOpponentRep: (reps) => {
          this.lastOpponentHeartbeat = Date.now();
          this.opponentScore = reps;
          updateHUD(this.playerScore, this.opponentScore, this.matchTimer);
          audioService.playBeep(false);
        },
        onOpponentHeartbeat: () => {
          this.lastOpponentHeartbeat = Date.now();
        },
        onOpponentSurrender: () => {
          if (this.hasEndedMatch) return;
          this.hasEndedMatch = true;
          alert('🏳️ انسحب منافسك من المباراة! تهانينا، الفوز لك بالكامل 🎉');
          this.finishMatch('VICTORY');
        }
      });

      // 2. Presence Heartbeat Ping (Every 2.5 seconds)
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = setInterval(() => {
        if (this.hasEndedMatch) return;
        realtimeMultiplayer.broadcastHeartbeat();

        const timeSinceLastPing = Date.now() - this.lastOpponentHeartbeat;
        if (timeSinceLastPing > 25000) {
          clearInterval(this.heartbeatInterval);
          this.handleOpponentDisconnected();
        }
      }, 2500);

      // 3. Backup DB Room Monitor (Every 3 seconds) to detect if opponent surrendered
      clearInterval(this.roomMonitorInterval);
      this.roomMonitorInterval = setInterval(async () => {
        if (this.hasEndedMatch) return;
        try {
          const { data: roomData, error } = await supabase
            .from('rooms')
            .select('status')
            .eq('id', opponent.roomId)
            .maybeSingle();

          if (!error && roomData && (roomData.status === 'SURRENDERED' || roomData.status === 'FINISHED')) {
            clearInterval(this.roomMonitorInterval);
            this.handleOpponentDisconnected();
          }
        } catch (e) {}
      }, 3000);

    } else {
      // Initialize Opponent AI Engine for offline/AI match
      this.opponentAI = new OpponentAI(opponent, (oppReps) => {
        this.opponentScore = oppReps;
        updateHUD(this.playerScore, this.opponentScore, this.matchTimer);
      });
      this.opponentAI.startBattle();
    }

    // Start 120-second (2 minute) Match Countdown
    this.startMatchTimer();
  }

  handlePlayerRep(reps, isPerfect) {
    this.playerScore = reps;
    audioService.playRepChime();
    updateHUD(this.playerScore, this.opponentScore, this.matchTimer);

    // Broadcast rep over WebSockets if in real multiplayer room
    if (this.currentOpponent?.isRealMultiplayer) {
      realtimeMultiplayer.broadcastRep(reps);
    }

    // Trigger visual +1 PUSH-UP splash animation
    const flashElem = document.getElementById('repFlash');
    if (flashElem) {
      flashElem.innerText = isPerfect ? 'PERFECT PUSH-UP! 🔥' : '+1 PUSH-UP!';
      flashElem.classList.add('pop');
      setTimeout(() => flashElem.classList.remove('pop'), 500);
    }
  }

  handlePoseFeedback(msg, type) {
    const badge = document.getElementById('poseFeedback');
    if (badge) {
      badge.innerText = msg;
      badge.className = `pose-feedback-badge ${type}`;
    }
  }

  startMatchTimer() {
    clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      this.matchTimer--;
      updateHUD(this.playerScore, this.opponentScore, this.matchTimer);

      if (this.matchTimer <= 10 && this.matchTimer > 0) {
        audioService.playBeep(false);
      }

      if (this.matchTimer <= 0) {
        clearInterval(this.timerInterval);
        this.finishMatch();
      }
    }, 1000);
  }

  async handleSurrender() {
    if (this.hasEndedMatch) return;
    this.hasEndedMatch = true;

    // Player A surrenders -> Broadcast surrender & update room status in DB first!
    if (this.currentOpponent?.isRealMultiplayer && this.currentOpponent.roomId) {
      realtimeMultiplayer.broadcastSurrender();
      try {
        await supabase
          .from('rooms')
          .update({ status: 'SURRENDERED', updated_at: new Date().toISOString() })
          .eq('id', this.currentOpponent.roomId);
      } catch (e) {}

      // Short 400ms pause to guarantee WebSockets frame delivery before channel disconnect
      await new Promise(r => setTimeout(r, 400));
      await realtimeMultiplayer.deleteRoom(this.currentOpponent.roomId);
    }

    this.finishMatch('DEFEAT');
  }

  async handleOpponentDisconnected() {
    if (this.hasEndedMatch) return;
    this.hasEndedMatch = true;

    if (this.currentOpponent?.roomId) {
      await realtimeMultiplayer.deleteRoom(this.currentOpponent.roomId);
    }
    alert('⚠️ انقطع اتصال منافسك أو خرج من المباراة! الفوز التلقائي لك 🏆🎉');
    this.finishMatch('VICTORY');
  }

  finishMatch(forcedOutcome = null) {
    if (this.hasEndedMatch && !forcedOutcome) return;
    this.hasEndedMatch = true;

    const formAccuracy = this.exerciseCounter ? this.exerciseCounter.getFormAccuracy() : 100;
    
    // Delete room from Supabase Cloud DB
    if (this.currentOpponent?.roomId) {
      realtimeMultiplayer.deleteRoom(this.currentOpponent.roomId);
    }

    this.cleanupMatch();

    renderResultModal(
      this.appContainer,
      this.playerScore,
      this.opponentScore,
      formAccuracy,
      this.currentOpponent,
      () => this.showMatchmaking(),
      () => this.showStartScreen(),
      forcedOutcome
    );
  }

  cleanupMatch() {
    audioService.stopBGM();
    
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.roomMonitorInterval) {
      clearInterval(this.roomMonitorInterval);
      this.roomMonitorInterval = null;
    }

    realtimeMultiplayer.leaveChannel(true);

    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    if (this.poseDetector) {
      this.poseDetector.stop();
      this.poseDetector = null;
    }
    if (this.opponentAI) {
      this.opponentAI.stop();
      this.opponentAI = null;
    }

    PoseDetectorService.prewarm();
    PoseDetectorService.prepareCameraBackup();
  }

  async startSoloTraining() {
    this.currentView = 'SOLO';
    this.playerScore = 0;
    this.hasEndedMatch = false;

    // Ensure no leftover detector/stream from a previous session competes
    if (this.poseDetector) {
      this.poseDetector.stop();
      this.poseDetector = null;
    }

    audioService.stopBGM();
    audioService.startBGM('battle');

    this.soloCounter = new SoloTrainingCounter(
      (reps, isPerfect, isNewBest) => this.handleSoloRep(reps, isPerfect, isNewBest),
      (msg, type) => this.handleSoloFeedback(msg, type),
      (elapsed) => this.handleSoloTimeUpdate(elapsed)
    );

    renderSoloTrainingView(
      this.appContainer,
      {
        pause: () => this.soloCounter && this.soloCounter.pause(),
        resume: () => this.soloCounter && this.soloCounter.resume()
      },
      () => this.finishSoloTraining()
    );

    const videoElem = document.getElementById('soloVideo');
    const canvasElem = document.getElementById('soloCanvas');

    this.poseDetector = new PoseDetectorService(
      videoElem,
      canvasElem,
      (landmarks) => {
        if (landmarks && this.soloCounter) {
          this.soloCounter.processPose(landmarks);
        }
      }
    );

    const cdNumElem = document.getElementById('soloCdNumber');
    const cdStatusElem = document.getElementById('soloCdStatus');

    if (cdNumElem) cdNumElem.innerHTML = '📷';
    if (cdStatusElem) cdStatusElem.textContent = 'جاري تشغيل الكاميرا... ⚡';

    await this.poseDetector.initialize();
    await this.poseDetector.startCamera();

    await new Promise((resolve) => {
      const checkVideoReady = () => {
        if (videoElem && videoElem.readyState >= 2 && videoElem.videoWidth > 0) {
          resolve();
        } else {
          setTimeout(checkVideoReady, 100);
        }
      };
      checkVideoReady();
      setTimeout(resolve, 3500);
    });

    if (cdStatusElem) cdStatusElem.textContent = 'استعد بوضعية البوش اب على الأرض 🧘‍♂️';
    if (cdNumElem) cdNumElem.textContent = '3';

    await new Promise((resolve) => {
      let count = 3;
      let finished = false;
      audioService.playBeep(false);

      const finishCountdown = () => {
        if (finished) return;
        finished = true;
        clearInterval(interval);
        const overlay = document.getElementById('soloCountdownOverlay');
        if (overlay) {
          overlay.classList.add('fade-out');
          setTimeout(() => overlay.remove(), 400);
        }
        resolve();
      };

      const interval = setInterval(() => {
        count--;
        if (count > 0) {
          if (cdNumElem) cdNumElem.textContent = count;
          audioService.playBeep(count === 1);
        } else if (count === 0) {
          if (cdNumElem) {
            cdNumElem.textContent = 'ابدأ 🏋️';
            cdNumElem.style.color = 'var(--accent-green)';
          }
          if (cdStatusElem) cdStatusElem.textContent = 'انطلق للتمرين الآن! 🔥';
          audioService.playWhistle();
          finishCountdown();
        } else {
          finishCountdown();
        }
      }, 950);

      // Hard safety timeout so the countdown can NEVER stall
      setTimeout(finishCountdown, 4500);
    });

    this.soloCounter.startTimer();

    this.updateSoloHUDDisplay();
  }

  handleSoloRep(reps, isPerfect, isNewBest) {
    this.playerScore = reps;
    audioService.playRepChime();

    const flashElem = document.getElementById('soloRepFlash');
    if (flashElem) {
      flashElem.innerText = isNewBest ? '🏆 رقم قياسي!' : isPerfect ? 'PERFECT! 🔥' : '+1';
      flashElem.classList.add('pop');
      setTimeout(() => flashElem.classList.remove('pop'), 500);
    }

    this.updateSoloHUDDisplay();
  }

  handleSoloFeedback(msg, type) {
    const badge = document.getElementById('soloFeedback');
    if (badge) {
      badge.innerText = msg;
      badge.className = `pose-feedback-badge ${type}`;
    }
  }

  handleSoloTimeUpdate(elapsed) {
    this.updateSoloHUDDisplay();
  }

  updateSoloHUDDisplay() {
    if (!this.soloCounter) return;
    updateSoloHUD(
      this.soloCounter.reps,
      this.soloCounter.elapsedSeconds
    );
  }

  async finishSoloTraining() {
    if (!this.soloCounter) return;

    this.soloCounter.stopTimer();
    const reps = this.soloCounter.reps;
    const elapsed = this.soloCounter.elapsedSeconds;
    const accuracy = this.soloCounter.getFormAccuracy();
    const isNewRecord = this.soloCounter.isNewRecord();

    const records = this.soloCounter.saveSessionRecords();
    const personalBestReps = this.soloCounter.personalBestReps || records.bestReps || 0;
    const profile = getProfileData();
    const newTotalReps = (profile.totalReps || 0) + reps;
    const newTime = (profile.totalTimeSeconds || 0) + elapsed;
    saveProfileData({
      totalReps: newTotalReps,
      totalTimeSeconds: newTime,
      bestSoloReps: Math.max(profile.bestSoloReps || 0, records.bestReps || 0),
      bestSoloTime: Math.max(profile.bestSoloTime || 0, records.bestTime || 0),
      totalSoloSessions: (profile.totalSoloSessions || 0) + 1
    });

    this.cleanupSoloTraining();

    renderSoloResult(
      this.appContainer,
      reps,
      elapsed,
      accuracy,
      isNewRecord,
      () => this.startSoloTraining(),
      () => this.showStartScreen(),
      personalBestReps
    );
  }

  cleanupSoloTraining() {
    audioService.stopBGM();

    if (this.soloCounter) {
      this.soloCounter.stopTimer();
      this.soloCounter = null;
    }
    if (this.poseDetector) {
      this.poseDetector.stop();
      this.poseDetector = null;
    }

    PoseDetectorService.prewarm();
    PoseDetectorService.prepareCameraBackup();
  }
}

// Instantiate application once DOM is ready
window.addEventListener('DOMContentLoaded', () => {
  new FluxUpApp();
});
