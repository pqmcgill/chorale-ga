import { expect, test } from 'bun:test';
import {
  nonharmonicSonority, badDoubling, incompleteTriad, retrogression, sixFourMisuse,
} from '../src/core/rules/harmony';
import type { RuleInput } from '../src/core/rules/types';
import { annotateSlices } from '../src/core/annotate';
import { sliceChorale } from '../src/core/slicer';
import { fromBeats, type BeatPitches, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };

function input(beats: BeatPitches[]): RuleInput {
  const c = fromBeats(C, beats, [beats.length - 1]);
  const slices = sliceChorale(c);
  return { slices, anns: annotateSlices(slices, C), key: C };
}

test('nonharmonicSonority flags unmatchable slices', () => {
  expect(nonharmonicSonority(input([[72, 66, 60, 48]])).length).toBe(1);
  expect(nonharmonicSonority(input([[76, 67, 60, 48]])).length).toBe(0);
});

test('badDoubling flags doubled leading tone', () => {
  // G major chord with two Bs: B4 B3 G3 G2
  const vs = badDoubling(input([[71, 59, 55, 43]]));
  expect(vs.some((v) => v.amount === 2)).toBe(true);
});

test('badDoubling flags doubled non-leading-tone third at 0.5', () => {
  // IV in C major with doubled third A: F5 A4 A3 F2
  const vs = badDoubling(input([[77, 69, 57, 41]]));
  expect(vs.some((v) => v.amount === 0.5)).toBe(true);
  expect(vs.some((v) => v.amount === 2)).toBe(false);
});

test('incompleteTriad flags missing fifth', () => {
  const vs = incompleteTriad(input([[72, 64, 60, 48]])); // C E C C
  expect(vs.length).toBe(1);
  expect(vs[0].amount).toBe(0.5);
});

test('incompleteTriad flags missing third', () => {
  const vs = incompleteTriad(input([[72, 67, 60, 48]])); // C G C C
  expect(vs.length).toBe(1);
  expect(vs[0].amount).toBe(1);
});

test('retrogression flags V->IV but not IV->V', () => {
  const vToIv = input([[74, 67, 59, 43], [72, 65, 57, 41]]); // V then IV
  expect(retrogression(vToIv).length).toBe(1);
  const ivToV = input([[72, 65, 57, 41], [74, 67, 59, 43]]);
  expect(retrogression(ivToV).length).toBe(0);
});

test('sixFourMisuse: I64 before V is fine, stranded 64 is not', () => {
  const cadential = input([[72, 64, 60, 43], [74, 67, 59, 43]]); // C/G then V
  expect(sixFourMisuse(cadential).length).toBe(0);
  const stranded = input([[72, 64, 60, 43], [76, 67, 60, 48]]); // C/G then I
  expect(sixFourMisuse(stranded).length).toBe(1);
});
