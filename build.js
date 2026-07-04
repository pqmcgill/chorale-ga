const result = await Bun.build({
  entrypoints: ['src/main.ts', 'src/worker/evolution.worker.ts'],
  outdir: 'dist',
  naming: '[name].js',
  target: 'browser',
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
await Bun.write('dist/index.html', Bun.file('index.html'));
await Bun.write('dist/style.css', Bun.file('style.css'));
console.log('built dist/');
