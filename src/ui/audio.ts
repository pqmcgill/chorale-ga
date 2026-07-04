import type { Chorale } from '../core/types';

export interface NoteEvent {
  timeBeats: number;
  durBeats: number;
  midi: number;
  voice: number;
}

export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function noteEvents(c: Chorale): NoteEvent[] {
  const spb = c.slotsPerBeat;
  const totalSlots = c.voices[0].length;
  const breathAfterSlot = new Set(c.phraseEndBeats.map((b) => (b + 1) * spb - 1));
  // beat-time offset per slot, accounting for inserted breaths
  const slotTime: number[] = [];
  let offset = 0;
  for (let s = 0; s < totalSlots; s++) {
    slotTime.push(s / spb + offset);
    if (breathAfterSlot.has(s)) offset += 1;
  }
  const endTime = (s: number) => (s < totalSlots ? slotTime[s] : totalSlots / spb + offset);

  const out: NoteEvent[] = [];
  for (let v = 0; v < 4; v++) {
    let start = -1;
    let midi = -1;
    const flush = (endSlot: number) => {
      if (start >= 0) {
        // duration ends at the raw grid end of the note, not including any breath shift inside it
        const rawDur = (endSlot - start) / spb;
        out.push({ timeBeats: slotTime[start], durBeats: rawDur, midi, voice: v });
      }
      start = -1;
    };
    for (let s = 0; s < totalSlots; s++) {
      const slot = c.voices[v][s];
      if (slot.kind === 'onset') {
        flush(s);
        start = s;
        midi = slot.midi;
      } else if (slot.kind === 'rest') {
        flush(s);
      }
    }
    flush(totalSlots);
  }
  return out;
}

export class Player {
  private ctx: AudioContext | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;

  get playing(): boolean {
    return this.ctx !== null;
  }

  play(c: Chorale, bpm: number, onEnded?: () => void): void {
    this.stop();
    const ctx = new AudioContext();
    this.ctx = ctx;
    const secPerBeat = 60 / bpm;
    const t0 = ctx.currentTime + 0.05;
    let end = 0;
    for (const ev of noteEvents(c)) {
      const start = t0 + ev.timeBeats * secPerBeat;
      const stop = start + ev.durBeats * secPerBeat;
      end = Math.max(end, stop);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = midiToFreq(ev.midi);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
      gain.gain.setValueAtTime(0.12, Math.max(start + 0.02, stop - 0.1));
      gain.gain.linearRampToValueAtTime(0, stop);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(stop + 0.05);
    }
    this.stopTimer = setTimeout(() => {
      this.stop();
      onEnded?.();
    }, (end - ctx.currentTime + 0.2) * 1000);
  }

  stop(): void {
    if (this.stopTimer) clearTimeout(this.stopTimer);
    this.stopTimer = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
