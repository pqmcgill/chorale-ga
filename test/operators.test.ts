import { expect, test } from 'bun:test';
import { tournament, crossoverBeats, mutateChorale, type MutationRates } from '../src/core/operators';
import { mulberry32, randomChorale, type GenConfig } from '../src/core/random';
import { VOICE_RANGES, getBeatPitches, numBeats } from '../src/core/types';
import { isDiatonicMidi, pc } from '../src/core/theory';

const CFG: GenConfig = {
  key: { tonic: 0, mode: 'major' },
  beats: 8,
  phraseEndBeats: [7],
  slotsPerBeat: 2,
  beatsPerBar: 4,
};
const RATES: MutationRates = { nudge: 1, rerandomize: 0.5, revoice: 0.5 }; // aggressive for testing

test('tournament picks the lowest score among its sampled contestants', () => {
  const scores = [50, 10, 40, 30];
  // stub RNG yielding picks 0, 3, 2 -> scores 50, 30, 40 -> winner index 3
  // (tournament samples WITH replacement, so a seeded-RNG "always finds the
  // global best" assertion would be flaky by construction)
  const seq = [0.0, 0.9, 0.6];
  let i = 0;
  const rng = () => seq[i++ % seq.length];
  expect(tournament(scores, 3, rng)).toBe(3);
});

test('tournament always returns a valid index', () => {
  const rng = mulberry32(3);
  const scores = [50, 10, 40, 30];
  for (let t = 0; t < 50; t++) {
    const w = tournament(scores, 3, rng);
    expect(w).toBeGreaterThanOrEqual(0);
    expect(w).toBeLessThan(4);
  }
});

test('crossoverBeats splices beats and keeps chorale shape', () => {
  const rng = mulberry32(5);
  const a = randomChorale(CFG, mulberry32(1));
  const b = randomChorale(CFG, mulberry32(2));
  const child = crossoverBeats(a, b, rng);
  expect(numBeats(child)).toBe(8);
  // every beat comes wholesale from one parent
  for (let beat = 0; beat < 8; beat++) {
    const cp = getBeatPitches(child, beat);
    const fromA = JSON.stringify(cp) === JSON.stringify(getBeatPitches(a, beat));
    const fromB = JSON.stringify(cp) === JSON.stringify(getBeatPitches(b, beat));
    expect(fromA || fromB).toBe(true);
  }
});

test('mutateChorale keeps pitches diatonic, in range, and homorhythmic; parent untouched', () => {
  const parent = randomChorale(CFG, mulberry32(9));
  const before = JSON.stringify(parent);
  const child = mutateChorale(parent, RATES, mulberry32(10));
  expect(JSON.stringify(parent)).toBe(before);
  expect(JSON.stringify(child)).not.toBe(before); // aggressive rates guarantee change
  for (let beat = 0; beat < 8; beat++) {
    const ps = getBeatPitches(child, beat); // throws if homorhythm broken
    ps.forEach((m, v) => {
      expect(m).toBeGreaterThanOrEqual(VOICE_RANGES[v][0]);
      expect(m).toBeLessThanOrEqual(VOICE_RANGES[v][1]);
      expect(isDiatonicMidi(m, CFG.key)).toBe(true);
    });
  }
});

test('revoice preserves pitch classes', () => {
  const parent = randomChorale(CFG, mulberry32(11));
  const child = mutateChorale(parent, { nudge: 0, rerandomize: 0, revoice: 1 }, mulberry32(12));
  for (let beat = 0; beat < 8; beat++) {
    const pa = getBeatPitches(parent, beat).map(pc).sort();
    const pb = getBeatPitches(child, beat).map(pc).sort();
    expect(pb).toEqual(pa);
  }
});
