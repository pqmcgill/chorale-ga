# Chorale GA — MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser app that evolves four-voice (SATB) chorales with a genetic algorithm whose fitness function encodes western harmony and voice-leading rules, with live piano-roll display, fitness/violation readouts, tunable rule weights, and Web Audio playback.

**Architecture:** Three strictly separated layers: pure-TS core (types, slicer, chord annotator, fitness rules, GA operators, engine — all DOM-free and unit-tested), a single web worker running the evolution loop and posting throttled snapshots, and a vanilla-TS UI (canvas piano roll, fitness chart, violation table, weight sliders, Web Audio synth). Genome is a piano-roll grid with sustain; MVP operators only produce homorhythmic quarter-note chorales, but representation/slicer/playback handle arbitrary rhythm.

**Tech Stack:** TypeScript (strict), Bun (build, test, static serve). Zero runtime dependencies. Dev deps: `typescript`, `@types/bun` only.

**Spec:** `docs/superpowers/specs/2026-07-04-chorale-ga-design.md`

## Global Constraints

- Zero runtime dependencies; dev dependencies limited to `typescript` and `@types/bun`.
- All `src/core/**` modules are pure: no DOM, no `Worker`, no `AudioContext`, no `Date.now`/`Math.random` (randomness comes in via an injected seeded RNG).
- Fitness score: **lower is better** (weighted penalty sum; rewards are negative amounts).
- MVP evolution operators must preserve the homorhythm invariant: every voice onsets on every beat slot, holds on off-beat slots.
- Voice order everywhere is `[soprano, alto, tenor, bass]`; indices `S=0, A=1, T=2, B=3`.
- SATB ranges (MIDI, inclusive): soprano 60–79, alto 55–74, tenor 48–67, bass 40–60.
- Meter fixed at 4/4; `slotsPerBeat` fixed at 2 (eighth-note grid).
- Tests live in `test/*.test.ts`, run with `bun test`.
- Commit after every green task; messages use `feat:` / `test:` / `chore:` prefixes and end with the Claude co-author trailer.

---

### Task 1: Project scaffold and core genome types

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore`
- Create: `src/core/types.ts`
- Test: `test/types.test.ts`

**Interfaces:**
- Consumes: nothing (first task).
- Produces (used by every later task):
  - `type Mode = 'major' | 'minor'`
  - `interface Key { tonic: number; mode: Mode }` (tonic = pitch class 0–11)
  - `type Slot = { kind: 'onset'; midi: number } | { kind: 'hold' } | { kind: 'rest' }`
  - `type Voice = Slot[]`; `type FourVoices = [Voice, Voice, Voice, Voice]`
  - `type BeatPitches = [number, number, number, number]`
  - `interface Chorale { key: Key; slotsPerBeat: number; beatsPerBar: number; phraseEndBeats: number[]; voices: FourVoices }`
  - `const S = 0, A = 1, T = 2, B = 3`; `const VOICE_NAMES`; `const VOICE_RANGES: readonly [number, number][]`
  - `numBeats(c: Chorale): number`
  - `fromBeats(key: Key, beats: BeatPitches[], phraseEndBeats: number[], slotsPerBeat?: number, beatsPerBar?: number): Chorale`
  - `getBeatPitches(c: Chorale, beat: number): BeatPitches` (throws if a slot is not an onset)
  - `setBeatPitch(c: Chorale, voice: number, beat: number, midi: number): void` (mutates)
  - `cloneChorale(c: Chorale): Chorale`

- [ ] **Step 1: Scaffold the project**

```bash
cd /Users/patrick/code/chorale-ga
bun init -y 2>/dev/null || true
bun add -d typescript @types/bun
```

Write `package.json` (overwrite whatever `bun init` made):

```json
{
  "name": "chorale-ga",
  "version": "0.1.0",
  "type": "module",
  "private": true,
  "scripts": {
    "build": "bun build.js",
    "dev": "bun build.js && bun serve.js",
    "start": "bun serve.js",
    "test": "bun test",
    "typecheck": "tsc --noEmit"
  },
  "devDependencies": {
    "typescript": "^5.5.0",
    "@types/bun": "^1.1.0"
  }
}
```

Write `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "noUncheckedIndexedAccess": false,
    "lib": ["ESNext", "DOM"],
    "types": ["@types/bun"],
    "noEmit": true
  },
  "include": ["src", "test", "build.js", "serve.js"]
}
```

Write `.gitignore`:

```
node_modules/
dist/
```

- [ ] **Step 2: Write the failing test**

`test/types.test.ts`:

```ts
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
```

- [ ] **Step 3: Run test to verify it fails**

Run: `bun test test/types.test.ts`
Expected: FAIL — cannot resolve `../src/core/types`.

- [ ] **Step 4: Write the implementation**

`src/core/types.ts`:

```ts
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
```

- [ ] **Step 5: Run tests and typecheck**

Run: `bun test test/types.test.ts && bun run typecheck`
Expected: PASS, no type errors.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: project scaffold and core chorale genome types

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 2: Music-theory helpers

**Files:**
- Create: `src/core/theory.ts`
- Test: `test/theory.test.ts`

**Interfaces:**
- Consumes: `Key` from `src/core/types.ts`.
- Produces:
  - `pc(midi: number): number` — pitch class 0–11
  - `ic(semitones: number): number` — interval reduced mod 12 into 0–11
  - `MAJOR_STEPS`, `MINOR_STEPS: number[]` — scale-step offsets (minor = harmonic)
  - `scalePcs(key: Key): number[]` — 7 pcs, index = degree − 1
  - `degreeOfPc(p: number, key: Key): number | null` — 1–7 or null
  - `isDiatonicMidi(midi: number, key: Key): boolean`
  - `tonicPc(key: Key): number`; `leadingTonePc(key: Key): number`
  - `isPerfectClass(a: number, b: number): 'P5' | 'P8' | null` — two MIDI notes
  - `scaleTonesInRange(key: Key, lo: number, hi: number): number[]` — ascending
  - `neighborScaleTone(key: Key, midi: number, steps: number, range: readonly [number, number]): number` — move `steps` scale steps, clamped to range

- [ ] **Step 1: Write the failing test**

`test/theory.test.ts`:

```ts
import { describe, expect, test } from 'bun:test';
import {
  pc, ic, scalePcs, degreeOfPc, isDiatonicMidi, tonicPc, leadingTonePc,
  isPerfectClass, scaleTonesInRange, neighborScaleTone,
} from '../src/core/theory';
import type { Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };
const Am: Key = { tonic: 9, mode: 'minor' };

test('pc wraps midi to 0-11', () => {
  expect(pc(60)).toBe(0);
  expect(pc(71)).toBe(11);
});

test('scalePcs: C major and A harmonic minor', () => {
  expect(scalePcs(C)).toEqual([0, 2, 4, 5, 7, 9, 11]);
  expect(scalePcs(Am)).toEqual([9, 11, 0, 2, 4, 5, 8]); // G# leading tone
});

test('degreeOfPc', () => {
  expect(degreeOfPc(7, C)).toBe(5);
  expect(degreeOfPc(6, C)).toBeNull();
  expect(degreeOfPc(8, Am)).toBe(7); // G# in A minor
});

test('tonic and leading tone', () => {
  expect(tonicPc(C)).toBe(0);
  expect(leadingTonePc(C)).toBe(11);
  expect(leadingTonePc(Am)).toBe(8);
});

test('isPerfectClass detects fifths and octaves incl. compounds', () => {
  expect(isPerfectClass(48, 55)).toBe('P5');   // C3-G3
  expect(isPerfectClass(48, 72)).toBe('P8');   // C3-C5
  expect(isPerfectClass(48, 79)).toBe('P5');   // C3-G5 compound fifth
  expect(isPerfectClass(48, 52)).toBeNull();
});

test('scaleTonesInRange ascending within bounds', () => {
  expect(scaleTonesInRange(C, 60, 72)).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
});

test('neighborScaleTone moves by scale steps and clamps to range', () => {
  expect(neighborScaleTone(C, 60, 1, [60, 72])).toBe(62);
  expect(neighborScaleTone(C, 60, -2, [60, 72])).toBe(60); // clamped at low end
  expect(neighborScaleTone(C, 61, 1, [60, 72])).toBe(64); // nearest tone to 61 is 60 or 62; from nearest, +1 step
  expect(ic(-5)).toBe(7);
  expect(isDiatonicMidi(66, C)).toBe(false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/theory.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

`src/core/theory.ts`:

```ts
import type { Key } from './types';

export const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
export const MINOR_STEPS = [0, 2, 3, 5, 7, 8, 11]; // harmonic minor

export function pc(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

export function ic(semitones: number): number {
  return ((semitones % 12) + 12) % 12;
}

export function scalePcs(key: Key): number[] {
  const steps = key.mode === 'major' ? MAJOR_STEPS : MINOR_STEPS;
  return steps.map((s) => (s + key.tonic) % 12);
}

export function degreeOfPc(p: number, key: Key): number | null {
  const i = scalePcs(key).indexOf(pc(p));
  return i === -1 ? null : i + 1;
}

export function isDiatonicMidi(midi: number, key: Key): boolean {
  return degreeOfPc(pc(midi), key) !== null;
}

export function tonicPc(key: Key): number {
  return key.tonic % 12;
}

export function leadingTonePc(key: Key): number {
  return (key.tonic + 11) % 12;
}

export function isPerfectClass(a: number, b: number): 'P5' | 'P8' | null {
  const d = ic(Math.abs(a - b));
  if (d === 7) return 'P5';
  if (d === 0) return 'P8';
  return null;
}

export function scaleTonesInRange(key: Key, lo: number, hi: number): number[] {
  const pcs = new Set(scalePcs(key));
  const out: number[] = [];
  for (let m = lo; m <= hi; m++) if (pcs.has(pc(m))) out.push(m);
  return out;
}

export function neighborScaleTone(
  key: Key,
  midi: number,
  steps: number,
  range: readonly [number, number],
): number {
  const tones = scaleTonesInRange(key, range[0], range[1]);
  if (tones.length === 0) throw new Error('empty scale range');
  let nearest = 0;
  for (let i = 1; i < tones.length; i++) {
    if (Math.abs(tones[i] - midi) < Math.abs(tones[nearest] - midi)) nearest = i;
  }
  const idx = Math.min(tones.length - 1, Math.max(0, nearest + steps));
  return tones[idx];
}
```

- [ ] **Step 4: Run tests**

Run: `bun test test/theory.test.ts && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/theory.ts test/theory.test.ts
git commit -m "feat: music theory helpers (scales, degrees, interval classes)

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 3: Slicer

**Files:**
- Create: `src/core/slicer.ts`
- Test: `test/slicer.test.ts`

**Interfaces:**
- Consumes: `Chorale`, `fromBeats` from types.
- Produces:
  - `interface Slice { slot: number; midi: [number, number, number, number]; moved: [boolean, boolean, boolean, boolean]; beatStrength: 'strong' | 'weak' | 'off'; isPhraseEnd: boolean }` — `midi` is the *sounding* pitch per voice (−1 while resting)
  - `sliceChorale(c: Chorale): Slice[]` — one slice per moment where any voice onsets

- [ ] **Step 1: Write the failing test**

`test/slicer.test.ts`:

```ts
import { describe, expect, test } from 'bun:test';
import { sliceChorale } from '../src/core/slicer';
import { fromBeats, type Chorale, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };

test('homorhythmic chorale slices 1:1 with beats', () => {
  const c = fromBeats(C, [[76, 67, 60, 48], [77, 69, 60, 41]], [1]);
  const slices = sliceChorale(c);
  expect(slices.length).toBe(2);
  expect(slices[0].midi).toEqual([76, 67, 60, 48]);
  expect(slices[0].moved).toEqual([true, true, true, true]);
  expect(slices[0].beatStrength).toBe('strong'); // beat 0 of a 4/4 bar
  expect(slices[1].beatStrength).toBe('weak');
  expect(slices[1].isPhraseEnd).toBe(true);
  expect(slices[0].isPhraseEnd).toBe(false);
});

test('holds carry sounding pitch; only onsetting voices are marked moved', () => {
  const c = fromBeats(C, [[76, 67, 60, 48], [77, 69, 60, 41]], [1]);
  // give the soprano an off-beat eighth note: slot 1 becomes an onset
  c.voices[0][1] = { kind: 'onset', midi: 74 };
  const slices = sliceChorale(c);
  expect(slices.length).toBe(3);
  expect(slices[1].slot).toBe(1);
  expect(slices[1].midi).toEqual([74, 67, 60, 48]); // others still sounding
  expect(slices[1].moved).toEqual([true, false, false, false]);
  expect(slices[1].beatStrength).toBe('off');
});

test('rest reports -1 as sounding pitch', () => {
  const c = fromBeats(C, [[76, 67, 60, 48], [77, 69, 60, 41]], [1]);
  c.voices[3][2] = { kind: 'rest' };
  const slices = sliceChorale(c);
  expect(slices[1].midi[3]).toBe(-1);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/slicer.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

`src/core/slicer.ts`:

```ts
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
```

- [ ] **Step 4: Run tests**

Run: `bun test test/slicer.test.ts && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/slicer.ts test/slicer.test.ts
git commit -m "feat: slicer extracts vertical sonorities from the genome grid

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 4: Chord annotator

**Files:**
- Create: `src/core/annotate.ts`
- Test: `test/annotate.test.ts`

**Interfaces:**
- Consumes: `Slice` from slicer; theory helpers.
- Produces:
  - `type Quality = 'maj' | 'min' | 'dim' | 'aug' | 'maj7' | 'dom7' | 'min7' | 'halfdim7' | 'dim7'`
  - `interface Annotation { root: number | null; quality: Quality | null; degree: number | null; inversion: number | null; roman: string | null; nonharmonic: boolean }`
  - `annotateSlices(slices: Slice[], key: Key): Annotation[]`

Matching algorithm: build all diatonic triads and sevenths on each scale degree (harmonic-minor scale for minor keys). A candidate matches a slice when every sounding pitch class of the slice belongs to the candidate, and the candidate's root and third are both present in the slice. Among matches prefer exact pc-set matches, then smaller chords (triad over seventh), then lower degree. No match → `nonharmonic: true`, all other fields null.

- [ ] **Step 1: Write the failing test**

`test/annotate.test.ts`:

```ts
import { expect, test } from 'bun:test';
import { annotateSlices } from '../src/core/annotate';
import { sliceChorale } from '../src/core/slicer';
import { fromBeats, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };
const Am: Key = { tonic: 9, mode: 'minor' };

function ann1(beat: [number, number, number, number], key: Key) {
  const c = fromBeats(key, [beat], []);
  return annotateSlices(sliceChorale(c), key)[0];
}

test('root-position I in C major', () => {
  const a = ann1([76, 67, 60, 48], C); // E5 G4 C4 C3
  expect(a.root).toBe(0);
  expect(a.quality).toBe('maj');
  expect(a.degree).toBe(1);
  expect(a.inversion).toBe(0);
  expect(a.roman).toBe('I');
  expect(a.nonharmonic).toBe(false);
});

test('first-inversion IV in C major', () => {
  const a = ann1([77, 72, 60, 57], C); // F5 C5 C4 A2 -> F/A
  expect(a.degree).toBe(4);
  expect(a.inversion).toBe(1);
});

test('dominant seventh V7', () => {
  const a = ann1([74, 65, 59, 43], C); // D5 F4 B3 G2
  expect(a.degree).toBe(5);
  expect(a.quality).toBe('dom7');
  expect(a.roman).toBe('V7');
});

test('diminished vii triad is lower-case with degree sign', () => {
  const a = ann1([74, 65, 59, 47], C); // D5 F4 B3 B2
  expect(a.degree).toBe(7);
  expect(a.quality).toBe('dim');
  expect(a.roman).toBe('vii°');
});

test('V in harmonic minor is major (raised leading tone)', () => {
  const a = ann1([76, 71, 64, 52], Am); // E5 B4 E4 E3 -> incomplete E, no G#: missing third -> no match
  expect(a.nonharmonic).toBe(true);
  const b = ann1([76, 68, 59, 52], Am); // E5 G#4 B3 E3
  expect(b.degree).toBe(5);
  expect(b.quality).toBe('maj');
});

test('chromatic cluster is nonharmonic', () => {
  const a = ann1([72, 66, 60, 48], C); // contains F#
  expect(a.nonharmonic).toBe(true);
  expect(a.root).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/annotate.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

`src/core/annotate.ts`:

```ts
import type { Key } from './types';
import type { Slice } from './slicer';
import { ic, pc, scalePcs } from './theory';

export type Quality =
  | 'maj' | 'min' | 'dim' | 'aug'
  | 'maj7' | 'dom7' | 'min7' | 'halfdim7' | 'dim7';

export interface Annotation {
  root: number | null;
  quality: Quality | null;
  degree: number | null;      // 1-7
  inversion: number | null;   // 0 root, 1 third, 2 fifth, 3 seventh
  roman: string | null;
  nonharmonic: boolean;
}

interface Candidate {
  degree: number;
  root: number;
  pcs: number[]; // [root, third, fifth, (seventh)]
  quality: Quality;
}

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

function triadQuality(third: number, fifth: number): Quality | null {
  if (third === 4 && fifth === 7) return 'maj';
  if (third === 3 && fifth === 7) return 'min';
  if (third === 3 && fifth === 6) return 'dim';
  if (third === 4 && fifth === 8) return 'aug';
  return null;
}

function seventhQuality(triad: Quality, seventh: number): Quality | null {
  if (triad === 'maj' && seventh === 11) return 'maj7';
  if (triad === 'maj' && seventh === 10) return 'dom7';
  if (triad === 'min' && seventh === 10) return 'min7';
  if (triad === 'dim' && seventh === 10) return 'halfdim7';
  if (triad === 'dim' && seventh === 9) return 'dim7';
  return null;
}

export function diatonicCandidates(key: Key): Candidate[] {
  const scale = scalePcs(key);
  const out: Candidate[] = [];
  for (let d = 0; d < 7; d++) {
    const root = scale[d];
    const third = scale[(d + 2) % 7];
    const fifth = scale[(d + 4) % 7];
    const seventh = scale[(d + 6) % 7];
    const tq = triadQuality(ic(third - root), ic(fifth - root));
    if (tq) out.push({ degree: d + 1, root, pcs: [root, third, fifth], quality: tq });
    if (tq) {
      const sq = seventhQuality(tq, ic(seventh - root));
      if (sq) out.push({ degree: d + 1, root, pcs: [root, third, fifth, seventh], quality: sq });
    }
  }
  return out;
}

function romanOf(c: Candidate): string {
  const minorish = c.quality.startsWith('min') || c.quality.startsWith('dim') || c.quality === 'halfdim7';
  let base = NUMERALS[c.degree - 1];
  if (minorish) base = base.toLowerCase();
  if (c.quality === 'dim') return base + '°';
  if (c.quality === 'dim7') return base + '°7';
  if (c.quality === 'halfdim7') return base + 'ø7';
  if (c.quality === 'aug') return base + '+';
  if (c.quality.endsWith('7')) return base + '7';
  return base;
}

const NONE: Annotation = {
  root: null, quality: null, degree: null, inversion: null, roman: null, nonharmonic: true,
};

export function annotateSlices(slices: Slice[], key: Key): Annotation[] {
  const candidates = diatonicCandidates(key);
  return slices.map((sl) => {
    const sounding = sl.midi.filter((m) => m >= 0);
    if (sounding.length === 0) return { ...NONE };
    const slicePcs = [...new Set(sounding.map(pc))];
    const bassPc = pc(sl.midi[3] >= 0 ? sl.midi[3] : Math.min(...sounding));
    let best: Candidate | null = null;
    let bestRank = Infinity;
    for (const cand of candidates) {
      const covers = slicePcs.every((p) => cand.pcs.includes(p));
      if (!covers) continue;
      if (!slicePcs.includes(cand.pcs[0]) || !slicePcs.includes(cand.pcs[1])) continue;
      const exact = cand.pcs.every((p) => slicePcs.includes(p)) ? 0 : 1;
      const rank = exact * 100 + cand.pcs.length * 10 + cand.degree;
      if (rank < bestRank) {
        bestRank = rank;
        best = cand;
      }
    }
    if (!best) return { ...NONE };
    return {
      root: best.root,
      quality: best.quality,
      degree: best.degree,
      inversion: Math.max(0, best.pcs.indexOf(bassPc)),
      roman: romanOf(best),
      nonharmonic: false,
    };
  });
}
```

- [ ] **Step 4: Run tests**

Run: `bun test test/annotate.test.ts && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/annotate.ts test/annotate.test.ts
git commit -m "feat: diatonic chord annotator (roman numerals, inversions)

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 5: Voice-leading rules

**Files:**
- Create: `src/core/rules/types.ts`, `src/core/rules/voiceLeading.ts`
- Test: `test/voiceLeading.test.ts`

**Interfaces:**
- Consumes: `Slice`, `Annotation`, theory helpers.
- Produces:
  - `interface Violation { rule: string; slice: number; voices: number[]; amount: number; note: string }`
  - `interface RuleInput { slices: Slice[]; anns: Annotation[]; key: Key }`
  - `type RuleFn = (input: RuleInput) => Violation[]`
  - Rule functions (all `RuleFn`): `parallelPerfects`, `hiddenPerfects`, `voiceCrossing`, `voiceOverlap`, `spacing`, `melodicLeaps`, `tendencyResolution`

Rule semantics:
- **parallelPerfects:** consecutive slices, any voice pair at P5→P5 or P8→P8 where *both* voices moved to different pitches. Amount 1 each.
- **hiddenPerfects:** outer voices (S, B) arrive at a P5/P8 in similar motion with a soprano leap (> 2 semitones), excluding cases already parallel. Amount 1.
- **voiceCrossing:** within a slice, an adjacent pair out of order (S<A, A<T, or T<B). Amount 1 per pair.
- **voiceOverlap:** between consecutive slices, a voice moves above the previous pitch of the voice above it, or below the previous pitch of the voice below it. Amount 1.
- **spacing:** S–A or A–T gap > 12 semitones in a slice. Amount 1 per gap.
- **melodicLeaps:** per voice: leap > major 6th (9 semitones) that is not an octave → amount 1; > octave → amount 2. Reward: leap ≥ perfect 4th (5 semitones) followed by a step (≤ 2) in the opposite direction → amount −0.5.
- **tendencyResolution:** on any dominant-function → tonic pair (`degree` 5 or 7 → `degree` 1): a voice sounding the leading tone must move up by 1 semitone; a voice sounding the chordal seventh must move down 1–2 semitones. Amount 1 per unresolved tendency tone. Seventh pc offsets from root: dom7/min7/halfdim7 → 10, maj7 → 11, dim7 → 9.
- Rules skip voices with `midi === -1` (resting) and pairs where either slice pitch is −1.

- [ ] **Step 1: Write the failing test**

`test/voiceLeading.test.ts`:

```ts
import { expect, test } from 'bun:test';
import {
  parallelPerfects, hiddenPerfects, voiceCrossing, voiceOverlap,
  spacing, melodicLeaps, tendencyResolution,
} from '../src/core/rules/voiceLeading';
import type { RuleInput } from '../src/core/rules/types';
import { annotateSlices } from '../src/core/annotate';
import { sliceChorale } from '../src/core/slicer';
import { fromBeats, type BeatPitches, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };

function input(beats: BeatPitches[], key: Key = C): RuleInput {
  const c = fromBeats(key, beats, [beats.length - 1]);
  const slices = sliceChorale(c);
  return { slices, anns: annotateSlices(slices, key), key };
}

test('parallel octaves between tenor and bass are flagged', () => {
  const vs = parallelPerfects(input([[76, 67, 60, 48], [74, 65, 62, 50]]));
  expect(vs.length).toBe(1);
  expect(vs[0].voices).toEqual([2, 3]);
});

test('parallel fifths between soprano and alto are flagged', () => {
  const vs = parallelPerfects(input([[72, 65, 60, 48], [74, 67, 60, 48]]));
  expect(vs.some((v) => v.voices[0] === 0 && v.voices[1] === 1)).toBe(true);
});

test('contrary motion into an octave is NOT parallel', () => {
  // S up E5->F5, B down C3->F2 arriving at compound octave F-F
  const vs = parallelPerfects(input([[76, 67, 60, 48], [77, 69, 60, 41]]));
  expect(vs.length).toBe(0);
});

test('hidden octave: outer voices similar motion, soprano leaps', () => {
  // S G4->C5 (leap +5), B E3->C3? similar means same direction: use B C3->C4? both up into octave C
  const vs = hiddenPerfects(input([[67, 64, 60, 52], [72, 64, 60, 48]]));
  // S 67->72 leap up, B 52->48 down = contrary -> no violation
  expect(vs.length).toBe(0);
  const vs2 = hiddenPerfects(input([[67, 62, 55, 41], [72, 64, 60, 48]]));
  // S 67->72 (+5 leap), B 41->48 (+7) similar, arrive C5/C3 = P8 -> violation
  // (prev outer interval 67-41 is NOT perfect, so this isn't a parallel)
  expect(vs2.length).toBe(1);
});

test('voice crossing flagged when alto above soprano', () => {
  const vs = voiceCrossing(input([[64, 67, 60, 48]]));
  expect(vs.length).toBe(1);
  expect(vs[0].voices).toEqual([0, 1]);
});

test('voice overlap flagged when alto moves above previous soprano', () => {
  const vs = voiceOverlap(input([[67, 64, 60, 48], [72, 69, 60, 48]]));
  expect(vs.some((v) => v.voices.includes(1))).toBe(true); // alto 69 > prev soprano 67
});

test('spacing flags S-A gap wider than an octave', () => {
  const vs = spacing(input([[79, 66, 60, 48]]));
  expect(vs.length).toBe(1);
});

test('melodicLeaps: big leap penalized, leap-return rewarded', () => {
  // Alto leaps a 10th: G3(55) -> B4(71) = +16 -> amount 2
  const big = melodicLeaps(input([[76, 55, 48, 40], [77, 71, 48, 40]]));
  expect(big.find((v) => v.voices[0] === 1)?.amount).toBe(2);
  // Soprano leap up P5 then step back down -> one reward entry -0.5
  const rew = melodicLeaps(input([[67, 60, 55, 48], [74, 60, 55, 48], [72, 60, 55, 48]]));
  expect(rew.some((v) => v.amount === -0.5 && v.voices[0] === 0)).toBe(true);
});

test('tendencyResolution: unresolved leading tone in V->I flagged, resolved is clean', () => {
  // V7: D5 F4 B3 G2 -> I: C5 E4 C4 C3. B3->C4 resolves, F4->E4 resolves.
  const good = tendencyResolution(input([[74, 65, 59, 43], [72, 64, 60, 48]]));
  expect(good.length).toBe(0);
  // B3 jumps down to G3 instead: unresolved leading tone
  const bad = tendencyResolution(input([[74, 65, 59, 43], [72, 64, 55, 48]]));
  expect(bad.length).toBe(1);
  expect(bad[0].voices).toEqual([2]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/voiceLeading.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

`src/core/rules/types.ts`:

```ts
import type { Key } from '../types';
import type { Slice } from '../slicer';
import type { Annotation } from '../annotate';

export interface Violation {
  rule: string;
  slice: number;   // index into slices
  voices: number[];
  amount: number;  // penalty units; negative = reward
  note: string;
}

export interface RuleInput {
  slices: Slice[];
  anns: Annotation[];
  key: Key;
}

export type RuleFn = (input: RuleInput) => Violation[];
```

`src/core/rules/voiceLeading.ts`:

```ts
import { VOICE_NAMES } from '../types';
import { ic, isPerfectClass, leadingTonePc, pc } from '../theory';
import type { RuleFn, Violation } from './types';

const PAIRS: [number, number][] = [
  [0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3],
];
const ADJACENT: [number, number][] = [[0, 1], [1, 2], [2, 3]];

const sounding = (m: number) => m >= 0;

export const parallelPerfects: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  for (let i = 1; i < slices.length; i++) {
    const prev = slices[i - 1];
    const cur = slices[i];
    for (const [a, b] of PAIRS) {
      if (![prev.midi[a], prev.midi[b], cur.midi[a], cur.midi[b]].every(sounding)) continue;
      const p1 = isPerfectClass(prev.midi[a], prev.midi[b]);
      const p2 = isPerfectClass(cur.midi[a], cur.midi[b]);
      const bothMoved = cur.midi[a] !== prev.midi[a] && cur.midi[b] !== prev.midi[b];
      if (p1 && p2 && p1 === p2 && bothMoved) {
        out.push({
          rule: 'parallelPerfects', slice: i, voices: [a, b], amount: 1,
          note: `parallel ${p1} between ${VOICE_NAMES[a]} and ${VOICE_NAMES[b]}`,
        });
      }
    }
  }
  return out;
};

export const hiddenPerfects: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  for (let i = 1; i < slices.length; i++) {
    const prev = slices[i - 1];
    const cur = slices[i];
    if (![prev.midi[0], prev.midi[3], cur.midi[0], cur.midi[3]].every(sounding)) continue;
    const dS = cur.midi[0] - prev.midi[0];
    const dB = cur.midi[3] - prev.midi[3];
    const p2 = isPerfectClass(cur.midi[0], cur.midi[3]);
    const p1 = isPerfectClass(prev.midi[0], prev.midi[3]);
    const similar = dS !== 0 && dB !== 0 && Math.sign(dS) === Math.sign(dB);
    if (p2 && similar && Math.abs(dS) > 2 && p1 !== p2) {
      out.push({
        rule: 'hiddenPerfects', slice: i, voices: [0, 3], amount: 1,
        note: `hidden ${p2} in outer voices with soprano leap`,
      });
    }
  }
  return out;
};

export const voiceCrossing: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  slices.forEach((sl, i) => {
    for (const [hi, lo] of ADJACENT) {
      if (!sounding(sl.midi[hi]) || !sounding(sl.midi[lo])) continue;
      if (sl.midi[hi] < sl.midi[lo]) {
        out.push({
          rule: 'voiceCrossing', slice: i, voices: [hi, lo], amount: 1,
          note: `${VOICE_NAMES[hi]} below ${VOICE_NAMES[lo]}`,
        });
      }
    }
  });
  return out;
};

export const voiceOverlap: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  for (let i = 1; i < slices.length; i++) {
    const prev = slices[i - 1];
    const cur = slices[i];
    for (const [hi, lo] of ADJACENT) {
      if (![prev.midi[hi], prev.midi[lo], cur.midi[hi], cur.midi[lo]].every(sounding)) continue;
      if (cur.moved[lo] && cur.midi[lo] > prev.midi[hi]) {
        out.push({
          rule: 'voiceOverlap', slice: i, voices: [lo], amount: 1,
          note: `${VOICE_NAMES[lo]} overlaps above previous ${VOICE_NAMES[hi]}`,
        });
      }
      if (cur.moved[hi] && cur.midi[hi] < prev.midi[lo]) {
        out.push({
          rule: 'voiceOverlap', slice: i, voices: [hi], amount: 1,
          note: `${VOICE_NAMES[hi]} overlaps below previous ${VOICE_NAMES[lo]}`,
        });
      }
    }
  }
  return out;
};

export const spacing: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  slices.forEach((sl, i) => {
    for (const [hi, lo] of [[0, 1], [1, 2]] as const) {
      if (!sounding(sl.midi[hi]) || !sounding(sl.midi[lo])) continue;
      if (sl.midi[hi] - sl.midi[lo] > 12) {
        out.push({
          rule: 'spacing', slice: i, voices: [hi, lo], amount: 1,
          note: `${VOICE_NAMES[hi]}-${VOICE_NAMES[lo]} wider than an octave`,
        });
      }
    }
  });
  return out;
};

export const melodicLeaps: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  for (let v = 0; v < 4; v++) {
    for (let i = 1; i < slices.length; i++) {
      const a = slices[i - 1].midi[v];
      const b = slices[i].midi[v];
      if (!sounding(a) || !sounding(b) || !slices[i].moved[v]) continue;
      const d = Math.abs(b - a);
      if (d > 12) {
        out.push({ rule: 'melodicLeaps', slice: i, voices: [v], amount: 2, note: `${VOICE_NAMES[v]} leaps beyond an octave` });
      } else if (d > 9 && d !== 12) {
        out.push({ rule: 'melodicLeaps', slice: i, voices: [v], amount: 1, note: `${VOICE_NAMES[v]} leaps a seventh` });
      }
      if (i >= 2) {
        const p = slices[i - 2].midi[v];
        if (!sounding(p)) continue;
        const leap = a - p;
        const next = b - a;
        if (Math.abs(leap) >= 5 && Math.abs(next) > 0 && Math.abs(next) <= 2 && Math.sign(next) === -Math.sign(leap)) {
          out.push({ rule: 'melodicLeaps', slice: i, voices: [v], amount: -0.5, note: `${VOICE_NAMES[v]} leap recovered by step` });
        }
      }
    }
  }
  return out;
};

const SEVENTH_OFFSET: Record<string, number> = {
  dom7: 10, min7: 10, halfdim7: 10, maj7: 11, dim7: 9,
};

export const tendencyResolution: RuleFn = ({ slices, anns, key }) => {
  const out: Violation[] = [];
  const lt = leadingTonePc(key);
  for (let i = 1; i < slices.length; i++) {
    const prevAnn = anns[i - 1];
    const curAnn = anns[i];
    if (!prevAnn || prevAnn.nonharmonic || curAnn.nonharmonic) continue;
    if (!(prevAnn.degree === 5 || prevAnn.degree === 7) || curAnn.degree !== 1) continue;
    for (let v = 0; v < 4; v++) {
      const a = slices[i - 1].midi[v];
      const b = slices[i].midi[v];
      if (!sounding(a) || !sounding(b)) continue;
      if (pc(a) === lt && b - a !== 1) {
        out.push({ rule: 'tendencyResolution', slice: i, voices: [v], amount: 1, note: `leading tone in ${VOICE_NAMES[v]} does not resolve up` });
      }
      const off = prevAnn.quality ? SEVENTH_OFFSET[prevAnn.quality] : undefined;
      if (off !== undefined && prevAnn.root !== null && pc(a) === ic(prevAnn.root + off)) {
        const d = b - a;
        if (!(d <= -1 && d >= -2)) {
          out.push({ rule: 'tendencyResolution', slice: i, voices: [v], amount: 1, note: `chordal seventh in ${VOICE_NAMES[v]} does not resolve down` });
        }
      }
    }
  }
  return out;
};
```

- [ ] **Step 4: Run tests**

Run: `bun test test/voiceLeading.test.ts && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/rules test/voiceLeading.test.ts
git commit -m "feat: voice-leading rules (parallels, crossing, spacing, leaps, tendency tones)

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 6: Harmony rules

**Files:**
- Create: `src/core/rules/harmony.ts`
- Test: `test/harmony.test.ts`

**Interfaces:**
- Consumes: `RuleFn`, `Violation` from `rules/types.ts`; annotations.
- Produces rule functions: `nonharmonicSonority`, `badDoubling`, `incompleteTriad`, `retrogression`, `sixFourMisuse`.

Semantics:
- **nonharmonicSonority:** slice with `nonharmonic: true` → amount 1.
- **badDoubling:** annotated slice: leading-tone pc sounding in ≥ 2 voices → amount 2; chord-third pc sounding in ≥ 2 voices → amount 0.5. (The spec's "reward doubled root" is expressed relatively: doubling the root costs nothing while the alternatives are penalized.)
- **incompleteTriad:** annotated triad whose fifth pc is absent → amount 0.5 (the annotator guarantees root and third are present).
- **retrogression:** consecutive annotated pairs; allowed successors table (repetition always allowed): `1→any; 2→{5,7}; 3→{4,6}; 4→{1,2,5,7}; 5→{1,6}; 6→{2,3,4,5}; 7→{1,5}`. Anything else → amount 1.
- **sixFourMisuse:** annotated triad with `inversion === 2` is only OK as cadential 6-4: `degree === 1` and the *next* annotated slice has `degree === 5`. Otherwise amount 1.

- [ ] **Step 1: Write the failing test**

`test/harmony.test.ts`:

```ts
import { expect, test } from 'bun:test';
import {
  nonharmonicSonority, badDoubling, incompleteTriad, retrogression, sixFourMisuse,
} from '../src/core/rules/harmony';
import type { RuleInput } from '../src/core/rules/types';
import { annotateSlices } from '../src/core/annotate';
import { sliceChorale } from '../src/core/slicer';
import { fromBeats, type BeatPitches, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };

function input(beats: BeatPitches[]): RuleInput {
  const c = fromBeats(C, beats, [beats.length - 1]);
  const slices = sliceChorale(c);
  return { slices, anns: annotateSlices(slices, C), key: C };
}

test('nonharmonicSonority flags unmatchable slices', () => {
  expect(nonharmonicSonority(input([[72, 66, 60, 48]])).length).toBe(1);
  expect(nonharmonicSonority(input([[76, 67, 60, 48]])).length).toBe(0);
});

test('badDoubling flags doubled leading tone', () => {
  // G major chord with two Bs: B4 B3 G3 G2
  const vs = badDoubling(input([[71, 59, 55, 43]]));
  expect(vs.some((v) => v.amount === 2)).toBe(true);
});

test('incompleteTriad flags missing fifth', () => {
  const vs = incompleteTriad(input([[72, 64, 60, 48]])); // C E C C
  expect(vs.length).toBe(1);
  expect(vs[0].amount).toBe(0.5);
});

test('retrogression flags V->IV but not IV->V', () => {
  const vToIv = input([[74, 67, 59, 43], [72, 65, 57, 41]]); // V then IV
  expect(retrogression(vToIv).length).toBe(1);
  const ivToV = input([[72, 65, 57, 41], [74, 67, 59, 43]]);
  expect(retrogression(ivToV).length).toBe(0);
});

test('sixFourMisuse: I64 before V is fine, stranded 64 is not', () => {
  const cadential = input([[72, 64, 60, 43], [74, 67, 59, 43]]); // C/G then V
  expect(sixFourMisuse(cadential).length).toBe(0);
  const stranded = input([[72, 64, 60, 43], [76, 67, 60, 48]]); // C/G then I
  expect(sixFourMisuse(stranded).length).toBe(1);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/harmony.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

`src/core/rules/harmony.ts`:

```ts
import { ic, leadingTonePc, pc } from '../theory';
import type { RuleFn, Violation } from './types';

const ALLOWED_NEXT: Record<number, number[]> = {
  1: [1, 2, 3, 4, 5, 6, 7],
  2: [2, 5, 7],
  3: [3, 4, 6],
  4: [4, 1, 2, 5, 7],
  5: [5, 1, 6],
  6: [6, 2, 3, 4, 5],
  7: [7, 1, 5],
};

export const nonharmonicSonority: RuleFn = ({ anns }) =>
  anns.flatMap((a, i): Violation[] =>
    a.nonharmonic
      ? [{ rule: 'nonharmonicSonority', slice: i, voices: [0, 1, 2, 3], amount: 1, note: 'no diatonic chord matches this sonority' }]
      : [],
  );

export const badDoubling: RuleFn = ({ slices, anns, key }) => {
  const out: Violation[] = [];
  const lt = leadingTonePc(key);
  anns.forEach((a, i) => {
    if (a.nonharmonic || a.root === null || a.quality === null) return;
    const pcs = slices[i].midi.filter((m) => m >= 0).map(pc);
    const count = (p: number) => pcs.filter((x) => x === p).length;
    if (count(lt) >= 2) {
      out.push({ rule: 'badDoubling', slice: i, voices: [], amount: 2, note: 'doubled leading tone' });
    }
    const thirdPc = ic(a.root + (a.quality.startsWith('maj') || a.quality === 'dom7' || a.quality === 'aug' ? 4 : 3));
    if (thirdPc !== lt && count(thirdPc) >= 2) {
      out.push({ rule: 'badDoubling', slice: i, voices: [], amount: 0.5, note: 'doubled third' });
    }
  });
  return out;
};

export const incompleteTriad: RuleFn = ({ slices, anns }) => {
  const out: Violation[] = [];
  anns.forEach((a, i) => {
    if (a.nonharmonic || a.root === null || a.quality === null) return;
    const fifthPc = ic(a.root + (a.quality === 'dim' || a.quality === 'halfdim7' || a.quality === 'dim7' ? 6 : a.quality === 'aug' ? 8 : 7));
    const pcs = new Set(slices[i].midi.filter((m) => m >= 0).map(pc));
    if (!pcs.has(fifthPc)) {
      out.push({ rule: 'incompleteTriad', slice: i, voices: [], amount: 0.5, note: 'chord missing its fifth' });
    }
  });
  return out;
};

export const retrogression: RuleFn = ({ anns }) => {
  const out: Violation[] = [];
  for (let i = 1; i < anns.length; i++) {
    const a = anns[i - 1];
    const b = anns[i];
    if (a.degree === null || b.degree === null) continue;
    if (!ALLOWED_NEXT[a.degree].includes(b.degree)) {
      out.push({ rule: 'retrogression', slice: i, voices: [], amount: 1, note: `weak progression ${a.roman} -> ${b.roman}` });
    }
  }
  return out;
};

export const sixFourMisuse: RuleFn = ({ anns }) => {
  const out: Violation[] = [];
  anns.forEach((a, i) => {
    if (a.nonharmonic || a.inversion !== 2 || a.quality === null || a.quality.endsWith('7')) return;
    const next = anns[i + 1];
    const cadential = a.degree === 1 && next !== undefined && next.degree === 5;
    if (!cadential) {
      out.push({ rule: 'sixFourMisuse', slice: i, voices: [3], amount: 1, note: 'second-inversion chord outside cadential 6-4' });
    }
  });
  return out;
};
```

- [ ] **Step 4: Run tests**

Run: `bun test test/harmony.test.ts && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/rules/harmony.ts test/harmony.test.ts
git commit -m "feat: harmony rules (sonority, doubling, progression, six-four)

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 7: Form and melody rules

**Files:**
- Create: `src/core/rules/form.ts`, `src/core/rules/melody.ts`
- Test: `test/formMelody.test.ts`

**Interfaces:**
- Consumes: `RuleFn`, slices, annotations, theory.
- Produces rule functions: `startOnTonic`, `cadences` (form); `sopranoDullness`, `sopranoShape` (melody).

Semantics:
- **startOnTonic:** first slice must be annotated `degree === 1`, `inversion === 0`, else amount 1.
- **cadences:** at each slice with `isPhraseEnd` (index i > 0): authentic = `anns[i-1].degree === 5 && anns[i].degree === 1`, both `inversion === 0`; half = `anns[i].degree === 5 && inversion === 0`. Neither → amount 1. The *last* phrase end additionally must be authentic (amount 1 if not) and prefers tonic pc in the soprano (amount 0.2 if not).
- **sopranoDullness:** each consecutive repeated soprano pitch → amount 0.5; soprano range narrower than 7 semitones → one violation of amount `(7 − range) × 0.3`.
- **sopranoShape:** each stepwise soprano move (1–2 semitones) → amount −0.1 (reward); the maximum soprano pitch occurring in more than one slice → amount `0.5 × (occurrences − 1)`.

- [ ] **Step 1: Write the failing test**

`test/formMelody.test.ts`:

```ts
import { expect, test } from 'bun:test';
import { startOnTonic, cadences } from '../src/core/rules/form';
import { sopranoDullness, sopranoShape } from '../src/core/rules/melody';
import type { RuleInput } from '../src/core/rules/types';
import { annotateSlices } from '../src/core/annotate';
import { sliceChorale } from '../src/core/slicer';
import { fromBeats, type BeatPitches, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };

function input(beats: BeatPitches[], phraseEnds?: number[]): RuleInput {
  const c = fromBeats(C, beats, phraseEnds ?? [beats.length - 1]);
  const slices = sliceChorale(c);
  return { slices, anns: annotateSlices(slices, C), key: C };
}

const I: BeatPitches = [76, 67, 60, 48];
const IV: BeatPitches = [77, 69, 60, 41];
const V: BeatPitches = [74, 67, 59, 43];
const Iend: BeatPitches = [72, 67, 64, 48]; // C5 soprano

test('startOnTonic passes on I, fails on V', () => {
  expect(startOnTonic(input([I, V])).length).toBe(0);
  expect(startOnTonic(input([V, I])).length).toBe(1);
});

test('cadences: authentic final cadence is clean', () => {
  const vs = cadences(input([I, IV, V, Iend]));
  expect(vs.length).toBe(0);
});

test('cadences: phrase ending without a cadence is flagged', () => {
  const vs = cadences(input([I, IV, I, IV])); // ends IV after I
  expect(vs.length).toBeGreaterThanOrEqual(1);
});

test('cadences: final soprano not on tonic costs 0.2', () => {
  const vs = cadences(input([I, IV, V, I])); // final soprano E5
  expect(vs.some((v) => v.amount === 0.2)).toBe(true);
});

test('sopranoDullness penalizes repeats and narrow range', () => {
  const vs = sopranoDullness(input([[72, 67, 60, 48], [72, 65, 57, 41], [72, 67, 59, 43], [72, 67, 64, 48]]));
  const repeats = vs.filter((v) => v.amount === 0.5);
  expect(repeats.length).toBe(3);
  expect(vs.some((v) => v.note.includes('range'))).toBe(true);
});

test('sopranoShape rewards steps and penalizes repeated climax', () => {
  const vs = sopranoShape(input([[72, 67, 60, 48], [74, 65, 57, 41], [76, 67, 59, 43], [76, 67, 64, 48]]));
  expect(vs.filter((v) => v.amount === -0.1).length).toBe(2); // two stepwise moves
  expect(vs.some((v) => v.amount === 0.5)).toBe(true);        // climax E5 twice
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/formMelody.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Write the implementation**

`src/core/rules/form.ts`:

```ts
import { pc, tonicPc } from '../theory';
import type { RuleFn, Violation } from './types';

export const startOnTonic: RuleFn = ({ anns }) => {
  const first = anns[0];
  if (!first) return [];
  if (first.degree === 1 && first.inversion === 0) return [];
  return [{ rule: 'startOnTonic', slice: 0, voices: [], amount: 1, note: 'piece does not begin on root-position tonic' }];
};

export const cadences: RuleFn = ({ slices, anns, key }) => {
  const out: Violation[] = [];
  const ends = slices.map((s, i) => (s.isPhraseEnd ? i : -1)).filter((i) => i > 0);
  ends.forEach((i, k) => {
    const prev = anns[i - 1];
    const cur = anns[i];
    const authentic = prev.degree === 5 && cur.degree === 1 && prev.inversion === 0 && cur.inversion === 0;
    const half = cur.degree === 5 && cur.inversion === 0;
    const isFinal = k === ends.length - 1;
    if (!authentic && !half) {
      out.push({ rule: 'cadences', slice: i, voices: [], amount: 1, note: 'phrase does not end with a cadence' });
    }
    if (isFinal) {
      if (!authentic) {
        out.push({ rule: 'cadences', slice: i, voices: [], amount: 1, note: 'final cadence is not authentic (V-I)' });
      } else if (pc(slices[i].midi[0]) !== tonicPc(key)) {
        out.push({ rule: 'cadences', slice: i, voices: [0], amount: 0.2, note: 'final soprano note is not the tonic' });
      }
    }
  });
  return out;
};
```

`src/core/rules/melody.ts`:

```ts
import type { RuleFn, Violation } from './types';

export const sopranoDullness: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  const sop = slices.map((s) => s.midi[0]).filter((m) => m >= 0);
  for (let i = 1; i < slices.length; i++) {
    if (slices[i].midi[0] >= 0 && slices[i].midi[0] === slices[i - 1].midi[0]) {
      out.push({ rule: 'sopranoDullness', slice: i, voices: [0], amount: 0.5, note: 'soprano repeats its note' });
    }
  }
  if (sop.length > 1) {
    const range = Math.max(...sop) - Math.min(...sop);
    if (range < 7) {
      out.push({ rule: 'sopranoDullness', slice: 0, voices: [0], amount: (7 - range) * 0.3, note: `soprano range is narrow (${range} semitones)` });
    }
  }
  return out;
};

export const sopranoShape: RuleFn = ({ slices }) => {
  const out: Violation[] = [];
  for (let i = 1; i < slices.length; i++) {
    const a = slices[i - 1].midi[0];
    const b = slices[i].midi[0];
    if (a < 0 || b < 0) continue;
    const d = Math.abs(b - a);
    if (d >= 1 && d <= 2) {
      out.push({ rule: 'sopranoShape', slice: i, voices: [0], amount: -0.1, note: 'stepwise soprano motion' });
    }
  }
  const sop = slices.map((s) => s.midi[0]).filter((m) => m >= 0);
  if (sop.length > 0) {
    const max = Math.max(...sop);
    const peaks = sop.filter((m) => m === max).length;
    if (peaks > 1) {
      out.push({ rule: 'sopranoShape', slice: 0, voices: [0], amount: 0.5 * (peaks - 1), note: 'melodic climax is repeated' });
    }
  }
  return out;
};
```

- [ ] **Step 4: Run tests**

Run: `bun test test/formMelody.test.ts && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/rules/form.ts src/core/rules/melody.ts test/formMelody.test.ts
git commit -m "feat: form rules (tonic opening, cadences) and melodic-interest rules

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 8: Rule registry and fitness evaluator

**Files:**
- Create: `src/core/rules/index.ts`, `src/core/fitness.ts`
- Test: `test/fitness.test.ts`

**Interfaces:**
- Consumes: all rule functions, slicer, annotator.
- Produces:
  - `interface RuleDef { id: string; label: string; group: 'voiceLeading' | 'harmony' | 'form' | 'melody'; defaultWeight: number; maxWeight: number; fn: RuleFn }`
  - `const RULES: RuleDef[]` — the full registry
  - `defaultWeights(): Record<string, number>`
  - `interface Evaluation { score: number; violations: Violation[]; byRule: Record<string, number> }` (`byRule` = weighted contribution per rule id, present for every rule)
  - `evaluate(c: Chorale, weights: Record<string, number>): Evaluation`

Registry (id / label / group / defaultWeight / maxWeight):

| id | label | group | default | max |
|---|---|---|---|---|
| parallelPerfects | Parallel 5ths/8ves | voiceLeading | 10 | 30 |
| hiddenPerfects | Hidden 5ths/8ves | voiceLeading | 2 | 10 |
| voiceCrossing | Voice crossing | voiceLeading | 5 | 15 |
| voiceOverlap | Voice overlap | voiceLeading | 4 | 12 |
| spacing | Spacing | voiceLeading | 5 | 15 |
| melodicLeaps | Melodic leaps | voiceLeading | 2 | 10 |
| tendencyResolution | Tendency tones | voiceLeading | 10 | 30 |
| nonharmonicSonority | Unrecognizable chord | harmony | 10 | 30 |
| badDoubling | Doubling | harmony | 3 | 10 |
| incompleteTriad | Incomplete triad | harmony | 2 | 10 |
| retrogression | Weak progression | harmony | 4 | 12 |
| sixFourMisuse | Stray 6-4 | harmony | 3 | 10 |
| startOnTonic | Open on tonic | form | 15 | 40 |
| cadences | Cadences | form | 15 | 40 |
| sopranoDullness | Dull soprano | melody | 3 | 10 |
| sopranoShape | Soprano shape | melody | 2 | 10 |

- [ ] **Step 1: Write the failing test**

`test/fitness.test.ts`:

```ts
import { expect, test } from 'bun:test';
import { RULES, defaultWeights } from '../src/core/rules';
import { evaluate } from '../src/core/fitness';
import { fromBeats, type BeatPitches, type Key } from '../src/core/types';

const C: Key = { tonic: 0, mode: 'major' };

test('registry has 16 rules with unique ids and positive default weights', () => {
  expect(RULES.length).toBe(16);
  expect(new Set(RULES.map((r) => r.id)).size).toBe(16);
  for (const r of RULES) {
    expect(r.defaultWeight).toBeGreaterThan(0);
    expect(r.maxWeight).toBeGreaterThanOrEqual(r.defaultWeight);
  }
});

test('evaluate sums weighted violations and reports every rule in byRule', () => {
  // Deliberate parallel octave T/B plus otherwise-clean chords
  const beats: BeatPitches[] = [[76, 67, 60, 48], [74, 65, 62, 50]];
  const ev = evaluate(fromBeats(C, beats, [1]), defaultWeights());
  expect(Object.keys(ev.byRule).sort()).toEqual(RULES.map((r) => r.id).sort());
  expect(ev.byRule.parallelPerfects).toBe(10); // 1 violation x weight 10
  expect(ev.score).toBeGreaterThan(0);
  const sum = Object.values(ev.byRule).reduce((a, b) => a + b, 0);
  expect(ev.score).toBeCloseTo(sum, 6);
});

test('a weight of zero disables a rule', () => {
  const beats: BeatPitches[] = [[76, 67, 60, 48], [74, 65, 62, 50]];
  const w = { ...defaultWeights(), parallelPerfects: 0 };
  const ev = evaluate(fromBeats(C, beats, [1]), w);
  expect(ev.byRule.parallelPerfects).toBe(0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/fitness.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Write the implementation**

`src/core/rules/index.ts`:

```ts
import type { RuleFn } from './types';
import {
  parallelPerfects, hiddenPerfects, voiceCrossing, voiceOverlap,
  spacing, melodicLeaps, tendencyResolution,
} from './voiceLeading';
import {
  nonharmonicSonority, badDoubling, incompleteTriad, retrogression, sixFourMisuse,
} from './harmony';
import { startOnTonic, cadences } from './form';
import { sopranoDullness, sopranoShape } from './melody';

export type RuleGroup = 'voiceLeading' | 'harmony' | 'form' | 'melody';

export interface RuleDef {
  id: string;
  label: string;
  group: RuleGroup;
  defaultWeight: number;
  maxWeight: number;
  fn: RuleFn;
}

export const RULES: RuleDef[] = [
  { id: 'parallelPerfects', label: 'Parallel 5ths/8ves', group: 'voiceLeading', defaultWeight: 10, maxWeight: 30, fn: parallelPerfects },
  { id: 'hiddenPerfects', label: 'Hidden 5ths/8ves', group: 'voiceLeading', defaultWeight: 2, maxWeight: 10, fn: hiddenPerfects },
  { id: 'voiceCrossing', label: 'Voice crossing', group: 'voiceLeading', defaultWeight: 5, maxWeight: 15, fn: voiceCrossing },
  { id: 'voiceOverlap', label: 'Voice overlap', group: 'voiceLeading', defaultWeight: 4, maxWeight: 12, fn: voiceOverlap },
  { id: 'spacing', label: 'Spacing', group: 'voiceLeading', defaultWeight: 5, maxWeight: 15, fn: spacing },
  { id: 'melodicLeaps', label: 'Melodic leaps', group: 'voiceLeading', defaultWeight: 2, maxWeight: 10, fn: melodicLeaps },
  { id: 'tendencyResolution', label: 'Tendency tones', group: 'voiceLeading', defaultWeight: 10, maxWeight: 30, fn: tendencyResolution },
  { id: 'nonharmonicSonority', label: 'Unrecognizable chord', group: 'harmony', defaultWeight: 10, maxWeight: 30, fn: nonharmonicSonority },
  { id: 'badDoubling', label: 'Doubling', group: 'harmony', defaultWeight: 3, maxWeight: 10, fn: badDoubling },
  { id: 'incompleteTriad', label: 'Incomplete triad', group: 'harmony', defaultWeight: 2, maxWeight: 10, fn: incompleteTriad },
  { id: 'retrogression', label: 'Weak progression', group: 'harmony', defaultWeight: 4, maxWeight: 12, fn: retrogression },
  { id: 'sixFourMisuse', label: 'Stray 6-4', group: 'harmony', defaultWeight: 3, maxWeight: 10, fn: sixFourMisuse },
  { id: 'startOnTonic', label: 'Open on tonic', group: 'form', defaultWeight: 15, maxWeight: 40, fn: startOnTonic },
  { id: 'cadences', label: 'Cadences', group: 'form', defaultWeight: 15, maxWeight: 40, fn: cadences },
  { id: 'sopranoDullness', label: 'Dull soprano', group: 'melody', defaultWeight: 3, maxWeight: 10, fn: sopranoDullness },
  { id: 'sopranoShape', label: 'Soprano shape', group: 'melody', defaultWeight: 2, maxWeight: 10, fn: sopranoShape },
];

export function defaultWeights(): Record<string, number> {
  return Object.fromEntries(RULES.map((r) => [r.id, r.defaultWeight]));
}
```

`src/core/fitness.ts`:

```ts
import type { Chorale } from './types';
import { sliceChorale } from './slicer';
import { annotateSlices } from './annotate';
import { RULES } from './rules';
import type { Violation } from './rules/types';

export interface Evaluation {
  score: number; // lower is better
  violations: Violation[];
  byRule: Record<string, number>; // weighted contribution per rule id
}

export function evaluate(c: Chorale, weights: Record<string, number>): Evaluation {
  const slices = sliceChorale(c);
  const anns = annotateSlices(slices, c.key);
  const input = { slices, anns, key: c.key };
  const violations: Violation[] = [];
  const byRule: Record<string, number> = {};
  let score = 0;
  for (const rule of RULES) {
    const w = weights[rule.id] ?? rule.defaultWeight;
    if (w === 0) {
      byRule[rule.id] = 0;
      continue;
    }
    const vs = rule.fn(input);
    const contribution = w * vs.reduce((sum, v) => sum + v.amount, 0);
    byRule[rule.id] = contribution;
    score += contribution;
    violations.push(...vs);
  }
  return { score, violations, byRule };
}
```

- [ ] **Step 4: Run all tests**

Run: `bun test && bun run typecheck`
Expected: all suites PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/rules/index.ts src/core/fitness.ts test/fitness.test.ts
git commit -m "feat: rule registry with default weights and fitness evaluator

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 9: Seeded RNG and random chorale generation

**Files:**
- Create: `src/core/random.ts`
- Test: `test/random.test.ts`

**Interfaces:**
- Consumes: `fromBeats`, `VOICE_RANGES`, `scaleTonesInRange`.
- Produces:
  - `type RNG = () => number` — uniform [0, 1)
  - `mulberry32(seed: number): RNG`
  - `randInt(rng: RNG, lo: number, hi: number): number` (inclusive)
  - `choice<T>(rng: RNG, arr: T[]): T`
  - `interface GenConfig { key: Key; beats: number; phraseEndBeats: number[]; slotsPerBeat: number; beatsPerBar: number }`
  - `randomChorale(cfg: GenConfig, rng: RNG): Chorale` — every voice gets a random *scale tone* within its range on every beat (diatonic seeding per spec)

- [ ] **Step 1: Write the failing test**

`test/random.test.ts`:

```ts
import { expect, test } from 'bun:test';
import { mulberry32, randInt, choice, randomChorale, type GenConfig } from '../src/core/random';
import { VOICE_RANGES, getBeatPitches, numBeats } from '../src/core/types';
import { isDiatonicMidi } from '../src/core/theory';

const CFG: GenConfig = {
  key: { tonic: 0, mode: 'major' },
  beats: 8,
  phraseEndBeats: [7],
  slotsPerBeat: 2,
  beatsPerBar: 4,
};

test('mulberry32 is deterministic per seed', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  const c = mulberry32(7);
  const seqA = [a(), a(), a()];
  expect(seqA).toEqual([b(), b(), b()]);
  expect(seqA).not.toEqual([c(), c(), c()]);
  for (const x of seqA) expect(x).toBeGreaterThanOrEqual(0);
});

test('randInt and choice stay in bounds', () => {
  const rng = mulberry32(1);
  for (let i = 0; i < 100; i++) {
    const n = randInt(rng, 3, 5);
    expect(n).toBeGreaterThanOrEqual(3);
    expect(n).toBeLessThanOrEqual(5);
  }
  expect(['x']).toContain(choice(rng, ['x']));
});

test('randomChorale: right shape, all pitches diatonic and in range', () => {
  const c = randomChorale(CFG, mulberry32(42));
  expect(numBeats(c)).toBe(8);
  for (let beat = 0; beat < 8; beat++) {
    const ps = getBeatPitches(c, beat);
    ps.forEach((m, v) => {
      expect(m).toBeGreaterThanOrEqual(VOICE_RANGES[v][0]);
      expect(m).toBeLessThanOrEqual(VOICE_RANGES[v][1]);
      expect(isDiatonicMidi(m, CFG.key)).toBe(true);
    });
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/random.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

`src/core/random.ts`:

```ts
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
```

- [ ] **Step 4: Run tests**

Run: `bun test test/random.test.ts && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/random.ts test/random.test.ts
git commit -m "feat: seeded RNG and diatonic random chorale generation

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 10: GA operators

**Files:**
- Create: `src/core/operators.ts`
- Test: `test/operators.test.ts`

**Interfaces:**
- Consumes: `Chorale`, beat helpers, `RNG`, theory.
- Produces:
  - `interface MutationRates { nudge: number; rerandomize: number; revoice: number }` — each is a per-beat probability
  - `tournament(scores: number[], k: number, rng: RNG): number` — index of the *lowest-score* contestant among k random picks
  - `crossoverBeats(a: Chorale, b: Chorale, rng: RNG): Chorale` — single cut point in [1, beats−1]; child takes a's beats before the cut and b's from the cut, across all four voices
  - `mutateChorale(c: Chorale, rates: MutationRates, rng: RNG): Chorale` — returns a mutated clone; per beat: maybe nudge one voice (±1–2 scale steps, range-clamped), maybe rerandomize one voice's pitch to a random in-range scale tone, maybe revoice alto and tenor (octave shift where it stays in range)

All operators must preserve the homorhythm invariant and never emit out-of-range or non-diatonic pitches.

- [ ] **Step 1: Write the failing test**

`test/operators.test.ts`:

```ts
import { expect, test } from 'bun:test';
import { tournament, crossoverBeats, mutateChorale, type MutationRates } from '../src/core/operators';
import { mulberry32, randomChorale, type GenConfig } from '../src/core/random';
import { VOICE_RANGES, getBeatPitches, numBeats } from '../src/core/types';
import { isDiatonicMidi, pc } from '../src/core/theory';

const CFG: GenConfig = {
  key: { tonic: 0, mode: 'major' },
  beats: 8,
  phraseEndBeats: [7],
  slotsPerBeat: 2,
  beatsPerBar: 4,
};
const RATES: MutationRates = { nudge: 1, rerandomize: 0.5, revoice: 0.5 }; // aggressive for testing

test('tournament picks the lowest score among its sampled contestants', () => {
  const scores = [50, 10, 40, 30];
  // stub RNG yielding picks 0, 3, 2 -> scores 50, 30, 40 -> winner index 3
  // (tournament samples WITH replacement, so a seeded-RNG "always finds the
  // global best" assertion would be flaky by construction)
  const seq = [0.0, 0.9, 0.6];
  let i = 0;
  const rng = () => seq[i++ % seq.length];
  expect(tournament(scores, 3, rng)).toBe(3);
});

test('tournament always returns a valid index', () => {
  const rng = mulberry32(3);
  const scores = [50, 10, 40, 30];
  for (let t = 0; t < 50; t++) {
    const w = tournament(scores, 3, rng);
    expect(w).toBeGreaterThanOrEqual(0);
    expect(w).toBeLessThan(4);
  }
});

test('crossoverBeats splices beats and keeps chorale shape', () => {
  const rng = mulberry32(5);
  const a = randomChorale(CFG, mulberry32(1));
  const b = randomChorale(CFG, mulberry32(2));
  const child = crossoverBeats(a, b, rng);
  expect(numBeats(child)).toBe(8);
  // every beat comes wholesale from one parent
  for (let beat = 0; beat < 8; beat++) {
    const cp = getBeatPitches(child, beat);
    const fromA = JSON.stringify(cp) === JSON.stringify(getBeatPitches(a, beat));
    const fromB = JSON.stringify(cp) === JSON.stringify(getBeatPitches(b, beat));
    expect(fromA || fromB).toBe(true);
  }
});

test('mutateChorale keeps pitches diatonic, in range, and homorhythmic; parent untouched', () => {
  const parent = randomChorale(CFG, mulberry32(9));
  const before = JSON.stringify(parent);
  const child = mutateChorale(parent, RATES, mulberry32(10));
  expect(JSON.stringify(parent)).toBe(before);
  expect(JSON.stringify(child)).not.toBe(before); // aggressive rates guarantee change
  for (let beat = 0; beat < 8; beat++) {
    const ps = getBeatPitches(child, beat); // throws if homorhythm broken
    ps.forEach((m, v) => {
      expect(m).toBeGreaterThanOrEqual(VOICE_RANGES[v][0]);
      expect(m).toBeLessThanOrEqual(VOICE_RANGES[v][1]);
      expect(isDiatonicMidi(m, CFG.key)).toBe(true);
    });
  }
});

test('revoice preserves pitch classes', () => {
  const parent = randomChorale(CFG, mulberry32(11));
  const child = mutateChorale(parent, { nudge: 0, rerandomize: 0, revoice: 1 }, mulberry32(12));
  for (let beat = 0; beat < 8; beat++) {
    const pa = getBeatPitches(parent, beat).map(pc).sort();
    const pb = getBeatPitches(child, beat).map(pc).sort();
    expect(pb).toEqual(pa);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/operators.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

`src/core/operators.ts`:

```ts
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
```

- [ ] **Step 4: Run tests**

Run: `bun test test/operators.test.ts && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/operators.ts test/operators.test.ts
git commit -m "feat: GA operators (tournament, beat crossover, three mutations)

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 11: Evolution engine

**Files:**
- Create: `src/core/ga.ts`
- Test: `test/ga.test.ts`

**Interfaces:**
- Consumes: `randomChorale`, `evaluate`, operators, `mulberry32`.
- Produces:
  - `interface GAConfig { populationSize: number; tournamentK: number; eliteFraction: number; crossoverRate: number; rates: MutationRates }`
  - `const DEFAULT_GA: GAConfig` — `{ populationSize: 200, tournamentK: 3, eliteFraction: 0.02, crossoverRate: 0.9, rates: { nudge: 0.2, rerandomize: 0.06, revoice: 0.06 } }`
  - `interface GenerationStats { generation: number; bestScore: number; meanScore: number; best: Chorale; byRule: Record<string, number> }`
  - `class Engine { constructor(genCfg: GenConfig, gaCfg: GAConfig, weights: Record<string, number>, seed: number); step(): GenerationStats; setWeights(w: Record<string, number>): void }`

`step()` = evaluate population → carry `max(1, round(eliteFraction × N))` elites → fill with tournament-selected parents, crossover at `crossoverRate` else clone parent 1, then mutate → return stats about the population that was just evaluated.

- [ ] **Step 1: Write the failing test**

`test/ga.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/ga.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

`src/core/ga.ts`:

```ts
import { cloneChorale, type Chorale } from './types';
import { evaluate } from './fitness';
import { mulberry32, randomChorale, type GenConfig, type RNG } from './random';
import { crossoverBeats, mutateChorale, tournament, type MutationRates } from './operators';

export interface GAConfig {
  populationSize: number;
  tournamentK: number;
  eliteFraction: number;
  crossoverRate: number;
  rates: MutationRates;
}

export const DEFAULT_GA: GAConfig = {
  populationSize: 200,
  tournamentK: 3,
  eliteFraction: 0.02,
  crossoverRate: 0.9,
  rates: { nudge: 0.2, rerandomize: 0.06, revoice: 0.06 },
};

export interface GenerationStats {
  generation: number;
  bestScore: number;
  meanScore: number;
  best: Chorale;
  byRule: Record<string, number>;
}

export class Engine {
  private pop: Chorale[];
  private rng: RNG;
  private generation = 0;

  constructor(
    genCfg: GenConfig,
    private gaCfg: GAConfig,
    private weights: Record<string, number>,
    seed: number,
  ) {
    this.rng = mulberry32(seed);
    this.pop = Array.from({ length: gaCfg.populationSize }, () => randomChorale(genCfg, this.rng));
  }

  setWeights(w: Record<string, number>): void {
    this.weights = { ...w };
  }

  step(): GenerationStats {
    const evals = this.pop.map((c) => evaluate(c, this.weights));
    const scores = evals.map((e) => e.score);
    const order = scores.map((_, i) => i).sort((x, y) => scores[x] - scores[y]);
    const eliteN = Math.max(1, Math.round(this.gaCfg.eliteFraction * this.pop.length));

    const next: Chorale[] = order.slice(0, eliteN).map((i) => cloneChorale(this.pop[i]));
    while (next.length < this.pop.length) {
      const p1 = this.pop[tournament(scores, this.gaCfg.tournamentK, this.rng)];
      const p2 = this.pop[tournament(scores, this.gaCfg.tournamentK, this.rng)];
      const base = this.rng() < this.gaCfg.crossoverRate ? crossoverBeats(p1, p2, this.rng) : cloneChorale(p1);
      next.push(mutateChorale(base, this.gaCfg.rates, this.rng));
    }

    this.generation++;
    const bi = order[0];
    const stats: GenerationStats = {
      generation: this.generation,
      bestScore: scores[bi],
      meanScore: scores.reduce((a, b) => a + b, 0) / scores.length,
      best: cloneChorale(this.pop[bi]),
      byRule: evals[bi].byRule,
    };
    this.pop = next;
    return stats;
  }
}
```

- [ ] **Step 4: Run tests**

Run: `bun test test/ga.test.ts && bun run typecheck`
Expected: PASS. The 40-generation test should finish well under a second.

- [ ] **Step 5: Commit**

```bash
git add src/core/ga.ts test/ga.test.ts
git commit -m "feat: generational GA engine with elitism and live weight updates

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 12: Textbook fixture regression test

**Files:**
- Create: `test/fixtures.ts`, `test/regression.test.ts`

**Interfaces:**
- Consumes: `fromBeats`, `evaluate`, `defaultWeights`, `randomChorale`.
- Produces: `TEXTBOOK_PHRASE: Chorale` fixture exported from `test/fixtures.ts` for any later test to reuse.

The fixture is a hand-verified I–IV–V–I phrase in C major with textbook voice leading (checked by hand for parallels, spacing, ranges, doubling, leading-tone resolution — see comments). It anchors the fitness function: structural rules must score it zero, and it must beat random noise by a wide margin.

- [ ] **Step 1: Write the fixture and the failing test**

`test/fixtures.ts`:

```ts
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
```

`test/regression.test.ts`:

```ts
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
```

- [ ] **Step 2: Run the test**

Run: `bun test test/regression.test.ts`
Expected: PASS if Tasks 1–9 are correct. **If any assertion fails, the fitness rules — not the fixture — are suspect:** debug the failing rule against the fixture's hand-verified voice leading before touching the fixture. (The final-soprano-not-tonic 0.2 cadence penalty and small melody-rule amounts are expected and permitted by these assertions.)

- [ ] **Step 3: Run the full suite**

Run: `bun test && bun run typecheck`
Expected: all PASS.

- [ ] **Step 4: Commit**

```bash
git add test/fixtures.ts test/regression.test.ts
git commit -m "test: textbook-phrase regression anchor for the fitness function

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 13: Worker protocol and handler

**Files:**
- Create: `src/worker/protocol.ts`, `src/worker/handler.ts`, `src/worker/evolution.worker.ts`
- Test: `test/handler.test.ts`

**Interfaces:**
- Consumes: `Engine`, `GAConfig`, `GenConfig`, `GenerationStats`.
- Produces:
  - `type ToWorker = { type: 'start'; genConfig: GenConfig; gaConfig: GAConfig; weights: Record<string, number>; seed: number } | { type: 'pause' } | { type: 'resume' } | { type: 'setWeights'; weights: Record<string, number> }`
  - `type FromWorker = { type: 'snapshot'; stats: GenerationStats }`
  - `createHandler(post: (m: FromWorker) => void, schedule: (fn: () => void) => void, now: () => number): (msg: ToWorker) => void` — snapshots throttled to ≥ 250 ms apart, except the first generation after a start, which always posts.
  - `src/worker/evolution.worker.ts` — 4-line glue binding the handler to real `postMessage`/`setTimeout`/`performance.now`.

- [ ] **Step 1: Write the failing test**

`test/handler.test.ts`:

```ts
import { expect, test } from 'bun:test';
import { createHandler } from '../src/worker/handler';
import type { FromWorker, ToWorker } from '../src/worker/protocol';
import { DEFAULT_GA } from '../src/core/ga';
import { defaultWeights } from '../src/core/rules';

function makeHarness() {
  const posted: FromWorker[] = [];
  const queue: (() => void)[] = [];
  let clock = 0;
  const handler = createHandler(
    (m) => posted.push(m),
    (fn) => queue.push(fn),
    () => clock,
  );
  const tick = (ms: number) => {
    clock += ms;
    const fn = queue.shift();
    if (fn) fn();
  };
  return { posted, queue, handler, tick };
}

const START: ToWorker = {
  type: 'start',
  genConfig: { key: { tonic: 0, mode: 'major' }, beats: 8, phraseEndBeats: [3, 7], slotsPerBeat: 2, beatsPerBar: 4 },
  gaConfig: { ...DEFAULT_GA, populationSize: 20 },
  weights: defaultWeights(),
  seed: 42,
};

test('start schedules the loop and posts a first snapshot immediately', () => {
  const h = makeHarness();
  h.handler(START);
  expect(h.queue.length).toBe(1);
  h.tick(10);
  expect(h.posted.length).toBe(1);
  expect(h.posted[0].stats.generation).toBe(1);
});

test('snapshots are throttled to 250ms but generations keep running', () => {
  const h = makeHarness();
  h.handler(START);
  h.tick(10); // gen 1, posted
  h.tick(10); // gen 2, throttled
  h.tick(10); // gen 3, throttled
  expect(h.posted.length).toBe(1);
  h.tick(300); // past throttle window
  expect(h.posted.length).toBe(2);
  expect(h.posted[1].stats.generation).toBe(4);
});

test('pause stops scheduling; resume restarts', () => {
  const h = makeHarness();
  h.handler(START);
  h.tick(10);
  h.handler({ type: 'pause' });
  h.tick(300);
  expect(h.queue.length).toBe(0);
  const before = h.posted.length;
  h.handler({ type: 'resume' });
  h.tick(300);
  expect(h.posted.length).toBeGreaterThan(before);
});

test('rapid pause/resume does not double the tick chain', () => {
  const h = makeHarness();
  h.handler(START);
  h.tick(10); // gen 1 runs and reschedules itself
  h.handler({ type: 'pause' });
  h.handler({ type: 'resume' }); // stale tick still queued alongside the new one
  expect(h.queue.length).toBe(2);
  h.tick(300); // stale tick fires: must die without stepping or rescheduling
  h.tick(300); // fresh tick fires: next generation
  expect(h.queue.length).toBe(1); // exactly one live chain remains
  const gens = h.posted.map((m) => m.stats.generation);
  expect(gens).toEqual([...new Set(gens)]); // no parallel generation stream
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/handler.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Write the implementation**

`src/worker/protocol.ts`:

```ts
import type { GAConfig, GenerationStats } from '../core/ga';
import type { GenConfig } from '../core/random';

export type ToWorker =
  | { type: 'start'; genConfig: GenConfig; gaConfig: GAConfig; weights: Record<string, number>; seed: number }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'setWeights'; weights: Record<string, number> };

export type FromWorker = { type: 'snapshot'; stats: GenerationStats };
```

`src/worker/handler.ts`:

```ts
import { Engine } from '../core/ga';
import type { FromWorker, ToWorker } from './protocol';

const THROTTLE_MS = 250;

export function createHandler(
  post: (m: FromWorker) => void,
  schedule: (fn: () => void) => void,
  now: () => number,
): (msg: ToWorker) => void {
  let engine: Engine | null = null;
  let running = false;
  let lastPost = -Infinity;
  // Epoch token: every start/pause/resume bumps it, so a tick scheduled
  // before a state change dies instead of running as a second parallel chain.
  let epoch = 0;

  const makeTick = (e: number) => (): void => {
    if (e !== epoch || !running || !engine) return;
    const stats = engine.step();
    if (now() - lastPost >= THROTTLE_MS) {
      post({ type: 'snapshot', stats });
      lastPost = now();
    }
    schedule(makeTick(e));
  };

  return (msg: ToWorker) => {
    switch (msg.type) {
      case 'start':
        engine = new Engine(msg.genConfig, msg.gaConfig, msg.weights, msg.seed);
        running = true;
        lastPost = -Infinity;
        epoch++;
        schedule(makeTick(epoch));
        break;
      case 'pause':
        running = false;
        epoch++;
        break;
      case 'resume':
        if (engine && !running) {
          running = true;
          epoch++;
          schedule(makeTick(epoch));
        }
        break;
      case 'setWeights':
        engine?.setWeights(msg.weights);
        break;
    }
  };
}
```

`src/worker/evolution.worker.ts`:

```ts
import { createHandler } from './handler';
import type { ToWorker } from './protocol';

const handle = createHandler(
  (m) => postMessage(m),
  (fn) => setTimeout(fn, 0),
  () => performance.now(),
);

onmessage = (e: MessageEvent<ToWorker>) => handle(e.data);
```

- [ ] **Step 4: Run tests**

Run: `bun test test/handler.test.ts && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/worker test/handler.test.ts
git commit -m "feat: worker protocol and throttled evolution loop handler

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 14: Build pipeline, HTML shell, and worker wiring

**Files:**
- Create: `build.js`, `serve.js`, `index.html`, `style.css`, `src/main.ts`

**Interfaces:**
- Consumes: worker protocol; `DEFAULT_GA`, `defaultWeights`.
- Produces:
  - `dist/` containing `main.js`, `evolution.worker.js`, `index.html`, `style.css`
  - DOM ids later tasks rely on: `#startBtn`, `#pauseBtn`, `#playBtn`, `#stopBtn`, `#keySelect`, `#modeSelect`, `#phrasesInput`, `#populationInput`, `#status`, `#pianoroll` (canvas), `#chart` (canvas), `#violations` (div), `#weights` (div)
  - In `src/main.ts`: `latestStats: GenerationStats | null` module state and an `onSnapshot(stats)` function that later tasks extend.

- [ ] **Step 1: Write the build and serve scripts**

`build.js`:

```js
const result = await Bun.build({
  entrypoints: ['src/main.ts', 'src/worker/evolution.worker.ts'],
  outdir: 'dist',
  naming: '[name].js',
  target: 'browser',
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
await Bun.write('dist/index.html', Bun.file('index.html'));
await Bun.write('dist/style.css', Bun.file('style.css'));
console.log('built dist/');
```

`serve.js`:

```js
Bun.serve({
  port: 3000,
  async fetch(req) {
    let path = new URL(req.url).pathname;
    if (path === '/') path = '/index.html';
    const file = Bun.file(`dist${path}`);
    if (!(await file.exists())) return new Response('not found', { status: 404 });
    return new Response(file);
  },
});
console.log('serving on http://localhost:3000');
```

- [ ] **Step 2: Write the HTML shell and styles**

`index.html`:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Chorale GA</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <aside id="sidebar">
    <h1>Chorale GA</h1>
    <section class="control-group">
      <label>Key
        <select id="keySelect">
          <option value="0" selected>C</option><option value="2">D</option>
          <option value="4">E</option><option value="5">F</option>
          <option value="7">G</option><option value="9">A</option>
          <option value="11">B</option>
        </select>
      </label>
      <label>Mode
        <select id="modeSelect">
          <option value="major" selected>major</option>
          <option value="minor">minor</option>
        </select>
      </label>
      <label>Phrases (8 beats each)
        <input id="phrasesInput" type="number" min="1" max="4" value="2" />
      </label>
      <label>Population
        <input id="populationInput" type="number" min="20" max="2000" step="20" value="200" />
      </label>
    </section>
    <section class="control-group">
      <button id="startBtn">Start evolution</button>
      <button id="pauseBtn" disabled>Pause</button>
      <button id="playBtn" disabled>Play</button>
      <button id="stopBtn" disabled>Stop audio</button>
    </section>
    <div id="status">idle</div>
    <section id="weights"></section>
  </aside>
  <main>
    <canvas id="pianoroll" width="900" height="420"></canvas>
    <canvas id="chart" width="900" height="160"></canvas>
    <div id="violations"></div>
  </main>
  <script type="module" src="main.js"></script>
</body>
</html>
```

`style.css`:

```css
* { box-sizing: border-box; }
body {
  margin: 0;
  display: grid;
  grid-template-columns: 300px 1fr;
  min-height: 100vh;
  font: 14px/1.4 system-ui, sans-serif;
  background: #14161a;
  color: #e6e6e6;
}
#sidebar { padding: 16px; border-right: 1px solid #2a2e35; overflow-y: auto; }
#sidebar h1 { font-size: 18px; margin: 0 0 12px; }
.control-group { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
label { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
select, input[type="number"] { width: 110px; background: #20242b; color: inherit; border: 1px solid #363c46; border-radius: 4px; padding: 4px; }
button { padding: 8px; background: #2d6cdf; border: none; border-radius: 4px; color: white; cursor: pointer; }
button:disabled { background: #3a3f47; cursor: default; }
#status { color: #9aa3af; margin-bottom: 16px; }
main { padding: 16px; display: flex; flex-direction: column; gap: 16px; }
canvas { background: #1b1e24; border-radius: 6px; width: 100%; height: auto; }
#weights h3 { margin: 12px 0 4px; font-size: 13px; color: #9aa3af; text-transform: capitalize; }
.weight-row { display: grid; grid-template-columns: 1fr 90px 34px; gap: 6px; align-items: center; font-size: 12px; }
#violations table { width: 100%; border-collapse: collapse; font-size: 13px; }
#violations td, #violations th { text-align: left; padding: 4px 8px; border-bottom: 1px solid #2a2e35; }
#violations td:last-child { text-align: right; font-variant-numeric: tabular-nums; }
```

- [ ] **Step 3: Write the main-thread wiring**

`src/main.ts`:

```ts
import { DEFAULT_GA, type GenerationStats } from './core/ga';
import { defaultWeights } from './core/rules';
import type { FromWorker, ToWorker } from './worker/protocol';
import type { GenConfig } from './core/random';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const startBtn = $<HTMLButtonElement>('startBtn');
const pauseBtn = $<HTMLButtonElement>('pauseBtn');
const status = $('status');

const worker = new Worker('evolution.worker.js');
const send = (m: ToWorker) => worker.postMessage(m);

export let latestStats: GenerationStats | null = null;
let weights = defaultWeights();
let paused = false;

function readGenConfig(): GenConfig {
  const phrases = Number($<HTMLInputElement>('phrasesInput').value);
  const beats = phrases * 8;
  return {
    key: {
      tonic: Number($<HTMLSelectElement>('keySelect').value),
      mode: $<HTMLSelectElement>('modeSelect').value as 'major' | 'minor',
    },
    beats,
    phraseEndBeats: Array.from({ length: phrases }, (_, i) => i * 8 + 7),
    slotsPerBeat: 2,
    beatsPerBar: 4,
  };
}

function onSnapshot(stats: GenerationStats): void {
  latestStats = stats;
  status.textContent = `gen ${stats.generation} — best ${stats.bestScore.toFixed(1)}, mean ${stats.meanScore.toFixed(1)}`;
}

worker.onmessage = (e: MessageEvent<FromWorker>) => {
  if (e.data.type === 'snapshot') onSnapshot(e.data.stats);
};

startBtn.onclick = () => {
  send({
    type: 'start',
    genConfig: readGenConfig(),
    gaConfig: { ...DEFAULT_GA, populationSize: Number($<HTMLInputElement>('populationInput').value) },
    weights,
    seed: (Math.random() * 2 ** 31) | 0,
  });
  paused = false;
  pauseBtn.disabled = false;
  pauseBtn.textContent = 'Pause';
  startBtn.textContent = 'Restart evolution';
};

pauseBtn.onclick = () => {
  paused = !paused;
  send({ type: paused ? 'pause' : 'resume' });
  pauseBtn.textContent = paused ? 'Resume' : 'Pause';
};

export function setWeights(w: Record<string, number>): void {
  weights = w;
  send({ type: 'setWeights', weights: w });
}
```

(The `Math.random()` seed here is UI-layer, allowed by the purity constraint, which covers `src/core/**` only.)

- [ ] **Step 4: Build and verify manually**

Run: `bun run dev`
Open http://localhost:3000. Expected:
- Dark two-column layout renders, no console errors.
- Click **Start evolution** → status line begins updating with generation numbers and a *decreasing* best score several times per second.
- **Pause** freezes it; **Resume** continues.

- [ ] **Step 5: Run full suite, then commit**

Run: `bun test && bun run typecheck`
Expected: PASS.

```bash
git add build.js serve.js index.html style.css src/main.ts
git commit -m "feat: build pipeline, app shell, and live evolution wiring

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 15: Piano roll

**Files:**
- Create: `src/ui/pianoRoll.ts`
- Modify: `src/main.ts` (extend `onSnapshot`)
- Test: `test/pianoRoll.test.ts`

**Interfaces:**
- Consumes: `Chorale`, slots.
- Produces:
  - `interface NoteRect { x: number; y: number; w: number; h: number; voice: number; midi: number }`
  - `noteRects(c: Chorale, width: number, height: number): NoteRect[]` — pure layout: pitch window MIDI 38–81 mapped top-down, one rect per note (onset plus its trailing holds)
  - `drawPianoRoll(canvas: HTMLCanvasElement, c: Chorale | null): void`
  - `VOICE_COLORS: readonly string[]`

- [ ] **Step 1: Write the failing test**

`test/pianoRoll.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/pianoRoll.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

`src/ui/pianoRoll.ts`:

```ts
import type { Chorale } from '../core/types';

export const VOICE_COLORS = ['#e4572e', '#f3a712', '#76b041', '#17bebb'] as const;

const LO = 38;
const HI = 81;

export interface NoteRect {
  x: number;
  y: number;
  w: number;
  h: number;
  voice: number;
  midi: number;
}

export function noteRects(c: Chorale, width: number, height: number): NoteRect[] {
  const totalSlots = c.voices[0].length;
  const slotW = width / totalSlots;
  const rowH = height / (HI - LO + 1);
  const out: NoteRect[] = [];
  for (let v = 0; v < 4; v++) {
    let start = -1;
    let midi = -1;
    const flush = (end: number) => {
      if (start >= 0 && midi >= 0) {
        out.push({
          x: start * slotW,
          y: (HI - midi) * rowH,
          w: (end - start) * slotW,
          h: rowH,
          voice: v,
          midi,
        });
      }
      start = -1;
      midi = -1;
    };
    for (let s = 0; s < totalSlots; s++) {
      const slot = c.voices[v][s];
      if (slot.kind === 'onset') {
        flush(s);
        start = s;
        midi = slot.midi;
      } else if (slot.kind === 'rest') {
        flush(s);
      }
    }
    flush(totalSlots);
  }
  return out;
}

export function drawPianoRoll(canvas: HTMLCanvasElement, c: Chorale | null): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!c) return;
  // beat gridlines
  ctx.strokeStyle = '#262b33';
  const totalSlots = c.voices[0].length;
  for (let s = 0; s <= totalSlots; s += c.slotsPerBeat) {
    const x = (s / totalSlots) * canvas.width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (const r of noteRects(c, canvas.width, canvas.height)) {
    ctx.fillStyle = VOICE_COLORS[r.voice];
    ctx.fillRect(r.x + 1, r.y, Math.max(2, r.w - 2), Math.max(2, r.h - 1));
  }
}
```

- [ ] **Step 4: Wire into main**

In `src/main.ts`, add to the imports:

```ts
import { drawPianoRoll } from './ui/pianoRoll';
```

Add after the `status` declaration:

```ts
const pianoroll = $<HTMLCanvasElement>('pianoroll');
```

Extend `onSnapshot` — the function body becomes:

```ts
function onSnapshot(stats: GenerationStats): void {
  latestStats = stats;
  status.textContent = `gen ${stats.generation} — best ${stats.bestScore.toFixed(1)}, mean ${stats.meanScore.toFixed(1)}`;
  drawPianoRoll(pianoroll, stats.best);
}
```

- [ ] **Step 5: Verify manually and run suite**

Run: `bun test && bun run typecheck && bun run dev`
Expected: tests PASS. In the browser, starting evolution shows four color-coded voices as horizontal bars, visibly reorganizing toward smoother lines within ~20 seconds.

- [ ] **Step 6: Commit**

```bash
git add src/ui/pianoRoll.ts src/main.ts test/pianoRoll.test.ts
git commit -m "feat: live piano-roll rendering of the fittest chorale

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 16: Fitness chart and violation table

**Files:**
- Create: `src/ui/fitnessChart.ts`, `src/ui/violationTable.ts`
- Modify: `src/main.ts`
- Test: `test/uiPure.test.ts`

**Interfaces:**
- Consumes: `GenerationStats`, `RULES`.
- Produces:
  - `class FitnessChart { get length(): number; push(best: number, mean: number): void; reset(): void; draw(canvas: HTMLCanvasElement): void }` — keeps full history, draws best (solid) and mean (faint) polylines autoscaled
  - `violationRowsHtml(byRule: Record<string, number>, rules: RuleDef[]): string` — pure: one `<tr>` per rule with a nonzero contribution, sorted by |contribution| descending, values to 1 decimal
  - `renderViolationTable(el: HTMLElement, byRule: Record<string, number>): void`

- [ ] **Step 1: Write the failing test**

`test/uiPure.test.ts`:

```ts
import { expect, test } from 'bun:test';
import { violationRowsHtml } from '../src/ui/violationTable';
import { FitnessChart } from '../src/ui/fitnessChart';
import { RULES } from '../src/core/rules';

test('violationRowsHtml sorts by contribution and skips zeros', () => {
  const byRule = Object.fromEntries(RULES.map((r) => [r.id, 0]));
  byRule.parallelPerfects = 20;
  byRule.spacing = 5;
  byRule.sopranoShape = -0.4;
  const html = violationRowsHtml(byRule, RULES);
  const first = html.indexOf('Parallel 5ths/8ves');
  const second = html.indexOf('Spacing');
  const third = html.indexOf('Soprano shape');
  expect(first).toBeGreaterThan(-1);
  expect(second).toBeGreaterThan(first);
  expect(third).toBeGreaterThan(second);
  expect(html).not.toContain('Cadences'); // zero contribution omitted
  expect(html).toContain('20.0');
});

test('FitnessChart accumulates history', () => {
  const chart = new FitnessChart();
  chart.push(100, 200);
  chart.push(80, 150);
  expect(chart.length).toBe(2);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/uiPure.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Write the implementations**

`src/ui/fitnessChart.ts`:

```ts
export class FitnessChart {
  private best: number[] = [];
  private mean: number[] = [];

  get length(): number {
    return this.best.length;
  }

  push(best: number, mean: number): void {
    this.best.push(best);
    this.mean.push(mean);
  }

  reset(): void {
    this.best = [];
    this.mean = [];
  }

  draw(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d');
    if (!ctx || this.best.length < 2) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const all = [...this.best, ...this.mean];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const span = hi - lo || 1;
    const line = (data: number[], color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      data.forEach((v, i) => {
        const x = (i / (data.length - 1)) * canvas.width;
        const y = canvas.height - ((v - lo) / span) * (canvas.height - 8) - 4;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      });
      ctx.stroke();
    };
    line(this.mean, '#3a4250');
    line(this.best, '#2d6cdf');
  }
}
```

`src/ui/violationTable.ts`:

```ts
import { RULES, type RuleDef } from '../core/rules';

export function violationRowsHtml(byRule: Record<string, number>, rules: RuleDef[]): string {
  return rules
    .map((r) => ({ rule: r, value: byRule[r.id] ?? 0 }))
    .filter((e) => e.value !== 0)
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .map((e) => `<tr><td>${e.rule.label}</td><td>${e.value.toFixed(1)}</td></tr>`)
    .join('');
}

export function renderViolationTable(el: HTMLElement, byRule: Record<string, number>): void {
  el.innerHTML = `<table><thead><tr><th>Rule</th><th>Penalty</th></tr></thead><tbody>${violationRowsHtml(byRule, RULES)}</tbody></table>`;
}
```

- [ ] **Step 4: Wire into main**

In `src/main.ts`, add imports:

```ts
import { FitnessChart } from './ui/fitnessChart';
import { renderViolationTable } from './ui/violationTable';
```

Add after the `pianoroll` declaration:

```ts
const chartCanvas = $<HTMLCanvasElement>('chart');
const violationsEl = $('violations');
const chart = new FitnessChart();
```

Extend `onSnapshot` body with:

```ts
  chart.push(stats.bestScore, stats.meanScore);
  chart.draw(chartCanvas);
  renderViolationTable(violationsEl, stats.byRule);
```

In `startBtn.onclick`, add `chart.reset();` before `send({...})`.

- [ ] **Step 5: Verify and commit**

Run: `bun test && bun run typecheck && bun run dev`
Expected: tests PASS; in the browser the chart draws descending blue (best) and grey (mean) curves and the table shows the biggest offenders shrinking over time.

```bash
git add src/ui/fitnessChart.ts src/ui/violationTable.ts src/main.ts test/uiPure.test.ts
git commit -m "feat: fitness history chart and per-rule violation table

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 17: Web Audio playback

**Files:**
- Create: `src/ui/audio.ts`
- Modify: `src/main.ts`
- Test: `test/audio.test.ts`

**Interfaces:**
- Consumes: `Chorale`.
- Produces:
  - `interface NoteEvent { timeBeats: number; durBeats: number; midi: number; voice: number }`
  - `noteEvents(c: Chorale): NoteEvent[]` — pure; merges onset+holds into sustained notes; inserts a 1-beat breath *after* each phrase-end beat (subsequent events shift later)
  - `midiToFreq(midi: number): number`
  - `class Player { get playing(): boolean; play(c: Chorale, bpm: number, onEnded?: () => void): void; stop(): void }` — triangle oscillator + gain envelope per note (attack 0.02 s, release 0.1 s, gain 0.12), all scheduled on the AudioContext clock at start

- [ ] **Step 1: Write the failing test**

`test/audio.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/audio.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

`src/ui/audio.ts`:

```ts
import type { Chorale } from '../core/types';

export interface NoteEvent {
  timeBeats: number;
  durBeats: number;
  midi: number;
  voice: number;
}

export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function noteEvents(c: Chorale): NoteEvent[] {
  const spb = c.slotsPerBeat;
  const totalSlots = c.voices[0].length;
  const breathAfterSlot = new Set(c.phraseEndBeats.map((b) => (b + 1) * spb - 1));
  // beat-time offset per slot, accounting for inserted breaths
  const slotTime: number[] = [];
  let offset = 0;
  for (let s = 0; s < totalSlots; s++) {
    slotTime.push(s / spb + offset);
    if (breathAfterSlot.has(s)) offset += 1;
  }
  const endTime = (s: number) => (s < totalSlots ? slotTime[s] : totalSlots / spb + offset);

  const out: NoteEvent[] = [];
  for (let v = 0; v < 4; v++) {
    let start = -1;
    let midi = -1;
    const flush = (endSlot: number) => {
      if (start >= 0) {
        // duration ends at the raw grid end of the note, not including any breath shift inside it
        const rawDur = (endSlot - start) / spb;
        out.push({ timeBeats: slotTime[start], durBeats: rawDur, midi, voice: v });
      }
      start = -1;
    };
    for (let s = 0; s < totalSlots; s++) {
      const slot = c.voices[v][s];
      if (slot.kind === 'onset') {
        flush(s);
        start = s;
        midi = slot.midi;
      } else if (slot.kind === 'rest') {
        flush(s);
      }
    }
    flush(totalSlots);
  }
  return out;
}

export class Player {
  private ctx: AudioContext | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;

  get playing(): boolean {
    return this.ctx !== null;
  }

  play(c: Chorale, bpm: number, onEnded?: () => void): void {
    this.stop();
    const ctx = new AudioContext();
    this.ctx = ctx;
    const secPerBeat = 60 / bpm;
    const t0 = ctx.currentTime + 0.05;
    let end = 0;
    for (const ev of noteEvents(c)) {
      const start = t0 + ev.timeBeats * secPerBeat;
      const stop = start + ev.durBeats * secPerBeat;
      end = Math.max(end, stop);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = midiToFreq(ev.midi);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
      gain.gain.setValueAtTime(0.12, Math.max(start + 0.02, stop - 0.1));
      gain.gain.linearRampToValueAtTime(0, stop);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(stop + 0.05);
    }
    this.stopTimer = setTimeout(() => {
      this.stop();
      onEnded?.();
    }, (end - ctx.currentTime + 0.2) * 1000);
  }

  stop(): void {
    if (this.stopTimer) clearTimeout(this.stopTimer);
    this.stopTimer = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
```

- [ ] **Step 4: Wire into main**

In `src/main.ts`, add import:

```ts
import { Player } from './ui/audio';
```

Add after the `chart` declaration:

```ts
const playBtn = $<HTMLButtonElement>('playBtn');
const stopBtn = $<HTMLButtonElement>('stopBtn');
const player = new Player();
```

Extend `onSnapshot` body with:

```ts
  playBtn.disabled = false;
```

Add button handlers at the bottom of the file:

```ts
playBtn.onclick = () => {
  if (!latestStats) return;
  player.play(latestStats.best, 76, () => {
    stopBtn.disabled = true;
  });
  stopBtn.disabled = false;
};

stopBtn.onclick = () => {
  player.stop();
  stopBtn.disabled = true;
};
```

- [ ] **Step 5: Verify and commit**

Run: `bun test && bun run typecheck && bun run dev`
Expected: tests PASS. In the browser: start evolution, wait ~15 seconds, press **Play** — a four-voice organ-ish chorale plays at 76 BPM with a breath between phrases; **Stop audio** cuts it off. Early generations sound rough; later ones noticeably more consonant.

```bash
git add src/ui/audio.ts src/main.ts test/audio.test.ts
git commit -m "feat: Web Audio playback of the fittest chorale

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 18: Rule-weight sliders and README update

**Files:**
- Create: `src/ui/weightControls.ts`
- Modify: `src/main.ts`, `README.md`
- Test: `test/weightControls.test.ts`

**Interfaces:**
- Consumes: `RULES`, `defaultWeights`, `setWeights` from main.
- Produces:
  - `groupedRules(rules: RuleDef[]): Map<string, RuleDef[]>` — pure, insertion-ordered by group
  - `initWeightControls(root: HTMLElement, rules: RuleDef[], initial: Record<string, number>, onChange: (w: Record<string, number>) => void): void` — renders one `<h3>` per group and a `.weight-row` (label + range input 0…maxWeight step 0.5 + numeric readout) per rule; every slider input fires `onChange` with the complete weights object

- [ ] **Step 1: Write the failing test**

`test/weightControls.test.ts`:

```ts
import { expect, test } from 'bun:test';
import { groupedRules } from '../src/ui/weightControls';
import { RULES } from '../src/core/rules';

test('groupedRules buckets every rule exactly once, groups in order', () => {
  const groups = groupedRules(RULES);
  expect([...groups.keys()]).toEqual(['voiceLeading', 'harmony', 'form', 'melody']);
  const total = [...groups.values()].reduce((n, arr) => n + arr.length, 0);
  expect(total).toBe(RULES.length);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test test/weightControls.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

`src/ui/weightControls.ts`:

```ts
import type { RuleDef } from '../core/rules';

export function groupedRules(rules: RuleDef[]): Map<string, RuleDef[]> {
  const groups = new Map<string, RuleDef[]>();
  for (const r of rules) {
    if (!groups.has(r.group)) groups.set(r.group, []);
    groups.get(r.group)!.push(r);
  }
  return groups;
}

export function initWeightControls(
  root: HTMLElement,
  rules: RuleDef[],
  initial: Record<string, number>,
  onChange: (w: Record<string, number>) => void,
): void {
  const weights = { ...initial };
  root.textContent = '';
  for (const [group, defs] of groupedRules(rules)) {
    const h = document.createElement('h3');
    h.textContent = group;
    root.appendChild(h);
    for (const def of defs) {
      const row = document.createElement('div');
      row.className = 'weight-row';
      const label = document.createElement('span');
      label.textContent = def.label;
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = '0';
      slider.max = String(def.maxWeight);
      slider.step = '0.5';
      slider.value = String(weights[def.id]);
      const readout = document.createElement('span');
      readout.textContent = String(weights[def.id]);
      slider.oninput = () => {
        weights[def.id] = Number(slider.value);
        readout.textContent = slider.value;
        onChange({ ...weights });
      };
      row.append(label, slider, readout);
      root.appendChild(row);
    }
  }
}
```

- [ ] **Step 4: Wire into main**

In `src/main.ts`, add imports:

```ts
import { RULES } from './core/rules';
import { initWeightControls } from './ui/weightControls';
```

Add at the bottom of the file:

```ts
initWeightControls($('weights'), RULES, weights, (w) => setWeights(w));
```

- [ ] **Step 5: Update the README**

Replace the `## Development` section of `README.md` with:

```markdown
## Development

```bash
bun install
bun run dev    # build + serve on http://localhost:3000
bun test       # unit tests for all core modules
```

Pick a key, hit **Start evolution**, and watch the piano roll organize itself.
Press **Play** to hear the current best. Every rule in the fitness function has
a weight slider — drag them mid-run and the population immediately starts
optimizing for your dialect of the common practice period.
```

Also delete the "Status: early design phase" blockquote near the top and replace it with:

```markdown
> **Status:** working MVP — homorhythmic chorales. Variable rhythm, MIDI
> export, and island-model evolution are on the roadmap (see the design spec).
```

- [ ] **Step 6: Final verification**

Run: `bun test && bun run typecheck && bun run dev`
Expected: all tests PASS. In the browser:
- Sliders render grouped under four headings.
- Dragging **Parallel 5ths/8ves** to 0 mid-run makes the `Parallel` row vanish from the violation table over subsequent generations (the GA stops caring); restoring it brings pressure back.
- Full loop works: configure → evolve → watch → play → tweak.

- [ ] **Step 7: Commit**

```bash
git add src/ui/weightControls.ts src/main.ts test/weightControls.test.ts README.md
git commit -m "feat: live rule-weight sliders and README usage docs

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

## Post-MVP backlog (do not build now)

Recorded so nobody "helpfully" adds them early: variable rhythm operators (note split/merge, passing tones) with dissonance-treatment rules; MIDI export; island-model workers; violation highlighting on the piano roll; selectable meters; GitHub Pages deploy workflow.
