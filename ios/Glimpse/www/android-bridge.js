// Android WebView shell integration: touch copy, safe-area insets, phone shake,
// smooth mobile textarea sizing & lifecycle
(function () {
  const isTouch =
    Boolean(window.AndroidBridge) ||
    (window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches);
  window.__MGJ_IS_TOUCH = isTouch;

  function applyMobileCopy() {
    if (!isTouch) return;

    const hint = document.getElementById("jar-hover-hint");
    if (hint) {
      hint.textContent = "shake phone for a random card";
    }

    const canvas = document.getElementById("jar-canvas");
    if (canvas) {
      canvas.setAttribute(
        "aria-label",
        "3D glass memory jar. Drag jar to shake, drag background to orbit, or tap the jar to view memories inside."
      );
    }

    // Keep the home note compact when empty and smoothly expand as the user writes
    const noteText = document.getElementById("note-text");
    if (noteText) {
      noteText.setAttribute("rows", "3");
      const autoSize = () => {
        noteText.style.height = "auto";
        const next = Math.min(164, Math.max(86, noteText.scrollHeight));
        noteText.style.height = `${next}px`;
      };
      window.MemoryJar = window.MemoryJar || {};
      window.MemoryJar.resetComposerHeight = autoSize;
      noteText.addEventListener("input", autoSize);
      autoSize();
    }
  }

  // Called by MainActivity when WindowInsets change (cutouts, status bar, gesture nav, IME)
  window.MemoryJarAndroid = {
    setSafeAreaInsets(topPx, rightPx, bottomPx, leftPx) {
      const root = document.documentElement.style;
      root.setProperty("--inset-top", `${Math.max(0, Number(topPx) || 0)}px`);
      root.setProperty("--inset-right", `${Math.max(0, Number(rightPx) || 0)}px`);
      root.setProperty("--inset-bottom", `${Math.max(0, Number(bottomPx) || 0)}px`);
      root.setProperty("--inset-left", `${Math.max(0, Number(leftPx) || 0)}px`);
    },

    onDeviceShake(strength) {
      const triggered = window.MemoryJar?.triggerPhoneShake?.(strength);
      if (triggered) {
        window.AndroidBridge?.hapticShake?.();
      }
      return Boolean(triggered);
    },

    handleBackPress() {
      return Boolean(window.MemoryJar?.handleBack?.());
    },

    onBackupResult(success, message) {
      if (message) window.MemoryJar?.showToast?.(message);
      if (success) window.AndroidBridge?.hapticLight?.();
    },

    onAppPaused() {
      try {
        const catAudio = window.MemoryJar?.sound?.catAudio;
        if (catAudio) {
          catAudio.pause();
          catAudio.currentTime = 0;
        }
      } catch {}
    },

    onAppResumed() {
      try {
        window.MemoryJar?.updateCountdown?.();
        window.MemoryJar?.scene?.handleResize?.();
      } catch {}
    },
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyMobileCopy);
  } else {
    applyMobileCopy();
  }
})();
