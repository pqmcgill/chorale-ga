import { expect, test } from 'bun:test';
import { mulberry32, randInt, choice, randomChorale, type GenConfig } from '../src/core/random';
import { VOICE_RANGES, getBeatPitches, numBeats } from '../src/core/types';
import { isDiatonicMidi } from '../src/core/theory';

const CFG: GenConfig = {
  key: { tonic: 0, mode: 'major' },
  beats: 8,
  phraseEndBeats: [7],
  slotsPerBeat: 2,
  beatsPerBar: 4,
};

test('mulberry32 is deterministic per seed', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  const c = mulberry32(7);
  const seqA = [a(), a(), a()];
  expect(seqA).toEqual([b(), b(), b()]);
  expect(seqA).not.toEqual([c(), c(), c()]);
  for (const x of seqA) expect(x).toBeGreaterThanOrEqual(0);
});

test('randInt and choice stay in bounds', () => {
  const rng = mulberry32(1);
  for (let i = 0; i < 100; i++) {
    const n = randInt(rng, 3, 5);
    expect(n).toBeGreaterThanOrEqual(3);
    expect(n).toBeLessThanOrEqual(5);
  }
  expect(['x']).toContain(choice(rng, ['x']));
});

test('randomChorale: right shape, all pitches diatonic and in range', () => {
  const c = randomChorale(CFG, mulberry32(42));
  expect(numBeats(c)).toBe(8);
  for (let beat = 0; beat < 8; beat++) {
    const ps = getBeatPitches(c, beat);
    ps.forEach((m, v) => {
      expect(m).toBeGreaterThanOrEqual(VOICE_RANGES[v][0]);
      expect(m).toBeLessThanOrEqual(VOICE_RANGES[v][1]);
      expect(isDiatonicMidi(m, CFG.key)).toBe(true);
    });
  }
});
