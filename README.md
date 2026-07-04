# Chorale GA

A genetic algorithm that evolves four-voice (SATB) chorales from scratch, using
western harmony and voice-leading rules as its fitness function. Watch a
population of random noise get bred, mutated, and selected into something
listenable — live in the browser, with every rule weight under your control.

> **Status:** working MVP — homorhythmic chorales. Variable rhythm, MIDI
> export, and island-model evolution are on the roadmap (see the design spec).

## The idea

Each individual in the population is a short four-voice chorale on a piano-roll
grid. Fitness is a weighted sum of penalties from the classical rulebook —
parallel fifths, voice crossing, spacing, doubling, functional harmony,
cadences — plus a few anti-boredom terms so the winner isn't just *correct*,
it's worth hearing. Every rule's weight is a slider in the UI: turn the knobs
and hear the style shift.

Planned features:

- Live piano-roll view of the current fittest chorale
- Web Audio playback while evolution runs
- Fitness chart and per-rule violation breakdown
- Tunable rule weights, GA parameters, key/mode, and phrase length

## Stack

Vanilla TypeScript, built and tested with [Bun](https://bun.sh). GA runs in a
web worker; UI is a single static page — no framework, no runtime dependencies.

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

## Related projects

- [squint-art](https://github.com/pqmcgill/squint-art) — a genetic algorithm
  that evolves polygon art toward a reference image; this project's spiritual
  sibling.
