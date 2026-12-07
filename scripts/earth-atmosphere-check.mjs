import assert from 'node:assert/strict';
import { EARTH_AIR_RADIUS, atmosphereScatter } from '../src/earth-atmosphere.js';
const sample=(b2,light,view=.35,px=.001)=>atmosphereScatter(b2,light,view,px,[]);
const day=sample(1.004,.7), night=sample(1.004,-.7), high=sample(1.025,.7), low=sample(.90,.7);
assert(day[2]>day[1] && day[1]>day[0] && day[3]>.1);
assert.equal(night[3],0);
assert(day[3]>high[3]*50);
assert(day[3]>low[3]);
assert.deepEqual(sample(EARTH_AIR_RADIUS**2,.7),[0,0,0,0]);
for(let i=0;i<=600;i++){
 const points=sample(.64+i/600*.39,Math.cos(i/40),Math.sin(i/60));
 assert(points.every(Number.isFinite));
 assert(points[3]>=0&&points[3]<=1);
}
const l=sample(.99999,.7),r=sample(1.00001,.7);
assert(Math.abs(l[3]-r[3])<.02);
console.log('Earth atmosphere: thin lit limb, altitude falloff, shadow and surface-edge continuity verified.');
