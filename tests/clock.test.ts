import { describe, expect, it } from 'vitest';
import { RhythmClock } from '../public/audio/clock.js';

const config = {
  bpm: 120,
  beats: 4,
  division: 1,
  pattern: ['tick', 'tick', 'tick', 'bell'],
  bell: true,
};
function next(clock: RhythmClock) {
  return clock.tick(Math.max(0, Math.ceil(clock.nextFrame - 1e-7)))!;
}

describe('sample-frame rhythm clock', () => {
  it.each([44100, 48000, 96000])(
    'stays within one sample over 30 minutes at %i Hz',
    (sampleRate) => {
      const clock = new RhythmClock(sampleRate);
      clock.configure({ ...config, bpm: 137, division: 3, beats: 7 });
      clock.start(1000);
      const count = 30 * 137 * 3;
      for (let i = 0; i < count; i++) {
        const event = next(clock);
        const ideal = 1000 + (i * sampleRate * 60) / 137 / 3;
        expect(Math.abs(event.frame - ideal)).toBeLessThan(1.001);
        expect(event.beat).toBe(Math.floor(i / 3) % 7);
        expect(event.sub).toBe(i % 3);
        expect(event.ordinal).toBe(Math.floor(i / 3));
      }
    },
  );
  it('does not emit early or while stopped', () => {
    const clock = new RhythmClock(48000);
    expect(clock.tick(0)).toBeNull();
    clock.start(200);
    expect(clock.tick(199)).toBeNull();
    expect(clock.tick(200)?.beat).toBe(0);
    expect(clock.tick(201)).toBeNull();
    clock.stop();
    expect(clock.tick(24000)).toBeNull();
  });
  it('rings on the fourth beat and converts bell accents to ticks when disabled', () => {
    const clock = new RhythmClock(48000);
    clock.configure(config);
    clock.start(0);
    expect(Array.from({ length: 4 }, () => next(clock).sound)).toEqual([
      'tick',
      'tick',
      'tick',
      'bell',
    ]);
    clock.configure({ ...config, bell: false });
    expect(Array.from({ length: 4 }, () => next(clock).sound)).toEqual([
      'tick',
      'tick',
      'tick',
      'tick',
    ]);
  });
  it('preserves custom accents and converts legacy silent beats to ticks', () => {
    const clock = new RhythmClock(48000);
    clock.configure({ ...config, beats: 3, division: 2, pattern: ['bell', 'mute', 'tick'] });
    clock.start(0);
    expect(Array.from({ length: 6 }, () => next(clock).sound)).toEqual([
      'bell',
      'sub',
      'tick',
      'sub',
      'tick',
      'sub',
    ]);
  });
  it('applies tempo and subdivision edits on the next beat without duplicate ticks', () => {
    const clock = new RhythmClock(48000);
    clock.configure({ ...config, division: 2 });
    clock.start(0);
    expect(next(clock).frame).toBe(0);
    clock.configure({ ...config, bpm: 60, division: 3, beats: 3 });
    expect(next(clock)).toMatchObject({ frame: 12000, sub: 1, bpm: 120 });
    expect(next(clock)).toMatchObject({ frame: 24000, beat: 1, sub: 0, bpm: 60, division: 3 });
    expect(next(clock)).toMatchObject({ frame: 40000, beat: 1, sub: 1 });
    expect(next(clock)).toMatchObject({ frame: 56000, beat: 1, sub: 2 });
    expect(next(clock)).toMatchObject({ frame: 72000, beat: 2, sub: 0 });
  });
  it('restarts from beat one and handles extreme tempos with all subdivision choices', () => {
    for (const bpm of [30, 300])
      for (const division of [1, 2, 3, 4]) {
        const clock = new RhythmClock(48000);
        clock.configure({ ...config, bpm, division, beats: 12 });
        clock.start(0);
        for (let i = 0; i < 100; i++) next(clock);
        clock.stop();
        clock.start(123456);
        expect(next(clock)).toMatchObject({ beat: 0, sub: 0, frame: 123456 });
      }
  });
});
