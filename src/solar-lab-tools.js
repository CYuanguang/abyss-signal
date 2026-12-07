import nodes from '../data/stellar-nodes.json' with {type:'json'};
import {sampleEvolution,stageStops,coolingDataEnd} from '../data/stellar-track.js';

export const solarRanges={
  mist:[sampleEvolution(0).ageYears,sampleEvolution(stageStops[6]-1e-12).ageYears],
  bedard:[sampleEvolution(stageStops[6]).coolingAgeYears,sampleEvolution(coolingDataEnd).coolingAgeYears],
};
export function seekSolarAge(branch,years){
  if(!Object.hasOwn(solarRanges,branch)||!Number.isFinite(years))return null;
  const limits=solarRanges[branch], fuzz=1;
  if(years<limits[0]-fuzz||years>limits[1]+fuzz)return null;
  years=Math.min(limits[1],Math.max(limits[0],years));
  const key=branch==='mist'?'ageYears':'coolingAgeYears';
  let a=branch==='mist'?0:stageStops[6],b=branch==='mist'?stageStops[6]-1e-12:coolingDataEnd;
  if(years===limits[0])return a;
  if(years===limits[1])return b;
  for(let j=0;j<52;j++){const m=(a+b)/2;if(sampleEvolution(m)[key]<years)a=m;else b=m;}
  return (a+b)/2;
}
export const solarMetrics=[
  ['温度','tempK','K'],['半径','radiusSolar','R☉'],['光度','luminositySolar','L☉'],
  ['质量','massSolar','M☉'],['表面重力','surfaceGravity','m/s²'],['中心温度','coreTempK','K'],
  ['中心密度','coreDensity','g/cm³'],['中心压强','corePressurePa','Pa'],
];
export function stellarCSV(early) {
  const lines=['branch,model_node,stellar_age_yr,cooling_age_yr,mass_Msun,temperature_K,radius_Rsun,luminosity_Lsun,core_temperature_K,core_density_g_cm3,core_pressure_Pa,surface_gravity_m_s2,core_H1,core_He4,core_C12,core_O16,crystallized_mass_fraction'];
  const mistRow=(row,i)=>{
    const [age,mass,t,r,l,tc,rho,h,he,c,o,g]=row;
    return ['MIST_v1.2',i,age,'',mass,10**t,10**r,10**l,10**tc,10**rho,'',10**g/100,h,he,c,o,''].join(',');
  };
  if(early)early.rows.slice(0,-1).forEach((r,i)=>lines.push(mistRow(r,i+early.firstEEP)));
  nodes.mist.forEach((r,i)=>lines.push(mistRow(r,i+nodes.metadata.firstEEP)));
  nodes.cooling.forEach(([age,t,r,l,tc,pc,rho,x,g],i)=>{
    lines.push(['Bedard_0.55Msun',i+1,'',age,.55,t,r/6.957e10,l/3.828e33,10**tc,10**rho,10**pc*.1,10**g/100,0,0,.5,.5,x].join(','));
  });
  return lines.join('\r\n')+'\r\n';
}
export function earlySolarSample(a,u) {
  if(!a?.rows?.length)return null;
  const n=Math.min(a.rows.length-1,Math.max(0,+u||0)),i=Math.floor(n);
  const x=a.rows[i],y=a.rows[Math.min(i+1,a.rows.length-1)],f=n-i;
  const [ageYears,massSolar,t,r,l,tc,rho]=x.map((v,j)=>v+(y[j]-v)*f);
  return {eep:a.firstEEP+n,ageYears,massSolar,tempK:10**t,radiusSolar:10**r,
    luminositySolar:10**l,coreTempK:10**tc,coreDensity:10**rho,preMS:a.firstEEP+n<a.zamsEEP};
}
export function downloadSolar(blob,name){
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
