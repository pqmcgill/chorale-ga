import { fromBeats, type BeatPitches, type Chorale } from '../src/core/types';

// I - IV - V - I in C major, hand-verified textbook voice leading:
//   S: E5  F5  D5  E5   (stepwise, single climax F5)
//   A: G4  A4  G4  G4
//   T: C4  C4  B3  C4   (leading tone B3 resolves up)
//   B: C3  F2  G2  C3   (root position throughout, authentic cadence)
const BEATS: BeatPitches[] = [
  [76, 67, 60, 48],
  [77, 69, 60, 41],
  [74, 67, 59, 43],
  [76, 67, 60, 48],
];

export const TEXTBOOK_PHRASE: Chorale = fromBeats(
  { tonic: 0, mode: 'major' },
  BEATS,
  [3],
);
