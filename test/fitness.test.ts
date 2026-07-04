import { expect, test } from 'bun:test';
import { RULES, defaultWeights } from '../src/core/rules';
import { evaluate } from '../src/core/fitness';
import { fromBeats, type BeatPitches, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };

test('registry has 16 rules with unique ids and positive default weights', () => {
  expect(RULES.length).toBe(16);
  expect(new Set(RULES.map((r) => r.id)).size).toBe(16);
  for (const r of RULES) {
    expect(r.defaultWeight).toBeGreaterThan(0);
    expect(r.maxWeight).toBeGreaterThanOrEqual(r.defaultWeight);
  }
});

test('evaluate sums weighted violations and reports every rule in byRule', () => {
  // Deliberate parallel octave T/B plus otherwise-clean chords
  const beats: BeatPitches[] = [[76, 67, 60, 48], [74, 65, 62, 50]];
  const ev = evaluate(fromBeats(C, beats, [1]), defaultWeights());
  expect(Object.keys(ev.byRule).sort()).toEqual(RULES.map((r) => r.id).sort());
  expect(ev.byRule.parallelPerfects).toBe(10); // 1 violation x weight 10
  expect(ev.score).toBeGreaterThan(0);
  const sum = Object.values(ev.byRule).reduce((a, b) => a + b, 0);
  expect(ev.score).toBeCloseTo(sum, 6);
});

test('a weight of zero disables a rule', () => {
  const beats: BeatPitches[] = [[76, 67, 60, 48], [74, 65, 62, 50]];
  const w = { ...defaultWeights(), parallelPerfects: 0 };
  const ev = evaluate(fromBeats(C, beats, [1]), w);
  expect(ev.byRule.parallelPerfects).toBe(0);
});
