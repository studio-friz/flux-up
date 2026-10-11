/* ==========================================================================
   FLUX UP - ULTRA PREMIUM AUTH SCREEN
   Google Sign-In & Guest Mode Only
   ========================================================================== */

import { authService } from '../services/authService.js';

export function renderAuthModal(container, onAuthSuccess, isMandatory = false, customTagline = null) {
  // Remove existing auth modal if present
  const existingModal = document.getElementById('authModal');
  if (existingModal && existingModal.parentNode) {
    existingModal.parentNode.removeChild(existingModal);
  }

  const modalElem = document.createElement('div');
  modalElem.className = 'screen-view auth-modal active';
  modalElem.id = 'authModal';

  const taglineText = customTagline || 'منافسات بوش اب حقيقية 🥊 — سجّل دخولك بـ Google لحفظ ترتيبك عالمياً';

  modalElem.innerHTML = `
    <div class="auth-particles" id="authParticles"></div>
    <div class="auth-content-wrapper">
      <!-- Logo & Branding -->
      <div class="auth-brand-section">
        <div class="auth-logo-container">
          <div class="auth-logo-glow"></div>
          <div class="auth-logo-icon">⚡</div>
        </div>
        <h1 class="auth-brand-title">FLUX UP</h1>
        <p class="auth-brand-tagline">${taglineText}</p>
      </div>

      <!-- Auth Card -->
      <div class="auth-glass-card" id="authCard">
        <div class="auth-view-container" id="authViewMain">
          <div class="auth-card-header">
            <h2>تسجيل الدخول</h2>
            ${!isMandatory ? '<button class="auth-close-btn" id="btnCloseAuth">✕</button>' : ''}
          </div>

          <!-- Google Sign-In Button (Primary Action) -->
          <button class="auth-google-btn" id="btnGoogleSignIn">
            <svg class="auth-google-icon" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
            </svg>
            <span>المتابعة باستخدام Google</span>
          </button>

          <!-- Native GIS Button Container (rendered by Google SDK) -->
          <div id="googleSignInBtnDiv" style="display:none;"></div>

          <!-- Divider -->
          <div class="auth-divider-line">
            <span>أو</span>
          </div>

          <!-- Guest Button -->
          <button class="auth-guest-btn" id="btnGuestLogin">
            <span>الدخول كضيف ⚡</span>
          </button>

          <!-- Status Message -->
          <div class="auth-status-msg" id="authStatusMsg"></div>
        </div>

        <!-- Loading Overlay -->
        <div class="auth-loading-overlay" id="authLoadingOverlay">
          <div class="auth-loading-spinner"></div>
          <p class="auth-loading-text" id="authLoadingText">جاري تسجيل الدخول...</p>
        </div>
      </div>

      <!-- Bottom Info -->
      <p class="auth-footer-note">بياناتك محمية ومشفرة بالكامل 🔐</p>
    </div>
  `;

  container.appendChild(modalElem);
  initParticles(modalElem);

  /* ---- Handlers ---- */
  function closeModal() {
    modalElem.classList.add('auth-exit');
    setTimeout(() => {
      if (container.contains(modalElem)) container.removeChild(modalElem);
    }, 350);
  }

  function handleAuthSuccess() {
    closeModal();
    if (typeof onAuthSuccess === 'function') onAuthSuccess();
  }

  function showStatus(message, isError = true) {
    const el = document.getElementById('authStatusMsg');
    if (el) {
      el.textContent = message;
      el.className = `auth-status-msg ${isError ? 'error' : 'success'}`;
    }
  }

  function showLoading(message = 'جاري تسجيل الدخول...') {
    const overlay = document.getElementById('authLoadingOverlay');
    const text = document.getElementById('authLoadingText');
    if (overlay) overlay.classList.add('active');
    if (text) text.textContent = message;
  }

  function hideLoading() {
    const overlay = document.getElementById('authLoadingOverlay');
    if (overlay) overlay.classList.remove('active');
  }

  /* ---- Bind Events ---- */
  document.getElementById('btnCloseAuth')?.addEventListener('click', closeModal);

  // Google Sign-In
  document.getElementById('btnGoogleSignIn')?.addEventListener('click', async () => {
    showLoading('جاري فتح تسجيل الدخول بـ Google...');

    try {
      const result = await authService.loginWithGoogle();

      if (result?.error) {
        hideLoading();
        console.warn('Google Auth Error:', result.error);
        showStatus('⚠️ فشل تسجيل الدخول: ' + result.error);
      } else if (result?.user || result?.session) {
        hideLoading();
        handleAuthSuccess();
      } else {
        hideLoading();
        showStatus('⚠️ حدث خطأ غير متوقع. حاول مرة أخرى.');
      }
    } catch (err) {
      hideLoading();
      console.error('Google Sign-In exception:', err);
      showStatus('⚠️ ' + (err.message || 'فشل الاتصال بـ Google.'));
    }
  });

  // Guest Login
  document.getElementById('btnGuestLogin')?.addEventListener('click', async () => {
    showLoading('جاري الدخول كضيف...');

    try {
      const guestName = 'لاعب_' + Math.floor(Math.random() * 9000 + 1000);
      const user = await authService.loginWithDirectProfile(guestName, `guest_${Date.now()}@fluxup.app`);

      if (user) {
        hideLoading();
        handleAuthSuccess();
      } else {
        hideLoading();
        showStatus('⚠️ فشل الدخول كضيف');
      }
    } catch (err) {
      hideLoading();
      showStatus('⚠️ حدث خطأ. حاول مرة أخرى.');
    }
  });

  // Initialize Google GIS Native Button
  initGisButton();

  function initGisButton() {
    if (window.google?.accounts?.id) {
      try {
        window.google.accounts.id.initialize({
          client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID || '66232632527-v434gh2ggvm89p4f5vqpshj9g1k3q0k3.apps.googleusercontent.com',
          callback: async (response) => {
            if (response?.credential) {
              showLoading('جاري تسجيل الدخول ورصد الحساب...');
              const user = await authService.handleGoogleCredentialResponse(response.credential);
              if (user) {
                hideLoading();
                handleAuthSuccess();
              } else {
                hideLoading();
                showStatus('⚠️ فشل التحقق من حساب Google');
              }
            }
          }
        });
      } catch (e) {
        console.warn('GIS init error:', e);
      }
    } else {
      setTimeout(initGisButton, 500);
    }
  }
}

/* Floating Particles */
function initParticles(container) {
  const particlesEl = container.querySelector('#authParticles');
  if (!particlesEl) return;

  const particleCount = 20;
  for (let i = 0; i < particleCount; i++) {
    const particle = document.createElement('div');
    particle.className = 'auth-particle';
    const size = Math.random() * 4 + 2;
    const x = Math.random() * 100;
    const delay = Math.random() * 8;
    const duration = Math.random() * 8 + 6;
    const opacity = Math.random() * 0.4 + 0.1;

    particle.style.cssText = `
      width: ${size}px;
      height: ${size}px;
      left: ${x}%;
      bottom: -10px;
      animation-delay: ${delay}s;
      animation-duration: ${duration}s;
      opacity: ${opacity};
    `;
    particlesEl.appendChild(particle);
  }
}
