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
