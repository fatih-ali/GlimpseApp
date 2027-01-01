// Glimpse v1.1.0 modular features:
// - Mood stamps (☀️ 💛 ☕ 🎉 🌧️)
// - Optional 15s voice-note recording & playback (MediaRecorder, saved locally)
// - Custom hanging jar tag label (live 3D canvas update)
// - Year Locked mode (optional seal until Dec 31, 2027)
// - Gentle weekly reminder (native Android/iOS bridge + .ics download on web)
// - App Lock (salted SHA-256 4-digit PIN + native Android BiometricPrompt)

(function () {
  const MOODS = [
    { id: "sun", icon: "☀️", label: "Bright" },
    { id: "warm", icon: "💛", label: "Warm" },
    { id: "calm", icon: "☕", label: "Calm" },
    { id: "win", icon: "🎉", label: "Big win" },
    { id: "rain", icon: "🌧️", label: "Little light" },
  ];
  const MOOD_MAP = Object.fromEntries(MOODS.map((m) => [m.id, m]));
  const MAX_VOICE_SEC = 15;
  const RELOCK_GRACE_MS = 15000;
  const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  let composerMood = "";
  let composerSealed = false;
  let editMood = "";
  let composerAudioUrl = null;
  let composerAudioDur = 0;
  let editPendingAudioUrl = undefined;
  let editPendingAudioDur = 0;
  let activeSealUnsealCb = null;
  let activeConfirmResolve = null;

  function confirmAction({ title = "Are you sure?", message = "", confirmLabel = "Confirm", cancelLabel = "Cancel", tone = "default" } = {}) {
    const modal = document.getElementById("confirm-modal");
    const titleEl = document.getElementById("confirm-modal-title");
    const bodyEl = document.getElementById("confirm-modal-body");
    const okBtn = document.getElementById("confirm-ok-btn");
    const cancelBtn = document.getElementById("confirm-cancel-btn");
    const iconWrap = document.getElementById("confirm-icon-wrap");
    if (!modal || !okBtn || !cancelBtn) {
      return Promise.resolve(window.confirm(message || title));
    }
    if (activeConfirmResolve) {
      activeConfirmResolve(false);
      activeConfirmResolve = null;
    }
    if (titleEl) titleEl.textContent = title;
    if (bodyEl) bodyEl.textContent = message;
    okBtn.textContent = confirmLabel;
    cancelBtn.textContent = cancelLabel;
    okBtn.classList.toggle("is-danger", tone === "danger");
    okBtn.classList.toggle("is-seal", tone === "seal");
    if (iconWrap) {
      iconWrap.classList.toggle("is-danger", tone === "danger");
      iconWrap.classList.toggle("is-seal", tone === "seal");
      iconWrap.innerHTML = tone === "danger"
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>`
        : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2.5"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>`;
    }
    modal.classList.remove("hidden");
    window.AndroidBridge?.hapticLight?.();
    return new Promise((resolve) => {
      activeConfirmResolve = resolve;
    });
  }

  function closeConfirmModal(accepted) {
    document.getElementById("confirm-modal")?.classList.add("hidden");
    if (activeConfirmResolve) {
      const done = activeConfirmResolve;
      activeConfirmResolve = null;
      done(Boolean(accepted));
    }
  }

  let activeRecorder = null;
  let nativeRecording = false;
  let recStream = null;
  let recChunks = [];
  let recTarget = null; // "composer" | "edit"
  let recStartedAt = 0;
  let recTimer = null;

  const hasNativeRec = () => Boolean(
    window.AndroidBridge &&
    typeof window.AndroidBridge.hasNativeVoiceRecorder === "function" &&
    window.AndroidBridge.hasNativeVoiceRecorder()
  );

  let activeAudio = null;
  let activePlayBtn = null;

  let pinBuffer = "";
  let pinMode = "unlock"; // "unlock" | "setup-1" | "setup-2" | "disable"
  let pinFirstTry = "";
  let isLocked = false;
  let hiddenAtMs = 0;
  let bypassSealOnce = false;

  const storage = () => window.MemoryJar?.storage;
  const loadCfg = () => (storage() ? storage().loadSettings() : {});
  const saveCfg = (p) => (storage() ? storage().saveSettings(p) : p);
  const toast = (m) => window.MemoryJar?.showToast?.(m);

  function fmtSec(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    return `0:${String(s).padStart(2, "0")}`;
  }

  // ---------------- 1. Mood Stamps ----------------
  function getMoodEmoji(id) {
    return MOOD_MAP[id]?.icon || "";
  }

  function syncMoodRow(containerId, activeId) {
    const row = document.getElementById(containerId);
    if (!row) return;
    row.querySelectorAll(".mood-pill").forEach((btn) => {
      const on = btn.dataset.mood === activeId;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
  }

  function bindMoodRow(containerId, isEdit) {
    const row = document.getElementById(containerId);
    if (!row) return;
    row.addEventListener("click", (ev) => {
      const btn = ev.target.closest(".mood-pill");
      if (!btn) return;
      const picked = btn.dataset.mood || "";
      if (isEdit) {
        editMood = editMood === picked ? "" : picked;
        syncMoodRow(containerId, editMood);
      } else {
        composerMood = composerMood === picked ? "" : picked;
        syncMoodRow(containerId, composerMood);
      }
      window.AndroidBridge?.hapticLight?.();
    });
  }

  // ---------------- 2. Voice Notes (up to 15s, 100% local) ----------------
  function stopActivePlayback() {
    if (activeAudio) {
      try { activeAudio.pause(); activeAudio.currentTime = 0; } catch {}
      activeAudio = null;
    }
    if (activePlayBtn) {
      activePlayBtn.classList.remove("playing");
      const icon = activePlayBtn.querySelector(".voice-play-icon");
      if (icon) icon.textContent = "▶";
      activePlayBtn = null;
    }
  }

  function toggleAudioPlayback(url, btn) {
    if (!url) return;
    if (activePlayBtn === btn && activeAudio) {
      stopActivePlayback();
      return;
    }
    stopActivePlayback();
    const audio = new Audio(url);
    activeAudio = audio;
    activePlayBtn = btn;
    btn.classList.add("playing");
    const icon = btn.querySelector(".voice-play-icon");
    if (icon) icon.textContent = "■";
    audio.addEventListener("ended", () => stopActivePlayback(), { once: true });
    audio.addEventListener("error", () => {
      stopActivePlayback();
      toast("Couldn't play voice note.");
    }, { once: true });
    audio.play().catch(() => {
      stopActivePlayback();
      toast("Tap again to play voice note.");
    });
  }

  function pickAudioMime() {
    if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "";
    const prefs = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"];
    return prefs.find((m) => MediaRecorder.isTypeSupported(m)) || "";
  }

  function syncVoiceUI(target) {
    const isEdit = target === "edit";
    const btn = document.getElementById(isEdit ? "edit-voice-btn" : "add-voice-btn");
    const label = document.getElementById(isEdit ? "edit-voice-label" : "add-voice-label");
    const wrap = document.getElementById(isEdit ? "edit-voice-preview" : "voice-attachment");
    const durEl = document.getElementById(isEdit ? "edit-voice-dur" : "voice-preview-dur");
    const url = isEdit ? editPendingAudioUrl : composerAudioUrl;
    const dur = isEdit ? editPendingAudioDur : composerAudioDur;
    const recordingHere = (activeRecorder || nativeRecording) && recTarget === target;

    if (btn && label) {
      btn.classList.toggle("recording", Boolean(recordingHere));
      if (recordingHere) {
        label.textContent = `Stop ${fmtSec((Date.now() - recStartedAt) / 1000)}`;
      } else {
        label.textContent = url ? "Re-record" : "Voice";
      }
    }
    if (wrap && durEl) {
      const show = Boolean(url) && !recordingHere;
      wrap.classList.toggle("hidden", !show);
      if (show) durEl.textContent = `Voice note · ${fmtSec(dur)}`;
    }
  }

  function finishNativeRecording() {
    if (!nativeRecording) return;
    if (recTimer) { clearInterval(recTimer); recTimer = null; }
    const target = recTarget || "composer";
    nativeRecording = false;
    try {
      const res = JSON.parse(window.AndroidBridge.stopNativeVoiceRecord() || "{}");
      if (res.url) {
        if (target === "edit") {
          editPendingAudioUrl = res.url;
          editPendingAudioDur = Number(res.duration) || 1;
        } else {
          composerAudioUrl = res.url;
          composerAudioDur = Number(res.duration) || 1;
        }
        toast(`Voice note saved (${fmtSec(res.duration || 1)})`);
      } else if (res.error === "too_short") {
        toast("Recording was too short — hold a bit longer.");
      } else {
        toast("Couldn't save voice note. Try again.");
      }
    } catch {
      toast("Couldn't save voice note. Try again.");
    }
    syncVoiceUI(target);
  }

  function beginNativeRecTimer(target) {
    nativeRecording = true;
    recTarget = target;
    recStartedAt = Date.now();
    window.AndroidBridge?.hapticLight?.();
    syncVoiceUI(target);
    if (recTimer) clearInterval(recTimer);
    recTimer = setInterval(() => {
      const elapsed = (Date.now() - recStartedAt) / 1000;
      syncVoiceUI(target);
      if (elapsed >= MAX_VOICE_SEC) finishNativeRecording();
    }, 250);
  }

  function stopRecording() {
    if (recTimer) { clearInterval(recTimer); recTimer = null; }
    if (nativeRecording) {
      finishNativeRecording();
      return;
    }
    if (activeRecorder && activeRecorder.state !== "inactive") {
      try { activeRecorder.stop(); } catch {}
    }
  }

  async function toggleRecording(target) {
    if (nativeRecording) {
      finishNativeRecording();
      return;
    }
    if (activeRecorder && activeRecorder.state !== "inactive") {
      stopRecording();
      return;
    }
    if (hasNativeRec()) {
      stopActivePlayback();
      recTarget = target;
      const status = window.AndroidBridge.startNativeVoiceRecord(target);
      if (status === "started") {
        beginNativeRecTimer(target);
      } else if (status === "error") {
        toast("Couldn't start microphone. Check if another app is using it.");
      }
      // If "pending", onNativeRecordResult callback starts timer once user grants permission!
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast("Voice notes aren't supported on this browser.");
      return;
    }
    stopActivePlayback();
    recTarget = target;
    recChunks = [];
    try {
      recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickAudioMime();
      const opts = mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : { audioBitsPerSecond: 32000 };
      let recorder;
      try { recorder = new MediaRecorder(recStream, opts); } catch { recorder = new MediaRecorder(recStream); }
      activeRecorder = recorder;
      recStartedAt = Date.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
      };
      recorder.onstop = () => {
        const finalDur = Math.max(1, Math.min(MAX_VOICE_SEC, Math.round((Date.now() - recStartedAt) / 1000)));
        const blobType = recorder.mimeType || mime || "audio/webm";
        const blob = new Blob(recChunks, { type: blobType });
        recStream?.getTracks()?.forEach((t) => t.stop());
        recStream = null;
        activeRecorder = null;
        if (recTimer) { clearInterval(recTimer); recTimer = null; }

        if (blob.size < 200) {
          syncVoiceUI(target);
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || "");
          if (target === "edit") {
            editPendingAudioUrl = dataUrl;
            editPendingAudioDur = finalDur;
          } else {
            composerAudioUrl = dataUrl;
            composerAudioDur = finalDur;
          }
          syncVoiceUI(target);
          toast(`Voice note saved (${fmtSec(finalDur)})`);
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      window.AndroidBridge?.hapticLight?.();
      syncVoiceUI(target);
      recTimer = setInterval(() => {
        const elapsed = (Date.now() - recStartedAt) / 1000;
        syncVoiceUI(target);
        if (elapsed >= MAX_VOICE_SEC) stopRecording();
      }, 250);
    } catch (err) {
      recStream?.getTracks()?.forEach((t) => t.stop());
      recStream = null;
      activeRecorder = null;
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        toast("Microphone access is needed to record a voice note.");
      } else {
        toast(`Voice recorder unavailable (${name || "error"}).`);
      }
      syncVoiceUI(target);
    }
  }

  // ---------------- 3. Custom Hanging Jar Tag ----------------
  function applyTagFromSettings() {
    const cfg = loadCfg();
    const tagInput = document.getElementById("settings-tag-input");
    if (tagInput) tagInput.value = cfg.tagText || "2027 MEMORIES";
    window.MemoryJar?.scene?.setTagText?.(cfg.tagText || "2027 MEMORIES");
  }

  // ---------------- 4. Per-Note Seal Until Dec 31, 2027 ----------------
  function unsealTimestamp() {
    return new Date(2027, 11, 31, 0, 0, 0).getTime(); // Dec 31, 2027 local midnight
  }

  function isNoteSealed(mem) {
    if (!mem || !mem.sealed) return false;
    return Date.now() < unsealTimestamp();
  }

  function syncComposerSealUI() {
    const btn = document.getElementById("composer-seal-btn");
    const lbl = document.getElementById("composer-seal-label");
    if (!btn) return;
    btn.classList.toggle("active", composerSealed);
    btn.setAttribute("aria-pressed", String(composerSealed));
    if (lbl) lbl.textContent = composerSealed ? "Sealed" : "Seal";
  }

  function openNoteSealModal(mem, onUnsealEarly) {
    const modal = document.getElementById("seal-modal");
    const daysEl = document.getElementById("seal-days-left");
    const countEl = document.getElementById("seal-memory-count");
    const unsealBtn = document.getElementById("seal-peek-btn");
    if (!modal) return;
    activeSealUnsealCb = typeof onUnsealEarly === "function" ? onUnsealEarly : null;
    const days = Math.max(1, Math.ceil((unsealTimestamp() - Date.now()) / 86400000));
    if (daysEl) daysEl.textContent = `${days} ${days === 1 ? "day" : "days"} left`;
    if (countEl) {
      countEl.textContent = mem?.week ? `Week ${mem.week} memory · opens Dec 31, 2027` : "This memory opens on Dec 31, 2027";
    }
    if (unsealBtn) unsealBtn.classList.toggle("hidden", !activeSealUnsealCb);
    modal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    window.AndroidBridge?.hapticLight?.();
  }

  function closeSealModal() {
    activeSealUnsealCb = null;
    document.getElementById("seal-modal")?.classList.add("hidden");
    if (document.getElementById("jar-drawer")?.classList.contains("hidden") &&
        document.getElementById("reader-modal")?.classList.contains("hidden")) {
      document.body.style.overflow = "";
    }
  }

  // ---------------- 5. Gentle Weekly Reminder + .ics ----------------
  function formatTime12(hour, minute) {
    const ampm = hour >= 12 ? "PM" : "AM";
    const h12 = hour % 12 || 12;
    return `${h12}:${String(minute).padStart(2, "0")} ${ampm}`;
  }

  function syncReminderUI() {
    const cfg = loadCfg();
    const toggle = document.getElementById("setting-reminder-toggle");
    const details = document.getElementById("reminder-schedule-row");
    const daySel = document.getElementById("reminder-day-select");
    const timeSel = document.getElementById("reminder-time-input");
    const sub = document.getElementById("reminder-sub-label");
    const icsBtn = document.getElementById("download-ics-btn");
    const hasNative = Boolean(window.AndroidBridge && typeof window.AndroidBridge.setWeeklyReminder === "function");

    if (toggle) toggle.checked = Boolean(cfg.reminderEnabled);
    if (details) details.classList.toggle("hidden", !cfg.reminderEnabled);
    if (daySel) daySel.value = String(cfg.reminderDay ?? 0);
    if (timeSel) timeSel.value = `${String(cfg.reminderHour ?? 20).padStart(2, "0")}:${String(cfg.reminderMinute ?? 0).padStart(2, "0")}`;
    if (sub) {
      sub.textContent = cfg.reminderEnabled
        ? `${DAY_NAMES[cfg.reminderDay ?? 0]} · ${formatTime12(cfg.reminderHour ?? 20, cfg.reminderMinute ?? 0)}`
        : "One quiet nudge each week";
    }
    if (icsBtn) icsBtn.classList.toggle("hidden", hasNative || !cfg.reminderEnabled);
  }

  function pushNativeReminder(cfg) {
    if (window.AndroidBridge && typeof window.AndroidBridge.setWeeklyReminder === "function") {
      window.AndroidBridge.setWeeklyReminder(
        Boolean(cfg.reminderEnabled),
        Number(cfg.reminderDay ?? 0),
        Number(cfg.reminderHour ?? 20),
        Number(cfg.reminderMinute ?? 0)
      );
    }
  }

  function downloadWeeklyIcs() {
    const cfg = loadCfg();
    const byDay = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][cfg.reminderDay ?? 0] || "SU";
    const hh = String(cfg.reminderHour ?? 20).padStart(2, "0");
    const mm = String(cfg.reminderMinute ?? 0).padStart(2, "0");
    const next = new Date();
    next.setSeconds(0, 0);
    const diff = ((cfg.reminderDay ?? 0) - next.getDay() + 7) % 7;
    next.setDate(next.getDate() + diff);
    next.setHours(cfg.reminderHour ?? 20, cfg.reminderMinute ?? 0, 0, 0);
    if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 7);
    const stamp = `${next.getFullYear()}${String(next.getMonth() + 1).padStart(2, "0")}${String(next.getDate()).padStart(2, "0")}T${hh}${mm}00`;
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Glimpse//2027 Memory Jar//EN",
      "BEGIN:VEVENT",
      `UID:glimpse-weekly-2027@glimpseapp`,
      `DTSTART:${stamp}`,
      `DURATION:PT10M`,
      `RRULE:FREQ=WEEKLY;BYDAY=${byDay};UNTIL=20271231T235959Z`,
      "SUMMARY:Glimpse — Add this week's best memory",
      "DESCRIPTION:Open Glimpse and drop one good thing that happened this week into your jar.",
      "BEGIN:VALARM",
      "TRIGGER:-PT0M",
      "ACTION:DISPLAY",
      "DESCRIPTION:What's the best thing that happened this week?",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "glimpse-weekly-reminder.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Calendar reminder downloaded — open to add weekly alert.");
  }

  // ---------------- 6. App Lock (SHA-256 salted PIN + Biometric) ----------------
  async function hashPin(pin, salt) {
    const raw = `${salt}:${pin}`;
    if (window.crypto?.subtle?.digest) {
      const buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    // Lightweight fallback hash only if WebCrypto subtle is unavailable (e.g. non-HTTPS file:// preview)
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function makeSalt() {
    if (window.crypto?.getRandomValues) {
      const arr = new Uint8Array(12);
      window.crypto.getRandomValues(arr);
      return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    return String(Date.now()) + Math.random().toString(36).slice(2, 10);
  }

  function syncLockSettingsUI() {
    const cfg = loadCfg();
    const lockToggle = document.getElementById("setting-pin-toggle");
    const bioRow = document.getElementById("biometric-toggle-row");
    const bioToggle = document.getElementById("setting-biometric-toggle");
    const canBio = Boolean(window.AndroidBridge?.canUseBiometric?.());
    const hasPin = Boolean(cfg.pinHash);
    if (lockToggle) lockToggle.checked = hasPin;
    if (bioRow) bioRow.classList.toggle("hidden", !hasPin || !canBio);
    if (bioToggle) bioToggle.checked = Boolean(cfg.biometricEnabled);
  }

  function renderPinDots() {
    const dots = document.querySelectorAll("#lock-pin-dots span");
    dots.forEach((d, idx) => d.classList.toggle("filled", idx < pinBuffer.length));
  }

  function openPinOverlay(mode) {
    pinMode = mode;
    pinBuffer = "";
    pinFirstTry = "";
    const screen = document.getElementById("lock-screen");
    const title = document.getElementById("lock-screen-title");
    const sub = document.getElementById("lock-screen-sub");
    const bioBtn = document.getElementById("lock-bio-btn");
    const cancelBtn = document.getElementById("lock-cancel-btn");
    if (!screen) return;

    const cfg = loadCfg();
    const canBio = mode === "unlock" && cfg.biometricEnabled && Boolean(window.AndroidBridge?.canUseBiometric?.());
    isLocked = mode === "unlock";

    if (title && sub) {
      if (mode === "unlock") { title.textContent = "Glimpse is locked"; sub.textContent = "Enter your 4-digit PIN"; }
      else if (mode === "setup-1") { title.textContent = "Set a 4-digit PIN"; sub.textContent = "Choose a passcode to protect your jar"; }
      else if (mode === "disable") { title.textContent = "Confirm PIN"; sub.textContent = "Enter current PIN to turn off lock"; }
    }
    if (bioBtn) bioBtn.classList.toggle("hidden", !canBio);
    if (cancelBtn) cancelBtn.classList.toggle("hidden", mode === "unlock");
    renderPinDots();
    screen.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    if (canBio) {
      setTimeout(() => window.AndroidBridge?.promptBiometricUnlock?.(), 240);
    }
  }

  function closePinOverlay() {
    document.getElementById("lock-screen")?.classList.add("hidden");
    isLocked = false;
    pinBuffer = "";
    if (document.getElementById("settings-modal")?.classList.contains("hidden") &&
        document.getElementById("jar-drawer")?.classList.contains("hidden")) {
      document.body.style.overflow = "";
    }
    syncLockSettingsUI();
  }

  function shakePinDots() {
    const row = document.getElementById("lock-pin-dots");
    if (!row) return;
    row.classList.remove("pin-shake");
    void row.offsetWidth;
    row.classList.add("pin-shake");
    window.AndroidBridge?.hapticMedium?.();
  }

  async function handlePinDigit(d) {
    if (pinBuffer.length >= 4) return;
    pinBuffer += d;
    renderPinDots();
    window.AndroidBridge?.hapticLight?.();
    if (pinBuffer.length < 4) return;

    const entered = pinBuffer;
    const cfg = loadCfg();
    const sub = document.getElementById("lock-screen-sub");
    if (pinMode === "setup-1") {
      pinFirstTry = entered;
      pinMode = "setup-2";
      pinBuffer = "";
      if (sub) sub.textContent = "Enter PIN again to confirm";
      setTimeout(renderPinDots, 120);
      return;
    }
    if (pinMode === "setup-2") {
      if (entered !== pinFirstTry) {
        shakePinDots();
        pinBuffer = "";
        pinMode = "setup-1";
        pinFirstTry = "";
        if (sub) sub.textContent = "PINs didn't match — try again";
        setTimeout(renderPinDots, 260);
        return;
      }
      const salt = makeSalt();
      const hash = await hashPin(entered, salt);
      saveCfg({ pinHash: hash, pinSalt: salt, biometricEnabled: Boolean(window.AndroidBridge?.canUseBiometric?.()) });
      closePinOverlay();
      toast("App lock enabled.");
      return;
    }
    if (pinMode === "disable") {
      const check = await hashPin(entered, cfg.pinSalt || "");
      if (check !== cfg.pinHash) {
        shakePinDots();
        pinBuffer = "";
        if (sub) sub.textContent = "Wrong PIN — try again";
        setTimeout(renderPinDots, 260);
        return;
      }
      saveCfg({ pinHash: "", pinSalt: "", biometricEnabled: false });
      closePinOverlay();
      toast("App lock turned off.");
      return;
    }
    if (pinMode === "unlock") {
      const check = await hashPin(entered, cfg.pinSalt || "");
      if (check !== cfg.pinHash) {
        shakePinDots();
        pinBuffer = "";
        if (sub) sub.textContent = "Incorrect PIN — try again";
        setTimeout(renderPinDots, 260);
        return;
      }
      closePinOverlay();
    }
  }

  // ---------------- Bind All UI Listeners ----------------
  function initFeatures() {
    bindMoodRow("composer-mood-row", false);
    bindMoodRow("edit-mood-row", true);

    document.getElementById("add-voice-btn")?.addEventListener("click", () => toggleRecording("composer"));
    document.getElementById("edit-voice-btn")?.addEventListener("click", () => toggleRecording("edit"));

    document.getElementById("voice-preview-play")?.addEventListener("click", (ev) => toggleAudioPlayback(composerAudioUrl, ev.currentTarget));
    document.getElementById("remove-voice-btn")?.addEventListener("click", () => {
      stopActivePlayback();
      composerAudioUrl = null;
      composerAudioDur = 0;
      syncVoiceUI("composer");
    });

    document.getElementById("edit-voice-play")?.addEventListener("click", (ev) => toggleAudioPlayback(editPendingAudioUrl, ev.currentTarget));
    document.getElementById("edit-remove-voice-btn")?.addEventListener("click", () => {
      stopActivePlayback();
      editPendingAudioUrl = null;
      editPendingAudioDur = 0;
      syncVoiceUI("edit");
    });

    // Custom jar tag save
    document.getElementById("save-tag-btn")?.addEventListener("click", () => {
      const inp = document.getElementById("settings-tag-input");
      const val = (inp?.value || "").trim().slice(0, 20) || "2027 MEMORIES";
      saveCfg({ tagText: val });
      applyTagFromSettings();
      toast("Jar tag updated.");
    });

    // Per-note seal toggle inside Composer
    document.getElementById("composer-seal-btn")?.addEventListener("click", () => {
      composerSealed = !composerSealed;
      syncComposerSealUI();
      window.AndroidBridge?.hapticLight?.();
    });

    // Custom frosted confirmation modal buttons
    document.getElementById("confirm-ok-btn")?.addEventListener("click", () => closeConfirmModal(true));
    document.getElementById("confirm-cancel-btn")?.addEventListener("click", () => closeConfirmModal(false));
    document.getElementById("confirm-modal")?.addEventListener("click", (ev) => {
      if (ev.target.id === "confirm-modal") closeConfirmModal(false);
    });

    // Seal modal buttons
    document.getElementById("seal-keep-btn")?.addEventListener("click", closeSealModal);
    document.getElementById("seal-peek-btn")?.addEventListener("click", async () => {
      const cb = activeSealUnsealCb;
      if (!cb) { closeSealModal(); return; }
      const ok = await confirmAction({
        title: "Unseal note early?",
        message: "Break the wax seal now and read this memory before Dec 31, 2027.",
        confirmLabel: "Unseal now",
        cancelLabel: "Keep sealed",
        tone: "seal",
      });
      if (!ok) return;
      closeSealModal();
      cb();
    });

    // Weekly reminder controls
    document.getElementById("setting-reminder-toggle")?.addEventListener("change", (ev) => {
      const next = saveCfg({ reminderEnabled: ev.target.checked });
      syncReminderUI();
      pushNativeReminder(next);
      toast(ev.target.checked ? "Weekly reminder turned on." : "Weekly reminder off.");
    });
    document.getElementById("reminder-day-select")?.addEventListener("change", (ev) => {
      const next = saveCfg({ reminderDay: Number(ev.target.value) || 0 });
      syncReminderUI();
      pushNativeReminder(next);
    });
    document.getElementById("reminder-time-input")?.addEventListener("change", (ev) => {
      const parts = String(ev.target.value || "20:00").split(":").map(Number);
      const next = saveCfg({ reminderHour: parts[0] ?? 20, reminderMinute: parts[1] ?? 0 });
      syncReminderUI();
      pushNativeReminder(next);
    });
    document.getElementById("download-ics-btn")?.addEventListener("click", downloadWeeklyIcs);

    // App Lock PIN controls
    document.getElementById("setting-pin-toggle")?.addEventListener("change", (ev) => {
      const wantOn = ev.target.checked;
      ev.target.checked = Boolean(loadCfg().pinHash); // wait until PIN confirmed
      openPinOverlay(wantOn ? "setup-1" : "disable");
    });
    document.getElementById("setting-biometric-toggle")?.addEventListener("change", (ev) => {
      saveCfg({ biometricEnabled: ev.target.checked });
      toast(ev.target.checked ? "Fingerprint unlock enabled." : "Fingerprint unlock off.");
    });
    document.getElementById("lock-keypad")?.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-key]");
      if (!btn) return;
      const k = btn.dataset.key;
      if (k === "back") {
        pinBuffer = pinBuffer.slice(0, -1);
        renderPinDots();
      } else if (/^\d$/.test(k)) {
        handlePinDigit(k);
      }
    });
    document.getElementById("lock-bio-btn")?.addEventListener("click", () => {
      window.AndroidBridge?.promptBiometricUnlock?.();
    });
    document.getElementById("lock-cancel-btn")?.addEventListener("click", closePinOverlay);

    // Re-lock smoothly on web when tab returns after > 15s hidden
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) hiddenAtMs = Date.now();
      else if (hiddenAtMs > 0) {
        const elapsed = Date.now() - hiddenAtMs;
        hiddenAtMs = 0;
        if (elapsed > RELOCK_GRACE_MS && loadCfg().pinHash && !isLocked) {
          openPinOverlay("unlock");
        }
      }
    });

    applyTagFromSettings();
    syncReminderUI();
    syncLockSettingsUI();

    if (loadCfg().pinHash) {
      openPinOverlay("unlock");
    }
  }

  window.GlimpseFeatures = {
    MOODS,
    getMoodEmoji,
    toggleAudioPlayback,
    stopActivePlayback,
    getComposerExtras: () => ({
      mood: composerMood,
      sealed: composerSealed,
      audioDataUrl: composerAudioUrl,
      audioDuration: composerAudioDur,
    }),
    resetComposerExtras: () => {
      stopRecording();
      stopActivePlayback();
      composerMood = "";
      composerSealed = false;
      composerAudioUrl = null;
      composerAudioDur = 0;
      syncMoodRow("composer-mood-row", "");
      syncComposerSealUI();
      syncVoiceUI("composer");
    },
    beginEditExtras: (mem) => {
      stopRecording();
      stopActivePlayback();
      editMood = mem?.mood || "";
      editPendingAudioUrl = mem?.audioDataUrl || null;
      editPendingAudioDur = mem?.audioDuration || 0;
      syncMoodRow("edit-mood-row", editMood);
      syncVoiceUI("edit");
    },
    getEditExtras: (mem) => ({
      mood: editMood,
      audioDataUrl: editPendingAudioUrl === undefined ? (mem?.audioDataUrl || null) : editPendingAudioUrl,
      audioDuration: editPendingAudioUrl ? (editPendingAudioDur || mem?.audioDuration || 0) : 0,
    }),
    onSettingsOpened: () => {
      applyTagFromSettings();
      syncReminderUI();
      syncLockSettingsUI();
    },
    onTagSynced: () => applyTagFromSettings(),
    isNoteSealed,
    openNoteSealModal,
    confirmAction,
    shouldSealJar: () => false,
    openSealModal: () => {},
    onBiometricResult: (ok) => {
      if (ok && isLocked) closePinOverlay();
    },
    onNativeRecordResult: (target, ok) => {
      if (ok) beginNativeRecTimer(target === "edit" ? "edit" : "composer");
      else toast("Couldn't start microphone. Try again.");
    },
    onReminderPermDenied: () => {
      saveCfg({ reminderEnabled: false });
      syncReminderUI();
      toast("Notifications blocked — enable them in Android Settings.");
    },
    onAppResume: (elapsedMs) => {
      if (elapsedMs > RELOCK_GRACE_MS && loadCfg().pinHash && !isLocked) {
        openPinOverlay("unlock");
      }
      if (loadCfg().yearLocked && Date.now() >= unsealTimestamp()) {
        saveCfg({ yearLocked: false });
        toast("Happy New Year! Your 2027 jar is now unsealed.");
      }
    },
    handleBack: () => {
      if (!document.getElementById("confirm-modal")?.classList.contains("hidden")) {
        closeConfirmModal(false);
        return true;
      }
      if (!document.getElementById("seal-modal")?.classList.contains("hidden")) {
        closeSealModal();
        return true;
      }
      if (isLocked) return true;
      if (!document.getElementById("lock-screen")?.classList.contains("hidden")) {
        closePinOverlay();
        return true;
      }
      return false;
    },
    formatSec: fmtSec,
    // Expose pure helpers for smoke tests
    _hashPin: hashPin,
    _unsealTimestamp: unsealTimestamp,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initFeatures, { once: true });
  } else {
    setTimeout(initFeatures, 0);
  }
})();
