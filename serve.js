Bun.serve({
  port: 3000,
  async fetch(req) {
    let path = new URL(req.url).pathname;
    if (path === '/') path = '/index.html';
    const file = Bun.file(`dist${path}`);
    if (!(await file.exists())) return new Response('not found', { status: 404 });
    return new Response(file);
  },
});
console.log('serving on http://localhost:3000');
