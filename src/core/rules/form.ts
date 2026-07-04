import { pc, tonicPc } from '../theory';
import type { RuleFn, Violation } from './types';

export const startOnTonic: RuleFn = ({ anns }) => {
  const first = anns[0];
  if (!first) return [];
  if (first.degree === 1 && first.inversion === 0) return [];
  return [{ rule: 'startOnTonic', slice: 0, voices: [], amount: 1, note: 'piece does not begin on root-position tonic' }];
};

export const cadences: RuleFn = ({ slices, anns, key }) => {
  const out: Violation[] = [];
  const ends = slices.map((s, i) => (s.isPhraseEnd ? i : -1)).filter((i) => i > 0);
  ends.forEach((i, k) => {
    const prev = anns[i - 1];
    const cur = anns[i];
    const authentic = prev.degree === 5 && cur.degree === 1 && prev.inversion === 0 && cur.inversion === 0;
    const half = cur.degree === 5 && cur.inversion === 0;
    const isFinal = k === ends.length - 1;
    if (!authentic && !half) {
      out.push({ rule: 'cadences', slice: i, voices: [], amount: 1, note: 'phrase does not end with a cadence' });
    }
    if (isFinal) {
      if (!authentic) {
        out.push({ rule: 'cadences', slice: i, voices: [], amount: 1, note: 'final cadence is not authentic (V-I)' });
      } else if (pc(slices[i].midi[0]) !== tonicPc(key)) {
        out.push({ rule: 'cadences', slice: i, voices: [0], amount: 0.2, note: 'final soprano note is not the tonic' });
      }
    }
  });
  return out;
};
