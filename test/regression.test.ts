import { expect, test } from 'bun:test';
import { TEXTBOOK_PHRASE } from './fixtures';
import { evaluate } from '../src/core/fitness';
import { defaultWeights } from '../src/core/rules';
import { mulberry32, randomChorale } from '../src/core/random';

test('textbook phrase commits no structural violations', () => {
  const ev = evaluate(TEXTBOOK_PHRASE, defaultWeights());
  expect(ev.byRule.parallelPerfects).toBe(0);
  expect(ev.byRule.hiddenPerfects).toBe(0);
  expect(ev.byRule.voiceCrossing).toBe(0);
  expect(ev.byRule.voiceOverlap).toBe(0);
  expect(ev.byRule.spacing).toBe(0);
  expect(ev.byRule.tendencyResolution).toBe(0);
  expect(ev.byRule.nonharmonicSonority).toBe(0);
  expect(ev.byRule.retrogression).toBe(0);
  expect(ev.byRule.sixFourMisuse).toBe(0);
  expect(ev.byRule.startOnTonic).toBe(0);
});

test('textbook phrase scores far better than random noise', () => {
  const weights = defaultWeights();
  const fixture = evaluate(TEXTBOOK_PHRASE, weights).score;
  let randomTotal = 0;
  for (let seed = 0; seed < 10; seed++) {
    const r = randomChorale(
      { key: { tonic: 0, mode: 'major' }, beats: 4, phraseEndBeats: [3], slotsPerBeat: 2, beatsPerBar: 4 },
      mulberry32(seed),
    );
    randomTotal += evaluate(r, weights).score;
  }
  const randomMean = randomTotal / 10;
  expect(fixture).toBeLessThan(randomMean / 2);
});
