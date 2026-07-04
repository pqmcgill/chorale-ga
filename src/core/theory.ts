import type { Key } from './types';

export const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
export const MINOR_STEPS = [0, 2, 3, 5, 7, 8, 11]; // harmonic minor

export function pc(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

export function ic(semitones: number): number {
  return ((semitones % 12) + 12) % 12;
}

export function scalePcs(key: Key): number[] {
  const steps = key.mode === 'major' ? MAJOR_STEPS : MINOR_STEPS;
  return steps.map((s) => (s + key.tonic) % 12);
}

export function degreeOfPc(p: number, key: Key): number | null {
  const i = scalePcs(key).indexOf(pc(p));
  return i === -1 ? null : i + 1;
}

export function isDiatonicMidi(midi: number, key: Key): boolean {
  return degreeOfPc(pc(midi), key) !== null;
}

export function tonicPc(key: Key): number {
  return key.tonic % 12;
}

export function leadingTonePc(key: Key): number {
  return (key.tonic + 11) % 12;
}

export function isPerfectClass(a: number, b: number): 'P5' | 'P8' | null {
  const d = ic(Math.abs(a - b));
  if (d === 7) return 'P5';
  if (d === 0) return 'P8';
  return null;
}

export function scaleTonesInRange(key: Key, lo: number, hi: number): number[] {
  const pcs = new Set(scalePcs(key));
  const out: number[] = [];
  for (let m = lo; m <= hi; m++) if (pcs.has(pc(m))) out.push(m);
  return out;
}

export function neighborScaleTone(
  key: Key,
  midi: number,
  steps: number,
  range: readonly [number, number],
): number {
  const tones = scaleTonesInRange(key, range[0], range[1]);
  if (tones.length === 0) throw new Error('empty scale range');
  let nearest = 0;
  for (let i = 1; i < tones.length; i++) {
    if (Math.abs(tones[i] - midi) <= Math.abs(tones[nearest] - midi)) nearest = i;
  }
  const idx = Math.min(tones.length - 1, Math.max(0, nearest + steps));
  return tones[idx];
}
