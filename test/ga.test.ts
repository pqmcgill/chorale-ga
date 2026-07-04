import { expect, test } from 'bun:test';
import { DEFAULT_GA, Engine } from '../src/core/ga';
import { defaultWeights } from '../src/core/rules';
import type { GenConfig } from '../src/core/random';

const CFG: GenConfig = {
  key: { tonic: 0, mode: 'major' },
  beats: 8,
  phraseEndBeats: [3, 7],
  slotsPerBeat: 2,
  beatsPerBar: 4,
};

test('fitness improves over 40 generations from random start', () => {
  const engine = new Engine(CFG, { ...DEFAULT_GA, populationSize: 60 }, defaultWeights(), 42);
  const first = engine.step();
  let last = first;
  for (let g = 0; g < 39; g++) last = engine.step();
  expect(last.bestScore).toBeLessThan(first.bestScore);
  expect(last.generation).toBe(40);
  expect(last.meanScore).toBeGreaterThanOrEqual(last.bestScore);
});

test('elitism: best score never worsens between generations', () => {
  const engine = new Engine(CFG, { ...DEFAULT_GA, populationSize: 60 }, defaultWeights(), 7);
  let prev = engine.step().bestScore;
  for (let g = 0; g < 20; g++) {
    const cur = engine.step().bestScore;
    expect(cur).toBeLessThanOrEqual(prev + 1e-9);
    prev = cur;
  }
});

test('setWeights changes scoring on the next step', () => {
  const engine = new Engine(CFG, { ...DEFAULT_GA, populationSize: 30 }, defaultWeights(), 5);
  engine.step();
  const zeroed = Object.fromEntries(Object.entries(defaultWeights()).map(([k]) => [k, 0]));
  engine.setWeights(zeroed);
  const stats = engine.step();
  expect(stats.bestScore).toBe(0);
});
