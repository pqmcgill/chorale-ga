export type Mode = 'major' | 'minor';

export interface Key {
  tonic: number; // pitch class 0-11
  mode: Mode;
}

export type Slot =
  | { kind: 'onset'; midi: number }
  | { kind: 'hold' }
  | { kind: 'rest' };

export type Voice = Slot[];
export type FourVoices = [Voice, Voice, Voice, Voice];
export type BeatPitches = [number, number, number, number];

export interface Chorale {
  key: Key;
  slotsPerBeat: number;
  beatsPerBar: number;
  phraseEndBeats: number[];
  voices: FourVoices;
}

export const S = 0;
export const A = 1;
export const T = 2;
export const B = 3;

export const VOICE_NAMES = ['soprano', 'alto', 'tenor', 'bass'] as const;

// [low, high] inclusive MIDI per voice, SATB order
export const VOICE_RANGES: readonly (readonly [number, number])[] = [
  [60, 79],
  [55, 74],
  [48, 67],
  [40, 60],
];

export function numBeats(c: Chorale): number {
  return c.voices[0].length / c.slotsPerBeat;
}

export function fromBeats(
  key: Key,
  beats: BeatPitches[],
  phraseEndBeats: number[],
  slotsPerBeat = 2,
  beatsPerBar = 4,
): Chorale {
  const voices = [0, 1, 2, 3].map((vi) =>
    beats.flatMap((b): Slot[] => [
      { kind: 'onset', midi: b[vi] },
      ...Array.from({ length: slotsPerBeat - 1 }, (): Slot => ({ kind: 'hold' })),
    ]),
  ) as FourVoices;
  return { key, slotsPerBeat, beatsPerBar, phraseEndBeats: [...phraseEndBeats], voices };
}

export function getBeatPitches(c: Chorale, beat: number): BeatPitches {
  return c.voices.map((v) => {
    const slot = v[beat * c.slotsPerBeat];
    if (slot.kind !== 'onset') throw new Error(`no onset at beat ${beat}`);
    return slot.midi;
  }) as BeatPitches;
}

export function setBeatPitch(c: Chorale, voice: number, beat: number, midi: number): void {
  c.voices[voice][beat * c.slotsPerBeat] = { kind: 'onset', midi };
}

export function cloneChorale(c: Chorale): Chorale {
  return {
    key: { ...c.key },
    slotsPerBeat: c.slotsPerBeat,
    beatsPerBar: c.beatsPerBar,
    phraseEndBeats: [...c.phraseEndBeats],
    voices: c.voices.map((v) => v.map((s) => ({ ...s }))) as FourVoices,
  };
}
