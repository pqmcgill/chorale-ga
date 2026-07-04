import { expect, test } from 'bun:test';
import { midiToFreq, noteEvents } from '../src/ui/audio';
import { fromBeats, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };

test('midiToFreq: A4 = 440, C4 ~ 261.63', () => {
  expect(midiToFreq(69)).toBeCloseTo(440, 6);
  expect(midiToFreq(60)).toBeCloseTo(261.6256, 3);
});

test('noteEvents merges holds into durations', () => {
  const c = fromBeats(C, [[76, 67, 60, 48], [77, 69, 60, 41]], [1]);
  c.voices[2][2] = { kind: 'hold' }; // tenor sustains across both beats
  const evs = noteEvents(c);
  const tenor = evs.filter((e) => e.voice === 2);
  expect(tenor.length).toBe(1);
  expect(tenor[0].durBeats).toBeCloseTo(2, 6);
});

test('a breath beat is inserted after each phrase end', () => {
  const c = fromBeats(
    C,
    [[76, 67, 60, 48], [77, 69, 60, 41], [74, 67, 59, 43], [76, 67, 60, 48]],
    [1], // phrase ends at beat 1
  );
  const evs = noteEvents(c);
  const sopranoStarts = evs.filter((e) => e.voice === 0).map((e) => e.timeBeats);
  expect(sopranoStarts).toEqual([0, 1, 3, 4]); // beat 2 becomes 3 after the breath
});
