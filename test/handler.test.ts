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
