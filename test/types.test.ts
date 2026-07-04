import { describe, expect, test } from 'bun:test';
import {
  fromBeats, getBeatPitches, setBeatPitch, cloneChorale, numBeats,
  type BeatPitches, type Key,
} from '../src/core/types';

const C_MAJOR: Key = { tonic: 0, mode: 'major' };
const BEATS: BeatPitches[] = [
  [76, 67, 60, 48],
  [77, 69, 60, 41],
];

describe('fromBeats', () => {
  test('builds homorhythmic grid: onset on beat slot, hold on off-beat slot', () => {
    const c = fromBeats(C_MAJOR, BEATS, [1]);
    expect(numBeats(c)).toBe(2);
    expect(c.voices[0].length).toBe(4); // 2 beats * 2 slots
    expect(c.voices[0][0]).toEqual({ kind: 'onset', midi: 76 });
    expect(c.voices[0][1]).toEqual({ kind: 'hold' });
    expect(c.voices[3][2]).toEqual({ kind: 'onset', midi: 41 });
    expect(c.phraseEndBeats).toEqual([1]);
  });
});

describe('getBeatPitches / setBeatPitch', () => {
  test('round-trips pitches at a beat', () => {
    const c = fromBeats(C_MAJOR, BEATS, [1]);
    expect(getBeatPitches(c, 1)).toEqual([77, 69, 60, 41]);
    setBeatPitch(c, 2, 1, 62);
    expect(getBeatPitches(c, 1)).toEqual([77, 69, 62, 41]);
  });
});

describe('cloneChorale', () => {
  test('deep clones: mutating the clone leaves the original intact', () => {
    const c = fromBeats(C_MAJOR, BEATS, [1]);
    const d = cloneChorale(c);
    setBeatPitch(d, 0, 0, 72);
    expect(getBeatPitches(c, 0)[0]).toBe(76);
    expect(getBeatPitches(d, 0)[0]).toBe(72);
  });
});
