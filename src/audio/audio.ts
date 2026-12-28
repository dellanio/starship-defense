import type { SimEvent } from '../sim/sim.ts';
import { createSeededRandom } from '../utils/random.ts';

interface ToneOptions {
  type?: OscillatorType; from: number; to?: number; duration: number; gain: number;
  attack?: number; delay?: number; filter?: number; bus?: GainNode;
}
interface NoiseOptions {
  duration: number; gain: number; from: number; to?: number; q?: number;
  type?: BiquadFilterType; delay?: number; attack?: number; bus?: GainNode;
}

/** Real recordings (public domain, see public/sfx/CREDITS.md). Anything that fails to load falls back to the synthesized sound. */
const SAMPLES = {
  mg: 'mg.ogg', m1919: 'm1919.ogg', hmg: 'hmg.ogg', biggun: 'biggun.ogg', abrams: 'abrams.ogg',
  howitzer: 'howitzer.ogg', tank: 'tank.ogg', boom: 'boom.ogg', blast: 'blast.ogg',
} as const;
type SampleName = keyof typeof SAMPLES;
/** `lowpass`: cut the highs above this frequency (Hz). */
interface SampleOptions { gain: number; rate?: number; offset?: number; length?: number; delay?: number; lowpass?: number }

const midi = (note: number) => 440 * 2 ** ((note - 69) / 12);
// D minor progression: Dm, Bb, F, C.
const CHORDS = [[50, 57, 62, 65], [46, 53, 58, 62], [41, 53, 57, 60], [48, 55, 60, 64]];
const ARP = [0, 2, 1, 3, 2, 3, 1, 2];

/** Fully synthesized Web Audio: event SFX with voice limiting plus an adaptive music bed. */
export class AudioEngine {
  private context: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private echo!: DelayNode;
  private noiseBuffer!: AudioBuffer;
  private readonly last = new Map<string, number>();
  private readonly samples = new Map<SampleName, AudioBuffer>();
  private readonly rng = createSeededRandom(31);
  private timer = 0;
  private nextStep = 0;
  private step = 0;
  private intensity = 0;
  private muted = false;
  private sfxVolume = 0.8;
  private musicVolume = 0.5;
  private bed: { wind: GainNode; hum: GainNode } | null = null;
  private ambience = { wind: 0, hum: 0 };

  /** Must be called from a user gesture. */
  unlock(): void {
    if (!this.context) {
      const Ctor = window.AudioContext;
      if (!Ctor) return;
      const c = new Ctor();
      this.context = c;
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -14; limiter.ratio.value = 8; limiter.attack.value = 0.004; limiter.release.value = 0.18;
      limiter.connect(c.destination);
      this.master = c.createGain();
      this.master.connect(limiter);
      this.sfx = c.createGain();
      this.music = c.createGain();
      this.sfx.connect(this.master);
      this.music.connect(this.master);
      this.echo = c.createDelay(1);
      this.echo.delayTime.value = 0.31;
      const feedback = c.createGain();
      feedback.gain.value = 0.32;
      const damp = c.createBiquadFilter();
      damp.type = 'lowpass'; damp.frequency.value = 2200;
      this.echo.connect(damp).connect(feedback).connect(this.echo);
      damp.connect(this.master);
      this.noiseBuffer = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = this.rng() * 2 - 1;
      this.applyVolumes();
      this.loadSamples(c);
      // The sound bed of the scenery: wind (filtered noise) and a low hum, both under the music control.
      const wind = c.createGain(), hum = c.createGain();
      wind.gain.value = 0; hum.gain.value = 0;
      const gust = c.createBufferSource();
      gust.buffer = this.noiseBuffer; gust.loop = true;
      const band = c.createBiquadFilter();
      band.type = 'bandpass'; band.frequency.value = 420; band.Q.value = 0.5;
      gust.connect(band).connect(wind).connect(this.music);
      gust.start();
      const drone = c.createOscillator();
      drone.type = 'sine'; drone.frequency.value = 54;
      drone.connect(hum).connect(this.music);
      drone.start();
      this.bed = { wind, hum };
      this.applyAmbience();
      this.nextStep = c.currentTime + 0.1;
      this.timer = window.setInterval(() => this.schedule(), 90);
    }
    if (this.context.state === 'suspended' && !document.hidden) void this.context.resume();
  }

  setVolumes(sfx: number, music: number, muted: boolean): void {
    this.sfxVolume = sfx; this.musicVolume = music; this.muted = muted;
    this.applyVolumes();
  }

  setIntensity(level: 0 | 1 | 2): void { this.intensity = level; }

  /** Gains 0..1 of the wind and hum that sit under the music; they fade over about a second. */
  setAmbience(level: { wind: number; hum: number }): void {
    this.ambience = { ...level };
    this.applyAmbience();
  }

  private applyAmbience(): void {
    if (!this.bed || !this.context) return;
    const now = this.context.currentTime;
    this.bed.wind.gain.setTargetAtTime(this.ambience.wind * 0.35, now, 0.6);
    this.bed.hum.gain.setTargetAtTime(this.ambience.hum * 0.12, now, 0.6);
  }

  setSuspended(suspended: boolean): void {
    if (!this.context) return;
    if (suspended) void this.context.suspend();
    else void this.context.resume();
  }

  private applyVolumes(): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, now, 0.03);
    this.sfx.gain.setTargetAtTime(this.sfxVolume, now, 0.03);
    this.music.gain.setTargetAtTime(this.musicVolume * 0.55, now, 0.1);
  }

  private loadSamples(c: AudioContext): void {
    for (const [name, file] of Object.entries(SAMPLES) as [SampleName, string][]) {
      fetch(`${import.meta.env.BASE_URL}sfx/${file}`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((data) => c.decodeAudioData(data))
        .then((buffer) => { this.samples.set(name, buffer); })
        .catch(() => { /* keeps the synthesized fallback */ });
    }
  }

  /** Plays a recording (a slice of it when offset/length are given); false when it is not loaded, so the caller can synthesize. */
  private sample(name: SampleName, o: SampleOptions): boolean {
    const buffer = this.samples.get(name);
    if (!buffer || !this.context) return false;
    const c = this.context;
    const start = c.currentTime + (o.delay ?? 0);
    const rate = o.rate ?? 1;
    const offset = Math.min(o.offset ?? 0, Math.max(0, buffer.duration - 0.05));
    const length = Math.min(o.length ?? buffer.duration - offset, buffer.duration - offset);
    const source = c.createBufferSource(), gain = c.createGain();
    source.buffer = buffer; source.playbackRate.value = rate;
    const span = length / rate;
    // A 6 ms fade-in: a slice cut from the middle of a recording would otherwise start with a click.
    const rise = Math.min(0.006, span / 3);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(o.gain, start + rise);
    gain.gain.setValueAtTime(o.gain, start + Math.max(rise, span - 0.03));
    gain.gain.linearRampToValueAtTime(0, start + span);
    let node: AudioNode = source;
    if (o.lowpass) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = o.lowpass;
      node = node.connect(f);
    }
    node.connect(gain).connect(this.sfx);
    source.start(start, offset, length);
    return true;
  }

  private tone(o: ToneOptions): void {
    const c = this.context!;
    const start = c.currentTime + (o.delay ?? 0);
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.from, start);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, start + o.duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(o.gain, start + (o.attack ?? 0.006));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + o.duration);
    let node: AudioNode = osc;
    if (o.filter) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = o.filter;
      node = node.connect(f);
    }
    node.connect(gain).connect(o.bus ?? this.sfx);
    osc.start(start);
    osc.stop(start + o.duration + 0.03);
  }

  private noise(o: NoiseOptions): void {
    const c = this.context!;
    const start = c.currentTime + (o.delay ?? 0);
    const source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    filter.type = o.type ?? 'bandpass';
    filter.Q.value = o.q ?? 0.8;
    filter.frequency.setValueAtTime(o.from, start);
    if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, start + o.duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(o.gain, start + (o.attack ?? 0.004));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + o.duration);
    source.connect(filter).connect(gain).connect(o.bus ?? this.sfx);
    source.start(start, this.rng() * 0.5);
    source.stop(start + o.duration + 0.03);
  }

  /** Returns false when the same sound fired too recently. */
  private gate(key: string, interval: number): boolean {
    const now = this.context!.currentTime;
    if (now - (this.last.get(key) ?? -9) < interval) return false;
    this.last.set(key, now);
    return true;
  }

  private chime(notes: number[], gain: number, spacing = 0.08, duration = 0.35): void {
    notes.forEach((n, i) => this.tone({ type: 'triangle', from: midi(n), duration, gain, delay: i * spacing, bus: this.sfx }));
    notes.forEach((n, i) => this.tone({ type: 'sine', from: midi(n + 12), duration: duration * 1.4, gain: gain * 0.35, delay: i * spacing + 0.02, bus: this.sfx }));
  }

  ui(kind: 'click' | 'select' | 'deny' | 'tick'): void {
    if (!this.context) return;
    if (kind === 'click') this.tone({ type: 'triangle', from: 880, to: 1320, duration: 0.07, gain: 0.12 });
    else if (kind === 'select') this.tone({ type: 'triangle', from: 520, to: 780, duration: 0.1, gain: 0.14 });
    else if (kind === 'tick') this.tone({ type: 'sine', from: 1500, duration: 0.03, gain: 0.05 });
    else { this.tone({ type: 'square', from: 150, to: 100, duration: 0.16, gain: 0.12, filter: 900 }); }
  }

  handle(event: SimEvent): void {
    if (!this.context || this.context.state !== 'running') return;
    const jitter = 0.94 + this.rng() * 0.12;
    switch (event.type) {
      case 'shoot':
        if (event.tower.kind === 'pulse' && this.gate('pulse', 0.09)) {
          // Machine gun: a slice of a real M1919 burst, a different one each shot. Softer and darker than it was (user, 2026-12-08: too loud
          // and shrill): the AKM crack layer is gone, the highs are cut, and every Sentinel together sounds at most one shot each 0.09 s.
          if (this.sample('m1919', { gain: 0.42, rate: 0.9 * jitter, offset: this.rng() * 1.35, length: 0.12, lowpass: 2600 })) return;
          if (this.sample('mg', { gain: 0.32, rate: 0.9 * jitter, offset: this.rng() * 1.3, length: 0.1, lowpass: 2600 })) return;
          this.noise({ duration: 0.07, gain: 0.17, from: 3600 * jitter, to: 900, type: 'lowpass', attack: 0.002 });
          this.noise({ duration: 0.025, gain: 0.07, from: 4200, type: 'highpass', attack: 0.001 });
          this.tone({ type: 'triangle', from: 170 * jitter, to: 62, duration: 0.06, gain: 0.13, attack: 0.002 });
        } else if (event.tower.kind === 'flak' && this.gate('flak', 0.12)) {
          // A ring of shards leaving at once: a sharp crack with a short pop under it.
          this.noise({ duration: 0.11, gain: 0.2, from: 5200 * jitter, to: 1400, type: 'lowpass', attack: 0.001 });
          this.noise({ duration: 0.05, gain: 0.1, from: 900, to: 300, type: 'lowpass' });
          this.tone({ type: 'triangle', from: 220 * jitter, to: 70, duration: 0.09, gain: 0.16, attack: 0.002 });
        } else if (event.tower.kind === 'disc' && this.gate('disc', 0.18)) {
          // A magnetic thump and a rising whine as the blade spins up and away.
          this.tone({ type: 'sine', from: 120 * jitter, to: 55, duration: 0.1, gain: 0.2, attack: 0.002 });
          this.tone({ type: 'sawtooth', from: 520 * jitter, to: 1500, duration: 0.22, gain: 0.07, filter: 2400, attack: 0.01 });
          this.noise({ duration: 0.06, gain: 0.1, from: 3800, to: 900, type: 'lowpass', attack: 0.001 });
        } else if (event.tower.kind === 'overclock' && this.gate('overclock', 0.2)) {
          // A flask leaving the arm: a short whoosh and the slosh of liquid.
          this.noise({ duration: 0.16, gain: 0.09, from: 900 * jitter, to: 2400, type: 'bandpass', attack: 0.01 });
          this.tone({ type: 'sine', from: 240 * jitter, to: 160, duration: 0.1, gain: 0.1, attack: 0.004 });
        } else if (event.tower.kind === 'polymer' && this.gate('polymer', 0.2)) {
          // A wet thump: the glob leaving the mouth, and a low gurgle behind it.
          this.tone({ type: 'sine', from: 190 * jitter, to: 70, duration: 0.14, gain: 0.2, attack: 0.004 });
          this.noise({ duration: 0.12, gain: 0.1, from: 1100 * jitter, to: 250, type: 'lowpass', attack: 0.004 });
        } else if (event.tower.kind === 'optical' && this.gate('optical', 0.09)) {
          // A dry, exact crack, five a second; a critical round is the same crack with a ringing report behind it.
          this.noise({ duration: 0.04, gain: 0.12, from: 6200 * jitter, to: 1800, type: 'lowpass', attack: 0.001 });
          this.tone({ type: 'triangle', from: 300 * jitter, to: 120, duration: 0.05, gain: 0.1, attack: 0.001 });
          if (event.crit) {
            this.tone({ type: 'sine', from: 1900 * jitter, to: 1500, duration: 0.22, gain: 0.08, attack: 0.001 });
            this.noise({ duration: 0.1, gain: 0.14, from: 3000, to: 700, type: 'lowpass' });
          }
        } else if (event.tower.kind === 'arc' && this.gate('arc', 0.1)) {
          // Single heavy shot.
          if (this.sample('abrams', { gain: 0.5, rate: 1.3 * jitter, length: 0.5 })) return;
          this.noise({ duration: 0.14, gain: 0.24, from: 2600 * jitter, to: 420, type: 'lowpass', attack: 0.002 });
          this.tone({ type: 'triangle', from: 130 * jitter, to: 48, duration: 0.13, gain: 0.22, attack: 0.002 });
        } else if (event.tower.kind === 'nova' && this.gate('nova', 0.12)) {
          if (this.sample('howitzer', { gain: 0.7, rate: jitter })) return;
          this.tone({ from: 150 * jitter, to: 46, duration: 0.28, gain: 0.34 });
          this.noise({ duration: 0.18, gain: 0.16, from: 900, to: 200, type: 'lowpass' });
        } else if (event.tower.kind === 'incin' && this.gate('incin', 0.18)) {
          // A roar of burning fuel: low rushing noise, a soft whoosh on top.
          this.noise({ duration: 0.24, gain: 0.12, from: 900 * jitter, to: 420, type: 'lowpass', attack: 0.02 });
          this.noise({ duration: 0.16, gain: 0.05, from: 2600 * jitter, to: 1400, type: 'bandpass', attack: 0.01, delay: 0.02 });
        } else if (event.tower.kind === 'drone' && this.gate('drone', 0.09)) {
          // A plane's gun is a short dry rattle overhead, a little softer and higher than the Vulcan's.
          this.noise({ duration: 0.03, gain: 0.1, from: 4400 * jitter, to: 2000, type: 'bandpass', attack: 0.001 });
          this.tone({ type: 'square', from: 260 * jitter, to: 170, duration: 0.025, gain: 0.03, attack: 0.001, filter: 1800 });
        } else if (event.tower.kind === 'gunship' && this.gate('gunship', 0.1)) {
          // Rotary cannons from the air: a deeper, heavier rattle than the Drone's gun.
          this.noise({ duration: 0.05, gain: 0.13, from: 2600 * jitter, to: 900, type: 'bandpass', attack: 0.001 });
          this.tone({ type: 'square', from: 150 * jitter, to: 90, duration: 0.04, gain: 0.05, attack: 0.001, filter: 1200 });
        } else if (event.tower.kind === 'plasma' && this.gate('plasma', 0.16)) {
          // A coil's hiss and crackle: a hot band of noise and a low hum under it, soft so a held stream does not tire the ear.
          this.noise({ duration: 0.12, gain: 0.08, from: 5200 * jitter, to: 3000, type: 'bandpass', q: 1.6, attack: 0.004 });
          this.tone({ type: 'sawtooth', from: 110 * jitter, to: 96, duration: 0.14, gain: 0.035, attack: 0.01, filter: 900 });
        } else if (event.tower.kind === 'vulcan' && this.gate('vulcan', 0.07)) {
          // A gatling's buzz is a run of short dry ticks: one per gate, so a stream of guns stays a rattle and not a roar.
          this.noise({ duration: 0.035, gain: 0.16, from: 3800 * jitter, to: 1700, type: 'bandpass', attack: 0.001 });
          this.tone({ type: 'square', from: 220 * jitter, to: 140, duration: 0.03, gain: 0.04, attack: 0.001, filter: 1600 });
        } else if (event.tower.kind === 'tesla' && this.gate('tesla', 0.12)) {
          // A dart's snap and a crackle of wire: a bright burst of noise, a short zap falling in pitch.
          this.noise({ duration: 0.05, gain: 0.2, from: 6500 * jitter, to: 2400, type: 'highpass', attack: 0.001 });
          this.noise({ duration: 0.22, gain: 0.1, from: 3400 * jitter, to: 1500, q: 2.4, delay: 0.03 });
          this.tone({ type: 'sawtooth', from: 1500 * jitter, to: 260, duration: 0.14, gain: 0.07, attack: 0.001, filter: 3200 });
        } else if (event.tower.kind === 'mortar' && this.gate('mortar', 0.14)) {
          // A hollow thump out of the tube, lower than the Howitzer, and a short rising whistle for the bomb climbing away.
          if (!this.sample('howitzer', { gain: 0.55, rate: 0.78 * jitter })) {
            this.tone({ from: 120 * jitter, to: 38, duration: 0.3, gain: 0.34 });
            this.noise({ duration: 0.2, gain: 0.15, from: 700, to: 160, type: 'lowpass' });
          }
          this.tone({ type: 'sine', from: 900 * jitter, to: 1500, duration: 0.45, gain: 0.025, attack: 0.05, delay: 0.1 });
        } else if (event.tower.kind === 'engineer' && this.gate('engineer', 0.11)) {
          // The engineer's mini turrets: a short, light rattle, higher and thinner than the Sentinel's.
          if (this.sample('mg', { gain: 0.32, rate: 1.3 * jitter, length: 0.12 })) return;
          this.noise({ duration: 0.05, gain: 0.14, from: 5200, to: 2400, type: 'bandpass', attack: 0.001 });
          this.noise({ duration: 0.05, gain: 0.1, from: 4800, to: 2200, type: 'bandpass', attack: 0.001, delay: 0.06 });
        } else if (event.tower.kind === 'rail' && this.gate('rail', 0.1)) {
          // Anti-armour gun: crack, boom and a rolling tail.
          if (this.sample('tank', { gain: 0.8, rate: 0.95 * jitter })) return;
          this.noise({ duration: 0.09, gain: 0.34, from: 6000, to: 1500, type: 'lowpass', attack: 0.001 });
          this.noise({ duration: 0.65, gain: 0.26, from: 900 * jitter, to: 80, type: 'lowpass', delay: 0.02 });
          this.tone({ from: 105 * jitter, to: 30, duration: 0.45, gain: 0.45, attack: 0.002 });
        }
        break;
      case 'rifle':
        // A lighter cousin of the Sentinel's machine gun.
        if (this.gate('rifle', 0.09)) {
          if (this.sample('hmg', { gain: 0.3, rate: 1.15 * jitter, offset: this.rng() * 2.6, length: 0.09 })) return;
          this.noise({ duration: 0.05, gain: 0.09, from: 4200 * jitter, to: 1100, type: 'lowpass', attack: 0.002 });
          this.tone({ type: 'triangle', from: 210 * jitter, to: 80, duration: 0.045, gain: 0.06, attack: 0.002 });
        }
        break;
      case 'soldier':
        if (event.op === 'hire' || event.op === 'return') this.chime([69, 76], 0.07, 0.07, 0.18);
        else if (this.gate('casualty', 0.2)) {
          this.tone({ type: 'sawtooth', from: 200, to: 55, duration: 0.4, gain: 0.18, filter: 700 });
          this.noise({ duration: 0.25, gain: 0.12, from: 800, to: 150, type: 'lowpass' });
        }
        break;
      case 'chain':
        // An EMP is a low thump with a falling whine behind the usual snap.
        if (event.emp && this.gate('emp', 0.2)) {
          this.tone({ from: 90, to: 38, duration: 0.3, gain: 0.3, attack: 0.002 });
          this.tone({ type: 'sawtooth', from: 1100, to: 140, duration: 0.35, gain: 0.05, attack: 0.01, filter: 1800 });
        }
        break;
      case 'cryo':
        if (!this.gate('cryo', 0.18)) return;
        // Pressure valve and a spray of ice.
        this.noise({ duration: 0.42, gain: 0.13, from: 5200, to: 2600, q: 0.9, attack: 0.012 });
        this.noise({ duration: 0.06, gain: 0.1, from: 700, to: 300, type: 'lowpass' });
        break;
      case 'hit':
        if (event.kind === 'arc') {
          // The slug rings as it glances off.
          if (this.gate('ricochet', 0.06)) this.tone({ type: 'triangle', from: 2300 * jitter, to: 1150, duration: 0.13, gain: 0.07, attack: 0.001 });
        }
        if (this.gate('hit', 0.05)) this.noise({ duration: 0.05, gain: event.shield ? 0.07 : 0.06, from: event.shield ? 6200 : 1300, q: event.shield ? 4 : 1.2 });
        break;
      case 'blast':
        if (event.acid) {
          // Glass breaking and acid hissing on the ground, no boom.
          if (!this.gate('acid', 0.12)) return;
          this.noise({ duration: 0.08, gain: 0.12, from: 5200 * jitter, to: 3000, type: 'highpass', attack: 0.001 });
          this.noise({ duration: 0.7, gain: 0.07, from: 4200, to: 2200, type: 'highpass', attack: 0.05 });
          return;
        }
        if (!this.gate('blast', 0.09)) return;
        if (this.sample('blast', { gain: 0.6, rate: 1.25 * jitter, length: 0.9 })) return;
        this.noise({ duration: 0.55, gain: 0.32, from: 1500 * jitter, to: 110, type: 'lowpass' });
        this.tone({ from: 110, to: 34, duration: 0.4, gain: 0.34 });
        break;
      case 'kill':
        if (event.kind === 'leviathan') {
          if (this.sample('boom', { gain: 0.9, rate: 0.8 })) { this.chime([62, 69, 74, 81], 0.12, 0.14, 0.7); return; }
          this.noise({ duration: 1.8, gain: 0.5, from: 2200, to: 60, type: 'lowpass' });
          this.tone({ type: 'sawtooth', from: 220, to: 28, duration: 1.7, gain: 0.35, filter: 700 });
          this.chime([62, 69, 74, 81], 0.12, 0.14, 0.7);
        } else if (this.gate('kill', 0.05)) {
          this.noise({ duration: 0.2, gain: 0.13, from: 1900 * jitter, to: 300, type: 'lowpass' });
          this.tone({ type: 'triangle', from: 430 * jitter, to: 80, duration: 0.14, gain: 0.09 });
        }
        break;
      case 'shieldBreak':
        if (this.gate('shield', 0.12)) { this.tone({ from: 1900, to: 320, duration: 0.3, gain: 0.12 }); this.noise({ duration: 0.2, gain: 0.1, from: 6000, to: 1500, q: 2 }); }
        break;
      case 'spawn':
        if (event.kind === 'leviathan') { this.tone({ type: 'sawtooth', from: 55, to: 90, duration: 1.8, gain: 0.35, attack: 0.5, filter: 500 }); this.tone({ type: 'sawtooth', from: 58, to: 93, duration: 1.8, gain: 0.25, attack: 0.5, filter: 500 }); }
        break;
      case 'boss':
        // Synthesized: a rumble under the warning, a rush for the charge, a crash for the impact, a lower roar in rage.
        if (event.op === 'warn') {
          this.tone({ type: 'sawtooth', from: 38, to: 52, duration: 1.9, gain: 0.3, attack: 0.5, filter: 240 });
          this.noise({ duration: 1.9, gain: 0.1, from: 300, to: 160, type: 'lowpass', attack: 0.6 });
        } else if (event.op === 'charge') {
          this.noise({ duration: 0.9, gain: 0.18, from: 500, to: 1800, type: 'lowpass', attack: 0.4 });
          this.tone({ type: 'sawtooth', from: 70, to: 150, duration: 0.8, gain: 0.16, filter: 500 });
        } else if (event.op === 'impact') {
          if (this.sample('boom', { gain: 0.9, rate: 0.7 })) return;
          this.noise({ duration: 0.8, gain: 0.45, from: 1800, to: 70, type: 'lowpass' });
          this.tone({ from: 120, to: 30, duration: 0.6, gain: 0.5 });
        } else if (event.op === 'stun') {
          this.tone({ type: 'triangle', from: 260, to: 90, duration: 0.5, gain: 0.14, filter: 900 });
        } else if (event.op === 'rage') {
          this.tone({ type: 'sawtooth', from: 48, to: 78, duration: 1.5, gain: 0.35, attack: 0.3, filter: 500 });
          this.tone({ type: 'sawtooth', from: 51, to: 82, duration: 1.5, gain: 0.25, attack: 0.3, filter: 500 });
        }
        break;
      case 'leak':
        if (!this.gate('leak', 0.2)) return;
        this.tone({ type: 'square', from: 330, to: 165, duration: 0.3, gain: 0.2, filter: 1500 });
        this.tone({ type: 'square', from: 311, to: 156, duration: 0.3, gain: 0.15, filter: 1500, delay: 0.14 });
        this.noise({ duration: 0.35, gain: 0.2, from: 700, to: 90, type: 'lowpass' });
        break;
      case 'waveStart':
        this.tone({ type: 'sawtooth', from: midi(50), duration: 0.5, gain: 0.14, attack: 0.08, filter: 1100 });
        this.tone({ type: 'sawtooth', from: midi(event.boss ? 51 : 57), duration: 0.8, gain: 0.14, attack: 0.08, delay: 0.2, filter: 1300 });
        break;
      case 'waveClear':
        this.chime([69, 74, 77, 81], 0.09);
        break;
      case 'offer':
        // Field Orders coming in: a short teletype burst, eight keys typed over half a second.
        for (let i = 0; i < 8; i++) {
          this.noise({ duration: 0.025, gain: 0.09, from: 3200 + (i % 3) * 600, to: 1400, type: 'bandpass', q: 3, delay: i * 0.06 + (i % 2) * 0.012, attack: 0.001 });
          this.tone({ type: 'square', from: 1800 + (i % 4) * 90, duration: 0.012, gain: 0.025, delay: i * 0.06, filter: 2600 });
        }
        this.tone({ type: 'triangle', from: midi(81), duration: 0.12, gain: 0.05, delay: 0.52 });
        break;
      case 'card':
        // The order is stamped: a dull thud with the slap of the rubber.
        this.tone({ from: 140, to: 52, duration: 0.18, gain: 0.32, attack: 0.002 });
        this.noise({ duration: 0.09, gain: 0.18, from: 1800, to: 300, type: 'lowpass', attack: 0.001 });
        this.noise({ duration: 0.04, gain: 0.08, from: 5200, type: 'highpass', attack: 0.001, delay: 0.01 });
        break;
      case 'place':
        this.tone({ from: 190, to: 70, duration: 0.2, gain: 0.3 });
        this.noise({ duration: 0.3, gain: 0.1, from: 600, to: 3600, q: 2, attack: 0.08 });
        this.tone({ type: 'triangle', from: midi(74), duration: 0.16, gain: 0.09, delay: 0.14 });
        break;
      case 'upgrade':
        this.chime([62, 69, 74, 78], 0.11, 0.06, 0.3);
        this.noise({ duration: 0.45, gain: 0.08, from: 800, to: 7000, q: 3, attack: 0.2 });
        break;
      case 'sell':
        this.chime([81, 76], 0.1, 0.07, 0.22);
        break;
      case 'deploy':
        // Legs locking down: two short dry clacks.
        if (!this.gate('deploy', 0.2)) return;
        this.noise({ duration: 0.03, gain: 0.12, from: 2600, to: 1400, type: 'bandpass', attack: 0.001 });
        this.noise({ duration: 0.03, gain: 0.1, from: 2200, to: 1200, type: 'bandpass', attack: 0.001, delay: 0.07 });
        break;
      case 'income':
        // A small coin tick for each extractor paying, under the wave-clear chime.
        if (!this.gate('income', 0.12)) return;
        this.tone({ type: 'triangle', from: midi(93), to: midi(96), duration: 0.09, gain: 0.07 });
        break;
      case 'wall':
        if (event.op === 'hit') {
          if (this.gate('chew', 0.16)) this.noise({ duration: 0.09, gain: 0.1, from: 900 * jitter, to: 220, type: 'lowpass', attack: 0.002 });
        } else if (event.op === 'down') {
          if (this.gate('collapse', 0.15)) {
            if (this.sample('blast', { gain: 0.6, rate: 0.8 * jitter })) return;
            this.noise({ duration: 0.8, gain: 0.34, from: 1500 * jitter, to: 70, type: 'lowpass' });
            this.tone({ from: 90, to: 30, duration: 0.5, gain: 0.3 });
          }
        } else if (event.op === 'sell') this.chime([81, 76], 0.08, 0.07, 0.2);
        else if (this.gate('masonry', 0.05)) {
          this.tone({ from: 160, to: 70, duration: 0.14, gain: 0.24 });
          this.noise({ duration: 0.12, gain: 0.08, from: 1800, to: 500, type: 'lowpass' });
        }
        break;
      case 'blow':
        // The Ram's voice for every boss: a rumble that swells under the warning, a crash when it lands, a falling note when it is broken.
        if (event.op === 'warn') {
          this.tone({ type: 'sawtooth', from: 44, to: 74, duration: 2.1, gain: 0.26, attack: 0.7, filter: 300 });
          this.noise({ duration: 2.1, gain: 0.08, from: 200, to: 620, type: 'lowpass', attack: 1.2 });
        } else if (event.op === 'hit') {
          if (this.sample('boom', { gain: 0.7, rate: 0.8 })) return;
          this.noise({ duration: 0.6, gain: 0.36, from: 1500, to: 80, type: 'lowpass' });
          this.tone({ from: 110, to: 32, duration: 0.5, gain: 0.4 });
        } else if (event.op === 'broken') {
          this.tone({ type: 'triangle', from: 320, to: 80, duration: 0.6, gain: 0.2, filter: 1100 });
          this.chime([523, 784], 0.1);
        }
        break;
      case 'strikeMark':
        // Incoming salvo whistling down, landing with the damage.
        this.tone({ type: 'sine', from: 1900, to: 520, duration: 0.85, gain: 0.1, attack: 0.5 });
        this.tone({ type: 'sine', from: 2300, to: 640, duration: 0.7, gain: 0.07, attack: 0.4, delay: 0.14 });
        break;
      case 'strikeImpact':
        if (this.sample('boom', { gain: 0.9, rate: jitter }) && this.sample('blast', { gain: 0.5, rate: 0.9, delay: 0.18 })) return;
        for (let i = 0; i < 4; i++) {
          this.noise({ duration: 0.7, gain: 0.4 - i * 0.05, from: 2600 * jitter, to: 70, type: 'lowpass', delay: i * 0.07, attack: 0.002 });
          this.tone({ from: 115 - i * 8, to: 26, duration: 0.55, gain: 0.34, delay: i * 0.07, attack: 0.002 });
        }
        break;
      case 'trait':
        if (event.trait === 'burst' && this.gate('burst', 0.12)) {
          this.noise({ duration: 0.22, gain: 0.16, from: 900, to: 180, type: 'lowpass', attack: 0.004 });
          this.tone({ type: 'sine', from: 150, to: 48, duration: 0.18, gain: 0.18, attack: 0.004 });
        } else if (event.trait === 'spit' && this.gate('spit', 0.2)) this.noise({ duration: 0.18, gain: 0.07, from: 2600, to: 700, type: 'bandpass', attack: 0.01 });
        break;
      case 'lastStand':
        this.tone({ type: 'sawtooth', from: 70, to: 210, duration: 0.8, gain: 0.26, filter: 900, attack: 0.05 });
        this.noise({ duration: 0.9, gain: 0.2, from: 500, to: 2400, type: 'lowpass', attack: 0.02 });
        this.chime([392, 523, 659], 0.12, 0.1, 0.5);
        break;
      case 'cache': this.chime([523, 659, 784], 0.1); break;
      case 'bossPhase':
        this.tone({ type: 'sawtooth', from: 140, to: 44, duration: 0.9, gain: 0.3, filter: 800 });
        break;
      // Campaign dynamics.
      case 'combo':
        if (event.combo === 'thermal' && this.gate('thermal', 0.25)) {
          // Ice cracking under the arc.
          this.noise({ duration: 0.12, gain: 0.14, from: 7000 * jitter, to: 2600, type: 'highpass', attack: 0.001 });
          this.tone({ type: 'square', from: 900 * jitter, to: 300, duration: 0.09, gain: 0.05, attack: 0.001, filter: 3000 });
        } else if (event.combo === 'flashpoint' && this.gate('flashpoint', 0.2)) {
          this.noise({ duration: 0.4, gain: 0.26, from: 1600 * jitter, to: 120, type: 'lowpass', attack: 0.004 });
          this.tone({ from: 90 * jitter, to: 34, duration: 0.3, gain: 0.22, attack: 0.002 });
        }
        break;
      case 'link':
        this.tone({ type: 'sine', from: 520, to: 780, duration: 0.18, gain: 0.07, attack: 0.01 });
        break;
      case 'squad':
        if (event.on) this.chime([62, 69, 74], 0.08, 0.1, 0.5);
        break;
      case 'command':
        // A radio click and a short acknowledgement.
        if (this.gate('command', 0.15)) {
          this.noise({ duration: 0.03, gain: 0.06, from: 3000, to: 1500, type: 'bandpass', attack: 0.001 });
          this.chime([72, 79], 0.05, 0.05, 0.1);
        }
        break;
      case 'supply':
        // Retro-rockets, then the crate landing.
        this.noise({ duration: 0.6, gain: 0.12, from: 1200, to: 3200, type: 'bandpass', attack: 0.2 });
        this.tone({ from: 120, to: 50, duration: 0.25, gain: 0.25, attack: 0.002, delay: 0.55 });
        break;
      case 'emp':
        this.tone({ type: 'sawtooth', from: 60, to: 1400, duration: 0.35, gain: 0.1, filter: 2400, attack: 0.01 });
        this.noise({ duration: 0.8, gain: 0.18, from: 4000, to: 200, type: 'lowpass', attack: 0.004, delay: 0.3 });
        break;
      case 'mutator':
        this.tone({ type: 'sawtooth', from: 110, to: 82, duration: 0.5, gain: 0.12, filter: 700 });
        break;
      case 'end':
        if (event.victory) this.chime([62, 66, 69, 74, 78, 81], 0.14, 0.13, 0.8);
        else [57, 53, 50, 45].forEach((n, i) => this.tone({ type: 'sawtooth', from: midi(n), duration: 0.9, gain: 0.14, delay: i * 0.28, filter: 900 }));
        break;
    }
  }

  private schedule(): void {
    const c = this.context;
    if (!c || c.state !== 'running') return;
    const sixteenth = 60 / (this.intensity === 2 ? 118 : 100) / 4;
    if (this.nextStep < c.currentTime) this.nextStep = c.currentTime + 0.05;
    while (this.nextStep < c.currentTime + 0.25) {
      const delay = this.nextStep - c.currentTime;
      const bar = Math.floor(this.step / 16), beat = this.step % 16;
      const chord = CHORDS[Math.floor(bar / 2) % CHORDS.length];
      if (beat === 0 && bar % 2 === 0) {
        for (const note of chord) {
          for (const detune of [0.996, 1.004]) {
            this.tone({ type: 'sawtooth', from: midi(note) * detune, duration: sixteenth * 33, gain: 0.028, attack: sixteenth * 8, delay, filter: this.intensity ? 1100 : 700, bus: this.music });
          }
        }
      }
      if (beat % 2 === 0 && (this.intensity > 0 || beat % 4 === 0)) {
        const note = chord[ARP[(beat / 2) % ARP.length]] + 12;
        this.tone({ type: 'triangle', from: midi(note), duration: 0.22, gain: this.intensity ? 0.05 : 0.03, delay, bus: this.music });
      }
      if (this.intensity > 0) {
        if (beat % 4 === 0) this.tone({ from: 120, to: 42, duration: 0.2, gain: 0.22, delay, bus: this.music });
        if (beat % 4 === 2) this.noise({ duration: 0.05, gain: 0.05, from: 8000, type: 'highpass', delay, bus: this.music });
        if ([0, 3, 6, 8, 11, 14].includes(beat)) this.tone({ type: 'sawtooth', from: midi(chord[0] - 12), duration: 0.18, gain: 0.1, filter: 420, delay, bus: this.music });
      }
      if (this.intensity === 2) {
        if (beat === 4 || beat === 12) this.noise({ duration: 0.16, gain: 0.12, from: 1800, q: 0.7, delay, bus: this.music });
        if (beat % 2 === 1) this.tone({ type: 'square', from: midi(chord[beat % 3] + 24), duration: 0.09, gain: 0.018, delay, filter: 3000, bus: this.music });
      }
      this.nextStep += sixteenth;
      this.step++;
    }
  }

  dispose(): void {
    window.clearInterval(this.timer);
    void this.context?.close();
    this.context = null;
  }
}
