import { expect, test } from 'bun:test';
import { noteRects } from '../src/ui/pianoRoll';
import { fromBeats, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };

test('one rect per note spanning onset plus holds', () => {
  const c = fromBeats(C, [[76, 67, 60, 48], [77, 69, 60, 41]], [1]);
  const rects = noteRects(c, 800, 400);
  expect(rects.length).toBe(8); // 4 voices x 2 beats
  const sop = rects.filter((r) => r.voice === 0);
  expect(sop[0].w).toBeCloseTo(400, 3); // 4 slots total at 200px each; note = 2 slots
  expect(sop[0].x).toBe(0);
  expect(sop[1].x).toBeCloseTo(400, 3);
});

test('higher pitch sits higher on the canvas (smaller y)', () => {
  const c = fromBeats(C, [[76, 67, 60, 48]], [0]);
  const rects = noteRects(c, 800, 400);
  const byVoice = (v: number) => rects.find((r) => r.voice === v)!;
  expect(byVoice(0).y).toBeLessThan(byVoice(3).y);
});

test('sustained note merges across beats', () => {
  const c = fromBeats(C, [[76, 67, 60, 48], [77, 69, 60, 41]], [1]);
  // tenor repeats 60; still two separate notes because each beat re-onsets
  expect(noteRects(c, 800, 400).filter((r) => r.voice === 2).length).toBe(2);
  // now make beat 2's tenor a hold: one long note
  c.voices[2][2] = { kind: 'hold' };
  expect(noteRects(c, 800, 400).filter((r) => r.voice === 2).length).toBe(1);
});
