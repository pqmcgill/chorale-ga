import { describe, expect, test } from 'bun:test';
import {
  pc, ic, scalePcs, degreeOfPc, isDiatonicMidi, tonicPc, leadingTonePc,
  isPerfectClass, scaleTonesInRange, neighborScaleTone,
} from '../src/core/theory';
import type { Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };
const Am: Key = { tonic: 9, mode: 'minor' };

test('pc wraps midi to 0-11', () => {
  expect(pc(60)).toBe(0);
  expect(pc(71)).toBe(11);
});

test('scalePcs: C major and A harmonic minor', () => {
  expect(scalePcs(C)).toEqual([0, 2, 4, 5, 7, 9, 11]);
  expect(scalePcs(Am)).toEqual([9, 11, 0, 2, 4, 5, 8]); // G# leading tone
});

test('degreeOfPc', () => {
  expect(degreeOfPc(7, C)).toBe(5);
  expect(degreeOfPc(6, C)).toBeNull();
  expect(degreeOfPc(8, Am)).toBe(7); // G# in A minor
});

test('tonic and leading tone', () => {
  expect(tonicPc(C)).toBe(0);
  expect(leadingTonePc(C)).toBe(11);
  expect(leadingTonePc(Am)).toBe(8);
});

test('isPerfectClass detects fifths and octaves incl. compounds', () => {
  expect(isPerfectClass(48, 55)).toBe('P5');   // C3-G3
  expect(isPerfectClass(48, 72)).toBe('P8');   // C3-C5
  expect(isPerfectClass(48, 79)).toBe('P5');   // C3-G5 compound fifth
  expect(isPerfectClass(48, 52)).toBeNull();
});

test('scaleTonesInRange ascending within bounds', () => {
  expect(scaleTonesInRange(C, 60, 72)).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
});

test('neighborScaleTone moves by scale steps and clamps to range', () => {
  expect(neighborScaleTone(C, 60, 1, [60, 72])).toBe(62);
  expect(neighborScaleTone(C, 60, -2, [60, 72])).toBe(60); // clamped at low end
  expect(neighborScaleTone(C, 61, 1, [60, 72])).toBe(64); // nearest tone to 61 is 60 or 62; from nearest, +1 step
  expect(ic(-5)).toBe(7);
  expect(isDiatonicMidi(66, C)).toBe(false);
});
