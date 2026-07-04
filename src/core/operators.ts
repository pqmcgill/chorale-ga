import {
  cloneChorale, getBeatPitches, numBeats, setBeatPitch, VOICE_RANGES,
  type Chorale,
} from './types';
import { neighborScaleTone, scaleTonesInRange } from './theory';
import { choice, randInt, type RNG } from './random';

export interface MutationRates {
  nudge: number;       // per-beat probability
  rerandomize: number; // per-beat probability
  revoice: number;     // per-beat probability
}

export function tournament(scores: number[], k: number, rng: RNG): number {
  let best = randInt(rng, 0, scores.length - 1);
  for (let i = 1; i < k; i++) {
    const c = randInt(rng, 0, scores.length - 1);
    if (scores[c] < scores[best]) best = c;
  }
  return best;
}

export function crossoverBeats(a: Chorale, b: Chorale, rng: RNG): Chorale {
  const beats = numBeats(a);
  const cut = randInt(rng, 1, beats - 1);
  const child = cloneChorale(a);
  for (let beat = cut; beat < beats; beat++) {
    const ps = getBeatPitches(b, beat);
    for (let v = 0; v < 4; v++) setBeatPitch(child, v, beat, ps[v]);
  }
  return child;
}

export function mutateChorale(c: Chorale, rates: MutationRates, rng: RNG): Chorale {
  const child = cloneChorale(c);
  const beats = numBeats(child);
  for (let beat = 0; beat < beats; beat++) {
    if (rng() < rates.nudge) {
      const v = randInt(rng, 0, 3);
      const cur = getBeatPitches(child, beat)[v];
      let steps = randInt(rng, -2, 2);
      if (steps === 0) steps = 1;
      setBeatPitch(child, v, beat, neighborScaleTone(child.key, cur, steps, VOICE_RANGES[v]));
    }
    if (rng() < rates.rerandomize) {
      const v = randInt(rng, 0, 3);
      const tones = scaleTonesInRange(child.key, VOICE_RANGES[v][0], VOICE_RANGES[v][1]);
      setBeatPitch(child, v, beat, choice(rng, tones));
    }
    if (rng() < rates.revoice) {
      for (const v of [1, 2]) {
        const cur = getBeatPitches(child, beat)[v];
        const shift = rng() < 0.5 ? 12 : -12;
        const moved = cur + shift;
        if (moved >= VOICE_RANGES[v][0] && moved <= VOICE_RANGES[v][1]) {
          setBeatPitch(child, v, beat, moved);
        }
      }
    }
  }
  return child;
}
