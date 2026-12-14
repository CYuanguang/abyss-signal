import { blackHole } from '../data/black-hole.js';
import { bodies, bodyById as solarBodies, metrics, sources } from '../data/bodies.js';
import { loadEphemeris, stateAt, auKm, limits } from '../data/ephemeris.js';
import { createSpace } from './space.js';
import { icon, fillIcons } from './icons.js';
import { viewFragment, readViewFragment } from './view-link.js';
import { MAP_TRIGGER, mapFromCamera, cameraFromMap, createEarthMap } from './earth-map.js';
import { zoomLayer, ZOOM_DETAIL_AT } from './zoom-layer.js';
import { satellites, moons, getOffsets, satelliteOffset, satelliteSources } from '../data/satellites.js';
import { createNavigation } from './navigation.js';
import { createScalePane } from './black-hole-scale.js';
import { drawEarthThumbnail } from './earth-surface.js';
const observable = [...bodies, blackHole, ...satellites];
const bodyById = {...solarBodies, ...moons, [blackHole.id]:blackHole};
let nav,readChart,group='primary';
const features={
  jupiter:['大红斑',-.04,-.355,3.35], mars:['水手谷',.36,-.24,3.15],
  earth:['地中海夜景',1.96,.43,1.3],moon:['月球正面',Math.PI/2,0,1.12],
  sun:['黑子群',.73,.27,3.3], 'ton-618':['透镜全景',.36,.06,.48],
  saturn:['卡西尼环缝',1.04,.52,1.52]
};
const layered = id => id==='sun' || id==='earth';
const modeled = id => layered(id) || id===blackHole.id;
let previewScene, previewHost;
let earthMap=null,earthMapOpening=false,mapTicket=0;
let evolutionModule;
let evolutionRequest;


async function renderEvolution() {
  const pane = document.querySelector('#evolution-pane');
  try {
    if (!evolutionModule) {
      pane.textContent = '正在载入恒星模型…';
      evolutionRequest ??= import('./evolution.js');
      evolutionModule = await evolutionRequest;
    }
    if (state.mode === 'evolution') evolutionModule.showEvolution(pane);
  } catch (error) {
    evolutionRequest = undefined;
    pane.textContent = '恒星模型载入失败。请刷新页面重试。';
    console.error(error);
  }
}

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const day = 86400000;
const initialEpoch = Date.UTC(2026, 11, 2);
const fmt = (value, digits = 4) =>
  new Intl.NumberFormat('zh-CN', { maximumSignificantDigits: digits }).format(value);
const iso = (ms) => new Date(ms).toISOString().slice(0, 16);
const bodyIndex = (id) => String(observable.findIndex((body) => body.id === id)).padStart(2, '0');
const ids = observable.map((body) => body.id);
let eph,
  scene,
  comparison,
  positions = {},
  velocities = {},
  clockId,
  lastTime = 0,
  toastTimer;
const qualityKey = 'orbital-atlas-quality';
function loadQuality() {
  try { return localStorage.getItem(qualityKey) === 'auto' ? 'auto' : 'hd'; }
  catch { return 'hd'; }
}
let sharedCamera = false;
const state = {
  mode: 'overview',
  selected: 'earth',
  compare: ['earth', 'mars'],
  scale: 'observation',
  compareScale: 'physical',
  linked: true,
  epoch: initialEpoch,
  playing: false,
  grid: false,
  quality: loadQuality(),
  standardLight: false,
  tonEarth:false,
  tonEV:0,
  showAtmosphere: true,
  spin: false,
  showLabels: true,
  showOrbits: true,
  system:false,night:true,belts:true,disk:true,
  activity:false,
};
const link = (url, label) =>
  '<a href="' +
  url +
  '" target="_blank" rel="noreferrer">' +
  label +
  ' ' +
  icon('external') +
  '</a>';
function message(text) {
  const el = $('#notice');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3200);
}
async function shareView() {
  const url = new URL(location.href);
  url.hash = viewFragment({ ...state, chart:readChart?.(),camera: scene?.getCamera(), earthMap:earthMap?.current() });
  try {
    await navigator.clipboard.writeText(url.href);
    message('已复制观测链接');
  } catch {
    openDialog('分享观测', '<p>请手动复制下方链接。</p><input id="share-url" aria-label="观测链接" readonly>');
    const field = $('#share-url');
    field.value = url.href;
    field.focus();
    field.select();
  }
}
function openDialog(title, content) {
  $('#dialog-title').textContent = title;
  $('#dialog-body').innerHTML = content;
  $('#details').showModal();
}

const earthPlaces={huaihua:[109.99,27.55],tibet:[88.5,32.5],andes:[-67.5,-21],greenland:[-42,72],pacific:[-145,0],deadSea:[35.45,31.5]};
const modelInfo={
  earth:{summary:'海岸线来自 Natural Earth；起伏与中心高程来自 NOAA ETOPO 2022 冰面版全球高程。近观随设备能力和倍率切换网格，最高 7200 × 3600（3 角分）。陆地优先采用近期 NOAA-21 / VIIRS 多日真彩影像，缺测回退为地形着色。影像可能有残云，独立云层为示意。夜侧灯光来自 NASA Black Marble 2016 年合成影像，亮度与颜色经过增强。日期只驱动明暗分界和天体运动。',
    links:[['https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/','Natural Earth 陆地数据'],['./data/earth-land.md','几何精度与处理'],['https://www.ncei.noaa.gov/products/etopo-global-relief-model','NOAA ETOPO 2022 高程'],['https://worldview.earthdata.nasa.gov/','NASA Worldview / VIIRS'],['https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/','NASA Black Marble 夜间灯光'],['https://epic.gsfc.nasa.gov/','EPIC 观测资料'],[sources.physical,'JPL 物理参数']]},
  sun:{summary:'光球的米粒组织、黑子、临边昏暗，以及光球外的色球、日珥与日冕，按球面坐标生成。色彩和结构尺度经过增强。「活动演示」可独立播放活动区、耀斑和日珥的变化，位置和变化速度仅作示意。',
    links:[['https://science.nasa.gov/sun/facts/','NASA 太阳结构'],['https://sdo.gsfc.nasa.gov/data/','SDO 观测资料'],[sources.sun,'太阳参数']]},
};
function showSource() {
  const moon=moons[state.selected];
  if(moon){
    const t=moon.texture;
    return openDialog(moon.name+' · 卫星资料','<p>'+moon.description+'</p><p>平均直径由 JPL 等体积球半径换算。位置用相对母星中心的 Horizons 几何向量做五次 Hermite 插值，月球每 12 小时、其余卫星每 3 小时采样。卫星系统中轨道间距和天体大小经过调整。球面朝向、色调和缺测区用于示意。</p><p>'+t.credit+' · '+t.width+' × '+t.height+' px</p><p>'+link(t.source,'NASA 纹理资料')+'<br>'+satelliteSources.map((url,i)=>link(url,['平均半径与密度','轨道半长轴','星历'][i])).join('<br>')+'</p>');
  }
  if(modeled(state.selected)) {
    const b=bodyById[state.selected];
    const info=modelInfo[b.id];
    const notes=info ? info.summary : blackHole.observationNote+'</p><p>'+blackHole.scaleNote;
    const refs=info ? info.links : b.sources.map(s=>[s.url,s.label]);
    return openDialog(b.name+' · 模型与来源','<p>'+b.description+'</p><h3>三维观测模型</h3><p>'+notes+'</p><p>'+refs.map(([url,title])=>link(url,title)).join('<br>')+'</p>');
  }
  const b = bodyById[state.selected],
    t = state.mode === 'focus' && zoomLayer(b.id,scene?.getCamera().zoom).layer === 'surface' ? b.surfaceLayer || b.texture : b.texture;
  openDialog(
    b.name + ' · 观测资料',
    '<p>' +
      b.description +
      '</p><h3>底图与覆盖范围</h3><p>' +
      t.kind +
      ' · ' +
      t.width.toLocaleString() +
      ' × ' +
      t.height.toLocaleString() +
      ' px<br>' +
      t.band +
      '<br>' +
      t.coverage +
      '</p><p>' +
      t.note +
      '</p><p>' +
      t.credit +
      '<br>' +
      link(t.source, '影像来源') +
      ' · ' +
      link(t.license, '使用条款') +
      (t.detailSource ? ' · ' + link(t.detailSource, t.detail.label + '来源') : '') +
      '</p>' +
      (b.ring ? '<p>' + b.ring.note + '<br>' + b.ring.credit + ' · ' + link(b.ring.source, '环纹理来源') + '</p>' : '') +
      '<h3>物理参数</h3><p>' +
      link(b.physicalSource, '参数与定义') +
      ' · ' +
      link(b.temperature.source, b.temperature.basis + '温度') +
      '</p>',
  );
}
function atlasIndex() {
  const rows = bodies.filter(b=>!modeled(b.id)).map(({ name, texture }) => '<li><span>' + name + '</span><span>' +
    texture.width.toLocaleString('zh-CN') + ' × ' + texture.height.toLocaleString('zh-CN') +
    ' px</span><span>' + texture.kind + '</span></li>').join('') +
    (bodyById.venus.surfaceLayer ? '<li><span>金星地表</span><span>' +
      bodyById.venus.surfaceLayer.width.toLocaleString('zh-CN') + ' × ' +
      bodyById.venus.surfaceLayer.height.toLocaleString('zh-CN') +
      ' px</span><span>雷达地表重建</span></li>' : '');
  return '<details class="atlas-index"><summary>查看全部天体贴图规格</summary><p>这里列的是站内最高画质素材的文件像素；实际加载规格以星图底部为准。实测、拼接和示意图不可混为一谈。</p><ul>' +
    rows + '</ul></details>';
}
function help() {
  openDialog(
    '观测台使用说明',
    '<p>拖动星图旋转，滚动或双指捏合缩放。点选天体进入近观。使用北极、南极和经纬网定位地貌，或开启标准光照比较纹理。</p><p>键盘可通过 Tab 选择控件，用 Enter 激活。按 / 搜索天体，聚焦时间滑块后用方向键微调，Home 与 End 跳至两端。</p><p>滚轮、双指或加减按钮可连续缩放，并自动切换可用图层。太阳、地球和 TON 618 可从任意方向环绕。用「大气层」查看或隐藏日冕及日珥，或地球的云与大气辉光。日期旁的链接按钮可保存取景和时间。</p><h3>探索与巡航</h3><p>点击「外缘」拉远到奥尔特云。「卫星」目录能查找月球和十颗外行星卫星。近观时打开「卫星系统」，拖动时间轴观察卫星绕行。手机上可在「更多」里切换细节。</p><p>从「巡航」选择路线，拖动或缩放即可暂停。按 H 进入或退出沉浸模式，触摸屏幕可找回退出按钮。打开 TON 618 后，关闭「吸积盘」可单独观察引力透镜。「宇宙尺度」可并排查看轨道、视界、阴影和发光盘的范围。</p><h3>坐标与比例</h3><p>本地日期输入按 TDB（日历形式的质心动力学时）解读。真实比例对距离和半径使用同一线性尺度，星盘小于一个像素时，小亮点仅供定位。观测视图和卫星系统压缩轨道间距并放大天体。行星曲线取所选时刻的密切轨道，卫星轨迹取相邻时间段的星历。小行星带、柯伊伯带、离散盘和奥尔特云的点群只示意分布。</p><h3>影像与数据来源</h3><p>点开天体档案右上角的资料按钮，可查看底图类型、像素数、波段、覆盖范围与署名。天体位置按所选时刻计算，表面纹理呈现各来源记录的形貌。银河底图来自 NASA 科学可视化工作室 Ernie Wright 的 Deep Star Maps 2020。额外星点和取景朝向用于演示镜头运动。</p><p>' +
      link('https://ssd.jpl.nasa.gov/horizons/', 'NASA/JPL Horizons') +
      ' · ' +
      link(sources.physical, 'JPL 行星物理参数') +
      ' · ' +
      link(sources.scope, 'Solar System Scope') + ' · ' + link('https://svs.gsfc.nasa.gov/4851/', 'NASA 银河底图') +
      '</p>' + atlasIndex(),
  );
}
function iconFor(b) {
  if(b.parent)return '<span class="body-glyph moon-icon" style="background-image:url('+b.thumbnail+')"></span>';
  if(b.id==='earth')return '<canvas class="body-glyph earth-icon" width="76" height="76" aria-hidden="true"></canvas>';
  return modeled(b.id) ? '<span class="body-glyph glyph-'+b.id+'" aria-hidden="true"></span>' : '<img src="'+b.thumbnail+'" alt="">';
}
function catalog() {
  const query=$('#body-search').value.trim().toLowerCase();
  const filtered=observable.filter(b=>query?[b.name,b.en,b.id,b.type,...(b.aliases||[])].join(' ').toLowerCase().includes(query):!!b.parent===(group==='moons'));
  for(const button of $$('[data-group]'))button.setAttribute('aria-pressed',String(!query&&button.dataset.group===group));
  $('#body-count').textContent=String(filtered.length).padStart(2,'0');
  $('#body-list').innerHTML=filtered.map(b=>{
    const active=b.id===state.selected;
    return '<button class="body-row '+(active?'chosen ':'')+(b===blackHole?'body-row-deep':'')+'" data-body="'+b.id+'" aria-label="观测'+b.name+'" aria-pressed="'+active+'">'+iconFor(b)+'<span class="names"><strong>'+b.name+'</strong><small>'+(b===blackHole?'超大质量黑洞':b.en)+'</small></span><span class="ordinal">'+bodyIndex(b.id)+'</span></button>';
  }).join('') || '<p class="no-match">无匹配天体</p>';
  const globe=$('#body-list .earth-icon');
  if(globe)drawEarthThumbnail(globe,{yaw:.52,pitch:.26});
}
function mountPreview(b) {
  const slot=$('.profile-hero');
  if (!previewHost) {
    previewHost=document.createElement('div');
    previewHost.className='profile-model';
  }
  slot.append(previewHost);
  if(!previewScene) previewScene=createSpace(previewHost,{preview:true});
  previewScene.update({mode:'focus',selected:b.id,timeMs:state.epoch,standardLight:true,showAtmosphere:state.showAtmosphere,spin:false,night:false});
}
function profile() {
  const b = bodyById[state.selected];
  const fact = (label, value, unit) =>
    '<div class="fact"><dt>' +
    label +
    '</dt><dd>' +
    value +
    ' <small>' +
    unit +
    '</small></dd></div>';
  const data = positions[b.id];
  const distance = data ? Math.hypot(...data) : null;
  $('#profile').innerHTML =
    '<div class="panel-head"><h2>' +
    icon('globe') +
    '天体档案</h2><button id="body-source" class="source-button" aria-label="查看影像与参数来源" title="查看影像与参数来源">' +
    icon('info') +
    '</button></div><div class="profile-hero"></div><div class="profile-body"><div class="profile-index">' +
    (b.parent?'MOON':b===blackHole?'DEEP SKY':b.id==='sun'?'STAR':'PLANET') +
    ' / ' +
    bodyIndex(b.id) +
    '</div><div class="profile-title"><h3>' +
    b.name +
    '</h3><span>' +
    b.en +
    '</span></div><span class="type-pill">' +
    b.type +
    '</span><p class="profile-description">'+b.description+'</p><dl class="profile-facts">' +
    (b.parent?fact('母星',bodyById[b.parent].name,'')+fact('平均直径',fmt(b.diameterKm,6),'km')+fact('轨道半长轴',fmt(b.axisKm,7),'km')+fact('距母星中心','<span id="moon-distance">…</span>','km'):
     b===blackHole ? b.facts.slice(0,4).map(f=>fact(f.label,f.value,f.unit)).join('') : fact('平均直径', fmt(b.diameterKm, 6), 'km') +
    fact(
      '日心距离',
      '<span id="distance">' + (distance == null ? '…' : distance.toFixed(4)) + '</span>',
      'AU',
    ) +
    fact(
      '公转周期',
      b.periodYears == null ? '—' : fmt(b.periodYears * 365.25, 5),
      b.periodYears == null ? '' : '日',
    ) +
    fact('转轴倾角', fmt(b.tilt), '°')) +
    '</dl><div class="profile-actions"><button id="inspect" class="main-button">' +
    icon(state.mode === 'focus' ? 'file' : 'scan') +
    (state.mode === 'focus' ? (b.parent?'查看'+bodyById[b.parent].name+'卫星系统':modeled(b.id)?'模型与来源':'影像与来源') : '近距离观测') +
    '</button><button id="add-compare" class="outline-button">' +
    icon('compare') +
    '比较天体</button></div></div>';
  mountPreview(b);
  updateMoon();
  $('#body-source').onclick = showSource;
  $('#inspect').onclick = () => state.mode!=='focus'?selectBody(b.id):b.parent?openSystem(b.parent):showSource();
  $('#add-compare').onclick = () => {
    if (!state.compare.includes(b.id)) {
      if (state.compare.length === 4) state.compare.pop();
      state.compare.push(b.id);
    }
    changeMode('compare');
  };
}
function updateMoon(){
  const moon=moons[state.selected],label=$('#moon-distance');
  if(!moon||!label)return;
  const offsets=getOffsets(moon.id,updateMoon);
  label.textContent=offsets?Math.round(Math.hypot(...satelliteOffset(offsets,moon.id,state.epoch))).toLocaleString('zh-CN'):offsets===false?'不可用':'…';
}
function syncScene() {
  const options = { ...state, positions, velocities, timeMs: state.epoch };
  if (['overview', 'focus'].includes(state.mode)) scene?.update(options);
  if (state.mode === 'compare')
    comparison?.update({ ...options, mode: 'compare', standardLight: true, grid: false });
  if(previewHost?.isConnected) previewScene?.update({showAtmosphere:state.showAtmosphere,timeMs:state.epoch});
}
function setEpoch(value) {
  state.epoch = Math.max(limits.start, Math.min(limits.end, value));
  updateMoon();
  if (eph) {
    for (const {id} of bodies) {
      const v = stateAt(eph, id, state.epoch);
      positions[id] = v.slice(0, 3).map((n) => n / auKm);
      velocities[id] = v.slice(3);
    }
  }
  const label = iso(state.epoch);
  $('#epoch').value = label;
  $('#date-label').textContent = label.replace('T', ' ');
  $('#timeline-date').value = label.slice(0, 10);
  $('#timeline').value = Math.floor((state.epoch - limits.start) / 60000);
  $('#timeline').setAttribute('aria-valuetext', label.replace('T', ' ') + ' TDB');
  if ($('#distance') && positions[state.selected])
    $('#distance').textContent = Math.hypot(...positions[state.selected]).toFixed(4);
  syncScene();
}
function changeScale(scale) {
  state.scale = scale;
  $$('[data-scale]').forEach((button) => {
    const on = button.dataset.scale === scale;
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', on);
  });
  updateFooter();
  syncScene();
}
function updateFooter() {
  const notes = {
    focus: '三维模型 · 历史底图和示意照明；并非当日实拍',
    compare: state.compare.includes(blackHole.id)?'TON 618 按无自旋视界直径换算尺度':'同尺度比较采用各天体的平均直径',
    accuracy: '几何位置向量 · 时间尺度 TDB',
    evolution: '太阳演化 · 阶段示意与恒星模型',
    scale: '单侧距离 · 区间为近似范围或模型设定',
  };
  $('#footer-note').textContent =
    notes[state.mode] ||
    (state.scale === 'true'
      ? '真实比例 · 半径与日心距离同尺度，小亮点仅供定位'
      : '观测视图 · 轨道距离压缩，天体尺寸放大');
  $('footer > span:first-child').hidden = state.mode==='evolution' || state.mode==='focus' && state.selected===blackHole.id;
}
function selectBody(id,cruising=false) {
  if (!ids.includes(id)) return;
  if(!cruising)nav?.stop();
  state.selected = id;
  group=moons[id]?'moons':'primary';
  $('#body-search').value='';
  state.system=false;
  changeMode('focus',true,cruising);
}
function openSystem(parent) {
  state.selected=parent;
  state.system=true;
  state.spin=false;
  $('#spin-toggle').setAttribute('aria-pressed','false');
  group='moons';$('#body-search').value='';
  changeMode('focus');
}
function leaveEarthMap(center,restoreFocus=false) {
  mapTicket++;earthMapOpening=false;
  earthMap?.destroy();earthMap=null;
  const shell=$('#earth-map');
  shell.hidden=true;
  for(const el of $('#viewport').children) if(el!==shell)el.inert=false;
  if(center&&state.mode==='focus'&&state.selected==='earth') {
    const camera=cameraFromMap(center);
    sharedCamera=true;
    scene?.setCamera(camera);
    if(location.hash.includes('map='))history.replaceState(null,'','#'+viewFragment({...state,camera}));
  }
  if(restoreFocus)$('#zoom-in').focus({preventScroll:true});
}
async function enterEarthMap(initial) {
  if(earthMap||earthMapOpening||!scene||state.mode!=='focus'||state.system||state.selected!=='earth')return;
  nav?.pause();
  state.spin=false;$('#spin-toggle').setAttribute('aria-pressed','false');syncScene();
  const ticket=++mapTicket,shell=$('#earth-map');
  earthMapOpening=true;
  shell.classList.add('waiting');
  shell.hidden=false;
  $('#earth-map-status').textContent='正在打开卫星地图…';
  for(const el of $('#viewport').children) if(el!==shell)el.inert=true;
  $('#earth-map-back').onclick=()=>leaveEarthMap(mapFromCamera(scene.getCamera()),true);
  try {
    const instance=await createEarthMap(shell,initial||mapFromCamera(scene.getCamera()),p=>leaveEarthMap(p,true));
    if(ticket!==mapTicket){instance?.destroy();return;}
    earthMap=instance;
  } catch {
    if(ticket!==mapTicket)return;
    leaveEarthMap(undefined,true);
    message('卫星地图暂时无法打开，可继续使用三维地球');
  } finally {
    if(ticket===mapTicket)earthMapOpening=false;
  }
}
function changeMode(mode, writeHash = true,cruising=false) {
  if (!['overview', 'focus', 'compare', 'accuracy', 'evolution','scale'].includes(mode)) return;
  if(!cruising)nav?.stop();
  if(mode!=='focus')state.system=false;
  if (!['focus', 'overview'].includes(mode) || mode==='focus' && state.selected===blackHole.id) pause();
  if (mode !== 'evolution') evolutionModule?.stopEvolution();

  if(earthMap||earthMapOpening)leaveEarthMap();
  state.mode = mode;
  if (writeHash) {
    const hash = '#' + (mode === 'focus' ? 'body/' + state.selected+(state.system?'?system=1':'') : mode);
    if (location.hash !== hash) history[cruising?'replaceState':'pushState'](null, '', hash);
  }
  const isScene = mode === 'overview' || mode === 'focus';
  const viewport = $('#viewport');
  if (!isScene) {
    nav?.immersive(false);
    if (viewport.classList.contains('expanded')) $('#fullscreen').click();
    if (document.fullscreenElement === viewport) void document.exitFullscreen?.().catch(() => {});
  }
  $('#explorer').hidden = !isScene;
  $('#compare-pane').hidden = mode !== 'compare';
  $('#accuracy-pane').hidden = mode !== 'accuracy';
  $('#evolution-pane').hidden = mode !== 'evolution';
  $('#scale-pane').hidden = mode !== 'scale';
  $('#mission-bar').hidden=!isScene;
  document.body.dataset.mode=mode;

  $('.epoch-control').hidden = ['accuracy', 'evolution'].includes(mode);
  $$('.main-nav button').forEach((b) => {
    const on = b.dataset.mode === (mode === 'focus' ? 'overview' : mode);
    b.classList.toggle('active', on);
    on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  });
  $('#page-title').textContent = {
    overview: '太阳系观测台',
    focus: '天体近观',
    compare: '天体比较',
    accuracy: '星历精度校验',
    evolution: '太阳演化',
    scale:'宇宙尺度',
  }[mode];
  $('#eyebrow').textContent = {
    overview: 'SOLAR SYSTEM EXPLORER',
    focus: state.selected===blackHole.id?'DEEP SKY OBSERVATION':'PLANETARY OBSERVATION',
    compare: 'PLANETARY COMPARISON',
    accuracy: 'EPHEMERIS VALIDATION',
    evolution: 'STELLAR EVOLUTION',
    scale:'DISTANCE',
  }[mode];
  $('#view-name').textContent =
    mode === 'focus' ? bodyById[state.selected].name + (state.system?'卫星系统':' 近观') : '';
  $('#frame-label').innerHTML = mode === 'focus'
    ? (modeled(state.selected)?'三维模型':'正在准备贴图')
    : '日心黄道坐标系 <b>J2000.0</b>';
  $('#frame-label').removeAttribute('title');
  $('#observation-actions').hidden = mode !== 'focus';
  $('#back-overview').hidden = mode !== 'focus';
  $('#focus-controls').hidden = mode !== 'focus';
  $('#more-tools').setAttribute('aria-expanded','false');
  const closeUpButton=$('#planet-close-up');
  const closeUp=bodyById[state.selected]?.texture?.detail;
  closeUpButton.hidden=mode!=='focus'||!closeUp;
  closeUpButton.textContent=closeUp?.label||'';
  const black=state.selected===blackHole.id;
  $('#ton-display').hidden=mode!=='focus'||!black;
  const earth=mode==='focus'&&state.selected==='earth'&&!state.system;
  $('#earth-display').hidden=!earth;
  $('#earth-crosshair').hidden=!earth;
  if(earth) $('#earth-location').value='';
  $('#atmosphere-toggle').hidden=!layered(state.selected)||state.system;
  $('#spin-toggle').hidden=false;
  $('#light-toggle').hidden=state.selected==='sun'||state.system;
  $('#grid-toggle').hidden=state.system;
  $('#night-toggle').hidden=!earth;
  $('#solar-activity').hidden=state.selected!=='sun';
  $('#disk-toggle').hidden=$('#scale-open').hidden=!black;
  $('#feature-view').hidden=state.system||!features[state.selected];
  $('#feature-view').textContent=features[state.selected]?.[0]||'';
  $('#system-toggle').hidden=!satellites.some(b=>b.parent===state.selected);
  $('#system-toggle').textContent=state.system?'返回近观':'卫星系统';
  $('#system-toggle').setAttribute('aria-pressed',String(state.system));
  $('#disk-toggle').setAttribute('aria-pressed',String(state.disk));
  $('#night-toggle').setAttribute('aria-pressed',String(state.night));
  $('.ton-display').classList.toggle('disk-hidden',!state.disk);
  $('#ton-display small').textContent=state.disk?'无自旋薄盘模型。可隐藏吸积盘，只看背景光线的偏折。':'已隐藏发光盘。星空作远方光源示意，偏折角按无自旋模型计算。';
  closeUpButton.hidden||=state.system;
  $('#light-toggle').textContent=black?'关闭频移':'标准光照';
  $('#grid-toggle').textContent=black?'盘面网格':'经纬网';
  $('#save-sky').title=black?'按当前视角逐像素重绘：桌面长边最高 7680，移动端最高 3840':'重新绘制并保存高分辨率 PNG，尺寸随视窗比例和设备而定';
  for(const button of $$('[data-pole]')) button.textContent=(button.dataset.pole==='north'?'北':'南')+(black?'盘极':'极');
  $('.timeline').hidden=mode==='focus' && black;
  $('#zoom-layer-status').hidden = mode !== 'focus'||state.system;
  $('#scale-controls').hidden = mode === 'focus';
  $('#layer-menu').hidden = mode === 'focus';
  $('#layers').hidden = true;
  $('#layer-menu').setAttribute('aria-expanded', 'false');
  if (isScene) {
    catalog();
    profile();
    const chosen=$('.body-list .chosen');
    if(chosen){
      const list=$('#body-list');
      if(list.scrollWidth>list.clientWidth)list.scrollLeft=chosen.offsetLeft-(list.clientWidth-chosen.offsetWidth)/2;
      else if(chosen.offsetTop+chosen.offsetHeight>list.scrollTop+list.clientHeight||chosen.offsetTop<list.scrollTop)
        list.scrollTop=chosen.offsetTop-list.clientHeight*.5;
    }
  }
  if(mode==='scale'){
    readChart=createScalePane($('#scale-pane'),(target,key)=>{
      if(target!=='overview')return selectBody(target);
      changeMode(target);changeScale('observation');
      state.belts=$('#belts').checked=true;syncScene();
      scene.flyTo({yaw:-.7,pitch:.5,zoom:key==='asteroids'?1.44:.35});
    },state.chart);
  }
  if (mode === 'compare') buildCompare();
  if (mode === 'accuracy') buildAccuracy();
  if (mode === 'evolution') void renderEvolution();

  updateFooter();
  syncScene();
}
function setTonExposure(value) {
  state.tonEV=value;
  $('#ton-exposure').value=String(value);
  $('#ton-ev').textContent=(value>0?'+':'')+value+' EV';
}
function route() {
  const parsed=readViewFragment(location.hash.slice(1), ids, limits);
  const { mode, selected, epoch, scale, compare, compareScale, linked, camera, grid, standardLight, venusLayer, showAtmosphere, tonEarth, tonEV, earthMap:mapLocation } =parsed;
  if(camera){
    state.spin=false;
    $('#spin-toggle').setAttribute('aria-pressed','false');
  }
  group=moons[selected]||parsed.system?'moons':'primary';
  state.system=!!parsed.system&&!mapLocation;
  state.chart=parsed.chart;state.night=parsed.night??true;state.disk=parsed.disk??true;
  for(const [k,selector] of [['belts','#belts'],['showOrbits','#orbits'],['showLabels','#labels']]){
    if(parsed[k]!==undefined)state[k]=$(selector).checked=parsed[k];
  }
  if (selected !== undefined) state.selected = selected;
  if (selected===blackHole.id) {
    state.tonEarth=tonEarth??false;
    $('#ton-observer').value=state.tonEarth?'earth':'local';
    setTonExposure(tonEV??0);
  }
  if (compare !== undefined) state.compare = compare;
  if (compareScale !== undefined) state.compareScale = compareScale;
  if (linked !== undefined) state.linked = linked;
  if (grid !== undefined) state.grid = grid;
  if (showAtmosphere !== undefined) state.showAtmosphere=showAtmosphere;
  $('#atmosphere-toggle').setAttribute('aria-pressed',String(state.showAtmosphere));
  if (standardLight !== undefined) state.standardLight = standardLight;
  $('#grid-toggle').setAttribute('aria-pressed', String(state.grid));
  $('#light-toggle').setAttribute('aria-pressed', String(state.standardLight));
  changeMode(mode, false);
  if(mapLocation)void enterEarthMap(mapLocation);
  if (scale !== undefined) changeScale(scale);
  if (epoch !== undefined) {
    pause();
    setEpoch(epoch);
  }
  // Preserve old links that used a manual Venus surface switch.
  const restored = camera || (venusLayer === 'surface' ? scene?.getCamera() : null);
  if (restored && venusLayer === 'surface' && restored.zoom < ZOOM_DETAIL_AT) restored.zoom = ZOOM_DETAIL_AT;
  sharedCamera = !!restored;
  if (restored) scene?.setCamera(restored);
}
function buildCompare() {
  if (!$('#compare-window')) {
    $('#compare-pane').innerHTML =
      '<section class="panel"><div class="compare-header"><h2>选择比较天体 <small class="mini-label" id="compare-count"></small></h2><div class="compare-toolbar"><div class="segments" id="compare-scale"><button data-size="physical">同一比例尺</button><button data-size="equal">相同星盘</button></div><label><input id="linked" type="checkbox" checked>联动旋转</label></div></div><div class="compare-picker"></div><div class="compare-window" id="compare-window" aria-label="三维天体对比"></div></section><section class="panel table-panel"><div class="table-head"><h2>物理参数</h2><span>附相对地球倍数</span></div><div class="table-wrap" id="comparison-data"></div><div class="table-notes" id="comparison-notes"></div></section>';
    comparison = createSpace($('#compare-window'), {});
    $('#linked').onchange = (e) => {
      state.linked = e.target.checked;
      syncScene();
    };
    $('#compare-scale').onclick = (e) => {
      const btn = e.target.closest('[data-size]');
      if (btn) {
        state.compareScale = btn.dataset.size;
        drawComparison();
        syncScene();
      }
    };
    $('.compare-picker').onclick = (e) => {
      const btn = e.target.closest('[data-pick]');
      if (!btn) return;
      const id = btn.dataset.pick,
        has = state.compare.includes(id);
      if (has && state.compare.length === 2) return message('至少保留两颗天体进行比较');
      if (!has && state.compare.length === 4) return message('已选满四颗，请先移除一颗');
      state.compare = has ? state.compare.filter((i) => i !== id) : [...state.compare, id];
      drawComparison();
      syncScene();
      $('.compare-picker [data-pick="' + id + '"]').focus({ preventScroll: true });
    };
  }
  drawComparison();
}
function drawComparison() {
  updateFooter();
  $('#linked').checked = state.linked;
  const selected = state.compare.map((id) => bodyById[id]);
  $('#compare-count').textContent = String(selected.length).padStart(2, '0') + ' / 04';
  $$('#compare-scale button').forEach((b) =>
    b.setAttribute('aria-pressed', b.dataset.size === state.compareScale),
  );
  $('.compare-picker').innerHTML = observable
    .map(
      (b) =>
        '<button data-pick="' +
        b.id +
        '" aria-pressed="' +
        state.compare.includes(b.id) +
        '">' + iconFor(b) +
        b.name +
        '</button>',
    )
    .join('');
  const iconEarth=$('.compare-picker .earth-icon');
  if(iconEarth)drawEarthThumbnail(iconEarth,{yaw:.52,pitch:.26});
  const earth = bodyById.earth;
  const rows = metrics
    .map(
      (m) =>
        '<tr><th scope="row">' +
        m.label +
        ' <small>(' +
        m.unit +
        ')</small></th>' +
        selected
          .map((b) => {
            const v = b===blackHole && m.key==='mass24'?40.7e9*1988400:b[m.key];
            return v == null
              ? '<td>—<small>'+(b.parent?'未列出':'不适用')+'</small></td>'
              : '<td>' +
                  fmt(v, b===blackHole?3:b.parent&&m.key==='mass24'?4:m.key === 'tilt' ? 3 : 6) +
                  (b===blackHole && m.key==='diameterKm'?'（视界）':'') + '<small>' +
                  fmt(Math.abs(v / earth[m.key]), 4) +
                  ' × 地球' +
                  (m.key === 'rotationDays' && v < 0 ? ' · 逆行' : '') +
                  '</small></td>';
          })
          .join('') +
        '</tr>',
    )
    .join('');
  const moonRows=selected.some(b=>b.parent)?
    '<tr><th scope="row">母星</th>'+selected.map(b=>'<td>'+(b.parent?bodyById[b.parent].name:'—')+'</td>').join('')+'</tr>'+
    '<tr><th scope="row">绕母星轨道半长轴 <small>(km)</small></th>'+selected.map(b=>'<td>'+(b.parent?fmt(b.axisKm,7):'—')+'</td>').join('')+'</tr>':'';
  $('#comparison-data').innerHTML =
    '<table><thead><tr><th scope="col">参数</th>' +
    selected
      .map((b) => '<th scope="col">' + b.name + ' <span class="muted">' + b.en + '</span></th>')
      .join('') +
    '</tr></thead><tbody>' +
    rows + moonRows +
    '<tr><th scope="row">温度</th>' +
    selected
      .map(
        (b) =>
          '<td>' +
          (b.parent?'—<small>未列出</small></td>':b===blackHole?'—<small>无固体表面</small></td>':b.temperature.value +
          ' ' +
          b.temperature.unit +
          '<small>' +
          b.temperature.basis +
          '</small></td>'),
      )
      .join('') +
    '</tr></tbody></table>';
  $('#comparison-notes').innerHTML =
    (moonRows?'卫星质量由 JPL 引力参数 GM 换算。卫星半长轴以母星中心为原点。公转周期栏仅列绕日数据。'+link(satelliteSources[0],'卫星物理参数')+' · '+link(satelliteSources[1],'卫星轨道')+'<br>':'') +
    (selected.includes(blackHole)?'TON 618 取 407 亿太阳质量估值。同尺度下按无自旋视界直径换算，临界阴影直径约为视界的 2.60 倍；相同星盘按阴影直径对齐。<br>':'') + '平均直径按等体积球计算。自转周期的负号表示逆行，倍数比较周期的绝对值。赤道重力采用 JPL 赤道引力口径。太阳的自转周期取日面纬度 16°，太阳倾角相对黄道面。<br>' +
    link(sources.physical, 'JPL 行星物理参数') +
    ' · ' +
    link(sources.facts, 'NASA 行星数据表') +
    ' · ' +
    link(sources.sun, '太阳数据表') +
    ' · ' +
    link(sources.definitions, '参数定义');
}
function buildAccuracy() {
  if (!eph) {
    $('#accuracy-pane').textContent = '正在载入校验数据…';
    return;
  }
  const rows = bodies
    .filter((b) => b.id !== 'sun')
    .map((b) => {
      const v = eph.validation[b.id];
      return (
        '<tr><th scope="row">' +
        b.name +
        '</th><td>' +
        v.count.toLocaleString() +
        '</td><td>' +
        fmt(v.maxKm * 1000, 4) +
        '</td><td>' +
        fmt(v.rmsKm * 1000, 4) +
        '</td><td>' +
        String(v.maxTdb).replace('T', ' ').slice(0, 19) +
        '</td></tr>'
      );
    })
    .join('');
  $('#accuracy-pane').innerHTML =
    '<section class="accuracy-summary panel"><h2>JPL Horizons 独立样本校验</h2><p class="info-copy">以太阳中心为原点，取八颗行星中心在 J2000.0 黄道参考面上的几何位置与速度。每 6 小时保存一个节点，用相邻三个节点作五次 Hermite 插值。每个区间中点的 Horizons 向量均从插值节点中留出，用来检验三维位置差。</p><div class="accuracy-badges"><span>2026-01-01 — 2028-01-01 TDB</span><span>23,360 个独立样本</span><span>J2000.0 · km / km·s⁻¹</span></div></section><section class="table-panel panel"><div class="table-head"><h2>各行星插值残差</h2><a class="precision-link" href="./data/ephemeris-report.md" download>下载校验报告 ↓</a></div><div class="table-wrap"><table><thead><tr><th>行星</th><th>留出样本</th><th>最大误差 (m)</th><th>均方根 (m)</th><th>最大误差时刻 TDB</th></tr></thead><tbody>' +
    rows +
    '</tbody></table></div><div class="table-notes">这些数值描述已检样本与 JPL 参考向量的差异。连续时段的峰值与星历解自身的不确定度需要单独评估。<br>本地复核命令 <code>npm run check</code> · ' +
    link('https://ssd-api.jpl.nasa.gov/doc/horizons.html', 'Horizons API 说明') +
    ' · ' +
    link('https://ssd.jpl.nasa.gov/horizons/manual.html', '坐标与时间定义') +
    '</div></section>';
}
function pause() {
  state.playing = false;
  clearInterval(clockId);
  $('#play').innerHTML = icon('play');
  $('#play').setAttribute('aria-label', '播放');
  $('#play').title = '播放';
}
function togglePlay() {
  if (!eph) return;
  if (state.playing) {
    pause();
    return;
  }
  if (state.epoch === limits.end) setEpoch(limits.start);
  state.playing = true;
  lastTime = performance.now();
  $('#play').innerHTML = icon('pause');
  $('#play').setAttribute('aria-label', '暂停');
  $('#play').title = '暂停';
  clockId = setInterval(() => {
    const now = performance.now();
    const dt = now - lastTime;
    lastTime = now;
    setEpoch(state.epoch + (dt / 1000) * Number($('#speed').value) * day);
    if (state.epoch >= limits.end) pause();
  }, 100);
}
function wire() {
  fillIcons();
  nav=createNavigation({
    visit:id=>selectBody(id,true),bodies:bodyById,scene:()=>scene,
    spin:on=>{state.spin=on;$('#spin-toggle').setAttribute('aria-pressed',String(on));syncScene();},
    overview:()=>{state.belts=$('#belts').checked=true;changeScale('observation');}
  });
  for(const b of $$('[data-group]'))b.onclick=()=>{
    group=b.dataset.group;$('#body-search').value='';catalog();
    $('#body-list').scrollLeft=$('#body-list').scrollTop=0;
  };
  $('#system-toggle').onclick=()=>state.system?selectBody(state.selected):openSystem(state.selected);
  $('#scale-open').onclick=()=>changeMode('scale');
  $('#more-tools').onclick=e=>{
    const el=e.currentTarget;
    el.setAttribute('aria-expanded',String(el.getAttribute('aria-expanded')!=='true'));
  };
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#focus-controls'))$('#more-tools').setAttribute('aria-expanded','false');
  });
  $('#feature-view').onclick=()=>{
    const [label,yaw,pitch,zoom]=features[state.selected];
    nav.pause();sharedCamera=true;
    state.spin=false;$('#spin-toggle').setAttribute('aria-pressed','false');
    if(state.selected==='earth'){
      state.night=true;$('#night-toggle').setAttribute('aria-pressed','true');
      state.standardLight=false;
    }else if(state.selected!=='ton-618')state.standardLight=true;
    $('#light-toggle').setAttribute('aria-pressed',String(state.standardLight));
    syncScene();scene.flyTo({yaw,pitch,zoom});
    message(label+(state.selected==='earth'?' · 明暗随观测时间变化':''));
  };
  $('#help').onclick = help;
  $('#share-view').onclick = shareView;
  $('#close-dialog').onclick = () => $('#details').close();
  $('#details').addEventListener('click', (e) => {
    if (
      e.target === $('#details') &&
      !(
        e.offsetX >= 0 &&
        e.offsetX < $('#details').clientWidth &&
        e.offsetY >= 0 &&
        e.offsetY < $('#details').clientHeight
      )
    )
      $('#details').close();
  });
  $('.main-nav').onclick = (e) => {
    const btn = e.target.closest('[data-mode]');
    if (btn) changeMode(btn.dataset.mode);
  };
  $('.brand').onclick = (e) => {
    e.preventDefault();
    changeMode('overview');
  };
  $('#body-list').onclick = (e) => {
    const button = e.target.closest('[data-body]');
    if (button) selectBody(button.dataset.body);
  };
  // Native click covers touch and keyboard. Rebuilding the list on pointerup also
  // delivered a synthetic click to the new row underneath the same finger.
  $('#body-search').oninput = catalog;
  $('#body-search').onkeydown = (e) => {
    if (e.key === 'Enter') $('#body-list button')?.click();
  };
  document.addEventListener('keydown', (e) => {
    if (
      e.key === '/' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) &&
      !$('#details').open
    ) {
      e.preventDefault();
      if (!['overview', 'focus'].includes(state.mode)) changeMode('overview');
      nav.immersive(false);nav.showPanel('catalog',true);$('#body-search').focus();
    }
    if (e.key === 'Escape') {
      $('#layers').hidden = true;
      $('#layer-menu').setAttribute('aria-expanded', 'false');
    }
  });
  $('#epoch').min = iso(limits.start);
  $('#epoch').max = iso(limits.end);
  $('#epoch').oninput = (e) => {
    const ms = Date.parse(e.target.value + 'Z');
    if (Number.isFinite(ms) && ms >= limits.start && ms <= limits.end) {
      pause();
      setEpoch(ms);
    }
  };
  $('#epoch').onchange = (e) => {
    if (!e.target.value || !e.target.validity.valid) {
      message('支持 2026-01-01 至 2028-01-01（TDB）');
      setEpoch(state.epoch);
    }
  };
  $('#timeline').max = (limits.end - limits.start) / 60000;
  $('#timeline').oninput = (e) => {
    pause();
    setEpoch(limits.start + Number(e.target.value) * 60000);
  };
  $('#play').onclick = togglePlay;
  $('#day-back').onclick = () => {
    pause();
    setEpoch(state.epoch - day);
  };
  $('#day-next').onclick = () => {
    pause();
    setEpoch(state.epoch + day);
  };
  $$('[data-scale]').forEach((b) => (b.onclick = () => {
    changeScale(b.dataset.scale);
    if(scene.getCamera().zoom<.72)scene.flyTo({zoom:1});
  }));
  const stepBody = (delta) => selectBody(ids[(ids.indexOf(state.selected)+delta+ids.length)%ids.length]);
  $('#body-prev').onclick = () => stepBody(-1);
  $('#body-next').onclick = () => stepBody(1);
  $('#quality').setAttribute('aria-pressed', String(state.quality === 'hd'));
  $('#quality').onclick = () => {
    state.quality = state.quality === 'hd' ? 'auto' : 'hd';
    const enabled = state.quality === 'hd';
    try { localStorage.setItem(qualityKey, state.quality); } catch {}
    $('#quality').setAttribute('aria-pressed', String(enabled));
    message(enabled ? '高清模式已开启' : '已按视窗大小自动调整画质');
    syncScene();
  };
  $('#save-sky').onclick = async () => {
    const button = $('#save-sky');
    const filename = 'orbital-' + state.selected + '-' + iso(state.epoch).replace(':','') + '-TDB.png';
    const isBlackHole=state.selected===blackHole.id;
    button.disabled = true;
    if(isBlackHole) message('正在逐像素生成高清黑洞图像…');
    let lastProgress=-10;
    try {
      const picture = await scene?.snapshot(isBlackHole ? (progress) => {
        const percent=Math.floor(progress*100);
        if(percent-lastProgress>=10 || percent===100) {
          lastProgress=percent;
          message(percent===100?'正在编码 PNG…':'正在绘制黑洞 · '+percent+'%');
        }
      } : undefined);
      if (!picture?.blob) throw new Error('No rendered image');
      const url = URL.createObjectURL(picture.blob);
      const anchor = document.createElement('a');
      anchor.href = url;anchor.download = filename;
      document.body.append(anchor);anchor.click();anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      message('已生成星图 PNG · ' + picture.width + ' × ' + picture.height);
    } catch {
      message('无法保存星图，请等画面加载后重试');
    } finally {
      button.disabled = false;
    }
  };
  $('#earth-map-open').onclick=()=>void enterEarthMap();
  $('#earth-map-fullscreen').onclick=()=>$('#fullscreen').click();
  $('#earth-location').onchange=(e)=>{
    const loc=earthPlaces[e.target.value];
    if(!loc||!scene||state.mode!=='focus'||state.selected!=='earth')return;
    const [lon,lat]=loc;
    nav.pause();
    state.spin=false;$('#spin-toggle').setAttribute('aria-pressed','false');syncScene();
    sharedCamera=true; // do not reset a chosen landmark when the ephemeris finishes loading
    if(earthMap||earthMapOpening)leaveEarthMap();
    scene.flyTo({yaw:(lon+90)*Math.PI/180,pitch:lat*Math.PI/180,zoom:Math.max(2.8,scene.getCamera().zoom)});
    e.target.value='';
  };
  $('#planet-close-up').onclick=()=>{
    const camera=bodyById[state.selected]?.texture?.detail?.camera;
    if(!camera || state.mode!=='focus')return;
    nav.pause();
    state.spin=false;$('#spin-toggle').setAttribute('aria-pressed','false');
    sharedCamera=true;
    state.standardLight=true;
    $('#light-toggle').setAttribute('aria-pressed','true');
    syncScene();
    scene.flyTo(camera);
  };
  $('#ton-observer').onchange=(e)=>{
    state.tonEarth=e.target.value==='earth';
    syncScene();
  };
  $('#ton-exposure').oninput=(e)=>{
    setTonExposure(Number(e.target.value));
    syncScene();
  };
  $('#ton-angle').onchange=(e)=>{
    if(!e.target.value || state.mode!=='focus' || state.selected!==blackHole.id)return;
    const inclination=Number(e.target.value);
    nav.pause();
    scene.flyTo({pitch:(90-inclination)*Math.PI/180});
    sharedCamera=true;
    e.target.value='';
  };
  $('#back-overview').onclick = () => changeMode('overview');
  $('#zoom-in').onclick = () => scene?.zoom(1.28);
  $('#zoom-out').onclick = () => scene?.zoom(1 / 1.28);
  $('#reset-view').onclick = () => {nav.pause();scene?.reset();};
  $$('[data-pole]').forEach((b) => (b.onclick = () => {nav.pause();scene?.pole(b.dataset.pole);}));
  for (const [id, key] of [
    ['#grid-toggle', 'grid'],
    ['#light-toggle', 'standardLight'],
    ['#atmosphere-toggle','showAtmosphere'],
    ['#spin-toggle','spin'],
    ['#disk-toggle','disk'],
    ['#night-toggle','night'],
    ['#solar-activity','activity'],
  ])
    $(id).onclick = () => {
      state[key] = !state[key];
      if(key==='disk'){
        $('#ton-display').classList.toggle('disk-hidden',!state.disk);
        $('#ton-display small').textContent=state.disk?'无自旋薄盘模型。可隐藏吸积盘，只看背景光线的偏折。':'已隐藏发光盘。星空作远方光源示意，偏折角按无自旋模型计算。';
      }
      $(id).setAttribute('aria-pressed', state[key]);
      syncScene();
    };
  $('#layer-menu').onclick = () => {
    $('#layers').hidden = !$('#layers').hidden;
    $('#layer-menu').setAttribute('aria-expanded', !$('#layers').hidden);
  };
  $('#orbits').onchange = (e) => {
    state.showOrbits = e.target.checked;
    syncScene();
  };
  $('#labels').onchange = (e) => {
    state.showLabels = e.target.checked;
    syncScene();
  };
  $('#belts').onchange=e=>{state.belts=e.target.checked;syncScene();};
  const viewport = $('#viewport'), fullscreen = $('#fullscreen');
  const updateFullscreen = () => {
    const expanded = document.fullscreenElement === viewport || viewport.classList.contains('expanded');
    const label = expanded ? '退出展开视窗' : '展开视窗';
    fullscreen.setAttribute('aria-pressed', String(expanded));
    fullscreen.setAttribute('aria-label', label);
    fullscreen.title = label;
    $('#earth-map-fullscreen').setAttribute('aria-pressed',String(expanded));
    $('#earth-map-fullscreen').setAttribute('aria-label',expanded?'退出地图全屏':'全屏查看地图');
    document.documentElement.classList.toggle('scene-expanded', viewport.classList.contains('expanded'));
  };
  const setExpanded = (expanded) => {
    viewport.classList.toggle('expanded', expanded);
    updateFullscreen();
  };
  fullscreen.onclick = async () => {
    if (viewport.classList.contains('expanded')) { setExpanded(false); return; }
    if (document.fullscreenElement === viewport) { await document.exitFullscreen?.(); return; }
    try {
      if (viewport.requestFullscreen) await viewport.requestFullscreen();
      else setExpanded(true);
    } catch {
      setExpanded(true);
    }
  };
  document.addEventListener('fullscreenchange', updateFullscreen);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && viewport.classList.contains('expanded') && !$('dialog[open]')) {
      setExpanded(false);
      fullscreen.focus({preventScroll:true});
    }
  });
  window.addEventListener('popstate', route);
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
}
wire();
scene=createSpace($('#scene'),{
  onSelect:selectBody,
  onOverview:far=>{
    const label=far?'外缘 · 分布示意':'轨道视图';
    if($('#view-name').textContent===label && (!far||!$('[data-scale="observation"]').classList.contains('on')))return;
    $('#view-name').textContent=label;
    $('#far-view').setAttribute('aria-pressed',String(far));
    const regular=$('[data-scale="observation"]');
    const active=!far&&state.scale==='observation';
    regular.classList.toggle('on',active);
    regular.setAttribute('aria-pressed',String(active));
  },
  onManual:()=>nav.pause(),
  onViewChange:({zoom})=>{if(zoom>=MAP_TRIGGER)void enterEarthMap();},
  onRenderInfo:({zoom,textureWidth,textureTarget,texturePending,detailLoaded,earthCenter,blackHoleFrame,width,height})=>{
    if(state.mode!=='focus') return;
    const id=state.selected, layer=zoomLayer(id,zoom);
    const procedural=modeled(id);
    const badge=$('#zoom-layer-status');
    const caption=id===blackHole.id&&!state.disk?'背景光偏折 · 临界阴影':moons[id]?moons[id].type:layered(id)&&!state.showAtmosphere?(id==='sun'?'光球 · 大气层已隐藏':'海陆地表 · 云层已隐藏'):layer.title;
    if(badge.textContent!==caption) badge.textContent=caption;
    const label=$('#frame-label');
    const reliefText=textureWidth?'地形 '+textureWidth.toLocaleString('zh-CN')+' 格':'三维模型';
    let value=earthCenter?reliefText:blackHoleFrame?'光线追踪 · '+blackHoleFrame.columns+' × '+blackHoleFrame.rows:procedural?'三维模型':textureWidth?(layer.layer==='surface'?'地表 ':'贴图 ')+textureWidth.toLocaleString('zh-CN')+' px'+(texturePending?' · 加载中':''):'贴图准备中';
    if(detailLoaded && zoom>=2.8) {
      const {yaw,pitch}=scene.getCamera();
      const lon=((.25+yaw/(2*Math.PI))%1+1)%1, lat=.5-pitch/Math.PI;
      const detail=bodyById[id].texture.detail;
      const [left,top,right,bottom]=detail.bounds;
      if(lon>=left && lon<right && lat>=top && lat<bottom) value=detail.frameLabel;
    }
    if(state.system)value='JPL · 轨道压缩，星体放大';
    if(label.textContent!==value) label.textContent=value;
    label.title='画布 '+width+' × '+height+' px'+(textureTarget?' · 目标贴图宽度 '+textureTarget+' px':'');
    if(earthCenter) {
      const {lon,lat,elevation,level,colorWidth,colorPending}=earthCenter;
      const angle=(x,positive,negative)=>Math.abs(x).toFixed(2)+'°'+(Math.abs(x)<.005?'':x>0?positive:negative);
      const resolution=textureWidth?'NOAA ETOPO 2022 · '+textureWidth.toLocaleString('zh-CN')+' × '+(textureWidth/2).toLocaleString('zh-CN')+
        ' 格'+(level?' · '+({base:12,medium:6,detail:3}[level]??'')+' 角分':'')+(texturePending?' · 更高分辨率载入中':''):
        texturePending?'正在载入 NOAA 高程…':'暂未加载高程，保留三维海岸线';
      const digits=textureWidth>=7200?10:50;
      const metres=elevation===null?'—':(Math.round(elevation/digits)*digits).toLocaleString('zh-CN')+' m';
      const colors=colorWidth?'VIIRS 陆地底色 · '+colorWidth.toLocaleString('zh-CN')+' px'+(colorPending?' · 清晰版载入中':''):colorPending?'正在载入 VIIRS 影像…':'地表颜色 · 示意着色';
      for(const [selector,next] of [['#earth-resolution',resolution],['#earth-color',colors],['#earth-coordinates','中心 · '+angle(lat,'N','S')+' / '+angle(lon,'E','W')],['#earth-elevation','高程 · '+metres]]) {
        const el=$(selector);if(el.textContent!==next)el.textContent=next;
      }
    }
    if(blackHoleFrame) {
      const tilt=90-Math.abs(scene.getCamera().pitch)*180/Math.PI;
      const orientation='盘轴倾角 · '+Math.max(0,tilt).toFixed(1)+'°';
      const inclination=$('#ton-inclination');
      if(inclination.textContent!==orientation)inclination.textContent=orientation;
      const y=blackHoleFrame.peakY, exponent=y>0?Math.floor(Math.log10(y)):0;
      const value=y>0?(y/10**exponent).toFixed(1)+' × 10'+String(exponent).replace(/[0-9]/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[d])+' cd/m²':'0 cd/m²';
      const text=blackHoleFrame.preview?'交互预览 · 静止后计算峰值亮度':'画面峰值亮度（模型） '+value;
      const metric=$('#ton-luminance');
      if(metric.textContent!==text)metric.textContent=text;
    }
    const foot=$('#footer-note');
    const note=state.system?'卫星位置来自 JPL Horizons · 天体和轨道分别缩放':moons[id]?'卫星近观 · NASA 底图，表面朝向为示意':id===blackHole.id?'TON 618 · 广义相对论薄盘与可见光模拟':id==='sun'?'太阳 · 活动区、日珥与日冕为示意结构':id==='earth'?'地球 · NOAA 高程与 VIIRS 底色 · NASA 2016 夜灯 · 云层为示意':id==='jupiter'?'木星 · 朱诺号 JunoCam · 2017-10-24':id==='saturn'?'土星 · 卡西尼号 ISS 云图与星环':'三维模型 · 历史底图和示意照明';
    if(foot.textContent!==note)foot.textContent=note;
  }
});
catalog();
profile();
changeScale(state.scale);
setEpoch(initialEpoch);
route();
try {
  eph = await loadEphemeris();
  setEpoch(state.epoch);
  if (state.mode === 'focus' && !sharedCamera) scene.reset();
  $('#scene-message').hidden = true;
  $('#system-status').textContent = '星历已就绪';
  if (state.mode === 'accuracy') buildAccuracy();
} catch (err) {
  $('#system-status').textContent = '星历载入失败';
  $('#scene-message').textContent = '星历载入失败。请刷新页面，或使用本地启动器打开。';
  console.error(err);
}
