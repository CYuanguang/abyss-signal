// Regenerate satellite offsets separately from the unchanged heliocentric tables.
// Sequential requests follow JPL's fair use policy. Store samples only after validation.
import { writeFile, mkdir, readFile, unlink } from 'node:fs/promises';
import { limits } from '../data/ephemeris.js';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir = new URL('../data/moons/',import.meta.url);
await mkdir(dir,{recursive:true});
const ids={moon:301, io:501, europa:502, ganymede:503, callisto:504, enceladus:602, rhea:605, titan:606, titania:703, oberon:704, triton:801};
for(const [id,number] of Object.entries(ids)){
  if(process.argv.length>2&&!process.argv.includes(id))continue;
  const center=Math.floor(number/100)*100+99;
  const step=id==='moon'?12:3;
  const url=new URL('https://ssd.jpl.nasa.gov/api/horizons.api');
  url.search=new URLSearchParams({format:'json',COMMAND:String(number),CENTER:'500@'+center,EPHEM_TYPE:'VECTORS',REF_SYSTEM:'ICRF',REF_PLANE:'ECLIPTIC',VEC_CORR:'NONE',OUT_UNITS:'KM-S',TIME_TYPE:'TDB',VEC_TABLE:'2',CSV_FORMAT:'YES',OBJ_DATA:'NO',START_TIME:'2026-01-01',STOP_TIME:'2028-01-01',STEP_SIZE:"'"+step+" h'"});
  const path=join(tmpdir(),'orbital-'+process.pid+'-'+number+'.json');
  try {
    execFileSync('curl',['-fsSL','--max-time','100','--retry','2','-o',path,url.href]);
    const response=JSON.parse(await readFile(path,'utf8'));
    const rows=response.result?.split('$$SOE')[1]?.split('$$EOE')[0].trim().split(/\r?\n/);
    const count=(limits.end-limits.start)/(step*3600000)+1;
    if(rows?.length!==count||!response.result.includes('('+number+')')||!response.result.includes('('+center+')'))throw Error(response.error||response.result?.slice(0,500));
    const data=new Float32Array(6*count);
    rows.forEach((line,k)=>{
      const fields=line.split(','),state=fields.slice(2,8).map(Number);
      if(Math.abs(Number(fields[0])-(2461041.5+k*step/24))>.000001||state.length!==6||state.some(v=>!Number.isFinite(v))) throw Error(line);
      data.set(state,k*6);
    });
    await writeFile(new URL(id+'.bin',dir),data);
    console.log(id,count,Math.hypot(...data.slice(0,3)).toFixed(2),'km');
  }finally{await unlink(path).catch(()=>{});}
}
