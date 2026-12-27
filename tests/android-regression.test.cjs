const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const cases = require('./android-regression-cases.json');
const enginePath = process.env.HABARI_ENGINE || path.join(__dirname,'../calculators.js');
if (!enginePath) throw Error('Set HABARI_ENGINE to the Android calculators.js file');
const engine = require(path.resolve(enginePath));
for (const c of cases) test(c.name, () => {
  const run = () => engine[c.calculator](c.input);
  if (c.error) { assert.throws(run); return; }
  const actual = run();
  if (c.convertedAmount !== undefined) {
    assert.equal(Number(actual.converted.replace(/[^0-9.-]/g,'')),c.convertedAmount);
  }
  for (const [key, expected] of Object.entries(c.expected || {})) {
    if (typeof expected === 'number') assert.ok(Math.abs(actual[key]-expected)<1e-7, key + ': expected '+expected+'; actual '+actual[key]);
    else assert.equal(actual[key],expected);
  }
});
