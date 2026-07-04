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
  const a = ann1([76, 71, 64, 52], Am); // E5 B4 E4 E3 -> root+fifth only, no G#: incomplete V
  expect(a.degree).toBe(5);
  expect(a.quality).toBe('maj');
  const b = ann1([76, 68, 59, 52], Am); // E5 G#4 B3 E3
  expect(b.degree).toBe(5);
  expect(b.quality).toBe('maj');
});

test('chromatic cluster is nonharmonic', () => {
  const a = ann1([72, 66, 60, 48], C); // contains F#
  expect(a.nonharmonic).toBe(true);
  expect(a.root).toBeNull();
});

test('vii°7 fully diminished seventh in A minor', () => {
  const a = ann1([77, 74, 59, 44], Am); // F5 D5 B3 G#2, pcs G#,B,D,F
  expect(a.degree).toBe(7);
  expect(a.quality).toBe('dim7');
  expect(a.roman).toBe('vii°7');
  expect(a.inversion).toBe(0);
  expect(a.nonharmonic).toBe(false);
});

test('iiø7 half-diminished seventh in A minor', () => {
  const a = ann1([81, 74, 65, 47], Am); // A5 D5 F4 B2, pcs B,D,F,A
  expect(a.degree).toBe(2);
  expect(a.quality).toBe('halfdim7');
  expect(a.roman).toBe('iiø7');
  expect(a.inversion).toBe(0);
  expect(a.nonharmonic).toBe(false);
});

test('III+ augmented triad in A minor', () => {
  const a = ann1([76, 68, 60, 48], Am); // E5 G#4 C4 C3, pcs C,E,G#
  expect(a.degree).toBe(3);
  expect(a.quality).toBe('aug');
  expect(a.roman).toBe('III+');
  expect(a.inversion).toBe(0);
  expect(a.nonharmonic).toBe(false);
});

test('V7 seventh-chord third inversion in C major', () => {
  const a = ann1([74, 71, 67, 53], C); // D5 B4 G4 F3, pcs F,G,B,D
  expect(a.degree).toBe(5);
  expect(a.quality).toBe('dom7');
  expect(a.inversion).toBe(3);
  expect(a.roman).toBe('V7');
  expect(a.nonharmonic).toBe(false);
});
