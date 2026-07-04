import { createHandler } from './handler';
import type { ToWorker } from './protocol';

const handle = createHandler(
  (m) => postMessage(m),
  (fn) => setTimeout(fn, 0),
  () => performance.now(),
);

onmessage = (e: MessageEvent<ToWorker>) => handle(e.data);
