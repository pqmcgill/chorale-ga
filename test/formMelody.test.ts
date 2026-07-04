import { expect, test } from 'bun:test';
import { startOnTonic, cadences } from '../src/core/rules/form';
import { sopranoDullness, sopranoShape } from '../src/core/rules/melody';
import type { RuleInput } from '../src/core/rules/types';
import { annotateSlices } from '../src/core/annotate';
import { sliceChorale } from '../src/core/slicer';
import { fromBeats, type BeatPitches, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };

function input(beats: BeatPitches[], phraseEnds?: number[]): RuleInput {
  const c = fromBeats(C, beats, phraseEnds ?? [beats.length - 1]);
  const slices = sliceChorale(c);
  return { slices, anns: annotateSlices(slices, C), key: C };
}

const I: BeatPitches = [76, 67, 60, 48];
const IV: BeatPitches = [77, 69, 60, 41];
const V: BeatPitches = [74, 67, 59, 43];
const Iend: BeatPitches = [72, 67, 64, 48]; // C5 soprano

test('startOnTonic passes on I, fails on V', () => {
  expect(startOnTonic(input([I, V])).length).toBe(0);
  expect(startOnTonic(input([V, I])).length).toBe(1);
});

test('cadences: authentic final cadence is clean', () => {
  const vs = cadences(input([I, IV, V, Iend]));
  expect(vs.length).toBe(0);
});

test('cadences: phrase ending without a cadence is flagged', () => {
  const vs = cadences(input([I, IV, I, IV])); // ends IV after I
  expect(vs.length).toBeGreaterThanOrEqual(1);
});

test('cadences: final soprano not on tonic costs 0.2', () => {
  const vs = cadences(input([I, IV, V, I])); // final soprano E5
  expect(vs.some((v) => v.amount === 0.2)).toBe(true);
});

test('sopranoDullness penalizes repeats and narrow range', () => {
  const vs = sopranoDullness(input([[72, 67, 60, 48], [72, 65, 57, 41], [72, 67, 59, 43], [72, 67, 64, 48]]));
  const repeats = vs.filter((v) => v.amount === 0.5);
  expect(repeats.length).toBe(3);
  expect(vs.some((v) => v.note.includes('range'))).toBe(true);
});

test('sopranoShape rewards steps and penalizes repeated climax', () => {
  const vs = sopranoShape(input([[72, 67, 60, 48], [74, 65, 57, 41], [76, 67, 59, 43], [76, 67, 64, 48]]));
  expect(vs.filter((v) => v.amount === -0.1).length).toBe(2); // two stepwise moves
  expect(vs.some((v) => v.amount === 0.5)).toBe(true);        // climax E5 twice
});
