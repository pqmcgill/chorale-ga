import type { GAConfig, GenerationStats } from '../core/ga';
import type { GenConfig } from '../core/random';

export type ToWorker =
  | { type: 'start'; genConfig: GenConfig; gaConfig: GAConfig; weights: Record<string, number>; seed: number }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'setWeights'; weights: Record<string, number> };

export type FromWorker = { type: 'snapshot'; stats: GenerationStats };
