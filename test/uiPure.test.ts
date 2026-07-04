import { expect, test } from 'bun:test';
import { violationRowsHtml } from '../src/ui/violationTable';
import { FitnessChart } from '../src/ui/fitnessChart';
import { RULES } from '../src/core/rules';

test('violationRowsHtml sorts by contribution and skips zeros', () => {
  const byRule = Object.fromEntries(RULES.map((r) => [r.id, 0]));
  byRule.parallelPerfects = 20;
  byRule.spacing = 5;
  byRule.sopranoShape = -0.4;
  const html = violationRowsHtml(byRule, RULES);
  const first = html.indexOf('Parallel 5ths/8ves');
  const second = html.indexOf('Spacing');
  const third = html.indexOf('Soprano shape');
  expect(first).toBeGreaterThan(-1);
  expect(second).toBeGreaterThan(first);
  expect(third).toBeGreaterThan(second);
  expect(html).not.toContain('Cadences'); // zero contribution omitted
  expect(html).toContain('20.0');
});

test('FitnessChart accumulates history', () => {
  const chart = new FitnessChart();
  chart.push(1, 100, 200);
  chart.push(2, 80, 150);
  expect(chart.length).toBe(2);
});
