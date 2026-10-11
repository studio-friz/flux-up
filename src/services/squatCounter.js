/* ==========================================================================
   FLUX UP - REALTIME SQUAT COUNTER & POSE FEEDBACK
   ========================================================================== */

export class SquatCounter {
  constructor(onRepCounted, onFeedbackChange) {
    this.reps = 0;
    this.state = 'STANDING';
    this.minAngleReached = 180;
    this.goodFormReps = 0;
    this.onRepCounted = onRepCounted;
    this.onFeedbackChange = onFeedbackChange;
    this.lastFeedback = '';
  }

  reset() {
    this.reps = 0;
    this.state = 'STANDING';
    this.minAngleReached = 180;
    this.goodFormReps = 0;
    this.lastFeedback = '';
  }

  calculateAngle(A, B, C) {
    if (!A || !B || !C || A.visibility < 0.4 || B.visibility < 0.4 || C.visibility < 0.4) {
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
      this.updateFeedback('قف أمام الكاميرا بوضوح 👤', 'warning');
      return;
    }

    const leftHip = landmarks[23];
    const rightHip = landmarks[24];
    const leftKnee = landmarks[25];
    const rightKnee = landmarks[26];
    const leftAnkle = landmarks[27];
    const rightAnkle = landmarks[28];

    const leftAngle = this.calculateAngle(leftHip, leftKnee, leftAnkle);
    const rightAngle = this.calculateAngle(rightHip, rightKnee, rightAnkle);

    let kneeAngle = null;
    if (leftAngle !== null && rightAngle !== null) {
      kneeAngle = (leftAngle + rightAngle) / 2;
    } else if (leftAngle !== null) {
      kneeAngle = leftAngle;
    } else if (rightAngle !== null) {
      kneeAngle = rightAngle;
    }

    if (kneeAngle === null) {
      this.updateFeedback('تأكد من إظهار ركبتيك في الكاميرا 🦵', 'warning');
      return;
    }

    if (this.state !== 'STANDING' && kneeAngle < this.minAngleReached) {
      this.minAngleReached = kneeAngle;
    }

    // Squat State Machine & Realtime Screen Feedback
    if (this.state === 'STANDING') {
      if (kneeAngle < 140) {
        this.state = 'BENDING';
        this.minAngleReached = kneeAngle;
        this.updateFeedback('انزل أكثر! ⬇️', 'normal');
      } else {
        this.updateFeedback('تتبع الجسم نشط! قم بالسكوات 🏋️', 'good');
      }
    } else if (this.state === 'BENDING') {
      if (kneeAngle < 100) {
        this.state = 'DOWN';
        this.updateFeedback('ممتاز! اعد الوقوف ⬆️', 'good');
      } else if (kneeAngle > 155) {
        this.state = 'STANDING';
        this.updateFeedback('انزل أسفل مستوى الركبة! ⚠️', 'warning');
      }
    } else if (this.state === 'DOWN') {
      if (kneeAngle > 150) {
        this.reps++;
        this.goodFormReps++;
        this.state = 'STANDING';
        
        const isPerfect = this.minAngleReached < 85;
        const msg = isPerfect ? 'سكوات مثالية! 🔥 +1' : 'تكرار ممتاز! +1';
        this.updateFeedback(msg, 'good');
        
        if (this.onRepCounted) {
          this.onRepCounted(this.reps, isPerfect);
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
}
