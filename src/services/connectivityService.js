/* ==========================================================================
   FLUX UP - CONNECTIVITY SERVICE
   Tracks online/offline state across the whole app.
   ========================================================================== */

class ConnectivityService {
  constructor() {
    this._online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    this._listeners = [];
    this._init();
  }

  _init() {
    if (typeof window === 'undefined') return;

    window.addEventListener('online', () => this._setOnline(true));
    window.addEventListener('offline', () => this._setOnline(false));

    // Additional network connection event (if supported)
    if (navigator.connection && typeof navigator.connection.addEventListener === 'function') {
      navigator.connection.addEventListener('change', () => {
        const next = navigator.onLine;
        if (next !== this._online) this._setOnline(next);
      });
    }
  }

  _setOnline(value) {
    if (this._online === value) return;
    this._online = value;
    const state = value ? 'online' : 'offline';
    console.log(`📶 Connectivity changed to: ${state}`);
    this._listeners.forEach((cb) => {
      try { cb(value); } catch (e) { console.warn('Connectivity listener error:', e); }
    });
  }

  isOnline() {
    return this._online;
  }

  subscribe(callback) {
    if (typeof callback === 'function') {
      this._listeners.push(callback);
    }
    return () => {
      this._listeners = this._listeners.filter((cb) => cb !== callback);
    };
  }
}

export const connectivityService = new ConnectivityService();
