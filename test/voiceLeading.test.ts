import { expect, test } from 'bun:test';
import {
  parallelPerfects, hiddenPerfects, voiceCrossing, voiceOverlap,
  spacing, melodicLeaps, tendencyResolution,
} from '../src/core/rules/voiceLeading';
import type { RuleInput } from '../src/core/rules/types';
import { annotateSlices } from '../src/core/annotate';
import { sliceChorale } from '../src/core/slicer';
import { fromBeats, type BeatPitches, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };

function input(beats: BeatPitches[], key: Key = C): RuleInput {
  const c = fromBeats(key, beats, [beats.length - 1]);
  const slices = sliceChorale(c);
  return { slices, anns: annotateSlices(slices, key), key };
}

test('parallel octaves between tenor and bass are flagged', () => {
  const vs = parallelPerfects(input([[76, 67, 60, 48], [74, 65, 62, 50]]));
  expect(vs.length).toBe(1);
  expect(vs[0].voices).toEqual([2, 3]);
});

test('parallel fifths between soprano and alto are flagged', () => {
  const vs = parallelPerfects(input([[72, 65, 60, 48], [74, 67, 60, 48]]));
  expect(vs.some((v) => v.voices[0] === 0 && v.voices[1] === 1)).toBe(true);
});

test('contrary motion into an octave is NOT parallel', () => {
  // S up E5->F5, B down C3->F2 arriving at compound octave F-F
  const vs = parallelPerfects(input([[76, 67, 60, 48], [77, 69, 60, 41]]));
  expect(vs.length).toBe(0);
});

test('hidden octave: outer voices similar motion, soprano leaps', () => {
  // S G4->C5 (leap +5), B E3->C3? similar means same direction: use B C3->C4? both up into octave C
  const vs = hiddenPerfects(input([[67, 64, 60, 52], [72, 64, 60, 48]]));
  // S 67->72 leap up, B 52->48 down = contrary -> no violation
  expect(vs.length).toBe(0);
  const vs2 = hiddenPerfects(input([[67, 62, 55, 41], [72, 64, 60, 48]]));
  // S 67->72 (+5 leap), B 41->48 (+7) similar, arrive C5/C3 = P8 -> violation
  // (prev outer interval 67-41 is NOT perfect, so this isn't a parallel)
  expect(vs2.length).toBe(1);
});

test('voice crossing flagged when alto above soprano', () => {
  const vs = voiceCrossing(input([[64, 67, 60, 48]]));
  expect(vs.length).toBe(1);
  expect(vs[0].voices).toEqual([0, 1]);
});

test('voice overlap flagged when alto moves above previous soprano', () => {
  const vs = voiceOverlap(input([[67, 64, 60, 48], [72, 69, 60, 48]]));
  expect(vs.some((v) => v.voices.includes(1))).toBe(true); // alto 69 > prev soprano 67
});

test('spacing flags S-A gap wider than an octave', () => {
  const vs = spacing(input([[79, 66, 60, 48]]));
  expect(vs.length).toBe(1);
});

test('melodicLeaps: big leap penalized, leap-return rewarded', () => {
  // Alto leaps a 10th: G3(55) -> B4(71) = +16 -> amount 2
  const big = melodicLeaps(input([[76, 55, 48, 40], [77, 71, 48, 40]]));
  expect(big.find((v) => v.voices[0] === 1)?.amount).toBe(2);
  // Soprano leap up P5 then step back down -> one reward entry -0.5
  const rew = melodicLeaps(input([[67, 60, 55, 48], [74, 60, 55, 48], [72, 60, 55, 48]]));
  expect(rew.some((v) => v.amount === -0.5 && v.voices[0] === 0)).toBe(true);
});

test('tendencyResolution: unresolved leading tone in V->I flagged, resolved is clean', () => {
  // V7: D5 F4 B3 G2 -> I: C5 E4 C4 C3. B3->C4 resolves, F4->E4 resolves.
  const good = tendencyResolution(input([[74, 65, 59, 43], [72, 64, 60, 48]]));
  expect(good.length).toBe(0);
  // B3 jumps down to G3 instead: unresolved leading tone
  const bad = tendencyResolution(input([[74, 65, 59, 43], [72, 64, 55, 48]]));
  expect(bad.length).toBe(1);
  expect(bad[0].voices).toEqual([2]);
});
