import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';
test('root serves index without redirect and preserves query', async () => {
  const env = { ASSETS: { fetch: async req => new Response(new URL(req.url).pathname + new URL(req.url).search) } };
  const response = await worker.fetch(new Request('https://calculator.habari.uk/?value=test'), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '/index.html?value=test');
});
test('calculator paths and missing assets pass through unchanged', async () => {
  const env = { ASSETS: { fetch: async req => new Response(new URL(req.url).pathname, {status: req.url.endsWith('/missing') ? 404 : 200}) } };
  for (const path of ['/age-calculator.html', '/style.css', '/sitemap.xml', '/missing']) {
    const response = await worker.fetch(new Request('https://calculator.habari.uk'+path), env);
    assert.equal(await response.text(), path);
    assert.equal(response.status, path === '/missing' ? 404 : 200);
  }
});

test('tracking parameters removed on homepage and calculator pages', async () => {
  for (const path of ['/', '/age-calculator.html']) {
    const response = await worker.fetch(new Request('https://calculator.habari.uk'+path+'?utm_source=chatgpt.com&UTM_medium=referral&fbclid=123&value=5'), {});
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), 'https://calculator.habari.uk'+path+'?value=5');
  }
});
test('tracking-only query leaves a clean URL', async () => {
  const response = await worker.fetch(new Request('https://calculator.habari.uk/?utm_source=chatgpt.com'), {});
  assert.equal(response.headers.get('location'), 'https://calculator.habari.uk/');
});

test("contact endpoint fails safely without email configuration", async () => {
 const {default: worker} = await import("../worker.mjs");
 const response = await worker.fetch(new Request("https://calculator.habari.uk/api/contact",{method:"POST",headers:{Origin:"https://calculator.habari.uk","Content-Type":"application/json"},body:"{}"}),{});
 if(response.status !== 503 || (await response.json()).success !== false) throw new Error("Expected unavailable response");
});
