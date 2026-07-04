# Chorale GA

A genetic algorithm that evolves four-voice (SATB) chorales from scratch, using
western harmony and voice-leading rules as its fitness function. Watch a
population of random noise get bred, mutated, and selected into something
listenable — live in the browser, with every rule weight under your control.

> **Status:** early design phase. See the
> [design spec](docs/superpowers/specs/2026-07-04-chorale-ga-design.md) for
> where this is headed.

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

Nothing to run yet. This section will grow as the project does.

## Related projects

- [squint-art](https://github.com/pqmcgill/squint-art) — a genetic algorithm
  that evolves polygon art toward a reference image; this project's spiritual
  sibling.
