import { sampleAmbientMix } from "./engineMath";

/**
 * Procedural 3-bed cinematic Web Audio synthesizer inspired by Course of Empire's
 * crossfading soundscape (Gateway Vault hum, Rain/City resonance, Ghost Breach tension).
 * Zero external MP3/M4A files required.
 */
export class GhostAmbientAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private vaultGain: GainNode | null = null;
  private cityGain: GainNode | null = null;
  private breachGain: GainNode | null = null;
  private enabled = true;
  private started = false;

  public start(): void {
    if (this.started || typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.enabled ? 0.22 : 0;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Bed 1: Gateway Vault warm architectural harmonic drone (D2 + A2)
      const vaultGain = ctx.createGain();
      vaultGain.gain.value = 0.6;
      const vaultFilter = ctx.createBiquadFilter();
      vaultFilter.type = "lowpass";
      vaultFilter.frequency.value = 260;
      vaultFilter.connect(vaultGain).connect(master);

      for (const freq of [73.42, 110.0, 146.83]) {
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = 0.18;
        osc.connect(g).connect(vaultFilter);
        osc.start();
      }
      this.vaultGain = vaultGain;

      // Bed 2: Neon City wet rain & glass harmonic shimmer (filtered noise + fifth pad)
      const cityGain = ctx.createGain();
      cityGain.gain.value = 0;
      const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < output.length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        output[i] = (b0 + b1 + b2) * 0.6;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      noiseSrc.loop = true;

      const cityFilter = ctx.createBiquadFilter();
      cityFilter.type = "bandpass";
      cityFilter.frequency.value = 680;
      cityFilter.Q.value = 0.7;
      noiseSrc.connect(cityFilter).connect(cityGain).connect(master);
      noiseSrc.start();

      const cityPad = ctx.createOscillator();
      cityPad.type = "sine";
      cityPad.frequency.value = 164.81; // E3
      const padGain = ctx.createGain();
      padGain.gain.value = 0.1;
      cityPad.connect(padGain).connect(cityGain);
      cityPad.start();
      this.cityGain = cityGain;

      // Bed 3: Ghost Breach sub-bass tension (low C# + dissonant minor second overtone)
      const breachGain = ctx.createGain();
      breachGain.gain.value = 0;
      const breachFilter = ctx.createBiquadFilter();
      breachFilter.type = "lowpass";
      breachFilter.frequency.value = 190;
      breachFilter.connect(breachGain).connect(master);

      for (const freq of [55.0, 58.27, 116.54]) {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = 0.09;
        osc.connect(g).connect(breachFilter);
        osc.start();
      }
      this.breachGain = breachGain;

      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      this.started = true;
    } catch {
      // Audio unavailable in headless or restricted context; fail silently
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled && !this.started) {
      this.start();
    }
    if (this.ctx && this.masterGain) {
      if (enabled && this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {});
      }
      this.masterGain.gain.setTargetAtTime(enabled ? 0.22 : 0, this.ctx.currentTime, 0.25);
    }
  }

  public updateProgress(progress: number): void {
    if (!this.ctx || !this.vaultGain || !this.cityGain || !this.breachGain) return;
    const mix = sampleAmbientMix(progress);
    const now = this.ctx.currentTime;
    this.vaultGain.gain.setTargetAtTime(mix.vault * 0.75, now, 0.25);
    this.cityGain.gain.setTargetAtTime(mix.city * 0.65, now, 0.25);
    this.breachGain.gain.setTargetAtTime(mix.breach * 0.6, now, 0.25);
  }

  public triggerPulseChime(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(528, now + 0.55);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.9);
      osc.connect(gain).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.95);
    } catch {
      // Ignore transient audio scheduling error
    }
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.started = false;
    }
  }
}
