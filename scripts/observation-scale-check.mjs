import assert from 'node:assert/strict';
import { auMeters, solarNominalMeters, fieldLength, fieldInput, fitFieldWidth, angularArcsec, scaledField, rulerLength } from '../src/observation-scale.js';
import { sampleEvolution, stageStops } from '../data/stellar-track.js';
import { solarRadiusM } from '../data/solar-interior.js';
assert.equal(solarNominalMeters,solarRadiusM);
assert.equal(fieldLength(2*solarNominalMeters),'1,391,400 km');
assert.ok(Math.abs(fieldInput(1.25,'fm')/1.25e-15-1)<1e-14);
assert.equal(fieldInput(1,'AU'),149597870700);
assert.equal(fieldInput(-1,'km'),null);
assert.equal(fieldInput(1,'x'),null);
assert.ok(Math.abs(angularArcsec(solarNominalMeters,auMeters)/60-31.9744)<0.0001);
assert.equal(angularArcsec(auMeters,auMeters),null);
assert.equal(angularArcsec(null,auMeters),null);
assert.deepEqual(scaledField(2000,800,400),{width:2000,height:1000,metersPerCssPixel:2.5});
assert.equal(scaledField(2000,0,1000),null);
assert.equal(rulerLength(2000,800,100),200);
assert.ok(Math.abs(rulerLength(1e-15,400,100)/2e-16-1)<1e-14);
for(const [w,h] of [[375,310],[1440,390],[800,800],[350,800]]) {
  for (const t of stageStops.slice(0,-1)) {
    const {radiusSolar}=sampleEvolution(t);
    assert.ok(radiusSolar>0);
    const radius=radiusSolar*solarNominalMeters;
    const f=scaledField(fitFieldWidth(radius,w,h),w,h);
    assert.ok(f.width>2.3*radius && f.height>2.3*radius);
    assert.ok(Math.abs(w/f.width-h/f.height)/(w/f.width)<1e-14);
  }
}
assert.equal(sampleEvolution(1).radiusSolar,null);
console.log('Observation scales passed: nominal constants, angular geometry, unit input, desktop/mobile isotropic fit, and absent late-stage radius.');
