---
name: verify
description: Build, serve, and drive chorale-ga in headless Chrome to verify changes end-to-end
---

# Verifying chorale-ga

## Build and serve

```bash
bun run build          # bundles src/main.ts + worker to dist/
bun serve.js           # static server on http://localhost:3000 (run in background)
```

## Drive it (headless Chrome via playwright-core)

No Playwright browser download needed — use the system Chrome:

```ts
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
```

Install `playwright-core` in a scratch dir (not this repo — zero-dep constraint).

## Flows worth driving

- `#startBtn` → `#status` shows `gen N — best X, mean Y`; gen climbs (~90 gen/s
  at population 200), best is monotonically non-increasing (elitism).
- `#pauseBtn` toggles Pause/Resume; while paused, gen freezes. Rapid-toggle it
  several times and confirm the gen/s rate stays ~constant (guards the worker
  epoch-token race).
- Canvas sanity: read `#pianoroll` / `#chart` pixels via `getImageData` and
  count non-transparent pixels (>0 after a few seconds of evolution).
- `#playBtn` enables `#stopBtn`; `#stopBtn` disables itself. (Audio itself is
  inaudible headless — button state + no console errors is the check.)
- Sliders: set a `#weights input[type=range]` value and dispatch an `input`
  event; evolution must keep running and the violation table re-sorts.
- Restart mid-run resets the generation counter and chart.
- Try minor mode + small population for a config-space probe.

## Gotchas

- Collect `console`/`pageerror` events; the only expected 404 is
  `/favicon.ico` (none shipped).
- The worker must be created with `{ type: 'module' }` — Bun emits ESM.
