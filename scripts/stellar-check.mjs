/** Offline integrity and interpolation diagnostics for the bundled model grids.
 * Run from any directory with Node.js 22+.
 */
import assert from 'node:assert/strict';
import nodes from '../data/stellar-nodes.json' with { type: 'json' };
import { sampleEvolution, stageStops, coolingDataEnd } from '../data/stellar-track.js';
import { bs05Rows } from '../data/bs05-profile.js';
import { radialProfile, interiorBounds } from '../data/solar-interior.js';
import { materialFacts, isotopes } from '../src/material-data.js';

for (const [i, row] of bs05Rows.entries()) {
  if (i) assert.ok(row[1] > bs05Rows[i - 1][1]);
  const p = radialProfile(row[1]);
  for (const [a, b] of [
    [p.temperature, row[2]],
    [p.density, row[3]],
    [p.pressurePa, row[4] * 0.1],
    [p.hydrogen, row[6]],
    [p.oxygen16, row[11]],
  ]) {
    assert.ok(Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b)));
  }
}
assert.equal(radialProfile(0), null);
assert.equal(radialProfile(1), null);
assert.deepEqual(interiorBounds, [0.0016, 0.98338]);
for (const key of Object.keys(isotopes)) {
  const f = materialFacts({
    sample: sampleEvolution(0),
    stageIndex: 0,
    species: key,
    logMeters: -14,
  });
  assert.equal(f.protons + f.neutrons, isotopes[key].a);
  assert.equal(f.mode, 'nuclear');
  assert.ok(f.rmsRadiusFm > 0 && f.uncertaintyFm > 0);
  assert.ok(Math.abs(f.spacingM ** 3 * f.ionDensity - 1) < 1e-12);
}
assert.equal(materialFacts({ sample: sampleEvolution(1), stageIndex: 8 }).spacingM, null);
const plasma=materialFacts({sample:sampleEvolution(0),logMeters:-3});
assert.ok(plasma.thermalPeakM > 1.8e-10 && plasma.thermalPeakM < 1.9e-10);
assert.ok(plasma.fermiRatio > 1 && plasma.fermiRatio < 3);
const liquid=materialFacts({sample:sampleEvolution(stageStops[6]),stageIndex:6,logMeters:-3});
assert.equal(liquid.crystalline,false);
assert.ok(liquid.fermiRatio < 1);
const solid=materialFacts({sample:sampleEvolution(coolingDataEnd),stageIndex:7,logMeters:-3});
assert.equal(solid.crystalline,true);
assert.ok(solid.spacingM < liquid.spacingM && solid.spacingM < plasma.spacingM);
assert.ok(Math.abs(solid.ionWeights[2]-4/7)<1e-12);
const undefinedMatter=materialFacts({sample:sampleEvolution(1),stageIndex:8,logMeters:-3});
assert.equal(undefinedMatter.thermalPeakM,null);
assert.equal(undefinedMatter.fermiRatio,null);
console.log(
  'All 1,268 radial nodes, profile bounds, four isotopes and density-to-spacing conversion passed.',
);

const old = sampleEvolution(stageStops[6] - 1e-12);
const young = sampleEvolution(stageStops[6]);
assert.ok(
  Math.abs(old.tempK - young.tempK) < 0.001,
  'Model handoff must preserve effective temperature',
);
assert.equal(young.branch, 'bedard');
assert.equal(young.ageYears, null);
assert.ok(young.coolingAgeYears > 0);

let lastBranch = '',
  lastAge = -Infinity;
for (let step = 0; step <= 10000; step++) {
  const state = sampleEvolution(step / 10000);
  if (state.branch !== lastBranch) lastAge = -Infinity;
  lastBranch = state.branch;
  if (!state.dataAvailable) {
    assert.equal(state.tempK, null);
    assert.equal(state.ageYears, null);
    assert.equal(state.coreMassFractions, null);
    continue;
  }
  const age = state.ageYears ?? state.coolingAgeYears;
  assert.ok(age >= lastAge, 'Time must advance within each physical sequence');
  lastAge = age;
  for (const key of [
    'tempK',
    'radiusSolar',
    'massSolar',
    'luminositySolar',
    'coreTempK',
    'coreDensity',
    'surfaceGravity',
  ]) {
    assert.ok(Number.isFinite(state[key]) && state[key] > 0, key);
  }
  const fractions = Object.values(state.coreMassFractions);
  assert.ok(fractions.every((v) => v >= 0 && v <= 1));
  assert.ok(fractions.reduce((a, b) => a + b, 0) <= 1.000001);
  if (state.branch === 'mist') {
    assert.equal(state.corePressurePa, null);
  } else {
    assert.ok(state.corePressurePa > 0);
    assert.ok(state.crystallizedFraction >= 0 && state.crystallizedFraction <= 1);
  }
}
stageStops.forEach((p, i) => assert.equal(sampleEvolution(p).stageIndex, i));
const last = sampleEvolution(coolingDataEnd);
assert.equal(last.modelIndex, 255);
assert.ok(Math.abs(last.tempK - 1469.4335) < 0.001);
assert.equal(sampleEvolution(coolingDataEnd + 1e-7).dataAvailable, false);

// A leave-one-out diagnostic checks how strongly the tabulated track curves
// between its neighbours. Match the held-out row's physical age, interpolating
// in the source column's native representation. This deliberately coarsens the
// displayed grid; residuals describe table shape, not stellar-model uncertainty.
function omittedResiduals(rows, col, logged) {
  const residuals = [];
  for (let i = 1; i < rows.length - 1; i++) {
    const [a, b, c] = rows.slice(i - 1, i + 2);
    const fraction = (b[0] - a[0]) / (c[0] - a[0]);
    const interpolated = a[col] + fraction * (c[col] - a[col]);
    const relative = logged ? 10 ** (interpolated - b[col]) - 1 : interpolated / b[col] - 1;
    residuals.push(Math.abs(relative) * 100);
  }
  residuals.sort((a, b) => a - b);
  const q = (f) => residuals[Math.floor((residuals.length - 1) * f)];
  return { n: residuals.length, median: q(0.5), p95: q(0.95), max: q(1) };
}
console.log(
  'Continuous sampler: 10,001 positions passed; source-table handoff and theoretical bounds verified.',
);
const grids = [
  { name: 'MIST', rows: nodes.mist, temperature: 2, radius: 3, logged: true },
  {
    name: 'Montreal',
    rows: nodes.cooling.slice(Math.ceil(young.modelIndex) - 1),
    temperature: 1,
    radius: 2,
    logged: false,
  },
];
for (const grid of grids) {
  for (const field of ['temperature', 'radius']) {
    const r = omittedResiduals(grid.rows, grid[field], grid.logged);
    console.log(
      grid.name +
        ' ' +
        field +
        ': n=' +
        r.n +
        ', leave-one-out absolute relative deviations (' +
        'median / P95 / max) = ' +
        [r.median, r.p95, r.max].map((x) => x.toPrecision(4) + '%').join(' / '),
    );
  }
}
