import { cloneChorale, type Chorale } from './types';
import { evaluate } from './fitness';
import { mulberry32, randomChorale, type GenConfig, type RNG } from './random';
import { crossoverBeats, mutateChorale, tournament, type MutationRates } from './operators';

export interface GAConfig {
  populationSize: number;
  tournamentK: number;
  eliteFraction: number;
  crossoverRate: number;
  rates: MutationRates;
}

export const DEFAULT_GA: GAConfig = {
  populationSize: 200,
  tournamentK: 3,
  eliteFraction: 0.02,
  crossoverRate: 0.9,
  rates: { nudge: 0.2, rerandomize: 0.06, revoice: 0.06 },
};

export interface GenerationStats {
  generation: number;
  bestScore: number;
  meanScore: number;
  best: Chorale;
  byRule: Record<string, number>;
}

export class Engine {
  private pop: Chorale[];
  private rng: RNG;
  private generation = 0;

  constructor(
    genCfg: GenConfig,
    private gaCfg: GAConfig,
    private weights: Record<string, number>,
    seed: number,
  ) {
    this.rng = mulberry32(seed);
    this.pop = Array.from({ length: gaCfg.populationSize }, () => randomChorale(genCfg, this.rng));
  }

  setWeights(w: Record<string, number>): void {
    this.weights = { ...w };
  }

  step(): GenerationStats {
    const evals = this.pop.map((c) => evaluate(c, this.weights));
    const scores = evals.map((e) => e.score);
    const order = scores.map((_, i) => i).sort((x, y) => scores[x] - scores[y]);
    const eliteN = Math.max(1, Math.round(this.gaCfg.eliteFraction * this.pop.length));

    const next: Chorale[] = order.slice(0, eliteN).map((i) => cloneChorale(this.pop[i]));
    while (next.length < this.pop.length) {
      const p1 = this.pop[tournament(scores, this.gaCfg.tournamentK, this.rng)];
      const p2 = this.pop[tournament(scores, this.gaCfg.tournamentK, this.rng)];
      const base = this.rng() < this.gaCfg.crossoverRate ? crossoverBeats(p1, p2, this.rng) : cloneChorale(p1);
      next.push(mutateChorale(base, this.gaCfg.rates, this.rng));
    }

    this.generation++;
    const bi = order[0];
    const stats: GenerationStats = {
      generation: this.generation,
      bestScore: scores[bi],
      meanScore: scores.reduce((a, b) => a + b, 0) / scores.length,
      best: cloneChorale(this.pop[bi]),
      byRule: evals[bi].byRule,
    };
    this.pop = next;
    return stats;
  }
}
