import { mapViewFromParam, mapViewParam } from './earth-map.js';
import { parseScale } from './black-hole-scale.js';
const modes = ['overview', 'compare', 'accuracy', 'evolution','scale'];
const scales = ['observation', 'true'];
const compareScales = ['physical', 'equal'];
const angleLimit = Math.PI / 2 + 0.00001;
const readCamera = (value,overview=false) => {
  if (!value) return undefined;
  const parts = value.split(',');
  if (parts.length !== 3 || parts.some(part => !/^-?\d+(?:\.\d{1,5})?$/.test(part))) return undefined;
  const [yaw, pitch, zoom] = parts.map(Number);
  if (Math.abs(yaw) > Math.PI + 0.00001 || Math.abs(pitch) > angleLimit || zoom < (overview?.34:.42) || zoom > (overview?24:12)) return undefined;
  return { yaw, pitch, zoom };
};
const minuteLabel = (epoch) => new Date(epoch).toISOString().slice(0, 16);

export function viewFragment(state) {
  const path = state.mode === 'focus' ? 'body/' + state.selected : state.mode;
  const params = new URLSearchParams({ tdb: minuteLabel(state.epoch) });
  if (state.mode === 'overview') params.set('scale', state.scale);
  if(state.mode==='scale'&&state.chart){
    const {log,max,mass,selected}=state.chart;
    params.set('axis',log?'log':'linear');params.set('range',max);
    params.set('mass',mass);params.set('object',selected);
  }
  if (['focus','overview'].includes(state.mode) && state.camera) {
    const { yaw, pitch, zoom } = state.camera;
    params.set('cam', [Math.atan2(Math.sin(yaw), Math.cos(yaw)), pitch, zoom].map(n => n.toFixed(5)).join(','));
    if(state.mode==='focus'){
      params.set('grid', state.grid ? '1' : '0');
      params.set('light', state.standardLight ? '1' : '0');
      if(state.system)params.set('system','1');
      if(state.selected==='earth'&&state.night===false)params.set('night','0');
    }else {
      for(const k of ['belts','showOrbits','showLabels'])if(state[k]!==undefined)params.set(k,state[k]?'1':'0');
    }
  }
  if (state.mode === 'focus' && state.selected === 'venus' && state.venusLayer) params.set('layer', state.venusLayer === 'surface' ? 'surface' : 'cloud');
  if (state.mode==='focus' && ['sun','earth'].includes(state.selected) && state.showAtmosphere!==undefined) params.set('air',state.showAtmosphere?'1':'0');
  if(state.mode==='focus' && state.selected==='earth' && state.earthMap)params.set('map',mapViewParam(state.earthMap));
  if(state.mode==='focus' && state.selected==='ton-618') {
    if(state.disk===false)params.set('disk','0');
    if(state.tonEarth) params.set('observer','earth');
    if(state.tonEV) params.set('ev',String(state.tonEV));
  }
  if (state.mode === 'compare') {
    params.set('bodies', state.compare.join(','));
    params.set('size', state.compareScale);
    params.set('linked', state.linked ? '1' : '0');
  }
  return path + '?' + params;
}

export function readViewFragment(fragment, ids, limits) {
  const cut = fragment.indexOf('?');
  const path = cut < 0 ? fragment : fragment.slice(0, cut);
  const params = new URLSearchParams(cut < 0 ? '' : fragment.slice(cut + 1));
  const body = path==='ton-618'?'ton-618':path.startsWith('body/') ? path.slice(5) : '';
  const selected = ids.includes(body) ? body : undefined;
  const mode = selected ? 'focus' : modes.includes(path) ? path : 'overview';
  const view = { mode, selected };
  if(mode==='scale')view.chart=parseScale(params);
  if(mode==='overview'){
    const camera=readCamera(params.get('cam'),true);
    if(camera)view.camera=camera;
    for(const k of ['belts','showOrbits','showLabels'])if(['0','1'].includes(params.get(k)))view[k]=params.get(k)==='1';
  }
  const tdb = params.get('tdb') ?? '';
  const epoch = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(tdb) ? Date.parse(tdb + 'Z') : NaN;
  if (epoch >= limits.start && epoch <= limits.end && minuteLabel(epoch) === tdb) view.epoch = epoch;
  const scale = params.get('scale');
  if (mode === 'overview' && scales.includes(scale)) view.scale = scale;
  if (mode === 'focus') {
    if(['earth','jupiter','saturn','uranus','neptune'].includes(selected)&&params.get('system')==='1')view.system=true;
    if(selected==='earth'&&params.get('night')==='0')view.night=false;
    if(selected==='ton-618'&&params.get('disk')==='0')view.disk=false;
    const air=params.get('air');
    if (['earth','sun'].includes(selected) && (air==='0' || air==='1')) view.showAtmosphere=air==='1';
    if(selected==='earth') {
      const map=mapViewFromParam(params.get('map'));
      if(map)view.earthMap=map;
    }
    if(selected==='ton-618') {
      if(params.get('observer')==='earth') view.tonEarth=true;
      const ev=params.get('ev');
      if(ev!==null && /^-?\d{1,2}(?:\.5)?$/.test(ev) && +ev>=-8 && +ev<=12) view.tonEV=+ev;
    }
    const camera = readCamera(params.get('cam'));
    if (camera) view.camera = camera;
    const layer = params.get('layer');
    if (selected === 'venus' && (layer === 'surface' || layer === 'cloud')) view.venusLayer = layer;
    for (const [param, key] of [['grid','grid'],['light','standardLight']]) {
      const value = params.get(param);
      if (value === '0' || value === '1') view[key] = value === '1';
    }
  }
  if (mode === 'compare') {
    const compare = (params.get('bodies') ?? '').split(',');
    if (
      compare.length >= 2 &&
      compare.length <= 4 &&
      new Set(compare).size === compare.length &&
      compare.every((id) => ids.includes(id))
    ) view.compare = compare;
    const size = params.get('size');
    if (compareScales.includes(size)) view.compareScale = size;
    const linked = params.get('linked');
    if (linked === '0' || linked === '1') view.linked = linked === '1';
  }
  return view;
}
