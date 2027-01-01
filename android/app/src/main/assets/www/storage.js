// Hybrid storage engine:
// - On Android APK: pure SQLite + compact disk-backed WebP photos (zero base64 RAM bloat,
//   survives WebView cache clears, auto-backed up via Android Auto Backup!).
// - On iOS / web: IndexedDB with localStorage fallback + compact JPEG compression.
// - Automatically migrates any existing IndexedDB memories into SQLite once on Android.

(function () {
const DB_NAME = "MemoryJar2027DB";
const DB_VERSION = 1;
const STORE_NAME = "memories";
const SETTINGS_KEY = "memory_jar_2027_settings";
const FALLBACK_KEY = "memory_jar_2027_fallback_notes";
const MIGRATED_KEY = "glimpse_native_migrated_v1";

function hasNativeStore() {
  return Boolean(
    window.AndroidBridge &&
    typeof window.AndroidBridge.hasNativeStore === "function" &&
    window.AndroidBridge.hasNativeStore()
  );
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getLegacyMemories() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const items = await txPromise(store.getAll());
    db.close();
    return items.sort((a, b) => (a.week - b.week) || (a.createdAt - b.createdAt));
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      const items = raw ? JSON.parse(raw) : [];
      return items.sort((a, b) => (a.week - b.week) || (a.createdAt - b.createdAt));
    } catch {
      return [];
    }
  }
}

async function clearLegacyMemories() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    await txPromise(tx.objectStore(STORE_NAME).clear());
    db.close();
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(FALLBACK_KEY);
  } catch {
    // ignore
  }
}

let migrationPromise = null;
async function ensureNativeMigrated() {
  if (!hasNativeStore()) return;
  if (migrationPromise) return migrationPromise;
  migrationPromise = (async () => {
    try {
      if (localStorage.getItem(MIGRATED_KEY) === "1") return;
    } catch {
      // continue safely
    }
    try {
      const legacy = await getLegacyMemories();
      const nativeExisting = JSON.parse(window.AndroidBridge.getAllMemoriesJson() || "[]");
      if (legacy.length > 0 && nativeExisting.length === 0) {
        let ok = true;
        for (const m of legacy) {
          const saved = JSON.parse(window.AndroidBridge.putMemoryJson(JSON.stringify(m)) || "{}");
          if (saved.error) { ok = false; break; }
        }
        if (ok) {
          // Only drop redundant IndexedDB copy once every record is safely inside SQLite + filesDir!
          await clearLegacyMemories();
          try { localStorage.setItem(MIGRATED_KEY, "1"); } catch {}
        }
      } else {
        try { localStorage.setItem(MIGRATED_KEY, "1"); } catch {}
      }
    } catch {
      // Never delete legacy records if migration hit any unexpected error.
    }
  })();
  return migrationPromise;
}

function loadSettings() {
  let local = {};
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    local = raw ? JSON.parse(raw) : {};
  } catch {
    local = {};
  }
  if (hasNativeStore() && typeof window.AndroidBridge.loadSettingsJson === "function") {
    try {
      const nativeRaw = window.AndroidBridge.loadSettingsJson();
      const nativeParsed = nativeRaw ? JSON.parse(nativeRaw) : {};
      local = { ...local, ...nativeParsed };
    } catch {
      // ignore
    }
  }
  const savedName = typeof local.ownerName === "string" ? local.ownerName.trim() : "";
  const isOldDefault = !savedName || savedName === "My 2027 jar" || savedName === "My jar" || savedName === "My Grateful Jar";
  const savedTag = typeof local.tagText === "string" ? local.tagText.trim() : "";
  return {
    ownerName: isOldDefault ? "Glimpse" : savedName,
    soundEnabled: local.soundEnabled !== false,
    tagText: savedTag || "2027 MEMORIES",
    yearLocked: Boolean(local.yearLocked),
    reminderEnabled: Boolean(local.reminderEnabled),
    reminderDay: Number.isInteger(local.reminderDay) ? Math.max(0, Math.min(6, local.reminderDay)) : 0,
    reminderHour: Number.isInteger(local.reminderHour) ? Math.max(0, Math.min(23, local.reminderHour)) : 20,
    reminderMinute: Number.isInteger(local.reminderMinute) ? Math.max(0, Math.min(59, local.reminderMinute)) : 0,
    pinHash: typeof local.pinHash === "string" ? local.pinHash : "",
    pinSalt: typeof local.pinSalt === "string" ? local.pinSalt : "",
    biometricEnabled: Boolean(local.biometricEnabled),
    bgTheme: typeof local.bgTheme === "string" && local.bgTheme.trim() ? local.bgTheme.trim() : "studio",
    catType: typeof local.catType === "string" && local.catType.trim() ? local.catType.trim() : "black",
  };
}

function saveSettings(partial) {
  const next = { ...loadSettings(), ...partial };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  if (hasNativeStore() && typeof window.AndroidBridge.saveSettingsJson === "function") {
    try {
      window.AndroidBridge.saveSettingsJson(JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

async function getAllMemories() {
  if (hasNativeStore()) {
    await ensureNativeMigrated();
    try {
      const items = JSON.parse(window.AndroidBridge.getAllMemoriesJson() || "[]");
      return items.sort((a, b) => (a.week - b.week) || (a.createdAt - b.createdAt));
    } catch {
      // fall through safely to legacy reader if bridge fails
    }
  }
  return getLegacyMemories();
}

async function putMemory(memory) {
  if (hasNativeStore()) {
    await ensureNativeMigrated();
    const res = JSON.parse(window.AndroidBridge.putMemoryJson(JSON.stringify(memory)) || "{}");
    if (res.error) throw new Error(res.error);
    return res;
  }
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    await txPromise(store.put(memory));
    db.close();
    return memory;
  } catch {
    const all = await getLegacyMemories();
    const idx = all.findIndex((m) => m.id === memory.id);
    if (idx >= 0) all[idx] = memory;
    else all.push(memory);
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(all));
    return memory;
  }
}

async function deleteMemory(id) {
  if (hasNativeStore()) {
    await ensureNativeMigrated();
    window.AndroidBridge.deleteMemory(String(id));
    return;
  }
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    await txPromise(tx.objectStore(STORE_NAME).delete(id));
    db.close();
  } catch {
    const all = await getLegacyMemories();
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(all.filter((m) => m.id !== id)));
  }
}

async function clearAllMemories() {
  if (hasNativeStore()) {
    await ensureNativeMigrated();
    window.AndroidBridge.clearAllMemories();
  }
  await clearLegacyMemories();
}

async function getStorageStats() {
  if (hasNativeStore() && typeof window.AndroidBridge.getStorageStatsJson === "function") {
    try {
      return JSON.parse(window.AndroidBridge.getStorageStatsJson() || "{}");
    } catch {
      // fall through
    }
  }
  const items = await getAllMemories();
  let bytes = 0;
  let photoCount = 0;
  let voiceCount = 0;
  for (const m of items) {
    bytes += (m.title?.length || 0) + (m.text?.length || 0) + 120;
    if (m.imageDataUrl) {
      photoCount++;
      bytes += Math.round(m.imageDataUrl.length * 0.75);
    }
    if (m.audioDataUrl) {
      voiceCount++;
      bytes += Math.round(m.audioDataUrl.length * 0.75);
    }
  }
  return { count: items.length, photoCount, voiceCount, bytes, engine: "indexeddb" };
}

function resolveExportDataUrl(imageUrl) {
  if (!imageUrl || typeof imageUrl !== "string") return null;
  if (imageUrl.startsWith("data:")) return imageUrl;
  if (hasNativeStore() && typeof window.AndroidBridge.readMediaDataUrl === "function") {
    const out = window.AndroidBridge.readMediaDataUrl(imageUrl);
    return out || null;
  }
  return imageUrl;
}

// Compact resize & compression (1080px @ 0.78 keeps photos crisp on phones & PDFs while ~40% smaller!)
function compressImageFile(file, maxDimension = 1080, quality = 0.78) {
  const drawToJpeg = (source, origW, origH) => {
    let width = origW;
    let height = origH;
    if (width > maxDimension || height > maxDimension) {
      const ratio = Math.min(maxDimension / width, maxDimension / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", quality);
  };

  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file, { imageOrientation: "from-image" })
      .then((bmp) => {
        try {
          return drawToJpeg(bmp, bmp.width, bmp.height);
        } finally {
          bmp.close?.();
        }
      })
      .catch(() => compressImageFileFallback(file, drawToJpeg));
  }
  return compressImageFileFallback(file, drawToJpeg);
}

function compressImageFileFallback(file, drawToJpeg) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Unsupported image format."));
      img.onload = () => {
        try {
          resolve(drawToJpeg(img, img.width, img.height));
        } catch (err) {
          reject(err);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

window.MemoryJar = window.MemoryJar || {};
window.MemoryJar.storage = {
  loadSettings,
  saveSettings,
  getAllMemories,
  putMemory,
  deleteMemory,
  clearAllMemories,
  getStorageStats,
  resolveExportDataUrl,
  compressImageFile,
};
})();
