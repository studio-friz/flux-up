/* ==========================================================================
   FLUX UP - SOLO TRAINING PUSH-UP COUNTER (PERSONAL BEST CHALLENGE)
   ========================================================================== */

const STORAGE_KEY = 'fluxup_solo_records';

export class SoloTrainingCounter {
  constructor(onRepCounted, onFeedbackChange, onTimeUpdate) {
    this.reps = 0;
    this.state = 'TOP';
    this.minElbowAngle = 180;
    this.goodFormReps = 0;
    this.onRepCounted = onRepCounted;
    this.onFeedbackChange = onFeedbackChange;
    this.onTimeUpdate = onTimeUpdate;
    this.lastFeedback = '';

    this.startTime = Date.now();
    this.elapsedSeconds = 0;
    this._timerInterval = null;
    this.paused = false;
    this.pausedAt = 0;
    this.totalPausedMs = 0;

    const records = this._loadRecords();
    this.personalBestReps = records.bestReps || 0;
    this.personalBestTime = records.bestTime || 0;
  }

  startTimer() {
    this.startTime = Date.now();
    this.totalPausedMs = 0;
    this._timerInterval = setInterval(() => {
      if (this.paused) return;
      this.elapsedSeconds = Math.floor((Date.now() - this.startTime - this.totalPausedMs) / 1000);
      if (this.onTimeUpdate) {
        this.onTimeUpdate(this.elapsedSeconds);
      }
    }, 500);
  }

  pause() {
    this.paused = true;
    this.pausedAt = Date.now();
  }

  resume() {
    if (this.paused && this.pausedAt > 0) {
      this.totalPausedMs += Date.now() - this.pausedAt;
      this.paused = false;
      this.pausedAt = 0;
    }
  }

  stopTimer() {
    if (this._timerInterval) {
      clearInterval(this._timerInterval);
      this._timerInterval = null;
    }
    this.elapsedSeconds = Math.floor((Date.now() - this.startTime - this.totalPausedMs) / 1000);
  }

  reset() {
    this.reps = 0;
    this.state = 'TOP';
    this.minElbowAngle = 180;
    this.goodFormReps = 0;
    this.lastFeedback = '';
    this.stopTimer();
    this.elapsedSeconds = 0;
    this.paused = false;
    this.totalPausedMs = 0;
  }

  calculateAngle(A, B, C) {
    if (!A || !B || !C || A.visibility < 0.15 || B.visibility < 0.15 || C.visibility < 0.15) {
      return null;
    }
    const radians = Math.atan2(C.y - B.y, C.x - B.x) - Math.atan2(A.y - B.y, A.x - B.x);
    let angle = Math.abs((radians * 180.0) / Math.PI);
    if (angle > 180.0) {
      angle = 360.0 - angle;
    }
    return angle;
  }

  processPose(landmarks) {
    if (!landmarks || landmarks.length < 29) {
      this.updateFeedback('استعد على الأرض للقيام بالبوش اب 🧘‍♂️', 'warning');
      return;
    }

    const leftShoulder = landmarks[11];
    const rightShoulder = landmarks[12];
    const leftElbow = landmarks[13];
    const rightElbow = landmarks[14];
    const leftWrist = landmarks[15];
    const rightWrist = landmarks[16];
    const leftHip = landmarks[23];
    const rightHip = landmarks[24];

    if (!leftShoulder || !rightShoulder || !leftHip || !rightHip) {
      this.updateFeedback('ضع الهاتف أمامك بحيث يظهر كامل جسمك 📱', 'warning');
      return;
    }

    const avgShoulderY = (leftShoulder.y + rightShoulder.y) / 2;
    const avgHipY = (leftHip.y + rightHip.y) / 2;
    const torsoVerticalSpan = avgHipY - avgShoulderY;

    const avgShoulderX = (leftShoulder.x + rightShoulder.x) / 2;
    const avgHipX = (leftHip.x + rightHip.x) / 2;
    const torsoDx = Math.abs(avgHipX - avgShoulderX);
    const torsoDy = Math.abs(avgHipY - avgShoulderY);

    const verticalTiltAngle = (Math.atan2(torsoDy, torsoDx) * 180) / Math.PI;

    const isStandingUpright = torsoVerticalSpan > 0.55 && verticalTiltAngle > 80;

    if (isStandingUpright) {
      this.state = 'TOP';
      this.updateFeedback('انزل على الأرض بوضعية البوش اب 🧘‍♂️', 'warning');
      return;
    }

    const leftElbowAngle = this.calculateAngle(leftShoulder, leftElbow, leftWrist);
    const rightElbowAngle = this.calculateAngle(rightShoulder, rightElbow, rightWrist);

    let elbowAngle = null;
    if (leftElbowAngle !== null && rightElbowAngle !== null) {
      elbowAngle = (leftElbowAngle + rightElbowAngle) / 2;
    } else if (leftElbowAngle !== null) {
      elbowAngle = leftElbowAngle;
    } else if (rightElbowAngle !== null) {
      elbowAngle = rightElbowAngle;
    }

    if (elbowAngle === null) {
      this.updateFeedback('إظهار الذراعين في الكاميرا للقيام بالبوش اب 🦾', 'warning');
      return;
    }

    if (this.state === 'DOWN' && elbowAngle < this.minElbowAngle) {
      this.minElbowAngle = elbowAngle;
    }

    if (this.state === 'TOP') {
      if (elbowAngle < 128) {
        this.state = 'DOWN';
        this.minElbowAngle = elbowAngle;
        this.updateFeedback('ممتاز! ادفع للأعلى الان ⬆️', 'good');
      } else {
        this.updateFeedback('وضعية البوش اب صحيحة! استمر 💪', 'good');
      }
    } else if (this.state === 'DOWN') {
      if (elbowAngle > 142) {
        this.reps++;
        this.goodFormReps++;
        this.state = 'TOP';

        const isPerfect = this.minElbowAngle < 100;
        const isNewBest = this.reps > this.personalBestReps;

        let msg;
        if (isNewBest && this.reps > 1) {
          msg = `رقم قياسي جديد! 🔥 ${this.reps} بوش اب`;
        } else if (isPerfect) {
          msg = 'بوش اب مثالية! 🔥 +1';
        } else {
          msg = 'تكرار ممتازة! +1';
        }
        this.updateFeedback(msg, 'good');

        if (this.onRepCounted) {
          this.onRepCounted(this.reps, isPerfect, isNewBest);
        }
      }
    }
  }

  updateFeedback(msg, type) {
    if (this.lastFeedback !== msg) {
      this.lastFeedback = msg;
      if (this.onFeedbackChange) {
        this.onFeedbackChange(msg, type);
      }
    }
  }

  getFormAccuracy() {
    if (this.reps === 0) return 100;
    return Math.min(100, Math.round((this.goodFormReps / this.reps) * 100));
  }

  getSessionDuration() {
    return this.elapsedSeconds;
  }

  isNewRecord() {
    return this.reps > this.personalBestReps && this.reps > 0;
  }

  saveSessionRecords() {
    const records = this._loadRecords();
    let updated = false;

    if (this.reps > (records.bestReps || 0)) {
      records.bestReps = this.reps;
      updated = true;
    }

    if (this.elapsedSeconds > (records.bestTime || 0)) {
      records.bestTime = this.elapsedSeconds;
      updated = true;
    }

    records.totalSoloReps = (records.totalSoloReps || 0) + this.reps;
    records.totalSoloSessions = (records.totalSoloSessions || 0) + 1;
    updated = true;

    if (updated) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    }

    return records;
  }

  getProgressPercent() {
    if (this.personalBestReps <= 0) return 0;
    return Math.min(100, Math.round((this.reps / this.personalBestReps) * 100));
  }

  _loadRecords() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  }
}
