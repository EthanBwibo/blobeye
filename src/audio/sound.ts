import { IDLE_RPM, type EngineState, type Heard, type RoadSurface } from '../engine/model';
import { GRAIN, START, attackTime, engineTone, heardRpm, layerWeights, nextDrift, nextGrain, roadMix, splashOf, startGain, startShape, VARIATION, type Bed, type Drift, type StartShape } from './mix';
import recordings from './recordings.json';

/** The whole sound's volume, on. */
const VOLUME = 0.8;
/** How loud the tyres and the wind are against the engine: well under it. A guess, to be tuned by ear. */
const ROAD_LEVEL = 0.32;
/**
 * The header switch. Equal-length headers lose the uneven burble, so its lows are turned down by this many dB
 * below `HEADER_HZ`. A sketch: every recording here is of an engine with the burble.
 */
const EQUAL_HEADERS_DB = -9;
const HEADER_HZ = 220;
/** Equal-power fades, in and out, for one stretch of an engine loop handing over to the next. */
const FADE_IN = Float32Array.from({ length: 16 }, (_, i) => Math.sin(((i / 15) * Math.PI) / 2));
const FADE_OUT = FADE_IN.slice().reverse();
/** Seconds after muting before the audio thread is put to sleep. */
const SLEEP_AFTER = 0.4;

const TYRE_BEDS = ['gravel', 'tarmac', 'water', 'skid'] as const satisfies readonly Bed[];
type TyreBed = (typeof TYRE_BEDS)[number];

/** Every file, the engine's first: the start is what is needed soonest. */
const FILES = [recordings.start.file, ...recordings.engine.map((e) => e.file), ...Object.values(recordings.road).map((r) => r.file), recordings.splash.file];

/** Each file's bytes, fetched once. */
const fetched = new Map<string, Promise<ArrayBuffer>>();
const bytesOf = (file: string): Promise<ArrayBuffer> => {
  let bytes = fetched.get(file);
  if (!bytes) {
    bytes = fetch(`${import.meta.env.BASE_URL}sound/${file}`).then((answer) => {
      if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
      return answer.arrayBuffer();
    });
    fetched.set(file, bytes);
  }
  return bytes;
};

const AudioContextClass = (): typeof AudioContext | undefined =>
  typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);

/** A looping recording and the volume it plays at. */
interface Loop {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/** A tyre recording on one side of the car, with where its rate and level are wandering to. */
interface TyreLoop extends Loop {
  drift: Drift;
  driftUntil: number;
}

/** A stretch of an engine loop being played, and the fade it comes in and goes out through. */
interface Grain {
  source: AudioBufferSourceNode;
  fade: GainNode;
}

/** An engine loop, played as stretches from random points of it (`GRAIN`), at the volume its speed gives it. */
interface EngineLayer {
  buffer: AudioBuffer;
  /** The loop's length, in seconds of the recording. */
  seconds: number;
  gain: GainNode;
  /** The stretch being heard: none until the first. */
  playing: Grain | null;
  /** When, on the audio clock, the next stretch takes over. */
  next: number;
}

interface EngineGraph {
  layers: EngineLayer[];
  /** The speeds the layers were recorded at. */
  natives: number[];
  /** The loops together: silent until a start hands over to them. */
  run: GainNode;
  tone: BiquadFilterNode;
  headers: BiquadFilterNode;
  level: GainNode;
  start: AudioBuffer;
}

interface RoadGraph {
  sides: { panner: PannerNode; filter: BiquadFilterNode; beds: Record<TyreBed, TyreLoop> }[];
  wind: Loop & { drift: Drift; driftUntil: number };
  splash: AudioBuffer;
  /** The surface under the tyres last frame, to hear a change: null off a stage. */
  surface: RoadSurface | null;
  /** Whether the skid was being heard last frame, to give a new one its attack. */
  skidding: boolean;
}

/** A start under way: when it began on the audio clock, when it hands over to the loops, and the revs it hands over at. */
interface Starting {
  at: number;
  handover: number;
  shape: StartShape;
  source: AudioBufferSourceNode;
  gain: GainNode;
  /** The revs the loops start from, as heard, settling to the model's from the handover. */
  rpm: number;
}

/**
 * The car's sound, from recordings: the engine starting, then running as loops recorded at five speeds,
 * cross-faded by the revs and each played in stretches from random points of it, and on a stage the tyres (placed where the wheels are, as the camera hears them)
 * and the wind. The numbers are in `mix.ts`; the files, and how they were made, in `public/sound/CREDITS.md`
 * and `scripts/sounds.mjs`. Nothing is fetched until the page is first touched, nor decoded until the sound
 * is first turned on. The sound button and the duck turn everything down together.
 */
export class CarSound {
  private ctx: AudioContext | null = null;
  private volume: GainNode | null = null;
  /** Between the volume and the speakers: turned down while the co-driver speaks. */
  private duckGain: GainNode | null = null;
  private engine: EngineGraph | null = null;
  private road: RoadGraph | null = null;
  private starting: Starting | null = null;
  /** Whether the sound is meant to be on: it comes back with the tab only if it was. */
  private wanted = false;
  /** Turned on before the engine's recordings were ready: it starts when they are. */
  private waitingToStart = false;
  private sleeping = 0;
  /** The last value each parameter was sent towards, so an unchanged one is not sent again every frame. */
  private readonly sent = new Map<AudioParam, number>();

  constructor(private readonly state: EngineState) {}

  static get supported(): boolean {
    return AudioContextClass() !== undefined;
  }

  /** Starts fetching the recordings, without playing or decoding anything. For the first touch of the page. */
  preload(): void {
    for (const file of FILES) bytesOf(file).catch(() => undefined);
  }

  /** Must be called from a click or key press: browsers block audio otherwise. Turning it on starts the engine. */
  setRunning(on: boolean): boolean {
    if (!this.ctx) this.build();
    const { ctx, volume } = this;
    if (!ctx || !volume) return false;
    this.wanted = on;
    window.clearTimeout(this.sleeping);
    if (on) {
      if (!document.hidden) void ctx.resume();
      volume.gain.cancelScheduledValues(ctx.currentTime);
      volume.gain.setTargetAtTime(VOLUME, ctx.currentTime, 0.02);
      this.ignite();
    } else {
      volume.gain.cancelScheduledValues(ctx.currentTime);
      volume.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      this.waitingToStart = false;
      // Once quiet, the audio thread sleeps until the sound is wanted again.
      this.sleeping = window.setTimeout(() => {
        if (!this.wanted) void ctx.suspend();
      }, SLEEP_AFTER * 1000);
    }
    return true;
  }

  /** Turn the engine down a little while something else needs to be heard, such as the co-driver. */
  duck(on: boolean): void {
    if (!this.ctx || !this.duckGain) return;
    this.duckGain.gain.setTargetAtTime(on ? 0.55 : 1, this.ctx.currentTime, on ? 0.06 : 0.25);
  }

  /** Follow the engine's and the road's state. Call once per frame. */
  update(): void {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running') return;
    if (this.engine) this.updateEngine(ctx, this.engine);
    if (this.road) this.updateRoad(ctx, this.road);
  }

  private build(): void {
    const Context = AudioContextClass();
    if (!Context) return;
    const ctx = new Context();
    const volume = ctx.createGain();
    volume.gain.value = 0;
    const duckGain = ctx.createGain();
    volume.connect(duckGain).connect(ctx.destination);
    Object.assign(this, { ctx, volume, duckGain });
    // In a hidden tab the frames stop, so the engine would hold its last note: the audio thread sleeps instead.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void ctx.suspend();
      else if (this.wanted) void ctx.resume();
    });
    void this.load(ctx, volume);
  }

  private async load(ctx: AudioContext, volume: GainNode): Promise<void> {
    const decode = async (file: string) => ctx.decodeAudioData(await bytesOf(file));
    try {
      const [start, ...layers] = await Promise.all([decode(recordings.start.file), ...recordings.engine.map((e) => decode(e.file))]);
      this.engine = this.buildEngine(ctx, volume, start!, layers);
      if (this.waitingToStart && this.wanted) this.ignite();
      const road = recordings.road;
      const [gravel, tarmac, water, skid, wind, splash] = await Promise.all([road.gravel, road.tarmac, road.water, road.skid, road.wind, recordings.splash].map((r) => decode(r.file)));
      this.road = this.buildRoad(ctx, volume, { gravel: gravel!, tarmac: tarmac!, water: water!, skid: skid! }, wind!, splash!);
    } catch (err) {
      console.warn('Engine sound unavailable:', err);
    }
  }

  /** A recording looping from a random point, so no two copies of it are in step. */
  private loop(ctx: AudioContext, buffer: AudioBuffer, seconds: number, to: AudioNode): Loop {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = recordings.margin;
    source.loopEnd = recordings.margin + seconds;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(to);
    source.start(ctx.currentTime, recordings.margin + Math.random() * seconds);
    return { source, gain };
  }

  private buildEngine(ctx: AudioContext, volume: GainNode, start: AudioBuffer, buffers: AudioBuffer[]): EngineGraph {
    const run = ctx.createGain();
    run.gain.value = 0;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.Q.value = 0.5;
    tone.frequency.value = 12000;
    const headers = ctx.createBiquadFilter();
    headers.type = 'lowshelf';
    headers.frequency.value = HEADER_HZ;
    headers.gain.value = 0;
    const natives = recordings.engine.map((e) => e.rpm);
    const level = ctx.createGain();
    // At the idle's volume from the first moment, for the start that is about to play through it.
    level.gain.value = engineTone(natives[0]!, false, natives[0]!).gain;
    run.connect(tone).connect(headers).connect(level).connect(volume);
    const layers = buffers.map((buffer, i): EngineLayer => {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(run);
      const layer: EngineLayer = { buffer, seconds: recordings.engine[i]!.loop, gain, playing: null, next: 0 };
      this.grain(ctx, layer, 1, ctx.currentTime);
      return layer;
    });
    return { layers, natives, run, tone, headers, level, start };
  }

  private buildRoad(ctx: AudioContext, volume: GainNode, beds: Record<TyreBed, AudioBuffer>, wind: AudioBuffer, splash: AudioBuffer): RoadGraph {
    const bus = ctx.createGain();
    bus.gain.value = ROAD_LEVEL;
    bus.connect(volume);
    const side = () => {
      const panner = Object.assign(ctx.createPanner(), { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 3, rolloffFactor: 0.8, maxDistance: 60 } as const);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 10000;
      filter.connect(panner).connect(bus);
      const each = {} as Record<TyreBed, TyreLoop>;
      for (const bed of TYRE_BEDS) each[bed] = { ...this.loop(ctx, beds[bed], recordings.road[bed].loop, filter), drift: nextDrift(Math.random), driftUntil: 0 };
      return { panner, filter, beds: each };
    };
    // Each side has its own copies, started at different points, so the two sides are not one sound twice.
    const sides = [side(), side()];
    const windLoop = { ...this.loop(ctx, wind, recordings.road.wind.loop, bus), drift: nextDrift(Math.random), driftUntil: 0 };
    return { sides, wind: windLoop, splash, surface: null, skidding: false };
  }

  /** Start the next stretch of an engine loop, from a random point of it, at `rate`, cross-fading from the one playing. */
  private grain(ctx: AudioContext, layer: EngineLayer, rate: number, now: number): void {
    const { offset, length } = nextGrain(Math.random, layer.seconds);
    const source = ctx.createBufferSource();
    source.buffer = layer.buffer;
    source.loop = true;
    source.loopStart = recordings.margin;
    source.loopEnd = recordings.margin + layer.seconds;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    source.connect(gain).connect(layer.gain);
    source.start(now, recordings.margin + offset);
    if (layer.playing) {
      gain.gain.value = 0;
      gain.gain.setValueCurveAtTime(FADE_IN, now, GRAIN.fade);
      const { source: old, fade: out } = layer.playing;
      out.gain.cancelScheduledValues(now);
      out.gain.setValueCurveAtTime(FADE_OUT, now, GRAIN.fade);
      old.stop(now + GRAIN.fade + 0.02);
      this.sent.delete(old.playbackRate);
    }
    layer.playing = { source, fade: gain };
    layer.next = now + length / rate;
  }

  /** Play the start, unless the engine's recordings are not ready yet: then as soon as they are. */
  private ignite(): void {
    const { ctx, engine } = this;
    if (!ctx || !engine) {
      this.waitingToStart = true;
      return;
    }
    this.waitingToStart = false;
    this.starting?.source.stop();
    const shape = startShape(Math.random);
    const at = ctx.currentTime + 0.02;
    const handover = at + (recordings.start.settled - shape.offset) / shape.rate;
    const source = ctx.createBufferSource();
    source.buffer = engine.start;
    source.playbackRate.value = shape.rate;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    // The crank fades in and the catch rises to full, as `startGain` has it.
    gain.gain.setValueCurveAtTime(Float32Array.from({ length: 48 }, (_, i) => startGain((i / 47) * shape.full, shape)), at, shape.full);
    source.connect(gain).connect(engine.tone);
    source.start(at, shape.offset);
    // The loops go quiet until the recording has settled, then the two cross over.
    engine.run.gain.cancelScheduledValues(ctx.currentTime);
    engine.run.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
    this.starting = { at, handover, shape, source, gain, rpm: recordings.start.rpm * shape.rate };
    this.handOver(handover);
  }

  /** Cross from the start's recording to the loops at `when`, at equal power. */
  private handOver(when: number): void {
    const { engine, starting } = this;
    if (!engine || !starting) return;
    const steps = 24;
    const out = Float32Array.from({ length: steps }, (_, i) => Math.cos(((i / (steps - 1)) * Math.PI) / 2));
    const into = Float32Array.from({ length: steps }, (_, i) => Math.sin(((i / (steps - 1)) * Math.PI) / 2));
    starting.gain.gain.cancelScheduledValues(when);
    starting.gain.gain.setValueCurveAtTime(out, when, START.handover);
    engine.run.gain.cancelScheduledValues(when);
    engine.run.gain.setValueCurveAtTime(into, when, START.handover);
    starting.source.stop(when + START.handover + 0.05);
    starting.handover = when;
  }

  /** Glide a parameter towards `value`, unless it is already heading there. */
  private glide(param: AudioParam, value: number, seconds: number, at: number): void {
    const last = this.sent.get(param);
    if (last !== undefined && Math.abs(value - last) <= Math.abs(last) * 1e-3 + 1e-5) return;
    this.sent.set(param, value);
    param.setTargetAtTime(value, at, seconds);
  }

  private updateEngine(ctx: AudioContext, engine: EngineGraph): void {
    const now = ctx.currentTime;
    const { state, starting } = this;
    const idle = engine.natives[0]!;
    let rpm = heardRpm(state.rpm, idle);
    if (starting) {
      // A press of the throttle once the engine has caught brings the loops in at once.
      if (state.throttle && now < starting.handover && now > starting.at + starting.shape.full) {
        starting.rpm = idle;
        this.handOver(now);
      }
      // From the handover the loops' revs settle from where the recording left off to the model's.
      const since = now - starting.handover;
      rpm += (starting.rpm - heardRpm(IDLE_RPM, idle)) * (since < 0 ? 1 : Math.exp(-since / START.settle));
      if (since > 6 * START.settle) this.starting = null;
    }
    const weights = layerWeights(rpm, engine.natives);
    engine.layers.forEach((layer, i) => {
      const rate = rpm / engine.natives[i]!;
      this.glide(layer.gain.gain, weights[i]!, 0.04, now);
      // A silent loop keeps its stretch: only one being heard needs new ones.
      if (weights[i]! > 1e-3 && now >= layer.next) this.grain(ctx, layer, rate, now);
      if (layer.playing) this.glide(layer.playing.source.playbackRate, rate, 0.03, now);
    });
    const tone = engineTone(rpm, state.throttle, idle);
    this.glide(engine.level.gain, tone.gain, state.throttle ? 0.06 : 0.12, now);
    this.glide(engine.tone.frequency, tone.cutoff, state.throttle ? 0.05 : 0.15, now);
    this.glide(engine.headers.gain, state.mode === 'equal' ? EQUAL_HEADERS_DB : 0, 0.1, now);
  }

  private updateRoad(ctx: AudioContext, road: RoadGraph): void {
    const now = ctx.currentTime;
    const at = this.state.road;
    const mix = roadMix(at);
    const surface = at?.surface ?? null;
    const changed = surface !== road.surface;
    const skidding = mix.level.skid > 0.05;
    // Going into water: a splash, louder the faster.
    if (at && surface === 'water' && road.surface !== null && road.surface !== 'water' && at.speed > 1) this.splash(ctx, road, at.speed);
    road.sides.forEach((side, s) => {
      if (at) this.place(side.panner, s === 0 ? at.left : at.right, now);
      this.glide(side.filter.frequency, mix.cutoff, changed ? 0.05 : 0.2, now);
      for (const bed of TYRE_BEDS) {
        const loop = side.beds[bed];
        if (now >= loop.driftUntil) {
          loop.drift = nextDrift(Math.random);
          loop.driftUntil = now + loop.drift.after;
        }
        const target = mix.level[bed] * loop.drift.gain;
        const current = this.sent.get(loop.gain.gain) ?? 0;
        // A new surface or a new skid comes in with an attack of its own; the rest follow the speed smoothly.
        const fresh = (changed && target > current) || (bed === 'skid' && skidding && !road.skidding);
        const seconds = target < current ? VARIATION.release / 3 : fresh ? attackTime(Math.random) / 3 : 0.08;
        this.glide(loop.gain.gain, target, seconds, now);
        this.glide(loop.source.playbackRate, (bed === 'skid' ? 1 : mix.rate) * (1 + loop.drift.rate), 0.4, now);
      }
    });
    const { wind } = road;
    if (now >= wind.driftUntil) {
      wind.drift = nextDrift(Math.random);
      wind.driftUntil = now + wind.drift.after;
    }
    this.glide(wind.gain.gain, mix.level.wind * wind.drift.gain, 0.3, now);
    this.glide(wind.source.playbackRate, mix.windRate * (1 + wind.drift.rate), 0.5, now);
    road.surface = surface;
    road.skidding = skidding;
  }

  /** The splash going into water: one recording, heard from both sides of the car. */
  private splash(ctx: AudioContext, road: RoadGraph, speed: number): void {
    const { gain: level, rate } = splashOf(speed, Math.random);
    const source = ctx.createBufferSource();
    source.buffer = road.splash;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = level * Math.SQRT1_2;
    source.connect(gain);
    for (const side of road.sides) gain.connect(side.filter);
    source.start(ctx.currentTime, Math.random() * 0.05);
  }

  /** Put a panner where the listener hears something from. */
  private place(panner: PannerNode, at: Heard, now: number): void {
    if (!panner.positionX) {
      // Older Safari has only the method.
      (panner as PannerNode & { setPosition(x: number, y: number, z: number): void }).setPosition(at.x, at.y, at.z);
      return;
    }
    this.glide(panner.positionX, at.x, 0.03, now);
    this.glide(panner.positionY, at.y, 0.03, now);
    this.glide(panner.positionZ, at.z, 0.03, now);
  }
}
