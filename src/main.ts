import { DEFAULT_GA, type GenerationStats } from './core/ga';
import { defaultWeights } from './core/rules';
import type { FromWorker, ToWorker } from './worker/protocol';
import type { GenConfig } from './core/random';
import { drawPianoRoll } from './ui/pianoRoll';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const startBtn = $<HTMLButtonElement>('startBtn');
const pauseBtn = $<HTMLButtonElement>('pauseBtn');
const status = $('status');
const pianoroll = $<HTMLCanvasElement>('pianoroll');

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
  drawPianoRoll(pianoroll, stats.best);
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
