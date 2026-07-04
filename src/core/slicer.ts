import type { Chorale } from './types';

export interface Slice {
  slot: number;
  midi: [number, number, number, number]; // sounding pitch per voice, -1 = resting
  moved: [boolean, boolean, boolean, boolean];
  beatStrength: 'strong' | 'weak' | 'off';
  isPhraseEnd: boolean;
}

export function sliceChorale(c: Chorale): Slice[] {
  const len = c.voices[0].length;
  const sounding: [number, number, number, number] = [-1, -1, -1, -1];
  const out: Slice[] = [];
  for (let s = 0; s < len; s++) {
    const moved: [boolean, boolean, boolean, boolean] = [false, false, false, false];
    for (let vi = 0; vi < 4; vi++) {
      const slot = c.voices[vi][s];
      if (slot.kind === 'onset') {
        sounding[vi] = slot.midi;
        moved[vi] = true;
      } else if (slot.kind === 'rest') {
        sounding[vi] = -1;
      }
    }
    if (!moved.some(Boolean)) continue;
    const onBeat = s % c.slotsPerBeat === 0;
    const beat = Math.floor(s / c.slotsPerBeat);
    out.push({
      slot: s,
      midi: [...sounding],
      moved,
      beatStrength: !onBeat ? 'off' : beat % c.beatsPerBar === 0 ? 'strong' : 'weak',
      isPhraseEnd: onBeat && c.phraseEndBeats.includes(beat),
    });
  }
  return out;
}
