import assert from 'node:assert/strict';
import { INNER, OUTER, BOLOMETRIC_W, diskFlux, diskTemperature, planckXYZ,
  rayShift, emissionCosine, limbDarkening, displayLuma, spectralTable, temperatureIndex, getEmission,
  AZIMUTH_SAMPLES, RADIUS_SAMPLES } from '../src/black-hole-emission.js';
assert.equal(diskFlux(INNER),0);
assert.equal(diskFlux(INNER-1),0);
assert(diskTemperature(10)>19000 && diskTemperature(10)<23000);
assert(diskTemperature(10)>diskTemperature(OUTER));
assert(BOLOMETRIC_W>1.4e41 && BOLOMETRIC_W<1.5e41);
const u=1/10, local=rayShift(u,0,.9), earth=rayShift(u,0,.9,true);
assert(local<1 && Math.abs(local/earth-3.219)<1e-12);
assert(rayShift(u,-8,.9)>rayShift(u,8,.9));
assert.equal(rayShift(u,8,.9,false,true),1);
assert.equal(emissionCosine(u,64,8,local),0);
assert.ok(Math.abs(emissionCosine(u,36,0,local)-.6*local)<1e-12);
assert.ok(emissionCosine(u,64,4,local) > emissionCosine(u,64,7,local));
assert.ok(limbDarkening(1)>limbDarkening(0));
// Integrate the angular law over a hemisphere with projected area weighting.
let integrated=0;
for(let i=0;i<1000;i++) {
  const mu=(i+.5)/1000;
  integrated+=2*mu*limbDarkening(mu)/1000;
}
assert.ok(Math.abs(integrated-1)<1e-6);
assert.ok(diskTemperature(40)>diskTemperature(85));
assert.ok(diskTemperature(85)>diskTemperature(OUTER));
const warm=planckXYZ(3000), white=planckXYZ(6500), blue=planckXYZ(20000);
assert(blue[1]>white[1] && white[1]>warm[1]);
assert(blue[2]/blue[1]>white[2]/white[1] && white[2]/white[1]>warm[2]/warm[1]);
const sum=white.reduce((a,b)=>a+b,0);
assert(Math.abs(white[0]/sum-.3135)<.001);
assert(Math.abs(white[1]/sum-.3237)<.001);
const table=spectralTable(), idx=temperatureIndex(20000)*4;
assert(Math.abs(table[idx+3]/blue[1]-1)<.012);
assert(displayLuma(blue[1],2)>displayLuma(blue[1],0));
const {field,base}=getEmission();
assert.equal(base.length,RADIUS_SAMPLES);
for(const row of [0,10,300,RADIUS_SAMPLES-1]) {
  let flux=0;
  for(let i=0;i<AZIMUTH_SAMPLES;i++)flux+=field[row*AZIMUTH_SAMPLES+i]**4;
  assert(Math.abs(flux/AZIMUTH_SAMPLES-1)<1e-6);
}
console.log('TON 618: thin-disk flux, CIE chromaticity, redshift/Doppler, exposure, and annulus energy checks passed.');
