/* ==========================================================================
   FLUX UP - CAMERA & MOTION TRACKING PRE-MATCH TEST MODAL
   Allows testing camera feed, skeleton tracking, and push-up counter before match starts!
   ========================================================================== */

import { PoseDetectorService } from '../services/poseDetector.js';
import { PushUpCounter } from '../services/exerciseCounter.js';
import { i18n } from '../services/i18n.js';
import { audioService } from '../services/audioService.js';

export function renderCameraTestModal(container, onStartMatchFromTest, onClose) {
  const modalElem = document.createElement('div');
  modalElem.className = 'screen-view profile-modal active';
  modalElem.id = 'cameraTestModal';
  modalElem.style.zIndex = '60';

  modalElem.innerHTML = `
    <div class="profile-modal-card" style="max-width: 460px; padding: 14px; text-align: center;">
      <!-- Top Header -->
      <div style="display:flex; justify-content:space-between; align-items:center; width:100%; margin-bottom: 10px;">
        <h2 style="font-family: var(--font-hud); font-size: 1.15rem; color: var(--player-color); margin: 0; display:flex; align-items:center; gap: 6px;">
          📷 ${i18n.t('cameraTestTitle') || 'اختبار الجاهزية وتتبع الحركة'}
        </h2>
        <button class="close-btn" id="btnCloseCameraTest" style="background:none; border:none; color:#FFF; font-size:1.2rem; cursor:pointer;">✕</button>
      </div>

      <p style="font-size: 0.78rem; color: var(--text-muted); margin-bottom: 12px; line-height: 1.3;">
        ${i18n.t('cameraTestDesc') || 'تاكد من وضوح تتبع الحركة وسرعته قبل الدخول في المباراة!'}
      </p>

      <!-- Live Video Preview & Canvas Overlay -->
      <div style="position: relative; width: 100%; aspect-ratio: 4/3; background: #000; border-radius: 16px; overflow: hidden; border: 2px solid var(--player-color); box-shadow: 0 0 20px var(--player-glow); margin-bottom: 12px;">
        <video id="testVideo" playsinline muted style="width:100%; height:100%; object-fit:cover; transform: scaleX(-1);"></video>
        <canvas id="testCanvas" style="position:absolute; top:0; left:0; width:100%; height:100%; pointer-events:none; transform: scaleX(-1);"></canvas>
        
        <!-- Live Rep Test Counter Badge -->
        <div style="position:absolute; top: 10px; right: 10px; background: rgba(0,0,0,0.8); border: 1px solid var(--accent-yellow); border-radius: 20px; padding: 4px 12px; font-family: var(--font-hud); font-size: 0.85rem; font-weight:700; color: var(--accent-yellow);">
          تكرارات التجربة: <span id="testRepCount" style="font-size: 1.1rem; color: #FFF;">0</span>
        </div>

        <!-- Pose Feedback Overlay -->
        <div class="pose-feedback-badge" id="testPoseFeedback" style="bottom: 10px; font-size: 0.78rem; padding: 6px 12px;">
          جاري تشغيل الكاميرا وتتبع الحركة... ⚡
        </div>
      </div>

      <!-- Quick Guidance Tips -->
      <div style="background: rgba(255, 255, 255, 0.04); border: 1px dashed rgba(255,255,255,0.15); border-radius: 12px; padding: 10px; margin-bottom: 14px; text-align: right; font-size: 0.75rem; color: #D0D8E8;">
        <div style="font-weight: 700; color: var(--player-color); margin-bottom: 4px;">💡 نصائح للسرعة والتتبع المثالي:</div>
        <div>• ضع الهاتف بشكل ثابت على الأرض أو الاستند أمامك 📱</div>
        <div>• تأكد من إضاءة الغرفة الجيدة وظهور جسمك بوضوح 🧘‍♂️</div>
        <div>• النظام مخصص للعمل بسرعة فائقة وبدون أي تهنيج على جميع الهواتف ⚡</div>
      </div>

      <!-- Actions Group -->
      <div style="display:flex; flex-direction:column; gap: 8px; width:100%;">
        <button class="btn-primary" id="btnStartFromTest" style="padding: 12px; border-radius: 24px; font-size: 1rem;">
          ⚔️ ${i18n.t('startMatchNow') || 'جاهز! بدء المباراة الآن'}
        </button>
        <button class="btn-secondary-glass" id="btnCloseTestOnly" style="padding: 8px; border-radius: 20px;">
          ✕ ${i18n.t('closeBtn') || 'إغلاق'}
        </button>
      </div>
    </div>
  `;

  container.appendChild(modalElem);

  // Setup Pose Detector and PushUpCounter for live testing
  const videoElem = document.getElementById('testVideo');
  const canvasElem = document.getElementById('testCanvas');
  const repCountElem = document.getElementById('testRepCount');
  const feedbackElem = document.getElementById('testPoseFeedback');

  let testCounter = new PushUpCounter(
    (reps) => {
      if (repCountElem) repCountElem.textContent = reps;
      audioService.playRepChime();
    },
    (msg, type) => {
      if (feedbackElem) {
        feedbackElem.textContent = msg;
        feedbackElem.className = `pose-feedback-badge ${type}`;
      }
    }
  );

  let testDetector = new PoseDetectorService(
    videoElem,
    canvasElem,
    (landmarks) => {
      if (landmarks && testCounter) {
        testCounter.processPose(landmarks);
      }
    }
  );

  // Clean exit helper
  const cleanupAndExit = (callback) => {
    if (testDetector) {
      testDetector.stop();
      testDetector = null;
    }
    testCounter = null;
    if (modalElem && container.contains(modalElem)) {
      container.removeChild(modalElem);
    }
    if (callback) callback();
  };

  // Start Camera & Tracking
  (async () => {
    await testDetector.initialize();
    await testDetector.startCamera();
  })();

  // Handlers
  document.getElementById('btnCloseCameraTest').onclick = () => cleanupAndExit(onClose);
  document.getElementById('btnCloseTestOnly').onclick = () => cleanupAndExit(onClose);
  document.getElementById('btnStartFromTest').onclick = () => cleanupAndExit(onStartMatchFromTest);
}
