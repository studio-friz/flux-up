/* ==========================================================================
   FLUX UP - HIGH PRECISION PUSH-UP COUNTER & POSTURE FILTER
   ========================================================================== */

export class PushUpCounter {
  constructor(onRepCounted, onFeedbackChange) {
    this.reps = 0;
    this.state = 'TOP'; // 'TOP' (Plank up) | 'DOWN' (Chest low)
    this.minElbowAngle = 180;
    this.goodFormReps = 0;
    this.onRepCounted = onRepCounted;
    this.onFeedbackChange = onFeedbackChange;
    this.lastFeedback = '';
  }

  reset() {
    this.reps = 0;
    this.state = 'TOP';
    this.minElbowAngle = 180;
    this.goodFormReps = 0;
    this.lastFeedback = '';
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

    // MediaPipe keypoints for Push-ups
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

    // 1. RELAXED POSTURE VALIDATION FOR MOBILE CAMERAS
    const avgShoulderY = (leftShoulder.y + rightShoulder.y) / 2;
    const avgHipY = (leftHip.y + rightHip.y) / 2;
    const torsoVerticalSpan = avgHipY - avgShoulderY;

    const avgShoulderX = (leftShoulder.x + rightShoulder.x) / 2;
    const avgHipX = (leftHip.x + rightHip.x) / 2;
    const torsoDx = Math.abs(avgHipX - avgShoulderX);
    const torsoDy = Math.abs(avgHipY - avgShoulderY);
    
    const verticalTiltAngle = (Math.atan2(torsoDy, torsoDx) * 180) / Math.PI;

    // Reject only if standing completely upright in front of vertical camera
    const isStandingUpright = torsoVerticalSpan > 0.55 && verticalTiltAngle > 80;

    if (isStandingUpright) {
      this.state = 'TOP';
      this.updateFeedback('انزل على الأرض بوضعية البوش اب 🧘‍♂️', 'warning');
      return;
    }

    // 2. ELBOW ANGLE CALCULATION (Shoulder -> Elbow -> Wrist)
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

    // Track minimum elbow bending angle reached
    if (this.state === 'DOWN' && elbowAngle < this.minElbowAngle) {
      this.minElbowAngle = elbowAngle;
    }

    // 3. SMOOTH & ACCURATE PUSH-UP COUNTER STATE MACHINE
    // Down threshold: 128 degrees (natural downward bend)
    // Up threshold: 142 degrees (extension back up)
    if (this.state === 'TOP') {
      if (elbowAngle < 128) {
        this.state = 'DOWN';
        this.minElbowAngle = elbowAngle;
        this.updateFeedback('ممتاز! ادفع للأعلى الان ⬆️', 'good');
      } else {
        this.updateFeedback('وضعية البوش اب صحيحة! ابدأ الحركة 💪', 'good');
      }
    } else if (this.state === 'DOWN') {
      if (elbowAngle > 142) {
        this.reps++;
        this.goodFormReps++;
        this.state = 'TOP';
        
        const isPerfect = this.minElbowAngle < 100;
        const msg = isPerfect ? 'بوش اب مثالية! 🔥 +1' : 'تكرار ممتازة! +1';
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
