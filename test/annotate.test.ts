import { expect, test } from 'bun:test';
import { annotateSlices } from '../src/core/annotate';
import { sliceChorale } from '../src/core/slicer';
import { fromBeats, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };
const Am: Key = { tonic: 9, mode: 'minor' };

function ann1(beat: [number, number, number, number], key: Key) {
  const c = fromBeats(key, [beat], []);
  return annotateSlices(sliceChorale(c), key)[0];
}

test('root-position I in C major', () => {
  const a = ann1([76, 67, 60, 48], C); // E5 G4 C4 C3
  expect(a.root).toBe(0);
  expect(a.quality).toBe('maj');
  expect(a.degree).toBe(1);
  expect(a.inversion).toBe(0);
  expect(a.roman).toBe('I');
  expect(a.nonharmonic).toBe(false);
});

test('first-inversion IV in C major', () => {
  const a = ann1([77, 72, 60, 57], C); // F5 C5 C4 A2 -> F/A
  expect(a.degree).toBe(4);
  expect(a.inversion).toBe(1);
});

test('dominant seventh V7', () => {
  const a = ann1([74, 65, 59, 43], C); // D5 F4 B3 G2
  expect(a.degree).toBe(5);
  expect(a.quality).toBe('dom7');
  expect(a.roman).toBe('V7');
});

test('diminished vii triad is lower-case with degree sign', () => {
  const a = ann1([74, 65, 59, 47], C); // D5 F4 B3 B2
  expect(a.degree).toBe(7);
  expect(a.quality).toBe('dim');
  expect(a.roman).toBe('vii°');
});

test('V in harmonic minor is major (raised leading tone)', () => {
  const a = ann1([76, 71, 64, 52], Am); // E5 B4 E4 E3 -> incomplete E, no G#: missing third -> no match
  expect(a.nonharmonic).toBe(true);
  const b = ann1([76, 68, 59, 52], Am); // E5 G#4 B3 E3
  expect(b.degree).toBe(5);
  expect(b.quality).toBe('maj');
});

test('chromatic cluster is nonharmonic', () => {
  const a = ann1([72, 66, 60, 48], C); // contains F#
  expect(a.nonharmonic).toBe(true);
  expect(a.root).toBeNull();
});
