// Interactive 3D Stylized Tinted Diorama Engine for the 2027 Memory Jar
// Exact analytical lathe-silhouette renderer for the glass jar, porcelain lid, and cork stopper:
// - ZERO polygon snapping or shimmering outlines when orbiting, dragging, or shaking
// - ZERO wireframe grid lines or choppy quad seams
// - Silky smooth multi-stop gradient glass reflections & porcelain studio shading
// - Slow, soft feathered adaptive shadows + glass caustic refraction pool
// - Permanent serene Tint aesthetic (sage-chalk-cream-ash) with soft pastel notes inside
// - Realistic hexagonal wooden pencil & playful bouncing 3D yellow smiley ball
// - Strict lid-only hover, grab-drag-to-shake & swirl/reshuffle physics

(function () {
  function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross3(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }
  function norm3(v) {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }

  function seededRandom(seed) {
    let s = (seed || 1) % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  // 2D Andrew's Monotone Chain convex hull (infinite cleanliness — zero notches, zero pretzels!)
  function convexHull2D(points) {
    if (points.length <= 3) return points;
    const pts = [...points].sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [];
    for (const p of pts) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
      lower.push(p);
    }
    const upper = [];
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
      upper.push(p);
    }
    lower.pop();
    upper.pop();
    return [...lower, ...upper];
  }

  function sampleCubicBezier(p0, p1, p2, p3, steps) {
    const out = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      out.push({
        y: mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0],
        r: Math.max(0.0005, mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1]),
      });
    }
    return out;
  }

  // Permanent serene tinted architectural palette (muted sage, chalk cream, slate ash)
  const PAL = {
    ink: "#262a2c",
    bgGlow: "rgba(232, 241, 237, 0.72)",
    slabTopLight: "#e3e8e4",
    slabSideLight: "#bcc5c0",
    slabSideDark: "#96a19c",
    slabFootDark: "#7e8985",
    coasterLight: "#eee9e0",
    coasterDark: "#cfc8be",
    tagBg: "#faf6ee",
    twine: "#756a5d",
    accent: "#b56a5c",
  };

  // ONLY THE NOTES inside the jar carry soft pastel stationery colors
  const NOTE_PALETTE = {
    blush:    { light: "#f6d7d7", dark: "#dfb7b7", ribbon: "#c28080" },
    butter:   { light: "#f9edc3", dark: "#e3d19a", ribbon: "#c2a85b" },
    sage:     { light: "#d4e9dd", dark: "#b2d1bf", ribbon: "#6e9c82" },
    sky:      { light: "#d3e4f4", dark: "#b1cae1", ribbon: "#6d94b8" },
    lavender: { light: "#e3d9f2", dark: "#c6b7dd", ribbon: "#8d78b2" },
    peach:    { light: "#fae0cf", dark: "#e2beaa", ribbon: "#c78d6e" },
  };
  const NOTE_KEYS = Object.keys(NOTE_PALETTE);

  function resolveNoteColor(tone, seed) {
    if (NOTE_PALETTE[tone]) return NOTE_PALETTE[tone];
    return NOTE_PALETTE[NOTE_KEYS[Math.abs(Math.floor(seed || 0)) % NOTE_KEYS.length]];
  }

  // Six unlockable companion breeds (keep sleek 3D hourglass body & winter scarf on ALL breeds!)
  const CAT_VARIANTS = {
    black: {
      id: "black", label: "Midnight", unlockAt: 1,
      hi: "#404550", mid: "#1c1e24", dark: "#0e1014", deep: "#070709",
      earHi: "#393d46", earMid: "#1a1c22", earDark: "#0f1013",
      innerEar: ["#cf7d5c", "#914d3a", "#47241c", "#20110e"],
      innerEarStroke: "rgba(16, 10, 9, 0.62)",
      eye: ["#fff89e", "#ffd936", "#f2a410", "#a85605"],
      eyeRim: "rgba(102, 46, 2, 0.52)", eyeGlow: "rgba(255, 248, 178, 0.55)",
      eyelid: "#141518", nose: ["#a07966", "#604235", "#261812"],
      beans: ["#f2b8c0", "#dc8c98", "#a85c68"], toeDot: "#e69da8",
      rimAlpha: 0.22, bounceColor: "150, 118, 88", sheenAlpha: 0.16,
      pawSep: "rgba(5, 5, 8, 0.44)", haloRgb: "14, 15, 19",
      swatch: "#1c1e24", accent: "#f2b82e",
    },
    white: {
      id: "white", label: "Snow", unlockAt: 5,
      hi: "#ffffff", mid: "#f0eff4", dark: "#d6d4de", deep: "#bebbc8",
      earHi: "#ffffff", earMid: "#eeedf2", earDark: "#d2cfd9",
      innerEar: ["#f8cad0", "#e3a0a8", "#b97982", "#8e5962"],
      innerEarStroke: "rgba(128, 82, 90, 0.34)",
      eye: ["#e6f8ff", "#78cbf8", "#2d89d0", "#17508c"],
      eyeRim: "rgba(18, 66, 118, 0.46)", eyeGlow: "rgba(214, 246, 255, 0.60)",
      eyelid: "#e5e3ec", nose: ["#f6b8be", "#d88a92", "#9e5c64"],
      beans: ["#f8c6cd", "#e39ca6", "#b8747f"], toeDot: "#ebb0b8",
      rimAlpha: 0.34, bounceColor: "198, 184, 172", sheenAlpha: 0.28,
      pawSep: "rgba(96, 94, 108, 0.38)", haloRgb: "110, 108, 122",
      swatch: "#f4f3f7", accent: "#56aee6",
    },
    calico: {
      id: "calico", label: "Calico", unlockAt: 10,
      hi: "#fdf8f0", mid: "#ede3d4", dark: "#d1c2ae", deep: "#b4a28b",
      earHi: "#f3a35a", earMid: "#d97e32", earDark: "#a65518",
      innerEar: ["#f4b9b4", "#cf8882", "#965955", "#613634"],
      innerEarStroke: "rgba(104, 58, 52, 0.38)",
      eye: ["#fff498", "#f7cc34", "#dc9714", "#8e5408"],
      eyeRim: "rgba(98, 52, 8, 0.48)", eyeGlow: "rgba(255, 244, 168, 0.56)",
      eyelid: "#e5dac9", nose: ["#f2b2ae", "#cf7f7c", "#8d4e4c"],
      beans: ["#f4bcc2", "#dc9098", "#a8626a"], toeDot: "#e6a0a8",
      rimAlpha: 0.30, bounceColor: "194, 162, 132", sheenAlpha: 0.22,
      pawSep: "rgba(86, 68, 52, 0.42)", haloRgb: "92, 74, 58",
      swatch: "#efe4d4", accent: "#dd7d32", markings: "calico",
    },
    ginger: {
      id: "ginger", label: "Ginger", unlockAt: 18,
      hi: "#f7b56b", mid: "#e08938", dark: "#b8601c", deep: "#8d410f",
      earHi: "#f5ae62", earMid: "#d87d2e", earDark: "#a65314",
      innerEar: ["#f6baa6", "#d88a72", "#9f5542", "#6c3628"],
      innerEarStroke: "rgba(112, 52, 34, 0.42)",
      eye: ["#fff498", "#ffd436", "#eb9c12", "#9c5206"],
      eyeRim: "rgba(106, 48, 4, 0.50)", eyeGlow: "rgba(255, 244, 168, 0.55)",
      eyelid: "#d67e2c", nose: ["#f2a898", "#cf7a68", "#8f493c"],
      beans: ["#f4b9b4", "#db8e88", "#a65e58"], toeDot: "#e8a09a",
      rimAlpha: 0.28, bounceColor: "204, 132, 74", sheenAlpha: 0.20,
      pawSep: "rgba(104, 48, 12, 0.42)", haloRgb: "92, 46, 18",
      swatch: "#e08938", accent: "#f6bd6d", markings: "ginger",
    },
    tabby: {
      id: "tabby", label: "Tabby", unlockAt: 26,
      hi: "#a8a09a", mid: "#7e7670", dark: "#56504b", deep: "#393430",
      earHi: "#9e9690", earMid: "#726a64", earDark: "#4a4440",
      innerEar: ["#e0a7a0", "#b27670", "#774a46", "#462b29"],
      innerEarStroke: "rgba(58, 38, 36, 0.48)",
      eye: ["#f2ffaa", "#c2dc3e", "#87a420", "#516510"],
      eyeRim: "rgba(62, 78, 12, 0.48)", eyeGlow: "rgba(232, 248, 152, 0.52)",
      eyelid: "#6d6660", nose: ["#cfa098", "#9c6c64", "#5c3d38"],
      beans: ["#d9a6ab", "#b87c82", "#855258"], toeDot: "#c99096",
      rimAlpha: 0.26, bounceColor: "152, 134, 118", sheenAlpha: 0.18,
      pawSep: "rgba(42, 36, 32, 0.45)", haloRgb: "48, 42, 38",
      swatch: "#7e7670", accent: "#a8c636", markings: "tabby",
    },
    siamese: {
      id: "siamese", label: "Siamese", unlockAt: 36,
      hi: "#f7ecda", mid: "#e4cfaf", dark: "#c6ab86", deep: "#9e815f",
      earHi: "#5a4236", earMid: "#3c2920", darkPoint: "#2c1c15", earDark: "#241610",
      innerEar: ["#daa096", "#a46d64", "#633b35", "#2d1a16"],
      innerEarStroke: "rgba(42, 24, 20, 0.52)",
      eye: ["#e6f7ff", "#5ebbf6", "#227bc2", "#144982"],
      eyeRim: "rgba(14, 52, 98, 0.50)", eyeGlow: "rgba(202, 240, 255, 0.58)",
      eyelid: "#3e2b21", nose: ["#785848", "#483228", "#231611"],
      beans: ["#ad8079", "#8c5f58", "#5f3d38"], toeDot: "#9d7069",
      rimAlpha: 0.28, bounceColor: "184, 152, 118", sheenAlpha: 0.20,
      pawSep: "rgba(56, 38, 28, 0.46)", haloRgb: "64, 46, 34",
      swatch: "#e2cbb0", accent: "#4e362a", markings: "siamese",
    },
  };
  const CAT_VARIANT_LIST = [
    CAT_VARIANTS.black,
    CAT_VARIANTS.white,
    CAT_VARIANTS.calico,
    CAT_VARIANTS.ginger,
    CAT_VARIANTS.tabby,
    CAT_VARIANTS.siamese,
  ];
  function resolveCatVariant(id) {
    return CAT_VARIANTS[id] || CAT_VARIANTS.black;
  }

  // Progressive 360° panoramic worlds (unlock via notes OR calendar weeks of 2027)
  const BG_VARIANTS = [
    { id: "studio",     label: "Studio",       unlockNotes: 0,  unlockWeek: 1,  file: null,                            thumb: null,                              desc: "Minimal daylight",   slab: { top: "#e3e8e4", sideL: "#bcc5c0", sideD: "#96a19c", foot: "#7e8985" } },
    { id: "greenhouse", label: "Conservatory", unlockNotes: 2,  unlockWeek: 3,  file: "backgrounds/greenhouse_360.webp", thumb: "backgrounds/greenhouse_thumb.webp", desc: "Sunlit glasshouse",  slab: { top: "#dfe7df", sideL: "#b8c4b8", sideD: "#919f93", foot: "#79867b" } },
    { id: "blossom",    label: "Blossom",      unlockNotes: 6,  unlockWeek: 8,  file: "backgrounds/blossom_360.webp",    thumb: "backgrounds/blossom_thumb.webp",    desc: "Kyoto courtyard",    slab: { top: "#ebe5e2", sideL: "#cbc1bc", sideD: "#a49a95", foot: "#8a807c" } },
    { id: "coastal",    label: "Coastal",      unlockNotes: 12, unlockWeek: 16, file: "backgrounds/coastal_360.webp",    thumb: "backgrounds/coastal_thumb.webp",    desc: "Sea linen terrace",  slab: { top: "#dfe7ea", sideL: "#b8c5cb", sideD: "#92a1a8", foot: "#7a888f" } },
    { id: "meadow",     label: "Meadow",       unlockNotes: 22, unlockWeek: 28, file: "backgrounds/meadow_360.webp",     thumb: "backgrounds/meadow_thumb.webp",     desc: "Golden-hour hills",  slab: { top: "#eae6dc", sideL: "#cac3b4", sideD: "#a49c8d", foot: "#8b8375" } },
    { id: "alpine",     label: "Alpine",       unlockNotes: 35, unlockWeek: 44, file: "backgrounds/alpine_360.webp",     thumb: "backgrounds/alpine_thumb.webp",     desc: "Quiet winter mist",  slab: { top: "#e0e6ec", sideL: "#bac3cc", sideD: "#949fa9", foot: "#7c8690" } },
  ];
  function resolveBgVariant(id) {
    return BG_VARIANTS.find((b) => b.id === id) || BG_VARIANTS[0];
  }
  function isNightTime(date = new Date()) {
    const h = date.getHours();
    return h >= 19 || h < 6;
  }

  const CAMERA_PRESETS = {
    front: { yaw: -0.30, pitch: 0.22, zoom: 1.04 },
    iso:   { yaw: -0.66, pitch: 0.54, zoom: 0.98 },
    top:   { yaw: -0.30, pitch: 1.06, zoom: 0.94 },
  };

  class MemoryJarScene {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.onJarClick = options.onJarClick || (() => {});
      this.onPresetChange = options.onPresetChange || (() => {});
      this.onJarShakeAudio = options.onJarShakeAudio || (() => {});
      this.onJarSettleAudio = options.onJarSettleAudio || (() => {});
      this.onHoverZoneChange = options.onHoverZoneChange || (() => {});
      this.onCatPetAudio = options.onCatPetAudio || (() => {});
      this.onBallBounceAudio = options.onBallBounceAudio || (() => {});
      this.onJarShakeReveal = options.onJarShakeReveal || (() => {});

      this.W = 600;
      this.H = 540;

      // Camera orbit state (plus yaw velocity for realistic 3D tag swing!)
      this.camYaw = CAMERA_PRESETS.front.yaw;
      this.camPitch = CAMERA_PRESETS.front.pitch;
      this.camZoom = CAMERA_PRESETS.front.zoom;
      this.targetYaw = this.camYaw;
      this.targetPitch = this.camPitch;
      this.targetZoom = this.camZoom;
      this.prevCamYaw = this.camYaw;
      this.prevCamPitch = this.camPitch;
      this.camYawVel = 0;
      this.camPitchVel = 0;
      this._jarMaskA = null;
      this._jarMaskB = null;
      this._jarMaskC = null;
      this._catBehindJar = true;

      // Adaptive sunlight ALWAYS gently drifts back and forth like calm golden-hour daylight
      this.sunAngleDeg = 42;
      this.sunAngleTarget = 42;
      this.sunPhase = 0;
      this.autoSun = true;

      // Lid animation + micro-rattle physics when shaking the jar!
      this.lidOpen = 0;
      this.lidTarget = 0;
      this.lidVel = 0;
      this.lidRattleY = 0;
      this.lidRattleVel = 0;
      this.lidRattleTilt = 0;
      this.lidRattleTiltVel = 0;
      this.isLidHovered = false;
      this.isJarHovered = false;
      this.isDrawerOpen = false;
      this.isDropping = false;
      this._lidBounds = null;
      this._jarBounds = null;
      this._ballBaseScreen = null;
      this._ballCurrentScreen = null;

      // Physical grab-drag-and-shake jar state
      this.jarPosX = 0;
      this.jarPosY = 0;
      this.jarVelX = 0;
      this.jarVelY = 0;
      this.jarTilt = 0;
      this.jarTiltVel = 0;
      this.jarGrabOffsetX = 0;
      this.jarGrabOffsetY = 0;
      this.jarGrabTilt = 0;
      this.prevJarVelX = 0;
      this.shakeSeq = null;
      this.lastShakeSound = 0;
      this.wasGrabbingJar = false;

      // Playful yellow smiley ball 3D hover/tap-bounce state
      this.ballPos = [-1.42, 0.30, -0.78];
      this.ballRadius = 0.30;
      this.ballBounceY = 0;
      this.ballBounceVel = 0;
      this.ballSquash = 1;
      this.ballTilt = 0;
      this.ballTiltVel = 0;
      this.ballYaw = -0.22;
      this.ballPitch = 0.14;
      this.ballYawVel = 0;
      this.ballPitchVel = 0;
      this.isBallHovered = false;
      this.lastBallJump = 0;

      // Live unlockable companion sitting on the right side of the jar (hidden when 0 notes!)
      this.catPos = [1.56, 0, -0.34];
      this.catScale = 1.22;
      this.catVisible = false;
      this.catType = "black";
      this.bgTheme = "studio";
      this.bgCanvas = typeof document !== "undefined" ? document.getElementById("bg-pano-canvas") : null;
      this.bgCtx = this.bgCanvas ? this.bgCanvas.getContext("2d") : null;
      this._panoImg = null;
      this._panoLoaded = false;
      this._panoUrl = "";
      this._lastPanoKey = "";
      this.catTime = 0;
      this.isCatHovered = false;
      this.catWaveBlend = 0;
      this.catWaveVel = 0;
      this.catWavePhase = 0;
      this.catWaveTimer = 0;
      this.catSquash = 0;
      this.catSquashVel = 0;
      this.catHappyTimer = 0;
      this.catGreetTimer = 0;
      this.catGreetDuration = 1.65;
      this.catGreetText = "hai!";
      this.catGreetCount = 0;
      this.catGreetings = ["hai!", "meow~", "hi!", "purr!", "yay!"];
      this.catParticles = [];
      this.catBodyRock = 0;
      this.catRockVel = 0;
      this.catTailAngle = 0;
      this.catTailVel = 0;
      this.catComboTimer = 0;
      this._dragShakeEnergy = 0;
      this._lastShakeDirX = 0;
      this._shakeReversals = 0;
      this.catBlink = 0;
      this.catBlinkPhase = -1;
      this.catBlinkDuration = 0.16;
      this.catNextBlink = 2.4 + Math.random() * 2.0;
      this.catDoubleBlink = false;
      this.catEarTwitch = 0;
      this.catNextTwitch = 4.2 + Math.random() * 3.5;
      this.catLookX = 0;
      this.catLookY = 0;
      this.catLookTargetX = 0;
      this.catLookTargetY = 0;
      this.catHopY = 0;
      this.catHopVel = 0;
      this.catHoverBurst = 0;
      this.catIdleTime = 0;
      this._catBounds = null;
      this._catHeadScreen = null;

      // Interaction mode: null | "jar" | "orbit" | "cat"
      this.dragMode = null;
      this.dragMoved = false;
      this.dragStartX = 0;
      this.dragStartY = 0;
      this.lastDragX = 0;
      this.lastDragY = 0;
      this.lastMoveTime = performance.now();

      // Hanging tag label (customizable via Settings) + automatic season props
      this.tagText = "2027 MEMORIES";
      const mNow = new Date().getMonth();
      this.season = (mNow === 2) ? "spring" : (mNow === 3 || mNow === 4) ? "summer" : (mNow >= 5 && mNow <= 8) ? "rainy" : (mNow === 9 || mNow === 10) ? "autumn" : "winter";

      // Real 3D snow-cap spring-inertia physics (slides, bounces & sheds powder crumbs on rotate/hop/shake!)
      this.snowOffX = 0; this.snowVelX = 0;
      this.snowOffZ = 0; this.snowVelZ = 0;
      this.snowLiftY = 0; this.snowLiftVel = 0;
      this.snowFlakes = [];
      // Rainy-season umbrella raindrops & canopy splashes
      this.rainDrops = [];
      this.rainSplashes = [];
      this._ambientMotes = null;
      this._ambientTheme = "";

      // Hanging "2027" tag 3D outside-the-jar pendulum + lift + twist physics
      this.tagAngle = 0.04;
      this.tagVel = 0;
      this.tagTwist = 0;
      this.tagTwistVel = 0;
      this.tagLift = 0;
      this.tagLiftVel = 0;

      // Continuous smooth mathematical Bezier profiles
      this.jarProfile = this.buildSmoothJarProfile();
      this.lidProfile = this.buildSmoothLidProfile();

      this.bursts = [];
      this.slips = [];
      this.slipsAwakeTimer = 0;
      this._mouthScreen = { x: 0, y: 0 };

      this.lastTime = performance.now();
      this.rafId = null;

      this.handleResize();
      this.bindEvents();
      this.start();
    }

    buildSmoothJarProfile() {
      const base = sampleCubicBezier([0.00, 0.76], [0.00, 0.86], [0.06, 0.895], [0.24, 0.895], 12);
      const wall = [{ y: 0.85, r: 0.895 }, { y: 1.36, r: 0.895 }];
      const shoulder = sampleCubicBezier([1.36, 0.895], [1.66, 0.895], [1.80, 0.56], [2.04, 0.54], 14);
      const neck = [{ y: 2.24, r: 0.54 }];
      const lip = sampleCubicBezier([2.24, 0.54], [2.29, 0.58], [2.36, 0.58], [2.40, 0.545], 6);
      return [...base, ...wall, ...shoulder.slice(1), ...neck, ...lip.slice(1)];
    }

    // Elegant clean Muji/Kinfolk-style porcelain jar lid (skirt + smooth low dome + finial knob)
    buildSmoothLidProfile() {
      const skirt = sampleCubicBezier([0.00, 0.585], [0.00, 0.625], [0.02, 0.63], [0.105, 0.63], 6);
      const dome = sampleCubicBezier([0.105, 0.63], [0.19, 0.625], [0.225, 0.42], [0.265, 0.145], 12);
      return [...skirt, ...dome.slice(1)];
    }

    handleResize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width || this.W));
      const h = Math.max(320, Math.round(rect.height || this.H));
      const bw = Math.ceil(w * dpr);
      const bh = Math.ceil(h * dpr);
      if (this.W === w && this.H === h && this.canvas.width === bw && this.canvas.height === bh) return;
      this.W = w;
      this.H = h;
      this.canvas.width = bw;
      this.canvas.height = bh;
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, bw, bh);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    bindEvents() {
      this._onPointerDown = (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        const rect = this.canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;

        this.dragMoved = false;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        this.dragStartTime = performance.now();
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.lastMoveTime = performance.now();

        const onLid = this.hitTestLid(px, py);
        const onCat = !onLid && this.hitTestCat(px, py);
        const onBall = !onLid && !onCat && this.hitTestBall(px, py);
        const onJar = !onLid && !onCat && !onBall && this.hitTestJarBody(px, py);

        if (onCat) {
          this.dragMode = "cat";
        } else if (onBall) {
          this.dragMode = "ball";
        } else if (onLid || onJar) {
          this.dragMode = "jar";
          this.wasGrabbingJar = true;
          this._dragShakeEnergy = 0;
          this._lastShakeDirX = 0;
          this._shakeReversals = 0;
          this.canvas.classList.add("grabbing-jar");
        } else {
          this.dragMode = "orbit";
          this.canvas.classList.add("orbiting-scene");
        }
        this.canvas.setPointerCapture?.(e.pointerId);
      };

      this._onPointerMove = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;

        if (this.dragMode) {
          const dx = e.clientX - this.lastDragX;
          const dy = e.clientY - this.lastDragY;
          const now = performance.now();
          const dt = Math.max(0.008, Math.min(0.05, (now - this.lastMoveTime) / 1000));
          this.lastDragX = e.clientX;
          this.lastDragY = e.clientY;
          this.lastMoveTime = now;

          const dragThreshold = e.pointerType === "touch" ? 22 : 7;
          if (Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY) > dragThreshold) {
            this.dragMoved = true;
          }

          if (this.dragMode === "jar" && this.dragMoved) {
            const totalX = e.clientX - this.dragStartX;
            const totalY = e.clientY - this.dragStartY;
            this.jarGrabOffsetX = Math.max(-0.62, Math.min(0.62, totalX * 0.0046));
            this.jarGrabOffsetY = Math.max(0.04, Math.min(0.30, 0.10 - totalY * 0.0024));
            this.jarGrabTilt = Math.max(-0.26, Math.min(0.26, (dx / dt) * 0.00028 + totalX * 0.0005));

            // Real physical inertia — NO fake upward levitation! Gravity pulls slips right back down!
            const speed = Math.hypot(dx, dy);
            this._dragShakeEnergy += speed;
            if (Math.abs(dx) > 4) {
              const dir = dx > 0 ? 1 : -1;
              if (this._lastShakeDirX && dir !== this._lastShakeDirX) {
                this._shakeReversals++;
              }
              this._lastShakeDirX = dir;
            }
            const horizKick = Math.max(-0.9, Math.min(0.9, (-dx / dt) * 0.00065));
            const swirlSign = dx >= 0 ? -1 : 1;

            for (const s of this.slips) {
              const m = s.mass || 1;
              s.vx += (horizKick + (Math.random() - 0.5) * Math.min(0.32, speed * 0.008)) / m;
              s.vz += ((Math.random() - 0.5) * Math.min(0.26, speed * 0.007) + s.swirlBias * Math.abs(horizKick) * 0.35) / m;
              // Only give a tiny hop when user drags upward sharply (real upward jar jerk!)
              if (dy < -4) {
                s.vy += Math.min(0.18, (-dy / dt) * 0.00035) / m;
              }
              s.vRot += ((Math.random() - 0.5) * 0.3 + swirlSign * 0.08) * Math.min(8, speed * 0.25);
              s.vTiltX += (Math.random() - 0.5) * Math.min(3.5, speed * 0.14);
              s.vTiltZ += (-dx * 0.012 + (Math.random() - 0.5) * 0.08);
            }
            // Heavy ceramic lid subtle rattle lag on brisk shake!
            this.lidRattleTiltVel += -dx * 0.014;
            if (speed > 10) this.lidRattleVel = Math.max(this.lidRattleVel, Math.min(0.24, speed * 0.009));

            this.tagVel += -dx * 0.014;

            if (speed > 6 && now - this.lastShakeSound > 165) {
              this.lastShakeSound = now;
              this.onJarShakeAudio(Math.min(0.9, speed / 34));
            }
          } else if (this.dragMode === "orbit" && this.dragMoved) {
            this.targetYaw -= dx * 0.0095;
            this.targetPitch = Math.max(0.12, Math.min(1.22, this.targetPitch + dy * 0.007));
            this.tagVel += dx * 0.008;
            this.onPresetChange(null);
          }
          return;
        }

        const dx = px - (this._lastHoverX ?? px);
        this._lastHoverX = px;
        this.tagVel += Math.max(-0.06, Math.min(0.06, -dx * 0.0016));

        const overLid = this.hitTestLid(px, py);
        const overCat = !overLid && this.hitTestCat(px, py);
        const overBall = !overLid && !overCat && this.hitTestBall(px, py);
        const overJar = !overLid && !overCat && !overBall && this.hitTestJarBody(px, py);

        // Cat eye tracking subtly follows the cursor across the scene!
        if (this._catHeadScreen) {
          const cdx = px - this._catHeadScreen.x;
          const cdy = py - this._catHeadScreen.y;
          const dist = Math.hypot(cdx, cdy) || 1;
          const mag = Math.min(1, dist / 180);
          this.catLookTargetX = (cdx / dist) * mag * 2.5;
          this.catLookTargetY = (cdy / dist) * mag * 1.9;
        }

        if (overCat && !this.isCatHovered) {
          this.catHoverBurst = 1;
          this.catEarTwitch = Math.max(this.catEarTwitch, 0.7);
          if (this.catGreetTimer <= 0.1) {
            this.catGreetText = "hai!";
            this.catGreetTimer = 1.2;
            this.catGreetDuration = 1.2;
          }
        }
        this.isCatHovered = overCat;

        // Hovering on the yellow smiley ball makes it playfully jump! (Not clicking!)
        if (overBall && !this.isBallHovered) {
          const now = performance.now();
          if (now - this.lastBallJump > 320 && this.ballBounceY < 0.08) {
            this.lastBallJump = now;
            this.bounceBall(1.0);
          }
        }
        this.isBallHovered = overBall;

        const nextZone = overLid ? "lid" : overCat ? "cat" : overJar ? "jar" : null;
        if (
          overLid !== this.isLidHovered ||
          overJar !== this.isJarHovered ||
          nextZone !== this._lastHoverZone
        ) {
          this._lastHoverZone = nextZone;
          this.isLidHovered = overLid;
          this.isJarHovered = overJar;
          this.canvas.classList.toggle("hover-lid", overLid || overBall || overCat);
          this.canvas.classList.toggle("hover-jar", overJar);
          this.updateLidTarget();
          this.onHoverZoneChange(nextZone);
        } else {
          this.canvas.classList.toggle("hover-lid", overLid || overBall || overCat);
        }
      };

      this._onPointerUp = (e) => {
        if (!this.dragMode) return;
        const mode = this.dragMode;
        const moved = this.dragMoved;
        this.dragMode = null;
        this.canvas.classList.remove("grabbing-jar", "orbiting-scene");
        this.canvas.releasePointerCapture?.(e.pointerId);

        if (mode === "cat") {
          this.petCat();
          return;
        }
        if (mode === "ball") {
          this.bounceBall(1.28);
          return;
        }
        if (mode === "jar" && moved) {
          const totalDist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
          const elapsed = performance.now() - (this.dragStartTime || 0);
          const energy = this._dragShakeEnergy;
          const reversals = this._shakeReversals;
          this._dragShakeEnergy = 0;
          this._lastShakeDirX = 0;
          this._shakeReversals = 0;
          this.jarGrabOffsetX = 0;
          this.jarGrabOffsetY = 0;
          this.jarGrabTilt = 0;
          this.wasGrabbingJar = false;

          // Forgive slight thumb roll during a quick tap on the jar or lid so it always opens cleanly.
          if (e.pointerType === "touch" && totalDist <= 36 && elapsed < 320 && energy < 80) {
            e.preventDefault?.();
            this.onJarClick();
            return;
          }

          this.onJarSettleAudio();
          return;
        }
        this.wasGrabbingJar = false;
        if (!moved && mode === "jar") {
          e.preventDefault?.();
          this.onJarClick();
        }
      };

      this._onPointerCancel = (e) => {
        if (!this.dragMode) return;
        this.dragMode = null;
        this.jarGrabOffsetX = 0;
        this.jarGrabOffsetY = 0;
        this.jarGrabTilt = 0;
        this.wasGrabbingJar = false;
        this.canvas.classList.remove("grabbing-jar", "orbiting-scene");
        this.canvas.releasePointerCapture?.(e.pointerId);
      };

      this._onPointerLeave = () => {
        this.isLidHovered = false;
        this.isJarHovered = false;
        this.isBallHovered = false;
        this.isCatHovered = false;
        this._lastHoverZone = null;
        this.catLookTargetX = 0;
        this.catLookTargetY = 0;
        this.canvas.classList.remove("hover-lid", "hover-jar");
        this.updateLidTarget();
        this.onHoverZoneChange(null);
      };

      this._onKeyDown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this.onJarClick();
        }
      };

      this.canvas.addEventListener("pointerdown", this._onPointerDown);
      this.canvas.addEventListener("pointermove", this._onPointerMove);
      window.addEventListener("pointerup", this._onPointerUp);
      window.addEventListener("pointercancel", this._onPointerCancel);
      this.canvas.addEventListener("pointerleave", this._onPointerLeave);
      this.canvas.addEventListener("keydown", this._onKeyDown);
      window.addEventListener("resize", () => this.handleResize());
      if (typeof ResizeObserver !== "undefined") {
        this._resizeObserver = new ResizeObserver(() => this.handleResize());
        this._resizeObserver.observe(this.canvas);
      }
    }

    bounceBall(power = 1) {
      this.ballBounceVel = Math.max(this.ballBounceVel, 2.55 * power);
      this.ballSquash = 0.77;
      this.ballTiltVel += (Math.random() > 0.5 ? 1 : -1) * 4.8 * Math.min(1.4, power);
      this.ballYawVel += (Math.random() > 0.5 ? 1 : -1) * 3.8 * Math.min(1.4, power);
      this.ballPitchVel += (Math.random() - 0.3) * 3.2 * Math.min(1.4, power);
      this.onJarShakeAudio(0.32);
      this.onBallBounceAudio();
    }

    spawnCatGreetParticles(count = 4) {
      const kinds = ["heart", "sparkle", "heart", "sparkle", "dot"];
      for (let i = 0; i < count; i++) {
        this.catParticles.push({
          kind: kinds[(this.catGreetCount + i) % kinds.length],
          x: 24 + (Math.random() - 0.3) * 32,
          y: -64 - Math.random() * 20,
          vx: (Math.random() - 0.45) * 18,
          vy: -(24 + Math.random() * 22),
          phase: Math.random() * Math.PI * 2,
          size: 4.5 + Math.random() * 3.0,
          life: 1,
          decay: 0.72 + Math.random() * 0.32,
          color: i % 2 === 0 ? "#eb94a3" : "#f7d443",
        });
      }
    }

    petCat() {
      this.catIdleTime = 0;
      this.catGreetCount++;
      this.catGreetText = this.catGreetings[(this.catGreetCount - 1) % this.catGreetings.length];
      this.catGreetDuration = 1.65;
      this.catGreetTimer = 1.65;
      this.catHappyTimer = this.catComboTimer > 0 ? 1.25 : 0.98;
      this.catWaveTimer = 2.15;
      this.catComboTimer = 2.6;
      this.catHopVel = 1.92;
      this.catSquashVel = -2.4;
      this.catWaveVel = Math.max(this.catWaveVel || 0, 3.2);
      this.catRockVel = (this.catGreetCount % 2 === 0 ? 1 : -1) * 4.2;
      this.catEarTwitch = 1;
      this.catHoverBurst = 1;
      this.spawnCatGreetParticles(this.catComboTimer > 0 ? 5 : 4);
      this.onCatPetAudio();
    }

    setPreset(name) {
      const p = CAMERA_PRESETS[name];
      if (!p) return;
      this.targetYaw = p.yaw;
      this.targetPitch = p.pitch;
      this.targetZoom = p.zoom;
      this.onPresetChange(name);
    }

    setSunAngle(deg) {
      this.sunAngleTarget = Math.max(0, Math.min(180, Number(deg) || 0));
    }

    setAutoSun(enabled) {
      this.autoSun = Boolean(enabled);
    }

    getSunDir() {
      const rad = (this.sunAngleDeg * Math.PI) / 180;
      return norm3([Math.cos(rad) * 0.92, 0.78 + Math.sin(rad) * 0.24, 0.44 - Math.sin(rad) * 0.50]);
    }

    getCameraBasis() {
      const cy = Math.cos(this.camYaw), sy = Math.sin(this.camYaw);
      const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
      const dist = 7.2;
      const target = [0, 1.06, 0];
      const pos = [
        target[0] + dist * cp * sy,
        target[1] + dist * sp,
        target[2] + dist * cp * cy,
      ];
      const forward = norm3(sub3(target, pos));
      const right = norm3(cross3(forward, [0, 1, 0]));
      const up = cross3(right, forward);
      // Fill portrait mobile viewports generously so the jar, podium & friends feel like a bold app centerpiece.
      const isPortraitMobile = this.W < 540;
      const baseFocal = isPortraitMobile
        ? Math.min(this.W * 1.12, this.H * 1.08)
        : Math.min(this.W, this.H) * 1.15;
      const focal = baseFocal * this.camZoom;
      const screenCy = isPortraitMobile ? this.H * 0.57 : this.H * 0.54;
      return { pos, forward, right, up, focal, cx: this.W * 0.5, cy: screenCy };
    }

    project(p, cam) {
      const rel = sub3(p, cam.pos);
      const z = Math.max(0.2, dot3(rel, cam.forward));
      const x = dot3(rel, cam.right);
      const y = dot3(rel, cam.up);
      const scale = cam.focal / z;
      return { x: cam.cx + x * scale, y: cam.cy - y * scale, z, scale };
    }

    projectShadowPoint(p, sunDir) {
      if (p[1] <= 0.002) return [p[0], 0.004, p[2]];
      const t = p[1] / Math.max(0.32, sunDir[1]);
      return [p[0] - sunDir[0] * t, 0.005, p[2] - sunDir[2] * t];
    }

    hitTestLid(px, py) {
      if (!this._lidBounds) return false;
      const b = this._lidBounds;
      return px >= b.minX - 12 && px <= b.maxX + 12 && py >= b.minY - 12 && py <= b.maxY + 8;
    }

    hitTestJarBody(px, py) {
      if (!this._jarBounds) return false;
      const b = this._jarBounds;
      const topLimit = this._lidBounds ? this._lidBounds.maxY : b.minY;
      return px >= b.minX - 14 && px <= b.maxX + 14 && py >= topLimit && py <= b.maxY + 14;
    }

    hitTestBall(px, py) {
      const hitBase = this._ballBaseScreen
        ? Math.hypot(px - this._ballBaseScreen.x, py - this._ballBaseScreen.y) <= this._ballBaseScreen.r + 18
        : false;
      const hitCurrent = this._ballCurrentScreen
        ? Math.hypot(px - this._ballCurrentScreen.x, py - this._ballCurrentScreen.y) <= this._ballCurrentScreen.r + 18
        : false;
      return hitBase || hitCurrent;
    }

    hitTestCat(px, py) {
      if (!this.catVisible || !this._catBounds) return false;
      const b = this._catBounds;
      return px >= b.minX - 10 && px <= b.maxX + 14 && py >= b.minY - 10 && py <= b.maxY + 8;
    }

    setCatVisible(visible, celebrate = false) {
      const next = Boolean(visible);
      const appeared = !this.catVisible && next;
      this.catVisible = next;
      if (!next) {
        this.isCatHovered = false;
        this._catBounds = null;
        this._catHeadScreen = null;
      } else if (appeared && celebrate) {
        this.catHopVel = 2.4;
        this.catSquashVel = -1.6;
        this.catWaveTimer = 1.8;
        this.catGreetText = "hai!";
        this.catGreetTimer = 1.8;
        this.catGreetDuration = 1.8;
        this.catHappyTimer = 1.6;
        this.catIdleTime = 0;
        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2;
          this.catParticles.push({
            x: Math.cos(ang) * 14, y: -48 + Math.sin(ang) * 10,
            vx: Math.cos(ang) * 32, vy: -26 + Math.sin(ang) * 18,
            size: 5 + Math.random() * 4, life: 1.0, decay: 0.9,
            phase: Math.random() * 6, kind: i % 2 === 0 ? "sparkle" : "heart",
            color: i % 2 === 0 ? "#ffe67a" : "#e58e98",
          });
        }
      }
    }

    setCatType(id) {
      const next = resolveCatVariant(id).id;
      if (this.catType === next) return;
      this.catType = next;
      if (this.catVisible) {
        this.catHopVel = Math.max(this.catHopVel, 1.65);
        this.catSquashVel = -1.2;
        this.catHappyTimer = 0.9;
        this.catEarTwitch = 0.8;
      }
    }

    setBackground(id) {
      const v = resolveBgVariant(id);
      this.bgTheme = v.id;
      this._lastPanoKey = "";
      this._ambientMotes = null;
      this._ambientTheme = "";
      if (!v.file) {
        this._panoImg = null;
        this._panoLoaded = false;
        this._panoUrl = "";
        if (this.bgCanvas) this.bgCanvas.classList?.remove("is-loaded");
        if (typeof document !== "undefined") document.body?.classList?.remove("has-bg-pano");
        return;
      }
      if (this._panoUrl === v.file && this._panoLoaded) {
        if (this.bgCanvas) this.bgCanvas.classList?.add("is-loaded");
        if (typeof document !== "undefined") document.body?.classList?.add("has-bg-pano");
        this.renderBackgroundPano();
        return;
      }
      if (typeof Image === "undefined" || !this.bgCanvas || !this.bgCtx) return;
      const reqUrl = v.file;
      this._panoUrl = reqUrl;
      this._panoLoaded = false;
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        if (this._panoUrl !== reqUrl) return;
        this._panoImg = img;
        this._panoLoaded = true;
        this._lastPanoKey = "";
        this.bgCanvas.classList?.add("is-loaded");
        if (typeof document !== "undefined") document.body?.classList?.add("has-bg-pano");
        this.renderBackgroundPano();
      };
      img.onerror = () => {
        if (this._panoUrl !== reqUrl) return;
        this._panoLoaded = false;
        this.bgCanvas.classList?.remove("is-loaded");
        if (typeof document !== "undefined") document.body?.classList?.remove("has-bg-pano");
      };
      img.src = reqUrl;
    }

    setSeason(s) {
      const valid = ["winter", "spring", "summer", "rainy", "autumn"];
      this.season = valid.includes(s) ? s : "winter";
      this.snowFlakes = [];
      this.rainDrops = [];
      this.rainSplashes = [];
    }

    renderBackgroundPano() {
      if (!this._panoLoaded || !this._panoImg || !this.bgCanvas || !this.bgCtx) return;
      const img = this._panoImg;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const sw = Math.max(1, Math.round(window.innerWidth || this.W || 600));
      const sh = Math.max(1, Math.round(window.innerHeight || this.H || 540));
      const bw = Math.ceil(sw * dpr), bh = Math.ceil(sh * dpr);
      const night = isNightTime();
      const key = `${this.bgTheme}|${sw}|${sh}|${dpr}|${this.camYaw.toFixed(4)}|${this.camPitch.toFixed(4)}|${this.camZoom.toFixed(4)}|${night ? 1 : 0}`;
      if (key === this._lastPanoKey) return;
      this._lastPanoKey = key;

      if (this.bgCanvas.width !== bw || this.bgCanvas.height !== bh) {
        this.bgCanvas.width = bw;
        this.bgCanvas.height = bh;
      }
      const g = this.bgCtx;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Crisp cover framing so Ghibli/Shinkai arches, sakura, waves, hills & peaks stay lush even in portrait!
      const zoomScale = Math.max(1.0, Math.min(1.36, 1.0 + (this.camZoom - 0.94) * 0.22));
      const scaledH = Math.max(sh * 1.04, sw * 0.34) * zoomScale;
      const aspect = (img.naturalWidth || img.width) / Math.max(1, img.naturalHeight || img.height);
      const scaledW = scaledH * aspect;

      // Soft pitch parallax clamped cleanly so zero blank gap ever appears top or bottom!
      const pitchDelta = this.camPitch - CAMERA_PRESETS.front.pitch;
      const maxSlackY = Math.max(0, scaledH - sh);
      const rawDrawY = -maxSlackY * (0.48 + pitchDelta * 0.40);
      const drawY = Math.max(-maxSlackY, Math.min(0, rawDrawY));

      // Seamless 360° camera-yaw wrap centered on the hero front frame (u = 0.25)
      const uHome = 0.25;
      const deltaYaw = this.camYaw - CAMERA_PRESETS.front.yaw;
      const uCenter = (((uHome - deltaYaw / (Math.PI * 2)) % 1) + 1) % 1;
      let x0 = sw * 0.5 - uCenter * scaledW;
      x0 = ((x0 % scaledW) + scaledW) % scaledW;
      if (x0 > 0) x0 -= scaledW;

      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      for (let x = x0; x < sw + 1; x += scaledW) {
        g.drawImage(img, x, drawY, scaledW + 0.6, scaledH);
      }

      // Gentle evening calm tint (keeps vivid artwork depth while feeling softly dusk-lit)
      if (night) {
        g.fillStyle = "rgba(24, 34, 62, 0.24)";
        g.fillRect(0, 0, sw, sh);
      }

      // Lightweight feathered top scrim ONLY behind header text (ZERO milky center washout!)
      const topVeil = g.createLinearGradient(0, 0, 0, sh * 0.24);
      topVeil.addColorStop(0.0, "rgba(250, 251, 249, 0.78)");
      topVeil.addColorStop(0.50, "rgba(250, 251, 249, 0.34)");
      topVeil.addColorStop(1.0, "rgba(250, 251, 249, 0)");
      g.fillStyle = topVeil;
      g.fillRect(0, 0, sw, sh * 0.24);

      // Subtle atmospheric depth vignette around outer edges only
      const edgeVig = g.createRadialGradient(sw * 0.5, sh * 0.52, Math.min(sw, sh) * 0.34, sw * 0.5, sh * 0.52, Math.max(sw, sh) * 0.80);
      edgeVig.addColorStop(0.0, "rgba(255, 255, 255, 0)");
      edgeVig.addColorStop(1.0, "rgba(22, 28, 34, 0.14)");
      g.fillStyle = edgeVig;
      g.fillRect(0, 0, sw, sh);

      // Subtle feathered bottom veil so footer progress stays clearly readable over lush scenery
      const botVeil = g.createLinearGradient(0, sh * 0.88, 0, sh);
      botVeil.addColorStop(0.0, "rgba(248, 250, 248, 0)");
      botVeil.addColorStop(1.0, "rgba(248, 250, 248, 0.62)");
      g.fillStyle = botVeil;
      g.fillRect(0, sh * 0.88, sw, sh * 0.12);
    }

    getMouthScreenPoint() {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: rect.left + this._mouthScreen.x,
        y: rect.top + this._mouthScreen.y,
      };
    }

    setDrawerOpen(open) {
      this.isDrawerOpen = open;
      if (open) {
        this._drawerOpenAt = performance.now();
      } else {
        this.lastTime = performance.now();
      }
      this.updateLidTarget();
    }
    setDropping(dropping) { this.isDropping = dropping; this.updateLidTarget(); }

    updateLidTarget() {
      if (this.isDrawerOpen) this.lidTarget = 1.0;
      else if (this.isDropping) this.lidTarget = 0.96;
      else if (this.isLidHovered && !this.wasGrabbingJar) this.lidTarget = 0.24;
      else this.lidTarget = 0;
    }

    jarToWorld(lx, ly, lz) {
      const ct = Math.cos(this.jarTilt);
      const st = Math.sin(this.jarTilt);
      return [lx * ct - ly * st + this.jarPosX, lx * st + ly * ct + this.jarPosY, lz];
    }

    // Transform a point inside a tilted/shifted frame back to local frame (for EXACT analytical silhouettes!)
    worldToLocalFrame(wx, wy, wz, ox, oy, tilt) {
      const ct = Math.cos(tilt), st = Math.sin(tilt);
      const dx = wx - ox, dy = wy - oy;
      return [dx * ct + dy * st, -dx * st + dy * ct, wz];
    }

    // Compute exact infinite-precision analytical silhouette angles (NO vertex snapping or shimmer!)
    getAnalyticalAngles(cam, ox, oy, tilt, y, r) {
      const camL = this.worldToLocalFrame(cam.pos[0], cam.pos[1], cam.pos[2], ox, oy, tilt);
      const phi = Math.atan2(camL[2], camL[0]);
      const dXZ = Math.max(r + 0.002, Math.hypot(camL[0], camL[2]));
      const delta = Math.acos(Math.min(0.9995, r / dXZ));
      return {
        phi,
        thetaRight: phi - delta,
        thetaLeft: phi + delta,
      };
    }

    sampleRingArc(cam, xform, y, r, aStart, aEnd, steps = 28) {
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const a = aStart + ((aEnd - aStart) * i) / steps;
        pts.push(this.project(xform(Math.cos(a) * r, y, Math.sin(a) * r), cam));
      }
      return pts;
    }

    // Build exact analytical closed silhouette path + smooth left/right side curves for any lathe profile
    buildLatheSilhouette(cam, xform, ox, oy, tilt, profile, topArcMode = "back", bottomArcMode = "front") {
      const leftPts = [];
      const rightPts = [];
      let lastAngles = null;
      let firstAngles = null;

      for (let i = 0; i < profile.length; i++) {
        const pr = profile[i];
        const ang = this.getAnalyticalAngles(cam, ox, oy, tilt, pr.y, pr.r);
        if (i === 0) firstAngles = ang;
        lastAngles = ang;
        leftPts.push(this.project(xform(Math.cos(ang.thetaLeft) * pr.r, pr.y, Math.sin(ang.thetaLeft) * pr.r), cam));
        rightPts.push(this.project(xform(Math.cos(ang.thetaRight) * pr.r, pr.y, Math.sin(ang.thetaRight) * pr.r), cam));
      }

      const topP = profile[profile.length - 1];
      const botP = profile[0];
      const topArc = topArcMode === "back"
        ? this.sampleRingArc(cam, xform, topP.y, topP.r, lastAngles.thetaLeft, lastAngles.thetaRight + Math.PI * 2, 28)
        : this.sampleRingArc(cam, xform, topP.y, topP.r, lastAngles.thetaLeft, lastAngles.thetaRight, 28);
      const botArc = bottomArcMode === "front"
        ? this.sampleRingArc(cam, xform, botP.y, botP.r, firstAngles.thetaRight, firstAngles.thetaLeft, 28)
        : this.sampleRingArc(cam, xform, botP.y, botP.r, firstAngles.thetaRight, firstAngles.thetaLeft - Math.PI * 2, 28);

      const closed = [...leftPts, ...topArc.slice(1, -1), ...[...rightPts].reverse(), ...botArc.slice(1, -1)];
      return { leftPts, rightPts, topArc, botArc, closed, firstAngles, lastAngles };
    }

    tracePts(ctx, pts, close = true) {
      if (pts.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      if (close) ctx.closePath();
    }

    getBounds(pts) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of pts) {
        if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
      }
      return { minX, maxX, minY, maxY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
    }

    // ---------------- Memory Slips (3D Swirling & Reshuffling Physics) ----------------
    setTagText(text) {
      const cleaned = String(text || "").trim().slice(0, 20);
      this.tagText = cleaned || "2027 MEMORIES";
    }

    syncMemories(memories) {
      const existingIds = new Set(this.slips.map((s) => s.id));
      const incomingIds = new Set(memories.map((m) => m.id));
      this.slips = this.slips.filter((s) => incomingIds.has(s.id));

      for (const mem of memories) {
        const slip = this.slips.find((s) => s.id === mem.id);
        if (slip) {
          slip.paperTone = mem.paperTone;
          slip.seed = mem.seed || slip.seed;
          slip.hasPhoto = Boolean(mem.imageDataUrl);
        }
      }
      memories.forEach((mem, idx) => {
        if (!existingIds.has(mem.id)) this.slips.push(this.createSlip(mem, idx, false));
      });
      if (this.slips.length > 0 && existingIds.size === 0) {
        for (let i = 0; i < 110; i++) this.stepSlips(0.016);
        this.freezeSlips();
        this.slipsAwakeTimer = 0;
      } else if (this.slips.length > incomingIds.size || memories.some((m) => !existingIds.has(m.id))) {
        this.slipsAwakeTimer = Math.max(this.slipsAwakeTimer, 0.85);
      }
    }

    freezeSlips() {
      for (const s of this.slips) {
        s.vx = 0; s.vy = 0; s.vz = 0;
        s.vRot = 0; s.vTiltX = 0; s.vTiltZ = 0;
      }
    }

    dropMemory(memory) {
      // Gentle catch impulse & ripple across existing slips when a tossed card lands!
      for (const s of this.slips) {
        s.vy += 0.16 + Math.random() * 0.18;
        s.vx += (Math.random() - 0.5) * 0.32;
        s.vz += (Math.random() - 0.5) * 0.32;
        s.vRot += (Math.random() - 0.5) * 1.6;
      }

      this.slips = this.slips.filter((s) => s.id !== memory.id);
      this.slips.push(this.createSlip(memory, this.slips.length, true));
      this.slipsAwakeTimer = 1.65;
      this.jarVelY -= 0.78;
      this.jarTiltVel += (Math.random() > 0.5 ? 1 : -1) * 1.15;
      this.tagVel += (Math.random() > 0.5 ? 1 : -1) * 1.55;
      this.bounceBall(0.42);

      for (let i = 0; i < 14; i++) {
        this.bursts.push({
          x: (Math.random() - 0.5) * 0.58,
          y: 2.34 + Math.random() * 0.18,
          z: (Math.random() - 0.5) * 0.58,
          vx: (Math.random() - 0.5) * 1.25,
          vy: 0.75 + Math.random() * 1.1,
          vz: (Math.random() - 0.5) * 1.25,
          life: 1,
          r: 2.8 + Math.random() * 2.8,
        });
      }
    }

    popSlipForReveal(memoryId) {
      const slip = this.slips.find((s) => s.id === memoryId);
      if (slip) { slip.vy = 0.42; slip.vRot += 1.1; slip.vTiltX += 0.5; }
      this.slipsAwakeTimer = 1.1;
      this.jarTiltVel += 0.5;
      this.tagVel += 0.9;
    }

    createSlip(mem, index, fromMouth = false) {
      const seed = mem.seed || (index + 1) * 7919;
      const rand = seededRandom(seed);
      const styles = ["folded", "envelope", "square", "scroll"];
      const shape = mem.foldStyle || styles[Math.floor(rand() * styles.length)];
      const angle = rand() * Math.PI * 2;
      const dist = fromMouth ? rand() * 0.16 : Math.sqrt(rand()) * 0.50;
      const layerY = fromMouth ? 2.18 : Math.min(1.16, 0.085 + Math.floor(index / 6) * 0.055 + rand() * 0.032);

      return {
        id: mem.id, seed, shape,
        paperTone: mem.paperTone,
        hasPhoto: Boolean(mem.imageDataUrl),
        x: Math.cos(angle) * dist, y: layerY, z: Math.sin(angle) * dist,
        vx: fromMouth ? (rand() - 0.5) * 0.40 : 0,
        vy: fromMouth ? -0.40 : 0,
        vz: fromMouth ? (rand() - 0.5) * 0.40 : 0,
        rotY: rand() * Math.PI * 2,
        tiltX: (rand() - 0.5) * 0.24, tiltZ: (rand() - 0.5) * 0.24,
        vRot: fromMouth ? (rand() - 0.5) * 3.0 : 0,
        vTiltX: 0, vTiltZ: 0,
        mass: 0.78 + rand() * 0.46,
        swirlBias: rand() > 0.5 ? 1 : -1,
        restTiltX: (rand() - 0.5) * 0.22, restTiltZ: (rand() - 0.5) * 0.22,
        scale: 0.88 + rand() * 0.12,
      };
    }

    shake(strength = 1) {
      const sPower = Math.max(0.5, Math.min(2.6, Number(strength) || 1));
      const energetic = sPower > 1.2;
      this.shakeSeq = {
        elapsed: 0,
        duration: energetic ? 1.42 : 1.08,
        strength: sPower,
        energetic,
        dir: Math.random() > 0.5 ? 1 : -1,
        swirlDir: Math.random() > 0.5 ? 1 : -1,
        lastBeat: -1,
      };
      this.slipsAwakeTimer = energetic ? 2.85 : 1.9;
      this.tagVel += 2.6 * sPower;
      this.lidRattleVel = Math.max(this.lidRattleVel, energetic ? 0.34 : 0.14);
      this.lidRattleTiltVel += (Math.random() > 0.5 ? 1 : -1) * (energetic ? 0.95 : 0.35);
      this.bounceBall(energetic ? 0.85 : 0.45);

      for (const s of this.slips) {
        const m = s.mass || 1;
        const kickAng = Math.random() * Math.PI * 2;
        const mag = (energetic ? 1.35 + Math.random() * 1.45 : 0.75 + Math.random() * 0.85) * sPower;
        s.vx += (Math.cos(kickAng) * mag) / m;
        s.vz += (Math.sin(kickAng) * mag) / m;
        s.vy += ((energetic ? 1.15 + Math.random() * 1.15 : 0.55 + Math.random() * 0.55) * Math.min(1.8, sPower)) / m;
        s.vRot += (Math.random() - 0.5) * (energetic ? 9.2 : 4.5);
        s.vTiltX += (Math.random() - 0.5) * (energetic ? 6.5 : 3.2);
        s.vTiltZ += (Math.random() - 0.5) * (energetic ? 6.5 : 3.2);
        s.restTiltX = (Math.random() - 0.5) * 0.28;
        s.restTiltZ = (Math.random() - 0.5) * 0.28;
      }
    }

    stepSlips(dt, accelX = 0) {
      const n = this.slips.length;
      const g = 7.4; // crisp real gravity so slips never float/hover pinned in mid-air!
      const maxR = 0.52;

      for (let i = 0; i < n; i++) {
        const s = this.slips[i];
        const m = s.mass || 1;

        // Real jar-frame horizontal acceleration + tilt-slope gravity!
        const tiltSlope = Math.sin(this.jarTilt) * g;
        s.vx += ((Math.max(-6.5, Math.min(6.5, -accelX * 0.095)) - tiltSlope * 0.72) / m) * dt;
        s.vy -= g * dt;

        const onFloor = s.y <= 0.115;
        const linDrag = onFloor ? Math.pow(0.14, dt) : Math.pow(0.38, dt);
        const angDrag = onFloor ? Math.pow(0.10, dt) : Math.pow(0.26, dt);
        s.vx *= linDrag; s.vz *= linDrag;
        s.vRot *= angDrag; s.vTiltX *= angDrag; s.vTiltZ *= angDrag;

        s.vx = Math.max(-3.8, Math.min(3.8, s.vx));
        s.vz = Math.max(-3.5, Math.min(3.5, s.vz));
        s.vy = Math.max(-5.2, Math.min(3.15, s.vy));

        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        s.rotY += s.vRot * dt;
        s.tiltX = Math.max(-0.78, Math.min(0.78, (s.tiltX || 0) + (s.vTiltX || 0) * dt));
        s.tiltZ = Math.max(-0.78, Math.min(0.78, (s.tiltZ || 0) + (s.vTiltZ || 0) * dt));

        if (Math.hypot(s.vx, s.vy, s.vz) < 0.45) {
          s.tiltX += ((s.restTiltX || 0) - s.tiltX) * Math.min(1, 4.5 * dt);
          s.tiltZ += ((s.restTiltZ || 0) - s.tiltZ) * Math.min(1, 4.5 * dt);
        }

        if (s.y < 0.085) {
          s.y = 0.085;
          if (Math.abs(s.vy) > 0.42) { s.vy = -s.vy * 0.22; s.vRot += (Math.random() - 0.5) * 1.3; }
          else s.vy = 0;
          s.vx *= 0.84; s.vz *= 0.84;
        }
        // Real glass shoulder height bound (always fully visible inside the jar, never sliced!)
        if (s.y > 1.32) {
          s.y = 1.32;
          s.vy = -Math.max(0.28, Math.abs(s.vy) * 0.26);
          s.vx *= 0.86; s.vz *= 0.86;
        }

        const r = Math.hypot(s.x, s.z);
        if (r > maxR) {
          const nx = s.x / r, nz = s.z / r;
          s.x = nx * maxR; s.z = nz * maxR;
          const vn = s.vx * nx + s.vz * nz;
          if (vn > 0) {
            s.vx -= 1.32 * vn * nx; s.vz -= 1.32 * vn * nz;
            const tx = -nz * (s.swirlBias || 1), tz = nx * (s.swirlBias || 1);
            s.vx += tx * vn * 0.42; s.vz += tz * vn * 0.42;
            if (vn > 0.45) s.vy += Math.min(0.42, vn * 0.22);
            s.vRot += (Math.random() - 0.5) * 2.8;
            s.vTiltZ += (Math.random() - 0.5) * 1.6;
          }
        }
      }

      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            const a = this.slips[i], b = this.slips[j];
            const dx = b.x - a.x, dy = (b.y - a.y) * 2.8, dz = b.z - a.z;
            const d2 = dx * dx + dy * dy + dz * dz;
            const minD = 0.215;
            if (d2 < minD * minD && d2 > 0.00001) {
              const d = Math.sqrt(d2);
              const nx = dx / d, ny = dy / d, nz = dz / d;
              const overlap = (minD - d) * 0.34;
              a.x -= nx * overlap; a.y -= ny * overlap * 0.38; a.z -= nz * overlap;
              b.x += nx * overlap; b.y += ny * overlap * 0.38; b.z += nz * overlap;

              const rvx = b.vx - a.vx, rvy = b.vy - a.vy, rvz = b.vz - a.vz;
              const vn = rvx * nx + rvy * ny + rvz * nz;
              if (vn < 0) {
                const jImp = (-1.32 * vn) / (1 / (a.mass || 1) + 1 / (b.mass || 1));
                a.vx -= (jImp * nx) / (a.mass || 1); a.vy -= (jImp * ny * 0.42) / (a.mass || 1); a.vz -= (jImp * nz) / (a.mass || 1);
                b.vx += (jImp * nx) / (b.mass || 1); b.vy += (jImp * ny * 0.42) / (b.mass || 1); b.vz += (jImp * nz) / (b.mass || 1);
                // Only add random tumble spin on real brisk impacts (never jitter while resting!)
                if (vn < -0.28) {
                  a.vRot += (Math.random() - 0.5) * 0.85;
                  b.vRot += (Math.random() - 0.5) * 0.85;
                }
              }
            }
          }
        }
        // Keep separated slips strictly inside the glass floor & sidewalls
        for (let i = 0; i < n; i++) {
          const s = this.slips[i];
          if (s.y < 0.085) s.y = 0.085;
          if (s.y > 1.32) s.y = 1.32;
          const r = Math.hypot(s.x, s.z);
          if (r > maxR) { s.x = (s.x / r) * maxR; s.z = (s.z / r) * maxR; }
        }
      }
    }

    update(dt) {
      const camLerp = 1 - Math.exp(-8.5 * dt);
      this.camYaw += (this.targetYaw - this.camYaw) * camLerp;
      this.camPitch += (this.targetPitch - this.camPitch) * camLerp;
      this.camZoom += (this.targetZoom - this.camZoom) * camLerp;

      // Continuous smooth back-and-forth daylight shadow drift (never jumps!)
      if (this.autoSun) {
        this.sunPhase += dt * 0.22;
        this.sunAngleTarget = 90 + Math.sin(this.sunPhase - 0.72) * 68;
        if (this.onSunAutoTick) this.onSunAutoTick(this.sunAngleDeg);
      }
      this.sunAngleDeg += (this.sunAngleTarget - this.sunAngleDeg) * (1 - Math.exp(-3.4 * dt));

      this.lidVel += ((this.lidTarget - this.lidOpen) * 115 - this.lidVel * 14) * dt;
      this.lidOpen += this.lidVel * dt;

      // Subtle ceramic lid rattle physics on jar shake!
      this.lidRattleVel -= 9.8 * dt;
      this.lidRattleY += this.lidRattleVel * dt;
      if (this.lidRattleY < 0) {
        this.lidRattleY = 0;
        this.lidRattleVel = Math.abs(this.lidRattleVel) > 0.09 ? -this.lidRattleVel * 0.32 : 0;
      }
      this.lidRattleTiltVel += (-this.lidRattleTilt * 145 - this.lidRattleTiltVel * 12) * dt;
      this.lidRattleTilt = Math.max(-0.08, Math.min(0.08, this.lidRattleTilt + this.lidRattleTiltVel * dt));

      // Smiley ball keeps jumping happily while hovered & gives lively multi-bounces when tapped/clicked!
      this.ballBounceVel -= 9.5 * dt;
      this.ballBounceY += this.ballBounceVel * dt;
      if (this.ballBounceY <= 0) {
        this.ballBounceY = 0;
        if (this.isBallHovered) {
          this.ballBounceVel = 2.05;
          this.ballSquash = 0.82;
        } else if (Math.abs(this.ballBounceVel) > 0.32) {
          this.ballBounceVel = -this.ballBounceVel * 0.56;
          this.ballSquash = 0.80;
          this.ballTiltVel += (Math.random() > 0.5 ? 1 : -1) * Math.min(2.6, Math.abs(this.ballBounceVel));
        } else {
          this.ballBounceVel = 0;
        }
      }
      this.ballSquash += (1 - this.ballSquash) * Math.min(1, 11 * dt);
      this.ballTiltVel += (-this.ballTilt * 95 - this.ballTiltVel * 9) * dt;
      this.ballTilt = Math.max(-0.24, Math.min(0.24, this.ballTilt + this.ballTiltVel * dt));
      this.ballYawVel += ((-0.22 - this.ballYaw) * 28 - this.ballYawVel * 4.8) * dt;
      this.ballYaw = Math.max(-1.0, Math.min(0.65, this.ballYaw + this.ballYawVel * dt));
      this.ballPitchVel += ((0.14 - this.ballPitch) * 30 - this.ballPitchVel * 5.0) * dt;
      this.ballPitch = Math.max(-0.55, Math.min(0.65, this.ballPitch + this.ballPitchVel * dt));

      // Live black cat breathing, natural blinking, ear twitch, wiggle, greeting bubble & hearts!
      this.catTime += dt;
      this.catWaveTimer = Math.max(0, this.catWaveTimer - dt);
      this.catHappyTimer = Math.max(0, this.catHappyTimer - dt);
      this.catGreetTimer = Math.max(0, this.catGreetTimer - dt);
      this.catComboTimer = Math.max(0, this.catComboTimer - dt);

      // Auto-wave like a friendly click after 30s without clicking the cat (only when cat is unlocked & home jar is visible)
      const isHiddenOrModal =
        !this.catVisible ||
        (typeof document !== "undefined" && document.hidden) ||
        this.isDrawerOpen ||
        this.isDropping ||
        (typeof document !== "undefined" && typeof document.getElementById === "function" &&
          ["composer-modal", "guide-modal", "reader-modal", "settings-modal", "unlock-modal"].some((id) => {
            const el = document.getElementById(id);
            return el && !el.classList.contains("hidden");
          }));
      if (this.isCatHovered || this.catWaveTimer > 0 || isHiddenOrModal) {
        if (this.isCatHovered) this.catIdleTime = 0;
      } else {
        this.catIdleTime += dt;
        if (this.catIdleTime >= 30) {
          this.catIdleTime = 0;
          this.petCat();
        }
      }
      const isWaving = this.isCatHovered || this.catWaveTimer > 0;
      const waveTarget = isWaving ? 1 : 0;
      // Real damped spring physics for arm lift overshoot & soft cushion lower!
      this.catWaveVel += ((waveTarget - this.catWaveBlend) * 118 - this.catWaveVel * 13.8) * dt;
      this.catWaveBlend = Math.max(-0.04, Math.min(1.14, this.catWaveBlend + this.catWaveVel * dt));
      if (this.catWaveBlend > 0.04) {
        this.catWavePhase += dt * (isWaving ? 11.4 : 5.2);
      } else {
        this.catWavePhase = 0;
      }
      // Subtle volume-preserving squash & stretch spring
      this.catSquashVel += (-this.catSquash * 165 - this.catSquashVel * 14.0) * dt;
      this.catSquash = Math.max(-0.14, Math.min(0.14, this.catSquash + this.catSquashVel * dt));

      this.catHoverBurst = Math.max(0, this.catHoverBurst - dt * 2.1);
      this.catRockVel += (-this.catBodyRock * 88 - this.catRockVel * 7.4) * dt;
      this.catBodyRock = Math.max(-0.18, Math.min(0.18, this.catBodyRock + this.catRockVel * dt));

      for (let i = this.catParticles.length - 1; i >= 0; i--) {
        const pt = this.catParticles[i];
        pt.x += (pt.vx + Math.sin(this.catTime * 5 + pt.phase) * 9) * dt;
        pt.y += pt.vy * dt;
        pt.vy *= Math.pow(0.86, dt);
        pt.life -= pt.decay * dt;
        if (pt.life <= 0) this.catParticles.splice(i, 1);
      }

      this.catLookX += (this.catLookTargetX - this.catLookX) * Math.min(1, 9 * dt);
      this.catLookY += (this.catLookTargetY - this.catLookY) * Math.min(1, 9 * dt);

      const wasAirborne = this.catHopY > 0.001;
      this.catHopVel -= 10.5 * dt;
      this.catHopY += this.catHopVel * dt;
      if (this.catHopY <= 0) {
        if (wasAirborne && this.catHopVel < -0.6) {
          this.catSquashVel = -Math.min(2.6, Math.abs(this.catHopVel) * 1.1);
        }
        this.catHopY = 0;
        this.catHopVel = 0;
      }

      if (this.catBlinkPhase >= 0) {
        this.catBlinkPhase += dt / this.catBlinkDuration;
        if (this.catBlinkPhase >= 1) {
          this.catBlink = 0;
          this.catBlinkPhase = -1;
          if (this.catDoubleBlink) {
            this.catDoubleBlink = false;
            this.catNextBlink = 0.14;
          } else {
            this.catNextBlink = 2.6 + Math.random() * 2.8;
          }
        } else {
          this.catBlink = Math.sin(this.catBlinkPhase * Math.PI);
        }
      } else {
        this.catNextBlink -= dt;
        if (this.catNextBlink <= 0) {
          this.catBlinkPhase = 0;
          this.catBlinkDuration = 0.14 + Math.random() * 0.05;
          if (Math.random() < 0.24) this.catDoubleBlink = true;
        }
      }

      if (this.catEarTwitch > 0) {
        this.catEarTwitch = Math.max(0, this.catEarTwitch - dt * 3.8);
      } else {
        this.catNextTwitch -= dt;
        if (this.catNextTwitch <= 0) {
          this.catEarTwitch = 0.85;
          this.catNextTwitch = 4.5 + Math.random() * 4.5;
        }
      }

      let targetX = this.jarGrabOffsetX;
      let targetY = this.jarGrabOffsetY;
      let targetTilt = this.jarGrabTilt;

      if (this.shakeSeq) {
        const sq = this.shakeSeq;
        sq.elapsed += dt;
        const p = Math.min(1, sq.elapsed / sq.duration);
        const env = Math.sin(p * Math.PI);
        const decay = Math.exp(-p * 1.85);
        const wave = Math.sin(sq.elapsed * (sq.energetic ? 27 : 22)) * sq.dir;

        targetX = wave * Math.min(0.36, 0.21 * decay * sq.strength);
        targetY = env * Math.min(0.24, 0.14 * sq.strength) + Math.abs(Math.sin(sq.elapsed * 24)) * 0.03 * decay;
        targetTilt = wave * Math.min(0.24, 0.16 * decay * sq.strength);

        const beat = Math.floor(sq.elapsed * (sq.energetic ? 7.2 : 5.2));
        if (beat !== sq.lastBeat && p < 0.84) {
          sq.lastBeat = beat;
          this.onJarShakeAudio(Math.max(0.28, Math.min(1.0, decay * sq.strength * 0.85)));
          const side = beat % 2 === 0 ? sq.dir : -sq.dir;
          if (sq.energetic) {
            this.lidRattleVel = Math.max(this.lidRattleVel, 0.22 * decay);
            this.lidRattleTiltVel += -side * 0.42 * decay;
          }
          const kickMul = sq.energetic ? 1.55 : 1.0;
          for (const s of this.slips) {
            const m = s.mass || 1;
            const randAng = Math.random() * Math.PI * 2;
            s.vx += (side * (0.75 + Math.random() * 0.55) + Math.cos(randAng) * 0.48) * decay * kickMul / m;
            s.vz += (sq.swirlDir * side * 0.48 + Math.sin(randAng) * 0.52) * decay * kickMul / m;
            s.vy += (0.42 + Math.random() * 0.48) * decay * kickMul / m;
            s.vRot += (Math.random() - 0.5) * 5.6 * decay * kickMul;
            s.vTiltX += (Math.random() - 0.5) * 3.8 * decay * kickMul;
            s.vTiltZ += (-side * 1.45 + (Math.random() - 0.5) * 1.8) * decay * kickMul;
          }
        }
        if (sq.elapsed >= sq.duration) {
          this.shakeSeq = null;
          this.onJarSettleAudio();
        }
      }

      const kPos = this.dragMode === "jar" || this.shakeSeq ? 230 : 145;
      const dPos = this.dragMode === "jar" || this.shakeSeq ? 15 : 10.5;
      this.jarVelX += ((targetX - this.jarPosX) * kPos - this.jarVelX * dPos) * dt;
      this.jarVelY += ((targetY - this.jarPosY) * kPos - this.jarVelY * dPos) * dt;

      const accelX = (this.jarVelX - this.prevJarVelX) / Math.max(0.004, dt);
      this.prevJarVelX = this.jarVelX;

      this.jarPosX += this.jarVelX * dt;
      this.jarPosY = Math.max(0, this.jarPosY + this.jarVelY * dt);

      this.jarTiltVel += ((targetTilt - this.jarTilt) * 165 - this.jarTiltVel * 9.5) * dt;
      this.jarTilt += this.jarTiltVel * dt;

      const yawVel = (this.camYaw - this.prevCamYaw) / Math.max(0.004, dt);
      this.prevCamYaw = this.camYaw;
      this.camYawVel += (yawVel - this.camYawVel) * Math.min(1, 14 * dt);
      const pitchVel = (this.camPitch - this.prevCamPitch) / Math.max(0.004, dt);
      this.prevCamPitch = this.camPitch;
      this.camPitchVel += (pitchVel - this.camPitchVel) * Math.min(1, 14 * dt);

      // Top-view & rapid-orbit jar physics: gentle tangential slip swirl + heavy ceramic lid inertia lag!
      const orbitSpeed = Math.abs(yawVel) + Math.abs(pitchVel) * 0.7;
      if (orbitSpeed > 1.8 && this.dragMode === "orbit") {
        const swirlPush = Math.max(-0.42, Math.min(0.42, yawVel * 0.085)) * dt * 8;
        this.lidRattleTiltVel += Math.max(-0.6, Math.min(0.6, -yawVel * 0.065)) * dt * 10;
        if (orbitSpeed > 3.2) {
          this.lidRattleVel = Math.max(this.lidRattleVel, Math.min(0.11, orbitSpeed * 0.014));
        }
        if (this.slips.length > 0 && Math.abs(yawVel) > 2.2) {
          this.slipsAwakeTimer = Math.max(this.slipsAwakeTimer, 0.35);
          for (const s of this.slips) {
            const m = s.mass || 1;
            s.vx += (-s.z * swirlPush) / m;
            s.vz += (s.x * swirlPush) / m;
            s.vRot += swirlPush * 0.6;
          }
        }
      }

      // Secondary spring tail follow-through reacting to hops, waves, rocking & camera orbit!
      const tailTarget = -this.catBodyRock * 2.2 + Math.max(-0.22, Math.min(0.22, yawVel * 0.06)) + this.catHopVel * 0.08;
      this.catTailVel += ((tailTarget - this.catTailAngle) * 42 - this.catTailVel * 5.2) * dt;
      this.catTailAngle = Math.max(-0.34, Math.min(0.34, this.catTailAngle + this.catTailVel * dt));

      // Real 3D snow-cap spring-inertia physics (slides, lifts & sheds flakes on rotate/hop/shake!)
      if (this.season === "winter" && this.catVisible) {
        const gravSlideX = Math.sin(0.165 + this.catBodyRock) * 0.028;
        const inertialX = -yawVel * 0.018 - accelX * 0.00055 - this.catRockVel * 0.022;
        const inertialZ = Math.abs(yawVel) * 0.006 - this.camPitchVel * 0.012;
        this.snowVelX += ((gravSlideX + inertialX - this.snowOffX) * 62 - this.snowVelX * 7.8) * dt;
        this.snowVelZ += ((inertialZ - this.snowOffZ) * 62 - this.snowVelZ * 7.8) * dt;
        this.snowOffX = Math.max(-0.085, Math.min(0.085, this.snowOffX + this.snowVelX * dt));
        this.snowOffZ = Math.max(-0.065, Math.min(0.065, this.snowOffZ + this.snowVelZ * dt));

        // Vertical hop bounce / gravity separation when the cat jumps or shakes!
        if (this.catHopVel > 0.5) {
          this.snowLiftVel = Math.max(this.snowLiftVel, this.catHopVel * 0.065);
        }
        this.snowLiftVel -= 1.85 * dt;
        this.snowLiftY += this.snowLiftVel * dt;
        if (this.snowLiftY < 0) {
          this.snowLiftY = 0;
          this.snowLiftVel = Math.abs(this.snowLiftVel) > 0.08 ? -this.snowLiftVel * 0.24 : 0;
        }
        if (this.snowLiftY > 0.095) { this.snowLiftY = 0.095; this.snowLiftVel *= -0.2; }

        // Shed sparkling tiny snow-powder crumbs during fast rotation, hopping, or shaking
        const motionEnergy = Math.abs(yawVel) * 0.5 + Math.abs(this.catHopVel) * 0.65 + Math.abs(accelX) * 0.02 + Math.abs(this.catRockVel) * 0.4;
        if (motionEnergy > 0.65 && this.snowFlakes.length < 22 && Math.random() < Math.min(0.85, motionEnergy * dt * 6.5)) {
          this.snowFlakes.push({
            x: this.catPos[0] + (Math.random() - 0.5) * 0.22 + this.snowOffX,
            y: 1.15 + this.catHopY + this.snowLiftY,
            z: this.catPos[2] + (Math.random() - 0.5) * 0.16 + this.snowOffZ,
            vx: (Math.random() - 0.5) * 0.55 - yawVel * 0.08,
            vy: 0.18 + Math.random() * 0.25,
            vz: (Math.random() - 0.5) * 0.45,
            r: 1.3 + Math.random() * 1.5,
            life: 1.0,
            phase: Math.random() * Math.PI * 2,
          });
        }
        for (let i = this.snowFlakes.length - 1; i >= 0; i--) {
          const sf = this.snowFlakes[i];
          sf.vy -= 1.05 * dt;
          sf.x += (sf.vx + Math.sin(this.catTime * 4.5 + sf.phase) * 0.14) * dt;
          sf.y += sf.vy * dt;
          sf.z += sf.vz * dt;
          sf.life -= dt * 0.85;
          if (sf.y <= 0.015 || sf.life <= 0) this.snowFlakes.splice(i, 1);
        }
      }

      // Rainy-season falling raindrops & bouncing splashes onto the cat's umbrella canopy!
      if (this.season === "rainy" && this.catVisible) {
        if (this.rainDrops.length === 0) {
          for (let i = 0; i < 20; i++) {
            this.rainDrops.push({
              x: (Math.random() - 0.5) * 1.25,
              y: 0.3 + Math.random() * 2.1,
              z: (Math.random() - 0.5) * 1.1,
              spd: 2.2 + Math.random() * 0.9,
              len: 0.14 + Math.random() * 0.10,
            });
          }
        }
        for (const rd of this.rainDrops) {
          rd.y -= rd.spd * dt;
          rd.x -= 0.26 * dt;
          const distDome = Math.hypot(rd.x - 0.06, rd.z - (-0.02));
          const domeY = distDome < 0.56 ? 1.56 - (distDome / 0.56) * (distDome / 0.56) * 0.21 : -1;
          if (domeY > 0 && rd.y <= domeY && rd.y >= domeY - 0.28) {
            if (this.rainSplashes.length < 18) {
              this.rainSplashes.push({ x: rd.x, y: domeY + 0.012, z: rd.z, life: 1.0, maxR: 0.06 + Math.random() * 0.04 });
            }
            rd.x = (Math.random() - 0.5) * 1.25 + 0.18;
            rd.y = 2.0 + Math.random() * 0.7;
            rd.z = (Math.random() - 0.5) * 1.1;
          } else if (rd.y <= 0.04) {
            rd.x = (Math.random() - 0.5) * 1.25 + 0.18;
            rd.y = 2.0 + Math.random() * 0.7;
            rd.z = (Math.random() - 0.5) * 1.1;
          }
        }
        for (let i = this.rainSplashes.length - 1; i >= 0; i--) {
          const sp = this.rainSplashes[i];
          sp.life -= dt * 2.8;
          if (sp.life <= 0) this.rainSplashes.splice(i, 1);
        }
      }

      // Realistic coupled pendulum + outward centrifugal lift + twist physics for the OUTSIDE hanging 2027 tag!
      const sway = Math.sin(performance.now() * 0.00145) * 0.024;
      const targetTag = sway - this.jarTilt * 0.85;
      const swingDrive = -accelX * 0.011 + yawVel * 0.088;
      this.tagVel += ((targetTag - this.tagAngle) * 28 + swingDrive - this.tagVel * 3.0) * dt;
      this.tagAngle = Math.max(-0.58, Math.min(0.58, this.tagAngle + this.tagVel * dt));

      // Outward lift off the glass wall driven by centrifugal spin, horizontal shake & gentle breeze
      const liftDrive = Math.min(0.52, Math.abs(yawVel) * 0.095 + Math.abs(accelX) * 0.006 + Math.abs(this.tagVel) * 0.05);
      const restLift = 0.02 + Math.max(0, Math.sin(performance.now() * 0.0018) * 0.014);
      const targetLift = Math.max(restLift, liftDrive);
      this.tagLiftVel += ((targetLift - this.tagLift) * 32 - this.tagLiftVel * 4.4) * dt;
      this.tagLift = Math.max(0, Math.min(0.62, this.tagLift + this.tagLiftVel * dt));

      this.tagTwistVel += (-this.tagTwist * 20 + yawVel * 0.30 - accelX * 0.014 - this.tagTwistVel * 3.6) * dt;
      this.tagTwist = Math.max(-0.55, Math.min(0.55, this.tagTwist + this.tagTwistVel * dt));

      // Keep slips 100% frozen & motionless whenever the jar is static!
      const jarMoving =
        this.dragMode === "jar" ||
        Boolean(this.shakeSeq) ||
        Math.abs(accelX) > 2.5 ||
        Math.abs(this.jarTilt) > 0.012 ||
        Math.abs(this.jarVelX) > 0.012 ||
        Math.abs(this.jarVelY) > 0.012;

      if (jarMoving) {
        this.slipsAwakeTimer = Math.max(this.slipsAwakeTimer, 0.9);
      }

      if (this.slipsAwakeTimer > 0) {
        this.slipsAwakeTimer = Math.max(0, this.slipsAwakeTimer - dt);
        this.stepSlips(dt, accelX);
        if (this.slipsAwakeTimer === 0) this.freezeSlips();
      }

      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const b = this.bursts[i];
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        b.vy -= 1.8 * dt;
        b.life -= dt * 1.3;
        if (b.life <= 0) this.bursts.splice(i, 1);
      }
    }

    // ---------------- Drawing Helpers ----------------
    drawPoly(ctx, pts, fill, stroke, lineWidth = 1.4, lineJoin = "round") {
      if (pts.length < 3) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.lineJoin = lineJoin;
        ctx.stroke();
      }
    }

    drawBox(ctx, cam, sun, center, size, rotY, colors, toWorldFn = null) {
      const [cx, cy, cz] = center;
      const [hw, hh, hd] = [size[0] / 2, size[1] / 2, size[2] / 2];
      const cosR = Math.cos(rotY), sinR = Math.sin(rotY);
      const xform = (lx, ly, lz) => {
        const p = [cx + lx * cosR - lz * sinR, cy + ly, cz + lx * sinR + lz * cosR];
        return toWorldFn ? toWorldFn(p[0], p[1], p[2]) : p;
      };
      const v = [
        xform(-hw, -hh, -hd), xform(hw, -hh, -hd), xform(hw, -hh, hd), xform(-hw, -hh, hd),
        xform(-hw, hh, -hd),  xform(hw, hh, -hd),  xform(hw, hh, hd),  xform(-hw, hh, hd),
      ];
      const wc = [0, 1, 2, 3, 4, 5, 6, 7].reduce((a, i) => [a[0] + v[i][0] / 8, a[1] + v[i][1] / 8, a[2] + v[i][2] / 8], [0, 0, 0]);
      const faces = [
        { idx: [4, 5, 6, 7], top: true },
        { idx: [0, 3, 2, 1] }, { idx: [3, 2, 6, 7] },
        { idx: [1, 0, 4, 5] }, { idx: [2, 1, 5, 6] }, { idx: [0, 3, 7, 4] },
      ];
      const drawable = [];
      for (const f of faces) {
        const p0 = v[f.idx[0]], p1 = v[f.idx[1]], p2 = v[f.idx[2]], p3 = v[f.idx[3]];
        const fc = [(p0[0] + p1[0] + p2[0] + p3[0]) / 4, (p0[1] + p1[1] + p2[1] + p3[1]) / 4, (p0[2] + p1[2] + p2[2] + p3[2]) / 4];
        let n = norm3(cross3(sub3(p1, p0), sub3(p3, p0)));
        if (dot3(n, sub3(fc, wc)) < 0) n = [-n[0], -n[1], -n[2]];
        if (dot3(n, sub3(cam.pos, fc)) <= 0) continue;
        const lit = dot3(n, sun);
        let fill = colors.dark;
        if (f.top) fill = colors.top || colors.light;
        else if (lit > 0.30) fill = colors.light;
        else if (lit > -0.18) fill = colors.mid || colors.light;
        const pPts = f.idx.map((i) => this.project(v[i], cam));
        drawable.push({ pPts, fill, depth: pPts.reduce((s, p) => s + p.z, 0) / 4 });
      }
      drawable.sort((a, b) => b.depth - a.depth);
      for (const d of drawable) this.drawPoly(ctx, d.pPts, d.fill, PAL.ink, colors.lineWidth || 1.2);
      return v;
    }

    roundedRectRing(hw, hd, r, y, cornerSteps = 14) {
      const pts = [];
      const corners = [
        { cx: hw - r, cz: hd - r, a0: 0, a1: Math.PI / 2 },
        { cx: -hw + r, cz: hd - r, a0: Math.PI / 2, a1: Math.PI },
        { cx: -hw + r, cz: -hd + r, a0: Math.PI, a1: (Math.PI * 3) / 2 },
        { cx: hw - r, cz: -hd + r, a0: (Math.PI * 3) / 2, a1: Math.PI * 2 },
      ];
      for (const c of corners) {
        for (let i = 0; i <= cornerSteps; i++) {
          const a = c.a0 + ((c.a1 - c.a0) * i) / cornerSteps;
          pts.push([c.cx + Math.cos(a) * r, y, c.cz + Math.sin(a) * r]);
        }
      }
      return pts;
    }

    drawTerraceDeck(ctx, cam, sun) {
      const hw = 2.08, hd = 1.66, cr = 0.34;
      const topY = 0, lipY = -0.14, footY = -0.24;

      for (const [grow, dx, dz, alpha] of [[0.16, 0.22, 0.24, 0.08], [0.08, 0.14, 0.15, 0.12]]) {
        const shRing = this.roundedRectRing(hw + grow, hd + grow, cr + grow * 0.5, footY - 0.015).map((p) =>
          this.project([p[0] + dx, p[1], p[2] + dz], cam)
        );
        this.drawPoly(ctx, shRing, `rgba(38, 48, 52, ${alpha})`, null);
      }

      const drawRoundedSlab = (sHw, sHd, sCr, yTop, yBot, colTop, colLight, colDark, strokeW) => {
        const topR = this.roundedRectRing(sHw, sHd, sCr, yTop);
        const botR = this.roundedRectRing(sHw, sHd, sCr, yBot);
        const len = topR.length;
        const faces = [], botVis = [];
        for (let i = 0; i < len; i++) {
          const j = (i + 1) % len;
          const p0 = botR[i], p1 = botR[j], p2 = topR[j], p3 = topR[i];
          const fc = [(p0[0] + p1[0] + p2[0] + p3[0]) / 4, (p0[1] + p1[1] + p2[1] + p3[1]) / 4, (p0[2] + p1[2] + p2[2] + p3[2]) / 4];
          const n = norm3(cross3(sub3(p3, p0), sub3(p1, p0)));
          const vis = dot3(n, sub3(cam.pos, fc)) > 0;
          botVis.push(vis);
          if (!vis) continue;
          const lit = dot3(n, sun);
          faces.push({
            pts: [p0, p1, p2, p3].map((p) => this.project(p, cam)),
            fill: lit > 0.2 ? colLight : colDark,
            depth: this.project(fc, cam).z,
          });
        }
        faces.sort((a, b) => b.depth - a.depth);
        for (const f of faces) this.drawPoly(ctx, f.pts, f.fill, f.fill, 0.5);

        ctx.save();
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = strokeW;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        let run = [];
        for (let i = 0; i <= len; i++) {
          const idx = i % len;
          if (i < len && botVis[idx]) run.push(this.project(botR[idx], cam));
          else if (run.length > 0) {
            run.push(this.project(botR[idx], cam));
            this.tracePts(ctx, run, false);
            ctx.stroke();
            run = [];
          }
        }
        ctx.restore();

        if (colTop) this.drawPoly(ctx, topR.map((p) => this.project(p, cam)), colTop, PAL.ink, strokeW);
      };

      const slabPal = resolveBgVariant(this.bgTheme).slab;
      drawRoundedSlab(hw - 0.14, hd - 0.12, cr * 0.85, lipY, footY, null, slabPal.sideD, slabPal.foot, 1.45);
      drawRoundedSlab(hw, hd, cr, topY, lipY, slabPal.top, slabPal.sideL, slabPal.sideD, 1.75);

      ctx.save();
      const topOutline = this.roundedRectRing(hw, hd, cr, topY + 0.001).map((p) => this.project(p, cam));
      this.tracePts(ctx, topOutline, true);
      ctx.clip();

      const plankZ = [-hd, -1.00, -0.34, 0.34, 1.00, hd];
      for (let i = 0; i < plankZ.length - 1; i++) {
        if (i % 2 === 1) {
          this.drawPoly(ctx, [
            [-hw, 0.001, plankZ[i]], [hw, 0.001, plankZ[i]],
            [hw, 0.001, plankZ[i + 1]], [-hw, 0.001, plankZ[i + 1]],
          ].map((p) => this.project(p, cam)), "rgba(38, 48, 52, 0.032)", null);
        }
      }
      ctx.strokeStyle = "rgba(38, 48, 52, 0.16)";
      ctx.lineWidth = 1;
      for (let i = 1; i < plankZ.length - 1; i++) {
        const a = this.project([-hw, 0.002, plankZ[i]], cam);
        const b = this.project([hw, 0.002, plankZ[i]], cam);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      const joints = [
        [-0.78, plankZ[0], plankZ[1]], [0.92, plankZ[1], plankZ[2]],
        [-1.12, plankZ[2], plankZ[3]], [0.56, plankZ[3], plankZ[4]], [-0.34, plankZ[4], plankZ[5]],
      ];
      ctx.strokeStyle = "rgba(38, 48, 52, 0.12)";
      for (const [x, z0, z1] of joints) {
        const a = this.project([x, 0.002, z0], cam);
        const b = this.project([x, 0.002, z1], cam);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }

      const sunNorm = this.sunAngleDeg / 180;
      const gx = -hw + sunNorm * hw * 2;
      const pL = this.project([gx - 1.8, 0.002, -hd], cam);
      const pR = this.project([gx + 1.8, 0.002, hd], cam);
      const beam = ctx.createLinearGradient(pL.x, pL.y, pR.x, pR.y);
      beam.addColorStop(0, "rgba(255, 253, 244, 0.22)");
      beam.addColorStop(0.5, "rgba(255, 253, 244, 0)");
      beam.addColorStop(1, "rgba(42, 54, 62, 0.08)");
      ctx.fillStyle = beam;
      ctx.fillRect(0, 0, this.W, this.H);

      const insetRing = this.roundedRectRing(hw - 0.11, hd - 0.10, cr * 0.72, 0.002).map((p) => this.project(p, cam));
      this.drawPoly(ctx, insetRing, null, "rgba(38, 48, 52, 0.14)", 1.0);
      for (const [px, pz] of [[-hw + 0.23, -hd + 0.23], [hw - 0.23, -hd + 0.23], [hw - 0.23, hd - 0.23], [-hw + 0.23, hd - 0.23]]) {
        const pt = this.project([px, 0.003, pz], cam);
        ctx.fillStyle = "rgba(38, 48, 52, 0.25)";
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      this.drawPoly(ctx, topOutline, null, PAL.ink, 1.75);

      // Silky 64-segment inlaid compass coaster
      const coasterPts = [], coasterInner = [], coasterGroove = [];
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        coasterPts.push(this.project([Math.cos(a) * 1.14, 0.009, Math.sin(a) * 1.14], cam));
        coasterInner.push(this.project([Math.cos(a) * 1.02, 0.011, Math.sin(a) * 1.02], cam));
        coasterGroove.push(this.project([Math.cos(a) * 0.90, 0.012, Math.sin(a) * 0.90], cam));
      }
      this.drawPoly(ctx, coasterPts, PAL.coasterLight, PAL.ink, 1.5);
      this.drawPoly(ctx, coasterInner, PAL.coasterDark, "rgba(38, 48, 52, 0.30)", 0.9);
      this.drawPoly(ctx, coasterGroove, PAL.coasterLight, "rgba(38, 48, 52, 0.16)", 0.8);

      ctx.save();
      ctx.strokeStyle = "rgba(38, 48, 52, 0.32)";
      ctx.lineWidth = 1.0;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r0 = i % 3 === 0 ? 1.03 : 1.07;
        const p0 = this.project([Math.cos(a) * r0, 0.012, Math.sin(a) * r0], cam);
        const p1 = this.project([Math.cos(a) * 1.12, 0.012, Math.sin(a) * 1.12], cam);
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      }
      ctx.restore();
    }

    drawSmileyBall(ctx, cam, sun) {
      const [bx, baseY, bz] = this.ballPos;
      const by = baseY + this.ballBounceY;
      const r = this.ballRadius;

      // Grounded multi-layer cast shadow projected along the live sun direction
      const shEnd = this.projectShadowPoint([bx, by, bz], sun);
      for (const [radMul, alpha] of [[1.22, 0.08], [0.90, 0.13]]) {
        const pts = [];
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * Math.PI * 2;
          const cx = bx * 0.42 + shEnd[0] * 0.58;
          const cz = bz * 0.42 + shEnd[2] * 0.58;
          pts.push(this.project([cx + Math.cos(a) * r * radMul, 0.005, cz + Math.sin(a) * r * radMul], cam));
        }
        this.drawPoly(ctx, pts, `rgba(38, 48, 52, ${alpha})`, null);
      }

      // Soft contact ambient occlusion directly beneath the resting point
      const aoAlpha = Math.max(0.05, 0.25 - this.ballBounceY * 0.36);
      const aoPts = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        aoPts.push(this.project([bx + Math.cos(a) * r * 0.64, 0.006, bz + Math.sin(a) * r * 0.64], cam));
      }
      this.drawPoly(ctx, aoPts, `rgba(38, 48, 52, ${aoAlpha.toFixed(3)})`, null);

      const baseCenter = this.project([bx, baseY, bz], cam);
      const center = this.project([bx, by, bz], cam);
      const edge = this.project([bx + cam.right[0] * r, by + cam.right[1] * r, bz + cam.right[2] * r], cam);
      const sr = Math.max(10, Math.hypot(edge.x - center.x, edge.y - center.y));
      // Keep hit-test anchored at both resting & current bouncing position for effortless tapping!
      this._ballBaseScreen = { x: baseCenter.x, y: baseCenter.y, r: sr };
      this._ballCurrentScreen = { x: center.x, y: center.y, r: sr };

      // Dynamic squash-and-stretch aligned smoothly to the ground bounce normal
      const sq = this.ballSquash || 1;
      const sx = 2 - sq;
      const sy = sq;

      // 3D basis for the smiley ball (rotates with ballYaw, ballPitch, ballTilt — true 3D orbiting!)
      const yaw = this.ballYaw ?? -0.22;
      const pitch = this.ballPitch ?? 0.14;
      const roll = this.ballTilt || 0;
      const cyB = Math.cos(yaw), syB = Math.sin(yaw);
      const cpB = Math.cos(pitch), spB = Math.sin(pitch);
      const crB = Math.cos(roll), srB = Math.sin(roll);
      const sphereToWorld = (lx, ly, lz) => {
        // Apply roll (Z), then pitch (X), then yaw (Y)
        const rx = lx * crB - ly * srB;
        const ry0 = lx * srB + ly * crB;
        const ry = ry0 * cpB - lz * spB;
        const rz0 = ry0 * spB + lz * cpB;
        const wx = rx * cyB + rz0 * syB;
        const wz = -rx * syB + rz0 * cyB;
        return [wx, ry, wz];
      };
      const spherePoint = (lon, lat, radScale = 1) => {
        const cl = Math.cos(lat), sl = Math.sin(lat);
        const dirL = [Math.sin(lon) * cl, sl, Math.cos(lon) * cl];
        const dirW = norm3(sphereToWorld(dirL[0], dirL[1], dirL[2]));
        const pW = [
          bx + dirW[0] * r * radScale * sx,
          by + dirW[1] * r * radScale * sy,
          bz + dirW[2] * r * radScale * sx,
        ];
        return { pW, dirW, pS: this.project(pW, cam) };
      };
      const toCam = norm3(sub3(cam.pos, [bx, by, bz]));

      // Draw a rounded patch wrapped seamlessly onto the curved 3D sphere surface
      const drawSpherePatch = (lon, lat, radLon, radLat, fill, steps = 16) => {
        const cPt = spherePoint(lon, lat);
        if (dot3(cPt.dirW, toCam) <= 0.04) return;
        const pts = [];
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const sp = spherePoint(lon + Math.cos(a) * radLon, lat + Math.sin(a) * radLat);
          if (dot3(sp.dirW, toCam) > -0.02) pts.push(sp.pS);
        }
        if (pts.length >= 3) this.drawPoly(ctx, pts, fill, null);
      };

      // True 3D glossy vinyl sphere rendering
      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.scale(sx, sy);

      const sun2x = dot3(sun, cam.right);
      const sun2y = -dot3(sun, cam.up);
      const grad = ctx.createRadialGradient(
        sun2x * sr * 0.42, sun2y * sr * 0.40 - sr * 0.14, sr * 0.06,
        0, 0, sr * 1.08
      );
      grad.addColorStop(0.0, "#fff8b8");
      grad.addColorStop(0.28, "#fbe05c");
      grad.addColorStop(0.66, "#ebb72c");
      grad.addColorStop(0.90, "#cf911a");
      grad.addColorStop(1.0, "#b17512");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, sr, 0, Math.PI * 2);
      ctx.fill();

      // Clip interior shading, specular softbox & bounce light strictly inside sphere
      ctx.save();
      ctx.clip();

      // Cool sage-cream terrace deck bounce light on bottom underside (makes sphere pop in 3D!)
      const bounceGrad = ctx.createRadialGradient(
        -sun2x * sr * 0.22, sr * 0.72, sr * 0.05,
        0, sr * 0.42, sr * 0.95
      );
      bounceGrad.addColorStop(0, "rgba(232, 244, 236, 0.42)");
      bounceGrad.addColorStop(0.55, "rgba(232, 244, 236, 0.10)");
      bounceGrad.addColorStop(1, "rgba(232, 244, 236, 0)");
      ctx.fillStyle = bounceGrad;
      ctx.fillRect(-sr, -sr, sr * 2, sr * 2);

      // Soft rim-light crescent opposite the main sun source
      ctx.strokeStyle = "rgba(255, 249, 206, 0.46)";
      ctx.lineWidth = sr * 0.11;
      ctx.beginPath();
      ctx.arc(-sun2x * sr * 0.26, -sun2y * sr * 0.22, sr * 0.96, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
      ctx.restore();

      // True 3D surface-projected facial features (clipped cleanly to the sphere's screen ellipse!)
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, sr * sx, sr * sy, 0, 0, Math.PI * 2);
      ctx.clip();

      // Soft rosy blush cheeks wrapped onto sphere curvature
      drawSpherePatch(-0.56, -0.10, 0.15, 0.095, "rgba(234, 122, 102, 0.42)");
      drawSpherePatch(0.56, -0.10, 0.15, 0.095, "rgba(234, 122, 102, 0.42)");

      // Expressive oval dark eyes following sphere curvature
      drawSpherePatch(-0.29, 0.21, 0.095, 0.155, PAL.ink);
      drawSpherePatch(0.29, 0.21, 0.095, 0.155, PAL.ink);

      // Crisp specular eye catchlights
      drawSpherePatch(-0.32, 0.26, 0.036, 0.044, "#fffef5");
      drawSpherePatch(0.26, 0.26, 0.036, 0.044, "#fffef5");

      // Sweet curved 3D smile sampled directly along the sphere surface
      const smilePts = [];
      for (let i = 0; i <= 18; i++) {
        const u = -0.37 + (i / 18) * 0.74;
        const v = -0.09 - Math.cos((u / 0.37) * (Math.PI / 2)) * 0.19;
        const sp = spherePoint(u, v, 1.005);
        if (dot3(sp.dirW, toCam) > 0.05) {
          smilePts.push(sp.pS);
        }
      }
      if (smilePts.length >= 2) {
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = Math.max(1.8, sr * 0.078);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        this.tracePts(ctx, smilePts, false);
        ctx.stroke();
      }

      // Glossy double studio softbox reflection layered gently over the curved vinyl skin
      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.scale(sx, sy);
      ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
      ctx.beginPath();
      ctx.ellipse(sun2x * sr * 0.34, sun2y * sr * 0.34 - sr * 0.18, sr * 0.21, sr * 0.115, -0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
      ctx.beginPath();
      ctx.arc(sun2x * sr * 0.44, sun2y * sr * 0.42 - sr * 0.22, sr * 0.048, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();

      // Crisp outer cel-shaded ink contour matching the jar & porcelain lid
      ctx.save();
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, sr * sx, sr * sy, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Seamless plush 3D black cat sculpted after soft velvety figurine aesthetic:
    // Sleek silky 3D black cat (smooth matte-velvet finish, continuous pear-shaped seated loft with ZERO
    // round haunch spheres, plump terracotta-lined ears, luminous 3D glass-marble golden-amber eyes,
    // tiny taupe-brown nose, sculpted multi-toe paws, slender tapered tail & seamless waving arm!)
    drawBlackCat(ctx, cam, sun) {
      const cv = resolveCatVariant(this.catType);
      const isDarkCoat = cv.id === "black" || cv.id === "tabby";
      const [cx3, baseY3, cz3] = this.catPos;
      const catWorldY = baseY3 + this.catHopY;
      const S = this.catScale || 1.22;
      const facingYaw = -0.22;
      const t = this.catTime;
      const wave = this.catWaveBlend;
      const isExcited = wave > 0.20 || this.catHappyTimer > 0.05;
      const breath = Math.sin(t * 1.85) * 0.011;
      const rock = this.catBodyRock || 0;
      const tailSpeed = isExcited ? 4.4 : 1.55;
      const tailAmp = isExcited ? 0.14 : 0.08;
      const tailSway = Math.sin(t * tailSpeed) * tailAmp;
      const tailZSway = Math.cos(t * tailSpeed) * tailAmp * 0.5;
      // Signature curious tilt (~9.5° idle right tilt), gently reacting when hovered/petted
      const headTilt = 0.165 + Math.sin(t * 1.15) * 0.022 + wave * (0.045 + Math.sin(this.catWavePhase * 0.5) * 0.032);
      const headYaw = Math.max(-0.24, Math.min(0.24, (this.catLookX || 0) * 0.068));
      const earJerk = Math.sin(this.catEarTwitch * Math.PI * 3) * this.catEarTwitch * 0.14;

      // Grounded cast shadow opposite sunlight + soft contact AO beneath haunches & paws
      const shEnd = this.projectShadowPoint([cx3, 0.58 + this.catHopY * 0.4, cz3], sun);
      const sxDir = shEnd[0] - cx3;
      const szDir = shEnd[2] - cz3;
      const drawFloorOval = (ox, oz, rx, rz, alpha) => {
        if (alpha <= 0.005) return;
        const pts = [];
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          pts.push(this.project([ox + Math.cos(a) * rx, 0.006, oz + Math.sin(a) * rz], cam));
        }
        this.drawPoly(ctx, pts, `rgba(28, 36, 40, ${alpha})`, null);
      };
      const aoFade = Math.max(0.28, 1 - this.catHopY * 1.9);
      const cfSh = Math.cos(facingYaw), sfSh = Math.sin(facingYaw);
      const pawWorldXZ = (lx, lz) => [cx3 + (lx * cfSh + lz * sfSh) * S, cz3 + (-lx * sfSh + lz * cfSh) * S];
      drawFloorOval(cx3 + sxDir * 0.54, cz3 + szDir * 0.54, 0.44, 0.30, 0.070 * aoFade);
      drawFloorOval(cx3 + sxDir * 0.28, cz3 + szDir * 0.28, 0.38, 0.26, 0.105 * aoFade);
      const [hLx, hLz] = pawWorldXZ(-0.132, -0.056);
      const [hRx, hRz] = pawWorldXZ(0.132, -0.056);
      drawFloorOval(cx3, cz3 - 0.015 * S, 0.275, 0.228, 0.24 * aoFade);
      drawFloorOval(hLx, hLz, 0.135, 0.125, 0.11 * aoFade);
      drawFloorOval(hRx, hRz, 0.135, 0.125, 0.11 * aoFade);
      // Soft ambient front contact darkening directly beneath tucked velvet paws
      const [pLx, pLz] = pawWorldXZ(-0.068, 0.140);
      const [pRx, pRz] = pawWorldXZ(0.068, 0.140);
      drawFloorOval(pLx, pLz, 0.072, 0.060, 0.16 * aoFade);
      drawFloorOval(pRx, pRz, 0.072, 0.060, 0.16 * aoFade * Math.max(0, 1 - wave * 1.4));

      const cf = Math.cos(facingYaw), sf = Math.sin(facingYaw);
      const squash = this.catSquash || 0;
      const scaleY = Math.max(0.84, Math.min(1.16, 1 + squash));
      const scaleXZ = 1 / Math.sqrt(scaleY);
      const waveLean = -Math.max(0, Math.min(1, wave)) * 0.055;
      const crk = Math.cos(rock + waveLean), srk = Math.sin(rock + waveLean);
      const catToWorld = (lx, ly, lz, applyHop = true) => {
        const sx = lx * scaleXZ;
        const sz = lz * scaleXZ;
        const sy = ly * (1 + breath * 0.5) * scaleY;
        const rx = sx * crk - sy * srk;
        const ry = sx * srk + sy * crk;
        const wx = (rx * cf + sz * sf) * S + cx3;
        const wy = ry * S + (applyHop ? catWorldY : baseY3);
        const wz = (-rx * sf + sz * cf) * S + cz3;
        return [wx, wy, wz];
      };
      const vecToWorld = (vx, vy, vz) => {
        const rx = vx * crk - vy * srk;
        const ry = vx * srk + vy * crk;
        return norm3([rx * cf + vz * sf, ry, -rx * sf + vz * cf]);
      };

      // Head local transform (pivot nestled cleanly inside upper neck so tilting stays seamless!)
      const chT = Math.cos(headTilt), shT = Math.sin(headTilt);
      const chY = Math.cos(headYaw), shY = Math.sin(headYaw);
      const headPivotL = [0, 0.54 + breath * 0.45, 0.03];
      const headCenterOffsetY = 0.23;
      const headLocalToCat = (hx, hy, hz) => {
        const y0 = hy + headCenterOffsetY;
        const x1 = hx * chT - y0 * shT;
        const y1 = hx * shT + y0 * chT;
        const x2 = x1 * chY + hz * shY;
        const z2 = -x1 * shY + hz * chY;
        return [headPivotL[0] + x2, headPivotL[1] + y1, headPivotL[2] + z2];
      };
      const headDirToWorld = (hx, hy, hz) => {
        const x1 = hx * chT - hy * shT;
        const y1 = hx * shT + hy * chT;
        const x2 = x1 * chY + hz * shY;
        const z2 = -x1 * shY + hz * chY;
        return vecToWorld(x2, y1, z2);
      };

      // Generous anchored hit bounds & head screen anchor for smooth gaze tracking
      const bMinP = this.project(catToWorld(-0.39, 0.0, 0.0, false), cam);
      const bMaxP = this.project(catToWorld(0.39, 0.0, 0.0, false), cam);
      const bTopP = this.project(catToWorld(0.0, 1.24, 0.0, false), cam);
      const restBaseP = this.project([cx3, baseY3, cz3], cam);
      const halfW = Math.max(32, Math.abs(bMaxP.x - bMinP.x) * 0.68);
      this._catBounds = {
        minX: Math.min(bMinP.x, restBaseP.x - halfW),
        maxX: Math.max(bMaxP.x, restBaseP.x + halfW),
        minY: bTopP.y - 8,
        maxY: restBaseP.y + 8,
      };
      const headCenterW = catToWorld(...headLocalToCat(0, 0, 0));
      const headCenterS = this.project(headCenterW, cam);
      this._catHeadScreen = { x: headCenterS.x, y: headCenterS.y };

      const sun2x = dot3(sun, cam.right);
      const sun2y = -dot3(sun, cam.up);

      // Trace any closed loop using smooth C1 quadratic midpoints (zero polygonal facets!)
      const traceSmoothClosed = (pts) => {
        if (!pts || pts.length < 3) return;
        const n = pts.length;
        const mx0 = (pts[n - 1].x + pts[0].x) * 0.5;
        const my0 = (pts[n - 1].y + pts[0].y) * 0.5;
        ctx.beginPath();
        ctx.moveTo(mx0, my0);
        for (let i = 0; i < n; i++) {
          const p = pts[i];
          const next = pts[(i + 1) % n];
          const mx = (p.x + next.x) * 0.5;
          const my = (p.y + next.y) * 0.5;
          ctx.quadraticCurveTo(p.x, p.y, mx, my);
        }
        ctx.closePath();
      };

      // Ultra-soft anti-aliased velvet rim halo (zero fur spikes, zero harsh outline borders!)
      const drawSoftRimHalo = (hull, baseR, alpha = 0.22) => {
        if (!hull || hull.length < 6) return;
        ctx.save();
        traceSmoothClosed(hull);
        ctx.strokeStyle = `rgba(${cv.haloRgb}, ${Math.max(alpha, cv.rimAlpha)})`;
        ctx.lineWidth = Math.max(1.0, baseR * 0.032);
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.restore();
      };

      // Shared silky matte-velvet 3D shader (lush breed core, soft studio key, warm floor bounce!)
      const fillVelvetForm = (hull, cS, rMax, opts = {}) => {
        ctx.save();
        traceSmoothClosed(hull);
        const g = ctx.createRadialGradient(
          cS.x + sun2x * rMax * 0.28,
          cS.y + sun2y * rMax * 0.16 - rMax * 0.28,
          rMax * 0.04,
          cS.x,
          cS.y + rMax * 0.08,
          rMax * 1.16
        );
        g.addColorStop(0.0, opts.hi || cv.hi);
        g.addColorStop(0.34, opts.mid || cv.mid);
        g.addColorStop(0.74, opts.dark || cv.dark);
        g.addColorStop(1.0, opts.deep || cv.deep);
        ctx.fillStyle = g;
        ctx.fill();

        if (!opts.noBounce) {
          ctx.save();
          ctx.clip();
          // Subtle warm daylight bounce hugging the lower curve
          const bGrad = ctx.createRadialGradient(
            cS.x - sun2x * rMax * 0.20,
            cS.y + rMax * 0.70,
            rMax * 0.04,
            cS.x,
            cS.y + rMax * 0.42,
            rMax * 0.90
          );
          bGrad.addColorStop(0.0, `rgba(${cv.bounceColor}, ${isDarkCoat ? "0.19" : "0.14"})`);
          bGrad.addColorStop(0.55, `rgba(${cv.bounceColor}, 0.05)`);
          bGrad.addColorStop(1.0, `rgba(${cv.bounceColor}, 0)`);
          ctx.fillStyle = bGrad;
          ctx.fillRect(cS.x - rMax * 1.4, cS.y - rMax * 1.4, rMax * 2.8, rMax * 2.8);

          // Whisper-soft cool studio backlight rim along top hemisphere
          const topG = ctx.createRadialGradient(
            cS.x + sun2x * rMax * 0.18,
            cS.y - rMax * 0.76,
            rMax * 0.05,
            cS.x,
            cS.y - rMax * 0.34,
            rMax * 0.88
          );
          topG.addColorStop(0.0, `rgba(255, 255, 255, ${isDarkCoat ? "0.14" : "0.24"})`);
          topG.addColorStop(0.55, "rgba(210, 218, 232, 0.05)");
          topG.addColorStop(1.0, "rgba(182, 192, 210, 0)");
          ctx.fillStyle = topG;
          ctx.fillRect(cS.x - rMax * 1.4, cS.y - rMax * 1.4, rMax * 2.8, rMax * 2.8);
          ctx.restore();
        }
        ctx.restore();
      };

      const sampleCatmull3 = (pts, tNorm) => {
        const n = pts.length - 1;
        const scaled = Math.max(0, Math.min(n - 0.0001, tNorm * n));
        const i = Math.floor(scaled);
        const u = scaled - i;
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[Math.min(n, i + 1)];
        const p3 = pts[Math.min(n, i + 2)];
        const u2 = u * u, u3 = u2 * u;
        const interp = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
        return [interp(p0[0], p1[0], p2[0], p3[0]), interp(p0[1], p1[1], p2[1], p3[1]), interp(p0[2], p1[2], p2[2], p3[2])];
      };
      const sampleBezier3 = (p0, p1, p2, p3, u) => {
        const mu = 1 - u;
        return [
          mu * mu * mu * p0[0] + 3 * mu * mu * u * p1[0] + 3 * mu * u * u * p2[0] + u * u * u * p3[0],
          mu * mu * mu * p0[1] + 3 * mu * mu * u * p1[1] + 3 * mu * u * u * p2[1] + u * u * u * p3[1],
          mu * mu * mu * p0[2] + 3 * mu * mu * u * p1[2] + 3 * mu * u * u * p2[2] + u * u * u * p3[2],
        ];
      };

      // Silky smooth tapered 3D velvet tube (integrated rounded tip inside ONE single fill — ZERO cork-cap seam!)
      const drawSmoothTube = (pts3D, radii, opts = {}) => {
        const projPts = pts3D.map((p, idx) => {
          const pW = catToWorld(p[0], p[1], p[2]);
          const pS = this.project(pW, cam);
          const edgeS = this.project([
            pW[0] + cam.right[0] * radii[idx] * S,
            pW[1] + cam.right[1] * radii[idx] * S,
            pW[2] + cam.right[2] * radii[idx] * S,
          ], cam);
          return { x: pS.x, y: pS.y, z: pS.z, r: Math.max(1.5, Math.hypot(edgeS.x - pS.x, edgeS.y - pS.y)) };
        });
        const n = projPts.length;
        const leftEdge = [], rightEdge = [], normals = [];
        let avgNx = 0, avgNy = 0, midX = 0, midY = 0, maxR = 0;
        for (let i = 0; i < n; i++) {
          const pPrev = projPts[Math.max(0, i - 1)];
          const pNext = projPts[Math.min(n - 1, i + 1)];
          let tx = pNext.x - pPrev.x, ty = pNext.y - pPrev.y;
          const tl = Math.hypot(tx, ty) || 1;
          tx /= tl; ty /= tl;
          const nx = -ty, ny = tx;
          normals.push([nx, ny, tx, ty]);
          avgNx += nx; avgNy += ny;
          const r = projPts[i].r;
          if (r > maxR) maxR = r;
          midX += projPts[i].x; midY += projPts[i].y;
          leftEdge.push({ x: projPts[i].x + nx * r, y: projPts[i].y + ny * r });
          rightEdge.push({ x: projPts[i].x - nx * r, y: projPts[i].y - ny * r });
        }
        midX /= n; midY /= n;
        const avgNl = Math.hypot(avgNx, avgNy) || 1;
        avgNx /= avgNl; avgNy /= avgNl;
        const litSign = (avgNx * sun2x + avgNy * sun2y) >= 0 ? 1 : -1;
        const lx = avgNx * litSign, ly = avgNy * litSign;
        const tip = projPts[n - 1];
        const tipN = normals[n - 1];
        // Build seamless rounded tip hemisphere directly inside the ribbon path (ZERO separate dark disc!)
        const tipCap = [];
        const baseAng = Math.atan2(tipN[1], tipN[0]);
        for (let k = 1; k <= 5; k++) {
          const a = baseAng - (k / 6) * Math.PI;
          tipCap.push({ x: tip.x + Math.cos(a) * tip.r, y: tip.y + Math.sin(a) * tip.r });
        }
        // Build matching rounded root cap so upper leg/tail junctions never show a flat horizontal seam!
        const root = projPts[0];
        const rootN = normals[0];
        const rootCap = [];
        const rBaseAng = Math.atan2(rootN[1], rootN[0]) + Math.PI;
        for (let k = 1; k <= 4; k++) {
          const a = rBaseAng - (k / 5) * Math.PI;
          rootCap.push({ x: root.x + Math.cos(a) * root.r, y: root.y + Math.sin(a) * root.r });
        }
        const ribbon = [...leftEdge, ...tipCap, ...rightEdge.reverse(), ...rootCap];

        if (opts.haloAlpha !== 0) {
          drawSoftRimHalo(ribbon, Math.max(8, maxR * 2.2), opts.haloAlpha ?? 0.20);
        }

        ctx.save();
        traceSmoothClosed(ribbon);
        const span = Math.max(6, maxR * 1.48);
        const g = ctx.createLinearGradient(midX + lx * span, midY + ly * span - maxR * 0.2, midX - lx * span, midY - ly * span + maxR * 0.2);
        g.addColorStop(0.0, opts.hi || cv.hi);
        g.addColorStop(0.42, opts.mid || cv.mid);
        g.addColorStop(0.82, opts.dark || cv.dark);
        g.addColorStop(1.0, opts.deep || cv.deep);
        ctx.fillStyle = g;
        ctx.fill();

        // Single silky velvety highlight running smoothly all the way into the rounded tip!
        ctx.save();
        ctx.clip();
        if (opts.tipColor) {
          const tipG = ctx.createRadialGradient(tip.x, tip.y, maxR * 0.1, tip.x, tip.y, maxR * 4.4);
          tipG.addColorStop(0.0, opts.tipColor);
          tipG.addColorStop(0.65, opts.tipColor);
          tipG.addColorStop(1.0, "rgba(44, 28, 21, 0)");
          ctx.fillStyle = tipG;
          ctx.fillRect(tip.x - maxR * 5, tip.y - maxR * 5, maxR * 10, maxR * 10);
        }
        ctx.lineCap = "round";
        const sStart = projPts[Math.min(n - 1, Math.floor(n * (opts.sheenStart || 0.12)))];
        const sheenG = ctx.createLinearGradient(sStart.x, sStart.y, tip.x, tip.y);
        sheenG.addColorStop(0.0, "rgba(196, 204, 220, 0.0)");
        sheenG.addColorStop(0.32, "rgba(196, 204, 220, 0.13)");
        sheenG.addColorStop(0.88, "rgba(196, 204, 220, 0.12)");
        sheenG.addColorStop(1.0, "rgba(196, 204, 220, 0.05)");
        ctx.strokeStyle = sheenG;
        ctx.lineWidth = Math.max(1.6, maxR * 0.80);
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const p = projPts[i], [nx, ny] = normals[i];
          const rx = p.x + nx * litSign * p.r * 0.28, ry = p.y + ny * litSign * p.r * 0.28;
          if (i === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
        }
        ctx.stroke();
        ctx.restore();
        ctx.restore();
        return tip;
      };

      const projectEllipsoidHull = (cx, cy, cz, rx, ry, rz, opts = {}) => {
        const pts = [];
        const lats = opts.lats || [-0.88, -0.58, -0.25, 0.08, 0.42, 0.72, 0.92];
        const segs = opts.segs || 16;
        const floorY = opts.floorY;
        const yaw = opts.yaw || 0;
        const cyw = Math.cos(yaw), syw = Math.sin(yaw);
        const pitch = opts.pitch || 0;
        const cpt = Math.cos(pitch), spt = Math.sin(pitch);
        for (const lat of lats) {
          const cl = Math.sqrt(Math.max(0.03, 1 - lat * lat));
          for (let i = 0; i < segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            const ex = Math.cos(a) * rx * cl;
            const ey = lat * ry;
            const ez = Math.sin(a) * rz * cl;
            const y1 = ey * cpt - ez * spt;
            const z1 = ey * spt + ez * cpt;
            const x2 = ex * cyw + z1 * syw;
            const z2 = -ex * syw + z1 * cyw;
            const wy = floorY !== undefined ? Math.max(floorY, cy + y1) : cy + y1;
            pts.push(this.project(catToWorld(cx + x2, wy, cz + z2), cam));
          }
        }
        pts.push(this.project(catToWorld(cx, floorY !== undefined ? Math.max(floorY, cy + ry) : cy + ry, cz), cam));
        pts.push(this.project(catToWorld(cx, floorY !== undefined ? Math.max(floorY, cy - ry) : cy - ry, cz), cam));
        return convexHull2D(pts);
      };

      const parts = [];
      const addPart = (zRefL, fn) => {
        parts.push({ z: this.project(catToWorld(zRefL[0], zRefL[1], zRefL[2]), cam).z, fn });
      };

      // 1. Slender Smooth 3D Velvet Tail (live secondary spring lag from hops, waves, pets & orbiting!)
      const tailLag = this.catTailAngle || 0;
      const tailCtrl = [
        [0.00, 0.145, -0.10],
        [0.14 + tailLag * 0.12, 0.092, -0.25 + tailZSway * 0.25],
        [0.36 + tailSway * 0.48 + tailLag * 0.36, 0.172, -0.20 + tailZSway * 0.50],
        [0.43 + tailSway * 0.88 + tailLag * 0.62, 0.39, -0.12 + tailZSway * 0.78],
        [0.35 + tailSway * 1.15 + tailLag * 0.85, 0.56 + Math.cos(t * tailSpeed) * 0.022, -0.08 + tailZSway],
      ];
      const tailPts = [], tailRad = [];
      for (let i = 0; i <= 24; i++) {
        const u = i / 24;
        tailPts.push(sampleCatmull3(tailCtrl, u));
        // Graceful smooth plush cat-tail taper (continuous soft rounding straight into tip!)
        tailRad.push(0.049 * (1 - u * 0.35) + Math.sin(u * Math.PI * 0.90) * 0.011);
      }
      addPart(tailPts[7], () => drawSmoothTube(tailPts, tailRad, cv.id === "siamese"
        ? { sheenStart: 0.20, hi: "#eedbc0", mid: "#cfb18a", dark: "#7a5844", deep: "#3c281f", tipColor: "rgba(52, 34, 26, 0.92)" }
        : cv.id === "calico"
        ? { sheenStart: 0.20, hi: "#4e4648", mid: "#2e282a", dark: "#1d181a", deep: "#120f11" }
        : { sheenStart: 0.20 }));

      // Compute smooth physical wave easing once (shared by torso shading AND physical lifting arm!)
      const waveRaw = Math.max(0, wave);
      const lift = Math.max(0, Math.min(1, waveRaw));
      const waveEase = lift * lift * (3 - 2 * lift);
      const waveOver = Math.max(0, waveRaw - 1) * 0.09; // spring bounce overshoot when paw raises!

      // 2. TRUE 3D Sculpted Smooth Cat Body (exact same clean studio velvet shading as the head!
      // ZERO muddy blotchy shadows, ZERO back circles, ZERO bulk — plump 3D chest, rounded pear hips & smooth tucked base!)
      const drawUnifiedSmoothBody = () => {
        const bodyCtrl = [
          // [y, rx, rzBack, rzFront, zCenter, tiltBlend]
          [0.004, 0.144, 0.140, 0.146, -0.008, 0.00], // softly curved under-tucked 3D bottom dome
          [0.020, 0.194, 0.186, 0.192, -0.012, 0.00], // rounded lower cushion wrapping inward
          [0.068, 0.236, 0.226, 0.214, -0.016, 0.00], // full plump 3D seated hips & haunches
          [0.148, 0.240, 0.234, 0.216, -0.016, 0.00], // fullest smooth rounded 3D pear volume
          [0.246, 0.210, 0.206, 0.198, -0.006, 0.04], // graceful curved ribcage swell
          [0.352, 0.172, 0.164, 0.180,  0.010, 0.15], // sleek tapered waist with soft forward chest curve
          [0.460, 0.154, 0.144, 0.168,  0.022, 0.34], // gently rounded plush upper chest / shoulders
          [0.562, 0.128, 0.122, 0.134,  0.026, 0.64], // dainty neck tucked cleanly inside chin
          [0.672, 0.130, 0.124, 0.128,  0.028, 0.94],
        ];
        // Sample 26 smooth C1 Catmull-Rom rings and bridge adjacent pairs with identical-winding convex strips
        const numSlices = 26;
        const nCtrl = bodyCtrl.length - 1;
        const ringPtsList = [];
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let k = 0; k <= numSlices; k++) {
          const tNorm = (k / numSlices) * nCtrl;
          const i1 = Math.min(nCtrl - 1, Math.floor(tNorm));
          const u = tNorm - i1;
          const u2 = u * u, u3 = u2 * u;
          const c0 = bodyCtrl[Math.max(0, i1 - 1)];
          const c1 = bodyCtrl[i1];
          const c2 = bodyCtrl[Math.min(nCtrl, i1 + 1)];
          const c3 = bodyCtrl[Math.min(nCtrl, i1 + 2)];
          const cr = (col) => 0.5 * ((2 * c1[col]) + (-c0[col] + c2[col]) * u + (2 * c0[col] - 5 * c1[col] + 4 * c2[col] - c3[col]) * u2 + (-c0[col] + 3 * c1[col] - 3 * c2[col] + c3[col]) * u3);
          const sy = cr(0), rx = Math.max(0.05, cr(1)), rzBack = Math.max(0.05, cr(2)), rzFront = Math.max(0.05, cr(3)), zCenter = cr(4), tBlend = cr(5);
          const ang = headTilt * tBlend;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const dy = sy - 0.48;
          const cxOff = dy > 0 ? -dy * sa * 0.62 : 0;
          const cyOff = dy > 0 ? 0.48 + dy * ca : sy;
          const ring = [];
          for (let i = 0; i < 32; i++) {
            const a = (i / 32) * Math.PI * 2;
            const sinA = Math.sin(a), cosA = Math.cos(a);
            const px = cxOff + cosA * rx;
            const rz = sinA >= 0 ? rzFront : rzBack;
            const pz = zCenter + sinA * rz;
            const pS = this.project(catToWorld(px, cyOff, pz), cam);
            if (pS.x < minX) minX = pS.x;
            if (pS.y < minY) minY = pS.y;
            if (pS.x > maxX) maxX = pS.x;
            if (pS.y > maxY) maxY = pS.y;
            ring.push(pS);
          }
          ringPtsList.push(ring);
        }

        const traceBodyPath = (targetCtx) => {
          targetCtx.beginPath();
          for (let k = 0; k < numSlices; k++) {
            const strip = convexHull2D([...ringPtsList[k], ...ringPtsList[k + 1]]);
            if (strip.length < 3) continue;
            targetCtx.moveTo(strip[0].x, strip[0].y);
            for (let i = 1; i < strip.length; i++) targetCtx.lineTo(strip[i].x, strip[i].y);
            targetCtx.closePath();
          }
        };

        const bodyB = { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
        const bodyCenterS = this.project(catToWorld(0, 0.25, 0.01), cam);
        const bodyR = Math.max(14, Math.max(bodyB.w, bodyB.h) * 0.56);
        const pad = 6;
        const fillRectB = (c) => c.fillRect(minX - pad, minY - pad, bodyB.w + pad * 2, bodyB.h + pad * 2);

        // Clip cleanly on main canvas (zero offscreen GPU readback flicker!)
        ctx.save();
        traceBodyPath(ctx);
        ctx.fillStyle = cv.deep;
        ctx.fill("nonzero");
        ctx.clip("nonzero");

        // 1. EXACT same clean 3D spherical velvet key gradient as the head!
        const velG = ctx.createRadialGradient(
          bodyCenterS.x + sun2x * bodyR * 0.28,
          bodyCenterS.y + sun2y * bodyR * 0.16 - bodyR * 0.26,
          bodyR * 0.04,
          bodyCenterS.x,
          bodyCenterS.y + bodyR * 0.08,
          bodyR * 1.14
        );
        velG.addColorStop(0.00, cv.hi);
        velG.addColorStop(0.32, cv.mid);
        velG.addColorStop(0.72, cv.dark);
        velG.addColorStop(1.00, cv.deep);
        ctx.fillStyle = velG;
        fillRectB(ctx);

        // Tasteful soft breed body markings clipped cleanly inside the 3D hourglass torso
        if (cv.markings === "calico") {
          const patchA = this.project(catToWorld(-0.14, 0.24, -0.02), cam);
          ctx.fillStyle = "rgba(218, 126, 52, 0.86)";
          ctx.beginPath(); ctx.ellipse(patchA.x, patchA.y, bodyR * 0.44, bodyR * 0.36, -0.35, 0, Math.PI * 2); ctx.fill();
          const patchB = this.project(catToWorld(0.14, 0.15, 0.02), cam);
          ctx.fillStyle = "rgba(42, 36, 38, 0.86)";
          ctx.beginPath(); ctx.ellipse(patchB.x, patchB.y, bodyR * 0.34, bodyR * 0.30, 0.42, 0, Math.PI * 2); ctx.fill();
        } else if (cv.markings === "ginger" || cv.markings === "tabby") {
          ctx.strokeStyle = cv.markings === "ginger" ? "rgba(154, 72, 16, 0.34)" : "rgba(40, 34, 30, 0.42)";
          ctx.lineWidth = Math.max(2.2, bodyR * 0.085);
          ctx.lineCap = "round";
          for (const [sy, sw] of [[0.14, 0.22], [0.26, 0.19], [0.38, 0.16]]) {
            const pL = this.project(catToWorld(-sw, sy, 0.10), cam);
            const pR = this.project(catToWorld(-sw * 0.25, sy + 0.02, 0.18), cam);
            ctx.beginPath(); ctx.moveTo(pL.x, pL.y); ctx.lineTo(pR.x, pR.y); ctx.stroke();
            const qL = this.project(catToWorld(sw, sy, 0.10), cam);
            const qR = this.project(catToWorld(sw * 0.25, sy + 0.02, 0.18), cam);
            ctx.beginPath(); ctx.moveTo(qL.x, qL.y); ctx.lineTo(qR.x, qR.y); ctx.stroke();
          }
        }

        // 2. Clean 3D lower-belly/hip volumetric sphere bloom (mirrors the head's crown specular polish!)
        const lowCenterS = this.project(catToWorld(0, 0.18, 0.06), cam);
        const lowR = bodyR * 0.72;
        const hipBloom = ctx.createRadialGradient(
          lowCenterS.x + sun2x * lowR * 0.28,
          lowCenterS.y - lowR * 0.24 + sun2y * lowR * 0.12,
          lowR * 0.02,
          lowCenterS.x,
          lowCenterS.y + lowR * 0.04,
          lowR * 0.92
        );
        hipBloom.addColorStop(0.00, "rgba(206, 214, 230, 0.20)");
        hipBloom.addColorStop(0.45, "rgba(182, 190, 206, 0.06)");
        hipBloom.addColorStop(1.00, "rgba(182, 190, 206, 0)");
        ctx.fillStyle = hipBloom;
        fillRectB(ctx);

        // 3. Matching warm floor-bounce glow hugging the lower curve (exact same recipe as head's fillVelvetForm!)
        const bGrad = ctx.createRadialGradient(
          bodyCenterS.x - sun2x * bodyR * 0.20,
          bodyCenterS.y + bodyR * 0.70,
          bodyR * 0.04,
          bodyCenterS.x,
          bodyCenterS.y + bodyR * 0.42,
          bodyR * 0.88
        );
        bGrad.addColorStop(0.0, "rgba(150, 118, 88, 0.19)");
        bGrad.addColorStop(0.55, "rgba(140, 108, 78, 0.05)");
        bGrad.addColorStop(1.0, "rgba(140, 108, 78, 0)");
        ctx.fillStyle = bGrad;
        fillRectB(ctx);

        // 4. Matching cool studio backlight rim along top hemisphere (exact same recipe as head!)
        const topRim = ctx.createRadialGradient(
          bodyCenterS.x + sun2x * bodyR * 0.18,
          bodyCenterS.y - bodyR * 0.74,
          bodyR * 0.05,
          bodyCenterS.x,
          bodyCenterS.y - bodyR * 0.32,
          bodyR * 0.86
        );
        topRim.addColorStop(0.0, "rgba(210, 218, 232, 0.14)");
        topRim.addColorStop(0.55, "rgba(182, 192, 210, 0.04)");
        topRim.addColorStop(1.0, "rgba(182, 192, 210, 0)");
        ctx.fillStyle = topRim;
        fillRectB(ctx);

        const toCamBody = norm3(sub3(cam.pos, catToWorld(0, 0.28, 0)));
        const frontFace = dot3(vecToWorld(0, 0, 1), toCamBody);
        const topFace = dot3(vecToWorld(0, 1, 0), toCamBody);

        // 5. Overhead softbox sheen on shoulders & rounded back (keeps Top-Down equally 3D!)
        if (topFace > 0.24) {
          const dorsalS = this.project(catToWorld(0, 0.24, -0.08), cam);
          const dR = bodyR * 0.68;
          const dG = ctx.createRadialGradient(
            dorsalS.x + sun2x * dR * 0.18, dorsalS.y - dR * 0.18, dR * 0.02,
            dorsalS.x + sun2x * dR * 0.18, dorsalS.y - dR * 0.18, dR * 0.78
          );
          const da = Math.min(0.18, (topFace - 0.24) * 0.26);
          dG.addColorStop(0.0, `rgba(204, 212, 228, ${da.toFixed(3)})`);
          dG.addColorStop(0.55, `rgba(182, 190, 206, ${(da * 0.28).toFixed(3)})`);
          dG.addColorStop(1.0, "rgba(182, 190, 206, 0)");
          ctx.fillStyle = dG;
          fillRectB(ctx);
        }

        // 6. Clean diffused chest softbox highlight (mirrors head crownGrad — NO dark belly smears!)
        if (frontFace > 0.12) {
          const chestS = this.project(catToWorld(0, 0.38, 0.172), cam);
          const chR = bodyR * 0.44;
          const chG = ctx.createRadialGradient(
            chestS.x + sun2x * chR * 0.20, chestS.y - chR * 0.18, chR * 0.02,
            chestS.x + sun2x * chR * 0.12, chestS.y - chR * 0.06, chR * 0.88
          );
          const ca = Math.min(0.18, frontFace * 0.19);
          chG.addColorStop(0.0, `rgba(206, 214, 228, ${ca.toFixed(3)})`);
          chG.addColorStop(0.52, `rgba(182, 190, 204, ${(ca * 0.28).toFixed(3)})`);
          chG.addColorStop(1.0, "rgba(182, 190, 204, 0)");
          ctx.fillStyle = chG;
          fillRectB(ctx);
        }

        // 7. Gentle diffused back sheen on rear / side angles (clean & smooth, zero circles!)
        if (frontFace < 0.32) {
          const backS = this.project(catToWorld(0, 0.22, -0.22), cam);
          const spR = bodyR * 0.62;
          const spG = ctx.createRadialGradient(
            backS.x + sun2x * spR * 0.20, backS.y - spR * 0.22, spR * 0.02,
            backS.x, backS.y, spR * 0.90
          );
          const sa = Math.min(0.17, (0.32 - frontFace) * 0.20);
          spG.addColorStop(0.0, `rgba(206, 214, 230, ${sa.toFixed(3)})`);
          spG.addColorStop(0.55, `rgba(182, 190, 204, ${(sa * 0.26).toFixed(3)})`);
          spG.addColorStop(1.0, "rgba(182, 190, 204, 0)");
          ctx.fillStyle = spG;
          fillRectB(ctx);
        }

        // 8. Whisper-soft subtle chin separation shadow (just enough to seat head over neck — no heavy chest blotch!)
        const chinS = this.project(catToWorld(...headLocalToCat(0, -0.22, 0.09)), cam);
        const aoR = bodyR * 0.30;
        const chinAo = ctx.createRadialGradient(chinS.x, chinS.y, aoR * 0.04, chinS.x, chinS.y + aoR * 0.06, aoR);
        chinAo.addColorStop(0.0, "rgba(4, 4, 6, 0.34)");
        chinAo.addColorStop(0.60, "rgba(4, 4, 6, 0.10)");
        chinAo.addColorStop(1.0, "rgba(4, 4, 6, 0)");
        ctx.fillStyle = chinAo;
        fillRectB(ctx);

        ctx.restore();

        // 9. Clean, silky, 3D-shaded kitten front paws tucked seamlessly inside the lower rounded rim!
        //    Uses the EXACT same fillVelvetForm shader as the head — zero detached dots, zero muddy shadows!
        const drawFlushFrontPaw = (side) => {
          const vis = side === 1 ? Math.max(0, 1 - waveEase * 1.85) : 1;
          if (vis < 0.04) return;
          const px = side * 0.074, py = 0.042, pz = 0.158;
          const toCamP = norm3(sub3(cam.pos, catToWorld(px, py, pz)));
          // Skip on strict rear view so paws never poke through back of torso
          if (dot3(vecToWorld(0, 0.20, 1), toCamP) <= 0.12) return;
          const pawHull = projectEllipsoidHull(px, py, pz, 0.058, 0.042, 0.070, {
            floorY: 0.008, yaw: side * 0.08, segs: 16, lats: [-0.84, -0.35, 0.18, 0.72],
          });
          const pCS = this.project(catToWorld(px, py, pz), cam);
          const pB = this.getBounds(pawHull);
          const pR = Math.max(5, Math.max(pB.w, pB.h) * 0.62);
          ctx.save();
          ctx.globalAlpha = vis;
          fillVelvetForm(pawHull, pCS, pR, cv.id === "siamese"
            ? { hi: "#5e463a", mid: "#3b2820", dark: "#271812", deep: "#1c110d", noBounce: true }
            : { hi: cv.hi, mid: cv.mid, dark: cv.dark, deep: cv.deep, noBounce: true });
          // Delicate soft 3D toe-dome highlights on front tips
          if (dot3(vecToWorld(0, 0.20, 1), toCamP) > 0.28) {
            traceSmoothClosed(pawHull);
            ctx.clip();
            for (const tx of [-0.025, 0.0, 0.025]) {
              const tZ = Math.abs(tx) < 0.01 ? 0.052 : 0.044;
              const tPt = this.project(catToWorld(px + tx, py + 0.005, pz + tZ), cam);
              const tR = Math.max(1.5, pR * 0.29);
              const tg = ctx.createRadialGradient(tPt.x + sun2x * tR * 0.16, tPt.y - tR * 0.26, tR * 0.04, tPt.x, tPt.y, tR);
              tg.addColorStop(0.0, isDarkCoat ? "rgba(218, 226, 240, 0.26)" : "rgba(255, 255, 255, 0.34)");
              tg.addColorStop(1.0, "rgba(218, 226, 240, 0)");
              ctx.fillStyle = tg;
              ctx.beginPath(); ctx.ellipse(tPt.x, tPt.y, tR * 0.92, tR * 0.74, 0, 0, Math.PI * 2); ctx.fill();
            }
            ctx.strokeStyle = cv.pawSep;
            ctx.lineWidth = Math.max(0.8, pR * 0.065);
            ctx.lineCap = "round";
            for (const dx of [-0.014, 0.014]) {
              const t0 = this.project(catToWorld(px + dx, 0.014, pz + 0.060), cam);
              const t1 = this.project(catToWorld(px + dx * 0.88, 0.046, pz + 0.044), cam);
              ctx.beginPath(); ctx.moveTo(t0.x, t0.y); ctx.lineTo(t1.x, t1.y); ctx.stroke();
            }
          }
          ctx.restore();
        };
        drawFlushFrontPaw(-1);
        drawFlushFrontPaw(1);
      };
      addPart([0, 0.30, -0.01], drawUnifiedSmoothBody);

      // Silky-smooth continuous 360° berry-crimson knit scarf around the cat's neck in Winter
      // Drawn as two seamless depth-split arcs (far half behind neck, near half in front) — zero beads/seams!
      if (this.season === "winter") {
        const ringN = 36;
        const rx = 0.146, rz = 0.130, ry = 0.512;
        const neckWorldZ = this.project(catToWorld(0, ry, 0), cam).z;
        const ringPts = [];
        for (let i = 0; i < ringN; i++) {
          const a = (i / ringN) * Math.PI * 2;
          const p3 = [Math.cos(a) * rx, ry + Math.sin(a) * 0.006, Math.sin(a) * rz];
          const s = this.project(catToWorld(p3[0], p3[1], p3[2]), cam);
          ringPts.push({ p3, s, isFront: s.z <= neckWorldZ + 0.002 });
        }
        const drawScarfArcs = (wantFront) => {
          const runs = [];
          let cur = [];
          for (let i = 0; i < ringN; i++) {
            const pt = ringPts[i];
            if (pt.isFront === wantFront) {
              cur.push(pt);
            } else if (cur.length > 0) {
              runs.push(cur);
              cur = [];
            }
          }
          if (cur.length > 0) {
            if (runs.length > 0 && ringPts[0].isFront === wantFront && ringPts[ringN - 1].isFront === wantFront) {
              runs[0] = cur.concat(runs[0]);
            } else {
              runs.push(cur);
            }
          }
          for (const run of runs) {
            if (run.length < 2) continue;
            const avgZ = run.reduce((a, b) => a + b.s.z, 0) / run.length;
            const pxR = Math.max(2.8, 0.036 * S * 1.12 * cam.focal / Math.max(2, avgZ));
            ctx.save();
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.beginPath();
            run.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.s.x, pt.s.y) : ctx.lineTo(pt.s.x, pt.s.y)));
            ctx.strokeStyle = "rgba(44, 14, 17, 0.88)";
            ctx.lineWidth = pxR * 2.24;
            ctx.stroke();

            const first = run[0].s, last = run[run.length - 1].s;
            const sg = ctx.createLinearGradient(first.x, first.y - pxR, last.x, last.y + pxR);
            sg.addColorStop(0.0, wantFront ? "#c84a4c" : "#9c2d31");
            sg.addColorStop(0.5, wantFront ? "#b13639" : "#872327");
            sg.addColorStop(1.0, wantFront ? "#8a2428" : "#6c1a1e");
            ctx.strokeStyle = sg;
            ctx.lineWidth = pxR * 1.80;
            ctx.stroke();

            // Delicate smooth top sheen along collar
            ctx.beginPath();
            run.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.s.x, pt.s.y - pxR * 0.30) : ctx.lineTo(pt.s.x, pt.s.y - pxR * 0.30)));
            ctx.strokeStyle = wantFront ? "rgba(255, 224, 218, 0.28)" : "rgba(255, 214, 208, 0.14)";
            ctx.lineWidth = Math.max(1.1, pxR * 0.36);
            ctx.stroke();
            ctx.restore();
          }
        };
        addPart([0, ry, -0.18], () => drawScarfArcs(false));
        addPart([0, ry, 0.18], () => drawScarfArcs(true));

        // Cute hanging scarf tail anchored forward on the chest (hides cleanly behind body on rear view!)
        addPart([-0.088, 0.42, 0.22], () => {
          const sway = Math.sin(this.catTime * 1.45) * 0.008;
          const catFwdW = norm3(sub3(catToWorld(0, 0.44, 1), catToWorld(0, 0.44, 0)));
          const chestFacing = dot3(catFwdW, norm3(sub3(cam.pos, catToWorld(0, 0.44, 0))));
          if (chestFacing < -0.10) return;
          const tailTop = this.project(catToWorld(-0.082, 0.502, 0.132), cam);
          const tailMid = this.project(catToWorld(-0.102 + sway * 0.5, 0.432, 0.185), cam);
          const tailTip = this.project(catToWorld(-0.114 + sway, 0.365, 0.215), cam);
          const wPx = Math.max(5.2, 0.036 * S * 1.12 * cam.focal / Math.max(2, tailMid.z) * 1.55);
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(tailTop.x, tailTop.y);
          ctx.quadraticCurveTo(tailMid.x, tailMid.y, tailTip.x, tailTip.y);
          ctx.strokeStyle = "rgba(44, 14, 17, 0.86)";
          ctx.lineWidth = wPx + 2.4;
          ctx.stroke();
          ctx.strokeStyle = "#bd3f41";
          ctx.lineWidth = wPx - 0.6;
          ctx.stroke();
          ctx.strokeStyle = "rgba(255, 226, 218, 0.68)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(tailTip.x - wPx * 0.24, tailTip.y + 0.6);
          ctx.lineTo(tailTip.x + wPx * 0.24, tailTip.y + 0.6);
          ctx.stroke();
          ctx.restore();
        });
      }

      // 3. Single graceful opaque waving arm (emerges smoothly out of right shoulder with rosy 3D toe beans!)
      const wSwing = Math.sin(this.catWavePhase) * 0.072;
      if (waveEase >= 0.03) {
        const lerpV = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
        const r0 = lerpV([0.078, 0.36, 0.01], [0.108, 0.36, -0.03], waveEase);
        const r1 = lerpV([0.11, 0.30, 0.08], [0.24 + wSwing * 0.22, 0.43, 0.04], waveEase);
        const r2 = lerpV([0.14, 0.30, 0.14], [0.35 + wSwing * 0.62, 0.56, 0.11], waveEase);
        const r3 = lerpV([0.15, 0.32, 0.16], [0.39 + wSwing, 0.70 + waveOver, 0.15], waveEase);
        const rightArmPts = [], rightArmRad = [];
        for (let i = 0; i <= 14; i++) {
          const u = i / 14;
          rightArmPts.push(sampleBezier3(r0, r1, r2, r3, u));
          const rootTaper = u < 0.18 ? 0.84 + 0.16 * (u / 0.18) : 1.0;
          rightArmRad.push(0.060 * rootTaper * (1 - u * 0.16) + Math.sin(u * Math.PI) * 0.004);
        }
        // Sort cleanly behind torso shoulder so arm grows seamlessly out from behind the sleek waist!
        addPart([0.16, 0.42, -0.06], () => {
          const pawTip = drawSmoothTube(rightArmPts, rightArmRad, cv.id === "siamese"
            ? { sheenStart: 0.22, hi: "#eedbc0", mid: "#cfb18a", dark: "#7a5844", deep: "#3c281f", tipColor: "rgba(52, 34, 26, 0.90)" }
            : { sheenStart: 0.22 });
          // Smooth physical palm pad opening naturally toward viewer past mid-lift
          if (waveEase > 0.22) {
            const beanOpen = Math.min(1, (waveEase - 0.22) / 0.52);
            const palmR = Math.max(2.6, pawTip.r * (0.98 + beanOpen * 0.22));
            ctx.save();
            ctx.translate(pawTip.x, pawTip.y - pawTip.r * 0.08);
            // Soft rounded waving paw palm
            const palmG = ctx.createRadialGradient(-palmR * 0.22, -palmR * 0.24, palmR * 0.08, 0, 0, palmR * 1.15);
            palmG.addColorStop(0.0, cv.id === "siamese" ? "#5e463a" : cv.hi);
            palmG.addColorStop(0.55, cv.id === "siamese" ? "#3b2820" : cv.mid);
            palmG.addColorStop(1.0, cv.id === "siamese" ? "#241610" : cv.dark);
            ctx.fillStyle = palmG;
            ctx.beginPath(); ctx.ellipse(0, 0, palmR * 1.10, palmR * 1.00, Math.sin(this.catWavePhase) * 0.14, 0, Math.PI * 2); ctx.fill();

            // Cute rosy 3D toe beans scaling cleanly open as palm faces forward!
            ctx.scale(beanOpen, beanOpen);
            const beanR = Math.max(1.8, palmR * 0.36);
            const mainBeanG = ctx.createRadialGradient(-beanR * 0.22, beanR * 0.06, beanR * 0.1, 0, beanR * 0.22, beanR * 1.15);
            mainBeanG.addColorStop(0.0, cv.beans[0]);
            mainBeanG.addColorStop(0.65, cv.beans[1]);
            mainBeanG.addColorStop(1.0, cv.beans[2]);
            ctx.fillStyle = mainBeanG;
            ctx.beginPath(); ctx.ellipse(0, beanR * 0.22, beanR * 1.08, beanR * 0.78, 0, 0, Math.PI * 2); ctx.fill();
            for (const [bx, by] of [[-1.06, -0.78], [-0.36, -1.16], [0.36, -1.16], [1.06, -0.78]]) {
              ctx.fillStyle = cv.toeDot;
              ctx.beginPath(); ctx.arc(bx * beanR, by * beanR, beanR * 0.36, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = "rgba(255, 232, 236, 0.55)";
              ctx.beginPath(); ctx.arc(bx * beanR - beanR * 0.10, by * beanR - beanR * 0.10, beanR * 0.13, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          }
          // Subtle joyful motion ticks beside paw at peak wave
          if (waveEase > 0.72) {
            ctx.save();
            ctx.globalAlpha = Math.min(0.45, (waveEase - 0.72) * 1.45);
            ctx.strokeStyle = "rgba(38, 42, 46, 0.65)";
            ctx.lineWidth = 1.4;
            ctx.lineCap = "round";
            const mR = pawTip.r * 1.9;
            ctx.beginPath();
            ctx.arc(pawTip.x + pawTip.r * 0.55, pawTip.y - pawTip.r * 0.35, mR * 0.72, -1.05, -0.15);
            ctx.stroke();
            ctx.restore();
          }
        });
      }

      // 4. Silky Smooth 3D Head + Terracotta Ears + Upgraded Glassy Golden-Yellow 3D Eyes + Tiny Taupe Nose
      const draw3DHead = () => {
        const hRx = 0.322, hRy = 0.252, hRz = 0.272;
        const headPoint = (lon, lat, radScale = 1) => {
          const cl = Math.cos(lat), sl = Math.sin(lat);
          const nx = Math.sin(lon) * cl;
          const ny = sl;
          const nz = Math.cos(lon) * cl;
          const cL = headLocalToCat(nx * hRx * radScale, ny * hRy * radScale, nz * hRz * radScale);
          const pW = catToWorld(cL[0], cL[1], cL[2]);
          return { pW, dirW: headDirToWorld(nx, ny, nz), pS: this.project(pW, cam) };
        };
        const toCamHead = norm3(sub3(cam.pos, headCenterW));

        // Smooth volumetric plush ear hull (thick sculpted cone-teardrop from every 360° orbit angle!)
        const sampleVolumetricEarHull = (side, ej) => {
          const pts3D = [];
          const addRing = (cx, cy, cz, rx, rz, segs = 10) => {
            for (let i = 0; i < segs; i++) {
              const a = (i / segs) * Math.PI * 2;
              pts3D.push(this.project(catToWorld(...headLocalToCat(cx + Math.cos(a) * rx, cy, cz + Math.sin(a) * rz)), cam));
            }
          };
          const tipX = side * (0.268 + ej * 0.065);
          const tipY = 0.402 - Math.abs(ej) * 0.020;
          addRing(side * 0.175, 0.095, -0.015, 0.132, 0.098, 12);
          addRing(side * 0.215, 0.205,  0.002, 0.112, 0.088, 12);
          addRing(side * 0.248, 0.310,  0.018, 0.082, 0.068, 10);
          addRing(tipX, tipY - 0.015,   0.024, 0.048, 0.046, 10);
          pts3D.push(this.project(catToWorld(...headLocalToCat(tipX, tipY + 0.036, 0.022)), cam));
          return convexHull2D(pts3D);
        };

        // Smooth recessed warm terracotta inner ear contour (front face only)
        const sampleInnerEar = (side, ej) => {
          const baseOutX = side * 0.245, baseOutY = 0.028;
          const baseInX  = side * 0.102, baseInY  = 0.168;
          const apexX    = side * (0.240 + ej * 0.055), apexY = 0.332 - Math.abs(ej) * 0.018;
          const capR = 0.030, z = 0.082;
          const topOutX = apexX + side * capR * 0.85, topOutY = apexY - capR * 0.45;
          const topInX  = apexX - side * capR * 0.88, topInY  = apexY - capR * 0.25;
          const pts = [];
          for (let i = 0; i <= 8; i++) {
            const u = i / 8, mu = 1 - u;
            pts.push(this.project(catToWorld(...headLocalToCat(
              mu * mu * baseOutX + 2 * mu * u * (side * 0.285) + u * u * topOutX,
              mu * mu * baseOutY + 2 * mu * u * 0.195 + u * u * topOutY, z
            )), cam));
          }
          for (let i = 1; i < 5; i++) {
            const u = i / 5, mu = 1 - u;
            pts.push(this.project(catToWorld(...headLocalToCat(
              mu * mu * topOutX + 2 * mu * u * apexX + u * u * topInX,
              mu * mu * topOutY + 2 * mu * u * (apexY + capR * 1.1) + u * u * topInY, z
            )), cam));
          }
          for (let i = 0; i <= 8; i++) {
            const u = i / 8, mu = 1 - u;
            pts.push(this.project(catToWorld(...headLocalToCat(
              mu * mu * topInX + 2 * mu * u * (side * 0.172) + u * u * baseInX,
              mu * mu * topInY + 2 * mu * u * 0.282 + u * u * baseInY, z
            )), cam));
          }
          return pts;
        };

        const hPts = [];
        for (const lat of [-0.88, -0.62, -0.32, 0, 0.32, 0.62, 0.88]) {
          const cl = Math.sqrt(Math.max(0.04, 1 - lat * lat));
          for (let i = 0; i < 22; i++) {
            const a = (i / 22) * Math.PI * 2;
            hPts.push(this.project(catToWorld(...headLocalToCat(Math.cos(a) * hRx * cl, lat * hRy, Math.sin(a) * hRz * cl)), cam));
          }
        }
        hPts.push(this.project(catToWorld(...headLocalToCat(0, hRy, 0)), cam));
        hPts.push(this.project(catToWorld(...headLocalToCat(0, -hRy, 0)), cam));
        const headHull = convexHull2D(hPts);
        const hB = this.getBounds(headHull);
        const hR = Math.max(14, Math.max(hB.w, hB.h) * 0.54);

        const drawCurvedEar = (side) => {
          const ej = (side < 0 ? -0.55 : 1.0) * earJerk;
          const earHull = sampleVolumetricEarHull(side, ej);
          const earCenterS = this.project(catToWorld(...headLocalToCat(side * 0.20, 0.22, 0.0)), cam);
          const earN = headDirToWorld(side * 0.12, 0.10, 0.98);
          const frontVis = dot3(earN, toCamHead) > 0.12;

          drawSoftRimHalo(earHull, hR * 0.52, 0.22);
          const earOpts = cv.id === "calico"
            ? (side < 0
              ? { hi: "#f3a35a", mid: "#d97e32", dark: "#a65518", deep: "#7e3d0e", noBounce: true }
              : { hi: "#443e40", mid: "#282325", dark: "#171416", deep: "#0e0c0d", noBounce: true })
            : { hi: cv.earHi, mid: cv.earMid, dark: cv.earDark, deep: cv.darkPoint || cv.deep, noBounce: true };
          fillVelvetForm(earHull, earCenterS, hR * 0.58, earOpts);

          if (frontVis) {
            const innerPts = sampleInnerEar(side, ej);
            const iB = this.getBounds(innerPts);
            const iCx = (iB.minX + iB.maxX) * 0.5, iCy = (iB.minY + iB.maxY) * 0.5;
            const iR = Math.max(4, Math.max(iB.w, iB.h) * 0.65);

            ctx.save();
            traceSmoothClosed(innerPts);
            const ig = ctx.createRadialGradient(
              iCx + side * iR * 0.08, iCy - iR * 0.16, iR * 0.05,
              iCx, iCy + iR * 0.24, iR * 1.06
            );
            ig.addColorStop(0.0, cv.innerEar[0]);
            ig.addColorStop(0.46, cv.innerEar[1]);
            ig.addColorStop(0.84, cv.innerEar[2]);
            ig.addColorStop(1.0, cv.innerEar[3]);
            ctx.fillStyle = ig;
            ctx.fill();

            ctx.clip();
            ctx.strokeStyle = cv.innerEarStroke;
            ctx.lineWidth = Math.max(1.4, iR * 0.24);
            traceSmoothClosed(innerPts);
            ctx.stroke();
            ctx.restore();
          }
        };

        drawCurvedEar(-1);
        drawCurvedEar(1);

        drawSoftRimHalo(headHull, hR, 0.22);
        fillVelvetForm(headHull, headCenterS, hR, {
          hi: cv.hi, mid: cv.mid, dark: cv.dark, deep: cv.deep,
        });

        ctx.save();
        traceSmoothClosed(headHull);
        ctx.clip();

        // Soft diffused crown highlight matching body finish
        const crownGrad = ctx.createRadialGradient(
          headCenterS.x + sun2x * hR * 0.18, headCenterS.y - hR * 0.34, hR * 0.02,
          headCenterS.x + sun2x * hR * 0.18, headCenterS.y - hR * 0.34, hR * 0.46
        );
        crownGrad.addColorStop(0.0, `rgba(255, 255, 255, ${cv.sheenAlpha})`);
        crownGrad.addColorStop(0.55, "rgba(210, 218, 232, 0.05)");
        crownGrad.addColorStop(1.0, "rgba(182, 190, 204, 0)");
        ctx.fillStyle = crownGrad;
        ctx.fillRect(hB.minX - 4, hB.minY - 4, hB.w + 8, hB.h + 8);

        const drawHeadPatch = (lon, lat, radLon, radLat, fill, steps = 20, radScale = 1.012) => {
          const cPt = headPoint(lon, lat, radScale);
          if (dot3(cPt.dirW, toCamHead) <= 0.04) return null;
          const pts = [];
          for (let i = 0; i < steps; i++) {
            const a = (i / steps) * Math.PI * 2;
            const sp = headPoint(lon + Math.cos(a) * radLon, lat + Math.sin(a) * radLat, radScale);
            if (dot3(sp.dirW, toCamHead) > -0.04) pts.push(sp.pS);
          }
          if (pts.length >= 3) this.drawPoly(ctx, pts, fill, null);
          return cPt;
        };

        // Tasteful 3D-projected breed head markings (zero flat decals!)
        if (cv.markings === "calico") {
          drawHeadPatch(-0.62, 0.46, 0.56, 0.44, "rgba(218, 126, 52, 0.90)", 22, 1.006);
          drawHeadPatch(0.66, 0.42, 0.48, 0.40, "rgba(38, 34, 36, 0.90)", 22, 1.006);
        } else if (cv.markings === "siamese") {
          const maskC = headPoint(0, -0.10, 1.008);
          if (dot3(maskC.dirW, toCamHead) > 0.02) {
            const mR = hR * 0.62;
            const mg = ctx.createRadialGradient(maskC.pS.x, maskC.pS.y, mR * 0.14, maskC.pS.x, maskC.pS.y, mR);
            mg.addColorStop(0.0, "rgba(52, 34, 26, 0.90)");
            mg.addColorStop(0.62, "rgba(74, 50, 38, 0.68)");
            mg.addColorStop(1.0, "rgba(110, 78, 58, 0)");
            ctx.fillStyle = mg;
            ctx.fillRect(hB.minX - 4, hB.minY - 4, hB.w + 8, hB.h + 8);
          }
        } else if (cv.markings === "ginger" || cv.markings === "tabby") {
          const stripeCol = cv.markings === "ginger" ? "rgba(154, 72, 16, 0.40)" : "rgba(40, 34, 30, 0.46)";
          for (const [lon, rot] of [[-0.18, -0.22], [0.0, 0.0], [0.18, 0.22]]) {
            const sp0 = headPoint(lon, 0.56, 1.010);
            const sp1 = headPoint(lon + rot * 0.12, 0.34, 1.010);
            if (dot3(sp0.dirW, toCamHead) > 0.06 && dot3(sp1.dirW, toCamHead) > 0.06) {
              ctx.save();
              ctx.strokeStyle = stripeCol;
              ctx.lineWidth = Math.max(2.0, hR * 0.075);
              ctx.lineCap = "round";
              ctx.beginPath(); ctx.moveTo(sp0.pS.x, sp0.pS.y); ctx.lineTo(sp1.pS.x, sp1.pS.y); ctx.stroke();
              ctx.restore();
            }
          }
        }

        // Upgraded Luminous Golden-Yellow 3D Glass-Marble Eyes (deeper socket AO, rich iris glow & cornea gloss!)
        const drawGoldenEye = (side) => {
          const lon = side * 0.415;
          const lat = -0.015;
          const cPt = headPoint(lon, lat, 1.014);
          if (dot3(cPt.dirW, toCamHead) <= 0.06) return;

          const blinkAmt = Math.min(1, this.catBlink);
          const happyAmt = this.catHappyTimer > 0.08 ? Math.min(1, this.catHappyTimer * 2.2) : 0;
          const openY = Math.max(0.08, 1 - blinkAmt * 0.94);

          const eyePts = [];
          const eRadLon = 0.295;
          const eRadLat = 0.355 * openY;
          for (let i = 0; i < 26; i++) {
            const a = (i / 26) * Math.PI * 2;
            const cosA = Math.cos(a), sinA = Math.sin(a);
            const tiltShift = sinA * side * 0.032;
            const sp = headPoint(lon + cosA * eRadLon + tiltShift, lat + sinA * eRadLat, 1.014);
            if (dot3(sp.dirW, toCamHead) > -0.02) eyePts.push(sp.pS);
          }
          if (eyePts.length < 5) return;

          ctx.save();
          // Soft deep recessed orbital fur socket shadow (gives real sculptural 3D inset!)
          this.tracePts(ctx, eyePts, true);
          ctx.strokeStyle = "rgba(4, 4, 6, 0.80)";
          ctx.lineWidth = Math.max(2.2, hR * 0.072);
          ctx.stroke();

          const eB = this.getBounds(eyePts);
          const eCx = (eB.minX + eB.maxX) * 0.5, eCy = (eB.minY + eB.maxY) * 0.5;
          const eR = Math.max(4, Math.max(eB.w, eB.h) * 0.56);

          // Rich luminous glass iris (breed-matched!)
          const irisGrad = ctx.createRadialGradient(
            eCx + side * eR * 0.14, eCy + eR * 0.26, eR * 0.08,
            eCx, eCy, eR * 1.04
          );
          irisGrad.addColorStop(0.0, cv.eye[0]);
          irisGrad.addColorStop(0.38, cv.eye[1]);
          irisGrad.addColorStop(0.72, cv.eye[2]);
          irisGrad.addColorStop(1.0, cv.eye[3]);

          this.tracePts(ctx, eyePts, true);
          ctx.fillStyle = irisGrad;
          ctx.fill();
          ctx.clip();

          if (blinkAmt > 0.76) {
            ctx.fillStyle = cv.eyelid;
            ctx.fillRect(eB.minX - 2, eB.minY - 2, eB.w + 4, eB.h + 4);
            ctx.restore();
            return;
          }

          // Deep 3D spherical inner iris vignette hugging the entire rim
          ctx.strokeStyle = cv.eyeRim;
          ctx.lineWidth = Math.max(1.6, eR * 0.20);
          this.tracePts(ctx, eyePts, true);
          ctx.stroke();

          // Warm glowing subsurface bottom-iris bounce arc (real 3D glass refraction look!)
          const glowG = ctx.createRadialGradient(eCx, eCy + eR * 0.62, eR * 0.04, eCx, eCy + eR * 0.44, eR * 0.72);
          glowG.addColorStop(0.0, cv.eyeGlow);
          glowG.addColorStop(0.55, "rgba(255, 255, 255, 0.16)");
          glowG.addColorStop(1.0, "rgba(255, 255, 255, 0)");
          ctx.fillStyle = glowG;
          ctx.fillRect(eB.minX - 2, eB.minY - 2, eB.w + 4, eB.h + 4);

          // Gaze-tracking giant glossy deep-obsidian pupil (dilates subtly when petted!)
          const gLon = Math.max(-0.075, Math.min(0.075, (this.catLookX || 0) * 0.028)) - side * 0.045;
          const gLat = Math.max(-0.075, Math.min(0.075, -(this.catLookY || 0) * 0.028)) + 0.025;
          const dilate = 1 + happyAmt * 0.11 + wave * 0.05;
          const pLon = 0.190 * dilate;
          const pLat = 0.250 * dilate * openY;

          const pCenter = headPoint(lon + gLon, lat + gLat, 1.016).pS;
          const pGrad = ctx.createRadialGradient(
            pCenter.x - eR * 0.10, pCenter.y - eR * 0.16, eR * 0.04,
            pCenter.x, pCenter.y, eR * 0.72
          );
          pGrad.addColorStop(0.0, "#1f1d1b");
          pGrad.addColorStop(0.38, "#08080a");
          pGrad.addColorStop(1.0, "#020203");
          drawHeadPatch(lon + gLon, lat + gLat, pLon, pLat, pGrad, 22, 1.016);

          // Subtle curved upper glass cornea gloss veil
          const specShift = (sun2x >= 0 ? 1 : -1) * 0.068;
          const domeG = ctx.createRadialGradient(
            eCx + (sun2x >= 0 ? 1 : -1) * eR * 0.22, eCy - eR * 0.42, eR * 0.04,
            eCx, eCy - eR * 0.22, eR * 0.85
          );
          domeG.addColorStop(0.0, "rgba(255, 255, 255, 0.22)");
          domeG.addColorStop(0.55, "rgba(255, 255, 255, 0.04)");
          domeG.addColorStop(1.0, "rgba(255, 255, 255, 0)");
          ctx.fillStyle = domeG;
          ctx.fillRect(eB.minX - 2, eB.minY - 2, eB.w + 4, eB.h * 0.72);

          // Crisp dual studio window catchlights + warm golden lower-edge glint
          drawHeadPatch(lon + gLon + specShift, lat + gLat + 0.118 * openY, 0.062, 0.092 * openY, "rgba(255, 255, 255, 0.96)", 14, 1.018);
          drawHeadPatch(lon + gLon + specShift + 0.028, lat + gLat + 0.044 * openY, 0.026, 0.032 * openY, "rgba(255, 255, 255, 0.62)", 10, 1.018);
          drawHeadPatch(lon + gLon - specShift * 1.15, lat + gLat - 0.105 * openY, 0.022, 0.025 * openY, "rgba(255, 250, 214, 0.82)", 8, 1.018);

          // Soft upper-lid ambient shadow veil curving smoothly across top of eye
          const lidGrad = ctx.createLinearGradient(eCx, eB.minY, eCx, eCy + eR * 0.08);
          lidGrad.addColorStop(0.0, "rgba(8, 6, 4, 0.48)");
          lidGrad.addColorStop(0.55, "rgba(8, 6, 4, 0.10)");
          lidGrad.addColorStop(1.0, "rgba(8, 6, 4, 0)");
          ctx.fillStyle = lidGrad;
          ctx.fillRect(eB.minX - 2, eB.minY - 2, eB.w + 4, eB.h * 0.56);

          // Gentle lower-cheek happy squint push when petted
          if (happyAmt > 0.08) {
            ctx.fillStyle = cv.eyelid;
            ctx.beginPath();
            ctx.ellipse(eCx, eB.maxY + eR * (0.58 - happyAmt * 0.46), eR * 1.18, eR * 0.80, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        };

        drawGoldenEye(-1);
        drawGoldenEye(1);

        // Tiny smooth velvety taupe-brown rounded-triangle nose nestled between the eyes
        const nosePt = headPoint(0, -0.205, 1.028);
        if (dot3(nosePt.dirW, toCamHead) > 0.08) {
          const nTopL = headPoint(-0.068, -0.172, 1.032).pS;
          const nTopC = headPoint(0, -0.158, 1.034).pS;
          const nTopR = headPoint(0.068, -0.172, 1.032).pS;
          const nSideR = headPoint(0.072, -0.208, 1.032).pS;
          const nBot = headPoint(0, -0.252, 1.030).pS;
          const nSideL = headPoint(-0.072, -0.208, 1.032).pS;
          const nC = nosePt.pS;
          const nR = Math.max(2.5, Math.hypot(nTopR.x - nTopL.x, nTopR.y - nTopL.y) * 0.72);

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(nTopC.x, nTopC.y);
          ctx.quadraticCurveTo(nTopR.x, nTopR.y, nSideR.x, nSideR.y);
          ctx.quadraticCurveTo(nBot.x + (nSideR.x - nBot.x) * 0.25, nBot.y, nBot.x, nBot.y);
          ctx.quadraticCurveTo(nBot.x + (nSideL.x - nBot.x) * 0.25, nBot.y, nSideL.x, nSideL.y);
          ctx.quadraticCurveTo(nTopL.x, nTopL.y, nTopC.x, nTopC.y);
          ctx.closePath();

          const ng = ctx.createRadialGradient(
            nC.x + sun2x * nR * 0.20, nC.y - nR * 0.32, nR * 0.06,
            nC.x, nC.y + nR * 0.14, nR * 1.15
          );
          ng.addColorStop(0.0, cv.nose[0]);
          ng.addColorStop(0.45, cv.nose[1]);
          ng.addColorStop(1.0, cv.nose[2]);
          ctx.fillStyle = ng;
          ctx.fill();

          ctx.fillStyle = "rgba(255, 244, 236, 0.42)";
          ctx.beginPath();
          ctx.ellipse(nC.x + sun2x * nR * 0.18, nC.y - nR * 0.34, nR * 0.30, nR * 0.14, 0.12, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.restore(); // clip inside head hull

        // Physically-coupled 3D snow cap molded onto the curved crown (slides/lifts with rotation & hops!)
        // Drawn as a smooth elliptical snow pillow resting organically BETWEEN the ears!
        if (this.season === "winter") {
          const sx = Math.max(-0.085, Math.min(0.085, this.snowOffX || 0));
          const sz = Math.max(-0.065, Math.min(0.065, this.snowOffZ || 0));
          const syLift = Math.max(0, Math.min(0.095, this.snowLiftY || 0));
          const normSq = (sx / hRx) * (sx / hRx) + (sz / hRz) * (sz / hRz);
          const crownY = hRy * Math.sqrt(Math.max(0.55, 1 - Math.min(0.45, normSq))) + syLift;

          // Subtle contact shadow projected onto the actual rounded skull below (fades when lifting!)
          const shAlpha = Math.max(0.06, 0.28 * (1 - syLift * 7.5));
          const shP = this.project(catToWorld(...headLocalToCat(sx, crownY - syLift - 0.014, sz)), cam);
          const shRad = Math.max(4, 0.132 * S * cam.focal / Math.max(2, shP.z));
          ctx.save();
          ctx.fillStyle = `rgba(12, 18, 28, ${shAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(shP.x, shP.y + 1.4, shRad, shRad * 0.34, headTilt * 0.45, 0, Math.PI * 2);
          ctx.fill();

          // True 3D sculpted snow dome sampled over the skull sphere (rotates accurately from ALL 360° angles!)
          const domePts = [];
          const dRx = 0.118, dRz = 0.102, dH = 0.066;
          for (const lat of [-0.15, 0.18, 0.50, 0.80]) {
            const cl = Math.cos(lat * Math.PI * 0.5);
            const yOff = Math.sin(Math.max(0, lat) * Math.PI * 0.5) * dH;
            for (let i = 0; i < 14; i++) {
              const a = (i / 14) * Math.PI * 2;
              const lx = sx + Math.cos(a) * dRx * cl;
              const lz = sz + Math.sin(a) * dRz * cl;
              const surfY = hRy * Math.sqrt(Math.max(0.45, 1 - Math.min(0.55, (lx / hRx) ** 2 + (lz / hRz) ** 2)));
              domePts.push(this.project(catToWorld(...headLocalToCat(lx, surfY + syLift + yOff - 0.008, lz)), cam));
            }
          }
          domePts.push(this.project(catToWorld(...headLocalToCat(sx, crownY + dH * 1.05, sz)), cam));
          const snowHull = convexHull2D(domePts);
          const sB = this.getBounds(snowHull);
          const sCx = (sB.minX + sB.maxX) * 0.5, sCy = (sB.minY + sB.maxY) * 0.5;
          const sR = Math.max(6, Math.max(sB.w, sB.h) * 0.56);

          traceSmoothClosed(snowHull);
          const sg = ctx.createRadialGradient(
            sCx + sun2x * sR * 0.25, sCy - sR * 0.32, sR * 0.06,
            sCx, sCy + sR * 0.14, sR * 1.15
          );
          sg.addColorStop(0.0, "#ffffff");
          sg.addColorStop(0.58, "#f0f7fb");
          sg.addColorStop(0.86, "#d2e2ec");
          sg.addColorStop(1.0, "#b8cedc");
          ctx.fillStyle = sg;
          ctx.fill();
          ctx.strokeStyle = cv.id === "white" ? "rgba(96, 134, 162, 0.52)" : "rgba(74, 102, 122, 0.36)";
          ctx.lineWidth = 1.0;
          ctx.stroke();

          // Tiny crisp sunlit frost glint
          ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
          ctx.beginPath();
          ctx.ellipse(sCx + sun2x * sR * 0.18 - sR * 0.18, sCy - sR * 0.22, sR * 0.22, sR * 0.10, -0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      };

      addPart([0, 0.77, 0.03], draw3DHead);

      // Cute 3D rainy-season scalloped umbrella held beside the cat + falling raindrops & canopy splashes!
      if (this.season === "rainy") {
        const umbCenter = [0.06, 1.38, -0.02];
        const umbR = 0.56;
        const umbH = 0.22;
        const tiltX = -0.06 + Math.sin(this.catTime * 1.2) * 0.025;
        const tiltZ = -0.08 + Math.cos(this.catTime * 0.9) * 0.02;
        const umbPt = (lx, ly, lz) => {
          const rx = lx * Math.cos(tiltZ) - ly * Math.sin(tiltZ);
          const ry0 = lx * Math.sin(tiltZ) + ly * Math.cos(tiltZ);
          const ry = ry0 * Math.cos(tiltX) - lz * Math.sin(tiltX);
          const rz = ry0 * Math.sin(tiltX) + lz * Math.cos(tiltX);
          return catToWorld(umbCenter[0] + rx, umbCenter[1] + ry, umbCenter[2] + rz);
        };

        // Wooden shaft + J-hook handle held neatly in front of the cat's paw
        addPart([-0.08, 0.55, 0.14], () => {
          const pBot = this.project(catToWorld(-0.10, 0.10, 0.16), cam);
          const pGrip = this.project(catToWorld(-0.10, 0.22, 0.16), cam);
          const pHook = this.project(catToWorld(-0.16, 0.08, 0.19), cam);
          const pTop = this.project(umbPt(0, umbH + 0.02, 0), cam);
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.strokeStyle = "#3a291f";
          ctx.lineWidth = Math.max(2.6, 0.028 * S * cam.focal / Math.max(2.2, pGrip.z));
          ctx.beginPath(); ctx.moveTo(pBot.x, pBot.y); ctx.lineTo(pTop.x, pTop.y); ctx.stroke();
          // Curved J-handle hook
          ctx.strokeStyle = "#6e4c36";
          ctx.lineWidth = Math.max(3.2, 0.036 * S * cam.focal / Math.max(2.2, pGrip.z));
          ctx.beginPath();
          ctx.moveTo(pGrip.x, pGrip.y);
          ctx.lineTo(pBot.x, pBot.y);
          ctx.quadraticCurveTo(pBot.x - 4, pHook.y + 4, pHook.x, pHook.y);
          ctx.stroke();
          ctx.restore();
        });

        // 8-panel 3D scalloped dome canopy + brass finial + bouncing water droplet ripples!
        addPart([0.06, 1.50, -0.02], () => {
          const panels = 8;
          const apex = umbPt(0, umbH, 0);
          const apexS = this.project(apex, cam);
          const faces = [];
          for (let i = 0; i < panels; i++) {
            const a0 = (i / panels) * Math.PI * 2;
            const a1 = ((i + 1) / panels) * Math.PI * 2;
            const am = (a0 + a1) * 0.5;
            const rMid = umbR * 0.58;
            const p0 = umbPt(Math.cos(a0) * umbR, -0.02, Math.sin(a0) * umbR);
            const pm = umbPt(Math.cos(am) * (umbR * 0.96), 0.03, Math.sin(am) * (umbR * 0.96));
            const p1 = umbPt(Math.cos(a1) * umbR, -0.02, Math.sin(a1) * umbR);
            const m0 = umbPt(Math.cos(a0) * rMid, umbH * 0.56, Math.sin(a0) * rMid);
            const m1 = umbPt(Math.cos(a1) * rMid, umbH * 0.56, Math.sin(a1) * rMid);
            const fc = [(apex[0] + p0[0] + p1[0]) / 3, (apex[1] + p0[1] + p1[1]) / 3, (apex[2] + p0[2] + p1[2]) / 3];
            faces.push({
              i,
              z: this.project(fc, cam).z,
              pts: [apexS, this.project(m0, cam), this.project(p0, cam), this.project(pm, cam), this.project(p1, cam), this.project(m1, cam)],
              isAlt: i % 2 === 0,
            });
          }
          // Soft canopy interior dark rim so underside reads 3D when seen from low front view
          const rimPts = [];
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * Math.PI * 2;
            rimPts.push(this.project(umbPt(Math.cos(a) * umbR, -0.02, Math.sin(a) * umbR), cam));
          }
          this.drawPoly(ctx, rimPts, "rgba(44, 60, 62, 0.72)", null);

          faces.sort((a, b) => b.z - a.z);
          for (const f of faces) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(f.pts[0].x, f.pts[0].y);
            ctx.quadraticCurveTo(f.pts[1].x, f.pts[1].y, f.pts[2].x, f.pts[2].y);
            ctx.quadraticCurveTo(f.pts[3].x, f.pts[3].y, f.pts[4].x, f.pts[4].y);
            ctx.quadraticCurveTo(f.pts[5].x, f.pts[5].y, f.pts[0].x, f.pts[0].y);
            ctx.closePath();
            const g = ctx.createLinearGradient(f.pts[0].x, f.pts[0].y, f.pts[3].x, f.pts[3].y);
            if (f.isAlt) {
              g.addColorStop(0.0, "#a8c6c0");
              g.addColorStop(0.58, "#7e9f99");
              g.addColorStop(1.0, "#62827c");
            } else {
              g.addColorStop(0.0, "#eef4f2");
              g.addColorStop(0.62, "#d8e4e0");
              g.addColorStop(1.0, "#b9cac4");
            }
            ctx.fillStyle = g;
            ctx.fill();
            ctx.strokeStyle = PAL.ink;
            ctx.lineWidth = 1.25;
            ctx.lineJoin = "round";
            ctx.stroke();
            ctx.restore();
          }

          // Brass finial tip on peak of umbrella
          const tipTop = this.project(umbPt(0, umbH + 0.085, 0), cam);
          ctx.save();
          ctx.strokeStyle = "#262a2c";
          ctx.lineWidth = 2.6;
          ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(apexS.x, apexS.y); ctx.lineTo(tipTop.x, tipTop.y); ctx.stroke();
          ctx.fillStyle = "#d9b977";
          ctx.strokeStyle = "#4d3c1c";
          ctx.lineWidth = 0.9;
          ctx.beginPath(); ctx.arc(tipTop.x, tipTop.y, 2.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

          // Concentric droplet splash rings & tiny bouncing beads right on the canopy dome!
          for (const sp of this.rainSplashes) {
            const pS = this.project(catToWorld(sp.x, sp.y, sp.z), cam);
            const rPx = Math.max(2, sp.maxR * (1 - sp.life * 0.65) * S * cam.focal / Math.max(2.2, pS.z));
            ctx.save();
            ctx.globalAlpha = Math.max(0, sp.life * 0.85);
            ctx.strokeStyle = "#eaf6ff";
            ctx.lineWidth = 1.25;
            ctx.beginPath(); ctx.ellipse(pS.x, pS.y, rPx * 1.15, rPx * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
            ctx.fillStyle = "#ffffff";
            ctx.beginPath(); ctx.arc(pS.x, pS.y - sp.life * 4.5, 1.35, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
          ctx.restore();
        });
      }

      // Sort back-to-front by camera depth so orbiting works seamlessly from every angle
      parts.sort((a, b) => b.z - a.z);
      for (const p of parts) p.fn();

      // Shedding loose snow-powder crumbs during fast rotation, hops, or shaking (Winter)
      if (this.season === "winter" && this.snowFlakes.length > 0) {
        ctx.save();
        for (const sf of this.snowFlakes) {
          const pS = this.project([sf.x, sf.y, sf.z], cam);
          ctx.globalAlpha = Math.max(0, Math.min(0.92, sf.life));
          ctx.fillStyle = "#ffffff";
          ctx.strokeStyle = "rgba(110, 148, 174, 0.35)";
          ctx.lineWidth = 0.6;
          ctx.beginPath(); ctx.arc(pS.x, pS.y, sf.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      }

      // Falling gentle raindrops around the rainy-season umbrella
      if (this.season === "rainy" && this.rainDrops.length > 0) {
        ctx.save();
        ctx.lineCap = "round";
        for (const rd of this.rainDrops) {
          const p0 = this.project(catToWorld(rd.x, rd.y, rd.z), cam);
          const p1 = this.project(catToWorld(rd.x + 0.025, rd.y + rd.len, rd.z), cam);
          ctx.strokeStyle = "rgba(130, 174, 212, 0.58)";
          ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
          ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
          ctx.beginPath(); ctx.arc(p0.x, p0.y, 1.0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }

      // 5. Minimal soft glowing motes (unoutlined, subtle) when petted
      const anchorS = this.project(catToWorld(...headLocalToCat(0, 0.24, 0.02)), cam);
      const uiScale = Math.max(0.75, Math.min(1.25, Math.hypot(headCenterS.x - restBaseP.x, headCenterS.y - restBaseP.y) / 68));
      if (this.catParticles.length > 0) {
        ctx.save();
        ctx.translate(restBaseP.x, restBaseP.y);
        ctx.scale(uiScale, uiScale);
        for (const pt of this.catParticles) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(0.85, pt.life));
          ctx.translate(pt.x, pt.y);
          const sc = 0.65 + 0.45 * Math.sin(Math.min(1, pt.life) * Math.PI);
          ctx.scale(sc, sc);
          if (pt.kind === "heart") {
            const h = pt.size * 0.9;
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.moveTo(0, h * 0.65);
            ctx.bezierCurveTo(-h * 1.15, -h * 0.05, -h * 0.9, -h * 1.05, 0, -h * 0.35);
            ctx.bezierCurveTo(h * 0.9, -h * 1.05, h * 1.15, -h * 0.05, 0, h * 0.65);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillStyle = pt.kind === "sparkle" ? "#ffe67a" : "#fffdf6";
            ctx.beginPath();
            ctx.arc(0, 0, pt.size * 0.40, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        ctx.restore();
      }

      // 6. Clean frosted soft speech pill when greeting ("hai!")
      if (this.catGreetTimer > 0) {
        const dur = this.catGreetDuration || 1.65;
        const p = 1 - this.catGreetTimer / dur;
        const fadeOut = p > 0.72 ? (1 - p) / 0.28 : 1;
        const pop = p < 0.16 ? 0.65 + (p / 0.16) * 0.44 : p < 0.26 ? 1.09 - ((p - 0.16) / 0.10) * 0.09 : 1;
        const floatY = -p * 11 * uiScale;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, fadeOut));
        ctx.translate(anchorS.x - 10 * uiScale, anchorS.y - 26 * uiScale + floatY);
        ctx.scale(pop * uiScale, pop * uiScale);

        const label = this.catGreetText || "hai!";
        ctx.font = 'italic 500 13px "Newsreader", Georgia, serif';
        const tw = ctx.measureText(label).width;
        const bw = Math.max(38, tw + 16);
        const bh = 22;
        const bx = -bw / 2;
        const by = -bh;

        ctx.fillStyle = "rgba(26, 30, 32, 0.10)";
        ctx.beginPath();
        ctx.roundRect(bx, by + 2, bw, bh, 11);
        ctx.fill();

        ctx.fillStyle = "rgba(255, 253, 248, 0.92)";
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 11);
        ctx.fill();

        ctx.fillStyle = "#242628";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, 0, by + bh / 2 + 0.5);
        ctx.restore();
      }
    }

    drawRealisticPencil(ctx, cam, sun) {
      const px = 1.36, pz = 0.64, rot = -0.56;
      const c = Math.cos(rot), sn = Math.sin(rot);
      const R = 0.052;
      const wpt = (lx, ly, lz) => [px + lx * c - lz * sn, R * 0.90 + ly, pz + lx * sn + lz * c];

      // Soft tapered cast shadow aligned to the sun vector (narrow at graphite tip, rounded at eraser)
      const shTip = this.project(this.projectShadowPoint(wpt(-0.67, -R * 0.65, 0), sun), cam);
      const shCollar = this.project(this.projectShadowPoint(wpt(-0.34, -R * 0.65, 0), sun), cam);
      const shEnd = this.project(this.projectShadowPoint(wpt(0.60, -R * 0.65, 0), sun), cam);
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(38, 48, 52, 0.09)";
      ctx.lineWidth = 14;
      ctx.beginPath(); ctx.moveTo(shCollar.x, shCollar.y); ctx.lineTo(shEnd.x, shEnd.y); ctx.stroke();
      ctx.strokeStyle = "rgba(38, 48, 52, 0.14)";
      ctx.lineWidth = 8.5;
      ctx.beginPath(); ctx.moveTo(shCollar.x, shCollar.y); ctx.lineTo(shEnd.x, shEnd.y); ctx.stroke();
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.moveTo(shTip.x, shTip.y); ctx.lineTo(shCollar.x, shCollar.y); ctx.stroke();
      ctx.restore();

      const sampleCircle = (x, r, sides = 16, phase = 0) => {
        const pts = [];
        for (let i = 0; i < sides; i++) {
          const a = (i / sides) * Math.PI * 2 + phase;
          pts.push(wpt(x, Math.sin(a) * r, Math.cos(a) * r));
        }
        return pts;
      };

      const drawBarrelSeg = (x0, x1, r0, r1, sides, colorFn, edgeStroke = null, phase = Math.PI / sides) => {
        const ring0 = sampleCircle(x0, r0, sides, phase);
        const ring1 = sampleCircle(x1, r1, sides, phase);
        const faces = [];
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          const p0 = ring0[i], p1 = ring0[j], p2 = ring1[j], p3 = ring1[i];
          const fc = [
            (p0[0] + p1[0] + p2[0] + p3[0]) / 4,
            (p0[1] + p1[1] + p2[1] + p3[1]) / 4,
            (p0[2] + p1[2] + p2[2] + p3[2]) / 4,
          ];
          const n = norm3(sub3(fc, wpt((x0 + x1) / 2, 0, 0)));
          if (dot3(n, sub3(cam.pos, fc)) < -0.04) continue;
          faces.push({
            pts: [p0, p1, p2, p3].map((p) => this.project(p, cam)),
            fill: colorFn(dot3(n, sun), n),
            depth: this.project(fc, cam).z,
          });
        }
        faces.sort((a, b) => b.depth - a.depth);
        for (const f of faces) {
          this.drawPoly(ctx, f.pts, f.fill, edgeStroke || f.fill, edgeStroke ? 0.65 : 0.45);
        }
      };

      // Draw a crisp front-facing curved seam/crimp arc around any cylindrical cross-section
      const drawFrontArc = (x, r, stroke, lineWidth = 1.0, steps = 20) => {
        const centerW = wpt(x, 0, 0);
        ctx.save();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = "round";
        ctx.beginPath();
        let drawing = false;
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const pW = wpt(x, Math.sin(a) * r, Math.cos(a) * r);
          const n = norm3(sub3(pW, centerW));
          if (dot3(n, sub3(cam.pos, pW)) > 0.02) {
            const pS = this.project(pW, cam);
            if (!drawing) { ctx.moveTo(pS.x, pS.y); drawing = true; }
            else ctx.lineTo(pS.x, pS.y);
          } else {
            drawing = false;
          }
        }
        ctx.stroke();
        ctx.restore();
      };

      // Collect true 3D silhouette vertices across the entire pencil for one crisp convex outline
      const silPts = [
        this.project(wpt(-0.67, 0, 0), cam),
        ...sampleCircle(-0.34, R, 12).map((p) => this.project(p, cam)),
        ...sampleCircle(0.35, R, 12).map((p) => this.project(p, cam)),
        ...sampleCircle(0.505, R * 0.99, 14).map((p) => this.project(p, cam)),
        ...sampleCircle(0.585, R * 0.91, 14).map((p) => this.project(p, cam)),
        ...sampleCircle(0.618, R * 0.72, 12).map((p) => this.project(p, cam)),
        ...sampleCircle(0.635, R * 0.42, 10).map((p) => this.project(p, cam)),
        this.project(wpt(0.642, 0, 0), cam),
      ];
      const pencilHull = convexHull2D(silPts);

      // Clip interior geometry strictly inside the smooth rounded silhouette (eliminates ALL stray seams!)
      ctx.save();
      this.tracePts(ctx, pencilHull, true);
      ctx.clip();

      // 1. Soft matte coral-pink rounded 3D rubber eraser (smooth tapered dome — zero bloated circle!)
      const eraserColor = (lit) => (lit > 0.36 ? "#f6c1c4" : lit > 0.0 ? "#e79fa3" : lit > -0.35 ? "#cf8287" : "#ad646a");
      drawBarrelSeg(0.50, 0.568, R * 0.92, R * 0.91, 16, eraserColor, null, 0);
      drawBarrelSeg(0.568, 0.604, R * 0.91, R * 0.78, 16, eraserColor, null, 0);
      drawBarrelSeg(0.604, 0.628, R * 0.78, R * 0.52, 14, eraserColor, null, 0);
      drawBarrelSeg(0.628, 0.642, R * 0.52, 0.004, 12, eraserColor, null, 0);

      // Gentle matte sheen along upper-left curve of the eraser
      const erHi = this.project(wpt(0.555, R * 0.52, -R * 0.25), cam);
      ctx.fillStyle = "rgba(255, 245, 246, 0.48)";
      ctx.beginPath();
      ctx.ellipse(erHi.x, erHi.y, 4.2, 1.8, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // 2. Warm brushed champagne-brass ferrule with crisp curved 3D crimp bands
      drawBarrelSeg(
        0.35,
        0.505,
        R * 1.01,
        R * 0.99,
        16,
        (lit) => (lit > 0.52 ? "#fdf1d4" : lit > 0.16 ? "#e2c58a" : lit > -0.20 ? "#c19f62" : "#967844"),
        null,
        0
      );
      drawFrontArc(0.382, R * 1.02, "rgba(74, 54, 24, 0.45)", 0.95);
      drawFrontArc(0.415, R * 1.015, "rgba(255, 248, 224, 0.58)", 0.8);
      drawFrontArc(0.448, R * 1.01, "rgba(74, 54, 24, 0.45)", 0.95);
      drawFrontArc(0.478, R * 1.005, "rgba(255, 248, 224, 0.52)", 0.75);

      // 3. Sage-mint lacquered hexagonal wooden barrel (matching the serene palette!)
      drawBarrelSeg(
        -0.34,
        0.35,
        R,
        R,
        6,
        (lit) => (lit > 0.40 ? "#b8e1d9" : lit > 0.04 ? "#8cc4ba" : lit > -0.25 ? "#6ea69c" : "#518279"),
        "rgba(38, 46, 48, 0.24)",
        Math.PI / 6
      );

      // Subtle glossy highlight ridge along top sunlit hex facet
      const hiA = this.project(wpt(-0.30, R * 0.72, -R * 0.18), cam);
      const hiB = this.project(wpt(0.31, R * 0.72, -R * 0.18), cam);
      ctx.strokeStyle = "rgba(255, 255, 252, 0.36)";
      ctx.lineWidth = 1.3;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(hiA.x, hiA.y); ctx.lineTo(hiB.x, hiB.y); ctx.stroke();

      // 4. Warm sharpened cedar wood cone
      drawBarrelSeg(
        -0.575,
        -0.34,
        R * 0.28,
        R,
        14,
        (lit) => (lit > 0.32 ? "#f4e1c8" : lit > -0.06 ? "#e0c29a" : "#bd9970"),
        null,
        0
      );

      // 5. Crisp conical dark graphite point
      drawBarrelSeg(
        -0.67,
        -0.575,
        0.002,
        R * 0.28,
        12,
        (lit) => (lit > 0.25 ? "#5a5f64" : "#26292c"),
        null,
        0
      );

      // Delicate curved ink seams dividing paint/wood, wood/ferrule, and ferrule/eraser
      drawFrontArc(-0.34, R * 1.005, "rgba(38, 40, 42, 0.55)", 1.05);
      drawFrontArc(-0.575, R * 0.29, "rgba(38, 40, 42, 0.52)", 0.9);
      drawFrontArc(0.35, R * 1.015, PAL.ink, 1.15);
      drawFrontArc(0.505, R * 0.995, PAL.ink, 1.15);

      ctx.restore();

      // Single crisp uninterrupted outer ink contour around the whole pencil & rounded eraser!
      ctx.save();
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = 1.45;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      this.tracePts(ctx, pencilHull, true);
      ctx.stroke();
      ctx.restore();
    }

    drawSpareSlips(ctx, cam, sun) {
      const slips = [
        { cx: -1.42, cz: 0.78, rot: 0.34, w: 0.42, d: 0.28, color: NOTE_PALETTE.butter },
        { cx: -1.02, cz: 1.08, rot: -0.22, w: 0.35, d: 0.24, color: NOTE_PALETTE.blush },
      ];
      for (const s of slips) {
        this.drawBox(ctx, cam, sun, [s.cx, 0.015, s.cz], [s.w, 0.022, s.d], s.rot, {
          top: s.color.light, light: s.color.light, dark: s.color.dark, lineWidth: 1.15,
        });
        const c = Math.cos(s.rot), sn = Math.sin(s.rot);
        const pt = (lx, lz) => this.project([s.cx + lx * c - lz * sn, 0.029, s.cz + lx * sn + lz * c], cam);
        ctx.strokeStyle = "rgba(38, 42, 44, 0.32)";
        ctx.lineWidth = 0.9;
        for (let row = -0.05; row <= 0.06; row += 0.055) {
          const a = pt(-s.w * 0.32, row), b = pt(s.w * 0.28, row);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
    }

    drawJarShadow(ctx, cam, sun) {
      const baseCenter = this.projectShadowPoint([this.jarPosX, this.jarPosY, 0], sun);
      const topCenter = this.projectShadowPoint(this.jarToWorld(0, 2.08, 0), sun);
      const dirX = -sun[0], dirZ = -sun[2];
      const perp = norm3([-dirZ, 0, dirX]);

      const drawCapsule = (halfBase, halfTop, alpha) => {
        const p0 = [baseCenter[0] + perp[0] * halfBase, 0.004, baseCenter[2] + perp[2] * halfBase];
        const p1 = [baseCenter[0] - perp[0] * halfBase, 0.004, baseCenter[2] - perp[2] * halfBase];
        const p2 = [topCenter[0] - perp[0] * halfTop, 0.004, topCenter[2] - perp[2] * halfTop];
        const p3 = [topCenter[0] + perp[0] * halfTop, 0.004, topCenter[2] + perp[2] * halfTop];
        this.drawPoly(ctx, [p0, p1, p2, p3].map((p) => this.project(p, cam)), `rgba(38, 50, 56, ${alpha})`, null);
        const capPts = [];
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * Math.PI * 2;
          capPts.push(this.project([topCenter[0] + Math.cos(a) * halfTop, 0.004, topCenter[2] + Math.sin(a) * halfTop], cam));
        }
        this.drawPoly(ctx, capPts, `rgba(38, 50, 56, ${alpha})`, null);
      };

      drawCapsule(1.00, 0.78, 0.055);
      drawCapsule(0.84, 0.62, 0.075);

      const causticPos = this.project([baseCenter[0] + dirX * 0.72, 0.006, baseCenter[2] + dirZ * 0.72], cam);
      const cg = ctx.createRadialGradient(causticPos.x, causticPos.y, 4, causticPos.x, causticPos.y, 46);
      cg.addColorStop(0, "rgba(255, 255, 245, 0.44)");
      cg.addColorStop(0.55, "rgba(232, 246, 240, 0.20)");
      cg.addColorStop(1, "rgba(232, 246, 240, 0)");
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.ellipse(causticPos.x, causticPos.y, 46, 17, 0, 0, Math.PI * 2); ctx.fill();

      const contactAlpha = Math.max(0.05, 0.20 - this.jarPosY * 0.28);
      const baseRing = [];
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        baseRing.push(this.project([this.jarPosX + Math.cos(a) * 0.84, 0.006, Math.sin(a) * 0.84], cam));
      }
      this.drawPoly(ctx, baseRing, `rgba(34, 44, 48, ${contactAlpha.toFixed(3)})`, null);
    }

    // Reusable offscreen DPR-matched mask canvas for exact A∪B boolean silhouettes (zero double opacity, zero inner seams!)
    getMaskCanvas(key) {
      const bw = this.canvas.width;
      const bh = this.canvas.height;
      let mc = this[key];
      if (!mc) {
        mc = document.createElement("canvas");
        this[key] = mc;
      }
      if (mc.width !== bw || mc.height !== bh) {
        mc.width = bw;
        mc.height = bh;
      }
      const dpr = bw / Math.max(1, this.W);
      const mctx = mc.getContext("2d");
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      mctx.clearRect(0, 0, bw, bh);
      mctx.globalCompositeOperation = "source-over";
      mctx.globalAlpha = 1;
      mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { canvas: mc, ctx: mctx };
    }

    // ---------------- True 3D Boolean-Union (A ∪ B) Glass Jar Silhouette ----------------
    // Body cylinder (always 100% round from top-down!) ∪ curved shoulder & neck (classic bottle from front!).
    // ZERO diagonal top-view wings, ZERO pinched corners, ZERO mid-shoulder cut-lines, ZERO morph popping!
    computeJarGeometry(cam) {
      const xform = (x, y, z) => this.jarToWorld(x, y, z);

      // Shape A: Smooth rounded cylindrical glass body (y = 0.01..1.36)
      const bodyPts = [];
      const bodyRings = [
        { y: 0.01, r: 0.79 },
        { y: 0.05, r: 0.865 },
        { y: 0.12, r: 0.890 },
        { y: 0.24, r: 0.895 },
        { y: 0.80, r: 0.895 },
        { y: 1.36, r: 0.895 },
      ];
      for (const br of bodyRings) {
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          bodyPts.push(this.project(xform(Math.cos(a) * br.r, br.y, Math.sin(a) * br.r), cam));
        }
      }
      const bodyHull = convexHull2D(bodyPts);

      // Shape B: Smooth analytical S-curve shoulder + neck + lip (y = 1.32..2.38)
      const upperProf = [
        { y: 1.32, r: 0.895 },
        ...sampleCubicBezier([1.36, 0.895], [1.66, 0.895], [1.80, 0.56], [2.04, 0.54], 16),
        { y: 2.24, r: 0.54 },
        { y: 2.38, r: 0.545 },
      ];
      const leftSide = [], rightSide = [];
      let topAng = null;
      for (const pr of upperProf) {
        const ang = this.getAnalyticalAngles(cam, this.jarPosX, this.jarPosY, this.jarTilt, pr.y, pr.r);
        topAng = ang;
        leftSide.push(this.project(xform(Math.cos(ang.thetaLeft) * pr.r, pr.y, Math.sin(ang.thetaLeft) * pr.r), cam));
        rightSide.push(this.project(xform(Math.cos(ang.thetaRight) * pr.r, pr.y, Math.sin(ang.thetaRight) * pr.r), cam));
      }
      const topBackArc = this.sampleRingArc(cam, xform, 2.38, 0.545, topAng.thetaLeft, topAng.thetaRight + Math.PI * 2, 28);
      const shoulderPoly = [...leftSide, ...topBackArc.slice(1, -1), ...[...rightSide].reverse()];

      // Tight combined clip hull for cards inside so notes stay strictly inside the glass
      const shoulderClipPts = [];
      for (const [sy, sr] of [[1.56, 0.84], [1.76, 0.70]]) {
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * Math.PI * 2;
          shoulderClipPts.push(this.project(xform(Math.cos(a) * sr, sy, Math.sin(a) * sr), cam));
        }
      }
      const slipClipHull = convexHull2D([...bodyHull, ...shoulderClipPts]);

      // Smooth overhead blend ONLY for interior optical reflections/caustics — NEVER alters silhouette!
      const rawTop = Math.max(0, Math.min(1, (this.camPitch - 0.62) / 0.40));
      const topView = rawTop * rawTop * (3 - 2 * rawTop);

      const bodyBounds = this.getBounds(bodyHull);
      const bounds = this.getBounds([...bodyHull, ...shoulderPoly]);
      return { bodyHull, shoulderPoly, slipClipHull, bodyBounds, bounds, topView, xform };
    }

    drawJarBack(ctx, cam, geom) {
      const { bodyHull, shoulderPoly, bounds, topView, xform } = geom;

      // Single uniform translucent glass body+shoulder tint (dedicated mask slot prevents GPU tile flicker!)
      const { canvas: mc, ctx: mctx } = this.getMaskCanvas("_jarMaskA");
      mctx.fillStyle = "#ffffff";
      this.tracePts(mctx, bodyHull, true);
      mctx.fill();
      this.tracePts(mctx, shoulderPoly, true);
      mctx.fill();

      mctx.globalCompositeOperation = "source-in";
      const g = mctx.createLinearGradient(bounds.minX, 0, bounds.maxX, 0);
      g.addColorStop(0.0, "rgba(176, 202, 198, 0.36)");
      g.addColorStop(0.24, "rgba(232, 245, 242, 0.24)");
      g.addColorStop(0.55, "rgba(248, 253, 251, 0.14)");
      g.addColorStop(0.84, "rgba(204, 224, 220, 0.22)");
      g.addColorStop(1.0, "rgba(158, 186, 182, 0.38)");
      mctx.fillStyle = g;
      mctx.fillRect(bounds.minX - 4, bounds.minY - 4, bounds.w + 8, bounds.h + 8);

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(mc, 0, 0);
      ctx.restore();

      // Subtle concentric thick-glass floor pool when viewing from overhead
      if (topView > 0.08) {
        const innerBase = this.sampleRingArc(cam, xform, 0.03, 0.80, 0, Math.PI * 2, 48);
        ctx.save();
        ctx.globalAlpha = topView * 0.22;
        this.drawPoly(ctx, innerBase, "rgba(220, 236, 232, 0.35)", "rgba(116, 144, 140, 0.52)", 1.0);
        ctx.restore();
      }

      // Subtle back glass mouth recess ellipse (only visible when lid lifts!)
      if (this.lidOpen > 0.02) {
        const mouthPts = this.sampleRingArc(cam, xform, 2.38, 0.545, 0, Math.PI * 2, 40);
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.lidOpen / 0.14);
        this.drawPoly(ctx, mouthPts, "rgba(162, 180, 176, 0.28)", null);
        ctx.restore();
      }
    }

    drawJarFront(ctx, cam, geom) {
      const { bodyHull, shoulderPoly, bodyBounds, bounds, topView, xform } = geom;
      const { minX, maxX, minY, maxY, w, h } = bodyBounds;
      const sun = this.getSunDir();

      // 1. Silky blown-glass wall reflections clipped cleanly to EXACT A ∪ B silhouette via dedicated mask slot!
      const { canvas: mc, ctx: mctx } = this.getMaskCanvas("_jarMaskB");
      mctx.fillStyle = "#ffffff";
      this.tracePts(mctx, bodyHull, true);
      mctx.fill();
      this.tracePts(mctx, shoulderPoly, true);
      mctx.fill();

      mctx.globalCompositeOperation = "source-in";

      const wallGrad = mctx.createLinearGradient(minX, 0, maxX, 0);
      wallGrad.addColorStop(0.0, "rgba(110, 138, 134, 0.26)");
      wallGrad.addColorStop(0.065, "rgba(255, 255, 255, 0.44)");
      wallGrad.addColorStop(0.15, "rgba(255, 255, 255, 0.05)");
      wallGrad.addColorStop(0.50, "rgba(255, 255, 255, 0.0)");
      wallGrad.addColorStop(0.85, "rgba(255, 255, 255, 0.04)");
      wallGrad.addColorStop(0.935, "rgba(255, 255, 255, 0.32)");
      wallGrad.addColorStop(1.0, "rgba(110, 138, 134, 0.28)");
      mctx.fillStyle = wallGrad;
      mctx.fillRect(bounds.minX - 4, bounds.minY - 4, bounds.w + 8, bounds.h + 8);

      // Layer all subsequent glass reflections, specular crescent & lid shadow with source-atop!
      mctx.globalCompositeOperation = "source-atop";

      // Broad silky studio window sheen (fades gracefully into overhead dome crescent!)
      if (topView < 0.92) {
        mctx.save();
        mctx.globalAlpha = 1 - topView * 0.85;
        const rg = mctx.createLinearGradient(minX + w * 0.13, 0, minX + w * 0.31, 0);
        rg.addColorStop(0, "rgba(255, 255, 255, 0)");
        rg.addColorStop(0.32, "rgba(255, 255, 255, 0.56)");
        rg.addColorStop(0.72, "rgba(255, 255, 255, 0.18)");
        rg.addColorStop(1, "rgba(255, 255, 255, 0)");
        mctx.fillStyle = rg;
        mctx.beginPath();
        mctx.moveTo(minX + w * 0.16, bounds.minY + bounds.h * 0.25);
        mctx.quadraticCurveTo(minX + w * 0.10, minY + h * 0.52, minX + w * 0.15, maxY - h * 0.12);
        mctx.lineTo(minX + w * 0.30, maxY - h * 0.10);
        mctx.quadraticCurveTo(minX + w * 0.25, minY + h * 0.52, minX + w * 0.29, bounds.minY + bounds.h * 0.25);
        mctx.closePath();
        mctx.fill();
        mctx.restore();
      }

      // Dynamic top-view blown-glass dome sheen, concentric shoulder bevel & drifting lid drop shadow!
      if (topView > 0.05) {
        const sun2x = dot3(sun, cam.right);
        const sun2y = -dot3(sun, cam.up);
        const shCenter = this.project(xform(0, 1.36, 0), cam);
        const shEdge = this.project(xform(cam.right[0] * 0.895, 1.36, cam.right[2] * 0.895), cam);
        const shR = Math.max(24, Math.hypot(shEdge.x - shCenter.x, shEdge.y - shCenter.y));

        // Soft orbiting specular crescent tracking BOTH sunlight & camera angle!
        const specAngle = Math.atan2(sun2y - 0.35, sun2x - 0.22) + this.camYawVel * 0.06;
        mctx.save();
        mctx.globalAlpha = topView * 0.62;
        const arcPtsOuter = this.sampleRingArc(cam, xform, 1.48, 0.82, specAngle - 0.92, specAngle + 0.65, 24);
        mctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
        mctx.lineWidth = Math.max(3.5, shR * 0.10);
        mctx.lineCap = "round";
        this.tracePts(mctx, arcPtsOuter, false);
        mctx.stroke();

        // Secondary delicate inner glass shoulder bevel glint
        const shoulderMid = this.sampleRingArc(cam, xform, 1.72, 0.71, 0, Math.PI * 2, 48);
        mctx.strokeStyle = "rgba(255, 255, 255, 0.36)";
        mctx.lineWidth = 1.4;
        this.tracePts(mctx, shoulderMid, true);
        mctx.stroke();

        // Subtle dark circular thick-glass double-wall rim ring
        const rimInner = this.sampleRingArc(cam, xform, 1.36, 0.842, 0, Math.PI * 2, 52);
        mctx.strokeStyle = "rgba(96, 122, 118, 0.28)";
        mctx.lineWidth = 1.25;
        this.tracePts(mctx, rimInner, true);
        mctx.stroke();

        // Soft porcelain lid shadow projected physically onto the glass shoulder below (moves with sun + rattle!)
        const lidShOffX = -sun[0] * 0.18 + this.lidOpen * 0.26 + this.lidRattleTilt * 0.9;
        const lidShOffZ = -sun[2] * 0.18;
        const lidSh = this.sampleRingArc(cam, (x, y, z) => xform(x + lidShOffX, y, z + lidShOffZ), 1.66, 0.66, 0, Math.PI * 2, 40);
        mctx.fillStyle = `rgba(38, 48, 52, ${(Math.max(0.04, 0.15 - this.lidOpen * 0.10)).toFixed(3)})`;
        this.tracePts(mctx, lidSh, true);
        mctx.fill();
        mctx.restore();
      }

      // Subtle bottom thick-glass refraction glow
      const bg = mctx.createLinearGradient(0, maxY - h * 0.18, 0, maxY);
      bg.addColorStop(0, "rgba(255, 255, 255, 0)");
      bg.addColorStop(0.55, "rgba(255, 255, 255, 0.36)");
      bg.addColorStop(1, "rgba(155, 178, 175, 0.22)");
      mctx.fillStyle = bg;
      mctx.fillRect(minX - 2, maxY - h * 0.18, w + 4, h * 0.20);

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(mc, 0, 0);
      ctx.restore();

      // 2. Razor-sharp EXACT outer ink contour of A ∪ B (ZERO inner horizontal lines, ZERO diagonal wings!)
      const baseInkW = this.isJarHovered || this.dragMode === "jar" ? 2.15 : 1.85;
      const { canvas: oc, ctx: octx } = this.getMaskCanvas("_jarMaskC");
      octx.strokeStyle = PAL.ink;
      octx.fillStyle = PAL.ink;
      octx.lineWidth = baseInkW * 2.0;
      octx.lineJoin = "round";
      octx.lineCap = "round";
      this.tracePts(octx, bodyHull, true); octx.fill(); octx.stroke();
      this.tracePts(octx, shoulderPoly, true); octx.fill(); octx.stroke();

      octx.globalCompositeOperation = "destination-out";
      octx.fillStyle = "#000000";
      this.tracePts(octx, bodyHull, true); octx.fill();
      this.tracePts(octx, shoulderPoly, true); octx.fill();

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(oc, 0, 0);
      ctx.restore();

      // 3. Subtle front-side glass bottom refraction arc + neck threads (cleanly fade neck threads under lid overhead)
      ctx.save();
      ctx.strokeStyle = PAL.ink;
      ctx.lineCap = "round";
      const drawArc = (y, r, lineW, alpha) => {
        if (alpha <= 0.01) return;
        const ang = this.getAnalyticalAngles(cam, this.jarPosX, this.jarPosY, this.jarTilt, y, r);
        const pts = this.sampleRingArc(cam, xform, y, r, ang.thetaRight, ang.thetaLeft, 30);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.lineWidth = lineW;
        this.tracePts(ctx, pts, false);
        ctx.stroke();
        ctx.restore();
      };
      drawArc(0.24, 0.895, 0.9, 0.18 * (1 - topView * 0.65));
      drawArc(2.04, 0.54, 1.1, 0.40 * (1 - topView * 0.95));
      drawArc(2.24, 0.54, 1.1, 0.46 * (1 - topView * 0.95));

      // Mouth rim ellipse (fades in smoothly ONLY when lid lifts!)
      if (this.lidOpen > 0.02) {
        const fullLip = this.sampleRingArc(cam, xform, 2.38, 0.545, 0, Math.PI * 2, 44);
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.lidOpen / 0.12);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
        ctx.lineWidth = 2.0;
        this.tracePts(ctx, fullLip, true);
        ctx.stroke();
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 1.5;
        this.tracePts(ctx, fullLip, true);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      this._jarBounds = bounds;
      const mouthCenter = this.project(this.jarToWorld(0, 2.38, 0), cam);
      this._mouthScreen = { x: mouthCenter.x, y: mouthCenter.y };
    }

    // Sleek small thin cardstock slips inside the glass jar (matching thin-plate editorial proportions!)
    drawSlipsInside(ctx, cam, sun, geom) {
      if (this.slips.length === 0) return;
      // Clip strictly inside the tight body+lower-shoulder hull so notes never poke through glass at any tilt!
      ctx.save();
      this.tracePts(ctx, geom.slipClipHull, true);
      ctx.clip();

      const total = this.slips.length;
      let list = this.slips;
      if (total > 48) {
        const step = total / 48;
        list = new Array(48);
        for (let i = 0; i < 48; i++) list[i] = this.slips[Math.min(total - 1, Math.floor(i * step))];
        list[47] = this.slips[total - 1];
      }

      const toWorld = (lx, ly, lz) => this.jarToWorld(lx, ly, lz);
      const sorted = list.map((s) => {
        const p = this.project(toWorld(s.x, s.y, s.z), cam);
        return { s, depth: p.z, y: s.y };
      }).sort((a, b) => {
        // Stable back-to-front order (lower slips first when nearly tied in depth so thin piles stack naturally!)
        if (Math.abs(a.depth - b.depth) < 0.08 && Math.abs(a.y - b.y) > 0.025) return a.y - b.y;
        return b.depth - a.depth;
      });

      const camX = cam.pos[0], camY = cam.pos[1], camZ = cam.pos[2];
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      for (const item of sorted) {
        const s = item.s;
        const pc = resolveNoteColor(s.paperTone, s.seed);
        const sc = s.scale || 1;
        // Thin-plate proportions (~3.5× thinner than chunky blocks!)
        let hw = 0.175 * sc, hd = 0.115 * sc, hh = 0.013 * sc;
        if (s.shape === "square") { hw = 0.142 * sc; hd = 0.124 * sc; hh = 0.013 * sc; }
        else if (s.shape === "scroll") { hw = 0.180 * sc; hd = 0.098 * sc; hh = 0.014 * sc; }
        else if (s.shape === "envelope") { hw = 0.162 * sc; hd = 0.106 * sc; hh = 0.012 * sc; }

        const cyR = Math.cos(s.rotY || 0), syR = Math.sin(s.rotY || 0);
        const cxR = Math.cos(s.tiltX || 0), sxR = Math.sin(s.tiltX || 0);
        const czR = Math.cos(s.tiltZ || 0), szR = Math.sin(s.tiltZ || 0);
        const localToWorld = (lx, ly, lz) => {
          const x0 = lx * cyR - lz * syR;
          const z0 = lx * syR + lz * cyR;
          const x1 = x0 * czR - ly * szR;
          const y1 = x0 * szR + ly * czR;
          const y2 = y1 * cxR - z0 * sxR;
          const z2 = y1 * sxR + z0 * cxR;
          return toWorld(s.x + x1, s.y + y2, s.z + z2);
        };

        const tw = [
          localToWorld(-hw, hh, -hd),
          localToWorld(hw, hh, -hd),
          localToWorld(hw, hh, hd),
          localToWorld(-hw, hh, hd),
        ];
        const bw = [
          localToWorld(-hw, -hh, -hd),
          localToWorld(hw, -hh, -hd),
          localToWorld(hw, -hh, hd),
          localToWorld(-hw, -hh, hd),
        ];
        const tS = tw.map((p) => this.project(p, cam));
        const bS = bw.map((p) => this.project(p, cam));
        const wc = localToWorld(0, 0, 0);
        const vdx = camX - wc[0], vdy = camY - wc[1], vdz = camZ - wc[2];

        // 1. Crisp extruded thin side walls
        ctx.fillStyle = pc.dark;
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 0.88;
        for (let e = 0; e < 4; e++) {
          const en = (e + 1) & 3;
          const fcx = (bw[e][0] + bw[en][0] + tw[en][0] + tw[e][0]) * 0.25 - wc[0];
          const fcy = (bw[e][1] + bw[en][1] + tw[en][1] + tw[e][1]) * 0.25 - wc[1];
          const fcz = (bw[e][2] + bw[en][2] + tw[en][2] + tw[e][2]) * 0.25 - wc[2];
          if (fcx * vdx + fcy * vdy + fcz * vdz <= 0) continue;
          ctx.beginPath();
          ctx.moveTo(bS[e].x, bS[e].y);
          ctx.lineTo(bS[en].x, bS[en].y);
          ctx.lineTo(tS[en].x, tS[en].y);
          ctx.lineTo(tS[e].x, tS[e].y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // 2. Camera-facing broad face (zero hollow underside!)
        const topC = localToWorld(0, hh, 0);
        const topDot = (topC[0] - wc[0]) * vdx + (topC[1] - wc[1]) * vdy + (topC[2] - wc[2]) * vdz;
        const topFacing = topDot >= 0;
        const face = topFacing ? tS : bS;
        const p0 = face[0], p1 = face[1], p3 = face[3];

        ctx.fillStyle = topFacing ? pc.light : pc.dark;
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 0.96;
        ctx.beginPath();
        ctx.moveTo(face[0].x, face[0].y);
        ctx.lineTo(face[1].x, face[1].y);
        ctx.lineTo(face[2].x, face[2].y);
        ctx.lineTo(face[3].x, face[3].y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 3. Delicate stationery lines / envelope flap / scroll ribbon drawn straight on the face
        const ex = p1.x - p0.x, ey = p1.y - p0.y;
        const fx = p3.x - p0.x, fy = p3.y - p0.y;
        if (s.shape === "scroll") {
          ctx.strokeStyle = pc.ribbon;
          ctx.lineWidth = 1.45;
          ctx.beginPath();
          ctx.moveTo(p0.x + ex * 0.5, p0.y + ey * 0.5);
          ctx.lineTo(p3.x + ex * 0.5, p3.y + ey * 0.5);
          ctx.stroke();
        } else {
          ctx.strokeStyle = topFacing ? "rgba(38, 42, 44, 0.28)" : "rgba(38, 42, 44, 0.18)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(p0.x + ex * 0.18 + fx * 0.34, p0.y + ey * 0.18 + fy * 0.34);
          ctx.lineTo(p0.x + ex * 0.78 + fx * 0.34, p0.y + ey * 0.78 + fy * 0.34);
          ctx.moveTo(p0.x + ex * 0.18 + fx * 0.60, p0.y + ey * 0.18 + fy * 0.60);
          ctx.lineTo(p0.x + ex * 0.64 + fx * 0.60, p0.y + ey * 0.64 + fy * 0.60);
          ctx.stroke();
          if (s.shape === "envelope") {
            ctx.strokeStyle = "rgba(38, 42, 44, 0.18)";
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p0.x + ex * 0.50 + fx * 0.42, p0.y + ey * 0.50 + fy * 0.42);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
        }
        if (s.hasPhoto && topFacing) {
          const dotR = Math.max(1.1, Math.min(1.9, Math.hypot(ex, ey) * 0.052));
          ctx.fillStyle = "#ffffff";
          ctx.strokeStyle = PAL.ink;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.arc(p0.x + ex * 0.82 + fx * 0.25, p0.y + ey * 0.82 + fy * 0.25, dotR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    // True 3D OUTSIDE-the-jar neck-wrapped twine + shoulder-draped cord + perspective-locked "2027 MEMORIES" tag!
    drawHangingTag(ctx, cam, renderBack = false) {
      const xform = (x, y, z) => this.jarToWorld(x, y, z);
      const neckR = 0.552;
      const neckY = 2.09;
      const neckAngle = 2.16; // front-left glass wall facing viewer cleanly (clear of the cat on right!)
      const lift = Math.max(0, Math.min(0.62, this.tagLift || 0));
      const swing = Math.max(-0.58, Math.min(0.58, this.tagAngle || 0));
      const twist = Math.max(-0.55, Math.min(0.55, this.tagTwist || 0));

      // 1. Full 360° neck twine wrapped tightly around OUTSIDE of glass neck
      const twineAng = this.getAnalyticalAngles(cam, this.jarPosX, this.jarPosY, this.jarTilt, neckY, neckR);
      const neckArc = renderBack
        ? this.sampleRingArc(cam, xform, neckY, neckR, twineAng.thetaLeft, twineAng.thetaRight + Math.PI * 2, 28)
        : this.sampleRingArc(cam, xform, neckY, neckR, twineAng.thetaRight, twineAng.thetaLeft, 28);
      ctx.save();
      ctx.strokeStyle = PAL.twine;
      ctx.globalAlpha = renderBack ? 0.58 : 1.0;
      ctx.lineWidth = renderBack ? 1.65 : 2.1;
      ctx.lineCap = "round";
      this.tracePts(ctx, neckArc, false);
      ctx.stroke();
      ctx.restore();

      // 2. Compute true 3D tag frame strictly OUTSIDE the curved glass shoulder & wall (r >= 0.945!)
      const tagYaw = neckAngle + swing * 0.34;
      const radDir = [Math.cos(tagYaw), 0, Math.sin(tagYaw)];
      const tanDir = [-Math.sin(tagYaw), 0, Math.cos(tagYaw)];
      const knotLocal = [Math.cos(neckAngle) * (neckR + 0.008), neckY, Math.sin(neckAngle) * (neckR + 0.008)];
      const knotWorld = xform(...knotLocal);

      // Physical outward clearance off the outer glass wall (0.895 body + 0.055 clearance + centrifugal lift!)
      const liftR = Math.sin(lift) * 0.36;
      const liftY = (1 - Math.cos(lift)) * 0.16;
      const eyeletR = 0.952 + liftR;
      const eyeletY = 1.46 + liftY;
      const eyeletLocal = [radDir[0] * eyeletR, eyeletY, radDir[2] * eyeletR];

      // Card local orientation vectors: tangent to outside glass + gentle outward tilt + swing lean!
      const outTilt = 0.055 + lift * 0.95;
      const sideLean = swing * 0.48;
      const cDown = norm3([
        radDir[0] * Math.sin(outTilt) + tanDir[0] * Math.sin(sideLean),
        -Math.cos(outTilt) * Math.cos(sideLean),
        radDir[2] * Math.sin(outTilt) + tanDir[2] * Math.sin(sideLean),
      ]);
      const twistC = Math.cos(twist * 0.65), twistS = Math.sin(twist * 0.65);
      const baseRight = norm3(cross3(radDir, cDown));
      const baseNorm = norm3(cross3(cDown, baseRight));
      const cRight = norm3([
        baseRight[0] * twistC + baseNorm[0] * twistS,
        baseRight[1] * twistC + baseNorm[1] * twistS,
        baseRight[2] * twistC + baseNorm[2] * twistS,
      ]);
      const cNorm = norm3(cross3(cDown, cRight));

      const halfW = 0.195;
      const cardH = 0.50;
      const eyeletOff = 0.072; // eyelet sits slightly below top peak
      const tagPt = (u, v) => [
        eyeletLocal[0] + cRight[0] * u + cDown[0] * (v - eyeletOff),
        eyeletLocal[1] + cRight[1] * u + cDown[1] * (v - eyeletOff),
        eyeletLocal[2] + cRight[2] * u + cDown[2] * (v - eyeletOff),
      ];
      const tagCenterLocal = tagPt(0, cardH * 0.52);
      const tagCenterWorld = xform(...tagCenterLocal);
      const jarAxisWorld = xform(0, tagCenterLocal[1], 0);
      const tagZ = this.project(tagCenterWorld, cam).z;
      const jarZ = this.project(jarAxisWorld, cam).z;
      const tagIsBehind = tagZ > jarZ;

      // 3. Draw knot bead & shoulder-draped twine cord strictly hugging the OUTSIDE of the glass curve!
      const knotZ = this.project(knotWorld, cam).z;
      const jarNeckZ = this.project(xform(0, neckY, 0), cam).z;
      const cordWaypoints = [
        knotLocal,
        [Math.cos(neckAngle * 0.6 + tagYaw * 0.4) * (0.635 + liftR * 0.12), 1.93, Math.sin(neckAngle * 0.6 + tagYaw * 0.4) * (0.635 + liftR * 0.12)],
        [Math.cos(neckAngle * 0.3 + tagYaw * 0.7) * (0.815 + liftR * 0.28), 1.75, Math.sin(neckAngle * 0.3 + tagYaw * 0.7) * (0.815 + liftR * 0.28)],
        [radDir[0] * (0.928 + liftR * 0.58), 1.59 + liftY * 0.5, radDir[2] * (0.928 + liftR * 0.58)],
        tagPt(0, eyeletOff),
      ];
      // Render twine segments on their matching depth side (outside front vs outside back!)
      ctx.save();
      ctx.strokeStyle = PAL.twine;
      ctx.lineWidth = renderBack ? 1.5 : 1.9;
      ctx.lineCap = "round";
      ctx.globalAlpha = renderBack ? 0.62 : 1.0;
      for (let i = 0; i < cordWaypoints.length - 1; i++) {
        const aW = xform(...cordWaypoints[i]);
        const bW = xform(...cordWaypoints[i + 1]);
        const midZ = this.project([(aW[0] + bW[0]) * 0.5, (aW[1] + bW[1]) * 0.5, (aW[2] + bW[2]) * 0.5], cam).z;
        const axisZ = this.project(xform(0, (cordWaypoints[i][1] + cordWaypoints[i + 1][1]) * 0.5, 0), cam).z;
        if ((midZ > axisZ) !== renderBack) continue;
        const aP = this.project(aW, cam), bP = this.project(bW, cam);
        ctx.beginPath(); ctx.moveTo(aP.x, aP.y); ctx.lineTo(bP.x, bP.y); ctx.stroke();
      }
      ctx.restore();

      if ((knotZ > jarNeckZ) === renderBack) {
        const knotP = this.project(knotWorld, cam);
        ctx.save();
        ctx.globalAlpha = renderBack ? 0.65 : 1.0;
        ctx.fillStyle = PAL.twine;
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 1.05;
        ctx.beginPath(); ctx.arc(knotP.x, knotP.y, 2.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }

      // Draw tag card strictly on its matching depth side (far-outside behind glass vs near-outside in front!)
      if (tagIsBehind !== renderBack) return;

      // Exact chamfered archival tag corners projected in true 3D!
      const shapeUV = [
        [-halfW, 0.095],
        [-halfW * 0.52, 0.0],
        [halfW * 0.52, 0.0],
        [halfW, 0.095],
        [halfW, cardH - 0.032],
        [halfW * 0.84, cardH],
        [-halfW * 0.84, cardH],
        [-halfW, cardH - 0.032],
      ];
      const tagPoly = shapeUV.map(([u, v]) => this.project(xform(...tagPt(u, v)), cam));

      // World-space facing test so "2027 MEMORIES" only appears on the real outer front face!
      const ctJ = Math.cos(this.jarTilt), stJ = Math.sin(this.jarTilt);
      const normW = norm3([cNorm[0] * ctJ - cNorm[1] * stJ, cNorm[0] * stJ + cNorm[1] * ctJ, cNorm[2]]);
      const toCam = norm3(sub3(cam.pos, tagCenterWorld));
      const facing = dot3(normW, toCam);
      const isFrontFace = facing >= 0;

      ctx.save();
      if (renderBack) ctx.globalAlpha = 0.72;

      // Subtle cast shadow onto the OUTER glass wall directly beneath/behind the tag!
      if (!renderBack) {
        const shOffset = 0.052 + liftR * 0.65;
        const shPoly = shapeUV.map(([u, v]) => {
          const p = tagPt(u + 0.012, v + 0.018);
          return this.project(xform(p[0] - radDir[0] * shOffset, p[1], p[2] - radDir[2] * shOffset), cam);
        });
        this.drawPoly(ctx, shPoly, `rgba(38, 48, 52, ${(0.18 - lift * 0.12).toFixed(3)})`, null);
      }

      // Soft thickness bevel edge on card rim (gives unmistakable solid cardstock 3D feel!)
      const edgeBack = shapeUV.map(([u, v]) => {
        const p = tagPt(u, v);
        return this.project(xform(p[0] - cNorm[0] * 0.014, p[1] - cNorm[1] * 0.014, p[2] - cNorm[2] * 0.014), cam);
      });
      this.drawPoly(ctx, edgeBack, "#cfc6b8", "rgba(38,42,44,0.45)");

      // Crisp archival cream card tag
      this.tracePts(ctx, tagPoly, true);
      ctx.fillStyle = isFrontFace ? PAL.tagBg : "#eae2d4";
      ctx.fill();
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = renderBack ? 1.35 : 1.75;
      ctx.lineJoin = "round";
      ctx.stroke();

      // Eyelet ring punched cleanly through the top of the tag
      const eyeP = this.project(xform(...tagPt(0, eyeletOff)), cam);
      ctx.fillStyle = PAL.ink;
      ctx.beginPath(); ctx.arc(eyeP.x, eyeP.y, Math.max(1.5, 2.3), 0, Math.PI * 2); ctx.fill();

      // True 3D affine perspective-mapped text locked onto the tag plane!
      if (isFrontFace && facing > 0.16) {
        const pO = this.project(xform(...tagPt(0, cardH * 0.56)), cam);
        const pU = this.project(xform(...tagPt(0.10, cardH * 0.56)), cam);
        const pV = this.project(xform(...tagPt(0, cardH * 0.56 + 0.10)), cam);
        const scaleUnit = 1 / 0.10;
        const ux = (pU.x - pO.x) * scaleUnit, uy = (pU.y - pO.y) * scaleUnit;
        const vx = (pV.x - pO.x) * scaleUnit, vy = (pV.y - pO.y) * scaleUnit;
        const det = Math.abs(ux * vy - uy * vx);
        if (det > 12) {
          ctx.save();
          // Use local unit scale (~0.01 jar units per text px) so typography matches exact card size!
          const pxU = 0.0094;
          ctx.transform(ux * pxU, uy * pxU, vx * pxU, vy * pxU, pO.x, pO.y);
          const rawTag = (this.tagText || "2027 MEMORIES").trim();
          const words = rawTag.split(/\s+/).filter(Boolean);
          let line1 = rawTag, line2 = "";
          if (words.length >= 2) {
            line1 = words[0];
            line2 = words.slice(1).join(" ");
          } else if (rawTag.length > 10) {
            line1 = rawTag.slice(0, Math.ceil(rawTag.length / 2));
            line2 = rawTag.slice(Math.ceil(rawTag.length / 2));
          }
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          if (line2) {
            const s1 = line1.length <= 5 ? 13.5 : Math.max(7.2, 13.5 * (5.2 / line1.length));
            const s2 = line2.length <= 9 ? 5.8 : Math.max(4.4, 5.8 * (9 / line2.length));
            ctx.fillStyle = PAL.ink;
            ctx.font = `italic 500 ${s1.toFixed(1)}px "Newsreader", Georgia, serif`;
            ctx.fillText(line1, 0, -5.6);
            ctx.fillStyle = PAL.accent;
            ctx.font = `600 ${s2.toFixed(1)}px "Inter", sans-serif`;
            ctx.fillText(line2.toUpperCase(), 0, 8.0);
          } else {
            const s1 = line1.length <= 5 ? 13.0 : Math.max(6.4, 13.0 * (5 / line1.length));
            ctx.fillStyle = PAL.ink;
            ctx.font = `italic 500 ${s1.toFixed(1)}px "Newsreader", Georgia, serif`;
            ctx.fillText(line1, 0, 1.0);
          }
          ctx.restore();
        }
      }

      ctx.restore();
    }

    // ---------------- Sculpted 3D Porcelain Apothecary Lid (zero overlapping circles!) ----------------
    drawLid(ctx, cam, sun) {
      const open = Math.max(0, Math.min(1.15, this.lidOpen));
      const offX = open * 0.46;
      const offY = open * 0.82 + this.lidRattleY;
      const tilt = open * 0.23 + this.lidRattleTilt;
      const ct = Math.cos(tilt), st = Math.sin(tilt);

      const xform = (lx, ly, lz) => this.jarToWorld(offX + lx * ct - ly * st, 2.38 + offY + lx * st + ly * ct, lz);
      const sunShift = dot3(sun, cam.right) * 0.24;
      const strokeW = this.isLidHovered ? 2.1 : 1.78;
      const pitchVis = Math.max(0, Math.min(1, (this.camPitch - 0.18) / 0.44));

      // Helper to project rings into a silky 3D convex hull (flawless from Front, Iso, Top & tilted!)
      const buildHull = (rings, steps = 44) => {
        const pts = [];
        for (const [y, r] of rings) {
          for (let i = 0; i < steps; i++) {
            const a = (i / steps) * Math.PI * 2;
            pts.push(this.project(xform(Math.cos(a) * r, y, Math.sin(a) * r), cam));
          }
        }
        return convexHull2D(pts);
      };

      // Subtle neck contact shadow directly beneath closed lid
      if (open < 0.72) {
        const neckSh = this.sampleRingArc(cam, (x, y, z) => this.jarToWorld(x, y, z), 2.36, 0.57, 0, Math.PI * 2, 40);
        ctx.save();
        ctx.globalAlpha = (1 - open / 0.72) * 0.24;
        this.drawPoly(ctx, neckSh, PAL.ink, null);
        ctx.restore();
      }

      // 1. Unified sculpted outer lid body: overhanging rim skirt + smooth curved 3D porcelain dome
      const domeCurve = sampleCubicBezier([0.115, 0.642], [0.22, 0.625], [0.285, 0.43], [0.305, 0.21], 10);
      const bodyRings = [
        [0.00, 0.615],
        [0.025, 0.642],
        [0.105, 0.645],
        ...domeCurve.slice(1).map((p) => [p.y, p.r]),
      ];
      const bodyHull = buildHull(bodyRings, 48);
      const bb = this.getBounds(bodyHull);

      const domeCenter = this.project(xform(0, 0.22, 0), cam);
      const skirtBandTop = this.sampleRingArc(cam, xform, 0.112, 0.644, 0, Math.PI * 2, 52);
      const rimAng = this.getAnalyticalAngles(
        cam,
        this.jarPosX + offX * Math.cos(this.jarTilt) - (2.38 + offY) * Math.sin(this.jarTilt),
        this.jarPosY + offX * Math.sin(this.jarTilt) + (2.38 + offY) * Math.cos(this.jarTilt),
        this.jarTilt + tilt,
        0.112,
        0.644
      );
      const frontRimEdge = this.sampleRingArc(cam, xform, 0.108, 0.644, rimAng.thetaRight, rimAng.thetaLeft, 36);

      ctx.save();
      this.tracePts(ctx, bodyHull, true);

      // Base cylindrical porcelain shading across the whole sculpted dome+rim
      const baseGrad = ctx.createLinearGradient(bb.minX, 0, bb.maxX, 0);
      baseGrad.addColorStop(0.0, "#bdb3a5");
      baseGrad.addColorStop(Math.max(0.14, 0.27 + sunShift * 0.22), "#f8f4ed");
      baseGrad.addColorStop(0.56, "#e6dfd4");
      baseGrad.addColorStop(0.84, "#c5bbb0");
      baseGrad.addColorStop(1.0, "#a79d90");
      ctx.fillStyle = baseGrad;
      ctx.fill();

      // Clip interior 3D porcelain shading passes cleanly inside the outer silhouette!
      ctx.save();
      ctx.clip();

      // Smooth 3D spherical dome bloom centered on the upper sun-facing shoulder
      const dg = ctx.createRadialGradient(
        domeCenter.x - bb.w * 0.18 + sunShift * bb.w * 0.20,
        domeCenter.y - bb.h * 0.18,
        bb.w * 0.04,
        domeCenter.x,
        domeCenter.y + bb.h * 0.06,
        bb.w * 0.64
      );
      dg.addColorStop(0.0, "rgba(255, 255, 252, 0.90)");
      dg.addColorStop(0.42, "rgba(248, 243, 234, 0.42)");
      dg.addColorStop(0.78, "rgba(182, 172, 158, 0.20)");
      dg.addColorStop(1.0, "rgba(130, 120, 108, 0.34)");
      ctx.fillStyle = dg;
      ctx.fillRect(bb.minX, bb.minY, bb.w, bb.h);

      // Subtle shaded underside lip along lower rim skirt (gives real rounded 3D overhang thickness!)
      const lowerLipGrad = ctx.createLinearGradient(0, bb.maxY - bb.h * 0.36, 0, bb.maxY);
      lowerLipGrad.addColorStop(0, "rgba(88, 82, 74, 0)");
      lowerLipGrad.addColorStop(0.55, "rgba(116, 108, 98, 0.12)");
      lowerLipGrad.addColorStop(1, "rgba(72, 66, 60, 0.26)");
      ctx.fillStyle = lowerLipGrad;
      ctx.fillRect(bb.minX, bb.maxY - bb.h * 0.36, bb.w, bb.h * 0.38);

      // Silky curved ceramic highlight band running smoothly along the shoulder bevel
      ctx.strokeStyle = "rgba(255, 255, 255, 0.68)";
      ctx.lineWidth = 2.6;
      this.tracePts(ctx, frontRimEdge, false);
      ctx.stroke();

      // Delicate turned-rim crease line (soft & muted — NOT a harsh black cut across the lid!)
      ctx.strokeStyle = `rgba(74, 68, 62, ${(0.24 + 0.16 * pitchVis).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      if (pitchVis > 0.62) {
        this.tracePts(ctx, skirtBandTop, true);
      } else {
        this.tracePts(ctx, frontRimEdge, false);
      }
      ctx.stroke();

      // Soft recessed shadow pool right on the crown of the dome beneath the pedestal stem
      const stemShadow = this.sampleRingArc(cam, xform, 0.302, 0.225, 0, Math.PI * 2, 32);
      this.drawPoly(ctx, stemShadow, "rgba(56, 50, 44, 0.20)", null);

      ctx.restore();

      // Single silky uninterrupted outer ink contour around rim + dome!
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = strokeW;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      this.tracePts(ctx, bodyHull, true);
      ctx.stroke();
      ctx.restore();

      // 2. Sculpted waisted porcelain pedestal stem (separates knob cleanly above the rim!)
      const stemRings = [
        [0.292, 0.165],
        [0.312, 0.130],
        [0.342, 0.112],
        [0.365, 0.132],
      ];
      const stemHull = buildHull(stemRings, 32);
      const sb = this.getBounds(stemHull);
      ctx.save();
      this.tracePts(ctx, stemHull, true);
      const stGrad = ctx.createLinearGradient(sb.minX, 0, sb.maxX, 0);
      stGrad.addColorStop(0.0, "#ada395");
      stGrad.addColorStop(0.32, "#ece5da");
      stGrad.addColorStop(0.68, "#d4cbc0");
      stGrad.addColorStop(1.0, "#9e9487");
      ctx.fillStyle = stGrad;
      ctx.fill();
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = 1.45;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.restore();

      // 3. Turned oblate 3D porcelain finial knob (never drops over or overlaps the lid rim!)
      const knobRings = [
        [0.356, 0.120],
        [0.376, 0.175],
        [0.415, 0.212],
        [0.455, 0.206],
        [0.490, 0.168],
        [0.514, 0.105],
        [0.522, 0.036],
      ];
      const knobHull = buildHull(knobRings, 36);
      const kb = this.getBounds(knobHull);
      const knobCenter = this.project(xform(0, 0.438, 0), cam);

      ctx.save();
      this.tracePts(ctx, knobHull, true);
      const kg = ctx.createRadialGradient(
        knobCenter.x - kb.w * 0.22 + sunShift * kb.w * 0.16,
        knobCenter.y - kb.h * 0.24,
        kb.w * 0.05,
        knobCenter.x,
        knobCenter.y + kb.h * 0.04,
        kb.w * 0.62
      );
      kg.addColorStop(0.0, "#ffffff");
      kg.addColorStop(0.38, "#f5efe6");
      kg.addColorStop(0.76, "#cfc5b7");
      kg.addColorStop(1.0, "#aaa092");
      ctx.fillStyle = kg;
      ctx.fill();

      ctx.save();
      ctx.clip();
      // Crisp studio softbox highlight arc on sun-facing crown
      ctx.fillStyle = "rgba(255, 255, 255, 0.90)";
      ctx.beginPath();
      ctx.ellipse(
        knobCenter.x - kb.w * 0.18 + sunShift * kb.w * 0.12,
        knobCenter.y - kb.h * 0.20,
        kb.w * 0.17,
        kb.h * 0.11,
        -0.45,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = this.isLidHovered ? 2.0 : 1.65;
      ctx.lineJoin = "round";
      this.tracePts(ctx, knobHull, true);
      ctx.stroke();
      ctx.restore();

      // Exact lid bounding box including sculpted finial knob for strict lid-only hover
      this._lidBounds = {
        minX: Math.min(bb.minX, kb.minX),
        maxX: Math.max(bb.maxX, kb.maxX),
        minY: Math.min(bb.minY, kb.minY),
        maxY: Math.max(bb.maxY, kb.maxY),
      };
    }

    drawBursts(ctx, cam) {
      for (const b of this.bursts) {
        const p = this.project(this.jarToWorld(b.x, b.y, b.z), cam);
        ctx.save();
        ctx.globalAlpha = Math.max(0, b.life);
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, b.r * b.life, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }

    // Subtle seasonal delight resting right on the tray corners (auto-matches real month)
    drawSeasonalTrayProps(ctx, cam) {
      const season = this.season || "winter";
      const sPt = (x, y, z) => this.project([x, y, z], cam);
      ctx.save();
      if (season === "winter") {
        // Even, symmetrical pillowy snowdrifts tucked softly around the tray corners
        const puffs = [
          [-1.58, 0.02, -0.98, 0.12], [-1.42, 0.02, -1.06, 0.085],
          [1.58, 0.02, -1.00, 0.115], [1.44, 0.02, -1.09, 0.08],
          [1.52, 0.02, 1.06, 0.095], [-1.62, 0.02, 1.08, 0.082],
        ];
        for (const [x, y, z, r] of puffs) {
          const p = sPt(x, y, z);
          const pr = Math.max(3.4, r * cam.focal / Math.max(2.2, p.z) * 0.62);
          const g = ctx.createRadialGradient(p.x - pr * 0.22, p.y - pr * 0.24, 0.5, p.x, p.y, pr);
          g.addColorStop(0.0, "rgba(255,255,255,0.98)");
          g.addColorStop(0.68, "rgba(228,240,248,0.88)");
          g.addColorStop(1.0, "rgba(198,218,232,0)");
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.ellipse(p.x, p.y, pr * 1.22, pr * 0.66, 0, 0, Math.PI * 2); ctx.fill();
        }
        // Crisp, symmetrical 6-pointed geometric snowflakes projected evenly on the XZ tray plane
        const drawSnowflake3D = (cx, cz, rad) => {
          const c = sPt(cx, 0.026, cz);
          const bOff = rad * 0.62;
          const bLen = rad * 0.34;
          const bAng = 0.78;
          ctx.save();
          ctx.lineCap = "round";
          // Subtle white halo underneath for crisp visibility against cool slate tray
          for (const [stroke, lw] of [["rgba(255,255,255,0.85)", 2.3], ["rgba(104,150,182,0.80)", 1.05]]) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = lw;
            for (let k = 0; k < 6; k++) {
              const a = (k * Math.PI) / 3 + 0.18;
              const dx = Math.cos(a), dz = Math.sin(a);
              const tip = sPt(cx + dx * rad, 0.026, cz + dz * rad);
              const mid = sPt(cx + dx * bOff, 0.026, cz + dz * bOff);
              const bl = sPt(cx + dx * bOff + Math.cos(a + bAng) * bLen, 0.026, cz + dz * bOff + Math.sin(a + bAng) * bLen);
              const br = sPt(cx + dx * bOff + Math.cos(a - bAng) * bLen, 0.026, cz + dz * bOff + Math.sin(a - bAng) * bLen);
              ctx.beginPath();
              ctx.moveTo(c.x, c.y); ctx.lineTo(tip.x, tip.y);
              ctx.moveTo(mid.x, mid.y); ctx.lineTo(bl.x, bl.y);
              ctx.moveTo(mid.x, mid.y); ctx.lineTo(br.x, br.y);
              ctx.stroke();
            }
          }
          ctx.fillStyle = "#ffffff";
          ctx.beginPath(); ctx.arc(c.x, c.y, 1.35, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        };
        drawSnowflake3D(-1.58, -0.56, 0.105);
        drawSnowflake3D(1.26, -1.16, 0.095);
        drawSnowflake3D(1.66, 0.18, 0.09);
        drawSnowflake3D(-1.18, -1.18, 0.075);
      } else if (season === "spring") {
        // Pale pink cherry blossom & 2 fallen petals
        const p = sPt(-1.54, 0.025, -0.92);
        const r = 5.4;
        ctx.translate(p.x, p.y);
        for (let k = 0; k < 5; k++) {
          const a = (k * Math.PI * 2) / 5 - 0.3;
          ctx.fillStyle = "#f7cdd6";
          ctx.strokeStyle = "rgba(162, 86, 102, 0.35)";
          ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.ellipse(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.56, r * 0.72, r * 0.44, a, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        ctx.fillStyle = "#e2a948";
        ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.save();
        for (const [x, z, rot] of [[1.48, -0.98, 0.5], [1.58, 1.04, -0.4]]) {
          const pp = sPt(x, 0.02, z);
          ctx.fillStyle = "rgba(247, 200, 212, 0.88)";
          ctx.beginPath(); ctx.ellipse(pp.x, pp.y, 4.4, 2.4, rot, 0, Math.PI * 2); ctx.fill();
        }
      } else if (season === "summer") {
        // Warm golden daisy on back-left corner
        const p = sPt(-1.54, 0.025, -0.92);
        const r = 5.8;
        ctx.translate(p.x, p.y);
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI * 2) / 8;
          ctx.fillStyle = "#fffaf0";
          ctx.strokeStyle = "rgba(180, 146, 78, 0.35)";
          ctx.lineWidth = 0.7;
          ctx.beginPath(); ctx.ellipse(Math.cos(a) * r, Math.sin(a) * r * 0.6, r * 0.65, r * 0.32, a, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        ctx.fillStyle = "#f2b83e";
        ctx.beginPath(); ctx.arc(0, 0, 3.0, 0, Math.PI * 2); ctx.fill();
      } else if (season === "rainy") {
        // Two tiny glistening rain puddles with gentle animated concentric ripples on the tray!
        for (const [x, z, rx, ph] of [[-1.54, -0.82, 0.14, 0], [1.42, 0.96, 0.12, 1.7]]) {
          const p = sPt(x, 0.022, z);
          const pr = Math.max(8, rx * cam.focal / Math.max(2.2, p.z));
          ctx.fillStyle = "rgba(154, 192, 214, 0.34)";
          ctx.beginPath(); ctx.ellipse(p.x, p.y, pr * 1.25, pr * 0.58, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "rgba(232, 246, 255, 0.66)";
          ctx.lineWidth = 0.9;
          const rPhase = ((this.catTime * 0.72 + ph) % 1);
          ctx.globalAlpha = Math.max(0, 1 - rPhase);
          ctx.beginPath(); ctx.ellipse(p.x, p.y, pr * rPhase * 1.05, pr * rPhase * 0.48, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha = 1;
        }
      } else if (season === "autumn") {
        // Two warm terracotta & amber autumn leaves on tray
        for (const [x, z, rot, fill] of [[-1.54, -0.92, -0.5, "#cc6b3d"], [1.46, 1.02, 0.8, "#d9923b"]]) {
          const p = sPt(x, 0.025, z);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(rot);
          ctx.fillStyle = fill;
          ctx.strokeStyle = "rgba(82, 38, 18, 0.45)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(-7, 0);
          ctx.quadraticCurveTo(0, -6.5, 8, 0);
          ctx.quadraticCurveTo(0, 5.5, -7, 0);
          ctx.fill(); ctx.stroke();
          ctx.strokeStyle = "rgba(255, 232, 198, 0.45)";
          ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      const cam = this.getCameraBasis();
      const sun = this.getSunDir();

      // Update 360° panoramic backdrop layer when unlocked wallpaper is active
      if (this._panoLoaded) this.renderBackgroundPano();

      // Always clear the entire physical backing buffer (zero stray 1px bottom seams on DPR/fullscreen!)
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.restore();

      const glowR = Math.min(this.W, this.H) * 0.42;
      const glow = ctx.createRadialGradient(this.W * 0.5, this.H * 0.46, 20, this.W * 0.5, this.H * 0.46, glowR);
      if (this._panoLoaded) {
        glow.addColorStop(0, "rgba(255, 255, 252, 0.24)");
        glow.addColorStop(0.7, "rgba(244, 248, 246, 0.08)");
        glow.addColorStop(1, "rgba(244, 248, 246, 0)");
      } else {
        glow.addColorStop(0, PAL.bgGlow);
        glow.addColorStop(0.7, "rgba(232, 241, 237, 0.25)");
        glow.addColorStop(1, "rgba(232, 241, 237, 0)");
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(this.W * 0.5, this.H * 0.46, glowR, 0, Math.PI * 2);
      ctx.fill();

      this.drawTerraceDeck(ctx, cam, sun);
      this.drawJarShadow(ctx, cam, sun);

      // Anchor depth checks to consistent matching heights + hysteresis so shaking/moving the jar NEVER flickers the cat!
      const jarRefZ = this.project([0, 0.35, 0], cam).z;
      const catDepthZ = this.project([this.catPos[0], 0.35, this.catPos[2]], cam).z;
      if (Math.abs(catDepthZ - jarRefZ) > 0.24) {
        this._catBehindJar = catDepthZ > jarRefZ;
      }
      const catSortZ = this._catBehindJar ? Math.max(catDepthZ, jarRefZ + 0.01) : Math.min(catDepthZ, jarRefZ - 0.01);
      const props = [
        { z: this.project([this.ballPos[0], 0.35, this.ballPos[2]], cam).z, fn: () => this.drawSmileyBall(ctx, cam, sun) },
        { z: this.project([1.38, 0.05, 0.62], cam).z, fn: () => this.drawRealisticPencil(ctx, cam, sun) },
        { z: this.project([-1.2, 0.02, 0.92], cam).z, fn: () => this.drawSpareSlips(ctx, cam, sun) },
        { z: this.project([1.56, 0.02, -0.82], cam).z, fn: () => this.drawSeasonalTrayProps(ctx, cam, sun) },
      ];
      if (this.catVisible) {
        props.push({ z: catSortZ, fn: () => this.drawBlackCat(ctx, cam, sun) });
      }
      const jarZ = jarRefZ;

      for (const p of props.filter((x) => x.z > jarZ).sort((a, b) => b.z - a.z)) p.fn();

      // Convex-hull body + smooth shoulder/neck geometry (zero notches, zero pretzels, flawless Top view!)
      const jarGeom = this.computeJarGeometry(cam);

      this.drawJarBack(ctx, cam, jarGeom);
      this.drawHangingTag(ctx, cam, true);
      this.drawSlipsInside(ctx, cam, sun, jarGeom);
      this.drawJarFront(ctx, cam, jarGeom);
      this.drawHangingTag(ctx, cam, false);
      this.drawLid(ctx, cam, sun);
      this.drawBursts(ctx, cam);

      for (const p of props.filter((x) => x.z <= jarZ).sort((a, b) => b.z - a.z)) p.fn();
      this.drawThemeAtmosphere(ctx);
    }

    drawThemeAtmosphere(ctx) {
      const theme = this.bgTheme || "studio";
      if (theme === "studio" || theme === "coastal") return;
      if (this._ambientTheme !== theme || !this._ambientMotes) {
        this._ambientTheme = theme;
        this._ambientMotes = Array.from({ length: 12 }, (_, i) => ({
          x: Math.random(),
          y: Math.random(),
          s: 0.5 + Math.random() * 1.1,
          v: 0.012 + Math.random() * 0.018,
          p: i * 1.7 + Math.random() * 3,
        }));
      }
      const t = this.catTime || 0;
      ctx.save();
      for (const m of this._ambientMotes) {
        const px = ((m.x + Math.sin(t * 0.35 + m.p) * 0.04 + (theme === "blossom" ? t * 0.008 : 0)) % 1 + 1) % 1 * this.W;
        const py = ((m.y + (theme === "greenhouse" || theme === "meadow" ? -t * m.v * 0.35 : t * m.v)) % 1 + 1) % 1 * this.H;
        const alpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.6 + m.p));
        if (theme === "blossom") {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(t * 0.8 + m.p);
          ctx.fillStyle = `rgba(255, 204, 218, ${alpha.toFixed(2)})`;
          ctx.beginPath(); ctx.ellipse(0, 0, 3.6 * m.s, 1.8 * m.s, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else if (theme === "alpine") {
          ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.95).toFixed(2)})`;
          ctx.beginPath(); ctx.arc(px, py, 1.7 * m.s, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = `rgba(255, 240, 186, ${(alpha * 0.85).toFixed(2)})`;
          ctx.beginPath(); ctx.arc(px, py, 1.8 * m.s, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }

    start() {
      const tick = (now) => {
        // Pause expensive 3D rendering while drawer completely covers the canvas (after lid finishes opening)
        if (this.isDrawerOpen && now - (this._drawerOpenAt || 0) > 120) {
          this.lastTime = now;
          this.rafId = requestAnimationFrame(tick);
          return;
        }
        const dt = Math.min(0.032, Math.max(0.001, (now - this.lastTime) / 1000));
        this.lastTime = now;
        this.update(dt);
        this.render();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }
  }

  function renderCatPortrait(canvas, catId) {
    if (!canvas) return;
    const W = canvas.width || 96;
    const H = canvas.height || 96;
    const sc = Object.create(MemoryJarScene.prototype);
    sc.canvas = canvas;
    sc.ctx = canvas.getContext("2d");
    sc.W = W;
    sc.H = H;
    sc.catType = resolveCatVariant(catId).id;
    sc.catVisible = true;
    sc.season = "spring"; // show clear classic breed coat & ears without snow clutter inside tiny picker chip
    sc.catPos = [0, 0, 0];
    sc.catScale = 1.24;
    sc.catTime = 0.4;
    sc.catHopY = 0;
    sc.catHopVel = 0;
    sc.catBodyRock = 0;
    sc.catSquash = 0;
    sc.catWaveBlend = 0;
    sc.catWavePhase = 0;
    sc.catHappyTimer = 0;
    sc.catGreetTimer = 0;
    sc.catTailAngle = 0;
    sc.catParticles = [];
    sc.catBlink = 0;
    sc.catEarTwitch = 0;
    sc.catLookX = 0;
    sc.catLookY = 0;
    const yaw = -0.18, pitch = 0.16, dist = 3.55, ty = 0.72, focal = Math.min(W, H) * 1.66;
    const pos = [Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist];
    const target = [0, ty, 0];
    const fwd = norm3(sub3(target, pos));
    const right = norm3(cross3(fwd, [0, 1, 0]));
    const up = cross3(right, fwd);
    const cam = { pos, forward: fwd, right, up, focal, cx: W * 0.5, cy: H * 0.57 };
    const sun = norm3([0.65, 0.85, 0.45]);
    sc.ctx.setTransform(1, 0, 0, 1, 0, 0);
    sc.ctx.clearRect(0, 0, W, H);
    sc.drawBlackCat(sc.ctx, cam, sun);
  }

  window.MemoryJar = window.MemoryJar || {};
  window.MemoryJar.MemoryJarScene = MemoryJarScene;
  window.MemoryJar.NOTE_KEYS = NOTE_KEYS;
  window.MemoryJar.NOTE_PALETTE = NOTE_PALETTE;
  window.MemoryJar.CAT_VARIANTS = CAT_VARIANT_LIST;
  window.MemoryJar.BG_VARIANTS = BG_VARIANTS;
  window.MemoryJar.isNightTime = isNightTime;
  window.MemoryJar.renderCatPortrait = renderCatPortrait;
})();
