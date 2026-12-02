import { solarStages } from '../data/solar-evolution.js';
import { sampleEvolution, stageStops, trackMethod } from '../data/stellar-track.js';
import { structureLayers, solarRadiusM, radialProfile } from '../data/solar-interior.js';
import { createStellarDiagram } from './stellar-diagram.js';
import { createRadialView, lengthLabel } from './radial-view.js';
import { createMaterialView, materialFacts } from './material-view.js';
import { buildProfileProbe } from './profile-probe.js';
import { icon } from './icons.js';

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
let view, diagram, radial, material, referenceProbe;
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
  return `<section class="panel evo-timeline research-timeline"><div class="evo-timeline-head"><div><h2>演化时间轴</h2><span>连续插值 · 非等时刻度</span></div><div class="evo-play-controls"><button id="evo-prev" aria-label="上一阶段">${icon('skipBack')}</button><button id="evo-play" aria-pressed="false">${icon('play')} 播放</button><button id="evo-next" aria-label="下一阶段">${icon('skipNext')}</button></div></div>
    <input id="evo-range" type="range" min="0" max="1" step="any" value="0" aria-label="连续演化时间轴">
    <div class="stage-tabs">${stageNames.map((n, i) => '<button data-stage="' + i + '">' + n + '</button>').join('')}</div></section>
    <div class="evo-layout"><section class="panel evo-visual"><div class="panel-head"><h2>${icon('scan')}<span id="lens-title">恒星结构剖面</span></h2><span class="mini-label" id="lens-id">STELLAR SECTION</span></div>
    <div id="atlas-lens"><div id="star-art"></div><div id="radial-art" hidden></div><div id="material-art" hidden></div></div>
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
    <p id="lens-caption"></p><label id="isotope-control" hidden>观察核素 <select id="isotope" aria-label="观察核素"><option value="auto">按核心成分</option><option value="H1">氢-1</option><option value="He4">氦-4</option><option value="C12">碳-12</option><option value="O16">氧-16</option></select></label></div></section>
    <article class="panel evo-info"><div class="evo-info-top"><span id="evo-index" class="mini-label"></span><span class="type-pill" id="evo-kind"></span></div><h2 id="evo-name"></h2><p id="evo-age"></p><p id="evo-description"></p>
    <div class="evo-measures">${field('表面有效温度', 'evo-temperature')}${field('恒星半径', 'evo-radius')}${field('中心温度', 'evo-tc')}${field('中心密度', 'evo-rho')}</div>
    <p class="lens-extra" id="evo-extra"></p><div class="evo-physics"><h3>能量来源与力学支撑</h3><p id="evo-core"></p></div><p id="evo-sources" class="evo-sources"></p></article></div>
    <section class="panel material-readout"><div class="probe-heading"><div><span class="mini-label">CENTRAL MATTER</span><h2>核心物质读数</h2></div><span id="matter-phase"></span></div><div class="material-grid"><div class="core-chem"><strong>中心同位素质量分数</strong><div id="mix-bar"></div><div id="mix-legend"></div></div><div class="matter-facts" id="matter-facts"></div></div><p id="matter-note" class="profile-note"></p></section>
    <section class="panel profile-probe" id="profile-probe"></section>
    <details class="panel science-method"><summary>数据来源、分辨率与模型边界</summary><p>${trackMethod}</p><p>径向剖面通过当代太阳 BS05(OP) 原始模型节点插值。演化剖面的核区、薄壳和包层为结构示意；微观配色区分粒子种类。恒星物质中的原子核彼此分离，核内近观表示单个核素的电荷分布与组成。</p><p>对于接近静力平衡的壳层，dP/dr = −Gm(r)ρ(r)/r²。图示箭头表示方向，具体数值见当前轨迹与径向取样。</p></details>`;
}
const limitLog = () => Math.log10((sample.radiusSolar || 0.013) * solarRadiusM * 3.6);
function zoomBy(delta) {
  const max = limitLog();
  widthLog = clamp((widthLog ?? max) + delta, -15, max);
  anchor = widthLog >= max - 0.00001 ? 'whole' : null;
  if (anchor === 'whole') widthLog = null;
  paintLens();
}
function setLens(id) {
  anchor = id;
  const radius = (sample.radiusSolar || 0.013) * solarRadiusM;
  const spacing = materialFacts({ sample, stageIndex: sample.stageIndex }).spacingM;
  const widths = {
    core: Math.log10(radius * 0.49),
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
function paintLens() {
  const max = limitLog(),
    radiusM = sample.progress === 0 ? solarRadiusM : (sample.radiusSolar || 0.013) * solarRadiusM;
  if (anchor === 'core') widthLog = Math.log10(radiusM * 0.49);
  if (anchor === 'ions') {
    const spacing = materialFacts({ sample, stageIndex: sample.stageIndex }).spacingM;
    widthLog = Math.log10((spacing || 1e-11) * 12);
  }
  const log = clamp(widthLog ?? max, -15, max),
    widthM = 10 ** log;
  const whole = widthLog === null || log >= max - 0.00001;
  const micro = !whole && log <= 3;
  at('#star-art').hidden = !whole;
  at('#radial-art').hidden = whole || micro;
  at('#material-art').hidden = !micro;
  const options = {
    sample,
    logMeters: log,
    stageIndex: sample.stageIndex,
    species: selectedSpecies,
  };
  const facts = materialFacts(options);
  const ionsPreset = at('[data-lens="ions"]');
  ionsPreset.disabled = !facts.spacingM;
  ionsPreset.title = facts.spacingM ? '按当前中心密度定位离子间距' : '此时段无中心密度与成分数表';
  const mode = whole
    ? '全星剖面'
    : micro
      ? { bulk: '中心物质体元', ions: '离子与电子背景', nuclear: '原子核近观' }[facts.mode]
      : '核心径向切片';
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
    whole
      ? '全星 · 自适应取景'
      : (sample.dataAvailable || micro ? '视场宽 ' : '示意视场宽 ') + lengthLabel(widthM),
  );
  const slider = at('#lens-range');
  slider.value = (max - log) / (max + 15);
  slider.setAttribute('aria-valuetext', mode + '，' + lengthLabel(widthM));
  at('#lens-in').disabled = log <= -14.99999;
  at('#lens-out').disabled = whole;
  at('#isotope-control').hidden = !micro || facts.mode !== 'nuclear';
  view
    .querySelectorAll('[data-lens]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.lens === anchor));
  if (whole) diagram.update(solarStages[sample.stageIndex], sample.stageIndex, sample);
  else if (micro) material.update(options);
  else radial.update({ sample, radiusM, widthM, probe: selectedRadius });
  let caption;
  if (whole) caption = '拖动旋转，滚轮或双指缩放。剖面展开了薄壳，层厚与色彩为结构示意。';
  else if (micro) caption = facts.observation + ' ' + facts.colourKey;
  else {
    caption =
      progress === 0
        ? '温度采用 BS05(OP) 当代太阳径向模型。色标为对数温度，中心灰区小于首个采样半径。点击切片读取局部物性。'
        : '切片穿过恒星中心，标尺为视场中的物理长度。层界为结构示意，可点击剖面取样。';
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
function paint() {
  sample = sampleEvolution(progress);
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
  print(
    'evo-extra',
    theory
      ? '该区段没有可用的定量演化记录。'
      : '质量 ' +
          value(sample.massSolar, 'M☉') +
          '　·　光度 ' +
          value(sample.luminositySolar, 'L☉') +
          '　·　表面引力 ' +
          value(sample.surfaceGravity, 'm/s²'),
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
      gotoProgress(startPosition + (now - startTime) / playbackMillis);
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
    diagram = createStellarDiagram(at('#star-art'));
    referenceProbe = buildProfileProbe(at('#profile-probe'));
    radial = createRadialView(at('#radial-art'), {
      onPick: (r) => {
        selectedRadius = r;
        if (progress === 0) referenceProbe.setRadius(r);
        paintLens();
      },
    });
    material = createMaterialView(at('#material-art'));
    setupGestures();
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
      const f = +e.target.value;
      anchor = f === 0 ? 'whole' : null;
      widthLog = f === 0 ? null : limitLog() - f * (limitLog() + 15);
      paintLens();
    };
    at('#isotope').onchange = (e) => {
      selectedSpecies = e.target.value;
      paintLens();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopEvolution();
    });
  }
  gotoProgress(progress);
}
