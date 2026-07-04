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

  const tick = () => {
    if (!running || !engine) return;
    const stats = engine.step();
    if (now() - lastPost >= THROTTLE_MS) {
      post({ type: 'snapshot', stats });
      lastPost = now();
    }
    schedule(tick);
  };

  return (msg: ToWorker) => {
    switch (msg.type) {
      case 'start':
        engine = new Engine(msg.genConfig, msg.gaConfig, msg.weights, msg.seed);
        running = true;
        lastPost = -Infinity;
        schedule(tick);
        break;
      case 'pause':
        running = false;
        break;
      case 'resume':
        if (engine && !running) {
          running = true;
          schedule(tick);
        }
        break;
      case 'setWeights':
        engine?.setWeights(msg.weights);
        break;
    }
  };
}
