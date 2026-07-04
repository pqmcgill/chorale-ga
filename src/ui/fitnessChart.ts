export class FitnessChart {
  private gens: number[] = [];
  private best: number[] = [];
  private mean: number[] = [];

  get length(): number {
    return this.best.length;
  }

  push(generation: number, best: number, mean: number): void {
    this.gens.push(generation);
    this.best.push(best);
    this.mean.push(mean);
  }

  reset(): void {
    this.gens = [];
    this.best = [];
    this.mean = [];
  }

  draw(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d');
    if (!ctx || this.best.length < 2) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const all = [...this.best, ...this.mean];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const span = hi - lo || 1;
    const gens = this.gens;
    const genSpan = (gens.at(-1)! - gens[0]) || 1;
    const line = (data: number[], color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      data.forEach((v, i) => {
        const x = ((gens[i] - gens[0]) / genSpan) * canvas.width;
        const y = canvas.height - ((v - lo) / span) * (canvas.height - 8) - 4;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      });
      ctx.stroke();
    };
    line(this.mean, '#3a4250');
    line(this.best, '#2d6cdf');
  }
}
