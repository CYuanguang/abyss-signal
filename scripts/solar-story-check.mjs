import assert from 'node:assert/strict';
import { solarMoments,logDiameterPosition } from '../src/solar-story.js';
import { sampleEvolution } from '../data/stellar-track.js';
import nodes from '../data/stellar-nodes.json' with {type:'json'};
const byId=id=>solarMoments.find(m=>m.id===id);
assert.equal(solarMoments.length,8);
assert.equal(byId('birth').sample,null);
for(let i=2;i<solarMoments.length;i++)assert.ok(solarMoments[i].t>solarMoments[i-1].t);
for(const m of solarMoments.slice(1)) {
  const roundTripped=sampleEvolution(+m.t.toFixed(8));
  assert.equal(roundTripped.stageIndex,m.sample.stageIndex);
  assert.ok(Math.abs(roundTripped.radiusSolar/m.sample.radiusSolar-1)<2e-5);
}
assert.ok(Math.abs(byId('rgb').sample.modelIndex-604)<1e-5);
assert.ok(Math.abs(byId('he').sample.modelIndex-631)<1e-5);
const phase = nodes.mist.slice(808-nodes.metadata.firstEEP,1409-nodes.metadata.firstEEP);
assert.ok(Math.abs(Math.log10(byId('agb').sample.radiusSolar)-Math.max(...phase.map(x=>x[3])))<1e-8);
assert.deepEqual([.01,.1,1,10,100,1000].map(logDiameterPosition),[0,20,40,60,80,100]);
assert.equal(logDiameterPosition(null),null);
console.log('Solar story: ordered milestones, MIST landmarks and maximum AGB radius, shared-link precision, logarithmic diameter axis.');
