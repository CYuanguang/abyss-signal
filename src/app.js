import { blackHole } from '../data/black-hole.js';
import { bodies, bodyById as solarBodies, metrics, sources } from '../data/bodies.js';
import { loadEphemeris, stateAt, auKm, limits } from '../data/ephemeris.js';
import { createSpace } from './space.js';
import { icon, fillIcons } from './icons.js';
import { viewFragment, readViewFragment } from './view-link.js';
import { zoomLayer, ZOOM_DETAIL_AT } from './zoom-layer.js';
const observable = [...bodies, blackHole];
const bodyById = {...solarBodies, [blackHole.id]:blackHole};
const layered = id => id==='sun' || id==='earth';
const modeled = id => layered(id) || id===blackHole.id;
let previewScene, previewHost;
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
  showAtmosphere: true,
  spin: false,
  showLabels: true,
  showOrbits: true,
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
  url.hash = viewFragment({ ...state, camera: state.mode === 'focus' ? scene?.getCamera() : undefined });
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

const modelInfo={
  earth:{summary:'山脊、谷地和海底深度取自 NOAA ETOPO 2022。高清地形的采样间距为 3 角分，赤道附近约 5.6 km。海岸与内陆湖岸取自 Natural Earth 1∶1000 万矢量。地表按生态区与高度着色，独立云层为示意。',
    links:[['https://www.ncei.noaa.gov/products/etopo-global-relief-model','NOAA ETOPO 2022'],['https://www.naturalearthdata.com/downloads/10m-physical-vectors/','Natural Earth 陆地与湖泊'],['./data/earth-biomes.md','生态区着色资料'],['./data/earth-relief/README.md','地形数据分辨率与校验'],['./data/earth-land.md','海岸线来源与处理'],['https://epic.gsfc.nasa.gov/','EPIC 观测资料'],[sources.physical,'JPL 物理参数']]},
  sun:{summary:'光球的米粒组织、黑子、临边昏暗，以及光球外的色球、日珥与日冕，按球面坐标生成。色彩和结构尺度经过增强，活动区位置仅作示意。',
    links:[['https://science.nasa.gov/sun/facts/','NASA 太阳结构'],['https://sdo.gsfc.nasa.gov/data/','SDO 观测资料'],[sources.sun,'太阳参数']]},
};
function showSource() {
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
      '</p>' +
      (b.ring ? '<p>' + b.ring.note + ' ' + link(b.ring.source, '环纹理来源') + '</p>' : '') +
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
    '<p>拖动星图旋转，滚动或双指捏合缩放。点选天体进入近观。使用北极、南极和经纬网定位地貌，或开启标准光照比较纹理。</p><p>键盘可通过 Tab 选择控件，用 Enter 激活。按 / 搜索天体，聚焦时间滑块后用方向键微调，Home 与 End 跳至两端。</p><p>滚轮、双指或加减按钮可连续缩放，并自动切换可用图层。太阳、地球和 TON 618 可从任意方向环绕。用「大气层」查看或隐藏日冕及日珥，或地球的云与大气辉光。日期旁的链接按钮可保存取景和时间。</p><h3>坐标与比例</h3><p>本地日期输入按 TDB（日历形式的质心动力学时）解读。真实比例对距离和半径使用同一线性尺度，小行星盘可能小于一个屏幕像素。观测视图压缩轨道间距并放大天体。星图曲线为所选时刻的密切轨道。</p><h3>影像与数据来源</h3><p>点开天体档案右上角的资料按钮，可查看底图类型、像素数、波段、覆盖范围与署名。天体位置按所选时刻计算，表面纹理呈现各来源记录的形貌。背景星点仅用于辨认镜头运动。</p><p>' +
      link('https://ssd.jpl.nasa.gov/horizons/', 'NASA/JPL Horizons') +
      ' · ' +
      link(sources.physical, 'JPL 行星物理参数') +
      ' · ' +
      link(sources.scope, 'Solar System Scope') +
      '</p>' + atlasIndex(),
  );
}
function iconFor(b) {
  return modeled(b.id) ? '<span class="body-glyph glyph-'+b.id+'" aria-hidden="true"></span>' : '<img src="'+b.thumbnail+'" alt="">';
}
function catalog() {
  const query=$('#body-search').value.trim().toLowerCase();
  const filtered=observable.filter(b=>[b.name,b.en,b.id,b.type,...(b.aliases||[])].join(' ').toLowerCase().includes(query));
  $('#body-count').textContent=String(filtered.length).padStart(2,'0');
  $('#body-list').innerHTML=filtered.map(b=>{
    const active=b.id===state.selected;
    return '<button class="body-row '+(active?'chosen ':'')+(b===blackHole?'body-row-deep':'')+'" data-body="'+b.id+'" aria-label="观测'+b.name+'" aria-pressed="'+active+'">'+iconFor(b)+'<span class="names"><strong>'+b.name+'</strong><small>'+(b===blackHole?'超大质量黑洞':b.en)+'</small></span><span class="ordinal">'+bodyIndex(b.id)+'</span></button>';
  }).join('') || '<p class="no-match">无匹配天体</p>';
}
function mountPreview(b) {
  if(!modeled(b.id)) return;
  const slot=$('.profile-hero');
  if (!previewHost) {
    previewHost=document.createElement('div');
    previewHost.className='profile-model';
  }
  slot.append(previewHost);
  if(!previewScene) previewScene=createSpace(previewHost,{preview:true});
  previewScene.update({mode:'focus',selected:b.id,timeMs:state.epoch,standardLight:true,showAtmosphere:state.showAtmosphere,spin:false});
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
    '</button></div><div class="profile-hero">'+(modeled(b.id)?'':'<img src="'+b.thumbnail+'" alt="'+b.name+'球面投影">')+'</div><div class="profile-body"><div class="profile-index">' +
    (b===blackHole?'DEEP SKY':b.id==='sun'?'STAR':'PLANET') +
    ' / ' +
    bodyIndex(b.id) +
    '</div><div class="profile-title"><h3>' +
    b.name +
    '</h3><span>' +
    b.en +
    '</span></div><span class="type-pill">' +
    b.type +
    '</span><dl class="profile-facts">' +
    (b===blackHole ? b.facts.slice(0,4).map(f=>fact(f.label,f.value,f.unit)).join('') : fact('平均直径', fmt(b.diameterKm, 6), 'km') +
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
    (state.mode === 'focus' ? (modeled(b.id)?'模型与来源':'影像与来源') : '近距离观测') +
    '</button><button id="add-compare" class="outline-button">' +
    icon('compare') +
    '比较天体</button></div></div>';
  mountPreview(b);
  $('#body-source').onclick = showSource;
  $('#inspect').onclick = () => (state.mode === 'focus' ? showSource() : selectBody(b.id));
  $('#add-compare').onclick = () => {
    if (!state.compare.includes(b.id)) {
      if (state.compare.length === 4) state.compare.pop();
      state.compare.push(b.id);
    }
    changeMode('compare');
  };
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
  };
  $('#footer-note').textContent =
    notes[state.mode] ||
    (state.scale === 'true'
      ? '真实比例 · 天体半径与日心距离采用相同线性尺度'
      : '观测视图 · 轨道距离压缩，天体尺寸放大');
  $('footer > span:first-child').hidden = state.mode==='evolution' || state.mode==='focus' && state.selected===blackHole.id;
}
function selectBody(id) {
  if (!ids.includes(id)) return;
  state.selected = id;
  changeMode('focus');
}
function changeMode(mode, writeHash = true) {
  if (!['overview', 'focus', 'compare', 'accuracy', 'evolution'].includes(mode)) return;
  if (!['focus', 'overview'].includes(mode) || mode==='focus' && state.selected===blackHole.id) pause();
  if (mode !== 'evolution') evolutionModule?.stopEvolution();

  state.mode = mode;
  if (writeHash) {
    const hash = '#' + (mode === 'focus' ? 'body/' + state.selected : mode);
    if (location.hash !== hash) history.pushState(null, '', hash);
  }
  const isScene = mode === 'overview' || mode === 'focus';
  $('#explorer').hidden = !isScene;
  $('#compare-pane').hidden = mode !== 'compare';
  $('#accuracy-pane').hidden = mode !== 'accuracy';
  $('#evolution-pane').hidden = mode !== 'evolution';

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
  }[mode];
  $('#eyebrow').textContent = {
    overview: 'SOLAR SYSTEM EXPLORER',
    focus: state.selected===blackHole.id?'DEEP SKY OBSERVATION':'PLANETARY OBSERVATION',
    compare: 'PLANETARY COMPARISON',
    accuracy: 'EPHEMERIS VALIDATION',
    evolution: 'STELLAR EVOLUTION',
  }[mode];
  $('#view-name').textContent =
    mode === 'focus' ? bodyById[state.selected].name + ' 近观' : '轨道视图';
  $('#frame-label').innerHTML = mode === 'focus'
    ? (modeled(state.selected)?'三维模型':'正在准备贴图')
    : '日心黄道坐标系 <b>J2000.0</b>';
  $('#frame-label').removeAttribute('title');
  $('#observation-actions').hidden = mode !== 'focus';
  $('#back-overview').hidden = mode !== 'focus';
  $('#focus-controls').hidden = mode !== 'focus';
  const black=state.selected===blackHole.id;
  $('#atmosphere-toggle').hidden=!layered(state.selected);
  $('#spin-toggle').hidden=!modeled(state.selected);
  $('#light-toggle').hidden=state.selected==='sun';
  $('#light-toggle').textContent=black?'均匀发射':'标准光照';
  $('#grid-toggle').textContent=black?'盘面网格':'经纬网';
  for(const button of $$('[data-pole]')) button.textContent=(button.dataset.pole==='north'?'北':'南')+(black?'盘极':'极');
  $('.timeline').hidden=mode==='focus' && black;
  $('#zoom-layer-status').hidden = mode !== 'focus';
  $('#scale-controls').hidden = mode === 'focus';
  $('#layer-menu').hidden = mode === 'focus';
  $('#layers').hidden = true;
  $('#layer-menu').setAttribute('aria-expanded', 'false');
  if (isScene) {
    catalog();
    profile();
  }
  if (mode === 'compare') buildCompare();
  if (mode === 'accuracy') buildAccuracy();
  if (mode === 'evolution') void renderEvolution();

  updateFooter();
  syncScene();
}
function route() {
  const { mode, selected, epoch, scale, compare, compareScale, linked, camera, grid, standardLight, venusLayer, showAtmosphere } =
    readViewFragment(location.hash.slice(1), ids, limits);
  if (selected !== undefined) state.selected = selected;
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
              ? '<td>—<small>不适用</small></td>'
              : '<td>' +
                  fmt(v, b===blackHole?3:m.key === 'tilt' ? 3 : 6) +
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
  $('#comparison-data').innerHTML =
    '<table><thead><tr><th scope="col">参数</th>' +
    selected
      .map((b) => '<th scope="col">' + b.name + ' <span class="muted">' + b.en + '</span></th>')
      .join('') +
    '</tr></thead><tbody>' +
    rows +
    '<tr><th scope="row">温度</th>' +
    selected
      .map(
        (b) =>
          '<td>' +
          (b===blackHole?'—<small>无固体表面</small></td>':b.temperature.value +
          ' ' +
          b.temperature.unit +
          '<small>' +
          b.temperature.basis +
          '</small></td>'),
      )
      .join('') +
    '</tr></tbody></table>';
  $('#comparison-notes').innerHTML =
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
  // A tap after a pinch or kinetic scroll can end without a synthesized click.
  // Track the contact separately from a horizontal swipe through the catalog.
  let catalogTouch;
  const list = $('#body-list');
  list.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch')
      catalogTouch = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        button: e.target.closest('[data-body]'),
      };
  });
  list.addEventListener('pointercancel', () => {
    catalogTouch = null;
  });
  list.addEventListener('pointerup', (e) => {
    const contact = catalogTouch;
    catalogTouch = null;
    if (
      contact?.button &&
      e.pointerId === contact.id &&
      Math.hypot(e.clientX - contact.x, e.clientY - contact.y) < 7
    ) {
      selectBody(contact.button.dataset.body);
    }
  });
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
      $('#body-search').focus();
    }
    if (e.key === 'Escape') {
      $('#layers').hidden = true;
      $('#layer-menu').setAttribute('aria-expanded', 'false');
      $('#viewport').classList.remove('expanded');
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
  $$('[data-scale]').forEach((b) => (b.onclick = () => changeScale(b.dataset.scale)));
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
    button.disabled = true;
    try {
      const picture = await scene?.snapshot();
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
  $('#back-overview').onclick = () => changeMode('overview');
  $('#zoom-in').onclick = () => scene?.zoom(1.28);
  $('#zoom-out').onclick = () => scene?.zoom(1 / 1.28);
  $('#reset-view').onclick = () => scene?.reset();
  $$('[data-pole]').forEach((b) => (b.onclick = () => scene?.pole(b.dataset.pole)));
  for (const [id, key] of [
    ['#grid-toggle', 'grid'],
    ['#light-toggle', 'standardLight'],
    ['#atmosphere-toggle','showAtmosphere'],
    ['#spin-toggle','spin'],
  ])
    $(id).onclick = () => {
      state[key] = !state[key];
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
  const viewport = $('#viewport');
  $('#fullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (viewport.requestFullscreen) await viewport.requestFullscreen();
      else viewport.classList.toggle('expanded');
    } catch {
      viewport.classList.toggle('expanded');
    }
  };
  window.addEventListener('popstate', route);
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
}
wire();
scene=createSpace($('#scene'),{
  onSelect:selectBody,
  onRenderInfo:({zoom,earthReliefWidth,earthHdCoast,textureWidth,textureTarget,texturePending,width,height})=>{
    if(state.mode!=='focus') return;
    const id=state.selected, layer=zoomLayer(id,zoom);
    const procedural=modeled(id);
    const badge=$('#zoom-layer-status');
    const caption=layered(id)&&!state.showAtmosphere?(id==='sun'?'光球 · 大气层已隐藏':'海陆地表 · 云层已隐藏'):layer.title;
    if(badge.textContent!==caption) badge.textContent=caption;
    const label=$('#frame-label');
    const value=id==='earth'&&earthReliefWidth?'三维地形 '+(21600/earthReliefWidth).toFixed(0)+'′':procedural?'三维模型':textureWidth?(layer.layer==='surface'?'地表 ':'贴图 ')+textureWidth.toLocaleString('zh-CN')+' px'+(texturePending?' · 加载中':''):'贴图准备中';
    if(label.textContent!==value) label.textContent=value;
    const earthDetail=id==='earth'&&earthReliefWidth
      ? '高程网格 '+earthReliefWidth+' × '+(earthReliefWidth/2)+' · '+(earthHdCoast?'精细湖岸与海岸':'概览岸线')+' · ' : '';
    label.title=earthDetail+'画布 '+width+' × '+height+' px'+(textureTarget?' · 目标贴图宽度 '+textureTarget+' px':'');
    const foot=$('#footer-note');
    const note=id===blackHole.id?'TON 618 · 无自旋黑洞薄盘模型 · 颜色表示相对亮度':id==='sun'?'太阳 · 活动区、日珥与日冕为示意结构':id==='earth'?'地球 · ETOPO 2022 地形 · 云系为示意':'三维模型 · 历史底图和示意照明';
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
