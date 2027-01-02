import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
test('root serves index without redirect and preserves query', async () => {
  const env = { ASSETS: { fetch: async req => new Response(new URL(req.url).pathname + new URL(req.url).search) } };
  const response = await worker.fetch(new Request('https://calculator.habari.uk/?value=test'), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '/index.html?value=test');
});
test('calculator paths and missing assets pass through unchanged', async () => {
  const env = { ASSETS: { fetch: async req => new Response(new URL(req.url).pathname, {status: req.url.endsWith('/missing') ? 404 : 200}) } };
  for (const path of ['/age-calculator.html', '/style.css', '/sitemap.xml', '/favicon.svg', '/favicon.ico', '/favicon.png', '/apple-touch-icon.png', '/ads.txt', '/missing']) {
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

test('security headers and retired contact endpoint', async () => {
 const env={ASSETS:{fetch:async req=>new Response(null,{status:new URL(req.url).pathname==='/api/contact'?404:200})}};
 const r=await worker.fetch(new Request('https://calculator.habari.uk/'),env);
 assert.equal(r.headers.get('x-content-type-options'),'nosniff');
 assert.equal(r.headers.get('x-frame-options'),'SAMEORIGIN');
 assert.equal((await worker.fetch(new Request('https://calculator.habari.uk/api/contact'),env)).status,404);
});

test('duplicate page URLs redirect to canonical pages preserving useful parameters', async () => {
 for (const [from,to] of [['/index.html','/'],['/discount-calculator.htm','/discount-calculator.html']]) {
  const response=await worker.fetch(new Request('https://calculator.habari.uk'+from+'?utm_source=test&value=5'),{});
  assert.equal(response.status,301);
  assert.equal(response.headers.get('location'),'https://calculator.habari.uk'+to+'?value=5');
 }
});

test('legitimate and retired service workers cannot be served from the HTTP cache', async () => {
  const env = { ASSETS: { fetch: async () => new Response('worker', {headers:{'content-type':'text/javascript'}}) } };
  for (const path of ['/service-worker.js', '/sw%20(2).js', '/sw%20%282%29.js']) {
    const response = await worker.fetch(new Request('https://calculator.habari.uk'+path), env);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.equal(await response.text(),'worker');
  }
});

test('legacy advertising service worker retires its push subscription and its registration', async () => {
  const events = new Map(), calls = [];
  const self = {
    addEventListener: (event, fn) => events.set(event, fn),
    skipWaiting: async () => calls.push('skipWaiting'),
    registration:{
      pushManager:{getSubscription:async()=>({unsubscribe:async()=>calls.push('unsubscribe')})},
      unregister:async()=>calls.push('unregister')
    },
  };
  runInNewContext(readFileSync(new URL('../sw (2).js',import.meta.url),'utf8'),{self});
  for (const event of ['install','activate']) {
    let pending;
    events.get(event)({waitUntil:p=>pending=p});
    await pending;
  }
  assert.deepEqual(calls,['skipWaiting','unsubscribe','unregister']);
});

test('new PWA activation deletes the old cache and unsubscribes push without unregistering offline app', async () => {
  const events = new Map(), calls = [];
  const self={
    addEventListener:(event, fn)=>events.set(event,fn),
    registration:{pushManager:{getSubscription:async()=>({unsubscribe:async()=>calls.push('unsubscribe')})}},
    clients:{claim:async()=>calls.push('claim')}
  };
  const caches={
    keys:async()=>['habari-professional-20261223-accuracy-v3','habari-professional-20270102-google-only-v4','unrelated-cache'],
    delete:async key=>calls.push('delete:'+key)
  };
  runInNewContext(readFileSync(new URL('../service-worker.js',import.meta.url),'utf8'),{self,caches});
  let pending;
  events.get('activate')({waitUntil:p=>pending=p});
  await pending;
  assert.deepEqual(calls,['delete:habari-professional-20261223-accuracy-v3','unsubscribe','claim']);
});
