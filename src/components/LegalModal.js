/* ==========================================================================
   FLUX UP - LEGAL & PRIVACY POLICY COMPLIANCE MODAL (GOOGLE PLAY READY)
   Contains full Privacy Policy, Terms of Service, and Data Safety disclosures.
   ========================================================================== */

import { i18n } from '../services/i18n.js';

export function renderLegalModal(container, type = 'privacy', onClose) {
  const modalElem = document.createElement('div');
  modalElem.className = 'screen-view profile-modal active';
  modalElem.id = 'legalModal';
  modalElem.style.zIndex = '70';

  const isPrivacy = type === 'privacy';
  const title = isPrivacy ? '🔒 سياسة الخصوصية (Privacy Policy)' : '📜 شروط الخدمة والقوانين (Terms of Service)';

  const privacyContent = `
    <div class="legal-section" style="text-align: right; line-height: 1.6; font-size: 0.82rem; color: #D0D8E8;">
      <h3 style="color: var(--player-color); margin-bottom: 8px; font-family: var(--font-hud);">1. حماية وتتبع الكاميرا (Camera Privacy & AI Processing)</h3>
      <p style="margin-bottom: 10px;">
        نحن نولي أهمية قصوى لخصوصيتك. يعتمد تطبيق <strong>FLUX UP</strong> على تحليل الحركة عبر الكاميرا باستخدام تقنية <em>MediaPipe Pose AI</em> المعالجة <strong>محلياً بالكامل على جهازك (On-Device Local Processing)</strong>.
      </p>
      <ul style="margin-right: 18px; margin-bottom: 12px;">
        <li>لا يتم تسريل أو حفظ أو نقل أي صور أو بث فيديو من الكاميرا إلى أي خوادم أو طرف ثالث نهائياً.</li>
        <li>يقتصر عمل الكاميرا على حساب زوايا المرفق والجسم في الوقت الفعلي أثناء أداء البوش اب فقط.</li>
      </ul>

      <h3 style="color: var(--player-color); margin-bottom: 8px; font-family: var(--font-hud);">2. البيانات المجمعة وإدارتها (Data Collection)</h3>
      <p style="margin-bottom: 10px;">
        نقوم بجمع البيانات التالية فقط لتحسين تجربة اللعب واللوائح العالمية (Leaderboard):
      </p>
      <ul style="margin-right: 18px; margin-bottom: 12px;">
        <li>اسم اللاعب والصورة الرمزية (Avatar).</li>
        <li>إجمالي عدد تكرارات البوش اب، الانتصارات، والنقاط.</li>
        <li>البريد الإلكتروني والمعرف الخاص عند استخدام تسجيل الدخول عبر Google.</li>
      </ul>

      <h3 style="color: var(--player-color); margin-bottom: 8px; font-family: var(--font-hud);">3. عدم المشاركة أو البيع (Data Sharing)</h3>
      <p style="margin-bottom: 10px;">
        نحن <strong>لا نبيع ولا نشارك</strong> أي بيانات شخصية للمستخدمين مع شركات الإعلانات أو الأطراف الخارجية.
      </p>

      <h3 style="color: var(--player-color); margin-bottom: 8px; font-family: var(--font-hud);">4. حذف الحساب والبيانات (Account Deletion)</h3>
      <p style="margin-bottom: 10px;">
        يحق للمستخدم حذف جميع بياناته وحسابه نهائياً من خوادم <em>Supabase Cloud</em> في أي وقت عبر خيار <strong>"حذف الحساب والبيانات نهائياً"</strong> المتاح داخل إعدادات الملف الشخصي بالتطبيق.
      </p>

      <div style="background: rgba(0, 240, 255, 0.08); border: 1px solid rgba(0, 240, 255, 0.3); border-radius: 10px; padding: 10px; margin-top: 10px; font-size: 0.75rem; color: #FFF;">
        <strong>✅ متوافق مع سياسات متجر Google Play (Google Play Developer Policy Compliant)</strong>
      </div>
    </div>
  `;

  const termsContent = `
    <div class="legal-section" style="text-align: right; line-height: 1.6; font-size: 0.82rem; color: #D0D8E8;">
      <h3 style="color: var(--accent-yellow); margin-bottom: 8px; font-family: var(--font-hud);">1. قواعد اللعب العادل (Fair Play & Sportsmanship)</h3>
      <p style="margin-bottom: 10px;">
        تطبيق FLUX UP مخصص للتحديات الرياضية التنافسية. يُحظر استخدام أي وسائل تزييف أو استخدام أجهزة آلمية للتلاعب بعداد البوش اب أو إفساد متعة المنافسة الحية.
      </p>

      <h3 style="color: var(--accent-yellow); margin-bottom: 8px; font-family: var(--font-hud);">2. السلوك والاحترام في الغرف المباشرة</h3>
      <p style="margin-bottom: 10px;">
        يُحظر اختيار أسماء مستخدمين غير لائقة أو تحتوي على عبارات مسيئة، ويحظر أي سلوك يسيء للمنافسين أثناء المباريات المباشرة بالشبكة.
      </p>

      <h3 style="color: var(--accent-yellow); margin-bottom: 8px; font-family: var(--font-hud);">3. المسؤولية والسلامة البدنية</h3>
      <p style="margin-bottom: 10px;">
        التمارين الرياضية تتطلب لياقة بدنية مناسبة. يرجى التأكد من الإحماء الجيد قبل التحدي وممارسة التمارين في بيئة آمنة. التطبيق غير مسؤول عن أي إصابات ناتجة عن التمارين الشاقة.
      </p>

      <h3 style="color: var(--accent-yellow); margin-bottom: 8px; font-family: var(--font-hud);">4. التحديثات والتغييرات</h3>
      <p style="margin-bottom: 10px;">
        نحتفظ بالحق في تحديث شروط الخدمة وقوانين اللعبة لضمان استقرار الخوادم وجودة المنافسة وتوافقها مع تحديثات Google Play.
      </p>
    </div>
  `;

  modalElem.innerHTML = `
    <div class="profile-modal-card" style="max-width: 480px; padding: 16px;">
      <!-- Header -->
      <div class="profile-modal-header" style="margin-bottom: 12px;">
        <h2 style="font-size: 1.1rem; color: #FFF;">${title}</h2>
        <button class="close-btn" id="btnCloseLegal">✕</button>
      </div>

      <!-- Legal Content Body -->
      <div style="max-height: 60vh; overflow-y: auto; padding-left: 6px; margin-bottom: 14px;">
        ${isPrivacy ? privacyContent : termsContent}
      </div>

      <!-- Tab Switcher & Close Buttons -->
      <div style="display: flex; gap: 8px; width: 100%;">
        <button class="btn-secondary-glass" id="btnToggleLegalType" style="flex: 1; padding: 10px; font-size: 0.8rem; border-radius: 20px;">
          ${isPrivacy ? '📜 عرض شروط الخدمة' : '🔒 عرض سياسة الخصوصية'}
        </button>
        <button class="btn-primary" id="btnConfirmLegalClose" style="flex: 1; padding: 10px; font-size: 0.85rem; border-radius: 20px;">
          إغلاق ✕
        </button>
      </div>
    </div>
  `;

  container.appendChild(modalElem);

  // Close handlers
  const close = () => {
    if (container.contains(modalElem)) container.removeChild(modalElem);
    if (onClose) onClose();
  };

  document.getElementById('btnCloseLegal').onclick = close;
  document.getElementById('btnConfirmLegalClose').onclick = close;

  // Toggle privacy/terms
  document.getElementById('btnToggleLegalType').onclick = () => {
    if (container.contains(modalElem)) container.removeChild(modalElem);
    renderLegalModal(container, isPrivacy ? 'terms' : 'privacy', onClose);
  };
}
