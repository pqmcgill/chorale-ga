import { describe, expect, test } from 'bun:test';
import { sliceChorale } from '../src/core/slicer';
import { fromBeats, type Chorale, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };

test('homorhythmic chorale slices 1:1 with beats', () => {
  const c = fromBeats(C, [[76, 67, 60, 48], [77, 69, 60, 41]], [1]);
  const slices = sliceChorale(c);
  expect(slices.length).toBe(2);
  expect(slices[0].midi).toEqual([76, 67, 60, 48]);
  expect(slices[0].moved).toEqual([true, true, true, true]);
  expect(slices[0].beatStrength).toBe('strong'); // beat 0 of a 4/4 bar
  expect(slices[1].beatStrength).toBe('weak');
  expect(slices[1].isPhraseEnd).toBe(true);
  expect(slices[0].isPhraseEnd).toBe(false);
});

test('holds carry sounding pitch; only onsetting voices are marked moved', () => {
  const c = fromBeats(C, [[76, 67, 60, 48], [77, 69, 60, 41]], [1]);
  // give the soprano an off-beat eighth note: slot 1 becomes an onset
  c.voices[0][1] = { kind: 'onset', midi: 74 };
  const slices = sliceChorale(c);
  expect(slices.length).toBe(3);
  expect(slices[1].slot).toBe(1);
  expect(slices[1].midi).toEqual([74, 67, 60, 48]); // others still sounding
  expect(slices[1].moved).toEqual([true, false, false, false]);
  expect(slices[1].beatStrength).toBe('off');
});

test('rest reports -1 as sounding pitch', () => {
  const c = fromBeats(C, [[76, 67, 60, 48], [77, 69, 60, 41]], [1]);
  c.voices[3][2] = { kind: 'rest' };
  const slices = sliceChorale(c);
  expect(slices[1].midi[3]).toBe(-1);
});
