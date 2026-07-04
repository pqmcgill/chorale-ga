import { fromBeats, VOICE_RANGES, type BeatPitches, type Chorale, type Key } from './types';
import { scaleTonesInRange } from './theory';

export type RNG = () => number;

export function mulberry32(seed: number): RNG {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng: RNG, lo: number, hi: number): number {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

export function choice<T>(rng: RNG, arr: T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

export interface GenConfig {
  key: Key;
  beats: number;
  phraseEndBeats: number[];
  slotsPerBeat: number;
  beatsPerBar: number;
}

export function randomChorale(cfg: GenConfig, rng: RNG): Chorale {
  const tonesPerVoice = VOICE_RANGES.map(([lo, hi]) => scaleTonesInRange(cfg.key, lo, hi));
  const beats: BeatPitches[] = [];
  for (let b = 0; b < cfg.beats; b++) {
    beats.push(tonesPerVoice.map((tones) => choice(rng, tones)) as BeatPitches);
  }
  return fromBeats(cfg.key, beats, cfg.phraseEndBeats, cfg.slotsPerBeat, cfg.beatsPerBar);
}
