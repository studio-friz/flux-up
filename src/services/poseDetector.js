/* ==========================================================================
   FLUX UP - ULTRA FAST MEDIAPIPE POSE SKELETON TRACKER
   Optimized for maximum speed, zero-lag performance on all mobile devices.
   ========================================================================== */

let globalWarmupPose = null;

const CAMERA_CONSTRAINTS = [
  {
    video: {
      facingMode: { ideal: 'user' },
      width: { ideal: 480, max: 640 },
      height: { ideal: 360, max: 480 },
      frameRate: { ideal: 30, max: 30 }
    },
    audio: false
  },
  { video: { facingMode: 'user' }, audio: false },
  { video: true, audio: false }
];

export class PoseDetectorService {
  static sharedStream = null;
  static pendingCameraPromise = null;
  static cameraReady = false;

  /**
   * Open the camera in the background right when the app starts, so the
   * stream is ready instantly when the user launches into a battle.
   */
  static async prepareCameraBackup() {
    if (PoseDetectorService.sharedStream) {
      PoseDetectorService.cameraReady = true;
      return PoseDetectorService.sharedStream;
    }
    if (PoseDetectorService.pendingCameraPromise) {
      return PoseDetectorService.pendingCameraPromise;
    }

    PoseDetectorService.pendingCameraPromise = (async () => {
      for (const constraints of CAMERA_CONSTRAINTS) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia(constraints);
          if (stream) {
            PoseDetectorService.sharedStream = stream;
            PoseDetectorService.cameraReady = true;
            console.log('📷 Backup camera stream ready in background.');
            return stream;
          }
        } catch (e) {}
      }
      PoseDetectorService.cameraReady = false;
      return null;
    })();

    try {
      return await PoseDetectorService.pendingCameraPromise;
    } finally {
      PoseDetectorService.pendingCameraPromise = null;
    }
  }

  constructor(videoElement, canvasElement, onLandmarksCallback) {
    this.video = videoElement;
    this.canvas = canvasElement;
    this.ctx = canvasElement ? canvasElement.getContext('2d', { alpha: true }) : null;
    this.onLandmarksCallback = onLandmarksCallback;
    this.pose = null;
    this.animFrameId = null;
    this.previousLandmarks = null;
    this.isProcessingFrame = false;
    this.lastProcessTime = 0;
    this.isLoopRunning = false;
    this.stream = null;
    this.initialized = false;
  }

  /**
   * Pre-warm MediaPipe Pose model binaries in background for instant match launch
   */
  static async prewarm() {
    if (globalWarmupPose) return;
    if (typeof window !== 'undefined' && window.Pose) {
      try {
        const pose = new window.Pose({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
        });
        pose.setOptions({
          modelComplexity: 0, // Lite Model for maximum mobile speed
          smoothLandmarks: true,
          enableSegmentation: false,
          minDetectionConfidence: 0.4,
          minTrackingConfidence: 0.4
        });
        if (pose.initialize) {
          await pose.initialize();
        }
        globalWarmupPose = pose;
        console.log('⚡ MediaPipe Pose pre-warmed successfully.');
      } catch (e) {
        console.warn('Prewarm warning:', e);
      }
    }
  }

  async initialize() {
    if (this.initialized && this.pose) return;

    if (typeof window !== 'undefined' && window.Pose) {
      try {
        if (globalWarmupPose) {
          // Reuse the pre-warmed model (kept available for every battle)
          this.pose = globalWarmupPose;
        } else {
          this.pose = new window.Pose({
            locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
          });
          this.pose.setOptions({
            modelComplexity: 0, // Lite model for instant 60FPS Zero-Lag Mobile Performance
            smoothLandmarks: true,
            enableSegmentation: false,
            minDetectionConfidence: 0.4,
            minTrackingConfidence: 0.4
          });
          if (this.pose.initialize) {
            await this.pose.initialize();
          }
          // Keep it cached so it is never dropped after the first match
          globalWarmupPose = this.pose;
        }

        this.pose.onResults((results) => this.handlePoseResults(results));
        this.initialized = true;
      } catch (err) {
        console.warn('Pose initialization warning:', err);
      }
    }
  }

  async startCamera() {
    if (!this.video) return;

    this.video.autoplay = true;
    this.video.playsInline = true;
    this.video.muted = true;

    this.stream = null;

    // FAST PATH: consume the background-prepared stream if one is ready
    if (PoseDetectorService.sharedStream) {
      this.stream = PoseDetectorService.sharedStream;
      PoseDetectorService.sharedStream = null;
      PoseDetectorService.cameraReady = false;
    } else if (PoseDetectorService.pendingCameraPromise) {
      // A background open is still in progress — wait for it
      const ready = await PoseDetectorService.pendingCameraPromise;
      if (ready) {
        this.stream = ready;
        PoseDetectorService.sharedStream = null;
        PoseDetectorService.cameraReady = false;
      }
    }

    // NORMAL PATH: open the camera from scratch
    if (!this.stream) {
      for (const constraints of CAMERA_CONSTRAINTS) {
        try {
          this.stream = await navigator.mediaDevices.getUserMedia(constraints);
          if (this.stream) break;
        } catch (e) {}
      }
    }

    if (this.stream) {
      // Remove any existing permission retry overlay
      const existingBox = document.getElementById('cameraPermissionBox');
      if (existingBox) existingBox.remove();

      this.video.srcObject = this.stream;
      
      try {
        await this.video.play();
      } catch (err) {
        console.warn('Video play error:', err);
      }

      // Wait for video stream to be ready with valid dimensions before starting processing loop
      await new Promise((resolve) => {
        if (this.video.readyState >= 2 && this.video.videoWidth > 0) {
          resolve();
        } else {
          const onLoaded = () => {
            this.video.removeEventListener('loadeddata', onLoaded);
            this.video.removeEventListener('playing', onLoaded);
            resolve();
          };
          this.video.addEventListener('loadeddata', onLoaded);
          this.video.addEventListener('playing', onLoaded);
          setTimeout(resolve, 800); // Fallback timeout
        }
      });

      this.startVideoProcessingLoop();
    } else {
      console.warn('Camera permission denied or stream unavailable.');
      this.showPermissionRetryOverlay();
    }
  }

  startVideoProcessingLoop() {
    this.stopVideoProcessingLoop();
    this.isLoopRunning = true;
    this.lastProcessTime = 0;
    this.isProcessingFrame = false;

    const processFrame = async () => {
      if (!this.isLoopRunning) return;

      const now = performance.now();
      const elapsed = now - this.lastProcessTime;

      // Throttle pose processing to ~25-30 FPS (33ms interval) for zero lag on slow phones
      if (elapsed >= 33 && !this.isProcessingFrame) {
        if (
          this.video &&
          !this.video.paused &&
          !this.video.ended &&
          this.video.readyState >= 2 &&
          this.video.videoWidth > 0
        ) {
          this.isProcessingFrame = true;
          this.lastProcessTime = now;
          try {
            if (this.pose) {
              await this.pose.send({ image: this.video });
            }
          } catch (err) {
            console.warn('Pose send frame warning:', err);
          } finally {
            this.isProcessingFrame = false;
          }
        }
      }

      if (this.isLoopRunning) {
        this.animFrameId = requestAnimationFrame(processFrame);
      }
    };

    this.animFrameId = requestAnimationFrame(processFrame);
  }

  stopVideoProcessingLoop() {
    this.isLoopRunning = false;
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  showPermissionRetryOverlay() {
    if (!this.video || !this.video.parentNode) return;

    let retryBox = document.getElementById('cameraPermissionBox');
    if (!retryBox) {
      retryBox = document.createElement('div');
      retryBox.id = 'cameraPermissionBox';
      retryBox.className = 'camera-permission-overlay';
      retryBox.innerHTML = `
        <div class="permission-card" style="text-align:center; padding: 20px; background: rgba(10, 15, 30, 0.95); border: 2px solid var(--player-color); border-radius: 16px; margin: 20px;">
          <div style="font-size: 2.5rem; margin-bottom: 8px;">📷</div>
          <h3 style="color: #FFF; font-family: var(--font-hud); font-size: 1.1rem; margin-bottom: 6px;">طلب السماح بالوصول للكاميرا</h3>
          <p style="color: var(--text-muted); font-size: 0.8rem; margin-bottom: 14px; line-height: 1.4;">يرجى السماح بالوصول للكاميرا لتحديد حركات البوش اب وبدء المباراة فوراً.</p>
          <button class="btn-primary" id="btnRetryCameraPermission" style="width: 100%; padding: 12px; border-radius: 24px; font-weight: 700;">السماح للكاميرا الآن 🎥</button>
        </div>
      `;
      this.video.parentNode.appendChild(retryBox);
    }

    const retryBtn = document.getElementById('btnRetryCameraPermission');
    if (retryBtn) {
      retryBtn.onclick = async () => {
        retryBox.remove();
        await this.startCamera();
      };
    }
  }

  smoothLandmarksEMA(landmarks) {
    if (!landmarks) return landmarks;
    if (!this.previousLandmarks) {
      this.previousLandmarks = landmarks;
      return landmarks;
    }

    const alpha = 0.65;
    const smoothed = landmarks.map((lm, i) => {
      const prev = this.previousLandmarks[i];
      if (!prev || !lm || lm.visibility < 0.1) return lm;
      return {
        ...lm,
        x: prev.x * (1 - alpha) + lm.x * alpha,
        y: prev.y * (1 - alpha) + lm.y * alpha,
        z: prev.z * (1 - alpha) + lm.z * alpha,
      };
    });

    this.previousLandmarks = smoothed;
    return smoothed;
  }

  handlePoseResults(results) {
    if (!this.canvas || !this.ctx) {
      if (this.onLandmarksCallback) {
        this.onLandmarksCallback(results.poseLandmarks || null);
      }
      return;
    }

    const clientWidth = this.canvas.clientWidth || 360;
    const clientHeight = this.canvas.clientHeight || 480;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5); // Cap DPR at 1.5 to save GPU memory on low-end smartphones

    const targetWidth = Math.floor(clientWidth * dpr);
    const targetHeight = Math.floor(clientHeight * dpr);

    if (this.canvas.width !== targetWidth || this.canvas.height !== targetHeight) {
      this.canvas.width = targetWidth;
      this.canvas.height = targetHeight;
    }

    this.ctx.save();
    this.ctx.scale(dpr, dpr);
    this.ctx.clearRect(0, 0, clientWidth, clientHeight);

    const activeLandmarks = results.poseLandmarks ? this.smoothLandmarksEMA(results.poseLandmarks) : null;

    if (activeLandmarks) {
      this.drawSkeletonOverlay(activeLandmarks, clientWidth, clientHeight);
    }
    this.ctx.restore();

    if (this.onLandmarksCallback) {
      this.onLandmarksCallback(activeLandmarks);
    }
  }

  drawSkeletonOverlay(landmarks, width, height) {
    const ctx = this.ctx;
    
    const connections = [
      [11, 12], // Shoulder bar
      [11, 13], [13, 15], // Left Arm
      [12, 14], [14, 16], // Right Arm
      [11, 23], [12, 24], // Torso Side bars
      [23, 24], // Hip bar
      [23, 25], [25, 27], // Left Leg
      [24, 26], [26, 28]  // Right Leg
    ];

    // High-Precision Neon Emerald/Teal Skeleton Vectors
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#34D399';
    ctx.shadowColor = 'rgba(52, 211, 153, 0.4)';
    ctx.shadowBlur = 6;

    ctx.beginPath();
    connections.forEach(([i, j]) => {
      const p1 = landmarks[i];
      const p2 = landmarks[j];
      if (p1 && p2 && p1.visibility > 0.15 && p2.visibility > 0.15) {
        ctx.moveTo(p1.x * width, p1.y * height);
        ctx.lineTo(p2.x * width, p2.y * height);
      }
    });
    ctx.stroke();

    // Key Joint Nodes
    const keyJointIndices = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

    keyJointIndices.forEach((idx) => {
      const p = landmarks[idx];
      if (p && p.visibility > 0.15) {
        const isOrangeNode = idx === 25 || idx === 26;
        const radius = 7.5;
        
        ctx.beginPath();
        ctx.arc(p.x * width, p.y * height, radius, 0, 2 * Math.PI);
        ctx.fillStyle = isOrangeNode ? '#FB923C' : '#34D399';
        ctx.shadowColor = isOrangeNode ? 'rgba(251, 146, 60, 0.6)' : 'rgba(52, 211, 153, 0.6)';
        ctx.shadowBlur = 8;
        ctx.fill();

        // Inner core point
        ctx.beginPath();
        ctx.arc(p.x * width, p.y * height, 3, 0, 2 * Math.PI);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      }
    });

    ctx.shadowBlur = 0;
  }

  stop() {
    this.stopVideoProcessingLoop();

    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }

    if (this.video) {
      this.video.srcObject = null;
    }

    this.isProcessingFrame = false;
    this.previousLandmarks = null;
  }
}
