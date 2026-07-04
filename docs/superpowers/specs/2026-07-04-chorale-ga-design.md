# Chorale GA — Design

**Date:** 2026-07-04
**Status:** Approved design, pre-implementation

## Summary

A browser app that evolves four-voice (SATB) chorales from scratch using a genetic
algorithm. The fitness function encodes western harmony and voice-leading rules as
weighted penalties, tunable live from the UI. The app shows the current best
individual as a piano roll, charts fitness over generations with a per-rule
violation breakdown, and plays the result through a Web Audio synth.

## Goals

- Generate listenable homorhythmic chorales (MVP) with a path to variable rhythm.
- Make the fitness function transparent and tunable: turning rule weights and
  hearing the style shift is a core feature, and the violation breakdown is the
  primary debugging tool.
- Keep everything runnable as static files served from anywhere (GitHub Pages).

## Non-Goals (MVP)

- Variable rhythm evolution (architecture supports it; operators don't enable it).
- MIDI export (easy later add; noted in Future Work).
- Real staff notation rendering (piano roll only).
- Melody harmonization mode (evolve-from-scratch only).
- Multi-worker island model (protocol designed for it; not built).

## Stack

Vanilla TypeScript, Bun for build and tests, no framework, no runtime
dependencies. Same shape as `polygon-ga`. No WASM unless fitness profiling ever
demands it (it should not: a chorale genome is a few hundred small integers and
fitness is integer rule-checking — plain TS in a worker evaluates tens of
thousands of individuals per second).

## Architecture

Three layers, strictly separated:

1. **Core** — pure TS modules, no DOM, no worker APIs: genome representation,
   slicer, chord annotator, fitness rules, GA operators, random generation.
   Everything unit-testable with `bun test`.
2. **Worker** — one web worker hosting the evolution loop. Receives config
   (key, length, rule weights, GA params), posts throttled progress snapshots
   (best genome, fitness stats, per-rule penalty breakdown). The message
   protocol is designed so N workers (island model) is an extension, not a
   rewrite.
3. **UI** — main thread: controls sidebar, piano-roll canvas, fitness chart,
   rule-violation table, transport, Web Audio playback. Talks to the worker
   only through the message protocol.

**User flow:** pick key/mode and phrase length (meter is fixed at 4/4 in the
MVP) → Evolve → watch piano roll,
fitness chart, and rule breakdown update live → Play anytime to hear the
current best → tweak rule weights mid-run and hear the style shift.

## Representation

### Genome: piano-roll grid with sustain

```ts
interface Chorale {
  key: Key;              // tonic pitch class + mode (major | minor), fixed per run
  slotsPerBeat: number;  // 2 (eighth-note resolution), fixed
  voices: [Voice, Voice, Voice, Voice]; // soprano, alto, tenor, bass
}

type Slot =
  | { kind: 'onset'; midi: number }
  | { kind: 'hold' }
  | { kind: 'rest' };

type Voice = Slot[]; // all four voices the same length
```

- Pitches are MIDI numbers, clamped to standard SATB ranges
  (soprano C4–G5, alto G3–D5, tenor C3–G4, bass E2–C4).
- **MVP constraint lives in the operators, not the data model:** generation and
  mutation only produce the homorhythmic subspace — every voice onsets together
  on beat slots, holds on off-beat slots, longer holds at phrase ends. The
  representation itself supports arbitrary rhythm from day one, so unlocking
  variable rhythm later is new operators plus new rules, not a rewrite.

### Slicer

Pure function `slice(chorale): Slice[]` — the bridge between genome and rules.
Emits one slice per vertical onset moment:

```ts
interface Slice {
  midi: [number, number, number, number];     // sounding pitch per voice (SATB)
  moved: [boolean, boolean, boolean, boolean]; // did this voice onset here?
  beatStrength: 'strong' | 'weak' | 'off';
  isPhraseEnd: boolean;
}
```

**All fitness rules consume `Slice[]`, never the raw genome.** In the MVP,
slices map 1:1 to beats; when rhythm mutations unlock, the slicer keeps feeding
rules correct chord pairs unchanged.

### Chord annotator

A second pure pass annotates each slice with a best-guess harmonic
interpretation — root, quality, roman numeral relative to the run's key, or
`nonharmonic` — via template matching against diatonic triads and sevenths.
Harmony rules read annotations; voice-leading rules read raw pitches. Both are
downstream of the slicer.

## Fitness Function

**Structure:** fitness = weighted sum of penalties; lower is better (UI displays
inverted so higher reads as fitter). Each rule is a pure function
`(slices, annotations, config) => Violation[]`. A violation carries its slice
index, the voices involved, and a human-readable description, so the UI can
show exactly why an individual scores what it does (and can later highlight
offending notes in the piano roll). Every rule has a default weight and a UI
slider from 0 (off) to a per-rule max.

### Rule catalog (MVP)

**Voice leading (slice-pair rules)**
- Parallel fifths and octaves between any voice pair — heavy.
- Hidden/direct fifths and octaves into outer voices with soprano leap — light.
- Voice crossing and voice overlap — medium.
- Spacing: more than an octave between adjacent upper voices (S–A, A–T) — medium.
- Large melodic leaps (> major 6th) penalized, scaled by size; leap followed by
  stepwise return rewarded — light.
- Leading tone resolves up to tonic at cadences; chordal sevenths resolve down — heavy.

**Harmony (per-slice and progression rules)**
- Unrecognizable sonority (no diatonic chord match) — heavy.
- Doubling: reward doubled root; penalize doubled leading tone and third-heavy
  voicings.
- Incomplete triads (missing third or fifth) — light.
- Functional progression: penalize retrogressions (e.g., V→IV) via a simple
  transition table over roman numerals — medium.
- Second-inversion chords outside cadential 6-4 context — light.

**Form (global rules)**
- Piece starts on I — heavy.
- Each phrase end forms a real cadence (authentic or half) — heavy.
- Final cadence is an authentic V→I, tonic in soprano preferred — heavy.

**Melodic interest (anti-boredom terms)**
- Penalize static soprano (repeated notes, tiny range) — pure rule-following
  converges on dull music; this pushes back.
- Reward stepwise soprano motion and a contour with a single climax.

### Tuning

The default weights will not be right on the first try. The per-rule violation
breakdown in the UI is the debugger for this layer and is an MVP feature, not a
nicety. Hand-encoded Bach chorale phrases serve as regression fixtures: they
must score well under default weights (see Testing).

## GA Engine

Classic generational GA in the worker:

- **Initialization:** random homorhythmic chorales — random in-range pitches per
  voice per beat, optionally seeded from random diatonic chord tones so
  generation 0 is not pure noise.
- **Selection:** tournament, k = 3; elitism, top ~2% carried over unchanged.
- **Crossover:** single-point at a beat boundary, swapping tails across all four
  voices together — cutting voices independently would destroy the vertical
  sonorities that fitness rewards.
- **Mutation** (rates configurable):
  - Pitch nudge: move one note ±1–2 scale degrees, range-clamped.
  - Beat re-randomize: replace one voice's pitch at one beat.
  - Chord re-voice: keep a beat's pitch classes, reshuffle octave/voice
    assignments.
  - *(Post-MVP, same operator interface: note split/merge, passing-tone
    insertion.)*
- **Loop:** evolve continuously; post a snapshot (best genome, fitness stats,
  per-rule breakdown) to the UI ~4×/sec. Rule-weight changes mid-run update the
  config and rescore; evolution continues uninterrupted.

## UI

Single page, `polygon-ga` spirit:

- **Controls sidebar:** key/mode, phrase length/count, GA parameters
  (population, mutation rates), rule-weight sliders grouped by rule category.
- **Piano-roll canvas:** current best individual, one color per voice, live.
- **Fitness chart:** best and mean fitness over generations.
- **Violation table:** per-rule penalty contribution for the current best, live.
- **Transport:** Start/Pause evolution; Play/Stop audio.

## Playback

Web Audio, no samples. One synth voice per SATB part — slightly detuned
triangle/sine oscillator blend into a gain envelope for an organ-ish tone.
Notes scheduled from the genome grid at a chosen BPM using standard lookahead
scheduling. Playback plays a snapshot of the current best; evolution continues
underneath.

## Testing

All core modules are pure functions; `bun test` covers:

- **Slicer:** hand-built genomes → expected slices, including holds, rests, and
  phrase ends.
- **Fitness rules:** textbook positive and negative examples per rule — a known
  parallel-fifth pair must flag; a legal progression must not.
- **Chord annotator:** known voicings → expected roman numerals; ambiguous and
  nonharmonic cases.
- **GA operators:** invariants — range clamping, homorhythm preservation,
  crossover keeps voices aligned.
- **Regression fixtures:** hand-encoded Bach chorale phrases must score well
  under default weights.

## Conscious MVP Descopes (found in final review; spec text above is aspirational for these)

- Playback tone is a single triangle oscillator (not the detuned triangle/sine
  blend) and schedules the whole piece at once rather than lookahead-windowed —
  fine at MVP piece lengths.
- Regression fixture is one hand-verified textbook I–IV–V–I phrase, not encoded
  Bach chorales (add real Bach phrases as further anchors later).
- Phrase length is fixed at 8 beats; the UI selects phrase count only.
- Phrase-end "longer notes" are realized as a playback breath, not genome-level
  durations.
- The leading-tone rule penalizes unresolved leading tones in ALL voices on
  every V→I; the textbook-legal inner-voice frustrated leading tone is not yet
  exempted (future tuning knob).

## Future Work (explicitly out of MVP)

- Variable rhythm: unlock split/merge/passing-tone mutations; add dissonance-
  treatment rules (passing and neighbor tones on weak beats). Slicer, playback,
  and rendering already handle it.
- MIDI export of the best individual.
- Island-model evolution across N workers (message protocol already shaped
  for it).
- Selectable meters beyond 4/4.
- Piano-roll highlighting of violation locations.
- Minor-mode refinements (raised leading tone handling is in MVP via the
  annotator; melodic-minor voice-leading rules can deepen later).

## Key Decisions Log

| Decision | Choice | Why |
|---|---|---|
| Texture | SATB homorhythmic chorale | Voice-leading rules are complete and checkable in this domain |
| Scope | Evolve everything from scratch | "Hit a button, get a piece" — generative app, not harmonization tool |
| Platform | Browser, vanilla TS + Bun | Serve anywhere; JS JIT beats pure Python for integer loops; owner knows the stack |
| Rhythm | Grid-with-sustain genome, rhythm-locked operators | Variable rhythm becomes an unlock, not a rewrite |
| Fitness | Weighted penalties, UI-tunable | Tuning knobs are the fun and the debugger |
| Engine | Single worker, generational GA | Fitness is cheap; islands are a later extension |
