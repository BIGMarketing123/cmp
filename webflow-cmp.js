(function () {
  'use strict';

  /* ===========================
     CONFIG
     =========================== */
  var STORAGE_KEY = 'arcmp_consent_v1';
  var EXPIRY_MS = 90 * 24 * 60 * 60 * 1000; // 90 days
  var COOKIE_DOMAIN = '.repairz.co.uk';
  var TARGET_DOMAIN = 'repairz.co.uk';
  var bannerSelector = '.arcmp-banner';
  var acceptSelector = '.arcmp-accept';
  var rejectSelector = '.arcmp-reject';
  var modalSelector = '.arcmp-modal';
  
  // Read-only mode: set to true on subdomains where you only want to read/applic consent
  // Can be set via: window.__ARCMP_READ_ONLY = true; before this script loads
  // Or via data attribute: <script data-arcmp-readonly="true" src="..."></script>
  var READ_ONLY_MODE = false;
  if (typeof window !== 'undefined' && window.__ARCMP_READ_ONLY === true) {
    READ_ONLY_MODE = true;
  }
  // Check for data attribute on script tag
  var scripts = document.getElementsByTagName('script');
  for (var i = 0; i < scripts.length; i++) {
    if (scripts[i].src && scripts[i].src.indexOf('webflow-cmp.js') !== -1) {
      if (scripts[i].getAttribute('data-arcmp-readonly') === 'true') {
        READ_ONLY_MODE = true;
      }
      break;
    }
  }

  /* ===========================
     Cookie helpers
     =========================== */
  function getCookieDomain() {
    var hostname = window.location.hostname;
    // Check if we're on the target domain or a subdomain
    if (hostname === TARGET_DOMAIN || hostname.endsWith('.' + TARGET_DOMAIN)) {
      return COOKIE_DOMAIN;
    }
    // Fallback for localhost or other domains (for development/testing)
    return null;
  }

  function setCookie(name, value, days) {
    try {
      var expires = '';
      if (days) {
        var date = new Date();
        date.setTime(date.getTime() + (days * 24 * 60 * 60 * 1000));
        expires = '; expires=' + date.toUTCString();
      }
      var cookieString = name + '=' + encodeURIComponent(value) + expires + '; path=/';
      var domain = getCookieDomain();
      if (domain) {
        cookieString += '; domain=' + domain;
      }
      // Add SameSite attribute for better security and cross-subdomain support
      var isSecure = window.location.protocol === 'https:';
      cookieString += '; SameSite=Lax';
      if (isSecure) {
        cookieString += '; Secure';
      }
      document.cookie = cookieString;
      
      // Debug logging
      if (window.__arcmp && window.__arcmp.debug) {
        console.log('[ARCMP] Setting cookie:', {
          name: name,
          domain: domain || 'current domain',
          path: '/',
          expires: expires || 'session',
          secure: isSecure,
          sameSite: 'Lax',
          hostname: window.location.hostname,
          cookieString: cookieString
        });
      }
    } catch (e) {
      // Silently fail if cookies are disabled or blocked
      console.warn('[ARCMP] Failed to set cookie:', e);
    }
  }

  function getCookie(name) {
    var nameEQ = name + '=';
    var ca = document.cookie.split(';');
    for (var i = 0; i < ca.length; i++) {
      var c = ca[i];
      while (c.charAt(0) === ' ') c = c.substring(1, c.length);
      if (c.indexOf(nameEQ) === 0) {
        try {
          return decodeURIComponent(c.substring(nameEQ.length, c.length));
        } catch (e) {
          return null;
        }
      }
    }
    return null;
  }

  function deleteCookie(name) {
    try {
      var cookieString = name + '=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/';
      var domain = getCookieDomain();
      if (domain) {
        cookieString += '; domain=' + domain;
      }
      document.cookie = cookieString;
    } catch (e) {
      // Silently fail if cookies are disabled
      console.warn('Failed to delete cookie:', e);
    }
  }

  /* ===========================
     Storage helpers
     =========================== */
  function saveConsentObj(obj) {
    var payload = { value: obj, ts: Date.now() };
    var days = Math.floor(EXPIRY_MS / (24 * 60 * 60 * 1000));
    setCookie(STORAGE_KEY, JSON.stringify(payload), days);
  }

  function readConsentObj() {
    var raw = getCookie(STORAGE_KEY);
    if (!raw) return null;
    try {
      var payload = JSON.parse(raw);
      if (!payload.ts || !payload.value) return null;
      if (Date.now() - payload.ts > EXPIRY_MS) {
        deleteCookie(STORAGE_KEY);
        return null;
      }
      return payload.value;
    } catch (e) {
      deleteCookie(STORAGE_KEY);
      return null;
    }
  }

  /* ===========================
     Consent Mode (via gtag)
     =========================== */
  function ensureDataLayer() {
    if (!window.dataLayer) {
      window.dataLayer = [];
    }
  }

  function gtag() {
    ensureDataLayer();
    window.dataLayer.push(arguments);
  }

  function consentDefault() {
    gtag('consent', 'default', {
      ad_storage: 'denied',
      analytics_storage: 'denied',
      functionality_storage: 'denied',
      personalization_storage: 'denied',
      security_storage: 'granted'
    });
  }

  function consentUpdate(granted) {
    var state = granted ? 'granted' : 'denied';
    gtag('consent', 'update', {
      ad_storage: state,
      analytics_storage: state,
      functionality_storage: state,
      personalization_storage: state,
      security_storage: 'granted'
    });
  }

  /* ===========================
     UI helpers
     =========================== */
  function showBanner() {
    document.querySelectorAll(bannerSelector).forEach(function (el) {
      el.style.display = '';
    });
  }
  function hideBanner() {
    document.querySelectorAll(bannerSelector).forEach(function (el) {
      el.style.display = 'none';
    });
  }
  function showModal() {
    var m = document.querySelector(modalSelector);
    if (!m) return;
    m.style.display = 'flex';
    m.classList.add('arcmp-modal--open');
  }
  function hideModal() {
    var m = document.querySelector(modalSelector);
    if (!m) return;
    m.style.display = 'none';
    m.classList.remove('arcmp-modal--open');
  }

  /* ===========================
     Main consent logic
     =========================== */
  function applyConsentState(state) {
    if (state === 'granted') {
      if (!READ_ONLY_MODE) hideBanner();
      if (!READ_ONLY_MODE) hideModal();
      consentUpdate(true);
    } else if (state === 'denied') {
      if (!READ_ONLY_MODE) showBanner();
      if (!READ_ONLY_MODE) hideModal();
      consentUpdate(false);
    } else { // default
      if (!READ_ONLY_MODE) showBanner();
      if (!READ_ONLY_MODE) hideModal();
      consentDefault();
    }
  }

  function setConsent(state) {
    saveConsentObj(state);
    applyConsentState(state);
  }

  /* ===========================
     Event listeners
     =========================== */
  function wireUpUI() {
    // Single click handler for all consent-related clicks
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t) return;

      // Handle accept button
      if (t.closest(acceptSelector)) {
        ev.preventDefault();
        setConsent('granted');
        return;
      }
      // Handle reject button
      if (t.closest(rejectSelector)) {
        ev.preventDefault();
        setConsent('denied');
        return;
      }
      // Handle modal close button
      if (t.closest('.arcmp-modal-close')) {
        ev.preventDefault();
        hideModal();
        return;
      }
      // Handle manage preferences button
      if (t.closest('.arcmp-manage')) {
        ev.preventDefault();
        showModal();
        return;
      }
      // Handle click outside modal to close
      var m = document.querySelector(modalSelector);
      if (m && ev.target === m) {
        hideModal();
        return;
      }
    }, false);

    // Close modal on ESC key
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        var m = document.querySelector(modalSelector);
        if (m && m.classList.contains('arcmp-modal--open')) {
          hideModal();
        }
      }
    });
  }

  /* ===========================
     Init
     =========================== */
  function init() {
    var onReady = function () {
      var existing = readConsentObj();
      if (!existing) {
        // In read-only mode, don't set default - just apply it
        if (READ_ONLY_MODE) {
          consentDefault();
        } else {
          saveConsentObj('default');
          applyConsentState('default');
        }
      } else {
        applyConsentState(existing);
      }
      // Only wire up UI if not in read-only mode
      if (!READ_ONLY_MODE) {
        wireUpUI();
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', onReady);
    } else {
      onReady();
    }
  }

  init();

  /* ===========================
     Debug
     =========================== */
  window.__arcmp = {
    getConsentState: function () { return readConsentObj(); },
    setConsentState: function (s) { setConsent(s); },
    clearConsent: function () { deleteCookie(STORAGE_KEY); },
    debug: false,
    
    // Enable debug logging
    enableDebug: function () {
      this.debug = true;
      console.log('[ARCMP] Debug mode enabled');
      this.printStatus();
    },
    
    // Disable debug logging
    disableDebug: function () {
      this.debug = false;
    },
    
    // Print current status
    printStatus: function () {
      var status = {
        hostname: window.location.hostname,
        protocol: window.location.protocol,
        cookieDomain: getCookieDomain(),
        cookieExists: !!getCookie(STORAGE_KEY),
        cookieValue: getCookie(STORAGE_KEY),
        consentState: readConsentObj(),
        readOnlyMode: READ_ONLY_MODE,
        allCookies: document.cookie
      };
      console.log('[ARCMP] Current Status:', status);
      return status;
    },
    
    // Test cookie visibility
    testCookie: function () {
      var testName = 'arcmp_test_' + Date.now();
      setCookie(testName, 'test_value', 1);
      var retrieved = getCookie(testName);
      var success = retrieved === 'test_value';
      console.log('[ARCMP] Cookie Test:', {
        set: 'test_value',
        retrieved: retrieved,
        success: success,
        allCookies: document.cookie
      });
      if (success) {
        deleteCookie(testName);
      }
      return success;
    }
  };
  
  // Auto-print status on init if debug is enabled
  if (window.__arcmp.debug) {
    setTimeout(function () {
      window.__arcmp.printStatus();
    }, 100);
  }

})();