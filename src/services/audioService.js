/* ==========================================================================
   FLUX UP - EPIC HIGH-ENERGY AUDIO & BACKGROUND MUSIC (CONCRETE VELOCITY BGM)
   ========================================================================== */

import concreteVelocityBgm from '../../resources/Concrete_Velocity.mp3';

class AudioService {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('fluxup_muted') === 'true';
    this.bgmPlaying = false;
    this.bgmAudio = null;
    this.bgmMode = 'lobby'; // 'lobby' | 'battle'
    
    this.initAudioElement();
  }

  initAudioElement() {
    if (typeof window !== 'undefined') {
      try {
        this.bgmAudio = new Audio(concreteVelocityBgm);
        this.bgmAudio.loop = true;
        this.bgmAudio.volume = 0.45; // Energetic background volume level
      } catch (e) {
        console.warn('BGM Audio creation warning:', e);
      }
    }
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try { this.ctx.resume(); } catch (e) {}
    }
  }

  toggleMute() {
    this.init();
    this.muted = !this.muted;
    localStorage.setItem('fluxup_muted', this.muted);
    if (this.muted) {
      this.stopBGM();
    } else {
      this.startBGM(this.bgmMode);
    }
    return this.muted;
  }

  // Play high-energy Concrete Velocity BGM
  startBGM(mode = 'lobby') {
    this.bgmMode = mode;
    if (this.muted) {
      this.stopBGM();
      return;
    }
    
    if (!this.bgmAudio) {
      this.initAudioElement();
    }

    if (this.bgmAudio) {
      try {
        const playPromise = this.bgmAudio.play();
        if (playPromise !== undefined) {
          playPromise.then(() => {
            this.bgmPlaying = true;
          }).catch((err) => {
            console.warn('BGM Autoplay waiting for user gesture:', err);
            this.bgmPlaying = false;
          });
        }
      } catch (e) {
        console.warn('BGM Play error:', e);
      }
    }
  }

  stopBGM() {
    this.bgmPlaying = false;
    if (this.bgmAudio) {
      try {
        this.bgmAudio.pause();
        this.bgmAudio.currentTime = 0;
      } catch (e) {}
    }
  }

  // Play crisp rep count chime
  playRepChime() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, this.ctx.currentTime); // C5
    osc.frequency.exponentialRampToValueAtTime(1046.50, this.ctx.currentTime + 0.12); // C6

    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.15);

    if (navigator.vibrate) {
      navigator.vibrate(60);
    }
  }

  // Match whistle start tone
  playWhistle() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1800, this.ctx.currentTime);
    osc.frequency.setValueAtTime(2200, this.ctx.currentTime + 0.08);

    gain.gain.setValueAtTime(0.4, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.4);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.4);

    if (navigator.vibrate) {
      navigator.vibrate([100, 50, 150]);
    }
  }

  // Countdown beep tone
  playBeep(isFinal = false) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = isFinal ? 'square' : 'sine';
    osc.frequency.setValueAtTime(isFinal ? 880 : 440, this.ctx.currentTime);

    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + (isFinal ? 0.3 : 0.1));

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + (isFinal ? 0.3 : 0.1));
  }

  // Victory fanfare sound
  playVictory() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const notes = [523.25, 659.25, 783.99, 1046.50];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime + idx * 0.12);

      gain.gain.setValueAtTime(0.35, this.ctx.currentTime + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + idx * 0.12 + 0.3);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(this.ctx.currentTime + idx * 0.12);
      osc.stop(this.ctx.currentTime + idx * 0.12 + 0.3);
    });

    if (navigator.vibrate) {
      navigator.vibrate([100, 50, 100, 50, 250]);
    }
  }
}

export const audioService = new AudioService();
