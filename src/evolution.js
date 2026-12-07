import { solarStages } from '../data/solar-evolution.js';
import { sampleEvolution, stageStops, trackMethod } from '../data/stellar-track.js';
import { structureLayers, solarRadiusM, radialProfile } from '../data/solar-interior.js';
import { createStellarDiagram } from './stellar-diagram.js';
import { auMeters, fieldUnits, fieldLength, fieldInput, fitFieldWidth, angularArcsec, minimumField, scaledField } from './observation-scale.js';
import { createRadialView, lengthLabel } from './radial-view.js';
import { phaseTextureKind,textureStyles } from './material-texture.js';
import { createMaterialView, materialFacts, isotopes, materialSources } from './material-view.js';
import { buildProfileProbe } from './profile-probe.js';
import { icon } from './icons.js';
import { solarGuide, solarReferences, solarTimelinePrelude } from '../data/solar-evolution-guide.js';
import { mountSolarStory } from './solar-story.js';
import { mountSolarAnalytics } from './solar-evolution-analytics.js';
import { solarRanges, seekSolarAge, solarMetrics, stellarCSV, earlySolarSample, downloadSolar } from './solar-lab-tools.js';

const stageNames = [
  '今日太阳',
  '核心氢耗尽',
  '红巨星',
  '核心氦燃烧',
  '渐近巨星',
  '包层抛射',
  '热白矮星',
  '冷白矮星',
  '理论黑矮星',
];
const compositionTypes = [
  ['h', '氢-1', '#ffcb80'],
  ['he', '氦-4', '#f39682'],
  ['c', '碳-12', '#75d6bc'],
  ['o', '氧-16', '#aea6f2'],
];
const supportMechanisms = [
  '向内的引力与向外的压强梯度近似平衡。核心以热气体压强为主，氢聚变补充从表面流失的能量。',
  '中心氢耗尽，氦核在自引力下收缩并升温；氢燃烧转移到核外壳层，外包层膨胀。',
  '致密氦核内的电子简并压逐渐重要。核外氢壳层提供主要光度；到红巨星支顶端，核心点燃氦。',
  '氦点燃后核心膨胀，简并程度降低。核心依靠热压自调节，氦燃烧生成碳和氧。',
  '碳氧核依靠电子简并压支撑。外围的氢、氦燃烧壳层轮流供能，热脉冲伴随包层损失。',
  '碳氧核的电子简并压抵抗引力。恒星风剥离外层；外流气体的速度与核心的支撑压力是不同物理量。',
  '核心聚变已结束，电子简并压支撑碳氧遗骸。高温白矮星通过光子与中微子损失能量。',
  '离子冷却并在致密区逐步结晶。结晶潜热与成分重新分布可以延缓冷却，自引力仍由电子简并压支撑。',
  '在孤立遗骸长期稳定的假设下，电子简并压在极低温下仍然存在。黑矮星是理论推演，尚无观测样本。',
];
let view, diagram, radial, material, referenceProbe, analytics, earlyData, solarStory;
let pinned={name:'今日模型',sample:sampleEvolution(0)}, playbackRate=1;
let lastRouteHash,lastGuide;
let scaledWhole = true, fixedField = false;
let cutStage = null, showElectrons = true, matterDisplay='texture';
let progress = 0,
  widthLog = null,
  selectedSpecies = 'auto',
  selectedRadius = null,
  anchor = 'whole';
let sample = sampleEvolution(0),
  playing = false,
  playbackFrame = 0,
  lastPaint = 0,
  startTime = 0,
  startPosition = 0;
const playbackMillis = 95000;
const guideLabels={evidence:'证据等级',structure:'内部结构',mechanism:'供能与演化机制',observable:'表面与观测特征',earth:'太阳系与地球',uncertainty:'模型局限与不确定性'};
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const at = (q) => view.querySelector(q);
const num = (n, nSig = 4) =>
  new Intl.NumberFormat('zh-CN', { maximumSignificantDigits: nSig }).format(n);
const value = (n, unit = '', digits = 4) => {
  if (!Number.isFinite(n)) return '—';
  const raw =
    n !== 0 && (Math.abs(n) >= 1e7 || Math.abs(n) < 0.001)
      ? n.toExponential(digits - 1).replace('e+', 'e')
      : num(n, digits);
  return raw + (unit ? ' ' + unit : '');
};
function field(name, id) {
  return '<div><span>' + name + '</span><strong id="' + id + '">—</strong></div>';
}
function markup() {
  return `<section class="panel solar-lab-intro">
    <div><span class="mini-label">SOLAR LIFECYCLE LAB</span><h2>太阳演化实验室</h2>
      <p>从原太阳、主序聚变到白矮星冷却，沿同一套参数读数查看结构、尺度和演化轨迹。</p></div>
    <div class="solar-intro-side"><div class="solar-evidence-key"><span>当代基准</span><span>演化模型</span><span>理论推演</span></div>
    <nav class="solar-secondary-actions solar-lab-jumps" aria-label="实验室章节">
      <button class="small-button" data-evo-jump="evo-early-panel">形成与前主序</button><button class="small-button" data-evo-jump="solar-analytics">轨迹图</button><button class="small-button" data-evo-jump="evo-guide-panel">科学档案</button><button class="small-button" data-evo-jump="evo-compare-panel">对照与导出</button>
    </nav></div>
  </section>
    <section class="panel solar-lab-section solar-story" id="solar-story" aria-label="太阳演化八个里程碑"></section>
    <section class="panel evo-timeline research-timeline"><div class="evo-timeline-head"><div><h2>演化时间轴</h2><span>连续插值 · 非等时刻度</span></div><div class="evo-play-controls"><button id="evo-prev" aria-label="上一阶段">${icon('skipBack')}</button><button id="evo-play" aria-pressed="false">${icon('play')} 播放</button><button id="evo-next" aria-label="下一阶段">${icon('skipNext')}</button><label class="evo-rate"><span class="mini-label">速度</span><select id="evo-rate" aria-label="播放速度"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label></div></div>
    <input id="evo-range" type="range" min="0" max="1" step="any" value="0" aria-label="连续演化时间轴">
    <div class="stage-tabs">${stageNames.map((n, i) => '<button data-stage="' + i + '">' + n + '</button>').join('')}</div>
    <form id="evo-clock" class="evo-clock">
      <label>年龄基准 <select id="evo-clock-branch" aria-label="年龄基准"><option value="mist">模型星龄</option><option value="bedard">白矮星冷却年龄</option></select></label>
      <label for="evo-clock-value">十亿年</label><input id="evo-clock-value" type="number" min="0" step="any" required inputmode="decimal" placeholder="4.57" aria-label="输入年龄（十亿年）">
      <button type="submit" class="small-button">定位年龄</button><button type="button" class="small-button" id="evo-today">回到今日</button>
      <span id="evo-clock-note" role="status"></span>
    </form></section>
    <div class="evo-layout"><section class="panel evo-visual" id="evo-visual-panel"><div class="panel-head"><h2>${icon('scan')}<span id="lens-title" tabindex="-1">恒星结构剖面</span></h2><div class="solar-lens-actions"><span class="mini-label" id="lens-id">STELLAR SECTION</span><label id="matter-render-control" hidden><span class="visually-hidden">体元显示方式</span><select id="matter-render" aria-label="体元显示方式"><option value="texture">推测纹路</option><option value="particles">离子与晶格</option></select></label><button type="button" class="small-button" id="evo-png" title="按当前剖面重新绘制高清图">高清 PNG</button></div></div>
    <div id="atlas-lens"><div id="star-art"></div><div id="radial-art" hidden></div><div id="material-art" hidden></div></div>
    <div id="cut-legend" class="cut-legend" aria-label="切面分层">
      <div class="cut-legend-head"><strong>从核心到表面</strong><span>选一层查看读数 · 层界为示意</span></div>
      <div id="cut-buttons"></div>
      <p id="cut-reading" hidden role="status"></p>
    </div>
    <div class="lens-controls"><div class="lens-top"><h3>观测尺度</h3><output id="field-width"></output></div>
    <div class="lens-slider"><button id="lens-out" title="缩小视图" aria-label="缩小视图">${icon('minus')}</button><input id="lens-range" type="range" min="0" max="1" step="any" value="0" aria-label="从恒星到原子核的对数缩放"><button id="lens-in" title="放大视图" aria-label="放大视图">${icon('plus')}</button></div>
    <div class="lens-presets">${[
      ['whole', '全星'],
      ['core', '核心剖面'],
      ['bulk', '物质体元'],
      ['ions', '离子间距'],
      ['nucleus', '原子核'],
    ]
      .map(([id, n]) => '<button data-lens="' + id + '">' + n + '</button>')
      .join('')}</div>
    <p id="lens-caption"></p>
    <section id="matter-inspection" class="matter-inspection" aria-label="物质体元形态和颜色" hidden>
      <div class="matter-inspection-head"><strong>物质形态与颜色</strong><label><input type="checkbox" id="matter-electrons" checked> 显示电子背景</label></div>
      <div id="matter-texture-note" class="matter-texture-note" hidden><i aria-hidden="true"></i><p></p></div><p id="matter-morphology"></p>
      <div id="matter-ions"></div>
      <div class="matter-optics"><strong>这些是实色吗？</strong><p id="matter-optical-note"></p></div>
      <div class="matter-literature"><a href="${materialSources.gaiaCrystal.url}" target="_blank" rel="noreferrer">Gaia 结晶证据 ↗</a><a href="${materialSources.coPhase.url}" target="_blank" rel="noreferrer">碳氧固液相模拟 ↗</a></div>
    </section>
    <div class="lens-metrology">
      <div class="lens-metrology-head"><span class="mini-label">视场与天体尺寸</span><label><input id="lens-physical" type="checkbox"> 默认全星用平面切面</label></div>
      <dl class="lens-measurements">
        <div><dt>视场宽 × 高</dt><dd id="lens-size">—</dd></div><div><dt>画面比例（每 CSS 像素）</dt><dd id="lens-pixel">—</dd></div>
        <div><dt>恒星直径</dt><dd id="lens-diameter">—</dd></div><div><dt>与当代名义太阳直径之比</dt><dd id="lens-ratio">—</dd></div>
        <div><dt>距中心 1 AU 的角直径</dt><dd id="lens-angle">—</dd></div><div><dt>恒星尺寸依据</dt><dd id="lens-evidence">—</dd></div>
      </dl>
      <form id="lens-exact" class="lens-exact">
        <label for="lens-exact-value">指定视场宽度</label><input id="lens-exact-value" type="number" step="any" min="0" required placeholder="如 1.25" aria-describedby="lens-exact-note">
        <select id="lens-unit" aria-label="视场宽度单位">${fieldUnits.map(([u])=>'<option'+(u==='km'?' selected':'')+'>'+u+'</option>').join('')}</select>
        <button type="submit" class="small-button">定位视场</button>
      </form>
      <p id="lens-exact-note" role="status"></p>
      <p class="lens-method">标尺按画布计算，显示位数不代表模型精度。角直径采用球形几何，不代表演化后地球的实际轨道。<a href="https://doi.org/10.3847/0004-6256/152/2/41" rel="noreferrer" target="_blank">IAU 名义常数 ↗</a></p>
    </div><label id="isotope-control" hidden>观察核素 <select id="isotope" aria-label="观察核素"><option value="auto">按核心成分</option><option value="H1">氢-1</option><option value="He4">氦-4</option><option value="C12">碳-12</option><option value="O16">氧-16</option></select></label></div></section>
    <article class="panel evo-info"><div class="evo-info-top"><span id="evo-index" class="mini-label"></span><span class="type-pill" id="evo-kind"></span></div><h2 id="evo-name"></h2><p id="evo-age"></p><p id="evo-description"></p>
    <div class="evo-measures">${field('表面有效温度', 'evo-temperature')}${field('恒星半径', 'evo-radius')}${field('中心温度', 'evo-tc')}${field('中心密度', 'evo-rho')}${field('总光度','evo-lum')}${field('质量','evo-mass')}${field('表面重力','evo-gravity')}${field('中心压强','evo-pressure')}</div>
    <p id="evo-observed" class="solar-observed" hidden>当代参考：太阳有效温度约 5,772 K；IAU 名义太阳半径为 695,700 km。上方 5,848 K 等是同龄类太阳模型，不是实测。</p><p class="lens-extra" id="evo-extra"></p><div class="evo-physics"><h3>能量来源与力学支撑</h3><p id="evo-core"></p></div><p id="evo-sources" class="evo-sources"></p></article></div>
    <section class="panel solar-analytics-slot" id="solar-analytics" aria-label="太阳演化交互图表"></section>
    <section class="panel solar-lab-section" id="evo-guide-panel" aria-label="阶段科学档案">
      <div class="solar-section-head"><div><span class="mini-label">STAGE DOSSIER</span><h2 id="evo-guide-title">阶段科学档案</h2></div></div>
      <dl id="evo-guide-grid"></dl><div id="evo-guide-sources" class="evo-sources"></div>
    </section>
    <section class="panel solar-lab-section" id="evo-compare-panel" aria-label="时点对照与数据">
      <div class="solar-section-head"><div><span class="mini-label">MEASURE & EXPORT</span><h2>时点对照与数据</h2></div><div class="solar-secondary-actions">
        <button type="button" class="small-button" id="evo-pin">固定当前时点</button>
        <button type="button" class="small-button" id="evo-unpin">恢复今日对照</button>
        <button type="button" class="small-button" id="evo-csv">下载轨迹 CSV</button>
        <button type="button" class="small-button" id="evo-share">复制演化链接</button>
      </div></div><p id="evo-lab-status" role="status"></p><div class="solar-table-wrap"><table class="solar-compare"><thead><tr><th scope="col">参数</th><th scope="col" id="evo-pin-label">今日模型</th><th scope="col">当前时点</th></tr></thead><tbody id="evo-compare-rows"></tbody></table></div>
    </section>
    <section class="panel solar-lab-section" id="evo-early-panel" aria-label="太阳诞生与早期历史">
      <div class="solar-section-head"><div><span class="mini-label">BEFORE TODAY</span><h2>太阳诞生与早期历史</h2></div></div>
      <p>太阳由分子云坍缩形成，原太阳经历吸积和收缩，核心氢聚变稳定后进入主序。下方数表始于 MIST 的早期恒星模型节点，不从分子云坍缩起算。</p>
      <details class="solar-early-sources"><summary>太阳系形成的证据与模型限制</summary><dl id="evo-early-guide"></dl><div id="evo-early-refs" class="evo-sources"></div></details>
      <p id="evo-early-state">正在准备早期数表…</p>
      <div id="evo-early-controls" hidden><label for="evo-early-range">按原始模型节点查看早期过程</label>
      <input id="evo-early-range" type="range" min="0" max="1" step="any" value="0">
      <div class="solar-secondary-actions"><button type="button" class="small-button" id="evo-early-zams">主序起点</button><button type="button" class="small-button" id="evo-early-end">接近今天</button></div>
      <div class="evo-measures">${field('模型星龄','evo-early-age')}${field('表面温度','evo-early-temp')}${field('半径','evo-early-radius')}${field('光度','evo-early-lum')}</div></div>
    </section>
    <section class="panel material-readout"><div class="probe-heading"><div><span class="mini-label">CENTRAL MATTER</span><h2>核心物质读数</h2></div><span id="matter-phase"></span></div><div class="material-grid"><div class="core-chem"><strong>中心同位素质量分数</strong><div id="mix-bar"></div><div id="mix-legend"></div></div><div class="matter-facts" id="matter-facts"></div></div><p id="matter-note" class="profile-note"></p></section>
    <section class="panel profile-probe" id="profile-probe"></section>
    <details class="panel science-method"><summary>数据来源、分辨率与模型边界</summary><p>${trackMethod}</p><p>径向剖面通过当代太阳 BS05(OP) 原始模型节点插值。演化剖面的核区、薄壳和包层为结构示意；微观配色区分粒子种类。恒星物质中的原子核彼此分离，核内近观表示单个核素的电荷分布与组成。</p><p>对于接近静力平衡的壳层，dP/dr = −Gm(r)ρ(r)/r²。图示箭头表示方向，具体数值见当前轨迹与径向取样。</p></details>`;
}
const stellarRadius = () => sample.radiusSolar > 0
  ? (sample.progress === 0 ? solarRadiusM : sample.radiusSolar * solarRadiusM) : null;
const fittedLog = () => {
  const radius = stellarRadius(), box = at('#atlas-lens');
  return radius ? Math.log10(fitFieldWidth(radius,box.clientWidth,box.clientHeight)) : Math.log10(1024);
};
const limitLog = () => fixedField && stellarRadius() ? Math.max(fittedLog(), widthLog ?? -15) : fittedLog();
function paintMeasurements({radiusM,widthM,calibrated}) {
  const box=at('#atlas-lens'), field=calibrated ? scaledField(widthM,box.clientWidth,box.clientHeight) : null;
  const angle=angularArcsec(radiusM,auMeters);
  const precise=at('#lens-physical');
  precise.checked=scaledWhole;
  precise.disabled=radiusM === null;
  print('lens-size',field ? fieldLength(field.width)+' × '+fieldLength(field.height) : '—（示意画面）');
  print('lens-pixel',field ? fieldLength(field.metersPerCssPixel) : '—');
  print('lens-diameter',radiusM ? fieldLength(2*radiusM) : '—');
  print('lens-ratio',radiusM ? num(radiusM/solarRadiusM,6)+' ×' : '—');
  print('lens-angle',angle===null
    ? (radiusM && radiusM>=auMeters ? '1 AU 位于模型表面或以内' : '—')
    : (angle>=60 ? num(angle/60,6)+'′' : num(angle,6)+'″'));
  print('lens-evidence',!radiusM ? '无覆盖，不外推'
    : sample.progress===0 ? 'IAU 当代名义半径'
    : sample.branch==='mist' ? 'MIST 模型半径' : 'Bédard 冷却模型半径');
  return field;
}
function zoomBy(delta) {
  const max = limitLog();
  widthLog = clamp((widthLog ?? max) + delta, -15, max);
  anchor = widthLog >= max - 0.00001 ? 'whole' : null;
  if (anchor === 'whole') fixedField = false;
  print('lens-exact-note','');
  if (anchor === 'whole') widthLog = null;
  paintLens();
}
function setLens(id) {
  fixedField = false;
  print('lens-exact-note','');
  anchor = id;
  const radius = stellarRadius();
  if (id === 'core' && radius === null) id = anchor = 'whole';
  const spacing = materialFacts({ sample, stageIndex: sample.stageIndex }).spacingM;
  const widths = {
    core: radius ? Math.log10(radius * 0.49) : null,
    bulk: -3,
    ions: Math.log10((spacing || 1e-11) * 12),
    nucleus: -13.8,
  };
  widthLog = id === 'whole' ? null : widths[id];
  selectedRadius = null;
  paintLens();
}
function print(id, txt) {
  const n = at('#' + id);
  if (n.textContent !== txt) n.textContent = txt;
}
function selectCutRadius(r) {
  stopEvolution();
  selectedRadius=r;
  if (progress===0) referenceProbe.setRadius(r);
  paintLens();
}
function paintCutLegend(visible,radiusM) {
  const legend=at('#cut-legend');
  legend.hidden=!visible;
  if(!visible)return;
  const layers=structureLayers[sample.stageIndex], buttons=at('#cut-buttons');
  const index=selectedRadius===null ? -1 : layers.findIndex(([,edge])=>selectedRadius<=edge);
  if(cutStage!==sample.stageIndex){
    cutStage=sample.stageIndex;
    buttons.replaceChildren(...layers.map(([name,outer,color],i)=>{
      const button=document.createElement('button'), key=document.createElement('span'), title=document.createElement('span'), edge=document.createElement('small');
      const inner=layers[i-1]?.[1]??0;
      button.type='button';button.dataset.r=String(i===0?outer*.45:(inner+outer)/2);
      key.className='cut-key';key.style.setProperty('--cut-color',color);key.textContent=i+1;
      title.textContent=name;edge.textContent=num(inner*100,4)+'–'+num(outer*100,4)+'% 半径';
      button.append(key,title,edge);
      return button;
    }));
  }
  [...buttons.children].forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
  at('#cut-reading').hidden=index<0;
  if(index>=0){
    const local=progress===0?radialProfile(selectedRadius):null;
    print('cut-reading',layers[index][0]+' · 距中心 '+fieldLength(selectedRadius*radiusM)+(local
      ? '　温度 '+value(local.temperature,'K')+'　密度 '+value(local.density,'g/cm³')+'　压强 '+value(local.pressurePa,'Pa')
      : progress===0 ? '　此处超出当代太阳径向数表范围。' : '　该阶段不提供逐层温度、密度或压强。'));
  }
}
const ionColors=['金色','珊瑚色','青绿色','紫色'];
function paintMatterInspection(show,facts) {
  const panel=at('#matter-inspection');
  panel.hidden=!show;
  if(!show)return;
  at('#matter-electrons').checked=showElectrons;
  const kind=facts.mode==='bulk'&&matterDisplay==='texture'?phaseTextureKind(facts,sample):null;
  const textureNote=at('#matter-texture-note');
  textureNote.hidden=!kind;
  if(kind){
    const style=textureStyles[kind], blurb=textureNote.querySelector('p');
    textureNote.querySelector('i').style.background=style.swatch;
    const message=style.title+'。'+style.description;
    if(blurb.textContent!==message)blurb.textContent=message;
  }
  at('#matter-electrons').closest('label').hidden=!!kind;
  at('#matter-electrons').disabled=!facts.spacingM||!!kind;
  at('#matter-morphology').hidden=!!kind;
  at('#matter-ions').hidden=!!kind;
  print('matter-morphology',!facts.spacingM
    ? '此阶段无可用的中心密度或成分数表，只显示取样边界，不画假离子。'
    : facts.crystalline
      ? '青绿的碳核与紫色的氧核排列在规则格点上。用近似体心立方晶胞示意中央固相，虚线是格线，不是化学键；电子仍离域。图不代表整颗白矮星都已结晶。'
      : sample.branch==='bedard'
        ? '青绿的碳核与紫色的氧核在液态离子流体中无序排列，蓝色连续底纹代表简并电子气；没有固定晶格或绕核轨道。'
        : '彩色点是无序分布的裸原子核，不是完整原子。蓝色连续底纹示意自由电子遍布核间，没有固定的绕核运动轨迹。');
  const ids=Object.keys(isotopes), buttons=at('#matter-ions');
  if(!buttons.children.length){
    for(const [i,id] of ids.entries()){
      const isotope=isotopes[id], b=document.createElement('button');
      b.type='button'; b.dataset.matterIon=id;
      b.style.setProperty('--ion-color',isotope.color);
      const dot=document.createElement('span');dot.className='ion-key';dot.textContent=isotope.symbol;
      const label=document.createElement('strong');label.textContent=isotope.name+' · '+ionColors[i];
      const detail=document.createElement('small');
      detail.textContent=isotope.z+' 质子 / '+(isotope.a-isotope.z)+' 中子';
      const available=document.createElement('em');
      b.title='查看 '+isotope.name+' 原子核';
      b.append(dot,label,detail,available);buttons.append(b);
    }
  }
  for(const [i,b] of [...buttons.children].entries()){
    const f=facts.ionWeights[i], description=!facts.ionDensity?'离子数占比未知':f===0?'此处模型未计入':(f<.0001?'低于 0.01%':num(f*100,3)+'%')+' 估计离子数占比';
    const e=b.querySelector('em');
    if(e.textContent!==description)e.textContent=description;
  }
  print('matter-optical-note','不是。材质色调与粒子配色都是示意，不是可见实色。'
    +(facts.thermalPeakM?'把当地热辐射近似成黑体时，按波长计的峰值约 '+fieldLength(facts.thermalPeakM)+'；它不代表透过恒星外层看到的颜色。':'此阶段没有足够数据来给出局部热辐射估计。'));
}
function paintLens() {
  const max = limitLog(),
    radiusM = stellarRadius();
  if (anchor === 'core' && radiusM) widthLog = Math.log10(radiusM * 0.49);
  if (anchor === 'ions') {
    const spacing = materialFacts({ sample, stageIndex: sample.stageIndex }).spacingM;
    widthLog = Math.log10((spacing || 1e-11) * 12);
  }
  const log = clamp(widthLog ?? max, -15, max),
    widthM = 10 ** log;
  const micro = widthLog !== null && log <= 3 + 1e-12;
  const whole = !micro && (widthLog === null || (!radiusM && log > 3) || (!fixedField && log >= max - 1e-12));
  const illustrated = whole && !(scaledWhole && radiusM);
  at('#star-art').hidden = !illustrated;
  at('#radial-art').hidden = illustrated || micro;
  at('#material-art').hidden = !micro;
  paintCutLegend(!illustrated&&!micro,radiusM);
  at('[data-lens="core"]').disabled = !radiusM;
  const field=paintMeasurements({radiusM,widthM,calibrated:!illustrated});
  const options = {
    sample,
    logMeters: log,
    stageIndex: sample.stageIndex,
    species: selectedSpecies,
    electrons: showElectrons,
    display: matterDisplay,
  };
  const facts = materialFacts(options);
  paintMatterInspection(micro && facts.mode!=='nuclear',facts);
  at('#matter-render-control').hidden=!(micro&&facts.mode==='bulk'&&facts.spacingM);
  at('#matter-render').value=matterDisplay;
  const ionsPreset = at('[data-lens="ions"]');
  ionsPreset.disabled = !facts.spacingM;
  ionsPreset.title = facts.spacingM ? '按当前中心密度定位离子间距' : '此时段无中心密度与成分数表';
  const mode = whole
    ? illustrated ? '全星结构示意' : '等比例中心切面'
    : micro
      ? { bulk: '中心物质体元', ions: '离子与电子背景', nuclear: '原子核近观' }[facts.mode]
      : fixedField ? '固定视场 · 等比例切面' : '核心近观切面';
  print('lens-title', mode);
  print(
    'lens-id',
    whole
      ? 'STELLAR SECTION'
      : micro
        ? { bulk: 'VOLUME ELEMENT', ions: 'ION DISTRIBUTION', nuclear: 'NUCLEAR STRUCTURE' }[
            facts.mode
          ]
        : 'RADIAL SECTION',
  );
  print(
    'field-width',
    field ? '视场宽 '+fieldLength(widthM) : '示意取景 · 无物理标尺',
  );
  if(fixedField) print('lens-exact-note',field ? '固定视场宽 '+fieldLength(widthM)+'，切换有数据的阶段时保持同一比例。' : '当前阶段没有可校准的恒星尺寸，暂不显示固定标尺。');
  const slider = at('#lens-range');
  slider.value = (max - log) / (max + 15);
  slider.setAttribute('aria-valuetext', mode + (field ? '，视场宽 ' + fieldLength(widthM) : '，无物理标尺'));
  at('#lens-in').disabled = log <= -14.99999;
  at('#lens-out').disabled = whole;
  at('#lens-out').title = !whole && fixedField && log >= max - 1e-12 ? '回到自适应全星取景' : '缩小视图';
  at('#isotope-control').hidden = !micro || facts.mode !== 'nuclear';
  view
    .querySelectorAll('[data-lens]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.lens === anchor));
  if (illustrated) diagram.update(solarStages[sample.stageIndex], sample.stageIndex, sample);
  else if (micro) material.update(options);
  else radial.update({ sample, radiusM, widthM, probe: selectedRadius });
  let caption;
  if (illustrated) caption = '拖动旋转，滚轮或双指缩放。此画面自动取景，不可按像素直接量大小。';
  else if (micro) caption = facts.mode==='bulk'&&matterDisplay==='texture'&&facts.spacingM
    ? '拖动左侧体元查看不同方向。左侧立方体代表取样范围；右侧是相态纹路的视觉推测，不能用来测量纹路。'
    : facts.observation + ' ' + facts.colourKey;
  else {
    caption =
      progress === 0
        ? '颜色用来区分各层，不代表温度。点击切面或层名，可读取 BS05(OP) 模型中该位置的温度、密度和压强。'
        : '切片穿过恒星中心，标尺为视场中的物理长度。层界为结构示意，可点击剖面取样。';
    if (whole) caption = '这是穿过中心的切面。颜色只用来分层，外缘与标尺使用同一物理比例。';
    else if (fixedField) caption += ' 当前固定视场，切换阶段可在同一尺度下比较。';
    if (selectedRadius !== null) {
      const layer = structureLayers[sample.stageIndex].find(([, edge]) => selectedRadius <= edge);
      const local = progress === 0 ? radialProfile(selectedRadius) : null;
      caption =
        '选中 ' +
        (layer?.[0] || '外层') +
        ' · r/R★ = ' +
        num(selectedRadius) +
        '。' +
        (local
          ? '温度 ' +
            value(local.temperature, 'K') +
            '，密度 ' +
            value(local.density, 'g/cm³') +
            '，压强 ' +
            value(local.pressurePa, 'Pa') +
            '。'
          : progress === 0
            ? '此点位于 BS05(OP) 数表覆盖范围以外。'
            : '当前演化数表给出中心值，未提供此半径处的物性。');
    }
  }
  print('lens-caption', caption);
  print('matter-phase', facts.phase);
  const electron = facts.electronDensity,
    spacing = facts.spacingM;
  const values = [
    ['中心压强', value(sample.corePressurePa, 'Pa')],
    ['离子平均间距', spacing ? lengthLabel(spacing) : '—'],
    ['自由电子数密度', value(electron, 'm⁻³')],
    [
      '已结晶质量占比',
      value(sample.crystallizedFraction == null ? null : sample.crystallizedFraction * 100, '%'),
    ],
  ];
  if (micro && facts.mode !== 'nuclear')values.push(['离子数密度',value(facts.ionDensity,'m⁻³')],['电子简并指标 T/Tꜰ',value(facts.fermiRatio)],['局部热谱峰值（波长）',fieldLength(facts.thermalPeakM)]);
  if (micro && facts.mode === 'nuclear')
    values.push(
      ['观察核素', facts.speciesLabel + ' · ' + facts.protons + ' p / ' + facts.neutrons + ' n'],
      ['RMS 电荷半径', num(facts.rmsRadiusFm, 6) + ' ± ' + num(facts.uncertaintyFm, 2) + ' fm'],
    );
  const html = values
    .map(([k, v]) => '<div><span>' + k + '</span><strong>' + v + '</strong></div>')
    .join('');
  const table = at('#matter-facts');
  if (table.innerHTML !== html) table.innerHTML = html;
}
function renderDossier(content,grid,root) {
  grid.replaceChildren();
  for(const [key,label] of Object.entries(guideLabels)) {
    if(!content?.[key])continue;
    const cell=document.createElement('div'),term=document.createElement('dt'),detail=document.createElement('dd');
    term.textContent=label;detail.textContent=content[key];cell.append(term,detail);grid.append(cell);
  }
  root.replaceChildren();
  for(const id of content?.references||[]) {
    const ref=solarReferences.find(x=>x.id===id);
    if(!ref)continue;
    const link=document.createElement('a');
    link.href=ref.url;link.target='_blank';link.rel='noreferrer';link.textContent=ref.label+' ↗';
    root.append(link);
  }
}
function paintGuide(stage) {
  if(lastGuide===stage.id)return;
  lastGuide=stage.id;
  print('evo-guide-title',stage.name+' · 科学档案');
  renderDossier(solarGuide[stage.id],at('#evo-guide-grid'),at('#evo-guide-sources'));
}
function paintComparison() {
  print('evo-pin-label',pinned.name);
  for(const [,key,unit] of solarMetrics) {
    print('evo-cmp-a-'+key,value(pinned.sample[key],unit));
    print('evo-cmp-b-'+key,value(sample[key],unit));
  }
}
function paintEarly() {
  const u=Number(at('#evo-early-range').value),e=earlySolarSample(earlyData,u);
  if(!e)return;
  print('evo-early-state',(e.preMS?'前主序 · 原太阳收缩':'主序早期 · 稳定核心氢聚变')+' · MIST 模型节点 '+num(e.eep,5));
  print('evo-early-age',value(e.ageYears/1e6,'百万年'));
  print('evo-early-temp',value(e.tempK,'K'));
  print('evo-early-radius',value(e.radiusSolar,'R☉'));
  print('evo-early-lum',value(e.luminositySolar,'L☉'));
}
async function renderEarly() {
  try {
    const r=await fetch(new URL('../data/stellar-early.json',import.meta.url));
    if(!r.ok)throw Error('Early table missing');
    earlyData=await r.json();
    solarStory?.setEarly(earlyData);
    const range=at('#evo-early-range');
    range.max=earlyData.rows.length-1;
    at('#evo-early-controls').hidden=false;
    paintEarly();
  } catch {
    print('evo-early-state','早期模型数表暂不可用；上方当代至遗骸的主轨迹仍可使用。');
  }
}
function paint() {
  const next = sampleEvolution(progress);
  if(next.stageIndex!==sample.stageIndex)selectedRadius=null;
  sample = next;
  const s = solarStages[sample.stageIndex],
    theory = !sample.dataAvailable;
  print('evo-index', s.en.toUpperCase());
  print('evo-name', theory && sample.stageIndex !== 8 ? '冷却模型以外' : s.name);
  print('evo-kind', theory ? '理论推演' : sample.branch === 'mist' ? 'MIST 1.2' : '冷却序列');
  print('evo-age', sample.ageLabel);
  print('evo-description', theory ? sample.modelNote : s.description);
  print('evo-temperature', value(sample.tempK, 'K'));
  print('evo-radius', value(sample.radiusSolar, 'R☉'));
  print('evo-tc', value(sample.coreTempK, 'K'));
  print('evo-rho', value(sample.coreDensity, 'g/cm³'));
  print('evo-lum',value(sample.luminositySolar,'L☉'));
  print('evo-mass',value(sample.massSolar,'M☉'));
  print('evo-gravity',value(sample.surfaceGravity,'m/s²'));
  print('evo-pressure',value(sample.corePressurePa,'Pa'));
  analytics?.update(progress,sample);
  at('#evo-observed').hidden=progress!==0;
  paintGuide(s);
  solarStory?.update(sample);
  paintComparison();
  print(
    'evo-extra',
    theory
      ? '该区段没有可用的定量演化记录。'
      : sample.quality+' · 数表间插值不是观测精度。',
  );
  print('evo-core', supportMechanisms[theory ? 8 : sample.stageIndex]);
  const source = at('#evo-sources');
  if (source.dataset.url !== sample.sourceUrl) {
    source.dataset.url = sample.sourceUrl;
    source.innerHTML =
      '<a target="_blank" rel="noreferrer" href="' +
      sample.sourceUrl +
      '">' +
      sample.provenance +
      ' ↗</a>';
  }
  const range = at('#evo-range');
  range.value = progress;
  range.setAttribute('aria-valuetext', s.name + '，' + sample.ageLabel);
  range.style.setProperty('--progress', progress * 100 + '%');
  view.querySelectorAll('[data-stage]').forEach((b, i) => {
    b.setAttribute('aria-pressed', i === sample.stageIndex);
    b.classList.toggle('passed', i < sample.stageIndex);
  });
  at('#evo-prev').disabled = progress === 0;
  at('#evo-next').disabled = progress === 1;
  const x = sample.coreMassFractions;
  for (const [key] of compositionTypes) {
    const v = x?.[key];
    at('#mix-' + key).style.width = (v || 0) * 100 + '%';
    print('ab-' + key, v == null ? '—' : value(v * 100, '%', 3));
  }
  paintLens();
}

function gotoProgress(n) {
  progress = clamp(n, 0, 1);
  if (!Number.isFinite(progress)) progress = 0;
  paint();
  print(
    'matter-note',
    sample.modelNote +
      ' 离子间距与电子数密度由模型中心密度、四种主要核素的质量分数和完全电离假设估算。',
  );
}
function setPlay() {
  const b = at('#evo-play');
  b.innerHTML = icon(playing ? 'pause' : 'play') + (playing ? ' 暂停' : ' 播放');
  b.setAttribute('aria-pressed', playing);
}
export function stopEvolution() {
  if (playing) {
    playing = false;
    cancelAnimationFrame(playbackFrame);
    setPlay();
  }
}
function togglePlay() {
  if (playing) {
    stopEvolution();
    return;
  }
  if (progress >= 1) gotoProgress(0);
  playing = true;
  startPosition = progress;
  startTime = performance.now();
  lastPaint = 0;
  setPlay();
  function tick(now) {
    if (!playing) return;
    if (now - lastPaint > 48) {
      gotoProgress(startPosition + (now - startTime) * playbackRate / playbackMillis);
      lastPaint = now;
      if (progress === 1) {
        stopEvolution();
        return;
      }
    }
    playbackFrame = requestAnimationFrame(tick);
  }
  playbackFrame = requestAnimationFrame(tick);
}
function setupGestures() {
  const lens = at('#atlas-lens'),
    fingers = new Map();
  // The container keeps capture across a transition between canvas renderers.
  // Material mode owns its own rotation; the parent owns pinch and wheel at all scales.
  lens.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoomBy(clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1) * 0.003, -1, 1));
    },
    { passive: false, capture: true },
  );
  lens.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch') {
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        if (fingers.size === 2) for (const id of fingers.keys()) lens.setPointerCapture(id);
      }
    },
    { capture: true },
  );
  lens.addEventListener(
    'pointermove',
    (e) => {
      const p = fingers.get(e.pointerId);
      if (!p) return;
      if (fingers.size === 2) {
        const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
        const old = Math.hypot(p[0] - other[0], p[1] - other[1]),
          next = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
        if (old > 2 && next > 2) zoomBy(Math.log10(old / next));
      }
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
    },
    { capture: true },
  );
  for (const type of ['pointerup', 'pointercancel'])
    lens.addEventListener(type, (e) => fingers.delete(e.pointerId), { capture: true });
  lens.addEventListener('keydown', (e) => {
    if (['+', '=', '-'].includes(e.key)) {
      e.preventDefault();
      zoomBy(e.key === '-' ? 0.35 : -0.35);
    }
  });
}
export function showEvolution(container) {
  if (!view) {
    view = container;
    view.innerHTML = markup();
    at('.science-method').insertAdjacentHTML(
      'beforeend',
      '<p>按实际年龄移除单个内部节点、用两邻点复算时，MIST 半径差异中位数为 0.072%，最大为 28.7%；冷却序列半径最大差异为 0.052%。快速演化区的曲线对采样密度更敏感。运行 <code>npm run check:stellar</code> 可复核。<a href="https://mist.science/model_grids.html" target="_blank" rel="noreferrer">MIST 网格 ↗</a> · <a href="https://www.astro.umontreal.ca/~bergeron/CoolingModels/" target="_blank" rel="noreferrer">冷却序列 ↗</a></p>',
    );
    at('#mix-bar').innerHTML = compositionTypes
      .map(([id, , c]) => '<i id="mix-' + id + '" style="background:' + c + '"></i>')
      .join('');
    at('#mix-legend').innerHTML = compositionTypes
      .map(
        ([id, label, c]) =>
          '<span><i style="background:' +
          c +
          '"></i>' +
          label +
          ' <b id="ab-' +
          id +
          '"></b></span>',
      )
      .join('');
    at('#evo-compare-rows').innerHTML=solarMetrics.map(([name,key])=>'<tr><th scope="row">'+name+'</th><td id="evo-cmp-a-'+key+'"></td><td id="evo-cmp-b-'+key+'"></td></tr>').join('');
    diagram = createStellarDiagram(at('#star-art'));
    const showPanel=(selector, focus)=>{
      at(selector).scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      if(focus)at(focus).focus({preventScroll:true});
    };
    solarStory=mountSolarStory(at('#solar-story'),{
      onSelect(moment){
        stopEvolution();
        if(moment.id==='birth'){
          if(earlyData){at('#evo-early-range').value=0;paintEarly();}
          showPanel('#evo-early-panel');
          return;
        }
        gotoProgress(moment.t);
        scaledWhole=true;setLens('whole');
        showPanel('#evo-visual-panel','#lens-title');
      },
      onSameScale(){
        if(!stellarRadius())return;
        stopEvolution();
        const box=at('#atlas-lens');
        anchor=null;fixedField=true;selectedRadius=null;
        widthLog=Math.log10(fitFieldWidth(solarRadiusM,box.clientWidth,box.clientHeight));
        paintLens();
        showPanel('#evo-visual-panel','#lens-title');
      },
    });
    analytics=mountSolarAnalytics(at('#solar-analytics'),{onSeek:u=>{stopEvolution();gotoProgress(u);}});
    renderDossier(solarTimelinePrelude,at('#evo-early-guide'),at('#evo-early-refs'));
    void renderEarly();
    at('.solar-lab-jumps').onclick=e=>{const button=e.target.closest('[data-evo-jump]');if(button)at('#'+button.dataset.evoJump).scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});};
    at('#evo-early-range').oninput=paintEarly;
    at('#evo-early-zams').onclick=()=>{if(earlyData){at('#evo-early-range').value=earlyData.zamsEEP-earlyData.firstEEP;paintEarly();}};
    at('#evo-early-end').onclick=()=>{if(earlyData){at('#evo-early-range').value=earlyData.rows.length-1;paintEarly();}};
    at('#evo-rate').onchange=e=>{
      if(playing){startPosition=progress;startTime=performance.now();}
      playbackRate=Number(e.target.value);
    };
    at('#evo-today').onclick=()=>{stopEvolution();gotoProgress(0);};
    at('#evo-clock').onsubmit=e=>{
      e.preventDefault();
      const branch=at('#evo-clock-branch').value, field=at('#evo-clock-value');
      const n=field.valueAsNumber,u=seekSolarAge(branch,n*1e9);
      if(u===null){
        const [lo,hi]=solarRanges[branch];
        print('evo-clock-note','可用区间：'+num(lo/1e9,6)+' 至 '+num(hi/1e9,6)+' 十亿年。');
        return;
      }
      stopEvolution();gotoProgress(u);
      print('evo-clock-note',sample.ageLabel);
    };
    at('#evo-pin').onclick=()=>{
      pinned={name:solarStages[sample.stageIndex].name+' · '+sample.ageLabel,sample};
      paintComparison();print('evo-lab-status','已固定此时点，移动时间轴可对照。');
    };
    at('#evo-unpin').onclick=()=>{
      pinned={name:'今日模型',sample:sampleEvolution(0)};
      paintComparison();print('evo-lab-status','已恢复今日模型作为对照。');
    };
    at('#evo-csv').onclick=()=>{
      downloadSolar(new Blob(['﻿',stellarCSV(earlyData)],{type:'text/csv;charset=utf-8'}),'solar-evolution-source-nodes.csv');
      print('evo-lab-status','已生成源数表 CSV。星龄与白矮星冷却年龄分列，未提供的数据留空。');
    };
    at('#evo-share').onclick=async ()=>{
      const url=new URL(location.href);
      const parameters=new URLSearchParams({t:progress.toFixed(8),lens:anchor||'custom'});
      if(fixedField)parameters.set('fixed','1');
      if(anchor===null&&widthLog!==null)parameters.set('scale',widthLog.toPrecision(15));
      parameters.set('physical',scaledWhole?'1':'0');
      if(matterDisplay==='particles')parameters.set('matter','particles');
      if(selectedSpecies!=='auto')parameters.set('nucleus',selectedSpecies);
      url.hash='evolution?'+parameters;
      try{await navigator.clipboard.writeText(url.href);print('evo-lab-status','已复制当前演化时点和观测尺度。');}
      catch{print('evo-lab-status',url.href);}
    };
    at('#evo-png').onclick=async e=>{
      const button=e.currentTarget;
      if(button.disabled)return;
      const render=!at('#star-art').hidden?diagram:!at('#radial-art').hidden?radial:material;
      const stage=solarStages[sample.stageIndex].id;
      button.disabled=true;button.textContent='绘制中…';
      try{
        const image=await render.exportPng({width:3840,height:2160,attribution:'太阳演化实验室 · 模型示意，非观测照片'});
        if(!image?.blob)throw Error('No PNG');
        downloadSolar(image.blob,'solar-evolution-'+stage+(!at('#radial-art').hidden?'-radial':!at('#material-art').hidden?'-matter':'')+'.png');
        print('evo-lab-status','已生成高清 PNG · '+image.width+' × '+image.height);
      }catch(err){console.error(err);print('evo-lab-status','当前剖面无法导出，请切换视图后重试。');}
      finally{button.disabled=false;button.textContent='高清 PNG';}
    };
    referenceProbe = buildProfileProbe(at('#profile-probe'));
    radial = createRadialView(at('#radial-art'), {onPick:selectCutRadius});
    at('#cut-buttons').onclick=e=>{
      const b=e.target.closest('button[data-r]');
      if(b)selectCutRadius(+b.dataset.r);
    };
    material = createMaterialView(at('#material-art'));
    setupGestures();
    new ResizeObserver(()=>{if(view.clientWidth)paintLens();}).observe(at('#atlas-lens'));
    at('#lens-physical').onchange=e=>{
      scaledWhole=e.target.checked;
      setLens('whole');
      print('lens-exact-note','');
    };
    at('#lens-exact').onsubmit=e=>{
      e.preventDefault();
      const width=fieldInput(at('#lens-exact-value').valueAsNumber,at('#lens-unit').value);
      const log=width===null ? NaN : Math.log10(width), radius=stellarRadius();
      const largest=radius ? 50*auMeters : 1000;
      if (!Number.isFinite(log) || width<minimumField || log>Math.log10(largest)+1e-12) {
        print('lens-exact-note','当前可输入 '+fieldLength(minimumField)+' 至 '+fieldLength(largest)+(radius?'。':'；无宏观尺寸数据，仅可定位微观视场。'));
        return;
      }
      stopEvolution();
      anchor=null; widthLog=log; fixedField=true; selectedRadius=null;
      paintLens();
    };
    at('#evo-play').onclick = togglePlay;
    at('#evo-prev').onclick = () => {
      stopEvolution();
      gotoProgress([...stageStops].reverse().find((x) => x < progress - 0.000001) ?? 0);
    };
    at('#evo-next').onclick = () => {
      stopEvolution();
      gotoProgress(stageStops.find((x) => x > progress + 0.000001) ?? 1);
    };
    at('#evo-range').oninput = (e) => {
      stopEvolution();
      gotoProgress(+e.target.value);
    };
    at('#evo-range').onkeydown = (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        stopEvolution();
        gotoProgress(
          progress +
            (['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : -1) * (e.shiftKey ? 0.01 : 0.0001),
        );
      }
    };
    at('.stage-tabs').onclick = (e) => {
      const b = e.target.closest('[data-stage]');
      if (b) {
        stopEvolution();
        gotoProgress(stageStops[+b.dataset.stage]);
      }
    };
    at('.lens-presets').onclick = (e) => {
      const b = e.target.closest('[data-lens]');
      if (b) setLens(b.dataset.lens);
    };
    at('#lens-in').onclick = () => zoomBy(-0.35);
    at('#lens-out').onclick = () => zoomBy(0.35);
    at('#lens-range').oninput = (e) => {
      const f = +e.target.value, max=limitLog();
      print('lens-exact-note','');
      if(f===0)fixedField=false;
      anchor = f === 0 ? 'whole' : null;
      widthLog = f === 0 ? null : max - f * (max + 15);
      paintLens();
    };
    at('#matter-render').onchange=e=>{matterDisplay=e.target.value;paintLens();};
    at('#matter-electrons').onchange=e=>{showElectrons=e.target.checked;paintLens();};
    at('#matter-ions').onclick=e=>{
      const b=e.target.closest('[data-matter-ion]');
      if(!b)return;
      selectedSpecies=b.dataset.matterIon;
      at('#isotope').value=selectedSpecies;
      setLens('nucleus');
      at('#isotope').focus({preventScroll:true});
    };
    at('#isotope').onchange = (e) => {
      selectedSpecies = e.target.value;
      paintLens();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopEvolution();
    });
  }
  const hash=location.hash;
  if(lastRouteHash!==hash) {
    lastRouteHash=hash;
    const p=new URLSearchParams(hash.split('?')[1]||'');
    const t=p.get('t');
    if(t!==null&&/^\d(?:\.\d{1,8})?$/.test(t)&&Number(t)<=1)progress=Number(t);
    const n=p.get('nucleus');
    if(['auto','H1','He4','C12','O16'].includes(n)){selectedSpecies=n;at('#isotope').value=n;}
    scaledWhole=p.get('physical')!=='0';
    matterDisplay=p.get('matter')==='particles'?'particles':'texture';
    fixedField=false;
    print('lens-exact-note','');
    const l=p.get('lens');
    if(['whole','core','bulk','ions','nucleus'].includes(l)){sample=sampleEvolution(progress);setLens(l);}
    if(l==='custom'&&p.has('scale')&&Number.isFinite(Number(p.get('scale')))){
      anchor=null;
      fixedField=p.get('fixed')==='1';
      widthLog=clamp(Number(p.get('scale')),-15,Math.log10(50*auMeters));
    }
  }
  gotoProgress(progress);
}
