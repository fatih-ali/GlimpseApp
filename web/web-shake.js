// Browser & iPhone Home Screen (PWA) accelerometer shake detector.
// Matches native ShakeDetector.kt / ShakeDetector.swift (2-peak filtered accel)
// and handles iOS 13+ Safari's required DeviceMotionEvent.requestPermission() gesture.
(function () {
  // Never double-fire inside native Android or iOS WebView shells (they have native ShakeDetector).
  if (
    window.AndroidBridge ||
    window.__GLIMPSE_IOS ||
    location.protocol === "glimpse:" ||
    location.hostname === "appassets.androidplatform.net"
  ) {
    return;
  }

  if (typeof window.DeviceMotionEvent === "undefined") return;

  const isTouchDevice =
    (window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches) ||
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "");
  if (!isTouchDevice) return;

  const WARMUP_MS = 350;
  const COOLDOWN_MS = 850;
  const MIN_PEAK_GAP_MS = 85;
  const MAX_SHAKE_WINDOW_MS = 560;
  const SHAKE_THRESHOLD_MS2 = 11.5;
  const TOUCH_SUPPRESS_MS = 650;

  const needsPermission = typeof window.DeviceMotionEvent.requestPermission === "function";

  let startedAtMs = 0;
  let lastShakeAtMs = 0;
  let firstPeakAtMs = 0;
  let firstPeakAccel = 0;
  let lastCanvasTouchMs = 0;
  let gravityX = 0;
  let gravityY = 0;
  let gravityZ = 0;
  let gravityInit = false;
  let listening = false;
  let requesting = false;
  let denied = false;

  function tipEl() {
    return document.getElementById("touch-jar-tip");
  }

  function setTipState(text, interactive) {
    const el = tipEl();
    if (!el) return;
    el.textContent = text;
    el.style.cursor = interactive ? "pointer" : "";
    el.style.pointerEvents = interactive ? "auto" : "";
  }

  function trackCanvasTouch() {
    const canvas = document.getElementById("jar-canvas");
    if (!canvas) return;
    const mark = () => {
      lastCanvasTouchMs = Date.now();
    };
    canvas.addEventListener("pointerdown", mark, { passive: true });
    canvas.addEventListener("touchstart", mark, { passive: true });
    canvas.addEventListener("touchmove", mark, { passive: true });
  }

  function onMotion(event) {
    const now = Date.now();
    if (now - lastCanvasTouchMs < TOUCH_SUPPRESS_MS) {
      firstPeakAtMs = 0;
      firstPeakAccel = 0;
      return;
    }

    let linearAccel = 0;
    const acc = event.acceleration;
    if (acc && Number.isFinite(acc.x) && Number.isFinite(acc.y) && Number.isFinite(acc.z)) {
      linearAccel = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
    } else {
      const g = event.accelerationIncludingGravity;
      if (!g || !Number.isFinite(g.x) || !Number.isFinite(g.y) || !Number.isFinite(g.z)) return;
      if (!gravityInit) {
        gravityX = g.x;
        gravityY = g.y;
        gravityZ = g.z;
        gravityInit = true;
        return;
      }
      const alpha = 0.8;
      gravityX = alpha * gravityX + (1 - alpha) * g.x;
      gravityY = alpha * gravityY + (1 - alpha) * g.y;
      gravityZ = alpha * gravityZ + (1 - alpha) * g.z;
      const lx = g.x - gravityX;
      const ly = g.y - gravityY;
      const lz = g.z - gravityZ;
      linearAccel = Math.sqrt(lx * lx + ly * ly + lz * lz);
    }

    if (now - startedAtMs < WARMUP_MS) return;
    if (now - lastShakeAtMs < COOLDOWN_MS) return;

    if (firstPeakAtMs > 0 && now - firstPeakAtMs > MAX_SHAKE_WINDOW_MS) {
      firstPeakAtMs = 0;
      firstPeakAccel = 0;
    }

    if (linearAccel < SHAKE_THRESHOLD_MS2) return;

    if (firstPeakAtMs === 0) {
      firstPeakAtMs = now;
      firstPeakAccel = linearAccel;
      return;
    }

    if (now - firstPeakAtMs < MIN_PEAK_GAP_MS) {
      if (linearAccel > firstPeakAccel) firstPeakAccel = linearAccel;
      return;
    }

    const peak = Math.max(firstPeakAccel, linearAccel);
    firstPeakAtMs = 0;
    firstPeakAccel = 0;
    lastShakeAtMs = now;
    const strength = Math.max(1.55, Math.min(2.55, (peak - SHAKE_THRESHOLD_MS2) / 7.5 + 1.55));
    if (window.MemoryJar && typeof window.MemoryJar.triggerPhoneShake === "function") {
      window.MemoryJar.triggerPhoneShake(strength);
    }
  }

  function startListening() {
    if (listening) return;
    listening = true;
    gravityInit = false;
    firstPeakAtMs = 0;
    firstPeakAccel = 0;
    startedAtMs = Date.now();
    window.addEventListener("devicemotion", onMotion, { passive: true });
    setTipState("shake phone for a random card", false);
    document.removeEventListener("click", handleFirstGesture, true);
  }

  function toast(msg) {
    if (window.MemoryJar && typeof window.MemoryJar.showToast === "function") {
      window.MemoryJar.showToast(msg);
    }
  }

  async function requestMotionPermission(fromTip) {
    if (listening || requesting || denied) return;
    requesting = true;
    try {
      const result = await window.DeviceMotionEvent.requestPermission();
      if (result === "granted") {
        startListening();
        if (fromTip) toast("Shake enabled — give your phone a shake!");
      } else {
        denied = true;
        document.removeEventListener("click", handleFirstGesture, true);
        setTipState("drag jar to shake", false);
        if (fromTip) toast("Motion access denied — allow it in Safari Settings");
      }
    } catch {
      // If browser rejected because gesture wasn't eligible, let the next tap try again.
    } finally {
      requesting = false;
    }
  }

  function handleFirstGesture(ev) {
    if (listening || denied || requesting) return;
    const el = tipEl();
    const fromTip = Boolean(el && ev.target && el.contains(ev.target));
    requestMotionPermission(fromTip);
  }

  function init() {
    trackCanvasTouch();
    if (!needsPermission) {
      startListening();
      return;
    }
    setTipState("tap here to enable phone shake", true);
    document.addEventListener("click", handleFirstGesture, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
