import assert from 'node:assert/strict';
import { B_SAMPLES, CRITICAL_B, MAX_ANGLE, MAX_B, getRayTable, sampleInverseRadius } from '../src/black-hole-rays.js';

const start = performance.now();
const table = getRayTable();
const buildTime = performance.now() - start;
const ray = (b, psi) => sampleInverseRadius(table, b * (B_SAMPLES - 1) / MAX_B, psi);

// Independent reference: adaptive Simpson integration of the conserved
// first-order orbital equation, not the table's second-order RK solver.
function integrate(f, a, b, tolerance=2e-12) {
  const mid=(a+b)/2, fa=f(a), fm=f(mid), fb=f(b);
  const whole=(b-a)*(fa+4*fm+fb)/6;
  function split(a,b,fa,fm,fb,s,eps,depth){
    const m=(a+b)/2, fl=f((a+m)/2), fr=f((m+b)/2);
    const l=(m-a)*(fa+4*fl+fm)/6, r=(b-m)*(fm+4*fr+fb)/6;
    if (!depth || Math.abs(l+r-s) <= 15*eps) return l+r+(l+r-s)/15;
    return split(a,m,fa,fl,fm,l,eps/2,depth-1)+split(m,b,fm,fr,fb,r,eps/2,depth-1);
  }
  return split(a,b,fa,fm,fb,whole,tolerance,25);
}

function turnU(b) {
  const e=1/b**2;
  let a=0,c=1/3;
  for(let i=0;i<52;i++){
    const u=(a+c)/2;
    if(e-u*u+2*u**3>0)a=u;else c=u;
  }
  return (a+c)/2;
}

let maxError=0, maxRelativeError=0, maxSample, totals=0, higherOrder=0, squared=0;
function check(b,angle,u){
  if(angle>MAX_ANGLE)return;
  const actual=ray(b,angle), error=Math.abs(actual-u);
  if(error>maxError){maxError=error;maxSample={b,angle,u,actual};}
  if(u>0)maxRelativeError=Math.max(maxRelativeError,error/u);
  squared+=error**2;totals++;
  if(angle>2*Math.PI)higherOrder++;
}

let turningMax=0, turningCount=0;
const impacts=[1e-8,1e-5,.002,.05,.12,.1249,.125,.1251,.2,.35,.75,1,4.7,5.7,10,MAX_B,
  ...Array.from({length:281},(_,i)=>.125+i/280*(MAX_B-.125)),
  ...Array.from({length:161},(_,i)=>CRITICAL_B-.4+i*.005),
  ...[.05,.045,.0449,.005,.002,.001999,.0005,.00005,.00001,.000005,.000001].flatMap(d=>[CRITICAL_B-d, CRITICAL_B+d])];
for(const b of impacts){
  if(Math.abs(b-CRITICAL_B)<1e-12)continue;
  const e=1/b**2;
  const turn=b>CRITICAL_B?turnU(b):0;
  const extremalAngle=turn?integrate(t=>{
    const u=turn-t*t;return 2/Math.sqrt(turn+u-2*(turn*turn+turn*u+u*u));
  },0,Math.sqrt(turn)):0;
  if(turn && extremalAngle<=MAX_ANGLE){turningMax=Math.max(turningMax,Math.abs(ray(b,extremalAngle)-turn));turningCount++;}
  for(const radius of [6,6.13,6.5,7.1,8.2,9.7,10.1,12,15.7,18.4,21,24,28,32,36,40,60,85,106,120]){
    const u=1/radius;
    if(turn&&u>=turn)continue;
    const angle=integrate(x=>1/Math.sqrt(e-x*x+2*x**3),0,u);
    check(b,angle,u);
    if(turn)check(b,2*extremalAngle-angle,u);
  }
}
console.log(`Disk crossings vs quadrature: ${totals}; max |Δu| ${maxError.toExponential(4)}, max fractional ${maxRelativeError.toExponential(4)}, RMS ${Math.sqrt(squared/totals).toExponential(4)}.`);
console.log('Worst disk sample:',maxSample);
assert(maxError < 8e-6);
assert(maxRelativeError < 5e-5);
assert(turningMax < 1e-6);
assert(higherOrder > 0);
console.log("Higher-order trajectory samples beyond one full orbit:",higherOrder);
console.log(`Scattering periapses: ${turningCount}; max |Δu| ${turningMax.toExponential(4)}.`);

// Exact solution on the critical separatrix, independent of quadrature and RK.
const C=2*Math.acosh(Math.sqrt(1.5));
let criticalMax=0;
for(let i=0;i<=1000;i++){
  const psi=i/1000*MAX_ANGLE;
  const u=1/3-.5/Math.cosh((psi+C)/2)**2;
  criticalMax=Math.max(criticalMax,Math.abs(u-ray(CRITICAL_B,psi)));
}
assert(criticalMax<8e-7);
assert.equal(ray(1,0),0);
assert.equal(ray(0,.0001),.5);
assert.equal(ray(4.8,MAX_ANGLE),.5);
assert.equal(ray(7,MAX_ANGLE),0);
assert.equal(getRayTable(),table);
console.log(`Critical curve max |Δu|: ${criticalMax.toExponential(4)}; table ${(table.byteLength/1048576).toFixed(2)} MiB; built in ${buildTime.toFixed(1)} ms.`);
