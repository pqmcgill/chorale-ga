import type { Key } from './types';
import type { Slice } from './slicer';
import { ic, pc, scalePcs } from './theory';

export type Quality =
  | 'maj' | 'min' | 'dim' | 'aug'
  | 'maj7' | 'dom7' | 'min7' | 'halfdim7' | 'dim7';

export interface Annotation {
  root: number | null;
  quality: Quality | null;
  degree: number | null;      // 1-7
  inversion: number | null;   // 0 root, 1 third, 2 fifth, 3 seventh
  roman: string | null;
  nonharmonic: boolean;
}

interface Candidate {
  degree: number;
  root: number;
  pcs: number[]; // [root, third, fifth, (seventh)]
  quality: Quality;
}

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

function triadQuality(third: number, fifth: number): Quality | null {
  if (third === 4 && fifth === 7) return 'maj';
  if (third === 3 && fifth === 7) return 'min';
  if (third === 3 && fifth === 6) return 'dim';
  if (third === 4 && fifth === 8) return 'aug';
  return null;
}

function seventhQuality(triad: Quality, seventh: number): Quality | null {
  if (triad === 'maj' && seventh === 11) return 'maj7';
  if (triad === 'maj' && seventh === 10) return 'dom7';
  if (triad === 'min' && seventh === 10) return 'min7';
  if (triad === 'dim' && seventh === 10) return 'halfdim7';
  if (triad === 'dim' && seventh === 9) return 'dim7';
  return null;
}

export function diatonicCandidates(key: Key): Candidate[] {
  const scale = scalePcs(key);
  const out: Candidate[] = [];
  for (let d = 0; d < 7; d++) {
    const root = scale[d];
    const third = scale[(d + 2) % 7];
    const fifth = scale[(d + 4) % 7];
    const seventh = scale[(d + 6) % 7];
    const tq = triadQuality(ic(third - root), ic(fifth - root));
    if (tq) out.push({ degree: d + 1, root, pcs: [root, third, fifth], quality: tq });
    if (tq) {
      const sq = seventhQuality(tq, ic(seventh - root));
      if (sq) out.push({ degree: d + 1, root, pcs: [root, third, fifth, seventh], quality: sq });
    }
  }
  return out;
}

function romanOf(c: Candidate): string {
  const minorish = c.quality.startsWith('min') || c.quality.startsWith('dim') || c.quality === 'halfdim7';
  let base = NUMERALS[c.degree - 1];
  if (minorish) base = base.toLowerCase();
  if (c.quality === 'dim') return base + '°';
  if (c.quality === 'dim7') return base + '°7';
  if (c.quality === 'halfdim7') return base + 'ø7';
  if (c.quality === 'aug') return base + '+';
  if (c.quality.endsWith('7')) return base + '7';
  return base;
}

const NONE: Annotation = {
  root: null, quality: null, degree: null, inversion: null, roman: null, nonharmonic: true,
};

export function annotateSlices(slices: Slice[], key: Key): Annotation[] {
  const candidates = diatonicCandidates(key);
  return slices.map((sl) => {
    const sounding = sl.midi.filter((m) => m >= 0);
    if (sounding.length === 0) return { ...NONE };
    const slicePcs = [...new Set(sounding.map(pc))];
    const bassPc = pc(sl.midi[3] >= 0 ? sl.midi[3] : Math.min(...sounding));
    let best: Candidate | null = null;
    let bestRank = Infinity;
    for (const cand of candidates) {
      const covers = slicePcs.every((p) => cand.pcs.includes(p));
      if (!covers) continue;
      const hasRoot = slicePcs.includes(cand.pcs[0]);
      const hasThird = slicePcs.includes(cand.pcs[1]);
      const hasFifth = slicePcs.includes(cand.pcs[2]);
      if (!hasRoot || !(hasThird || hasFifth)) continue;
      const missingThird = hasThird ? 0 : 1;
      const exact = cand.pcs.every((p) => slicePcs.includes(p)) ? 0 : 1;
      const rank = missingThird * 1000 + exact * 100 + cand.pcs.length * 10 + cand.degree;
      if (rank < bestRank) {
        bestRank = rank;
        best = cand;
      }
    }
    if (!best) return { ...NONE };
    return {
      root: best.root,
      quality: best.quality,
      degree: best.degree,
      inversion: Math.max(0, best.pcs.indexOf(bassPc)),
      roman: romanOf(best),
      nonharmonic: false,
    };
  });
}
