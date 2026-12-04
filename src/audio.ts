export type BeatSound = 'tick' | 'bell';
export interface RhythmConfig {
  bpm: number;
  beats: number;
  division: number;
  pattern: BeatSound[];
  bell: boolean;
}
export interface BeatEvent {
  time: number;
  beat: number;
  ordinal: number;
  sub: number;
  sound: string;
  bpm: number;
  division: number;
  beats: number;
}

export class AudioEngine {
  context?: AudioContext;
  private node?: AudioWorkletNode;
  private gain?: GainNode;
  private initializing?: Promise<void>;
  private generation = 0;
  private running = false;
  private events: BeatEvent[] = [];
  onInterrupted?: () => void;

  async initialize() {
    if (this.node) return;
    if (!this.initializing)
      this.initializing = (async () => {
        this.context = new AudioContext({ latencyHint: 'interactive' });
        // Resume during the user's gesture, before loading the worklet module.
        await this.context.resume();
        await this.context.audioWorklet.addModule(
          `${import.meta.env.BASE_URL}audio/metronome-processor.js`,
        );
        this.node = new AudioWorkletNode(this.context, 'tempo-metronome', {
          outputChannelCount: [1],
        });
        this.gain = this.context.createGain();
        this.gain.gain.value = 0;
        this.node.connect(this.gain).connect(this.context.destination);
        this.node.port.onmessage = ({ data }: MessageEvent<BeatEvent>) => {
          if (this.running) {
            // requestAnimationFrame pauses in hidden tabs; keep visual history bounded.
            if (this.events.length >= 128) this.events.shift();
            this.events.push(data);
          }
        };
        this.node.onprocessorerror = () => {
          this.stop();
          this.onInterrupted?.();
        };
        this.context.onstatechange = () => {
          if (this.running && this.context?.state !== 'running') {
            this.running = false;
            this.events = [];
            this.node?.port.postMessage({ type: 'stop' });
            this.onInterrupted?.();
          }
        };
      })().catch(async (error) => {
        await this.context?.close();
        this.context = undefined;
        this.node = undefined;
        this.initializing = undefined;
        throw error;
      });
    return this.initializing;
  }
  async start(config: RhythmConfig, volume: number) {
    const generation = ++this.generation;
    await this.initialize();
    if (generation !== this.generation) return false;
    await this.context!.resume();
    if (generation !== this.generation) return false;
    this.events = [];
    this.running = true;
    this.configure(config);
    this.setVolume(volume);
    this.node!.port.postMessage({ type: 'start' });
    return true;
  }
  stop() {
    const generation = ++this.generation;
    this.running = false;
    this.events = [];
    this.node?.port.postMessage({ type: 'stop' });
    if (this.context && this.gain) {
      this.gain.gain.setTargetAtTime(0, this.context.currentTime, 0.005);
      window.setTimeout(() => {
        if (generation === this.generation) void this.context?.suspend();
      }, 40);
    }
  }
  configure(config: RhythmConfig) {
    this.node?.port.postMessage({ type: 'configure', config });
  }
  setVolume(volume: number) {
    if (this.context && this.gain)
      this.gain.gain.setTargetAtTime(volume / 100, this.context.currentTime, 0.015);
  }
  audibleTime() {
    if (!this.context) return 0;
    const stamp = this.context.getOutputTimestamp?.();
    if (stamp?.contextTime && stamp.performanceTime) {
      return Math.min(
        this.context.currentTime,
        stamp.contextTime + (performance.now() - stamp.performanceTime) / 1000,
      );
    }
    return this.context.currentTime - (this.context.outputLatency || this.context.baseLatency || 0);
  }
  consumeEvents(time: number) {
    let latest: BeatEvent | undefined;
    while (this.events.length && this.events[0].time <= time) latest = this.events.shift();
    return latest;
  }
}
