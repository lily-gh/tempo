import { RhythmClock } from './clock.js';

class MetronomeProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.clock = new RhythmClock(sampleRate);
    // Generate sound buffers once; the render loop only mixes existing samples.
    this.sounds = [this.click(1800, 0.035, 0.46), this.bell(), this.click(1250, 0.025, 0.18)];
    this.positions = new Int32Array(24).fill(-1);
    this.types = new Uint8Array(24);
    this.voice = 0;
    this.port.onmessage = ({ data }) => {
      if (data.type === 'configure') this.clock.configure(data.config);
      if (data.type === 'start') this.clock.start(currentFrame + Math.ceil(sampleRate * 0.035));
      if (data.type === 'stop') {
        this.clock.stop();
        this.positions.fill(-1);
      }
    };
  }
  click(freq, duration, level) {
    return Float32Array.from({ length: Math.ceil(sampleRate * duration) }, (_, i) => {
      const t = i / sampleRate;
      return Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 150) * Math.min(1, t * 2500) * level;
    });
  }
  bell() {
    return Float32Array.from({ length: Math.ceil(sampleRate * 0.6) }, (_, i) => {
      const t = i / sampleRate;
      return (
        (Math.sin(2 * Math.PI * 1318.51 * t) * Math.exp(-t * 12) +
          0.35 * Math.sin(2 * Math.PI * 2637.02 * t) * Math.exp(-t * 21) +
          0.15 * Math.sin(2 * Math.PI * 3700 * t) * Math.exp(-t * 30)) *
        Math.min(1, t * 2200) *
        0.34
      );
    });
  }
  process(_inputs, outputs) {
    const output = outputs[0][0];
    for (let i = 0; i < output.length; i++) {
      const event = this.clock.tick(currentFrame + i);
      if (event) {
        this.types[this.voice] = event.sound === 'bell' ? 1 : event.sound === 'sub' ? 2 : 0;
        this.positions[this.voice] = 0;
        this.voice = (this.voice + 1) % this.positions.length;
        this.port.postMessage({ ...event, time: event.frame / sampleRate });
      }
      let value = 0;
      for (let v = 0; v < this.positions.length; v++) {
        const pos = this.positions[v];
        if (pos < 0) continue;
        const sound = this.sounds[this.types[v]];
        value += sound[pos];
        this.positions[v] = pos + 1 < sound.length ? pos + 1 : -1;
      }
      output[i] = value;
    }
    return true;
  }
}
registerProcessor('tempo-metronome', MetronomeProcessor);
