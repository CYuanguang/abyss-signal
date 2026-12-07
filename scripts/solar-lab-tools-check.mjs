import assert from 'node:assert/strict';
import early from '../data/stellar-early.json' with {type:'json'};
import nodes from '../data/stellar-nodes.json' with {type:'json'};
import {sampleEvolution,stageStops,coolingDataEnd} from '../data/stellar-track.js';
import {seekSolarAge,solarRanges,earlySolarSample,stellarCSV} from '../src/solar-lab-tools.js';
for(const [u,branch] of [[0,'mist'],[.123,'mist'],[.45678,'mist'],[.659999,'mist'],[stageStops[6],'bedard'],[.81,'bedard'],[.97,'bedard'],[coolingDataEnd,'bedard']]){
 const key=branch==='mist'?'ageYears':'coolingAgeYears', t=sampleEvolution(u)[key],match=seekSolarAge(branch,t);
 assert(match!==null&&Math.abs(sampleEvolution(match)[key]-t)<.05);
}
assert.equal(seekSolarAge('mist',4e9),null);
assert.equal(seekSolarAge('bedard',solarRanges.bedard[1]+100),null);
assert.equal(early.rows.length,354);
assert.equal(early.firstEEP,1);
assert.equal(early.zamsEEP,202);
assert(earlySolarSample(early,0).preMS);
assert(!earlySolarSample(early,201).preMS);
assert(earlySolarSample(early,201).ageYears>35e6&&earlySolarSample(early,201).ageYears<48e6);
assert(Math.abs(early.rows.at(-1)[0]-nodes.mist[0][0])<.001);
const csv=stellarCSV(early).trim().split(/\r?\n/);
assert.equal(csv.length,early.rows.length+nodes.mist.length+nodes.cooling.length);
assert(csv.every(row=>row.split(',').length===17)&&!csv.join(',').includes('NaN'));
console.log('Solar age seeking, pre-main-sequence boundary, continuous present handoff, and CSV passed.');
