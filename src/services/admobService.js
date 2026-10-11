/* ==========================================================================
   FLUX UP - GOOGLE ADMOB SERVICE (NATIVE & WEB FALLBACK)
   App ID: ca-app-pub-4044461286220037~5085311845
   Interstitial Unit ID: ca-app-pub-4044461286220037/8641413477
   ========================================================================== */

import { Capacitor } from '@capacitor/core';

export const ADMOB_APP_ID = 'ca-app-pub-4044461286220037~5085311845';
export const INTERSTITIAL_AD_UNIT_ID = 'ca-app-pub-4044461286220037/8641413477';

class AdMobService {
  constructor() {
    this.initialized = false;
    this.isAdLoaded = false;
    this.admobPlugin = null;
  }

  async init() {
    if (this.initialized) return;

    try {
      if (Capacitor.isNativePlatform()) {
        const { AdMob } = await import('@capacitor-community/admob');
        this.admobPlugin = AdMob;

        await this.admobPlugin.initialize({
          requestTrackingAuthorization: true,
          initializeForTesting: false
        });

        this.initialized = true;
        console.log('✅ AdMob initialized successfully');

        // Preload first Interstitial Ad
        await this.preloadInterstitial();
      }
    } catch (e) {
      console.warn('AdMob init error:', e?.message || e);
    }
  }

  async preloadInterstitial() {
    if (!this.admobPlugin || !Capacitor.isNativePlatform()) return false;

    try {
      await this.admobPlugin.prepareInterstitial({
        adId: INTERSTITIAL_AD_UNIT_ID,
        isTesting: false
      });
      this.isAdLoaded = true;
      console.log('✅ AdMob Interstitial Ad prepared');
      return true;
    } catch (e) {
      this.isAdLoaded = false;
      console.warn('AdMob prepareInterstitial error:', e?.message || e);
      return false;
    }
  }

  /**
   * Show Interstitial Ad (إعلان بيني بملء الصفحة قبل الدخول للمباراة)
   * Always shows a REAL loaded ad before starting the match. If the ad is not
   * loaded yet it prepares it on the spot (with a short network timeout) so the
   * player actually sees the ad. In all cases the game eventually starts — the
   * user is never blocked or left waiting because of an ad.
   */
  async showInterstitialAd(onAdDismissed) {
    let isCallbackCalled = false;
    const safeCallback = () => {
      if (!isCallbackCalled) {
        isCallbackCalled = true;
        if (onAdDismissed) onAdDismissed();
        // Immediately prepare the next interstitial in the background
        this.isAdLoaded = false;
        this.preloadInterstitial();
      }
    };

    if (!Capacitor.isNativePlatform() || !this.admobPlugin) {
      safeCallback();
      return;
    }

    try {
      // 1. Make sure an interstitial is actually loaded before showing
      if (!this.isAdLoaded) {
        // Wait for on-demand load, but cap it at ~4 seconds so the player
        // is never stuck on a slow network before their match starts.
        await new Promise((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            resolve();
          };
          const loadTimer = setTimeout(() => {
            this.isAdLoaded = false;
            finish();
          }, 4000);
          this.preloadInterstitial().then(() => {
            clearTimeout(loadTimer);
            finish();
          });
        });
      }

      if (this.isAdLoaded) {
        // 2. Attach dismissal / failure listeners BEFORE showing the ad
        const dismissListener = await this.admobPlugin.addListener('interstitialAdDismissed', () => {
          dismissListener.remove();
          safeCallback();
        });

        const failedToLoadListener = await this.admobPlugin.addListener('interstitialAdFailedToLoad', () => {
          failedToLoadListener.remove();
          safeCallback();
        });

        const failedToShowListener = await this.admobPlugin.addListener('interstitialAdFailedToShow', () => {
          failedToShowListener.remove();
          safeCallback();
        });

        // 3. Show the loaded ad
        await this.admobPlugin.showInterstitial();

        // 4. Fallback timer in case the native event never fires
        setTimeout(() => safeCallback(), 10000);
      } else {
        // Ad could not be loaded within the cap → skip the ad, start the game
        safeCallback();
      }
    } catch (e) {
      console.warn('AdMob showInterstitial error:', e?.message || e);
      safeCallback();
    }
  }
}

export const admobService = new AdMobService();