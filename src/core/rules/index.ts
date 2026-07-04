import type { RuleFn } from './types';
import {
  parallelPerfects, hiddenPerfects, voiceCrossing, voiceOverlap,
  spacing, melodicLeaps, tendencyResolution,
} from './voiceLeading';
import {
  nonharmonicSonority, badDoubling, incompleteTriad, retrogression, sixFourMisuse,
} from './harmony';
import { startOnTonic, cadences } from './form';
import { sopranoDullness, sopranoShape } from './melody';

export type RuleGroup = 'voiceLeading' | 'harmony' | 'form' | 'melody';

export interface RuleDef {
  id: string;
  label: string;
  group: RuleGroup;
  defaultWeight: number;
  maxWeight: number;
  fn: RuleFn;
}

export const RULES: RuleDef[] = [
  { id: 'parallelPerfects', label: 'Parallel 5ths/8ves', group: 'voiceLeading', defaultWeight: 10, maxWeight: 30, fn: parallelPerfects },
  { id: 'hiddenPerfects', label: 'Hidden 5ths/8ves', group: 'voiceLeading', defaultWeight: 2, maxWeight: 10, fn: hiddenPerfects },
  { id: 'voiceCrossing', label: 'Voice crossing', group: 'voiceLeading', defaultWeight: 5, maxWeight: 15, fn: voiceCrossing },
  { id: 'voiceOverlap', label: 'Voice overlap', group: 'voiceLeading', defaultWeight: 4, maxWeight: 12, fn: voiceOverlap },
  { id: 'spacing', label: 'Spacing', group: 'voiceLeading', defaultWeight: 5, maxWeight: 15, fn: spacing },
  { id: 'melodicLeaps', label: 'Melodic leaps', group: 'voiceLeading', defaultWeight: 2, maxWeight: 10, fn: melodicLeaps },
  { id: 'tendencyResolution', label: 'Tendency tones', group: 'voiceLeading', defaultWeight: 10, maxWeight: 30, fn: tendencyResolution },
  { id: 'nonharmonicSonority', label: 'Unrecognizable chord', group: 'harmony', defaultWeight: 10, maxWeight: 30, fn: nonharmonicSonority },
  { id: 'badDoubling', label: 'Doubling', group: 'harmony', defaultWeight: 3, maxWeight: 10, fn: badDoubling },
  { id: 'incompleteTriad', label: 'Incomplete triad', group: 'harmony', defaultWeight: 2, maxWeight: 10, fn: incompleteTriad },
  { id: 'retrogression', label: 'Weak progression', group: 'harmony', defaultWeight: 4, maxWeight: 12, fn: retrogression },
  { id: 'sixFourMisuse', label: 'Stray 6-4', group: 'harmony', defaultWeight: 3, maxWeight: 10, fn: sixFourMisuse },
  { id: 'startOnTonic', label: 'Open on tonic', group: 'form', defaultWeight: 15, maxWeight: 40, fn: startOnTonic },
  { id: 'cadences', label: 'Cadences', group: 'form', defaultWeight: 15, maxWeight: 40, fn: cadences },
  { id: 'sopranoDullness', label: 'Dull soprano', group: 'melody', defaultWeight: 3, maxWeight: 10, fn: sopranoDullness },
  { id: 'sopranoShape', label: 'Soprano shape', group: 'melody', defaultWeight: 2, maxWeight: 10, fn: sopranoShape },
];

export function defaultWeights(): Record<string, number> {
  return Object.fromEntries(RULES.map((r) => [r.id, r.defaultWeight]));
}
