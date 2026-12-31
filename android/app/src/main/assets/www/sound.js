// Delicate synthesized Web Audio feedback (zero external assets)

(function () {
class GentleSoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.catAudio = typeof Audio !== "undefined" ? new Audio("cat-meow.mp3") : null;
    if (this.catAudio) {
      this.catAudio.preload = "auto";
      this.catAudio.volume = 0.72;
    }
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    if (!this.enabled && this.catAudio) {
      try {
        this.catAudio.pause();
        this.catAudio.currentTime = 0;
      } catch {}
    }
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  // Soft filtered noise burst imitating folded cotton paper
  playPaperRustle(duration = 0.16, gainLevel = 0.045) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < sampleCount; i++) {
      const env = Math.sin((i / sampleCount) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1400, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2400, ctx.currentTime + duration);
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainLevel, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  // Soft hollow glass tap when jar lid opens or closes
  playGlassClink(pitch = 640, volume = 0.032) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.96, now + 0.24);

    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(pitch * 2.02, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    const gain2 = ctx.createGain();
    gain2.gain.setValueAtTime(volume * 0.25, now);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(gain);
    osc2.connect(gain2);
    gain.connect(ctx.destination);
    gain2.connect(ctx.destination);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.3);
    osc2.stop(now + 0.18);
  }

  // Gentle soft landing chime inside the jar
  playDropSettle() {
    this.playPaperRustle(0.22, 0.055);
    setTimeout(() => this.playGlassClink(760, 0.028), 110);
    setTimeout(() => this.playGlassClink(980, 0.015), 220);
  }

  playLidOpen() {
    this.playGlassClink(520, 0.026);
  }

  playLidClose() {
    this.playGlassClink(410, 0.028);
  }

  playShake() {
    this.playPaperRustle(0.26, 0.05);
    setTimeout(() => this.playPaperRustle(0.18, 0.035), 95);
    setTimeout(() => this.playGlassClink(820, 0.012), 140);
  }

  // Real uploaded cat meow recording (with clean mute & rapid-click support)
  playCatMeow() {
    if (!this.enabled) return;
    if (this.catAudio) {
      try {
        this.catAudio.currentTime = 0;
        const p = this.catAudio.play();
        if (p && typeof p.catch === "function") {
          p.catch((err) => {
            if (err && err.name !== "AbortError" && err.name !== "NotAllowedError") {
              this.playCatMeowSynth();
            }
          });
        }
        return;
      } catch {
        // Fall through to synthesized fallback
      }
    }
    this.playCatMeowSynth();
  }

  // Fallback synthesized cat meow (used only if audio file cannot play)
  playCatMeowSynth() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.56;

    // Vocal cord source (sawtooth + softer triangle for cozy warmth)
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(455, now);
    osc.frequency.exponentialRampToValueAtTime(705, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.30);
    osc.frequency.exponentialRampToValueAtTime(420, now + dur);

    const oscSub = ctx.createOscillator();
    oscSub.type = "triangle";
    oscSub.frequency.setValueAtTime(455, now);
    oscSub.frequency.exponentialRampToValueAtTime(705, now + 0.14);
    oscSub.frequency.exponentialRampToValueAtTime(640, now + 0.30);
    oscSub.frequency.exponentialRampToValueAtTime(420, now + dur);

    // Subtle organic vibrato
    const vibrato = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vibrato.type = "sine";
    vibrato.frequency.setValueAtTime(5.6, now);
    vibGain.gain.setValueAtTime(10, now);
    vibrato.connect(vibGain);
    vibGain.connect(osc.frequency);
    vibGain.connect(oscSub.frequency);

    const voiceMix = ctx.createGain();
    voiceMix.gain.setValueAtTime(0.55, now);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.45, now);
    osc.connect(voiceMix);
    oscSub.connect(subGain);
    subGain.connect(voiceMix);

    // Vowel formant shaping: "m-ee-aa-oo-w"
    const f1 = ctx.createBiquadFilter();
    f1.type = "bandpass";
    f1.Q.setValueAtTime(2.6, now);
    f1.frequency.setValueAtTime(620, now);
    f1.frequency.exponentialRampToValueAtTime(1180, now + 0.15);
    f1.frequency.exponentialRampToValueAtTime(980, now + 0.32);
    f1.frequency.exponentialRampToValueAtTime(540, now + dur);

    const f2 = ctx.createBiquadFilter();
    f2.type = "bandpass";
    f2.Q.setValueAtTime(4.2, now);
    f2.frequency.setValueAtTime(1650, now);
    f2.frequency.exponentialRampToValueAtTime(2350, now + 0.16);
    f2.frequency.exponentialRampToValueAtTime(1180, now + dur);

    const f1Gain = ctx.createGain();
    f1Gain.gain.setValueAtTime(0.95, now);
    const f2Gain = ctx.createGain();
    f2Gain.gain.setValueAtTime(0.32, now);

    // Gentle low-pass softener so it sounds cute & natural, never harsh/buzzy
    const softener = ctx.createBiquadFilter();
    softener.type = "lowpass";
    softener.frequency.setValueAtTime(2600, now);

    // Delicate breathy airpuff on top for realistic vocal onset
    const noiseLen = Math.floor(ctx.sampleRate * 0.42);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const nData = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      nData[i] = (Math.random() * 2 - 1) * Math.sin((i / noiseLen) * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.setValueAtTime(1900, now);
    noiseFilter.frequency.exponentialRampToValueAtTime(1200, now + 0.40);
    noiseFilter.Q.setValueAtTime(1.8, now);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.014, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    // Smooth meow amplitude envelope
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.16, now + 0.06);
    master.gain.linearRampToValueAtTime(0.145, now + 0.24);
    master.gain.exponentialRampToValueAtTime(0.055, now + 0.44);
    master.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    voiceMix.connect(f1);
    voiceMix.connect(f2);
    f1.connect(f1Gain);
    f2.connect(f2Gain);
    f1Gain.connect(softener);
    f2Gain.connect(softener);
    softener.connect(master);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(ctx.destination);

    master.connect(ctx.destination);

    osc.start(now);
    oscSub.start(now);
    vibrato.start(now);
    noise.start(now);

    osc.stop(now + dur + 0.04);
    oscSub.stop(now + dur + 0.04);
    vibrato.stop(now + dur + 0.04);
  }

  playCatChirp() {
    this.playCatMeow();
  }
}

window.MemoryJar = window.MemoryJar || {};
window.MemoryJar.sound = new GentleSoundEngine();
})();
