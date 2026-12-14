const EOX='https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/{z}/{y}/{x}.jpg';
const USGS='https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage';
const HALF=20037508.342789244, DEG=Math.PI/180, EARTH_MAX=85.05112878;
export const MAP_TRIGGER=4.8;
export const RETURN_ZOOM=3.65;
export const mapMax={sentinel:14,naip:19};
export const wrapLongitude=lon=>((lon+180)%360+360)%360-180;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const coverage=({lat,lon})=>lat>=24&&lat<=50&&lon>=-125.5&&lon<=-66;
export function mapFromCamera({yaw,pitch,zoom}) {
  return {lat:clamp(pitch/DEG,-EARTH_MAX,EARTH_MAX),lon:wrapLongitude(yaw/DEG-90),
    z:clamp(5+Math.floor(Math.log2(zoom/MAP_TRIGGER)),3,8),source:'sentinel'};
}
export function cameraFromMap({lat,lon}) {
  const yaw=lon*DEG+Math.PI/2;
  return {yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),pitch:lat*DEG,zoom:RETURN_ZOOM};
}
export function naipTileUrl({x,y,z}) {
  const s=2*HALF/2**z;
  const bbox=[-HALF+x*s,HALF-(y+1)*s,-HALF+(x+1)*s,HALF-y*s].map(n=>n.toFixed(2)).join(',');
  const parameters=new URLSearchParams({bbox,bboxSR:'3857',imageSR:'3857',size:'256,256',format:'png32',transparent:'true',f:'image'});
  return USGS+'?'+parameters;
}
export function mapViewFromParam(value) {
  if(!value)return undefined;
  const p=value.split(',');
  if(p.length!==4||!Object.hasOwn(mapMax,p[3])||p.slice(0,3).some(x=>!(/^-?\d+(?:\.\d{1,5})?$/.test(x))))return;
  const [lat,lon,z]=p.slice(0,3).map(Number), source=p[3];
  if(Math.abs(lat)>85.05113||Math.abs(lon)>180||!Number.isInteger(z)||z<3||z>mapMax[source]||(source==='naip'&&!coverage({lat,lon})))return;
  return {lat,lon,z,source};
}
export function mapViewParam({lat,lon,z,source}) {
  return [clamp(lat,-EARTH_MAX,EARTH_MAX).toFixed(5),wrapLongitude(lon).toFixed(5),z,source].join(',');
}

let library;
function loadLeaflet() {
  if(globalThis.L?.version==='1.9.4') return Promise.resolve(globalThis.L);
  if(!library) {
    const css=document.createElement('link');
    css.rel='stylesheet';css.href=new URL('./vendor/leaflet-1.9.4.css',import.meta.url).href;
    const script=document.createElement('script');
    script.src=new URL('./vendor/leaflet-1.9.4.js',import.meta.url).href;
    library=Promise.all([
      new Promise((res,rej)=>{css.onload=res;css.onerror=rej;document.head.append(css);}),
      new Promise((res,rej)=>{script.onload=res;script.onerror=rej;document.head.append(script);}),
    ]).then(()=>globalThis.L).catch(e=>{css.remove();script.remove();library=null;throw e;});
  }
  return library;
}
const presets={
  huaihua:[27.55,109.99,13,'sentinel'],
  hongkong:[22.307,114.167,14,'sentinel'],
  tibet:[32.50,88.50,11,'sentinel'],
  sf:[37.8199,-122.4783,18,'naip'],
};
export async function createEarthMap(shell,initial,onClose) {
  const L=await loadLeaflet(), host=shell.querySelector('#earth-map-tiles');
  if(shell.hidden)return null;
  const q=s=>shell.querySelector(s);
  const info=q('#earth-map-info'), msg=q('#earth-map-status'), sourceSelect=q('#earth-map-source');
  const credit=q('#earth-map-credit');
  const map=L.map(host,{zoomControl:false,attributionControl:false,scrollWheelZoom:true,
    minZoom:3,maxZoom:14,worldCopyJump:true,zoomSnap:1,maxBounds:[[-85,-270],[85,270]],maxBoundsViscosity:.8});
  L.control.scale({position:'bottomleft',imperial:false}).addTo(map);
  const sentinel=L.tileLayer(EOX,{minZoom:3,maxNativeZoom:14,maxZoom:19,updateWhenIdle:true,keepBuffer:1});
  const USLayer=L.TileLayer.extend({getTileUrl(coords){return naipTileUrl(coords);}});
  const aerial=new USLayer('',{minZoom:14,maxZoom:19,maxNativeZoom:19,tileSize:256,noWrap:true,
    bounds:[[24,-125.5],[50,-66]],updateWhenIdle:true,keepBuffer:1});
  let source='sentinel', currentLayer=null, failures=0, good=0, closed=false;
  function current() {
    const p=map.getCenter();
    return {lat:p.lat,lon:wrapLongitude(p.lng),z:map.getZoom(),source};
  }
  function describe() {
    const {lat,lon,z}=current(), a=lat>=0?'N':'S', b=lon>=0?'E':'W';
    const scale=156543.033928* Math.cos(lat*DEG)/2**z;
    info.textContent=`${Math.abs(lat).toFixed(4)}° ${a} · ${Math.abs(lon).toFixed(4)}° ${b} · ${scale<10?scale.toFixed(1):Math.round(scale)} m/屏幕像素`;
    q('#earth-map-zoom-in').disabled=z>=mapMax[source];
    q('#earth-map-zoom-out').ariaLabel=z<=3?'缩小并返回三维地球':'缩小卫星地图';
    q('#earth-map-native').textContent=source==='sentinel'?'Sentinel-2 · 约 10 m 原始影像':'USGS / USDA 航拍 · 覆盖与拍摄年份因地而异';
  }
  function layerMessages(layer) {
    layer.on('loading',()=>{if(layer!==currentLayer)return;good=failures=0;msg.textContent='正在加载眼前区域的影像…';});
    layer.on('tileload',()=>{
      if(closed||layer!==currentLayer)return;
      if(!good)shell.classList.remove('waiting');
      good++;msg.textContent='';
    });
    layer.on('tileerror',()=>{if(layer!==currentLayer)return;failures++;});
    layer.on('load',()=>{if(layer!==currentLayer)return;msg.textContent=failures&&!good?'当前区域的影像暂不可用，可移到别处或返回地球。':'';});
  }
  layerMessages(sentinel);layerMessages(aerial);
  function layers(next,{lat,lon,z}) {
    source=next==='naip'&&coverage({lat,lon})?'naip':'sentinel';sourceSelect.value=source;
    currentLayer=source==='naip'&&z>=14?aerial:sentinel;
    if(source==='sentinel'&&map.hasLayer(aerial))aerial.remove();
    map.setMaxZoom(mapMax[source]);
    map.setView([clamp(lat,-EARTH_MAX,EARTH_MAX),wrapLongitude(lon)],clamp(z,3,mapMax[source]),{animate:false});
    if(!map.hasLayer(sentinel))sentinel.addTo(map);
    if(source==='naip'&&!map.hasLayer(aerial))aerial.addTo(map);
    updateLayers();
  }
  function updateLayers() {
    if(!map._loaded)return;
    const v=current();
    if(source==='naip'&&!coverage(v)){
      layers('sentinel',v);
      msg.textContent='已离开美国本土航拍范围，切回全球卫星影像。';
      return;
    }
    currentLayer=source==='naip'&&v.z>=14?aerial:sentinel;
    q('#earth-map-naip-credit').hidden=currentLayer!==aerial;
    credit.title=source==='naip'?'全球底图和美国本土航拍按可用范围使用':'Sentinel-2 多日影像拼接，不是实时天气';
    describe();
  }
  map.on('moveend zoomend',updateLayers);
  function close(){if(!closed)onClose(current());}
  const onWheel=e=>{if(e.deltaY>0&&map.getZoom()<=3){e.preventDefault();e.stopPropagation();close();}};
  const onKey=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}};
  host.addEventListener('wheel',onWheel,{passive:false,capture:true});
  shell.addEventListener('keydown',onKey);
  q('#earth-map-back').onclick=close;
  q('#earth-map-zoom-in').onclick=()=>map.zoomIn();
  q('#earth-map-zoom-out').onclick=()=>map.getZoom()<=3?close():map.zoomOut();
  sourceSelect.onchange=e=>{
    const v=current();
    if(e.target.value==='naip'&&!coverage(v))layers('naip',{lat:presets.sf[0],lon:presets.sf[1],z:18});
    else layers(e.target.value,{...v,z:e.target.value==='naip'?Math.max(15,v.z):v.z});
  };
  q('#earth-map-place').onchange=e=>{
    const p=presets[e.target.value];
    if(p)layers(p[3],{lat:p[0],lon:p[1],z:p[2]});
    e.target.value='';
  };
  layers(initial.source,initial);
  const observer=new ResizeObserver(()=>map.invalidateSize({pan:false}));observer.observe(host);
  host.focus({preventScroll:true});
  return {current,destroy(){
    closed=true;observer.disconnect();map.remove();
    host.removeEventListener('wheel',onWheel,true);
    shell.removeEventListener('keydown',onKey);
    sourceSelect.onchange=null;q('#earth-map-place').onchange=null;
    q('#earth-map-back').onclick=null;q('#earth-map-zoom-in').onclick=null;q('#earth-map-zoom-out').onclick=null;
  }};
}
