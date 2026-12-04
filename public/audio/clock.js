// Pure sample-frame clock, shared by the audio worklet and timing tests.
export class RhythmClock {
  constructor(sampleRate) {
    this.sampleRate = sampleRate;
    this.config = {
      bpm: 120,
      beats: 4,
      division: 1,
      pattern: ['tick', 'tick', 'tick', 'bell'],
      bell: true,
    };
    this.pending = null;
    this.running = false;
    this.nextFrame = 0;
    this.beat = 0;
    this.ordinal = 0;
    this.sub = 0;
  }
  configure(config) {
    const clean = {
      bpm: Math.max(30, Math.min(300, Number(config.bpm) || 120)),
      beats: Math.max(1, Math.min(12, Math.round(Number(config.beats) || 4))),
      division: [1, 2, 3, 4].includes(config.division) ? config.division : 1,
      pattern: Array.isArray(config.pattern)
        ? config.pattern.slice(0, 12).map((sound) => (sound === 'bell' ? 'bell' : 'tick'))
        : this.config.pattern,
      bell: config.bell !== false,
    };
    if (this.running) this.pending = clean;
    else this.config = clean;
  }
  start(frame) {
    if (this.pending) {
      this.config = this.pending;
      this.pending = null;
    }
    this.beat = 0;
    this.ordinal = 0;
    this.sub = 0;
    this.nextFrame = frame;
    this.running = true;
  }
  stop() {
    this.running = false;
  }
  tick(frame) {
    if (!this.running || frame + 1e-7 < this.nextFrame) return null;
    if (this.sub === 0 && this.pending) {
      this.config = this.pending;
      this.pending = null;
      this.beat %= this.config.beats;
    }
    const configured = this.config.pattern[this.beat] || 'tick';
    const sound = this.sub ? 'sub' : configured === 'bell' && this.config.bell ? 'bell' : 'tick';
    const event = {
      frame,
      beat: this.beat,
      ordinal: this.ordinal,
      sub: this.sub,
      sound,
      bpm: this.config.bpm,
      division: this.config.division,
      beats: this.config.beats,
    };
    this.nextFrame += (this.sampleRate * 60) / this.config.bpm / this.config.division;
    this.sub++;
    if (this.sub >= this.config.division) {
      this.sub = 0;
      this.ordinal++;
      this.beat = (this.beat + 1) % this.config.beats;
    }
    return event;
  }
}
