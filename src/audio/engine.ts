// Procedural engine, wind and tyre audio. Nothing is downloaded: the engine is
// two detuned oscillators through a low-pass filter, wind and tyres are shaped
// noise. Browsers require a gesture before audio starts, so the game calls
// start() from the first click/tap.
export class EngineAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private tyreGain: GainNode | null = null;
  private started = false;
  private noiseBuffer: AudioBuffer | null = null;
  private hornGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;

  get isStarted(): boolean {
    return this.started;
  }

  async start(): Promise<void> {
    if (this.started) return;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    this.ctx = ctx;
    await ctx.resume();

    const master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    this.master = master;

    // noise buffer for wind and tyres
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 3;
    this.filter = filter;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    filter.connect(engineGain);
    engineGain.connect(master);
    this.engineGain = engineGain;

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 40;
    const oscB = ctx.createOscillator();
    oscB.type = 'square';
    oscB.frequency.value = 80;
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = 20;

    const oscBGain = ctx.createGain();
    oscBGain.gain.value = 0.35;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.6;

    oscA.connect(filter);
    oscB.connect(oscBGain).connect(filter);
    subOsc.connect(subGain).connect(filter);
    oscA.start();
    oscB.start();
    subOsc.start();
    this.oscA = oscA;
    this.oscB = oscB;
    this.subOsc = subOsc;

    // wind
    const wind = ctx.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    wind.connect(windFilter).connect(windGain).connect(master);
    wind.start();
    this.windGain = windGain;
    this.windFilter = windFilter;

    // tyres
    const tyre = ctx.createBufferSource();
    tyre.buffer = buffer;
    tyre.loop = true;
    const tyreFilter = ctx.createBiquadFilter();
    tyreFilter.type = 'bandpass';
    tyreFilter.frequency.value = 1800;
    tyreFilter.Q.value = 1.2;
    const tyreGain = ctx.createGain();
    tyreGain.gain.value = 0;
    tyre.connect(tyreFilter).connect(tyreGain).connect(master);
    tyre.start();
    this.tyreGain = tyreGain;

    this.started = true;
  }

  update(rpm: number, throttle: number, speedKmh: number, slip: number, gear: number): void {
    if (!this.ctx || !this.started) return;
    const t = this.ctx.currentTime;
    const revFreq = (rpm / 60) * 2.0;
    const load = 0.35 + throttle * 0.65;
    if (this.oscA) this.oscA.frequency.setTargetAtTime(revFreq, t, 0.04);
    if (this.oscB) this.oscB.frequency.setTargetAtTime(revFreq * 2.01, t, 0.04);
    if (this.subOsc) this.subOsc.frequency.setTargetAtTime(revFreq * 0.5, t, 0.05);
    if (this.filter) this.filter.frequency.setTargetAtTime(380 + rpm * 0.35 + throttle * 500, t, 0.05);
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(0.1 + load * 0.16 + Math.min(0.08, gear * 0.012), t, 0.08);
    if (this.windGain) this.windGain.gain.setTargetAtTime(Math.min(0.16, speedKmh * 0.0016), t, 0.15);
    if (this.windFilter) this.windFilter.frequency.setTargetAtTime(500 + speedKmh * 9, t, 0.2);
    if (this.tyreGain) this.tyreGain.gain.setTargetAtTime(Math.min(0.22, slip * 0.22), t, 0.06);
  }

  /** the horn: two detuned square waves through a band-pass, on while held */
  setHorn(on: boolean): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    if (!this.hornGain) {
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 620;
      band.Q.value = 1.1;
      const a = this.ctx.createOscillator();
      a.type = 'square';
      a.frequency.value = 415;
      const b = this.ctx.createOscillator();
      b.type = 'square';
      b.frequency.value = 523;
      const mix = this.ctx.createGain();
      mix.gain.value = 0.5;
      a.connect(mix);
      b.connect(mix);
      mix.connect(band).connect(gain).connect(this.master);
      a.start();
      b.start();
      this.hornGain = gain;
    }
    this.hornGain.gain.setTargetAtTime(on ? 0.12 : 0, t, 0.02);
  }

  /** a footstep: a short filtered noise burst, one per stride */
  footstep(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900 + Math.random() * 400;
    band.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.05, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    src.connect(band).connect(gain).connect(this.master);
    src.start(t, Math.random() * 1.5, 0.14);
  }

  /** the indicator: a dry tick, called once per flash */
  indicatorTick(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const band = this.ctx.createBiquadFilter();
    band.type = 'highpass';
    band.frequency.value = 2400;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.05, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    src.connect(band).connect(gain).connect(this.master);
    src.start(t, Math.random(), 0.04);
  }

  /** the city bed: a low traffic hum that never stops */
  startAmbience(): void {
    if (!this.ctx || !this.master || this.ambienceGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const low = this.ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 260;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;
    src.connect(low).connect(gain).connect(this.master);
    src.start();
    this.ambienceGain = gain;
  }

  /** a car door: a low thud with a metallic click on top */
  doorThud(): void {
    if (!this.ctx || !this.master || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const low = this.ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    src.connect(low).connect(gain).connect(this.master);
    src.start(t, Math.random(), 0.3);
    const click = this.ctx.createOscillator();
    click.type = 'square';
    click.frequency.value = 1800;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.05, t + 0.09);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    click.connect(cg).connect(this.master);
    click.start(t + 0.09);
    click.stop(t + 0.16);
  }

  /** the starter: a short whirr, then the engine catches */
  ignition(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.linearRampToValueAtTime(280, t + 0.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.65);
  }

  /** a horn two streets away: quieter, higher, and gone in half a second */
  distantHorn(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const base = 320 + Math.random() * 260;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = base;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = base * 1.4;
    band.Q.value = 2.2;
    const g = this.ctx.createGain();
    const peak = 0.012 + Math.random() * 0.02;
    const dur = 0.18 + Math.random() * 0.35;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(band).connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  setMuted(muted: boolean): void {
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.05);
  }
}
