import {
  solarStages,
  solarEvolutionSources,
  solarEvolutionMethod,
} from '../data/solar-evolution.js';
import { createStellarDiagram } from './stellar-diagram.js';
import { icon } from './icons.js';

let view,
  diagram,
  index = 0,
  timer = null;
const stageLink = (source) =>
  '<a href="' +
  source.url +
  '" target="_blank" rel="noreferrer">' +
  source.label +
  ' ' +
  icon('external') +
  '</a>';
const stageBy = (selector) => view.querySelector(selector);
const shortName = [
  '今日太阳',
  '核心氢耗尽',
  '红巨星',
  '核心氦燃烧',
  '渐近巨星',
  '抛射外层',
  '热白矮星',
  '冷白矮星',
  '理论黑矮星',
];
function paint() {
  const s = solarStages[index];
  stageBy('#evo-count').textContent =
    String(index + 1).padStart(2, '0') + ' / ' + String(solarStages.length).padStart(2, '0');
  stageBy('#evo-index').textContent = s.en.toUpperCase();
  stageBy('#evo-name').textContent = s.name;
  stageBy('#evo-age').textContent = s.age;
  stageBy('#evo-age-note').textContent = s.ageNote;
  stageBy('#evo-kind').textContent = s.kind;
  stageBy('#evo-description').textContent = s.description;
  stageBy('#evo-temperature').textContent = s.temperatureLabel;
  stageBy('#evo-radius').textContent = s.radiusLabel;
  stageBy('#radius-km').textContent = Number.isFinite(s.radiusSolar)
    ? '约 ' +
      new Intl.NumberFormat('zh-CN', { maximumSignificantDigits: 3 }).format(
        s.radiusSolar * 695700,
      ) +
      ' km'
    : '与地球同一量级';
  stageBy('#evo-energy').textContent = s.energy;
  stageBy('#evo-core').textContent = s.core;
  stageBy('#evo-sources').innerHTML = s.sourceIds
    .map((id) => solarEvolutionSources[id])
    .filter(Boolean)
    .map(stageLink)
    .join(' · ');
  stageBy('#evo-range').value = index;
  stageBy('#evo-range').setAttribute('aria-valuetext', s.name + '，' + s.age);
  stageBy('#evo-prev').disabled = index === 0;
  stageBy('#evo-next').disabled = index === solarStages.length - 1;
  view.querySelectorAll('[data-stage]').forEach((b, k) => {
    b.setAttribute('aria-pressed', k === index);
    b.classList.toggle('passed', k < index);
  });
  const marker = stageBy('#radius-marker');
  if (Number.isFinite(s.radiusSolar) && s.radiusSolar > 0) {
    const log = Math.max(-2.1, Math.min(2.65, Math.log10(s.radiusSolar)));
    marker.style.left = (100 * (log + 2.1)) / 4.75 + '%';
    marker.hidden = false;
  } else marker.hidden = true;
  diagram.update(s, index);
}
function select(i) {
  index = Math.max(0, Math.min(solarStages.length - 1, i));
  paint();
}
function setPlayIcon(playing) {
  const b = stageBy('#evo-play');
  b.innerHTML = icon(playing ? 'pause' : 'play') + (playing ? '暂停演化' : '播放演化');
  b.setAttribute('aria-pressed', playing);
}
export function stopEvolution() {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
    if (view) setPlayIcon(false);
  }
}
function togglePlay() {
  if (timer !== null) {
    stopEvolution();
    return;
  }
  if (index === solarStages.length - 1) select(0);
  setPlayIcon(true);
  timer = setInterval(() => {
    select(index + 1);
    if (index === solarStages.length - 1) stopEvolution();
  }, 4000);
}
export function showEvolution(container) {
  if (!view) {
    view = container;
    view.innerHTML =
      '<div class="evo-layout"><section class="evo-visual panel"><div class="panel-head"><h2>' +
      icon('sun') +
      '恒星剖面</h2><span class="mini-label" id="evo-count"></span></div><div id="star-art" aria-label="恒星内部结构与径向作用力示意"></div><div class="radius-scale"><div class="scale-title"><span>恒星半径</span><span>对数刻度 · R☉</span></div><div class="radius-track"><i id="radius-marker"></i></div><div class="radius-ticks"><span>0.01</span><span>0.1</span><span>1</span><span>10</span><span>100</span></div></div></section><article class="evo-info panel"><div class="evo-info-top"><span class="mini-label" id="evo-index"></span><span class="type-pill" id="evo-kind"></span></div><h2 id="evo-name"></h2><p id="evo-age"></p><p id="evo-description"></p><div class="evo-measures"><div><span>表面有效温度</span><strong id="evo-temperature"></strong></div><div><span>代表半径</span><strong id="evo-radius"></strong></div></div><div class="evo-physics"><h3>引力与内部支撑</h3><p id="evo-core"></p><h3>能量来源</h3><p id="evo-energy"></p></div><p class="evo-sources" id="evo-sources"></p></article></div><section class="panel evo-timeline"><div class="evo-timeline-head"><div><h2>演化时间轴</h2><span>按阶段播放 · 时间间隔不等</span></div><div class="evo-play-controls"><button id="evo-prev" aria-label="上一演化阶段">' +
      icon('skipBack') +
      '</button><button id="evo-play" aria-pressed="false">' +
      icon('play') +
      '播放演化</button><button id="evo-next" aria-label="下一演化阶段">' +
      icon('skipNext') +
      '</button></div></div><input type="range" min="0" max="' +
      (solarStages.length - 1) +
      '" step="1" value="0" id="evo-range" aria-label="选择太阳演化阶段"><div class="stage-tabs">' +
      solarStages
        .map((s, i) => '<button data-stage="' + i + '">' + (shortName[i] || s.name) + '</button>')
        .join('') +
      '</div><p id="evo-age-note"></p></section>';
    stageBy('#evo-radius').insertAdjacentHTML('afterend', '<span id="radius-km"></span>');
    stageBy('.evo-timeline').insertAdjacentHTML(
      'beforeend',
      '<details class="model-method"><summary>力学关系与模型取值</summary><p>在近似静力平衡的球壳内，径向关系为 dP/dr = −Gm(r)ρ(r)/r²。引力向内，向外递减的压强产生向外的净作用力。聚变补充恒星散失的能量。白矮星冷却后，电子简并压仍可维持其结构。快速抛离的气体需要用动力学描述。</p><p>' +
        solarEvolutionMethod +
        '</p></details>',
    );
    diagram = createStellarDiagram(stageBy('#star-art'));
    stageBy('#evo-prev').onclick = () => {
      stopEvolution();
      select(index - 1);
    };
    stageBy('#evo-next').onclick = () => {
      stopEvolution();
      select(index + 1);
    };
    stageBy('#evo-play').onclick = togglePlay;
    stageBy('#evo-range').oninput = (e) => {
      stopEvolution();
      select(Number(e.target.value));
    };
    stageBy('.stage-tabs').onclick = (e) => {
      const b = e.target.closest('[data-stage]');
      if (b) {
        stopEvolution();
        select(Number(b.dataset.stage));
      }
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopEvolution();
    });
  }
  paint();
}
