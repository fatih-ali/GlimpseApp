// App orchestration: composer, flying fold-into-jar animation, opened jar drawer, reader, 52-week map & backup

(function () {
  const {
    loadSettings,
    saveSettings,
    getAllMemories,
    putMemory,
    deleteMemory,
    clearAllMemories,
    getStorageStats,
    resolveExportDataUrl,
    compressImageFile,
  } = window.MemoryJar.storage;
  const { sound } = window.MemoryJar;
  const { MemoryJarScene } = window.MemoryJar;

  const YEAR = 2027;
  const FOLD_STYLES = ["folded", "envelope", "square", "scroll"];
  const NOTE_KEYS = window.MemoryJar.NOTE_KEYS || ["blush", "butter", "sage", "sky", "lavender", "peach"];
  const PAPER_HEX = {
    blush: "#f6d7d7",
    butter: "#f9edc3",
    sage: "#d4e9dd",
    sky: "#d3e4f4",
    lavender: "#e3d9f2",
    peach: "#fae0cf",
    alabaster: "#fcfbf8",
  };

  function resolveNoteTone(mem) {
    if (mem && PAPER_HEX[mem.paperTone]) {
      return mem.paperTone;
    }
    const idx = Math.abs(Math.floor(mem?.seed || 0)) % NOTE_KEYS.length;
    return NOTE_KEYS[idx];
  }

  // ---------------- State ----------------
  let settings = loadSettings();
  let memories = [];
  let attachedImageUrl = null;
  let attachedImageName = "";
  let selectedTone = "alabaster";
  let isAnimatingDrop = false;
  let isPickingRandom = false;

  // Drawer / Reader state
  let currentFilter = "all";
  let currentView = "grid";
  let searchQuery = "";
  let activeReaderList = [];
  let activeReaderIndex = -1;
  let editPendingPhoto = undefined; // undefined = keep existing, null = remove, string = replace
  let editSelectedTone = "alabaster";
  let calendarControllers = [];
  let calendarTickTimer = null;
  let calendarObserver = null;
  let lastSunPct = -1;

  // ---------------- DOM ----------------
  const els = {
    ownerNameBtn: document.getElementById("owner-name-btn"),
    ownerNameText: document.getElementById("owner-name-text"),
    countdownLabel: document.getElementById("countdown-label"),
    soundToggle: document.getElementById("sound-toggle"),
    soundOnIcon: document.getElementById("sound-on-icon"),
    soundOffIcon: document.getElementById("sound-off-icon"),
    settingsBtn: document.getElementById("settings-btn"),

    jarCanvas: document.getElementById("jar-canvas"),
    jarViewport: document.getElementById("jar-viewport"),
    openComposerBtn: document.getElementById("open-composer-btn"),
    closeComposerBtn: document.getElementById("close-composer-btn"),
    composerModal: document.getElementById("composer-modal"),
    footerProgress: document.getElementById("footer-progress"),

    noteCard: document.getElementById("note-card"),
    weekSelectShell: document.getElementById("week-select-shell"),
    weekDropdownBtn: document.getElementById("week-dropdown-btn"),
    weekDropdownMenu: document.getElementById("week-dropdown-menu"),
    weekSelect: document.getElementById("week-select"),
    weekSelectDisplay: document.getElementById("week-select-display"),
    weekRange: document.getElementById("week-range"),
    noteDate: document.getElementById("note-date"),
    noteTitle: document.getElementById("note-title"),
    noteText: document.getElementById("note-text"),
    photoInput: document.getElementById("photo-input"),
    addPhotoBtn: document.getElementById("add-photo-btn"),
    addPhotoLabel: document.getElementById("add-photo-label"),
    photoAttachment: document.getElementById("photo-attachment"),
    photoPreviewImg: document.getElementById("photo-preview-img"),
    photoFilename: document.getElementById("photo-filename"),
    removePhotoBtn: document.getElementById("remove-photo-btn"),
    charCounter: document.getElementById("char-counter"),
    putInJarBtn: document.getElementById("put-in-jar-btn"),
    flightLayer: document.getElementById("flight-layer"),

    jarDrawer: document.getElementById("jar-drawer"),
    drawerTitle: document.getElementById("drawer-title"),
    drawerEyebrow: document.getElementById("drawer-eyebrow"),
    closeDrawerBtn: document.getElementById("close-drawer-btn"),
    randomMemoryBtn: document.getElementById("random-memory-btn"),
    drawerSearchToggle: document.getElementById("drawer-search-toggle"),
    drawerSearchBar: document.getElementById("drawer-search-bar"),
    drawerSearchClear: document.getElementById("drawer-search-clear"),
    searchInput: document.getElementById("search-input"),
    notesGrid: document.getElementById("notes-grid"),
    weeksMap: document.getElementById("weeks-map"),
    drawerEmpty: document.getElementById("drawer-empty"),
    emptyWriteBtn: document.getElementById("empty-write-btn"),
    drawerStats: document.getElementById("drawer-stats"),
    drawerSettingsBtn: document.getElementById("drawer-settings-btn"),

    readerModal: document.getElementById("reader-modal"),
    readerShell: document.getElementById("reader-shell") || document.querySelector(".reader-shell"),
    readerPeekCard: document.getElementById("reader-peek-card"),
    readerCard: document.getElementById("reader-card"),
    readerWeek: document.getElementById("reader-week"),
    readerDate: document.getElementById("reader-date"),
    readerViewMode: document.getElementById("reader-view-mode"),
    readerEditMode: document.getElementById("reader-edit-mode"),
    readerPhotoWrap: document.getElementById("reader-photo-wrap"),
    readerPhoto: document.getElementById("reader-photo"),
    readerTitle: document.getElementById("reader-title"),
    readerText: document.getElementById("reader-text"),
    readerEditBtn: document.getElementById("reader-edit-btn"),
    readerDeleteBtn: document.getElementById("reader-delete-btn"),
    readerCloseBtn: document.getElementById("reader-close-btn"),
    readerPrevBtn: document.getElementById("reader-prev-btn"),
    readerNextBtn: document.getElementById("reader-next-btn"),
    readerIndex: document.getElementById("reader-index"),
    readerNav: document.getElementById("reader-nav"),

    editTitleInput: document.getElementById("edit-title-input"),
    editTextInput: document.getElementById("edit-text-input"),
    editWeekSelect: document.getElementById("edit-week-select"),
    editWeekBtn: document.getElementById("edit-week-btn"),
    editWeekDisplay: document.getElementById("edit-week-display"),
    editDateInput: document.getElementById("edit-date-input"),
    editDateBtn: document.getElementById("edit-date-btn"),
    editDateDisplay: document.getElementById("edit-date-display"),
    noteDateBtn: document.getElementById("note-date-btn"),
    noteDateDisplay: document.getElementById("note-date-display"),
    customDateModal: document.getElementById("custom-date-modal"),
    customDateCard: document.getElementById("custom-date-card"),
    datePickerYear: document.getElementById("date-picker-year"),
    datePickerMonth: document.getElementById("date-picker-month"),
    datePrevMonth: document.getElementById("date-prev-month"),
    dateNextMonth: document.getElementById("date-next-month"),
    datePickerGrid: document.getElementById("date-picker-grid"),
    dateTodayBtn: document.getElementById("date-today-btn"),
    dateCancelBtn: document.getElementById("date-cancel-btn"),
    customWeekModal: document.getElementById("custom-week-modal"),
    customWeekCard: document.getElementById("custom-week-card"),
    customWeekList: document.getElementById("custom-week-list"),
    weekPickerCloseBtn: document.getElementById("week-picker-close-btn"),
    editPhotoInput: document.getElementById("edit-photo-input"),
    editChangePhotoBtn: document.getElementById("edit-change-photo-btn"),
    editChangePhotoLabel: document.getElementById("edit-change-photo-label"),
    editRemovePhotoBtn: document.getElementById("edit-remove-photo-btn"),
    editToneSwatches: document.getElementById("edit-tone-swatches"),
    editCancelBtn: document.getElementById("edit-cancel-btn"),
    editSaveBtn: document.getElementById("edit-save-btn"),

    settingsModal: document.getElementById("settings-modal"),
    closeSettingsBtn: document.getElementById("close-settings-btn"),
    settingsOwnerInput: document.getElementById("settings-owner-input"),
    saveOwnerBtn: document.getElementById("save-owner-btn"),
    bgPickerGrid: document.getElementById("bg-picker-grid"),
    bgUnlockProgress: document.getElementById("bg-unlock-progress"),
    catPickerGrid: document.getElementById("cat-picker-grid"),
    catUnlockProgress: document.getElementById("cat-unlock-progress"),
    unlockModal: document.getElementById("unlock-modal"),
    unlockMedia: document.getElementById("unlock-media"),
    unlockEyebrow: document.getElementById("unlock-modal-eyebrow"),
    unlockTitle: document.getElementById("unlock-modal-title"),
    unlockBody: document.getElementById("unlock-modal-body"),
    unlockLaterBtn: document.getElementById("unlock-later-btn"),
    unlockApplyBtn: document.getElementById("unlock-apply-btn"),
    exportBtn: document.getElementById("export-btn"),
    exportPdfBtn: document.getElementById("export-pdf-btn"),
    storageStatsNote: document.getElementById("storage-stats-note"),
    importBtn: document.getElementById("import-btn"),
    importInput: document.getElementById("import-input"),
    clearJarBtn: document.getElementById("clear-jar-btn"),
    openGuideBtn: document.getElementById("open-guide-btn"),

    guideModal: document.getElementById("guide-modal"),
    guideSheet: document.getElementById("guide-sheet"),
    guideStepLabel: document.getElementById("guide-step-label"),
    guideSkipBtn: document.getElementById("guide-skip-btn"),
    guideStage: document.getElementById("guide-stage"),
    guideVisual: document.getElementById("guide-visual"),
    guideTitle: document.getElementById("guide-title"),
    guideBody: document.getElementById("guide-body"),
    guideInteractive: document.getElementById("guide-interactive"),
    guidePrevBtn: document.getElementById("guide-prev-btn"),
    guideDots: document.getElementById("guide-dots"),
    guideNextBtn: document.getElementById("guide-next-btn"),

    photoLightbox: document.getElementById("photo-lightbox"),
    lightboxImg: document.getElementById("lightbox-img"),
    toast: document.getElementById("toast"),
  };

  // ---------------- Date & Week Helpers (2027) ----------------
  function getWeekBounds(weekNum) {
    const start = new Date(YEAR, 0, 1 + (weekNum - 1) * 7);
    const end = new Date(YEAR, 0, 1 + (weekNum - 1) * 7 + 6);
    const dec31 = new Date(YEAR, 11, 31);
    return { start, end: end > dec31 ? dec31 : end };
  }

  function formatShortDate(date) {
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  function formatLongDate(isoStr) {
    if (!isoStr) return "";
    const parts = isoStr.split("-").map(Number);
    const d = parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  }

  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getClampedToday2027() {
    const now = new Date();
    const localToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start2027 = new Date(YEAR, 0, 1);
    const end2027 = new Date(YEAR, 11, 31);
    if (localToday < start2027) return start2027;
    if (localToday > end2027) return end2027;
    return localToday;
  }

  function getDefaultWeekForToday() {
    const now = new Date();
    const localToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start2027 = new Date(YEAR, 0, 1);
    const end2027 = new Date(YEAR, 11, 31);
    if (localToday < start2027) return 1;
    if (localToday > end2027) return 52;
    const diffDays = Math.round((localToday - start2027) / 86400000);
    return Math.min(52, Math.max(1, Math.floor(diffDays / 7) + 1));
  }

  let lastObservedDateIso = toISODate(new Date());

  function syncComposerToToday(force = false) {
    if (!els.weekSelect || !els.noteDate) return;
    const hasDraft = Boolean(
      (els.noteTitle && els.noteTitle.value.trim()) ||
      (els.noteText && els.noteText.value.trim()) ||
      attachedImageUrl
    );
    if (!force && hasDraft) return;
    const week = getDefaultWeekForToday();
    const todayIso = toISODate(getClampedToday2027());
    els.weekSelect.value = String(week);
    els.noteDate.value = todayIso;
    syncWeekDisplay(week);
  }

  function updateCountdown() {
    const now = new Date();
    const todayIso = toISODate(now);
    const dateRolledOver = todayIso !== lastObservedDateIso;
    if (dateRolledOver) {
      lastObservedDateIso = todayIso;
      syncComposerToToday(false);
    }

    const start2027 = new Date(YEAR, 0, 1, 0, 0, 0);
    const end2027 = new Date(YEAR, 11, 31, 23, 59, 59);

    if (now < start2027) {
      const diffMs = start2027 - now;
      const days = Math.floor(diffMs / 86400000);
      const hours = Math.floor((diffMs % 86400000) / 3600000);
      els.countdownLabel.textContent =
        days > 0
          ? `${days} ${days === 1 ? "day" : "days"} ${hours} ${hours === 1 ? "hour" : "hours"} to 2027`
          : `${hours} hours to 2027`;
    } else if (now <= end2027) {
      const diffMs = end2027 - now;
      const days = Math.floor(diffMs / 86400000);
      const hours = Math.floor((diffMs % 86400000) / 3600000);
      els.countdownLabel.textContent = `${days} days ${hours} hours left in 2027`;
    } else {
      els.countdownLabel.textContent = "2027 complete · open your jar";
    }

    if (dateRolledOver && els.jarDrawer && !els.jarDrawer.classList.contains("hidden") && activeView === "weeks") {
      renderDrawer();
    }
    if (dateRolledOver && memories) {
      syncWorldAndCatUnlocks({ prevCount: memories.length, silent: false });
    }
  }

  function populateWeekSelect(selectEl) {
    selectEl.innerHTML = "";
    for (let w = 1; w <= 52; w++) {
      const opt = document.createElement("option");
      opt.value = String(w);
      opt.textContent = `Week ${w}`;
      selectEl.appendChild(opt);
    }
  }

  function populateWeekDropdownMenu() {
    if (!els.weekDropdownMenu) return;
    els.weekDropdownMenu.innerHTML = "";
    for (let w = 1; w <= 52; w++) {
      const { start, end } = getWeekBounds(w);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.role = "option";
      btn.dataset.week = String(w);
      btn.className = "week-dropdown-option";
      btn.setAttribute("aria-selected", "false");
      btn.innerHTML = `<span class="week-opt-name">Week ${w}</span><span class="week-opt-range">${formatShortDate(start)}–${formatShortDate(end)}</span>`;
      btn.addEventListener("click", () => {
        els.weekSelect.value = String(w);
        syncWeekDisplay(w);
        closeWeekDropdown();
      });
      els.weekDropdownMenu.appendChild(btn);
    }
  }

  function openWeekDropdown() {
    if (!els.weekSelectShell || !els.weekDropdownMenu || !els.weekDropdownBtn) return;
    els.weekSelectShell.classList.add("open");
    els.weekDropdownMenu.classList.remove("hidden");
    els.weekDropdownBtn.setAttribute("aria-expanded", "true");
    const activeOpt = els.weekDropdownMenu.querySelector(`.week-dropdown-option[data-week="${els.weekSelect.value}"]`);
    if (activeOpt) activeOpt.scrollIntoView({ block: "nearest" });
  }

  function closeWeekDropdown() {
    if (!els.weekSelectShell || !els.weekDropdownMenu || !els.weekDropdownBtn) return;
    els.weekSelectShell.classList.remove("open");
    els.weekDropdownMenu.classList.add("hidden");
    els.weekDropdownBtn.setAttribute("aria-expanded", "false");
  }

  function syncWeekDisplay(weekNum) {
    if (els.weekSelectDisplay) els.weekSelectDisplay.textContent = `Week ${weekNum}`;
    if (els.weekDropdownMenu) {
      els.weekDropdownMenu.querySelectorAll(".week-dropdown-option").forEach((opt) => {
        const active = Number(opt.dataset.week) === Number(weekNum);
        opt.classList.toggle("active", active);
        opt.setAttribute("aria-selected", String(active));
      });
    }
    const { start, end } = getWeekBounds(weekNum);
    els.weekRange.textContent = `${formatShortDate(start)} – ${formatShortDate(end)}, ${YEAR}`;
    const currentDate = new Date(els.noteDate.value + "T00:00:00");
    if (Number.isNaN(currentDate.getTime()) || currentDate < start || currentDate > end) {
      const today = new Date();
      if (today >= start && today <= end) {
        els.noteDate.value = toISODate(today);
      } else {
        els.noteDate.value = toISODate(start);
      }
    }
    syncDateButtonDisplay(els.noteDateDisplay, els.noteDate.value);
  }

  function syncDateButtonDisplay(displayEl, isoStr) {
    if (!displayEl) return;
    if (!isoStr) {
      displayEl.textContent = "Pick date";
      return;
    }
    const parts = isoStr.split("-").map(Number);
    const d = parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date(isoStr);
    if (Number.isNaN(d.getTime())) {
      displayEl.textContent = isoStr;
      return;
    }
    displayEl.textContent = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  // ---------------- Custom Editorial Date & Week Pickers ----------------
  let datePickerTarget = "composer"; // "composer" | "edit"
  let datePickerViewYear = YEAR;
  let datePickerViewMonth = 0;

  function openDatePicker(target = "composer") {
    if (!els.customDateModal || !els.datePickerGrid) return;
    closeWeekDropdown();
    datePickerTarget = target;
    const activeIso = target === "edit" ? els.editDateInput.value : els.noteDate.value;
    const activeTone = target === "edit" ? editSelectedTone : selectedTone;
    if (els.customDateCard) els.customDateCard.dataset.tone = activeTone || "alabaster";

    const parts = (activeIso || `${YEAR}-01-01`).split("-").map(Number);
    const d = parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date(YEAR, 0, 1);
    datePickerViewYear = Number.isNaN(d.getTime()) ? YEAR : d.getFullYear();
    datePickerViewMonth = Number.isNaN(d.getTime()) ? 0 : d.getMonth();

    renderDatePickerCalendar();
    els.customDateModal.classList.remove("hidden");
    window.AndroidBridge?.hapticLight?.();
  }

  function closeDatePicker() {
    if (els.customDateModal) els.customDateModal.classList.add("hidden");
  }

  function renderDatePickerCalendar() {
    if (!els.datePickerGrid) return;
    const monthDate = new Date(datePickerViewYear, datePickerViewMonth, 1);
    if (els.datePickerYear) els.datePickerYear.textContent = String(datePickerViewYear);
    if (els.datePickerMonth) {
      els.datePickerMonth.textContent = monthDate.toLocaleDateString("en-US", { month: "long" });
    }

    const selectedIso = datePickerTarget === "edit" ? els.editDateInput.value : els.noteDate.value;
    const todayIso = toISODate(new Date());
    const memoryDates = new Set(memories.map((m) => m.date).filter(Boolean));

    // Monday-first grid (0 = Mon ... 6 = Sun)
    const firstDow = (monthDate.getDay() + 6) % 7;
    const daysInMonth = new Date(datePickerViewYear, datePickerViewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(datePickerViewYear, datePickerViewMonth, 0).getDate();

    els.datePickerGrid.innerHTML = "";
    const totalCells = Math.ceil((firstDow + daysInMonth) / 7) * 7;

    for (let i = 0; i < totalCells; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cal-day";
      let y = datePickerViewYear;
      let m = datePickerViewMonth;
      let dayNum = 0;
      let isOutside = false;

      if (i < firstDow) {
        dayNum = prevMonthDays - firstDow + i + 1;
        m -= 1;
        if (m < 0) { m = 11; y -= 1; }
        isOutside = true;
      } else if (i >= firstDow + daysInMonth) {
        dayNum = i - firstDow - daysInMonth + 1;
        m += 1;
        if (m > 11) { m = 0; y += 1; }
        isOutside = true;
      } else {
        dayNum = i - firstDow + 1;
      }

      const iso = toISODate(new Date(y, m, dayNum));
      btn.textContent = String(dayNum);
      if (isOutside) btn.classList.add("muted");
      if (iso === todayIso) btn.classList.add("today");
      if (iso === selectedIso) btn.classList.add("selected");
      if (memoryDates.has(iso)) btn.classList.add("has-memory");

      btn.addEventListener("click", () => {
        applyPickedDate(iso);
      });
      els.datePickerGrid.appendChild(btn);
    }
  }

  function applyPickedDate(iso) {
    if (datePickerTarget === "edit") {
      els.editDateInput.value = iso;
      syncDateButtonDisplay(els.editDateDisplay, iso);
      const d = new Date(iso + "T00:00:00");
      if (!Number.isNaN(d.getTime()) && d.getFullYear() === YEAR) {
        const start = new Date(YEAR, 0, 1);
        const w = Math.min(52, Math.max(1, Math.floor((d - start) / (7 * 86400000)) + 1));
        els.editWeekSelect.value = String(w);
        if (els.editWeekDisplay) els.editWeekDisplay.textContent = `Week ${w}`;
      }
    } else {
      els.noteDate.value = iso;
      syncDateButtonDisplay(els.noteDateDisplay, iso);
      const d = new Date(iso + "T00:00:00");
      if (!Number.isNaN(d.getTime()) && d.getFullYear() === YEAR) {
        const start = new Date(YEAR, 0, 1);
        const w = Math.min(52, Math.max(1, Math.floor((d - start) / (7 * 86400000)) + 1));
        els.weekSelect.value = String(w);
        syncWeekDisplay(w);
      }
    }
    sound.playPaperRustle(0.09, 0.025);
    window.AndroidBridge?.hapticLight?.();
    closeDatePicker();
  }

  let weekPickerTarget = "edit"; // "edit" | "composer"

  function openWeekPicker(target = "edit") {
    if (!els.customWeekModal || !els.customWeekList) return;
    closeWeekDropdown();
    weekPickerTarget = target;
    const activeWeek = Number(target === "edit" ? els.editWeekSelect.value : els.weekSelect.value) || 1;
    const activeTone = target === "edit" ? editSelectedTone : selectedTone;
    if (els.customWeekCard) els.customWeekCard.dataset.tone = activeTone || "alabaster";

    const filledWeeks = new Set(memories.map((m) => Number(m.week)));
    els.customWeekList.innerHTML = "";
    for (let w = 1; w <= 52; w++) {
      const { start, end } = getWeekBounds(w);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.role = "option";
      btn.dataset.week = String(w);
      btn.className = `wp-item${w === activeWeek ? " active" : ""}`;
      btn.setAttribute("aria-selected", String(w === activeWeek));
      const dotHtml = filledWeeks.has(w) ? `<span class="wp-item-dot" aria-hidden="true"></span>` : "";
      btn.innerHTML = `<span class="wp-item-left"><span class="wp-item-name">Week ${w}</span>${dotHtml}</span><span class="wp-item-range">${formatShortDate(start)} – ${formatShortDate(end)}</span>`;
      btn.addEventListener("click", () => {
        if (weekPickerTarget === "edit") {
          els.editWeekSelect.value = String(w);
          if (els.editWeekDisplay) els.editWeekDisplay.textContent = `Week ${w}`;
          const cur = new Date((els.editDateInput.value || "") + "T00:00:00");
          if (Number.isNaN(cur.getTime()) || cur < start || cur > end) {
            const iso = toISODate(start);
            els.editDateInput.value = iso;
            syncDateButtonDisplay(els.editDateDisplay, iso);
          }
        } else {
          els.weekSelect.value = String(w);
          syncWeekDisplay(w);
        }
        sound.playPaperRustle(0.09, 0.025);
        window.AndroidBridge?.hapticLight?.();
        closeWeekPicker();
      });
      els.customWeekList.appendChild(btn);
    }

    els.customWeekModal.classList.remove("hidden");
    window.AndroidBridge?.hapticLight?.();
    requestAnimationFrame(() => {
      const activeEl = els.customWeekList.querySelector(`.wp-item[data-week="${activeWeek}"]`);
      if (activeEl) activeEl.scrollIntoView({ block: "center" });
    });
  }

  function closeWeekPicker() {
    if (els.customWeekModal) els.customWeekModal.classList.add("hidden");
  }

  // ---------------- Toast ----------------
  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.remove("visible");
    }, 2600);
  }

  // ---------------- UI Sync ----------------
  function applySettingsUI() {
    els.ownerNameText.textContent = settings.ownerName;
    els.settingsOwnerInput.value = settings.ownerName;
    if (jarScene && typeof jarScene.setTagText === "function") {
      jarScene.setTagText(settings.tagText || "2027 MEMORIES");
    }
    window.GlimpseFeatures?.onTagSynced?.();
    sound.setEnabled(settings.soundEnabled);
    els.soundToggle.setAttribute("aria-pressed", String(settings.soundEnabled));
    els.soundOnIcon.classList.toggle("hidden", !settings.soundEnabled);
    els.soundOffIcon.classList.toggle("hidden", settings.soundEnabled);
  }

  function updateStatusUI() {
    const count = memories.length;
    const filledWeeks = new Set(memories.map((m) => m.week)).size;
    const photoCount = memories.filter((m) => Boolean(m.imageDataUrl)).length;

    els.footerProgress.textContent = `${filledWeeks} / 52 weeks filled`;
    els.drawerStats.textContent = `${count} ${count === 1 ? "memory" : "memories"} · ${photoCount} ${photoCount === 1 ? "photo" : "photos"}`;
    els.randomMemoryBtn.disabled = count === 0;
  }

  // ---------------- Progressive 360° Scenes & Unlockable Cats ----------------
  const BG_SEEN_KEY = "glimpse_seen_bgs_v1";
  const LOCK_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>`;
  const unlockQueue = [];
  let activeUnlockEntry = null;
  const catThumbCache = new Map();
  let pickersBuilt = false;

  function getCatVariants() { return window.MemoryJar?.CAT_VARIANTS || []; }
  function getBgVariants() { return window.MemoryJar?.BG_VARIANTS || []; }
  function isCatUnlocked(v, count = memories.length) { return count >= (Number(v?.unlockAt) || 1); }
  function isBgUnlocked(bg, count = memories.length, week = getDefaultWeekForToday()) {
    return count >= (Number(bg?.unlockNotes) || 0) || week >= (Number(bg?.unlockWeek) || 1);
  }
  function loadSeenBgs() {
    try {
      const raw = localStorage.getItem(BG_SEEN_KEY);
      if (raw === null) return null;
      return new Set(JSON.parse(raw));
    } catch {
      return new Set(["studio"]);
    }
  }
  function saveSeenBgs(set) {
    try { localStorage.setItem(BG_SEEN_KEY, JSON.stringify([...set])); } catch {}
  }
  function getCatThumbDataUrl(catId) {
    if (catThumbCache.has(catId)) return catThumbCache.get(catId);
    const render = window.MemoryJar?.renderCatPortrait;
    if (!render) return "";
    const cv = document.createElement("canvas");
    cv.width = 96;
    cv.height = 96;
    render(cv, catId);
    const url = cv.toDataURL("image/png");
    catThumbCache.set(catId, url);
    return url;
  }

  function showNextUnlockModal() {
    if (activeUnlockEntry || !unlockQueue.length || !els.unlockModal) return;
    const entry = unlockQueue.shift();
    activeUnlockEntry = entry;
    els.unlockMedia.innerHTML = "";
    if (entry.kind === "cat") {
      const img = document.createElement("img");
      img.className = "unlock-cat-img";
      img.src = getCatThumbDataUrl(entry.item.id);
      img.alt = `${entry.item.label} cat`;
      els.unlockMedia.appendChild(img);
      els.unlockEyebrow.textContent = entry.isFirst ? "First companion" : "New companion";
      els.unlockTitle.textContent = `${entry.item.label} joined!`;
      els.unlockBody.textContent = entry.isFirst
        ? "A tiny friend appeared beside your jar for your very first memory."
        : "Switch companions anytime inside Jar settings.";
      els.unlockApplyBtn.textContent = entry.isFirst ? "Say hi!" : "Meet them";
      els.unlockLaterBtn.classList.toggle("hidden", Boolean(entry.isFirst));
    } else {
      const img = document.createElement("img");
      img.className = "unlock-bg-img";
      img.src = entry.item.thumb || entry.item.file || "";
      img.alt = entry.item.label;
      els.unlockMedia.appendChild(img);
      els.unlockEyebrow.textContent = "New 360° scene";
      els.unlockTitle.textContent = `${entry.item.label} unlocked!`;
      els.unlockBody.textContent = "Drag around your jar to look 360° through this calm new view.";
      els.unlockApplyBtn.textContent = "Use scene";
      els.unlockLaterBtn.classList.remove("hidden");
    }
    els.unlockModal.classList.remove("hidden");
    sound.playGlassClink?.(entry.kind === "cat" ? 760 : 620, 0.045);
    window.AndroidBridge?.hapticLight?.();
  }

  function closeUnlockModal(applyChoice = false) {
    const entry = activeUnlockEntry;
    activeUnlockEntry = null;
    if (els.unlockModal) els.unlockModal.classList.add("hidden");
    if (entry && applyChoice) {
      if (entry.kind === "cat") {
        settings = saveSettings({ catType: entry.item.id });
        jarScene.setCatType(entry.item.id);
        jarScene.petCat?.();
        sound.playCatMeow?.();
      } else {
        settings = saveSettings({ bgTheme: entry.item.id });
        jarScene.setBackground(entry.item.id);
        showToast(`${entry.item.label} scene active.`);
      }
      syncWorldAndCatPickerUI();
    }
    if (unlockQueue.length) {
      setTimeout(showNextUnlockModal, 220);
    }
  }

  function buildWorldAndCatPickers() {
    if (pickersBuilt) return;
    pickersBuilt = true;
    const bgs = getBgVariants();
    if (els.bgPickerGrid) {
      els.bgPickerGrid.innerHTML = "";
      bgs.forEach((bg) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "scene-chip";
        btn.dataset.bg = bg.id;
        btn.setAttribute("role", "radio");
        btn.innerHTML = `
          <span class="scene-chip-media">
            ${bg.thumb ? `<img src="${bg.thumb}" alt="${bg.label}" loading="lazy" />` : ""}
            <span class="scene-chip-lock hidden">${LOCK_ICON_SVG}</span>
          </span>
          <span class="scene-chip-name">${bg.label}</span>
          <span class="scene-chip-req">${bg.unlockNotes === 0 ? "Default" : `${bg.unlockNotes}n · Wk ${bg.unlockWeek}`}</span>
        `;
        btn.addEventListener("click", () => {
          if (!isBgUnlocked(bg)) {
            btn.classList.remove("shake-locked");
            void btn.offsetWidth;
            btn.classList.add("shake-locked");
            window.AndroidBridge?.hapticLight?.();
            showToast(`Add ${bg.unlockNotes} notes or reach Week ${bg.unlockWeek} for ${bg.label}.`);
            return;
          }
          settings = saveSettings({ bgTheme: bg.id });
          jarScene.setBackground(bg.id);
          syncWorldAndCatPickerUI();
          sound.playPaperRustle(0.08, 0.024);
          showToast(`${bg.label} scene active.`);
        });
        els.bgPickerGrid.appendChild(btn);
      });
    }

    const cats = getCatVariants();
    if (els.catPickerGrid) {
      els.catPickerGrid.innerHTML = "";
      cats.forEach((v) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cat-chip";
        btn.dataset.cat = v.id;
        btn.setAttribute("role", "radio");
        const thumbUrl = getCatThumbDataUrl(v.id);
        btn.innerHTML = `
          <span class="cat-chip-avatar">
            ${thumbUrl ? `<img src="${thumbUrl}" alt="${v.label}" />` : ""}
            <span class="cat-chip-lock hidden">${LOCK_ICON_SVG}</span>
          </span>
          <span class="cat-chip-name">${v.label}</span>
          <span class="cat-chip-req">${v.unlockAt} ${v.unlockAt === 1 ? "note" : "notes"}</span>
        `;
        btn.addEventListener("click", () => {
          if (!isCatUnlocked(v)) {
            const need = Math.max(1, v.unlockAt - memories.length);
            btn.classList.remove("shake-locked");
            void btn.offsetWidth;
            btn.classList.add("shake-locked");
            window.AndroidBridge?.hapticLight?.();
            showToast(`Add ${need} more ${need === 1 ? "note" : "notes"} to unlock ${v.label}.`);
            return;
          }
          settings = saveSettings({ catType: v.id });
          jarScene.setCatType(v.id);
          syncWorldAndCatPickerUI();
          sound.playCatMeow?.();
          window.AndroidBridge?.hapticLight?.();
          showToast(`${v.label} joined your jar.`);
        });
        els.catPickerGrid.appendChild(btn);
      });
    }
    syncWorldAndCatPickerUI();
  }

  function syncWorldAndCatPickerUI() {
    const count = memories.length;
    const week = getDefaultWeekForToday();
    const bgs = getBgVariants();
    const bgUnlockedCount = bgs.filter((b) => isBgUnlocked(b, count, week)).length;
    if (els.bgUnlockProgress) els.bgUnlockProgress.textContent = `${bgUnlockedCount} / ${bgs.length}`;
    if (els.bgPickerGrid) {
      const activeBg = settings.bgTheme || "studio";
      els.bgPickerGrid.querySelectorAll(".scene-chip").forEach((btn) => {
        const bg = bgs.find((b) => b.id === btn.dataset.bg);
        if (!bg) return;
        const ok = isBgUnlocked(bg, count, week);
        const on = ok && bg.id === activeBg;
        btn.classList.toggle("active", on);
        btn.classList.toggle("locked", !ok);
        btn.setAttribute("aria-checked", String(on));
        btn.querySelector(".scene-chip-lock")?.classList.toggle("hidden", ok);
      });
    }

    const cats = getCatVariants();
    const catUnlockedCount = cats.filter((v) => isCatUnlocked(v, count)).length;
    if (els.catUnlockProgress) els.catUnlockProgress.textContent = `${catUnlockedCount} / ${cats.length}`;
    if (els.catPickerGrid) {
      const activeCat = settings.catType || "black";
      els.catPickerGrid.querySelectorAll(".cat-chip").forEach((btn) => {
        const v = cats.find((c) => c.id === btn.dataset.cat);
        if (!v) return;
        const ok = isCatUnlocked(v, count);
        const on = ok && v.id === activeCat;
        btn.classList.toggle("active", on);
        btn.classList.toggle("locked", !ok);
        btn.setAttribute("aria-checked", String(on));
        btn.querySelector(".cat-chip-lock")?.classList.toggle("hidden", ok);
      });
    }
  }

  function syncWorldAndCatUnlocks({ prevCount = null, silent = false } = {}) {
    const count = memories.length;
    const week = getDefaultWeekForToday();
    const cats = getCatVariants();
    const unlockedCats = cats.filter((v) => isCatUnlocked(v, count));
    const hasAnyCat = unlockedCats.length > 0;

    // 0 notes = NO cat; first note pops Midnight onto the tray!
    jarScene.setCatVisible(hasAnyCat, !silent && prevCount === 0 && count > 0);
    const curCat = settings.catType || "black";
    if (hasAnyCat) {
      const valid = unlockedCats.some((v) => v.id === curCat) ? curCat : unlockedCats[unlockedCats.length - 1].id;
      if (valid !== curCat) settings = saveSettings({ catType: valid });
      jarScene.setCatType(valid);
    } else if (curCat !== "black") {
      settings = saveSettings({ catType: "black" });
      jarScene.setCatType("black");
    }

    // Background validation & 360° panoramic rendering
    const bgs = getBgVariants();
    const curBg = settings.bgTheme || "studio";
    const bgObj = bgs.find((b) => b.id === curBg);
    const validBg = (bgObj && isBgUnlocked(bgObj, count, week)) ? bgObj.id : "studio";
    if (validBg !== curBg) settings = saveSettings({ bgTheme: validBg });
    jarScene.setBackground(validBg);

    syncWorldAndCatPickerUI();

    // Track seen unlocked scenes so both note-based and date/week-based unlocks celebrate ONCE
    let seenBgs = loadSeenBgs();
    const firstSeed = seenBgs === null;
    if (firstSeed) {
      seenBgs = new Set(bgs.filter((b) => isBgUnlocked(b, count, week)).map((b) => b.id));
      saveSeenBgs(seenBgs);
    } else {
      const newlyUnlockedBgs = bgs.filter((b) => b.unlockNotes > 0 && isBgUnlocked(b, count, week) && !seenBgs.has(b.id));
      if (newlyUnlockedBgs.length > 0) {
        newlyUnlockedBgs.forEach((b) => seenBgs.add(b.id));
        saveSeenBgs(seenBgs);
        if (!silent) {
          newlyUnlockedBgs.forEach((b) => unlockQueue.push({ kind: "bg", item: b }));
        }
      }
    }

    // Celebrate newly unlocked cat breeds
    if (!silent && prevCount !== null && count > prevCount) {
      const newCats = cats.filter((v) => prevCount < v.unlockAt && count >= v.unlockAt);
      newCats.forEach((v) => unlockQueue.unshift({ kind: "cat", item: v, isFirst: v.unlockAt === 1 && prevCount === 0 }));
    }

    if (unlockQueue.length && !activeUnlockEntry) {
      setTimeout(showNextUnlockModal, 360);
    }
  }

  // ---------------- Photo Upload Helpers ----------------
  async function handleComposerPhoto(file) {
    if (!file || !file.type.startsWith("image/")) {
      showToast("Please choose a valid image file.");
      return;
    }
    try {
      const dataUrl = await compressImageFile(file, 1200, 0.84);
      attachedImageUrl = dataUrl;
      attachedImageName = file.name || "Photo attached";
      els.photoPreviewImg.src = dataUrl;
      els.photoFilename.textContent = attachedImageName;
      els.photoAttachment.classList.remove("hidden");
      els.addPhotoLabel.textContent = "Change photo";
      sound.playPaperRustle(0.11, 0.03);
    } catch {
      showToast("Could not load that image. Try a JPG or PNG.");
    }
  }

  function clearComposerPhoto() {
    attachedImageUrl = null;
    attachedImageName = "";
    els.photoInput.value = "";
    els.photoPreviewImg.src = "";
    els.photoAttachment.classList.add("hidden");
    els.addPhotoLabel.textContent = "Add photo";
  }

  // ---------------- Blurred Note Composer Modal ----------------
  let composerCloseTimer = null;

  function openComposer(weekNum = null) {
    if (isAnimatingDrop) return;
    if (pendingShakeRevealTimer) {
      clearTimeout(pendingShakeRevealTimer);
      pendingShakeRevealTimer = null;
    }
    if (composerCloseTimer) {
      clearTimeout(composerCloseTimer);
      composerCloseTimer = null;
    }
    if (weekNum) {
      els.weekSelect.value = String(weekNum);
      const { start, end } = getWeekBounds(weekNum);
      const today2027 = getClampedToday2027();
      els.noteDate.value = toISODate(today2027 >= start && today2027 <= end ? today2027 : start);
      syncWeekDisplay(weekNum);
    } else {
      syncComposerToToday(false);
    }
    if (els.composerModal) {
      els.composerModal.classList.remove("closing", "hidden");
      document.body.style.overflow = "hidden";
      window.AndroidBridge?.hapticLight?.();
      sound.playPaperRustle(0.11, 0.03);
      requestAnimationFrame(() => {
        window.MemoryJar?.resetComposerHeight?.();
      });
    }
  }

  function closeComposer(immediate = false) {
    closeWeekDropdown();
    if (!els.composerModal || els.composerModal.classList.contains("hidden")) return;
    if (document.activeElement && els.composerModal.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    if (immediate) {
      els.composerModal.classList.remove("closing");
      els.composerModal.classList.add("hidden");
      if (els.jarDrawer.classList.contains("hidden") && els.readerModal.classList.contains("hidden") && els.settingsModal.classList.contains("hidden")) {
        document.body.style.overflow = "";
      }
      return;
    }
    els.composerModal.classList.add("closing");
    composerCloseTimer = setTimeout(() => {
      els.composerModal.classList.remove("closing");
      els.composerModal.classList.add("hidden");
      composerCloseTimer = null;
      if (els.jarDrawer.classList.contains("hidden") && els.readerModal.classList.contains("hidden") && els.settingsModal.classList.contains("hidden")) {
        document.body.style.overflow = "";
      }
    }, 220);
  }

  // ---------------- Cinematic Fold-to-Envelope & Toss Into Jar Animation ----------------
  function spawnCurveSpark(x, y, size = 7) {
    const dot = document.createElement("div");
    dot.className = "toss-spark";
    dot.style.width = `${size}px`;
    dot.style.height = `${size}px`;
    dot.style.left = `${x - size / 2}px`;
    dot.style.top = `${y - size / 2}px`;
    els.flightLayer.appendChild(dot);
    const anim = dot.animate(
      [
        { transform: "scale(0.35)", opacity: 0 },
        { transform: "scale(1.12)", opacity: 0.88, offset: 0.3 },
        { transform: "scale(0.18) translateY(10px)", opacity: 0 },
      ],
      { duration: 360, easing: "ease-out", fill: "forwards" }
    );
    anim.finished.then(() => dot.remove()).catch(() => dot.remove());
  }

  async function animateNoteIntoJar(memory, cardRect) {
    // 1. Dismiss keyboard & fade out the blurred modal backdrop so the big jar pops into focus
    if (document.activeElement && els.composerModal?.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    closeComposer(false);

    const fillHex = PAPER_HEX[resolveNoteTone(memory)] || PAPER_HEX.blush;
    const cardH = Math.min(cardRect.height, 270);
    const startX = cardRect.left + cardRect.width / 2;
    const startY = cardRect.top + cardH / 2;

    // 2. Build the physical pastel note card clone for Stage 1 (folding inward)
    const fly = document.createElement("div");
    fly.className = "thrown-note-card";
    fly.style.left = `${cardRect.left}px`;
    fly.style.top = `${cardRect.top}px`;
    fly.style.width = `${cardRect.width}px`;
    fly.style.height = `${cardH}px`;
    fly.style.background = fillHex;

    const tape = document.createElement("div");
    tape.className = "thrown-note-tape";
    fly.appendChild(tape);

    const crease = document.createElement("div");
    crease.className = "thrown-note-crease";
    fly.appendChild(crease);

    const weekSpan = document.createElement("span");
    weekSpan.className = "thrown-note-week";
    weekSpan.textContent = `Week ${memory.week}`;
    fly.appendChild(weekSpan);

    const titleSpan = document.createElement("span");
    titleSpan.className = "thrown-note-title";
    titleSpan.textContent = memory.title || (memory.text ? memory.text.slice(0, 32) : `Week ${memory.week}`);
    fly.appendChild(titleSpan);

    if (memory.imageDataUrl) {
      const thumb = document.createElement("img");
      thumb.className = "thrown-note-thumb";
      thumb.src = memory.imageDataUrl;
      fly.appendChild(thumb);
    }

    els.flightLayer.appendChild(fly);

    // 3. Swing the big porcelain lid open immediately to catch the tossed envelope!
    jarScene.setDropping(true);
    sound.playLidOpen();
    sound.playPaperRustle(0.24, 0.06);
    window.AndroidBridge?.hapticLight?.();

    // Stage 1: Crisp paper-fold squeeze + slight pull-back anticipation
    const foldAnim = fly.animate(
      [
        { transform: "translate3d(0px, 0px, 0px) scale(1, 1) rotate(0deg)", opacity: 1, borderRadius: "14px" },
        { transform: "translate3d(0px, 14px, 0px) scale(0.56, 0.38) rotate(-7deg)", opacity: 0.96, borderRadius: "10px" },
      ],
      { duration: 220, easing: "cubic-bezier(0.32, 0, 0.55, 1)", fill: "forwards" }
    );
    await foldAnim.finished;

    // Re-measure jar mouth after backdrop fade/IME dismissal starts settling
    jarScene.handleResize?.();
    jarScene.render?.();
    const mouth = jarScene.getMouthScreenPoint();

    // 4. Cross-fade smoothly into a razor-sharp inline SVG folded pastel envelope
    const clipLayer = document.createElement("div");
    clipLayer.className = "toss-mouth-clip";
    clipLayer.style.height = "100vh";
    clipLayer.style.overflow = "visible";

    const envW = 184;
    const envH = 120;
    const svgNS = "http://www.w3.org/2000/svg";
    const envSvg = document.createElementNS(svgNS, "svg");
    envSvg.setAttribute("viewBox", "0 0 220 140");
    envSvg.setAttribute("class", "toss-env-svg");
    envSvg.style.left = `${-envW / 2}px`;
    envSvg.style.top = `${-envH / 2}px`;
    envSvg.style.transform = `translate3d(${startX}px, ${startY + 14}px, 0) scale(0.92) rotate(-7deg)`;
    envSvg.innerHTML = `
      <rect x="4" y="4" width="212" height="132" rx="11" fill="${fillHex}" stroke="#1e1e1c" stroke-width="2.6" />
      <path d="M10 130 L78 72" stroke="rgba(30,30,28,0.16)" stroke-width="1.6" stroke-linecap="round" />
      <path d="M210 130 L142 72" stroke="rgba(30,30,28,0.16)" stroke-width="1.6" stroke-linecap="round" />
      <path d="M8 9 L110 82 L212 9" fill="rgba(255,255,255,0.34)" stroke="#1e1e1c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx="110" cy="82" r="16" fill="#ffffff" stroke="#1e1e1c" stroke-width="2.2" />
      <text x="110" y="86.5" text-anchor="middle" font-family="Newsreader, Georgia, serif" font-style="italic" font-size="13" fill="#1e1e1c">27</text>
      <text x="110" y="121" text-anchor="middle" font-family="Newsreader, Georgia, serif" font-style="italic" font-size="13.5" fill="rgba(30,30,28,0.72)">Week ${memory.week}</text>
    `;

    clipLayer.appendChild(envSvg);
    els.flightLayer.appendChild(clipLayer);
    fly.remove();

    // Stage 2: Smooth quadratic Bézier parabolic toss over the open porcelain lid into the jar mouth
    const p0x = startX;
    const p0y = startY + 14;
    const p2x = mouth.x;
    const p2y = mouth.y + 34;
    const cpx = p0x * 0.38 + p2x * 0.62 + 34;
    const cpy = Math.max(54, Math.min(p0y, mouth.y) - 210);
    const flightMs = 700;
    let lastSparkAt = 0;
    let clipArmed = false;

    await new Promise((resolve) => {
      const t0 = performance.now();
      const step = (now) => {
        const raw = Math.min(1, (now - t0) / flightMs);
        // Gentle slow-out hang near apex, crisp acceleration plunging into the jar mouth
        const t = raw < 0.5
          ? 2 * raw * raw
          : 1 - Math.pow(-2 * raw + 2, 2) / 2;
        const mt = 1 - t;
        const x = mt * mt * p0x + 2 * mt * t * cpx + t * t * p2x;
        const y = mt * mt * p0y + 2 * mt * t * cpy + t * t * p2y;

        // Arm horizontal rim clip only once the envelope is above the mouth heading down inside!
        if (!clipArmed && raw > 0.58 && y < mouth.y - 4) {
          clipArmed = true;
          clipLayer.style.height = `${mouth.y + 12}px`;
          clipLayer.style.overflow = "hidden";
        }

        const scale = raw < 0.35
          ? 0.94 - raw * 0.32
          : 0.828 - ((raw - 0.35) / 0.65) * 0.56;
        const rot = -7 + Math.sin(raw * Math.PI * 1.6) * 24 + raw * 6;
        const stretchX = 1 - Math.max(0, raw - 0.68) * 0.35;
        const stretchY = 1 + Math.max(0, raw - 0.68) * 0.32;
        const alpha = raw > 0.88 ? (1 - raw) / 0.12 : 1;

        envSvg.style.opacity = String(Math.max(0, Math.min(1, alpha)));
        envSvg.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${(scale * stretchX).toFixed(3)}, ${(scale * stretchY).toFixed(3)}) rotate(${rot.toFixed(1)}deg)`;

        if (raw > 0.08 && raw < 0.82 && now - lastSparkAt > 95) {
          lastSparkAt = now;
          spawnCurveSpark(x + (Math.random() - 0.5) * 14, y + (Math.random() - 0.5) * 10, 6 + Math.random() * 4);
        }

        if (raw < 1) {
          requestAnimationFrame(step);
        } else {
          resolve();
        }
      };
      requestAnimationFrame(step);
    });

    clipLayer.remove();

    // 5. Seamless handoff into the real 3D physics slip inside the glass jar!
    jarScene.dropMemory(memory);
    sound.playDropSettle();
    window.AndroidBridge?.hapticMedium?.();

    // 6. Close the porcelain lid gently once the note lands
    setTimeout(() => {
      jarScene.setDropping(false);
      sound.playLidClose();
    }, 620);
  }

  async function handlePutInJar() {
    if (isAnimatingDrop) return;
    const title = els.noteTitle.value.trim();
    const text = els.noteText.value.trim();
    const extras = window.GlimpseFeatures?.getComposerExtras?.() || { mood: "", audioDataUrl: null, audioDuration: 0 };

    if (!text && !attachedImageUrl && !extras.audioDataUrl) {
      els.noteCard.classList.remove("shake-gentle");
      void els.noteCard.offsetWidth;
      els.noteCard.classList.add("shake-gentle");
      els.noteText.focus();
      showToast("Write a short memory, attach a photo, or record a voice note first.");
      return;
    }

    const week = Number(els.weekSelect.value) || getDefaultWeekForToday();
    const date = els.noteDate.value || toISODate(getWeekBounds(week).start);
    const now = Date.now();
    const memory = {
      id: `mem-${now}-${Math.random().toString(36).slice(2, 8)}`,
      week,
      date,
      title,
      text,
      paperTone: selectedTone,
      foldStyle: FOLD_STYLES[Math.floor(Math.random() * FOLD_STYLES.length)],
      imageDataUrl: attachedImageUrl,
      mood: extras.mood || "",
      sealed: Boolean(extras.sealed),
      audioDataUrl: extras.audioDataUrl || null,
      audioDuration: extras.audioDataUrl ? (extras.audioDuration || 0) : 0,
      createdAt: now,
      updatedAt: now,
      seed: Math.floor(Math.random() * 100000),
    };

    isAnimatingDrop = true;
    els.putInJarBtn.disabled = true;
    const cardRect = els.noteCard.getBoundingClientRect();

    try {
      const prevCount = memories.length;
      const saved = await putMemory(memory);
      memories.push(saved);
      memories.sort((a, b) => (a.week - b.week) || (a.createdAt - b.createdAt));

      // Clear composer gracefully as the flying card leaves
      els.noteTitle.value = "";
      els.noteText.value = "";
      els.charCounter.textContent = "0 / 1200";
      clearComposerPhoto();
      window.GlimpseFeatures?.resetComposerExtras?.();
      syncComposerToToday(true);
      window.MemoryJar?.resetComposerHeight?.();

      await animateNoteIntoJar(saved, cardRect);
      updateStatusUI();
      syncWorldAndCatUnlocks({ prevCount, silent: false });
      showToast(`Week ${week} tossed into your jar.`);
    } catch {
      showToast("Couldn't save your note. Please try again.");
    } finally {
      isAnimatingDrop = false;
      els.putInJarBtn.disabled = false;
    }
  }

  // ---------------- Opened Jar Drawer ----------------
  function getFilteredMemories() {
    const q = searchQuery.trim().toLowerCase();
    return memories.filter((m) => {
      if (currentFilter === "photos" && (!m.imageDataUrl || window.GlimpseFeatures?.isNoteSealed?.(m))) return false;
      if (!q) return true;
      if (window.GlimpseFeatures?.isNoteSealed?.(m)) return false;
      return (
        (m.title || "").toLowerCase().includes(q) ||
        (m.text || "").toLowerCase().includes(q) ||
        `week ${m.week}`.includes(q) ||
        formatLongDate(m.date).toLowerCase().includes(q)
      );
    });
  }

  // ---------------- Pinterest-style Natural-Size Masonry ----------------
  const imgAspectCache = new Map();
  let masonryRelayoutTimer = null;

  function getImgCacheKey(mem) {
    if (!mem?.imageDataUrl) return "";
    return `${mem.id || ""}:${mem.imageDataUrl.length}:${mem.imageDataUrl.slice(-18)}`;
  }

  function scheduleMasonryRebalance() {
    clearTimeout(masonryRelayoutTimer);
    masonryRelayoutTimer = setTimeout(() => {
      if (!els.jarDrawer.classList.contains("hidden") && currentView === "grid") {
        renderMasonryPins(getFilteredMemories());
      }
    }, 70);
  }

  function estimatePinHeight(mem, colWidth) {
    const hasPhoto = Boolean(mem.imageDataUrl);
    const hasTitle = Boolean((mem.title || "").trim());
    const text = (mem.text || "").trim();
    const hasText = Boolean(text);
    let h = 18; // vertical rhythm leaving clear room for top bronze paperclip
    if (hasPhoto) {
      const innerW = Math.max(90, colWidth - 16);
      const ratio = imgAspectCache.get(getImgCacheKey(mem)) || 0.95;
      const clamped = Math.min(2.2, Math.max(0.45, ratio));
      h += innerW * clamped + 8;
      if (hasTitle || hasText) {
        h += 22;
        if (hasTitle) h += Math.min(2, Math.ceil(mem.title.length / 18)) * 18;
        else h += 18; // single-line fallback heading for untitled photo notes
        h += 16;
      } else {
        h += 8;
      }
    } else {
      h += 42; // compact header
      if (hasTitle) {
        h += Math.min(2, Math.ceil(mem.title.length / 16)) * 22 + 22;
      } else {
        h += Math.min(2, Math.max(1, Math.ceil(text.length / 18))) * 22 + 22;
      }
    }
    return h;
  }

  function renderMasonryPins(filtered) {
    els.notesGrid.innerHTML = "";
    const gridWidth = els.notesGrid.clientWidth || Math.max(268, window.innerWidth - 58);
    const colCount = window.innerWidth >= 820 ? 3 : 2;
    const gap = 14;
    const colWidth = Math.max(106, (gridWidth - gap * (colCount - 1)) / colCount);

    const cols = [];
    const colHeights = [];
    for (let c = 0; c < colCount; c++) {
      const col = document.createElement("div");
      col.className = "masonry-col";
      els.notesGrid.appendChild(col);
      cols.push(col);
      colHeights.push(0);
    }

    filtered.forEach((mem, idx) => {
      const card = document.createElement("button");
      card.type = "button";
      const hasPhoto = Boolean(mem.imageDataUrl);
      const title = (mem.title || "").trim();
      const hasTitle = Boolean(title);
      const text = (mem.text || "").trim();
      const hasText = Boolean(text);
      const isShortNote = !hasPhoto && !hasTitle && text.length <= 48;
      const isPhotoOnly = hasPhoto && !hasTitle && !hasText;

      card.className = `slip-card pin-card${hasPhoto ? " has-photo" : " text-only"}${isPhotoOnly ? " photo-only" : ""}${isShortNote ? " short-note" : ""}`;
      card.dataset.tone = resolveNoteTone(mem);

      const shortDate = formatShortDate(new Date(mem.date + "T00:00:00"));

      // Unified antique bronze paperclip on every handmade deckle note card (photo & text!)
      const clip = document.createElement("span");
      clip.className = "pin-paperclip";
      clip.setAttribute("aria-hidden", "true");
      card.appendChild(clip);

      const isSealedCard = Boolean(window.GlimpseFeatures?.isNoteSealed?.(mem));
      if (isSealedCard) {
        card.className = "slip-card pin-card sealed-pin-card";
        card.dataset.tone = "alabaster";
        const meta = document.createElement("div");
        meta.className = "slip-meta";
        meta.innerHTML = `<span class="slip-week">Week ${mem.week}</span><span class="pin-meta-date">${shortDate}</span>`;
        card.appendChild(meta);
        const lockBody = document.createElement("div");
        lockBody.className = "sealed-pin-body";
        lockBody.innerHTML = `<div class="sealed-pin-wax" aria-hidden="true">27</div><span class="sealed-pin-label">Sealed until<br/>Dec 31, 2027</span>`;
        card.appendChild(lockBody);
        card.addEventListener("click", () => {
          window.GlimpseFeatures.openNoteSealModal(mem, async () => {
            const unsealed = await putMemory({ ...mem, sealed: false, updatedAt: Date.now() });
            const idxM = memories.findIndex((x) => x.id === unsealed.id);
            if (idxM >= 0) memories[idxM] = unsealed;
            renderDrawer();
            openReader([unsealed], 0);
          });
        });
        // Pick shortest column just like regular cards
        let best = 0;
        for (let c = 1; c < colCount; c++) {
          if (colHeights[c] < colHeights[best]) best = c;
        }
        cols[best].appendChild(card);
        colHeights[best] += 136;
        return;
      }

      if (hasPhoto) {
        const photoWrap = document.createElement("div");
        photoWrap.className = "slip-photo";

        const badge = document.createElement("span");
        badge.className = "pin-photo-badge";
        const pMood = window.GlimpseFeatures?.getMoodEmoji?.(mem.mood) || "";
        const pVoice = mem.audioDataUrl ? " · 🎙" : "";
        badge.textContent = (isPhotoOnly ? `W${mem.week} · ${shortDate}` : `W${mem.week}`) + (pMood ? ` ${pMood}` : "") + pVoice;
        photoWrap.appendChild(badge);

        const img = document.createElement("img");
        img.src = mem.imageDataUrl;
        img.alt = title || `Week ${mem.week} photo`;
        img.decoding = "async";
        const key = getImgCacheKey(mem);
        const cachedRatio = imgAspectCache.get(key);
        if (cachedRatio) {
          img.style.aspectRatio = `1 / ${cachedRatio.toFixed(4)}`;
        }
        img.addEventListener("load", () => {
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            const ratio = img.naturalHeight / img.naturalWidth;
            const prev = imgAspectCache.get(key);
            imgAspectCache.set(key, ratio);
            if (!prev || Math.abs(prev - ratio) > 0.04) {
              img.style.aspectRatio = `1 / ${ratio.toFixed(4)}`;
              scheduleMasonryRebalance();
            }
          }
        }, { once: true });
        photoWrap.appendChild(img);
        card.appendChild(photoWrap);

        // Show heading only on the grid card — full note text opens inside the Reader!
        if (hasTitle || hasText) {
          const body = document.createElement("div");
          body.className = "pin-body";
          const h = document.createElement("h3");
          h.className = "slip-title pin-heading-only";
          h.textContent = hasTitle ? title : text;
          body.appendChild(h);
          const dateEl = document.createElement("span");
          dateEl.className = "pin-date";
          dateEl.textContent = shortDate;
          body.appendChild(dateEl);
          card.appendChild(body);
        }
      } else {
        const meta = document.createElement("div");
        meta.className = "slip-meta";
        const tMood = window.GlimpseFeatures?.getMoodEmoji?.(mem.mood) || "";
        const tVoice = mem.audioDataUrl ? " 🎙" : "";
        meta.innerHTML = `<span class="slip-week">Week ${mem.week}${tMood ? ` ${tMood}` : ""}${tVoice}</span><span class="pin-meta-date">${shortDate}</span>`;
        card.appendChild(meta);

        // Show heading only (or compact fallback label for untitled notes); full text opens on tap!
        const body = document.createElement("div");
        body.className = "pin-body";
        const h = document.createElement("h3");
        h.className = hasTitle ? "slip-title pin-heading-only" : "slip-title pin-untitled-fallback";
        h.textContent = hasTitle ? title : (text || (mem.audioDataUrl ? "Voice memory" : ""));
        body.appendChild(h);
        card.appendChild(body);
      }

      card.addEventListener("click", () => {
        openReader(filtered, idx);
      });

      // Place into the currently shortest column for balanced Pinterest masonry
      let targetIdx = 0;
      for (let c = 1; c < colHeights.length; c++) {
        if (colHeights[c] < colHeights[targetIdx]) targetIdx = c;
      }
      cols[targetIdx].appendChild(card);
      colHeights[targetIdx] += estimatePinHeight(mem, colWidth);
    });
  }

  function renderDrawer() {
    const filtered = getFilteredMemories();
    els.drawerTitle.textContent = `${settings.ownerName}`;

    // Render subtle 52-week progress ribbon colored by each week's first note
    const ribbon = document.getElementById("year-ribbon");
    if (ribbon) {
      ribbon.innerHTML = "";
      for (let w = 1; w <= 52; w++) {
        const match = memories.find((m) => m.week === w);
        const dot = document.createElement("span");
        dot.className = `year-ribbon-dot${match ? " filled" : ""}`;
        if (match) {
          dot.style.background = PAPER_HEX[resolveNoteTone(match)] || "#262a2c";
          dot.style.border = "1px solid rgba(38,42,44,0.45)";
          dot.style.opacity = "1";
          dot.title = `Week ${w}`;
        }
        ribbon.appendChild(dot);
      }
    }

    const toolbar = document.querySelector(".drawer-toolbar");
    if (toolbar) toolbar.classList.toggle("weeks-mode", currentView === "weeks");
    if (els.drawerSearchToggle) {
      els.drawerSearchToggle.classList.toggle("hidden", currentView === "weeks");
    }
    if (currentView === "weeks" && els.drawerSearchBar) {
      els.drawerSearchBar.classList.add("hidden");
      els.drawerSearchToggle?.setAttribute("aria-expanded", "false");
    }

    if (currentView === "weeks") {
      els.notesGrid.classList.add("hidden");
      els.drawerEmpty.classList.add("hidden");
      els.weeksMap.classList.remove("hidden");
      renderWeeksMap(filtered);
      return;
    }

    stopCalendarSlides();
    els.weeksMap.classList.add("hidden");

    if (memories.length === 0) {
      els.notesGrid.classList.add("hidden");
      els.drawerEmpty.classList.remove("hidden");
      els.drawerEmpty.querySelector(".drawer-empty-title").textContent = "Your jar is quiet for now.";
      return;
    }

    if (filtered.length === 0) {
      els.notesGrid.innerHTML = "";
      els.notesGrid.classList.add("hidden");
      els.drawerEmpty.classList.remove("hidden");
      els.drawerEmpty.querySelector(".drawer-empty-title").textContent = "No matching memories found.";
      return;
    }

    els.drawerEmpty.classList.add("hidden");
    els.notesGrid.classList.remove("hidden");
    renderMasonryPins(filtered);
  }

  // ---------------- Animated 52-Week Memory Calendar ----------------
  function stopCalendarSlides() {
    if (calendarTickTimer) {
      clearInterval(calendarTickTimer);
      calendarTickTimer = null;
    }
    if (calendarObserver) {
      calendarObserver.disconnect();
      calendarObserver = null;
    }
    calendarControllers = [];
  }

  function startCalendarSlides() {
    if (calendarTickTimer) clearInterval(calendarTickTimer);
    if (calendarObserver) {
      calendarObserver.disconnect();
      calendarObserver = null;
    }
    if (calendarControllers.length === 0) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Only animate week cards currently scrolled into view inside #drawer-content!
    const drawerContent = document.getElementById("drawer-content");
    if (typeof IntersectionObserver !== "undefined" && drawerContent) {
      const ctrlByEl = new Map(calendarControllers.map((c) => [c.el, c]));
      calendarObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const c = ctrlByEl.get(entry.target);
            if (c) c.visible = entry.isIntersecting;
          }
        },
        { root: drawerContent, rootMargin: "40px 0px" }
      );
      for (const c of calendarControllers) {
        c.visible = false;
        calendarObserver.observe(c.el);
      }
    }

    calendarTickTimer = setInterval(() => {
      if (
        els.jarDrawer.classList.contains("hidden") ||
        currentView !== "weeks" ||
        !els.readerModal.classList.contains("hidden")
      ) {
        return;
      }
      const now = Date.now();
      let started = 0;
      for (const ctrl of calendarControllers) {
        if (!ctrl.visible || ctrl.paused || ctrl.count < 2) continue;
        if (now >= ctrl.nextAt) {
          ctrl.advance(1);
          ctrl.nextAt = now + ctrl.interval;
          started++;
          // Stagger smoothly so frame times stay locked at 60 FPS
          if (started >= 2) break;
        }
      }
    }, 520);
  }

  function renderWeeksMap(filteredList) {
    stopCalendarSlides();
    els.weeksMap.innerHTML = "";

    const isFiltering = Boolean(searchQuery.trim()) || currentFilter !== "all";
    const sourcePool = Array.isArray(filteredList) ? filteredList : memories;

    // Only show weeks reached so far (plus any week that already has memories added)
    const today = new Date();
    const start2027 = new Date(YEAR, 0, 1);
    const end2027 = new Date(YEAR, 11, 31, 23, 59, 59);
    const reachedWeek = today < start2027 ? 0 : today > end2027 ? 52 : getDefaultWeekForToday();
    const maxFilledWeek = memories.reduce((max, m) => Math.max(max, Number(m.week) || 0), 0);
    const visibleMaxWeek = Math.min(52, Math.max(reachedWeek, maxFilledWeek));

    if (visibleMaxWeek === 0) {
      els.weeksMap.classList.add("hidden");
      els.drawerEmpty.classList.remove("hidden");
      els.drawerEmpty.querySelector(".drawer-empty-title").textContent = "Your 2027 calendar starts soon.";
      return;
    }

    const months = [];

    for (let m = 0; m < 12; m++) {
      const monthName = new Date(YEAR, m, 1).toLocaleDateString("en-US", { month: "long" });
      months.push({ index: m, name: monthName, weeks: [] });
    }

    for (let w = 1; w <= visibleMaxWeek; w++) {
      const bounds = getWeekBounds(w);
      months[bounds.start.getMonth()].weeks.push({ week: w, ...bounds });
    }

    const now = Date.now();
    let multiIdx = 0;

    months.forEach((month) => {
      if (month.weeks.length === 0) return;

      const section = document.createElement("section");
      section.className = "calendar-month";

      let filledCount = 0;
      let photoCount = 0;

      const grid = document.createElement("div");
      grid.className = "month-grid";

      month.weeks.forEach(({ week: w, start, end }) => {
        const allForWeek = memories.filter((m) => m.week === w);
        const matchedForWeek = sourcePool.filter((m) => m.week === w);
        const displayItems = isFiltering ? matchedForWeek : allForWeek;

        // Photos slide first, followed by text-only notes in chronological order
        const ordered = [
          ...displayItems.filter((m) => Boolean(m.imageDataUrl)),
          ...displayItems.filter((m) => !m.imageDataUrl),
        ];

        const weekPhotos = ordered.filter((m) => Boolean(m.imageDataUrl)).length;
        if (allForWeek.length > 0) filledCount++;
        photoCount += weekPhotos;

        const tile = document.createElement("div");
        tile.setAttribute("role", "button");
        tile.tabIndex = 0;
        const rangeLabel = `${formatShortDate(start)} – ${formatShortDate(end)}`;

        if (ordered.length === 0) {
          tile.className = `week-tile${isFiltering && allForWeek.length > 0 ? " dimmed" : ""}`;
          tile.innerHTML = `
            <div class="week-tile-empty-body">
              <span class="week-tile-num">Week ${w}</span>
              <div>
                <div class="week-tile-range">${rangeLabel}</div>
                <div class="week-tile-status">${isFiltering && allForWeek.length > 0 ? "filtered out" : "+ add a memory"}</div>
              </div>
            </div>
          `;
          const openCompose = () => {
            closeDrawer();
            setTimeout(() => openComposer(w), 180);
          };
          tile.addEventListener("click", openCompose);
          tile.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openCompose();
            }
          });
          grid.appendChild(tile);
          return;
        }

        tile.className = "week-tile filled";

        // Build sliding deck so EVERY filled week slides smoothly (even 1-memory weeks!)
        const slidesData = [];
        ordered.forEach((mem, memIdx) => {
          if (window.GlimpseFeatures?.isNoteSealed?.(mem)) {
            slidesData.push({ kind: "sealed", mem, memIdx });
          } else if (mem.imageDataUrl) {
            slidesData.push({ kind: "photo", mem, memIdx });
            if (ordered.length === 1) {
              slidesData.push({ kind: "note", mem, memIdx });
            }
          } else {
            slidesData.push({ kind: "note", mem, memIdx });
            if (ordered.length === 1) {
              slidesData.push({ kind: "stamp", mem, memIdx });
            }
          }
        });

        const slidesWrap = document.createElement("div");
        slidesWrap.className = "week-slides";

        const slideEls = slidesData.map((sd, idx) => {
          const { kind, mem } = sd;
          const slide = document.createElement("div");
          if (kind === "sealed") {
            slide.className = `week-slide week-slide-note week-slide-sealed${idx === 0 ? " active" : ""}`;
            slide.dataset.tone = "alabaster";
            slide.innerHTML = `<div class="sealed-pin-wax sealed-cal-wax" aria-hidden="true">27</div><span class="sealed-pin-label">Sealed</span>`;
          } else if (kind === "photo") {
            slide.className = `week-slide week-slide-photo${idx === 0 ? " active" : ""}`;
            const img = document.createElement("img");
            img.src = mem.imageDataUrl;
            img.alt = mem.title || `Week ${w} photo`;
            img.loading = "lazy";
            slide.appendChild(img);
            const scrim = document.createElement("div");
            scrim.className = "week-slide-scrim";
            slide.appendChild(scrim);
          } else if (kind === "stamp") {
            slide.className = `week-slide week-slide-note week-slide-stamp${idx === 0 ? " active" : ""}`;
            slide.dataset.tone = resolveNoteTone(mem);
            const sub = document.createElement("span");
            sub.className = "week-stamp-date";
            sub.textContent = formatLongDate(mem.date);
            const head = document.createElement("p");
            head.className = "week-slide-quote";
            head.textContent = mem.title || mem.text || `Week ${w}`;
            slide.appendChild(sub);
            slide.appendChild(head);
          } else {
            slide.className = `week-slide week-slide-note${idx === 0 ? " active" : ""}`;
            slide.dataset.tone = resolveNoteTone(mem);
            const q = document.createElement("p");
            q.className = "week-slide-quote";
            q.textContent = mem.text || mem.title || `Week ${w}`;
            slide.appendChild(q);
          }
          slidesWrap.appendChild(slide);
          return slide;
        });

        tile.appendChild(slidesWrap);

        // Top HUD: frosted Week pill + slide progress dots
        const topHud = document.createElement("div");
        topHud.className = "week-tile-top";
        topHud.innerHTML = `<span class="week-pill">Week ${w}</span>`;

        const dotEls = [];
        if (slidesData.length > 1) {
          const dots = document.createElement("div");
          dots.className = "week-dots";
          const maxDots = Math.min(slidesData.length, 6);
          for (let d = 0; d < maxDots; d++) {
            const dot = document.createElement("span");
            dot.className = `week-dot${d === 0 ? " active" : ""}`;
            dots.appendChild(dot);
            dotEls.push(dot);
          }
          topHud.appendChild(dots);
        }
        tile.appendChild(topHud);

        // Bottom HUD: date range + active slide count + dynamic headline
        const bottomHud = document.createElement("div");
        bottomHud.className = "week-tile-bottom";
        const countBadge =
          ordered.length > 1
            ? `1 / ${ordered.length}`
            : weekPhotos > 0
              ? "photo"
              : "note";
        bottomHud.innerHTML = `
          <div class="week-tile-date-row">
            <span>${rangeLabel}</span>
            <span class="week-count-label">${countBadge}</span>
          </div>
          <span class="week-tile-caption"></span>
        `;
        tile.appendChild(bottomHud);

        const countLabelEl = bottomHud.querySelector(".week-count-label");
        const captionEl = bottomHud.querySelector(".week-tile-caption");
        let activeIdx = 0;

        const syncActiveHud = (idx) => {
          const sd = slidesData[idx];
          const mem = sd.mem;
          tile.classList.toggle("is-photo-active", sd.kind === "photo");
          if (countLabelEl && ordered.length > 1) {
            countLabelEl.textContent = `${sd.memIdx + 1} / ${ordered.length}`;
          }
          if (captionEl) {
            captionEl.textContent = sd.kind === "sealed"
              ? "Sealed until Dec 31"
              : sd.kind === "stamp" ? "kept in jar" : (mem.title || (sd.kind === "photo" ? `Week ${w} memory` : ""));
          }
          if (dotEls.length > 0) {
            const activeDot = idx % dotEls.length;
            dotEls.forEach((d, di) => d.classList.toggle("active", di === activeDot));
          }
        };

        const goToSlide = (nextIdx) => {
          if (slidesData.length < 2) return;
          const prevIdx = activeIdx;
          const wrapped = (nextIdx + slidesData.length) % slidesData.length;
          if (wrapped === prevIdx) return;

          slideEls.forEach((el, i) => {
            el.classList.remove("active", "prev");
            if (i === prevIdx) el.classList.add("prev");
            else if (i === wrapped) el.classList.add("active");
          });
          // Recycle outgoing slide quietly back off-right with ZERO forced synchronous layout reflow!
          const outgoing = slideEls[prevIdx];
          setTimeout(() => {
            if (outgoing && !outgoing.classList.contains("active")) {
              outgoing.classList.add("resetting");
              outgoing.classList.remove("prev");
              requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                  outgoing.classList.remove("resetting");
                });
              });
            }
          }, 660);
          activeIdx = wrapped;
          syncActiveHud(activeIdx);
        };

        syncActiveHud(0);

        if (slidesData.length > 1) {
          const prevBtn = document.createElement("button");
          prevBtn.type = "button";
          prevBtn.className = "week-nav-btn week-nav-prev";
          prevBtn.setAttribute("aria-label", `Previous memory in Week ${w}`);
          prevBtn.textContent = "‹";
          prevBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            goToSlide(activeIdx - 1);
            ctrl.nextAt = Date.now() + ctrl.interval;
          });

          const nextBtn = document.createElement("button");
          nextBtn.type = "button";
          nextBtn.className = "week-nav-btn week-nav-next";
          nextBtn.setAttribute("aria-label", `Next memory in Week ${w}`);
          nextBtn.textContent = "›";
          nextBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            goToSlide(activeIdx + 1);
            ctrl.nextAt = Date.now() + ctrl.interval;
          });

          tile.appendChild(prevBtn);
          tile.appendChild(nextBtn);

          const interval = 3200 + (multiIdx % 5) * 480;
          const ctrl = {
            el: tile,
            visible: true,
            count: slidesData.length,
            paused: false,
            interval,
            nextAt: now + 900 + (multiIdx % 7) * 460,
            advance: (step) => goToSlide(activeIdx + step),
          };
          multiIdx++;

          tile.addEventListener("mouseenter", () => { ctrl.paused = true; });
          tile.addEventListener("mouseleave", () => {
            ctrl.paused = false;
            ctrl.nextAt = Date.now() + ctrl.interval;
          });
          calendarControllers.push(ctrl);
        }

        let suppressClick = false;
        const openActive = () => {
          if (suppressClick) {
            suppressClick = false;
            return;
          }
          openReader(ordered, slidesData[activeIdx].memIdx);
        };

        // Smooth horizontal swipe on touchscreens to cycle slides without cluttering arrows over notes
        if (slidesData.length > 1) {
          let touchStartX = 0;
          let touchStartY = 0;
          tile.addEventListener("touchstart", (e) => {
            if (!e.touches || e.touches.length !== 1) return;
            touchStartX = e.touches[0].clientX;
            touchStartY = e.touches[0].clientY;
            const c = calendarControllers.find((item) => item.el === tile);
            if (c) c.paused = true;
          }, { passive: true });
          tile.addEventListener("touchend", (e) => {
            const c = calendarControllers.find((item) => item.el === tile);
            if (c) {
              c.paused = false;
              c.nextAt = Date.now() + c.interval;
            }
            if (!e.changedTouches || e.changedTouches.length !== 1) return;
            const dx = e.changedTouches[0].clientX - touchStartX;
            const dy = e.changedTouches[0].clientY - touchStartY;
            if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy) * 1.35) {
              suppressClick = true;
              goToSlide(dx < 0 ? activeIdx + 1 : activeIdx - 1);
              window.AndroidBridge?.hapticLight?.();
              setTimeout(() => { suppressClick = false; }, 220);
            }
          }, { passive: true });
        }

        tile.addEventListener("click", openActive);
        tile.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openActive();
          }
        });

        grid.appendChild(tile);
      });

      const head = document.createElement("div");
      head.className = "calendar-month-head";
      const metaParts = [`${filledCount} / ${month.weeks.length} weeks`];
      if (photoCount > 0) metaParts.push(`${photoCount} ${photoCount === 1 ? "photo" : "photos"}`);
      head.innerHTML = `
        <h3 class="calendar-month-title">${month.name}</h3>
        <span class="calendar-month-line" aria-hidden="true"></span>
        <span class="calendar-month-meta">${metaParts.join(" · ")}</span>
      `;

      section.appendChild(head);
      section.appendChild(grid);
      els.weeksMap.appendChild(section);
    });

    startCalendarSlides();
  }

  let drawerOpenedAt = 0;

  function openDrawer() {
    if (pendingShakeRevealTimer) {
      clearTimeout(pendingShakeRevealTimer);
      pendingShakeRevealTimer = null;
    }
    // Always open the full jar contents page (All), never a single reader card.
    if (els.readerModal) els.readerModal.classList.add("hidden");
    if (els.photoLightbox) els.photoLightbox.classList.add("hidden");
    if (els.composerModal) els.composerModal.classList.add("hidden");
    searchQuery = "";
    currentFilter = "all";
    if (els.searchInput) els.searchInput.value = "";
    if (els.drawerSearchBar) els.drawerSearchBar.classList.add("hidden");
    if (els.drawerSearchToggle) els.drawerSearchToggle.setAttribute("aria-expanded", "false");
    document.querySelectorAll(".filter-chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.filter === "all");
    });
    jarScene.setDrawerOpen(true);
    sound.playLidOpen();
    window.AndroidBridge?.hapticLight?.();
    drawerOpenedAt = performance.now();
    els.jarDrawer.classList.remove("hidden");
    renderDrawer();
    const dc = document.getElementById("drawer-content");
    if (dc) dc.scrollTop = 0;
    document.body.style.overflow = "hidden";
  }

  function closeDrawer() {
    stopCalendarSlides();
    els.jarDrawer.classList.add("hidden");
    jarScene.setDrawerOpen(false);
    sound.playLidClose();
    window.AndroidBridge?.hapticLight?.();
    if (els.readerModal.classList.contains("hidden") && els.settingsModal.classList.contains("hidden")) {
      document.body.style.overflow = "";
    }
  }

  // ---------------- Memory Reader / Unfold ----------------
  function openReader(list, index, seamless = false) {
    if (!list || list.length === 0) return;
    const targetMem = list[index];
    if (targetMem && window.GlimpseFeatures?.isNoteSealed?.(targetMem)) {
      window.GlimpseFeatures.openNoteSealModal(targetMem, async () => {
        const unsealed = await putMemory({ ...targetMem, sealed: false, updatedAt: Date.now() });
        const idxM = memories.findIndex((x) => x.id === unsealed.id);
        if (idxM >= 0) memories[idxM] = unsealed;
        list[index] = unsealed;
        if (!els.jarDrawer.classList.contains("hidden")) renderDrawer();
        openReader(list, index, seamless);
      });
      return;
    }
    activeReaderList = list;
    activeReaderIndex = index;
    isReaderSwiping = false;
    resetReaderSwipeTransform();
    exitEditMode();
    renderReader();
    els.readerCard.classList.toggle("seamless-open", seamless);
    els.readerModal.classList.remove("hidden");
    sound.playPaperRustle(0.18, 0.048);
    document.body.style.overflow = "hidden";
  }

  function closeReader() {
    window.GlimpseFeatures?.stopActivePlayback?.();
    isReaderSwiping = false;
    resetReaderSwipeTransform();
    els.readerModal.classList.add("hidden");
    exitEditMode();
    if (els.jarDrawer.classList.contains("hidden") && els.settingsModal.classList.contains("hidden")) {
      jarScene.setDrawerOpen(false);
      document.body.style.overflow = "";
    }
  }

  function formatCompactDate(isoStr) {
    if (!isoStr) return "";
    const parts = isoStr.split("-").map(Number);
    const d = parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function syncReaderPeekCard() {
    if (!els.readerPeekCard) return;
    const count = activeReaderList.length;
    if (count <= 1) {
      els.readerPeekCard.classList.add("hidden");
      return;
    }
    const nextIdx = activeReaderIndex < count - 1 ? activeReaderIndex + 1 : activeReaderIndex - 1;
    const nextMem = activeReaderList[nextIdx];
    els.readerPeekCard.dataset.tone = resolveNoteTone(nextMem);
    els.readerPeekCard.classList.remove("hidden");
  }

  let isReaderSwiping = false;

  function resetReaderSwipeTransform() {
    if (els.readerShell) {
      els.readerShell.style.animation = "";
      els.readerShell.style.transition = "";
      els.readerShell.style.transform = "";
      els.readerShell.style.opacity = "";
    }
    if (els.readerPeekCard) {
      els.readerPeekCard.style.transition = "";
      els.readerPeekCard.style.transform = "";
      els.readerPeekCard.style.opacity = "";
    }
  }

  function animateReaderCardStep(direction) {
    // direction: 1 = next (swipe left), -1 = prev (swipe right)
    if (isReaderSwiping) return;
    const targetIdx = activeReaderIndex + direction;
    if (targetIdx < 0 || targetIdx >= activeReaderList.length) return;
    isReaderSwiping = true;
    const shell = els.readerShell;
    const peek = els.readerPeekCard;

    const outX = direction > 0 ? "-115vw" : "115vw";
    const outRot = direction > 0 ? "-17deg" : "17deg";
    sound.playPaperRustle(0.14, 0.042);
    window.AndroidBridge?.hapticLight?.();

    if (shell) {
      shell.style.transition = "transform 0.21s cubic-bezier(0.32, 0, 0.67, 0), opacity 0.19s ease";
      shell.style.transform = `translate3d(${outX}, 26px, 0) rotate(${outRot})`;
      shell.style.opacity = "0";
    }
    if (peek) {
      peek.style.transition = "transform 0.21s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.21s ease";
      peek.style.transform = "translate3d(0, 0, 0) scale(1) rotate(0deg)";
      peek.style.opacity = "1";
    }

    setTimeout(() => {
      activeReaderIndex = targetIdx;
      renderReader();
      if (shell) {
        shell.style.transition = "none";
        shell.style.transform = "translate3d(0, 6px, 0) scale(0.96)";
        shell.style.opacity = "0.85";
        void shell.offsetWidth;
        shell.style.transition = "transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.16s ease";
        shell.style.transform = "translate3d(0, 0, 0) scale(1)";
        shell.style.opacity = "1";
      }
      if (peek) {
        peek.style.transition = "none";
        peek.style.transform = "";
        peek.style.opacity = "";
      }
      setTimeout(() => {
        resetReaderSwipeTransform();
        isReaderSwiping = false;
      }, 190);
    }, 205);
  }

  function renderReader() {
    const mem = activeReaderList[activeReaderIndex];
    if (!mem) return;

    const tone = resolveNoteTone(mem);
    els.readerCard.dataset.tone = tone;
    if (els.readerShell) els.readerShell.dataset.tone = tone;
    els.readerWeek.textContent = `Week ${mem.week}`;
    els.readerDate.textContent = formatCompactDate(mem.date);
    syncReaderPeekCard();

    if (mem.imageDataUrl) {
      els.readerPhoto.decoding = "async";
      els.readerPhoto.src = mem.imageDataUrl;
      els.readerPhotoWrap.classList.remove("hidden");
    } else {
      els.readerPhoto.src = "";
      els.readerPhotoWrap.classList.add("hidden");
    }

    if (mem.title) {
      els.readerTitle.textContent = mem.title;
      els.readerTitle.classList.remove("hidden");
    } else {
      els.readerTitle.textContent = "";
      els.readerTitle.classList.add("hidden");
    }

    if (mem.text) {
      els.readerText.textContent = mem.text;
      els.readerText.classList.remove("hidden");
    } else {
      els.readerText.textContent = "";
      els.readerText.classList.add("hidden");
    }

    // Mood stamp badge & voice-note player inside reader
    window.GlimpseFeatures?.stopActivePlayback?.();
    const moodBadge = document.getElementById("reader-mood-badge");
    if (moodBadge) {
      const mObj = window.GlimpseFeatures?.MOODS?.find((x) => x.id === mem.mood);
      if (mObj) {
        moodBadge.textContent = `${mObj.icon} ${mObj.label}`;
        moodBadge.classList.remove("hidden");
      } else {
        moodBadge.textContent = "";
        moodBadge.classList.add("hidden");
      }
    }
    const rAudioWrap = document.getElementById("reader-audio-wrap");
    const rAudioDur = document.getElementById("reader-audio-dur");
    const rAudioPlay = document.getElementById("reader-audio-play");
    if (rAudioWrap && rAudioPlay && rAudioDur) {
      if (mem.audioDataUrl) {
        const durTxt = window.GlimpseFeatures?.formatSec?.(mem.audioDuration) || "0:00";
        rAudioDur.textContent = `Voice note · ${durTxt}`;
        rAudioPlay.onclick = () => window.GlimpseFeatures?.toggleAudioPlayback?.(mem.audioDataUrl, rAudioPlay);
        rAudioWrap.classList.remove("hidden");
      } else {
        rAudioPlay.onclick = null;
        rAudioWrap.classList.add("hidden");
      }
    }

    els.readerIndex.textContent = `${activeReaderIndex + 1} of ${activeReaderList.length}`;
    els.readerPrevBtn.disabled = activeReaderIndex <= 0;
    els.readerNextBtn.disabled = activeReaderIndex >= activeReaderList.length - 1;
    els.readerNav.classList.toggle("hidden", activeReaderList.length <= 1);
  }

  // Crisp, clean Pick-Random animation:
  // Exact vector SVG folded pastel note glides smoothly from the jar mouth to center,
  // then morphs seamlessly straight into the finished Reader card (zero broken flaps or half-baked states).
  async function pickRandomMemory() {
    if (memories.length === 0 || isPickingRandom || isAnimatingDrop) return;
    isPickingRandom = true;

    const idx = Math.floor(Math.random() * memories.length);
    const chosen = memories[idx];
    const tone = resolveNoteTone(chosen);
    const fillHex = PAPER_HEX[tone] || PAPER_HEX.blush;

    // Close drawer smoothly if open so the jar reveal is clearly visible
    if (!els.jarDrawer.classList.contains("hidden")) {
      els.jarDrawer.classList.add("hidden");
      document.body.style.overflow = "";
      await new Promise((r) => setTimeout(r, 120));
    }

    // Soft spotlight backdrop
    const dim = document.createElement("div");
    dim.className = "reveal-backdrop";
    els.flightLayer.appendChild(dim);
    requestAnimationFrame(() => dim.classList.add("active"));

    // Gentle jar nudge & lift lid
    jarScene.setDropping(true);
    jarScene.popSlipForReveal(chosen.id);
    sound.playLidOpen();
    window.AndroidBridge?.hapticMedium?.();

    // Compute exact flight path from 3D jar mouth to viewport center
    const mouth = jarScene.getMouthScreenPoint();
    const slipW = 220, slipH = 140;
    const dx = window.innerWidth / 2 - mouth.x;
    const dy = window.innerHeight / 2 - mouth.y;

    // Razor-sharp inline SVG folded envelope (perfect exact geometry on every screen & zoom!)
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 220 140");
    svg.setAttribute("class", "pick-slip-svg");
    svg.style.left = `${mouth.x - slipW / 2}px`;
    svg.style.top = `${mouth.y - slipH / 2}px`;
    svg.innerHTML = `
      <rect x="4" y="4" width="212" height="132" rx="11" fill="${fillHex}" stroke="#1e1e1c" stroke-width="2.4" />
      <path d="M10 130 L78 72" stroke="rgba(30,30,28,0.16)" stroke-width="1.5" stroke-linecap="round" />
      <path d="M210 130 L142 72" stroke="rgba(30,30,28,0.16)" stroke-width="1.5" stroke-linecap="round" />
      <path d="M8 9 L110 82 L212 9" fill="rgba(255,255,255,0.28)" stroke="#1e1e1c" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx="110" cy="82" r="16" fill="#ffffff" stroke="#1e1e1c" stroke-width="2.2" />
      <text x="110" y="86.5" text-anchor="middle" font-family="Newsreader, Georgia, serif" font-style="italic" font-size="13" fill="#1e1e1c">27</text>
      <text x="110" y="121" text-anchor="middle" font-family="Newsreader, Georgia, serif" font-style="italic" font-size="13.5" fill="rgba(30,30,28,0.72)">Week ${chosen.week}</text>
    `;

    els.flightLayer.appendChild(svg);
    sound.playPaperRustle(0.22, 0.052);

    // Smooth buoyant arc out of the jar mouth to center
    const glideAnim = svg.animate(
      [
        { transform: "translate(0px, 22px) scale(0.24) rotate(-10deg)", opacity: 0.75 },
        { transform: `translate(${dx * 0.22}px, ${dy * 0.28 - 90}px) scale(0.68) rotate(6deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${dx}px, ${dy}px) scale(1.06) rotate(-1deg)`, opacity: 1 },
      ],
      { duration: 640, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
    );
    await glideAnim.finished;

    // Tiny crisp pause, then glide cleanly straight into the finished Reader modal
    await new Promise((r) => setTimeout(r, 90));
    sound.playPaperRustle(0.18, 0.044);

    const exitAnim = svg.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(1.06) rotate(-1deg)`, opacity: 1 },
        { transform: `translate(${dx}px, ${dy - 10}px) scale(1.38) rotate(0deg)`, opacity: 0 },
      ],
      { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
    );

    openReader(memories, idx, true);
    showToast(`Pulled Week ${chosen.week} from your jar.`);
    await exitAnim.finished;

    svg.remove();
    dim.remove();

    setTimeout(() => {
      jarScene.setDropping(false);
      sound.playLidClose();
      isPickingRandom = false;
    }, 300);
  }

  // ---------------- Inline Edit Inside Reader ----------------
  function enterEditMode() {
    const mem = activeReaderList[activeReaderIndex];
    if (!mem) return;
    editPendingPhoto = undefined;
    editSelectedTone = resolveNoteTone(mem);

    els.editTitleInput.value = mem.title || "";
    els.editTextInput.value = mem.text || "";
    els.editWeekSelect.value = String(mem.week);
    if (els.editWeekDisplay) els.editWeekDisplay.textContent = `Week ${mem.week}`;
    els.editDateInput.value = mem.date || "";
    syncDateButtonDisplay(els.editDateDisplay, mem.date || "");
    els.editRemovePhotoBtn.classList.toggle("hidden", !mem.imageDataUrl);
    if (els.editChangePhotoLabel) {
      els.editChangePhotoLabel.textContent = mem.imageDataUrl ? "Change photo" : "Add photo";
    }

    els.editToneSwatches.querySelectorAll(".tone-swatch").forEach((sw) => {
      const active = sw.dataset.tone === editSelectedTone;
      sw.classList.toggle("active", active);
      sw.setAttribute("aria-checked", String(active));
    });
    window.GlimpseFeatures?.beginEditExtras?.(mem);

    els.readerViewMode.classList.add("hidden");
    els.readerNav.classList.add("hidden");
    els.readerEditMode.classList.remove("hidden");
  }

  function exitEditMode() {
    els.readerEditMode.classList.add("hidden");
    els.readerViewMode.classList.remove("hidden");
    els.readerNav.classList.toggle("hidden", activeReaderList.length <= 1);
  }

  async function saveEdit() {
    const mem = activeReaderList[activeReaderIndex];
    if (!mem) return;

    const nextText = els.editTextInput.value.trim();
    const nextPhoto = editPendingPhoto === undefined ? mem.imageDataUrl : editPendingPhoto;
    const editExtras = window.GlimpseFeatures?.getEditExtras?.(mem) || { mood: mem.mood || "", audioDataUrl: mem.audioDataUrl || null, audioDuration: mem.audioDuration || 0 };
    if (!nextText && !nextPhoto && !editExtras.audioDataUrl) {
      showToast("A memory needs text, a photo, or a voice note.");
      return;
    }

    const updated = {
      ...mem,
      title: els.editTitleInput.value.trim(),
      text: nextText,
      week: Number(els.editWeekSelect.value) || mem.week,
      date: els.editDateInput.value || mem.date,
      paperTone: editSelectedTone,
      imageDataUrl: nextPhoto,
      mood: editExtras.mood,
      audioDataUrl: editExtras.audioDataUrl,
      audioDuration: editExtras.audioDuration,
      updatedAt: Date.now(),
    };

    const saved = await putMemory(updated);
    const mIdx = memories.findIndex((m) => m.id === saved.id);
    if (mIdx >= 0) memories[mIdx] = saved;
    memories.sort((a, b) => (a.week - b.week) || (a.createdAt - b.createdAt));

    activeReaderList[activeReaderIndex] = saved;
    jarScene.syncMemories(memories);
    updateStatusUI();
    exitEditMode();
    renderReader();
    if (!els.jarDrawer.classList.contains("hidden")) renderDrawer();
    showToast("Memory updated.");
  }

  async function handleDeleteCurrent() {
    const mem = activeReaderList[activeReaderIndex];
    if (!mem) return;
    const label = mem.title ? `"${mem.title}"` : `Week ${mem.week}`;
    const ok = await (window.GlimpseFeatures?.confirmAction
      ? window.GlimpseFeatures.confirmAction({
          title: `Remove ${label}?`,
          message: "This memory and its attached photo or voice note will be deleted from your jar.",
          confirmLabel: "Remove",
          cancelLabel: "Keep note",
          tone: "danger",
        })
      : Promise.resolve(window.confirm(`Remove ${label} from your jar?`)));
    if (!ok) return;

    await deleteMemory(mem.id);
    memories = memories.filter((m) => m.id !== mem.id);
    activeReaderList = activeReaderList.filter((m) => m.id !== mem.id);
    jarScene.syncMemories(memories);
    updateStatusUI();
    syncWorldAndCatUnlocks({ silent: true });
    showToast("Removed from jar.");

    if (activeReaderList.length === 0) {
      closeReader();
    } else {
      activeReaderIndex = Math.min(activeReaderIndex, activeReaderList.length - 1);
      renderReader();
    }
    if (!els.jarDrawer.classList.contains("hidden")) renderDrawer();
  }

  // ---------------- Interactive Welcome & User Guide ----------------
  const GUIDE_SEEN_KEY = "memory_jar_2027_guide_seen_v1";
  let guideIndex = 0;

  // Live miniature preview of the exact same 3D black cat inside the guide card
  let guideCatRaf = null;
  let guideCatMini = null;

  function stopGuideCatLoop() {
    if (guideCatRaf) {
      cancelAnimationFrame(guideCatRaf);
      guideCatRaf = null;
    }
    guideCatMini = null;
  }

  function startGuideCatLoop(canvas) {
    stopGuideCatLoop();
    const W = 136, H = 112, dpr = Math.min(2, window.devicePixelRatio || 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mini = Object.create(jarScene);
    mini.catVisible = true;
    mini.catType = settings.catType || "black";
    mini.catPos = [0, 0, 0];
    mini.catScale = 1.18;
    mini.catTime = 0.6;
    mini.catHopY = 0;
    mini.catHopVel = 0;
    mini.catWaveBlend = 0;
    mini.catWavePhase = 0;
    mini.catWaveTimer = 0;
    mini.catHappyTimer = 0;
    mini.catGreetTimer = 0;
    mini.catGreetDuration = 1.5;
    mini.catGreetText = "hai!";
    mini.catGreetCount = 0;
    mini.catGreetings = ["hai!", "meow~", "hi!", "purr!"];
    mini.catParticles = [];
    mini.catBodyRock = 0;
    mini.catRockVel = 0;
    mini.catComboTimer = 0;
    mini.catBlink = 0;
    mini.catBlinkPhase = -1;
    mini.catBlinkDuration = 0.16;
    mini.catNextBlink = 1.8;
    mini.catDoubleBlink = false;
    mini.catEarTwitch = 0;
    mini.catLookX = 0;
    mini.catLookY = 0;
    mini.isCatHovered = false;
    mini.catHoverBurst = 0;
    mini.onCatPetAudio = () => sound.playCatMeow();
    guideCatMini = mini;

    const pos = [0, 0.92, 4.15];
    const target = [0, 0.78, 0];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const forward = norm(sub(target, pos));
    const right = norm(cross(forward, [0, 1, 0]));
    const up = cross(right, forward);
    const cam = { pos, forward, right, up, focal: 185, cx: W / 2, cy: H * 0.56 };
    const sun = norm([0.65, 0.85, 0.45]);

    let last = performance.now();
    const tick = (now) => {
      if (!guideCatMini) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      mini.catTime += dt;
      mini.catWaveTimer = Math.max(0, mini.catWaveTimer - dt);
      mini.catHappyTimer = Math.max(0, mini.catHappyTimer - dt);
      mini.catGreetTimer = Math.max(0, mini.catGreetTimer - dt);
      mini.catComboTimer = Math.max(0, mini.catComboTimer - dt);
      const isWaving = mini.catWaveTimer > 0;
      mini.catWaveBlend += ((isWaving ? 1 : 0) - mini.catWaveBlend) * (1 - Math.exp(-11 * dt));
      mini.catWavePhase = mini.catWaveBlend > 0.02 ? mini.catWavePhase + dt * (isWaving ? 12 : 6) : 0;
      mini.catHoverBurst = Math.max(0, mini.catHoverBurst - dt * 2.1);
      mini.catRockVel += (-mini.catBodyRock * 88 - mini.catRockVel * 7.4) * dt;
      mini.catBodyRock = Math.max(-0.18, Math.min(0.18, mini.catBodyRock + mini.catRockVel * dt));
      mini.catHopVel -= 10.5 * dt;
      mini.catHopY += mini.catHopVel * dt;
      if (mini.catHopY <= 0) { mini.catHopY = 0; mini.catHopVel = 0; }
      mini.catEarTwitch = Math.max(0, mini.catEarTwitch - dt * 1.9);

      if (mini.catBlinkPhase >= 0) {
        mini.catBlinkPhase += dt / mini.catBlinkDuration;
        if (mini.catBlinkPhase >= 1) {
          mini.catBlink = 0;
          mini.catBlinkPhase = -1;
          mini.catNextBlink = 2.4 + Math.random() * 2.2;
        } else {
          mini.catBlink = Math.sin(mini.catBlinkPhase * Math.PI);
        }
      } else {
        mini.catNextBlink -= dt;
        if (mini.catNextBlink <= 0) mini.catBlinkPhase = 0;
      }

      for (let i = mini.catParticles.length - 1; i >= 0; i--) {
        const pt = mini.catParticles[i];
        pt.x += (pt.vx + Math.sin(mini.catTime * 5 + pt.phase) * 9) * dt;
        pt.y += pt.vy * dt;
        pt.life -= pt.decay * dt;
        if (pt.life <= 0) mini.catParticles.splice(i, 1);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      mini.drawBlackCat(ctx, cam, sun);
      guideCatRaf = requestAnimationFrame(tick);
    };
    guideCatRaf = requestAnimationFrame(tick);
  }

  const GUIDE_SLIDES = [
    {
      label: "The Idea",
      tone: "alabaster",
      title: "Why Glimpse?",
      body: "Good days slip past inside busy weeks. Save one small happy moment each week of 2027 privately on your phone—so whenever life gets loud, you can open your jar and remember the good.",
      icon: `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="gj-glass" x1="22" y1="26" x2="74" y2="82" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fffdf8" stop-opacity="0.95"/>
            <stop offset="55%" stop-color="#faf1dc" stop-opacity="0.88"/>
            <stop offset="100%" stop-color="#eedec0" stop-opacity="0.92"/>
          </linearGradient>
          <linearGradient id="gj-lid" x1="30" y1="12" x2="66" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#44372d"/>
            <stop offset="55%" stop-color="#2b211a"/>
            <stop offset="100%" stop-color="#19130f"/>
          </linearGradient>
        </defs>
        <ellipse cx="48" cy="85" rx="25" ry="4.5" fill="rgba(42,34,24,0.12)"/>
        <path d="M31 28 C21 32 18 40 18 52 L18 66 C18 76 26 83 37 83 L59 83 C70 83 78 76 78 66 L78 52 C78 40 75 32 65 28 Z" fill="url(#gj-glass)" stroke="#261e17" stroke-width="2.4" stroke-linejoin="round"/>
        <rect x="27" y="54" width="18" height="16" rx="2" fill="#9fb5a1" stroke="#261e17" stroke-width="1.3" transform="rotate(-14 36 62)"/>
        <rect x="49" y="51" width="18" height="17" rx="2" fill="#98b4c9" stroke="#261e17" stroke-width="1.3" transform="rotate(13 58 59)"/>
        <rect x="33" y="45" width="21" height="18" rx="2" fill="#f7ca5a" stroke="#261e17" stroke-width="1.35" transform="rotate(-11 43 54)"/>
        <rect x="45" y="61" width="20" height="15" rx="2" fill="#eb9084" stroke="#261e17" stroke-width="1.35" transform="rotate(9 55 68)"/>
        <rect x="26" y="61" width="21" height="15" rx="2" fill="#b7c6a1" stroke="#261e17" stroke-width="1.35" transform="rotate(-7 36 68)"/>
        <rect x="36" y="52" width="24" height="19" rx="2.2" fill="#fbf3df" stroke="#261e17" stroke-width="1.5" transform="rotate(5 48 61)"/>
        <path d="M48 60.2 C46.4 58 43.3 59.8 44.8 62.3 L48 65.8 L51.2 62.3 C52.7 59.8 49.6 58 48 60.2 Z" fill="#261e17"/>
        <path d="M24 38 C23 44 23 50 24 56" stroke="#ffffff" stroke-opacity="0.78" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M28 33 L31 31" stroke="#ffffff" stroke-opacity="0.68" stroke-width="2.2" stroke-linecap="round"/>
        <rect x="29" y="13" width="38" height="12" rx="6" fill="url(#gj-lid)" stroke="#1e1712" stroke-width="1.8"/>
        <path d="M35 16.8 C42 15.6 54 15.6 61 16.8" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M30 26 C38 30 58 30 66 26" stroke="#c84339" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M30 26 C38 30 58 30 66 26" stroke="#261e17" stroke-width="1.1" stroke-linecap="round" stroke-opacity="0.45"/>
        <path d="M48 28 C41 21 31 24 34 31 C36 35 44 33 48 29 Z" fill="#d94e43" stroke="#261e17" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M48 28 C55 21 65 24 62 31 C60 35 52 33 48 29 Z" fill="#d94e43" stroke="#261e17" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M46 31 L34 42 L39 42 L41 46 L48 33 Z" fill="#c94035" stroke="#261e17" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M50 31 L62 42 L57 42 L55 46 L48 33 Z" fill="#c94035" stroke="#261e17" stroke-width="1.4" stroke-linejoin="round"/>
        <circle cx="48" cy="28.5" r="3.4" fill="#df564a" stroke="#261e17" stroke-width="1.5"/>
        <path d="M77 21 L78.2 24.4 L81.6 25.6 L78.2 26.8 L77 30.2 L75.8 26.8 L72.4 25.6 L75.8 24.4 Z" fill="#f0c85c" stroke="#261e17" stroke-width="0.9" stroke-linejoin="round"/>
      </svg>`,
    },
    {
      label: "Write & Fold",
      tone: "blush",
      title: "Write, attach & toss in",
      body: "Tap + Add note, pick any week and date, add a photo if you like, choose a handmade paper shade, and watch your folded note drop right into the glass jar.",
      icon: `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="env-back" x1="16" y1="36" x2="80" y2="80" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#f7dcd8"/>
            <stop offset="100%" stop-color="#e8beb8"/>
          </linearGradient>
          <linearGradient id="env-note" x1="24" y1="14" x2="72" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fffdf8"/>
            <stop offset="100%" stop-color="#f4ebd8"/>
          </linearGradient>
          <radialGradient id="wax-seal" cx="44%" cy="38%" r="60%">
            <stop offset="0%" stop-color="#d66c5f"/>
            <stop offset="65%" stop-color="#b44a3f"/>
            <stop offset="100%" stop-color="#8b3128"/>
          </radialGradient>
        </defs>
        <ellipse cx="48" cy="83" rx="31" ry="4.5" fill="rgba(42,34,24,0.12)"/>
        <rect x="24" y="16" width="48" height="44" rx="3" fill="url(#env-note)" stroke="#3a2f22" stroke-width="1.6" transform="rotate(-3 48 38)"/>
        <line x1="33" y1="27" x2="59" y2="25.5" stroke="#b59d82" stroke-width="1.6" stroke-linecap="round"/>
        <line x1="33.5" y1="34" x2="62" y2="32.5" stroke="#cab69e" stroke-width="1.4" stroke-linecap="round"/>
        <line x1="34" y1="40.5" x2="54" y2="39.5" stroke="#cab69e" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M16 40 L48 63 L80 40 L80 75 C80 78 78 80 75 80 L21 80 C18 80 16 78 16 75 Z" fill="url(#env-back)" stroke="#2e241b" stroke-width="2" stroke-linejoin="round"/>
        <path d="M18 78 L42 58 M78 78 L54 58" stroke="#c79791" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M16 40 L48 61 L80 40" fill="#fcebe8" fill-opacity="0.72" stroke="#2e241b" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="48" cy="60" r="10.2" fill="rgba(42,24,20,0.18)"/>
        <circle cx="48" cy="59" r="9.8" fill="url(#wax-seal)" stroke="#6e231c" stroke-width="1.2"/>
        <circle cx="48" cy="59" r="7.4" fill="none" stroke="#e99e94" stroke-opacity="0.45" stroke-width="0.9"/>
        <path d="M48 57.6 C46.4 55.6 43.2 57.3 44.7 59.8 L48 63.1 L51.3 59.8 C52.8 57.3 49.6 55.6 48 57.6 Z" fill="#fff6eb"/>
        <path d="M77 18 L78.1 21.1 L81.2 22.2 L78.1 23.3 L77 26.4 L75.9 23.3 L72.8 22.2 L75.9 21.1 Z" fill="#f0c85c" stroke="#2e241b" stroke-width="0.8" stroke-linejoin="round"/>
        <circle cx="19" cy="28" r="2.2" fill="#e9a9a0"/>
      </svg>`,
      interactive: "swatches",
    },
    {
      label: "Companion",
      tone: "peach",
      title: "Orbit, pet & bounce",
      body: "Drag around the jar to spin in 3D, tap the yellow smiley ball to bounce it, or tap the black cat to pet her and hear her meow.",
      interactive: "cat",
    },
    {
      label: "Phone Shake",
      tone: "butter",
      title: "Shake for a surprise",
      body: "Give your phone a quick double-shake on the home screen and a random folded memory glides right out of your jar with a soft haptic tick.",
      icon: `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="ph-body" x1="30" y1="22" x2="66" y2="82" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#3c3228"/>
            <stop offset="100%" stop-color="#211a14"/>
          </linearGradient>
          <linearGradient id="ph-scr" x1="34" y1="27" x2="62" y2="75" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fffdf8"/>
            <stop offset="100%" stop-color="#f2e9d6"/>
          </linearGradient>
        </defs>
        <ellipse cx="48" cy="85" rx="22" ry="4" fill="rgba(42,34,24,0.12)"/>
        <path d="M22 36 C16 44 16 58 22 66" stroke="#c07358" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M14 31 C6 42 6 60 14 71" stroke="#d4967c" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.72"/>
        <path d="M74 36 C80 44 80 58 74 66" stroke="#c07358" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M82 31 C90 42 90 60 82 71" stroke="#d4967c" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.72"/>
        <g transform="rotate(-7 48 52)">
          <rect x="30" y="24" width="36" height="58" rx="8" fill="url(#ph-body)" stroke="#1b140f" stroke-width="1.5"/>
          <rect x="33.5" y="28.5" width="29" height="49" rx="5" fill="url(#ph-scr)"/>
          <rect x="43" y="31.5" width="10" height="2.2" rx="1.1" fill="#c9baa4"/>
          <rect x="39" y="42" width="18" height="20" rx="2.5" fill="#f7e2de" stroke="#2e241b" stroke-width="1.3" transform="rotate(6 48 52)"/>
          <path d="M48 50.8 C46.8 49.3 44.5 50.5 45.6 52.3 L48 54.8 L50.4 52.3 C51.5 50.5 49.2 49.3 48 50.8 Z" fill="#c25e52"/>
          <rect x="43" y="72.5" width="10" height="2" rx="1" fill="#b5a38c"/>
        </g>
        <g transform="rotate(11 58 18)">
          <rect x="44" y="9" width="26" height="17" rx="3" fill="#fff3c4" stroke="#2e241b" stroke-width="1.5"/>
          <path d="M45 10.5 L57 19 L69 10.5" stroke="#2e241b" stroke-width="1.3" stroke-linejoin="round"/>
          <circle cx="57" cy="18.5" r="2.8" fill="#d66c5f"/>
        </g>
        <path d="M29 14 L30.2 17.2 L33.4 18.4 L30.2 19.6 L29 22.8 L27.8 19.6 L24.6 18.4 L27.8 17.2 Z" fill="#f0c85c" stroke="#2e241b" stroke-width="0.8" stroke-linejoin="round"/>
      </svg>`,
      interactive: "shake",
    },
    {
      label: "Open Jar",
      tone: "sky",
      title: "Browse your calm wall",
      body: "Tap the jar lid to see your deckle-paper wall of headings and uncropped photos, switch to monthly Calendar, or search anytime.",
      icon: `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="48" cy="85" rx="33" ry="4" fill="rgba(42,34,24,0.10)"/>
        <rect x="13" y="15" width="32" height="39" rx="4" fill="#f6e0dc" stroke="#3b2f24" stroke-width="1.6"/>
        <rect x="17" y="19" width="24" height="22" rx="2" fill="#90afc5"/>
        <path d="M17 35 L25 27 L31 33 L36 29 L41 35 L41 41 L17 41 Z" fill="#5e7f6f"/>
        <circle cx="34" cy="24.5" r="2.5" fill="#fff0ba"/>
        <line x1="18" y1="46.5" x2="35" y2="46.5" stroke="#3b2f24" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M39 11.5 L39 20 M42.2 11.5 L42.2 21.5" stroke="#7d6448" stroke-width="1.6" stroke-linecap="round"/>

        <rect x="51" y="15" width="32" height="26" rx="4" fill="#e1ede3" stroke="#3b2f24" stroke-width="1.6"/>
        <line x1="57" y1="24" x2="72" y2="24" stroke="#3b2f24" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="57" y1="30" x2="76" y2="30" stroke="#7d8c7f" stroke-width="1.3" stroke-linecap="round"/>
        <line x1="57" y1="35" x2="68" y2="35" stroke="#7d8c7f" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M76 11.5 L76 19.5 M79.2 11.5 L79.2 21" stroke="#7d6448" stroke-width="1.6" stroke-linecap="round"/>

        <rect x="13" y="60" width="32" height="21" rx="4" fill="#f8eed0" stroke="#3b2f24" stroke-width="1.6"/>
        <line x1="19" y1="68" x2="37" y2="68" stroke="#3b2f24" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="19" y1="74" x2="31" y2="74" stroke="#a0906c" stroke-width="1.3" stroke-linecap="round"/>

        <rect x="51" y="47" width="32" height="34" rx="4" fill="#e4edf6" stroke="#3b2f24" stroke-width="1.6"/>
        <rect x="55" y="51" width="24" height="19" rx="2" fill="#f7c8a5"/>
        <circle cx="67" cy="60" r="4.5" fill="#fff6de"/>
        <path d="M55 64 Q67 60 79 65 L79 70 L55 70 Z" fill="#a8766c"/>
        <line x1="56" y1="75" x2="71" y2="75" stroke="#3b2f24" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M76 43.5 L76 51.5 M79.2 43.5 L79.2 53" stroke="#7d6448" stroke-width="1.6" stroke-linecap="round"/>
      </svg>`,
    },
    {
      label: "Swipe & Privacy",
      tone: "lavender",
      title: "Swipe & keep it yours",
      body: "Tap any note to unfold its full photo and story, then swipe left or right with your finger. Everything stays 100% offline—export a backup anytime from Settings.",
      icon: `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="48" cy="84" rx="28" ry="4" fill="rgba(42,34,24,0.12)"/>
        <rect x="33" y="21" width="38" height="52" rx="4.5" fill="#ebe3f3" stroke="#3b2f24" stroke-width="1.5" transform="rotate(9 52 47)"/>
        <g transform="rotate(-6 44 47)">
          <rect x="24" y="19" width="40" height="54" rx="4.5" fill="#faf4e6" stroke="#2e241b" stroke-width="1.9"/>
          <rect x="29" y="25" width="30" height="24" rx="2" fill="#f8d8c8" stroke="#cfc0a8" stroke-width="1"/>
          <path d="M29 43 Q44 37 59 43 L59 49 L29 49 Z" fill="#a98074"/>
          <circle cx="48" cy="34" r="4" fill="#fff5d6"/>
          <line x1="30" y1="56" x2="54" y2="56" stroke="#3b2f24" stroke-width="1.9" stroke-linecap="round"/>
          <line x1="30" y1="62" x2="48" y2="62" stroke="#a89882" stroke-width="1.4" stroke-linecap="round"/>
          <path d="M56 14 L56 26 C56 28 54 29 52.5 29 C51 29 49 28 49 26 L49 16 C49 13.5 51 12 53.5 12 C56 12 58 13.5 58 16 L58 27" stroke="#6d563c" stroke-width="1.8" stroke-linecap="round" fill="none"/>
        </g>
        <path d="M18 48 L9 48 M13 43 L8 48 L13 53" stroke="#b96456" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M78 48 L87 48 M83 43 L88 48 L83 53" stroke="#b96456" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="71" cy="70" r="10.5" fill="#fffdf8" stroke="#2e241b" stroke-width="1.6"/>
        <rect x="66.8" y="69.5" width="8.4" height="6.2" rx="1.4" fill="#c9a566" stroke="#2e241b" stroke-width="1.1"/>
        <path d="M68.6 69.5 V67.2 C68.6 65.8 69.7 64.7 71 64.7 C72.3 64.7 73.4 65.8 73.4 67.2 V69.5" stroke="#2e241b" stroke-width="1.2" stroke-linecap="round"/>
      </svg>`,
      interactive: "start-write",
    },
  ];

  function renderGuideSlide() {
    if (!els.guideModal || !els.guideTitle) return;
    stopGuideCatLoop();
    const slide = GUIDE_SLIDES[guideIndex];
    els.guideSheet.dataset.tone = slide.tone || "alabaster";
    els.guideStepLabel.textContent = `${guideIndex + 1} / ${GUIDE_SLIDES.length} · ${slide.label}`;
    els.guideTitle.textContent = slide.title;
    els.guideBody.textContent = slide.body;

    els.guideVisual.innerHTML = "";
    if (slide.interactive === "cat") {
      const cv = document.createElement("canvas");
      cv.className = "guide-cat-canvas";
      cv.setAttribute("aria-label", "Interactive 3D black cat preview");
      cv.addEventListener("click", () => {
        if (guideCatMini) {
          guideCatMini.petCat();
          window.AndroidBridge?.hapticLight?.();
        }
      });
      els.guideVisual.appendChild(cv);
      startGuideCatLoop(cv);
    } else {
      els.guideVisual.innerHTML = slide.icon || "";
    }

    els.guideInteractive.innerHTML = "";
    if (slide.interactive === "swatches") {
      const dots = document.createElement("div");
      dots.className = "guide-swatch-dots";
      ["alabaster", "blush", "butter", "sage", "sky", "lavender", "peach"].forEach((t) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `tone-swatch${els.guideSheet.dataset.tone === t ? " active" : ""}`;
        b.dataset.tone = t;
        b.setAttribute("aria-label", `Preview ${t} paper`);
        b.addEventListener("click", () => {
          els.guideSheet.dataset.tone = t;
          dots.querySelectorAll(".tone-swatch").forEach((o) => o.classList.toggle("active", o === b));
          sound.playPaperRustle(0.08, 0.025);
          window.AndroidBridge?.hapticLight?.();
        });
        dots.appendChild(b);
      });
      els.guideInteractive.appendChild(dots);
    } else if (slide.interactive === "cat") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "editorial-btn guide-try-btn";
      btn.textContent = "Pet the cat";
      btn.addEventListener("click", () => {
        if (guideCatMini) guideCatMini.petCat();
        else sound.playCatMeow();
        window.AndroidBridge?.hapticLight?.();
      });
      els.guideInteractive.appendChild(btn);
    } else if (slide.interactive === "shake") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "editorial-btn guide-try-btn";
      btn.textContent = "Preview jar shake";
      btn.addEventListener("click", () => {
        jarScene.shake(1.85);
        sound.playShake();
        window.AndroidBridge?.hapticShake?.();
        btn.textContent = "Whoosh!";
        setTimeout(() => { btn.textContent = "Preview jar shake"; }, 1000);
      });
      els.guideInteractive.appendChild(btn);
    } else if (slide.interactive === "start-write") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "editorial-btn guide-try-btn";
      btn.textContent = "Write my first note →";
      btn.addEventListener("click", () => {
        closeGuide();
        setTimeout(() => openComposer(), 160);
      });
      els.guideInteractive.appendChild(btn);
    }

    els.guideDots.innerHTML = "";
    GUIDE_SLIDES.forEach((_, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = `guide-dot${i === guideIndex ? " active" : ""}`;
      dot.setAttribute("aria-label", `Go to slide ${i + 1}`);
      dot.addEventListener("click", () => {
        guideIndex = i;
        renderGuideSlide();
      });
      els.guideDots.appendChild(dot);
    });

    els.guidePrevBtn.disabled = guideIndex === 0;
    els.guidePrevBtn.style.visibility = guideIndex === 0 ? "hidden" : "visible";
    els.guideNextBtn.textContent = guideIndex === GUIDE_SLIDES.length - 1 ? "Start my jar" : "Next";
  }

  function openGuide(startSlide = 0) {
    if (!els.guideModal) return;
    closeSettings();
    guideIndex = Math.max(0, Math.min(GUIDE_SLIDES.length - 1, startSlide));
    renderGuideSlide();
    els.guideModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    sound.playPaperRustle(0.10, 0.03);
  }

  function closeGuide() {
    if (!els.guideModal) return;
    stopGuideCatLoop();
    els.guideModal.classList.add("hidden");
    try { localStorage.setItem(GUIDE_SEEN_KEY, "1"); } catch {}
    if (
      els.jarDrawer.classList.contains("hidden") &&
      els.readerModal.classList.contains("hidden") &&
      els.settingsModal.classList.contains("hidden") &&
      (!els.composerModal || els.composerModal.classList.contains("hidden"))
    ) {
      document.body.style.overflow = "";
    }
  }

  function formatBytesCompact(bytes) {
    const b = Math.max(0, Number(bytes) || 0);
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
    return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  }

  async function refreshStorageStatsUI() {
    if (!els.storageStatsNote || typeof getStorageStats !== "function") return;
    const textEl = els.storageStatsNote.querySelector(".settings-stat-text") || els.storageStatsNote;
    try {
      const stats = await getStorageStats();
      const noteWord = stats.count === 1 ? "note" : "notes";
      const photoPart = stats.photoCount > 0 ? ` · ${stats.photoCount} ${stats.photoCount === 1 ? "photo" : "photos"}` : "";
      const voicePart = stats.voiceCount > 0 ? ` · ${stats.voiceCount} voice` : "";
      textEl.textContent = `${stats.count} ${noteWord}${photoPart}${voicePart} · ${formatBytesCompact(stats.bytes)}`;
    } catch {
      textEl.textContent = "Auto-saved";
    }
  }

  function escapeHtmlText(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildYearbookHtml() {
    const sorted = [...memories].sort((a, b) => (a.week - b.week) || (a.createdAt - b.createdAt));
    const title = escapeHtmlText(settings.ownerName || "Glimpse");
    const totalPhotos = sorted.filter((m) => Boolean(m.imageDataUrl)).length;
    const cardsHtml = sorted.map((m) => {
      const bg = PAPER_HEX[resolveNoteTone(m)] || "#f7f4ee";
      if (window.GlimpseFeatures?.isNoteSealed?.(m)) {
        return `
        <article class="card" style="background:#f5f0e6;text-align:center;padding:24px 16px;">
          <div class="meta"><span>Week ${m.week}</span><span>${escapeHtmlText(formatLongDate(m.date))}</span></div>
          <p style="font-style:italic;opacity:0.7;">Sealed until Dec 31, 2027</p>
        </article>`;
      }
      const head = m.title ? `<h3>${escapeHtmlText(m.title)}</h3>` : "";
      const body = m.text ? `<p>${escapeHtmlText(m.text).replace(/\n/g, "<br/>")}</p>` : "";
      const moodIcon = window.GlimpseFeatures?.getMoodEmoji?.(m.mood) || "";
      const voiceTag = m.audioDataUrl ? `<div class="meta">🎙 Voice note (${window.GlimpseFeatures?.formatSec?.(m.audioDuration) || "0:00"})</div>` : "";
      const img = m.imageDataUrl
        ? `<figure><img src="${escapeHtmlText(m.imageDataUrl)}" alt="Week ${m.week} memory photo" /></figure>`
        : "";
      return `
        <article class="card" style="background:${bg}">
          <div class="meta"><span>Week ${m.week}${moodIcon ? ` ${moodIcon}` : ""}</span><span>${escapeHtmlText(formatLongDate(m.date))}</span></div>
          ${img}
          ${head}
          ${body}
          ${voiceTag}
        </article>`;
    }).join("\n");

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${title} — 2027 Yearbook</title>
<style>
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Georgia, "Times New Roman", serif; color: #222426; background: #fff; }
  .cover { text-align: center; padding: 14mm 8mm 10mm; border-bottom: 1px solid #d9d4cb; margin-bottom: 10mm; }
  .eyebrow { font-family: -apple-system, BlinkMacSystemFont, sans-serif; font-size: 10px; letter-spacing: 0.28em; color: #7a736a; text-transform: uppercase; }
  h1 { font-size: 36px; font-weight: 500; font-style: italic; margin: 8px 0 6px; letter-spacing: -0.02em; }
  .sub { font-family: -apple-system, BlinkMacSystemFont, sans-serif; font-size: 12px; color: #67615a; margin: 0; }
  .grid { display: block; column-count: 2; column-gap: 10mm; }
  .card { break-inside: avoid; page-break-inside: avoid; border: 1px solid rgba(34,36,38,0.14); border-radius: 10px; padding: 12px 14px; margin: 0 0 8mm; }
  .meta { display: flex; justify-content: space-between; font-family: -apple-system, BlinkMacSystemFont, sans-serif; font-size: 9.5px; letter-spacing: 0.04em; text-transform: uppercase; color: #635c53; border-bottom: 1px dashed rgba(34,36,38,0.16); padding-bottom: 6px; margin-bottom: 8px; }
  figure { margin: 0 0 9px; padding: 4px 4px 10px; background: #fff; border: 1px solid rgba(34,36,38,0.12); border-radius: 4px; }
  figure img { display: block; width: 100%; max-height: 78mm; object-fit: cover; border-radius: 2px; }
  h3 { font-size: 15px; font-weight: 600; margin: 0 0 5px; color: #201c17; }
  p { font-family: -apple-system, BlinkMacSystemFont, sans-serif; font-size: 11px; line-height: 1.55; margin: 0; color: #312c26; }
  @media (max-width: 560px) { .grid { column-count: 1; } }
</style>
</head>
<body>
  <header class="cover">
    <div class="eyebrow">2027 Memory Jar</div>
    <h1>${title}</h1>
    <p class="sub">${sorted.length} ${sorted.length === 1 ? "memory" : "memories"} · ${totalPhotos} ${totalPhotos === 1 ? "photo" : "photos"}</p>
  </header>
  <main class="grid">${cardsHtml}</main>
</body>
</html>`;
  }

  function exportYearbookPdf() {
    if (memories.length === 0) {
      showToast("Add at least one memory first.");
      return;
    }
    const html = buildYearbookHtml();
    const jobName = `${(settings.ownerName || "Glimpse").replace(/[^a-zA-Z0-9_-]+/g, "-")}-2027-Yearbook`;
    if (window.AndroidBridge && typeof window.AndroidBridge.printYearbookHtml === "function") {
      window.AndroidBridge.printYearbookHtml(html, jobName);
      return;
    }
    // Web / iOS fallback: printable hidden iframe so no extra PDF library is needed
    const frame = document.createElement("iframe");
    frame.style.position = "fixed";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";
    document.body.appendChild(frame);
    const doc = frame.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(frame);
      showToast("Couldn't open PDF preview.");
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } catch {
        showToast("Couldn't open PDF preview.");
      }
      setTimeout(() => {
        if (frame.parentNode) frame.parentNode.removeChild(frame);
      }, 2500);
    }, 280);
  }

  // ---------------- Settings & Backup ----------------
  function openSettings() {
    els.settingsOwnerInput.value = settings.ownerName;
    buildWorldAndCatPickers();
    syncWorldAndCatPickerUI();
    els.settingsModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    window.GlimpseFeatures?.onSettingsOpened?.();
    refreshStorageStatsUI();
  }

  function closeSettings() {
    els.settingsModal.classList.add("hidden");
    if (els.jarDrawer.classList.contains("hidden") && els.readerModal.classList.contains("hidden")) {
      document.body.style.overflow = "";
    }
  }

  async function exportBackup() {
    const portableMemories = memories.map((m) => ({
      ...m,
      imageDataUrl: m.imageDataUrl ? resolveExportDataUrl(m.imageDataUrl) : null,
      audioDataUrl: m.audioDataUrl ? resolveExportDataUrl(m.audioDataUrl) : null,
    }));
    const payload = {
      app: "2027-memory-jar",
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      memories: portableMemories,
    };
    const json = JSON.stringify(payload, null, 2);
    const filename = `memory-jar-2027-${toISODate(new Date())}.json`;
    if (window.AndroidBridge && typeof window.AndroidBridge.saveBackupJson === "function") {
      window.AndroidBridge.saveBackupJson(filename, json);
      return;
    }
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Backup exported.");
  }

  async function importBackup(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const incoming = Array.isArray(parsed) ? parsed : parsed.memories;
      if (!Array.isArray(incoming)) throw new Error("Invalid format");

      let importedCount = 0;
      for (const m of incoming) {
        if (!m || (!m.text && !m.imageDataUrl && !m.audioDataUrl)) continue;
        await putMemory({
          id: m.id || `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          week: Math.min(52, Math.max(1, Number(m.week) || 1)),
          date: m.date || "2027-01-01",
          title: typeof m.title === "string" ? m.title : "",
          text: typeof m.text === "string" ? m.text : "",
          paperTone: PAPER_HEX[m.paperTone] ? m.paperTone : NOTE_KEYS[Math.floor(Math.random() * NOTE_KEYS.length)],
          foldStyle: FOLD_STYLES.includes(m.foldStyle) ? m.foldStyle : "folded",
          imageDataUrl: typeof m.imageDataUrl === "string" ? m.imageDataUrl : null,
          mood: typeof m.mood === "string" ? m.mood : "",
          sealed: Boolean(m.sealed),
          audioDataUrl: typeof m.audioDataUrl === "string" ? m.audioDataUrl : null,
          audioDuration: Number(m.audioDuration) || 0,
          createdAt: Number(m.createdAt) || Date.now(),
          updatedAt: Number(m.updatedAt) || Date.now(),
          seed: Number(m.seed) || Math.floor(Math.random() * 100000),
        });
        importedCount++;
      }

      if (parsed.settings?.ownerName || parsed.settings?.tagText) {
        const nextSet = {};
        if (parsed.settings.ownerName) nextSet.ownerName = parsed.settings.ownerName;
        if (parsed.settings.tagText) nextSet.tagText = parsed.settings.tagText;
        settings = saveSettings(nextSet);
        applySettingsUI();
      }

      const prevCount = memories.length;
      memories = await getAllMemories();
      jarScene.syncMemories(memories);
      updateStatusUI();
      syncWorldAndCatUnlocks({ prevCount, silent: false });
      if (!els.jarDrawer.classList.contains("hidden")) renderDrawer();
      closeSettings();
      showToast(`Imported ${importedCount} memories.`);
    } catch {
      showToast("Couldn't read that backup file.");
    }
  }

  async function emptyJar() {
    if (memories.length === 0) {
      showToast("Your jar is already empty.");
      return;
    }
    const ok = await (window.GlimpseFeatures?.confirmAction
      ? window.GlimpseFeatures.confirmAction({
          title: "Empty entire jar?",
          message: "All memories, photos, and voice notes will be permanently removed. Export a backup first if you'd like to keep them.",
          confirmLabel: "Empty jar",
          cancelLabel: "Cancel",
          tone: "danger",
        })
      : Promise.resolve(window.confirm("Remove all memories from your jar? Consider exporting a backup first.")));
    if (!ok) return;
    await clearAllMemories();
    memories = [];
    jarScene.syncMemories([]);
    updateStatusUI();
    syncWorldAndCatUnlocks({ silent: true });
    if (!els.jarDrawer.classList.contains("hidden")) renderDrawer();
    closeSettings();
    showToast("Jar emptied.");
  }

  // ---------------- Shake-to-Draw Random Memory ----------------
  let pendingShakeRevealTimer = null;

  function scheduleShakeRandomReveal(delayMs = 620) {
    const overlayOpen =
      (els.guideModal && !els.guideModal.classList.contains("hidden")) ||
      (els.composerModal && !els.composerModal.classList.contains("hidden")) ||
      !els.jarDrawer.classList.contains("hidden") ||
      !els.readerModal.classList.contains("hidden") ||
      !els.settingsModal.classList.contains("hidden") ||
      !els.photoLightbox.classList.contains("hidden");
    if (overlayOpen || isAnimatingDrop || isPickingRandom) return;

    if (memories.length === 0) {
      showToast("Your jar is empty — tap Add note first.");
      return;
    }

    if (pendingShakeRevealTimer) return;
    pendingShakeRevealTimer = setTimeout(() => {
      pendingShakeRevealTimer = null;
      const stillOpen =
        (els.guideModal && !els.guideModal.classList.contains("hidden")) ||
        (els.composerModal && !els.composerModal.classList.contains("hidden")) ||
        !els.jarDrawer.classList.contains("hidden") ||
        !els.readerModal.classList.contains("hidden") ||
        !els.settingsModal.classList.contains("hidden") ||
        !els.photoLightbox.classList.contains("hidden");
      if (!stillOpen && !isAnimatingDrop && !isPickingRandom && memories.length > 0) {
        pickRandomMemory();
      }
    }, delayMs);
  }

  // ---------------- Initialize Jar Canvas & Events ----------------
  const jarHoverHintEl = document.getElementById("jar-hover-hint");
  let jarOpenTimer = null;
  const jarScene = new MemoryJarScene(els.jarCanvas, {
    onJarClick: () => {
      // Defer past Android WebView's pointerup -> click cycle so no phantom tap hits a card inside.
      if (jarOpenTimer) return;
      jarOpenTimer = setTimeout(() => {
        jarOpenTimer = null;
        openDrawer();
      }, 65);
    },
    onPresetChange: (preset) => {
      document.querySelectorAll(".dock-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.preset === preset);
      });
    },
    onHoverZoneChange: (zone) => {
      if (!els.jarViewport || !jarHoverHintEl) return;
      const isTouch = Boolean(window.__MGJ_IS_TOUCH);
      if (zone === "lid") {
        jarHoverHintEl.textContent = isTouch ? "tap lid to open jar" : "click lid to open jar";
        els.jarViewport.classList.add("hint-active");
      } else if (zone === "jar") {
        jarHoverHintEl.textContent = isTouch ? "shake phone for a random card" : "drag jar to shake · click to open";
        els.jarViewport.classList.add("hint-active");
      } else if (zone === "cat") {
        jarHoverHintEl.textContent = isTouch ? "hai! tap to pet" : "hai! click to pet";
        els.jarViewport.classList.add("hint-active");
      } else {
        els.jarViewport.classList.remove("hint-active");
        jarHoverHintEl.textContent = isTouch ? "shake phone for a random card" : "click lid to open · drag jar to shake";
      }
    },
    onCatPetAudio: () => {
      sound.playCatMeow();
      window.AndroidBridge?.hapticLight?.();
    },
    onBallBounceAudio: () => {
      window.AndroidBridge?.hapticLight?.();
    },
    onJarShakeAudio: (intensity) => {
      sound.playPaperRustle(0.14, 0.028 + intensity * 0.036);
      if (intensity > 0.35) window.AndroidBridge?.hapticTick?.();
    },
    onJarSettleAudio: () => {
      sound.playGlassClink(430, 0.024);
      window.AndroidBridge?.hapticLight?.();
    },
  });

  function updateSunBackdrop(deg) {
    if (!els.jarDrawer.classList.contains("hidden")) return;
    const pct = 14 + (Number(deg) / 180) * 76;
    if (Math.abs(pct - lastSunPct) < 0.25) return;
    lastSunPct = pct;
    document.documentElement.style.setProperty("--sun-pos", `${pct.toFixed(2)}%`);
  }

  jarScene.onSunAutoTick = (deg) => {
    updateSunBackdrop(deg);
  };

  function bindEvents() {
    if (els.jarViewport) {
      jarHoverHintEl.textContent = "click lid to open · drag to shake";
    }
    // Owner name inline trigger -> settings modal focused on name
    els.ownerNameBtn.addEventListener("click", () => {
      openSettings();
      setTimeout(() => {
        els.settingsOwnerInput.focus();
        els.settingsOwnerInput.select();
      }, 60);
    });

    els.saveOwnerBtn.addEventListener("click", () => {
      const val = els.settingsOwnerInput.value.trim() || "Glimpse";
      settings = saveSettings({ ownerName: val });
      applySettingsUI();
      showToast("Jar renamed.");
      closeSettings();
    });

    // Unlock celebration modal actions
    els.unlockApplyBtn?.addEventListener("click", () => closeUnlockModal(true));
    els.unlockLaterBtn?.addEventListener("click", () => closeUnlockModal(false));
    els.unlockModal?.addEventListener("click", (e) => {
      if (e.target === els.unlockModal) closeUnlockModal(false);
    });

    // Sound toggle
    els.soundToggle.addEventListener("click", () => {
      settings = saveSettings({ soundEnabled: !settings.soundEnabled });
      applySettingsUI();
      if (settings.soundEnabled) sound.playGlassClink(680, 0.025);
    });

    // Open / close blurred note composer modal
    if (els.openComposerBtn) {
      els.openComposerBtn.addEventListener("click", () => openComposer());
    }
    if (els.closeComposerBtn) {
      els.closeComposerBtn.addEventListener("click", () => closeComposer());
    }
    if (els.composerModal) {
      els.composerModal.addEventListener("click", (e) => {
        if (e.target === els.composerModal || e.target.classList?.contains("composer-section")) {
          closeComposer();
        }
      });
    }

    // Custom pastel-matched Date & Week pickers (replaces native Android popups)
    if (els.noteDateBtn) {
      els.noteDateBtn.addEventListener("click", () => openDatePicker("composer"));
    }
    if (els.editDateBtn) {
      els.editDateBtn.addEventListener("click", () => openDatePicker("edit"));
    }
    if (els.editWeekBtn) {
      els.editWeekBtn.addEventListener("click", () => openWeekPicker("edit"));
    }
    if (els.datePrevMonth) {
      els.datePrevMonth.addEventListener("click", () => {
        datePickerViewMonth--;
        if (datePickerViewMonth < 0) { datePickerViewMonth = 11; datePickerViewYear--; }
        renderDatePickerCalendar();
      });
    }
    if (els.dateNextMonth) {
      els.dateNextMonth.addEventListener("click", () => {
        datePickerViewMonth++;
        if (datePickerViewMonth > 11) { datePickerViewMonth = 0; datePickerViewYear++; }
        renderDatePickerCalendar();
      });
    }
    if (els.dateTodayBtn) {
      els.dateTodayBtn.addEventListener("click", () => applyPickedDate(toISODate(new Date())));
    }
    if (els.dateCancelBtn) {
      els.dateCancelBtn.addEventListener("click", closeDatePicker);
    }
    if (els.customDateModal) {
      els.customDateModal.addEventListener("click", (e) => {
        if (e.target === els.customDateModal) closeDatePicker();
      });
    }
    if (els.weekPickerCloseBtn) {
      els.weekPickerCloseBtn.addEventListener("click", closeWeekPicker);
    }
    if (els.customWeekModal) {
      els.customWeekModal.addEventListener("click", (e) => {
        if (e.target === els.customWeekModal) closeWeekPicker();
      });
    }

    // Custom pastel-matched week dropdown + date sync
    if (els.weekDropdownBtn && els.weekDropdownMenu) {
      els.weekDropdownBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (els.weekDropdownMenu.classList.contains("hidden")) openWeekDropdown();
        else closeWeekDropdown();
      });
      document.addEventListener("click", (e) => {
        if (els.weekSelectShell && !els.weekSelectShell.contains(e.target)) {
          closeWeekDropdown();
        }
      });
    }
    els.weekSelect.addEventListener("change", () => {
      syncWeekDisplay(Number(els.weekSelect.value));
    });

    els.noteDate.addEventListener("change", () => {
      const d = new Date(els.noteDate.value + "T00:00:00");
      if (!Number.isNaN(d.getTime()) && d.getFullYear() === YEAR) {
        const start = new Date(YEAR, 0, 1);
        const week = Math.min(52, Math.max(1, Math.floor((d - start) / (7 * 86400000)) + 1));
        els.weekSelect.value = String(week);
        syncWeekDisplay(week);
      }
    });

    // Char counter
    els.noteText.addEventListener("input", () => {
      els.charCounter.textContent = `${els.noteText.value.length} / 1200`;
    });

    // Ctrl/Cmd + Enter shortcut
    els.noteText.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        handlePutInJar();
      }
    });

    // Photo input & drag-and-drop on note card
    els.addPhotoBtn.addEventListener("click", () => els.photoInput.click());
    els.photoInput.addEventListener("change", () => {
      const file = els.photoInput.files?.[0];
      if (file) handleComposerPhoto(file);
    });
    els.removePhotoBtn.addEventListener("click", clearComposerPhoto);

    let dragDepth = 0;
    els.noteCard.addEventListener("dragenter", (e) => {
      e.preventDefault();
      dragDepth++;
      els.noteCard.classList.add("drag-over");
    });
    els.noteCard.addEventListener("dragover", (e) => {
      e.preventDefault();
    });
    els.noteCard.addEventListener("dragleave", () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) els.noteCard.classList.remove("drag-over");
    });
    els.noteCard.addEventListener("drop", (e) => {
      e.preventDefault();
      dragDepth = 0;
      els.noteCard.classList.remove("drag-over");
      const file = e.dataTransfer?.files?.[0];
      if (file) handleComposerPhoto(file);
    });

    // Paper shade swatches in composer
    els.noteCard.querySelectorAll(".tone-swatch").forEach((sw) => {
      sw.addEventListener("click", () => {
        selectedTone = sw.dataset.tone;
        els.noteCard.dataset.tone = selectedTone;
        els.noteCard.querySelectorAll(".tone-swatch").forEach((other) => {
          const active = other === sw;
          other.classList.toggle("active", active);
          other.setAttribute("aria-checked", String(active));
        });
      });
    });

    // Submit note
    els.putInJarBtn.addEventListener("click", handlePutInJar);

    // Drawer controls (capture-phase guard blocks Android ghost-clicks right as the drawer appears)
    els.jarDrawer.addEventListener("click", (e) => {
      if (performance.now() - drawerOpenedAt < 380) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
    els.closeDrawerBtn.addEventListener("click", closeDrawer);
    els.jarDrawer.addEventListener("click", (e) => {
      if (e.target === els.jarDrawer) closeDrawer();
    });
    els.randomMemoryBtn.addEventListener("click", pickRandomMemory);
    els.emptyWriteBtn.addEventListener("click", () => {
      closeDrawer();
      setTimeout(() => openComposer(), 180);
    });
    els.drawerSettingsBtn.addEventListener("click", openSettings);

    els.searchInput.addEventListener("input", () => {
      searchQuery = els.searchInput.value;
      renderDrawer();
    });
    if (els.drawerSearchToggle && els.drawerSearchBar) {
      els.drawerSearchToggle.addEventListener("click", () => {
        const opening = els.drawerSearchBar.classList.contains("hidden");
        els.drawerSearchBar.classList.toggle("hidden", !opening);
        els.drawerSearchToggle.setAttribute("aria-expanded", String(opening));
        if (opening) {
          setTimeout(() => els.searchInput?.focus(), 40);
        } else if (searchQuery) {
          searchQuery = "";
          if (els.searchInput) els.searchInput.value = "";
          renderDrawer();
        }
      });
    }
    if (els.drawerSearchClear && els.drawerSearchBar) {
      els.drawerSearchClear.addEventListener("click", () => {
        searchQuery = "";
        if (els.searchInput) els.searchInput.value = "";
        els.drawerSearchBar.classList.add("hidden");
        els.drawerSearchToggle?.setAttribute("aria-expanded", "false");
        renderDrawer();
      });
    }

    document.querySelectorAll(".filter-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        currentFilter = chip.dataset.filter;
        document.querySelectorAll(".filter-chip").forEach((c) => c.classList.toggle("active", c === chip));
        renderDrawer();
      });
    });

    document.querySelectorAll(".view-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentView = btn.dataset.view;
        document.querySelectorAll(".view-btn").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
        renderDrawer();
      });
    });

    // Reader controls
    els.readerCloseBtn.addEventListener("click", closeReader);
    els.readerModal.addEventListener("click", (e) => {
      if (e.target === els.readerModal || e.target.classList?.contains("reader-stack-wrap")) closeReader();
    });
    els.readerEditBtn.addEventListener("click", enterEditMode);
    els.readerDeleteBtn.addEventListener("click", handleDeleteCurrent);
    els.readerPrevBtn.addEventListener("click", () => {
      if (activeReaderIndex > 0) animateReaderCardStep(-1);
    });
    els.readerNextBtn.addEventListener("click", () => {
      if (activeReaderIndex < activeReaderList.length - 1) animateReaderCardStep(1);
    });

    // Dating-app style horizontal swipe deck (native Touch Events for rock-solid Android WebView support + mouse fallback)
    let swipeStartX = 0, swipeStartY = 0, swipeLastX = 0, swipeStartTime = 0;
    let swipeActive = false, swipeLocked = false, swipeWasDragged = false;
    let swipeMouseId = null;

    const beginSwipe = (clientX, clientY, target) => {
      if (isReaderSwiping || !els.readerEditMode.classList.contains("hidden")) return false;
      if (activeReaderList.length <= 1) return false;
      if (target && target.closest("button, input, textarea, select")) return false;
      swipeStartX = swipeLastX = clientX;
      swipeStartY = clientY;
      swipeStartTime = performance.now();
      swipeActive = true;
      swipeLocked = false;
      swipeWasDragged = false;
      return true;
    };

    const moveSwipe = (clientX, clientY, rawEvent) => {
      if (!swipeActive) return;
      const dx = clientX - swipeStartX;
      const dy = clientY - swipeStartY;
      swipeLastX = clientX;

      if (!swipeLocked) {
        if (Math.hypot(dx, dy) < 8) return;
        if (Math.abs(dy) > Math.abs(dx) * 1.15) {
          swipeActive = false; // vertical scroll on long note wins
          return;
        }
        swipeLocked = true;
        swipeWasDragged = true;
        if (els.readerShell) {
          els.readerShell.style.animation = "none";
          els.readerShell.style.transition = "none";
        }
        if (els.readerPeekCard) els.readerPeekCard.style.transition = "none";
      }

      if (rawEvent && rawEvent.cancelable) rawEvent.preventDefault();

      const canPrev = activeReaderIndex > 0;
      const canNext = activeReaderIndex < activeReaderList.length - 1;
      let effX = dx;
      if ((dx < 0 && !canNext) || (dx > 0 && !canPrev)) {
        effX = dx * 0.28; // rubber-band edge resistance
      }
      const rot = Math.max(-16, Math.min(16, effX * 0.052));
      const liftY = Math.min(18, Math.abs(effX) * 0.05);
      if (els.readerShell) {
        els.readerShell.style.transform = `translate3d(${effX.toFixed(1)}px, ${liftY.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`;
      }
      if (els.readerPeekCard && !els.readerPeekCard.classList.contains("hidden")) {
        const prog = Math.min(1, Math.abs(effX) / 130);
        const sc = 0.955 + prog * 0.045;
        const pRot = (1 - prog) * 2.2;
        const pY = (1 - prog) * 8;
        els.readerPeekCard.style.transform = `translate3d(0, ${pY.toFixed(1)}px, 0) scale(${sc.toFixed(3)}) rotate(${pRot.toFixed(2)}deg)`;
      }
    };

    const endSwipe = () => {
      if (!swipeActive) return;
      swipeActive = false;
      const dx = swipeLastX - swipeStartX;
      const dt = Math.max(1, performance.now() - swipeStartTime);
      const vx = dx / dt;

      if (!swipeLocked) return;
      swipeLocked = false;

      const canPrev = activeReaderIndex > 0;
      const canNext = activeReaderIndex < activeReaderList.length - 1;
      const goNext = (dx < -64 || (dx < -28 && vx < -0.36)) && canNext;
      const goPrev = (dx > 64 || (dx > 28 && vx > 0.36)) && canPrev;

      if (goNext) {
        animateReaderCardStep(1);
      } else if (goPrev) {
        animateReaderCardStep(-1);
      } else {
        if (els.readerShell) {
          els.readerShell.style.transition = "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)";
          els.readerShell.style.transform = "translate3d(0, 0, 0) rotate(0deg)";
        }
        if (els.readerPeekCard) {
          els.readerPeekCard.style.transition = "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)";
          els.readerPeekCard.style.transform = "";
        }
        setTimeout(resetReaderSwipeTransform, 230);
      }
      setTimeout(() => { swipeWasDragged = false; }, 140);
    };

    const swipeTarget = els.readerShell?.parentElement || els.readerModal;
    if (swipeTarget) {
      swipeTarget.addEventListener("touchstart", (e) => {
        if (e.touches.length !== 1) return;
        const t = e.touches[0];
        beginSwipe(t.clientX, t.clientY, e.target);
      }, { passive: true });

      swipeTarget.addEventListener("touchmove", (e) => {
        if (!swipeActive || e.touches.length !== 1) return;
        const t = e.touches[0];
        moveSwipe(t.clientX, t.clientY, e);
      }, { passive: false });

      swipeTarget.addEventListener("touchend", () => endSwipe(), { passive: true });
      swipeTarget.addEventListener("touchcancel", () => endSwipe(), { passive: true });

      // Mouse drag fallback for desktop / emulator mouse testing
      swipeTarget.addEventListener("pointerdown", (e) => {
        if (e.pointerType !== "mouse") return;
        if (beginSwipe(e.clientX, e.clientY, e.target)) {
          swipeMouseId = e.pointerId;
        }
      });
      window.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse" || swipeMouseId !== e.pointerId) return;
        moveSwipe(e.clientX, e.clientY, e);
      });
      window.addEventListener("pointerup", (e) => {
        if (e.pointerType !== "mouse" || swipeMouseId !== e.pointerId) return;
        swipeMouseId = null;
        endSwipe();
      });
    }

    // Photo lightbox zoom (ignore right after a horizontal card swipe!)
    els.readerPhotoWrap.addEventListener("click", () => {
      if (swipeWasDragged || !els.readerPhoto.src) return;
      els.lightboxImg.src = els.readerPhoto.src;
      els.photoLightbox.classList.remove("hidden");
    });
    els.photoLightbox.addEventListener("click", () => {
      els.photoLightbox.classList.add("hidden");
    });

    // Edit controls inside reader
    els.editCancelBtn.addEventListener("click", exitEditMode);
    els.editSaveBtn.addEventListener("click", saveEdit);
    els.editChangePhotoBtn.addEventListener("click", () => els.editPhotoInput.click());
    els.editPhotoInput.addEventListener("change", async () => {
      const file = els.editPhotoInput.files?.[0];
      if (!file) return;
      try {
        editPendingPhoto = await compressImageFile(file, 1200, 0.84);
        els.editRemovePhotoBtn.classList.remove("hidden");
        if (els.editChangePhotoLabel) els.editChangePhotoLabel.textContent = "Photo selected";
        showToast("New photo ready — click Save changes.");
      } catch {
        showToast("Couldn't read that photo.");
      }
    });
    els.editRemovePhotoBtn.addEventListener("click", () => {
      editPendingPhoto = null;
      els.editRemovePhotoBtn.classList.add("hidden");
      if (els.editChangePhotoLabel) els.editChangePhotoLabel.textContent = "Add photo";
      showToast("Photo will be removed on save.");
    });
    els.editToneSwatches.querySelectorAll(".tone-swatch").forEach((sw) => {
      sw.addEventListener("click", () => {
        editSelectedTone = sw.dataset.tone;
        els.readerCard.dataset.tone = editSelectedTone;
        if (els.readerShell) els.readerShell.dataset.tone = editSelectedTone;
        els.editToneSwatches.querySelectorAll(".tone-swatch").forEach((o) => {
          const active = o === sw;
          o.classList.toggle("active", active);
          o.setAttribute("aria-checked", String(active));
        });
      });
    });

    // Settings controls
    els.settingsBtn.addEventListener("click", openSettings);
    els.closeSettingsBtn.addEventListener("click", closeSettings);
    els.settingsModal.addEventListener("click", (e) => {
      if (e.target === els.settingsModal) closeSettings();
    });
    if (els.exportPdfBtn) {
      els.exportPdfBtn.addEventListener("click", exportYearbookPdf);
    }
    els.exportBtn.addEventListener("click", exportBackup);
    els.importBtn.addEventListener("click", () => els.importInput.click());
    els.importInput.addEventListener("change", () => {
      const file = els.importInput.files?.[0];
      if (file) importBackup(file);
      els.importInput.value = "";
    });
    els.clearJarBtn.addEventListener("click", emptyJar);

    // Interactive Welcome & User Guide controls
    if (els.openGuideBtn) {
      els.openGuideBtn.addEventListener("click", () => openGuide(0));
    }
    if (els.guideSkipBtn) {
      els.guideSkipBtn.addEventListener("click", closeGuide);
    }
    if (els.guideModal) {
      els.guideModal.addEventListener("click", (e) => {
        if (e.target === els.guideModal) closeGuide();
      });
    }
    if (els.guidePrevBtn) {
      els.guidePrevBtn.addEventListener("click", () => {
        if (guideIndex > 0) {
          guideIndex--;
          sound.playPaperRustle(0.08, 0.025);
          renderGuideSlide();
        }
      });
    }
    if (els.guideNextBtn) {
      els.guideNextBtn.addEventListener("click", () => {
        if (guideIndex < GUIDE_SLIDES.length - 1) {
          guideIndex++;
          sound.playPaperRustle(0.09, 0.028);
          renderGuideSlide();
        } else {
          closeGuide();
          window.AndroidBridge?.hapticLight?.();
        }
      });
    }
    // Finger swipe support between guide slides
    if (els.guideSheet) {
      let gx0 = 0, gy0 = 0, gTracking = false;
      els.guideSheet.addEventListener("touchstart", (e) => {
        if (e.touches.length !== 1 || e.target.closest("button")) return;
        gx0 = e.touches[0].clientX;
        gy0 = e.touches[0].clientY;
        gTracking = true;
      }, { passive: true });
      els.guideSheet.addEventListener("touchend", (e) => {
        if (!gTracking) return;
        gTracking = false;
        const t = e.changedTouches[0];
        const dx = t.clientX - gx0;
        const dy = t.clientY - gy0;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
          if (dx < 0 && guideIndex < GUIDE_SLIDES.length - 1) {
            guideIndex++;
            sound.playPaperRustle(0.08, 0.025);
            renderGuideSlide();
          } else if (dx > 0 && guideIndex > 0) {
            guideIndex--;
            sound.playPaperRustle(0.08, 0.025);
            renderGuideSlide();
          }
        }
      }, { passive: true });
    }

    // Global keyboard navigation
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (els.guideModal && !els.guideModal.classList.contains("hidden")) {
          closeGuide();
        } else if (els.customDateModal && !els.customDateModal.classList.contains("hidden")) {
          closeDatePicker();
        } else if (els.customWeekModal && !els.customWeekModal.classList.contains("hidden")) {
          closeWeekPicker();
        } else if (els.weekDropdownMenu && !els.weekDropdownMenu.classList.contains("hidden")) {
          closeWeekDropdown();
        } else if (!els.photoLightbox.classList.contains("hidden")) {
          els.photoLightbox.classList.add("hidden");
        } else if (!els.settingsModal.classList.contains("hidden")) {
          closeSettings();
        } else if (els.composerModal && !els.composerModal.classList.contains("hidden")) {
          closeComposer();
        } else if (!els.readerModal.classList.contains("hidden")) {
          closeReader();
        } else if (!els.jarDrawer.classList.contains("hidden")) {
          closeDrawer();
        }
      } else if (!els.readerModal.classList.contains("hidden") && els.readerEditMode.classList.contains("hidden")) {
        if (e.key === "ArrowLeft" && activeReaderIndex > 0) {
          activeReaderIndex--;
          renderReader();
        } else if (e.key === "ArrowRight" && activeReaderIndex < activeReaderList.length - 1) {
          activeReaderIndex++;
          renderReader();
        }
      }
    });
  }

  // ---------------- Boot ----------------
  async function init() {
    applySettingsUI();
    populateWeekSelect(els.weekSelect);
    populateWeekSelect(els.editWeekSelect);
    populateWeekDropdownMenu();

    syncComposerToToday(true);

    updateCountdown();
    setInterval(updateCountdown, 60000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) updateCountdown();
    });

    bindEvents();

    memories = await getAllMemories();

    // Fresh new-user release starts with a completely empty jar (0 notes, 0 photos, NO cat until 1st note).
    jarScene.syncMemories(memories);
    updateStatusUI();
    syncWorldAndCatUnlocks({ silent: true });

    // Auto-show the interactive welcome guide on first launch for new users
    try {
      if (!localStorage.getItem(GUIDE_SEEN_KEY)) {
        setTimeout(() => openGuide(0), 120);
      }
    } catch {
      // ignore storage errors
    }
  }

  // Hooks for Android native shell (back button, accelerometer shake, lifecycle, toasts)
  window.MemoryJar.scene = jarScene;
  window.MemoryJar.showToast = showToast;
  window.MemoryJar.updateCountdown = updateCountdown;
  window.MemoryJar.openComposer = openComposer;
  window.MemoryJar.closeComposer = closeComposer;
  window.MemoryJar.openGuide = openGuide;
  window.MemoryJar.triggerPhoneShake = (strength = 1.85) => {
    const overlayOpen =
      (els.guideModal && !els.guideModal.classList.contains("hidden")) ||
      (els.composerModal && !els.composerModal.classList.contains("hidden")) ||
      !els.jarDrawer.classList.contains("hidden") ||
      !els.readerModal.classList.contains("hidden") ||
      !els.settingsModal.classList.contains("hidden") ||
      !els.photoLightbox.classList.contains("hidden");
    if (overlayOpen || isAnimatingDrop || isPickingRandom) return false;
    jarScene.shake(Math.max(1.25, Math.min(2.6, Number(strength) || 1.85)));
    sound.playShake();
    scheduleShakeRandomReveal(640);
    return true;
  };
  window.MemoryJar.handleBack = () => {
    if (window.GlimpseFeatures?.handleBack?.()) return true;
    if (els.unlockModal && !els.unlockModal.classList.contains("hidden")) {
      closeUnlockModal(false);
      return true;
    }
    if (els.guideModal && !els.guideModal.classList.contains("hidden")) {
      closeGuide();
      return true;
    }
    if (els.customDateModal && !els.customDateModal.classList.contains("hidden")) {
      closeDatePicker();
      return true;
    }
    if (els.customWeekModal && !els.customWeekModal.classList.contains("hidden")) {
      closeWeekPicker();
      return true;
    }
    if (els.weekDropdownMenu && !els.weekDropdownMenu.classList.contains("hidden")) {
      closeWeekDropdown();
      return true;
    }
    if (!els.photoLightbox.classList.contains("hidden")) {
      els.photoLightbox.classList.add("hidden");
      return true;
    }
    if (!els.settingsModal.classList.contains("hidden")) {
      closeSettings();
      return true;
    }
    if (els.composerModal && !els.composerModal.classList.contains("hidden")) {
      closeComposer();
      return true;
    }
    if (!els.readerModal.classList.contains("hidden")) {
      if (!els.readerEditMode.classList.contains("hidden")) {
        exitEditMode();
      } else {
        closeReader();
      }
      return true;
    }
    if (!els.jarDrawer.classList.contains("hidden")) {
      closeDrawer();
      return true;
    }
    return false;
  };

  // Prominent main-screen update checker (zero telemetry, offline-safe).
  // Checks Render CDN first, falls back to raw GitHub, and re-checks on every app open/resume.
  const UPDATE_MANIFEST_URLS = [
    "https://glimpseapp.onrender.com/version.json",
    "https://raw.githubusercontent.com/fatih-ali/GlimpseApp/main/version.json",
  ];
  const RELEASES_PAGE_URL = "https://github.com/fatih-ali/GlimpseApp/releases/latest";
  const appVersionLabel = document.getElementById("app-version-label");
  const checkUpdateBtn = document.getElementById("check-update-btn");
  const updateBanner = document.getElementById("update-banner");
  const updateBannerTitle = document.getElementById("update-banner-title");
  const updateBannerSub = document.getElementById("update-banner-sub");
  const updateDownloadBtn = document.getElementById("update-download-btn");
  const updateDismissBtn = document.getElementById("update-dismiss-btn");
  let pendingUpdateUrl = RELEASES_PAGE_URL;
  let pendingUpdateVersion = "";
  let lastAutoCheckMs = 0;

  function getInstalledVersion() {
    const ab = window.AndroidBridge;
    if (ab && typeof ab.getAppVersionCode === "function") {
      return {
        isAndroidNative: true,
        code: Number(ab.getAppVersionCode()) || 1,
        name: (typeof ab.getAppVersionName === "function" && ab.getAppVersionName()) || "1.0.0",
      };
    }
    return { isAndroidNative: false, code: 1, name: "1.0.0" };
  }

  function triggerUpdateDownload() {
    const ab = window.AndroidBridge;
    if (ab && typeof ab.downloadApkUpdate === "function" && /\.apk(\?|$)/i.test(pendingUpdateUrl)) {
      ab.downloadApkUpdate(pendingUpdateUrl, pendingUpdateVersion || "latest");
      return;
    }
    const target = /^https:\/\//.test(String(pendingUpdateUrl || "")) ? pendingUpdateUrl : RELEASES_PAGE_URL;
    if (ab && typeof ab.openExternalUrl === "function") {
      ab.openExternalUrl(target);
      return;
    }
    window.open(target, "_blank", "noopener,noreferrer");
  }

  async function fetchUpdateManifest() {
    for (const base of UPDATE_MANIFEST_URLS) {
      try {
        const res = await fetch(`${base}?t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) return await res.json();
      } catch {
        // try next source
      }
    }
    return null;
  }

  async function checkForAppUpdate(opts = {}) {
    const manual = Boolean(opts.manual);
    const current = getInstalledVersion();
    if (!manual && !current.isAndroidNative) return;
    if (!manual && Date.now() - lastAutoCheckMs < 30000) return;
    if (!manual) lastAutoCheckMs = Date.now();

    if (appVersionLabel) appVersionLabel.textContent = `v${current.name}`;
    if (manual && checkUpdateBtn) {
      checkUpdateBtn.disabled = true;
      checkUpdateBtn.textContent = "Checking…";
    }
    try {
      const data = await fetchUpdateManifest();
      if (!data) throw new Error("fetch_failed");
      const latestCode = Number(data.versionCode) || 0;
      const latestName = String(data.versionName || "").trim() || `${latestCode}`;
      const downloadUrl = (current.isAndroidNative && data.androidApkUrl)
        ? String(data.androidApkUrl)
        : String(data.releaseUrl || RELEASES_PAGE_URL);
      if (latestCode > current.code) {
        pendingUpdateUrl = downloadUrl;
        pendingUpdateVersion = latestName;
        if (updateBannerTitle) updateBannerTitle.textContent = `Glimpse v${latestName} available`;
        if (updateBannerSub) updateBannerSub.textContent = String(data.notes || "Tap Update now — all your memories stay safe.");
        if (updateBanner) updateBanner.classList.remove("hidden");
        if (manual && typeof showToast === "function") showToast(`Update v${latestName} is ready`);
      } else if (manual && typeof showToast === "function") {
        showToast(`You're up to date (v${current.name})`);
      }
    } catch {
      if (manual && typeof showToast === "function") showToast("Couldn't check for updates right now");
    } finally {
      if (manual && checkUpdateBtn) {
        checkUpdateBtn.disabled = false;
        checkUpdateBtn.textContent = "Check for updates";
      }
    }
  }

  if (appVersionLabel) appVersionLabel.textContent = `v${getInstalledVersion().name}`;
  if (checkUpdateBtn) {
    checkUpdateBtn.addEventListener("click", () => checkForAppUpdate({ manual: true }));
  }
  if (updateDownloadBtn) {
    updateDownloadBtn.addEventListener("click", () => {
      triggerUpdateDownload();
      if (updateBanner) updateBanner.classList.add("hidden");
    });
  }
  if (updateDismissBtn) {
    updateDismissBtn.addEventListener("click", () => {
      if (updateBanner) updateBanner.classList.add("hidden");
    });
  }
  if (getInstalledVersion().isAndroidNative) {
    setTimeout(() => checkForAppUpdate({ manual: false }), 700);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) checkForAppUpdate({ manual: false });
    });
  }

  // Wire per-note seal button inside Reader header
  const readerSealBtn = document.getElementById("reader-seal-btn");
  if (readerSealBtn) {
    readerSealBtn.addEventListener("click", async () => {
      const mem = activeReaderList[activeReaderIndex];
      if (!mem) return;
      const ok = await (window.GlimpseFeatures?.confirmAction
        ? window.GlimpseFeatures.confirmAction({
            title: "Seal until Dec 31, 2027?",
            message: "This memory will stay hidden behind a wax seal until the end of 2027.",
            confirmLabel: "Seal note",
            cancelLabel: "Not yet",
            tone: "seal",
          })
        : Promise.resolve(window.confirm("Lock this memory until Dec 31, 2027? It will stay sealed in your jar until the end of the year.")));
      if (!ok) return;
      try {
        const updated = await putMemory({ ...mem, sealed: true, updatedAt: Date.now() });
        const mIdx = memories.findIndex((x) => x.id === updated.id);
        if (mIdx >= 0) memories[mIdx] = updated;
        activeReaderList[activeReaderIndex] = updated;
        closeReader();
        if (!els.jarDrawer.classList.contains("hidden")) renderDrawer();
        showToast("Note sealed until Dec 31, 2027.");
      } catch {
        showToast("Couldn't seal note. Please try again.");
      }
    });
  }

  init();
})();
