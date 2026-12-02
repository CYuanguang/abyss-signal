import { bs05Rows } from '../data/bs05-profile.js';
import { interiorBounds, profileSource, radialProfile } from '../data/solar-interior.js';

const axes = {
  temperature: { column: 2, label: '温度', unit: 'K', scale: 1 },
  density: { column: 3, label: '密度', unit: 'g/cm³', scale: 1 },
  pressurePa: { column: 4, label: '压强', unit: 'Pa', scale: 0.1 },
};
const num = (n) => new Intl.NumberFormat('zh-CN', { maximumSignificantDigits: 4 }).format(n);
const measured = (n) => (Math.abs(n) >= 1e7 || Math.abs(n) < 0.001 ? n.toExponential(3) : num(n));
export function buildProfileProbe(host) {
  host.innerHTML = `<div class="probe-heading"><div><span class="mini-label">BS05(OP) / RADIAL PROFILE</span><h2>今日太阳径向剖面</h2></div><label>纵轴 <select aria-label="剖面图纵轴"><option value="temperature">温度</option><option value="density">密度</option><option value="pressurePa">压强</option></select></label></div>
  <div class="profile-grid"><div><div class="probe-plot"><svg viewBox="0 0 510 118" preserveAspectRatio="none" role="img" aria-label="随半径变化的对数坐标曲线"></svg></div>
  <label class="probe-range"><span>取样半径 <output></output></span><input aria-label="径向取样位置" type="range" step="any" min="${interiorBounds[0]}" max="${interiorBounds[1]}" value=".2"></label></div>
  <div class="probe-values"></div></div><small class="profile-note">1,268 个质量壳层 · 邻点线性插值 · 质量分数按同位素列出。此剖面固定在当代太阳，单独作为演化轨迹的参考。 <a href="${profileSource}" target="_blank" rel="noreferrer">原始模型表 ↗</a></small>`;
  const svg = host.querySelector('svg'),
    slider = host.querySelector('input'),
    axis = host.querySelector('select');
  let curve = null,
    metric = null;
  function buildCurve() {
    const { column, unit, scale } = axes[axis.value];
    const ys = bs05Rows.map((row) => Math.log10(row[column] * scale));
    const bottom = Math.floor(Math.min(...ys)),
      top = Math.ceil(Math.max(...ys));
    const cy = (v) => 8 + (86 * (top - v)) / (top - bottom);
    const cx = (r) =>
      49 + (450 * (r - interiorBounds[0])) / (interiorBounds[1] - interiorBounds[0]);
    const d = bs05Rows
      .map((row, i) => (i ? 'L' : 'M') + cx(row[1]).toFixed(2) + ' ' + cy(ys[i]).toFixed(2))
      .join('');
    let grid = '';
    const yStep = Math.ceil((top - bottom) / 3);
    for (let k = top; k >= bottom; k -= yStep) {
      const y = cy(k);
      grid +=
        '<path d="M49 ' +
        y +
        'H499" stroke="#354149"/><text x="2" y="' +
        (y + 3) +
        '">1e' +
        k +
        '</text>';
    }
    grid +=
      '<text x="48" y="114">0.0016 R☉</text><text x="226" y="114">半径 r/R☉</text><text x="425" y="114">0.98338 R☉</text>';
    svg.innerHTML =
      '<g fill="#9baab2" font-size="10" font-family="Consolas,monospace">' +
      grid +
      '</g><path fill="none" stroke="#ff965e" stroke-width="2" d="' +
      d +
      '"/><line class="probe-cursor" stroke="#f3cbae" stroke-dasharray="2 3" y1="5" y2="95"/><circle class="probe-point" r="3" fill="#ffe4ca"/>';
    svg.setAttribute('aria-label', axes[axis.value].label + '沿半径的变化，对数纵轴，单位 ' + unit);
    curve = { cx, cy };
    metric = axis.value;
  }
  function change(r) {
    r = Math.max(interiorBounds[0], Math.min(interiorBounds[1], r));
    if (metric !== axis.value) buildCurve();
    slider.value = r;
    const sample = radialProfile(r),
      x = curve.cx(r),
      y = curve.cy(Math.log10(sample[metric]));
    host.querySelector('output').textContent = num(r) + ' R☉';
    slider.setAttribute('aria-valuetext', num(r) + ' 个太阳半径');
    const cursor = svg.querySelector('line');
    cursor.setAttribute('x1', x);
    cursor.setAttribute('x2', x);
    const dot = svg.querySelector('circle');
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', y);
    const rows = [
      ['局部温度', measured(sample.temperature) + ' K'],
      ['质量密度', measured(sample.density) + ' g/cm³'],
      ['局部压强', measured(sample.pressurePa) + ' Pa'],
      ['包围质量', num(sample.massFraction) + ' M☉'],
      ['氢-1 质量分数', num(sample.hydrogen * 100) + '%'],
      ['氦-4 质量分数', num(sample.helium4 * 100) + '%'],
    ];
    host.querySelector('.probe-values').innerHTML = rows
      .map(([n, v]) => '<div><span>' + n + '</span><strong>' + v + '</strong></div>')
      .join('');
  }
  slider.oninput = () => change(+slider.value);
  axis.onchange = () => change(+slider.value);
  const scrub = (e) => {
    const box = svg.getBoundingClientRect();
    const f = (((e.clientX - box.left) / box.width) * 510 - 49) / 450;
    change(interiorBounds[0] + f * (interiorBounds[1] - interiorBounds[0]));
  };
  svg.addEventListener('pointerdown', (e) => {
    svg.setPointerCapture(e.pointerId);
    scrub(e);
  });
  svg.addEventListener('pointermove', (e) => {
    if (svg.hasPointerCapture(e.pointerId)) scrub(e);
  });
  change(0.2);
  return { setRadius: change };
}
