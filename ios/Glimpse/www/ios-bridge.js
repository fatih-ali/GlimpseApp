// iOS WKWebView enhancements: zero-latency native AVAudioPlayer cat meow,
// AudioContext first-touch unlock, resize/viewport recovery & double-tap zoom guard.
(function () {
  if (!window.__GLIMPSE_IOS) return;

  function markPlatform() {
    if (document.documentElement) {
      document.documentElement.setAttribute("data-platform", "ios");
    }
  }
  markPlatform();

  // Route cat meow through native AVAudioPlayer (ambient session, zero WebKit audio lag)
  // while strictly honoring the in-app sound toggle.
  function installNativeCatAudio() {
    const sound = window.MemoryJar && window.MemoryJar.sound;
    const bridge = window.AndroidBridge;
    if (!sound || !bridge || typeof bridge.playCatMeow !== "function") return;
    if (sound.__glimpseIosPatched) return;
    sound.__glimpseIosPatched = true;

    const origPlayCatMeow = sound.playCatMeow.bind(sound);
    const origSetEnabled = sound.setEnabled.bind(sound);

    sound.playCatMeow = function () {
      if (!this.enabled) return;
      try {
        bridge.playCatMeow();
      } catch {
        origPlayCatMeow();
      }
    };

    sound.setEnabled = function (value) {
      origSetEnabled(value);
      if (!this.enabled && typeof bridge.stopCatMeow === "function") {
        try {
          bridge.stopCatMeow();
        } catch {}
      }
    };
  }

  // Unlock Web Audio API cleanly on the first touch so paper rustles & clinks fire instantly.
  let audioUnlocked = false;
  function unlockWebAudio() {
    if (audioUnlocked) return;
    const sound = window.MemoryJar && window.MemoryJar.sound;
    if (!sound || !sound.enabled) return;
    try {
      const ctx = sound.ensureContext && sound.ensureContext();
      if (ctx) {
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => {});
        }
        const silent = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
        audioUnlocked = true;
      }
    } catch {}
  }

  // Wrap onAppPaused so native cat meow stops immediately when backgrounding.
  function wrapLifecycle() {
    const host = window.MemoryJarAndroid;
    if (!host || host.__glimpseIosLifecyclePatched) return;
    host.__glimpseIosLifecyclePatched = true;

    const origPause = host.onAppPaused ? host.onAppPaused.bind(host) : null;
    host.onAppPaused = function () {
      try {
        window.AndroidBridge && window.AndroidBridge.stopCatMeow && window.AndroidBridge.stopCatMeow();
      } catch {}
      if (origPause) origPause();
    };

    const origResume = host.onAppResumed ? host.onAppResumed.bind(host) : null;
    host.onAppResumed = function () {
      if (origResume) origResume();
      setTimeout(() => {
        try {
          window.MemoryJar && window.MemoryJar.scene && window.MemoryJar.scene.handleResize && window.MemoryJar.scene.handleResize();
        } catch {}
      }, 60);
    };
  }

  // Prevent unintended rapid double-tap zoom while keeping taps instant.
  document.addEventListener(
    "dblclick",
    (e) => {
      if (!e.target.closest("input, textarea")) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  // Keep 3D canvas sized cleanly across iPad Split View & orientation changes.
  window.addEventListener("orientationchange", () => {
    setTimeout(() => {
      try {
        window.MemoryJar && window.MemoryJar.scene && window.MemoryJar.scene.handleResize && window.MemoryJar.scene.handleResize();
      } catch {}
    }, 120);
  });

  if (window.visualViewport) {
    let vpTimer = null;
    window.visualViewport.addEventListener("resize", () => {
      clearTimeout(vpTimer);
      vpTimer = setTimeout(() => {
        try {
          window.MemoryJar && window.MemoryJar.scene && window.MemoryJar.scene.handleResize && window.MemoryJar.scene.handleResize();
        } catch {}
      }, 80);
    });
  }

  function init() {
    markPlatform();
    installNativeCatAudio();
    wrapLifecycle();
    document.addEventListener("touchstart", unlockWebAudio, { passive: true, capture: true });
    document.addEventListener("pointerdown", unlockWebAudio, { passive: true, capture: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
