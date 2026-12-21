import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';
test('root serves index without redirect and preserves query', async () => {
  const env = { ASSETS: { fetch: async req => new Response(new URL(req.url).pathname + new URL(req.url).search) } };
  const response = await worker.fetch(new Request('https://calculator.habari.uk/?utm_source=test'), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '/index.html?utm_source=test');
});
test('calculator paths and missing assets pass through unchanged', async () => {
  const env = { ASSETS: { fetch: async req => new Response(new URL(req.url).pathname, {status: req.url.endsWith('/missing') ? 404 : 200}) } };
  for (const path of ['/age-calculator.html', '/style.css', '/sitemap.xml', '/missing']) {
    const response = await worker.fetch(new Request('https://calculator.habari.uk'+path), env);
    assert.equal(await response.text(), path);
    assert.equal(response.status, path === '/missing' ? 404 : 200);
  }
});
