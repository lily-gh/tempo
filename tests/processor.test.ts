import { expect, it, vi } from 'vitest';

it('renders actual audio with exact beat intervals, finite samples, and immediate stop', async () => {
  let Processor: any;
  vi.stubGlobal('sampleRate', 48000);
  vi.stubGlobal('currentFrame', 0);
  vi.stubGlobal(
    'AudioWorkletProcessor',
    class {
      port = { onmessage: null, postMessage: vi.fn() };
    },
  );
  vi.stubGlobal('registerProcessor', (_name: string, processor: any) => {
    Processor = processor;
  });
  try {
    await import('../public/audio/metronome-processor.js');
    const processor = new Processor();
    processor.port.onmessage({ data: { type: 'start' } });
    const audio = new Float32Array(96000);
    for (let frame = 0; frame < audio.length; frame += 128) {
      vi.stubGlobal('currentFrame', frame);
      const chunk = audio.subarray(frame, Math.min(frame + 128, audio.length));
      processor.process([], [[chunk]]);
    }
    const events = processor.port.postMessage.mock.calls.map((call: any[]) => call[0]);
    expect(events.map((e: any) => e.frame)).toEqual([1681, 25681, 49681, 73681]);
    expect(events.map((e: any) => e.sound)).toEqual(['tick', 'tick', 'tick', 'bell']);
    expect(audio.every(Number.isFinite)).toBe(true);
    expect(audio.slice(0, 1681).every((v) => v === 0)).toBe(true);
    for (const event of events)
      expect(audio.slice(event.frame + 1, event.frame + 100).some((v) => Math.abs(v) > 0.05)).toBe(
        true,
      );
    expect(Math.max(...audio.slice(73681, 78000))).toBeLessThan(1);
    processor.port.onmessage({ data: { type: 'stop' } });
    const stopped = new Float32Array(128);
    processor.process([], [[stopped]]);
    expect(stopped.every((v) => v === 0)).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});
