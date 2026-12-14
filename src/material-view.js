import { phaseTexture,phaseTextureKind,textureStyles } from './material-texture.js';
import { isotopes, materialSources, materialFacts, metricLength } from './material-data.js';
export { materialFacts, materialSources, isotopes, metricLength } from './material-data.js';

const tau = Math.PI * 2;
const ids = Object.keys(isotopes);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const alpha = (hex, opacity) =>
  hex +
  Math.round(255 * clamp(opacity, 0, 1))
    .toString(16)
    .padStart(2, '0');
const font = 'system-ui,"Microsoft YaHei",sans-serif';
const mono = 'Consolas,monospace';
const orange = '#ffa46d',
  ice = '#8bbff0';
const superscripts = {
  '-': '⁻',
  0: '⁰',
  1: '¹',
  2: '²',
  3: '³',
  4: '⁴',
  5: '⁵',
  6: '⁶',
  7: '⁷',
  8: '⁸',
  9: '⁹',
};

function numberLabel(value) {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  if (value >= 0.01 && value < 10000) return Number(value.toPrecision(3)).toLocaleString('en-US');
  const [mantissa, exponent] = value.toExponential(2).split('e');
  return (
    Number(mantissa) + ' × 10' + [...String(Number(exponent))].map((s) => superscripts[s]).join('')
  );
}
function hash(i, j, k, channel = 0) {
  let n =
    Math.imul(i + 101, 374761393) ^
    Math.imul(j + 157, 668265263) ^
    Math.imul(k + 317, 2246822519) ^
    Math.imul(channel + 13, 3266489917);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function rotation(yaw, pitch) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    u = Math.cos(pitch),
    v = Math.sin(pitch);
  return (x, y, z) => ({
    x: c * x + s * z,
    y: v * s * x + u * y - v * c * z,
    z: -u * s * x + v * y + u * c * z,
  });
}
function line(ctx, x1, y1, x2, y2, color, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function circle(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fill();
}
function label(ctx, x, y, value, color = '#a2b3bd', size = 11, align = 'left', family = font) {
  ctx.fillStyle = color;
  ctx.font = size + 'px ' + family;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}
function gradient(ctx, x, y, r, colors) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  colors.forEach(([offset, color]) => g.addColorStop(offset, color));
  return g;
}
function background(ctx, w, h, cx, cy, tone) {
  ctx.fillStyle = '#091017';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = gradient(ctx, cx, cy, Math.max(w, h) * 0.6, [
    [0, alpha(tone, 0.15)],
    [0.65, alpha(tone, 0.055)],
    [1, alpha(tone, 0)],
  ]);
  ctx.fillRect(0, 0, w, h);
  // Reticle divisions are a display reference, independent of microscopic structure.
  const step = Math.max(32, Math.min(w, h) / 7);
  ctx.fillStyle = '#849ca321';
  for (let x = cx % step; x < w; x += step)
    for (let y = cy % step; y < h; y += step) ctx.fillRect(x, y, 1, 1);
}
function sampleCube(ctx, facts, view) {
  const { w, h, cx, cy, project, fov } = view;
  const edge = view.edgePx ?? Math.min(w * 0.31, h * 0.41);
  const sideMeters = (fov * edge) / w;
  const corners = [];
  for (const z of [-0.5, 0.5])
    for (const y of [-0.5, 0.5])
      for (const x of [-0.5, 0.5]) {
        const p = project(x, y, z);
        corners.push({ x: cx + p.x * edge, y: cy - p.y * edge, z: p.z });
      }
  const faces = [
    [0, 1, 3, 2],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [0, 2, 6, 4],
    [1, 3, 7, 5],
  ];
  const sorted = faces
    .map((ids) => ({
      pts: ids.map((i) => corners[i]),
      z: ids.reduce((s, i) => s + corners[i].z, 0),
    }))
    .sort((a, b) => a.z - b.z);
  const tone = facts.crystalline ? '#7aa8e8' : facts.hypothetical ? '#8295a8' : '#64bbae';
  for (const { pts, z } of sorted) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    if(view.texture&&z>1e-8){
      const [a,b,,d]=pts;
      ctx.save();ctx.clip();
      ctx.transform(b.x-a.x,b.y-a.y,d.x-a.x,d.y-a.y,a.x,a.y);
      const tex=view.texture, part=tex.width/2, offset=z>1.7?0:part*.64;
      ctx.drawImage(tex,offset,tex.height*.12,part,tex.height*.72,0,0,1,1);
      ctx.restore();
      ctx.fillStyle=alpha('#06101a',clamp(.68-.24*z,.08,.62));
      ctx.fill();
      ctx.strokeStyle='#cfe0e38c';ctx.lineWidth=.9;ctx.stroke();
      continue;
    }
    if(view.texture)continue;
    const light=ctx.createLinearGradient(cx-edge,cy-edge,cx+edge,cy+edge);
    light.addColorStop(0,alpha(tone,0.24+(z+2)*.026));
    light.addColorStop(1,alpha(tone,0.05+(z+2)*.016));
    ctx.fillStyle=light;
    ctx.fill();
    ctx.lineWidth = z>0 ? 1.15 : .75;
    ctx.strokeStyle = alpha(tone, z>0 ? .83 : .42);
    ctx.stroke();
  }
  if(view.inspection)return sideMeters;
  const corner = corners.reduce((a, b) => (a.x > b.x ? a : b));
  const panelX = w < 430 ? 14 : Math.min(w - 167, Math.max(w * 0.68, corner.x + 18));
  if (w >= 430) {
    line(ctx, corner.x, corner.y, panelX - 5, cy - 24, alpha(tone, 0.52));
    label(ctx, panelX, cy - 26, '中心体元', '#d9e7e8', 13);
    label(ctx, panelX, cy - 4, '边长  ' + metricLength(sideMeters));
    label(
      ctx,
      panelX,
      cy + 16,
      '质量  ' +
        (facts.density ? numberLabel(facts.density * 1000 * sideMeters ** 3) + ' kg' : '待定'),
    );
    label(
      ctx,
      panelX,
      cy + 36,
      '离子  ' +
        (facts.ionDensity
          ? '约 ' + numberLabel(facts.ionDensity * sideMeters ** 3) + ' 个'
          : '待定'),
    );
  } else {
    label(
      ctx,
      panelX,
      cy + edge * 0.83,
      '体元边长  ' +
        metricLength(sideMeters) +
        '  ·  质量  ' +
        (facts.density ? numberLabel(facts.density * 1000 * sideMeters ** 3) + ' kg' : '待定'),
      '#9cb3bd',
      10,
    );
  }
}
function chooseIon(roll, weights) {
  let sum = 0;
  for (let i = 0; i < weights.length; i++) {
    sum += weights[i];
    if (roll < sum) return ids[i];
  }
  return ids.at(-1);
}
function bead(ctx, x, y, r, color, bright = 1) {
  if (r < 2.4) {
    circle(ctx, x, y, r, alpha(color, bright));
    return;
  }
  const g = ctx.createRadialGradient(x - r * 0.33, y - r * 0.39, r * 0.03, x, y, r);
  g.addColorStop(0, alpha('#fff7e8', bright));
  g.addColorStop(0.29, alpha(color, bright));
  g.addColorStop(0.78, alpha(color, bright * 0.64));
  g.addColorStop(1, alpha(color, bright * 0.16));
  circle(ctx, x, y, r, g);
}
function ionSlice(ctx, facts, view) {
  const { w, h, cx, cy, project, fov } = view;
  if (!facts.spacingM) return;
  const step = (w * facts.spacingM) / fov;
  // A body-centred cubic cell contains two sites, so its edge is 2^(1/3) n^(-1/3).
  const lattice = facts.crystalline,
    unit = lattice ? Math.cbrt(2) : 1;
  const bound = Math.min(24, Math.ceil(Math.hypot(w, h) / (2 * step * unit)) + 4);
  const depthCut = 1.55;
  const dots = [];
  for (let k = -bound; k <= bound; k++)
    for (let j = -bound; j <= bound; j++)
      for (let i = -bound; i <= bound; i++) {
        const sites = lattice ? 2 : 1;
        for (let site = 0; site < sites; site++) {
          if (!view.inspection && !i && !j && !k && !site) continue;
          const pos = (v, n) => unit * (v + (lattice ? site * 0.5 : hash(i, j, k, n) - 0.5));
          const p = project(pos(i, 1), pos(j, 2), pos(k, 3));
          if (Math.abs(p.z) > depthCut) continue;
          const x = cx + step * p.x,
            y = cy - step * p.y;
          if (x < 0 || x > w || y < 0 || y > h) continue;
          const id = chooseIon(hash(i, j, k, 7 + site), facts.ionWeights);
          dots.push({ x, y, z: p.z, id });
        }
      }
  dots.sort((a, b) => a.z - b.z);
  const radius = clamp(step * 0.09, 1.3, 9);
  for (const dot of dots) {
    const depth = clamp((dot.z + depthCut) / (2 * depthCut), 0, 1);
    bead(
      ctx,
      dot.x,
      dot.y,
      radius * (0.7 + 0.3 * depth),
      isotopes[dot.id].color,
      0.24 + 0.74 * depth,
    );
  }
  if (lattice && step > 12 && step < w * 0.36) {
    ctx.setLineDash([3, 5]);
    // Lines outline a single conventional cell, rather than chemical bonds.
    for (let mask = 0; mask < 8; mask++) {
      const xyz = [mask & 1, (mask >> 1) & 1, (mask >> 2) & 1];
      const a = project(...xyz.map((c) => c * unit));
      for (let j = 0; j < 3; j++)
        if (!xyz[j]) {
          const other = [...xyz];
          other[j] = 1;
          const b = project(...other.map((c) => c * unit));
          line(
            ctx,
            cx + a.x * step,
            cy - a.y * step,
            cx + b.x * step,
            cy - b.y * step,
            '#a8dce2c2',
            1.05,
          );
        }
    }
    ctx.setLineDash([]);
    if(view.inspection){
      const center=project(unit*.5,unit*.5,unit*.5);
      ctx.strokeStyle='#c7eff2';ctx.lineWidth=1;
      ctx.beginPath();ctx.arc(cx+center.x*step,cy-center.y*step,4.6,0,tau);ctx.stroke();
    }
  }
  // Neutralizing electrons are delocalized; no electron orbital paths are drawn.
  if (dots.length && !view.inspection) {
    bead(ctx, cx, cy, radius * 1.24, isotopes[facts.species].color, 1);
  }
}
function drawBulkInspection(ctx,facts,view,kind,high) {
  const {w,h,fov,project}=view;
  const left=Math.round(w*.45), gap=10;
  const x=left+gap,y=64,pw=w-x-13,ph=Math.max(72,h-124);
  const icx=x+pw*.5,icy=y+ph*.51;
  const ccx=left*.5,ccy=y+ph*.48, edgePx=Math.min(left*.53,ph*.54,152);
  const texture=kind?phaseTexture(kind,high):null;
  const side=sampleCube(ctx,facts,{...view,cx:ccx,cy:ccy,edgePx,inspection:true,texture});
  const point={x:ccx+edgePx*.23,y:ccy-edgePx*.08};
  ctx.strokeStyle='#d9e4c4';ctx.lineWidth=1;
  ctx.strokeRect(point.x-5,point.y-5,10,10);
  if(facts.spacingM){
    ctx.setLineDash([3,4]);line(ctx,point.x+5,point.y,x,icy,'#d9e4c48d');ctx.setLineDash([]);
  }
  label(ctx,ccx,61,'连续介质取样','#deebee',11,'center');
  label(ctx,ccx,Math.min(h-60,ccy+edgePx*.89),'边长 '+metricLength(side),'#b8ccda',10,'center');
  if(facts.density)
    label(ctx,ccx,Math.min(h-46,ccy+edgePx*.89+15),numberLabel(facts.density*1000*side**3)+' kg','#b8ccda',10,'center');
  ctx.fillStyle='#0c1520';ctx.fillRect(x,y,pw,ph);
  if(texture){
    ctx.save(); ctx.beginPath();ctx.rect(x+1,y+1,pw-2,ph-2);ctx.clip();
    const zoom=Math.max(pw/texture.width,ph/texture.height);
    const tw=texture.width*zoom,th=texture.height*zoom;
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(texture,x+(pw-tw)/2,y+(ph-th)/2,tw,th);
    ctx.fillStyle='#0b131ee8';ctx.fillRect(x,y,pw,23);
    label(ctx,x+8,y+12,'推测纹路 · 无物理标尺','#ebf2f5',pw<181?9.5:11);
    ctx.restore();
  }else if(facts.spacingM){
    ctx.save();ctx.beginPath();ctx.rect(x+1,y+1,pw-2,ph-2);ctx.clip();
    ctx.translate(x,y);
    const insetFov=facts.spacingM*(pw<210?8:10);
    const small={w:pw,h:ph,cx:pw*.5,cy:ph*.51,fov:insetFov,project,inspection:true};
    if(view.electrons){
      const g=gradient(ctx,small.cx,small.cy,Math.max(pw,ph)*.67,[[0,'#426c9b72'],[.63,'#304d7b42'],[1,'#1b2c4d18']]);
      ctx.fillStyle=g;ctx.fillRect(0,0,pw,ph);
    }
    ionSlice(ctx,facts,small);
    ctx.fillStyle='#0b131edb';ctx.fillRect(0,0,pw,21);ctx.fillRect(0,ph-32,pw,32);
    label(ctx,7,11,'离子放大窗 · 独立标尺','#e3edf8',pw<181?9:11);
    scaleBar(ctx,small);
    ctx.restore();
  }else{
    label(ctx,icx,icy,'没有离子数密度数据','#c6d3db',10,'center');
  }
  ctx.strokeStyle='#4d6378';ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,pw-1,ph-1);
  label(ctx,icx,h-48,kind?textureStyles[kind].title:facts.crystalline?'虚线：晶胞 · 圆圈：体心':facts.spacingM?'离子点经放大 · 示意配色':'不补画未知结构','#b4c7d4',10,'center');
}
function nucleusConstituents(a) {
  if (a === 1) return [[0, 0, 0, true]];
  if (a === 4)
    return [
      [1, 1, 1, true],
      [-1, -1, 1, false],
      [-1, 1, -1, true],
      [1, -1, -1, false],
    ].map(([x, y, z, isP]) => [x * 0.37, y * 0.37, z * 0.37, isP]);
  const points = [];
  // Schematic two-shell arrangement presents the exact nucleon counts.
  // No classical positions or spatial density distribution are inferred from RMS alone.
  const inner = a === 16 ? 4 : 2,
    angle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < a; i++) {
    const inShell = i < inner,
      n = inShell ? inner : a - inner,
      j = inShell ? i : i - inner;
    const z = 1 - (2 * (j + 0.5)) / n,
      r = inShell ? 0.34 : 0.88;
    const q = Math.sqrt(1 - z * z) * r,
      az = j * angle + (inShell ? 0.7 : 0);
    points.push([Math.cos(az) * q, z * r, Math.sin(az) * q, i % 2 === 0]);
  }
  return points;
}
const nucleons = Object.fromEntries(ids.map((id) => [id, nucleusConstituents(isotopes[id].a)]));
function selectedNucleus(ctx, facts, view) {
  const { w, h, cx, cy, fov, project } = view;
  const rr = ((facts.rmsRadiusFm * 1e-15) / fov) * w;
  const nucleus = isotopes[facts.species];
  const locator = clamp(12 + rr * 0.6, 12, 31);
  if (rr < 9) {
    const marker = Math.max(1.6, rr);
    circle(ctx, cx, cy, marker, nucleus.color);
    ctx.strokeStyle = alpha(nucleus.color, 0.85);
    ctx.lineWidth = 1;
    for (let q = 0; q < 4; q++) {
      ctx.beginPath();
      ctx.arc(cx, cy, locator, (q * Math.PI) / 2 + 0.1, (q * Math.PI) / 2 + 0.75);
      ctx.stroke();
    }
    label(ctx, cx + locator + 5, cy - locator - 3, nucleus.symbol, '#f0e4ce', 13);
    return;
  }
  // A Gaussian charge-density illustration sets <r²> = 3 σ². Only the RMS
  // scale is measured; the actual isotope-specific radial profile is not fitted here.
  const sigma = rr / Math.sqrt(3);
  const g = gradient(ctx, cx, cy, 3.4 * sigma, [
    [0, '#ffb47958'],
    [0.28, '#c7877142'],
    [0.58, '#8a7f9c24'],
    [0.8, '#6c8aaa12'],
    [1, '#6c8aaa00'],
  ]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const beadRadius = rr * (nucleus.a === 1 ? 0.78 : nucleus.a === 4 ? 0.42 : 0.3);
  const showLocations = nucleus.a > 1;
  if (showLocations) {
    const points = nucleons[facts.species]
      .map(([x, y, z, proton]) => ({ ...project(x, y, z), proton }))
      .sort((a, b) => a.z - b.z);
    for (const p of points) {
      const radius = beadRadius * (0.97 + 0.04 * p.z);
      const x = cx + p.x * rr,
        y = cy - p.y * rr;
      if (x + radius < 0 || x - radius > w || y + radius < 0 || y - radius > h) continue;
      bead(ctx, x, y, radius, p.proton ? orange : ice, 0.72 + (0.23 * (p.z + 1)) / 2);
      if (radius >= 18 && x > 23 && x < w - 23 && y > 55 && y < h - 65)
        label(
          ctx,
          x,
          y,
          p.proton ? 'p⁺' : 'n',
          '#131e2c',
          clamp(radius * 0.48, 12, 19),
          'center',
          mono,
        );
    }
  } else {
    const proton = gradient(ctx, cx, cy, rr * 1.5, [
      [0, '#ffcf8e'],
      [0.22, '#ffae6bd9'],
      [0.62, '#ed80526b'],
      [1, '#df715000'],
    ]);
    circle(ctx, cx, cy, 1.5 * rr, proton);
    label(ctx, cx, cy, 'p⁺', '#402d22', clamp(rr * 0.45, 12, 32), 'center', mono);
  }
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = '#f3d0acaa';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, rr, 0, tau);
  ctx.stroke();
  ctx.setLineDash([]);
  if (rr < Math.min(w * 0.33, h * 0.33)) {
    const ax = cx + 0.7 * rr,
      ay = cy - 0.714 * rr;
    const toX = Math.min(w - 70, ax + Math.max(18, rr * 0.36)),
      toY = Math.max(42, ay - Math.min(18, rr * 0.32));
    line(ctx, ax, ay, toX, toY, '#d9bd9d9a');
    label(ctx, toX + 3, toY, 'r rms', '#f0d6b5', 10, 'left', mono);
  }
}
function scaleBar(ctx, view) {
  const max = view.w < 410 ? 68 : 100;
  const wanted = (max * view.fov) / view.w;
  const d = 10 ** Math.floor(Math.log10(wanted));
  const digit = [5, 2, 1].find((x) => x * d <= wanted) ?? 1;
  const physical = digit * d,
    len = (physical / view.fov) * view.w,
    x = view.w - 14,
    y = view.h - 13;
  line(ctx, x - len, y, x, y, '#c4d0d6');
  line(ctx, x - len, y - 4, x - len, y + 1, '#c4d0d6');
  line(ctx, x, y - 4, x, y + 1, '#c4d0d6');
  label(ctx, x - len / 2, y - 11, metricLength(physical), '#c8d3da', 10, 'center', mono);
}
function nucleusInset(ctx, facts, view) {
  const rr = ((facts.rmsRadiusFm * 1e-15) / view.fov) * view.w;
  if (rr < Math.min(view.w, view.h) * 0.42) return;
  const size = clamp(view.w * 0.16, 67, 98),
    x = view.w - size - 14,
    y = 55;
  ctx.fillStyle = '#101a23ed';
  ctx.fillRect(x, y, size, size + 18);
  ctx.strokeStyle = '#475763';
  ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size + 17);
  const r = size * 0.29,
    cx = x + size / 2,
    cy = y + size / 2;
  const small = {
    ...view,
    w: size,
    h: size,
    cx: size / 2,
    cy: size / 2,
    fov: (facts.rmsRadiusFm * 1e-15 * size) / r,
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 1, y + 1, size - 2, size - 2);
  ctx.clip();
  ctx.translate(x, y);
  selectedNucleus(ctx, facts, small);
  ctx.restore();
  const boxW = (view.w / rr) * r,
    boxH = (view.h / rr) * r;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 1, y + 1, size - 2, size - 2);
  ctx.clip();
  ctx.strokeStyle = '#acd8c4';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - boxW * 0.5, cy - boxH * 0.5, boxW, boxH);
  ctx.restore();
  label(ctx, cx, y + size + 6, '全核定位框', '#b4c7cf', 10, 'center');
}
function draw(ctx, w, h, model, angles, high=false) {
  const facts = materialFacts(model);
  const fov = 10 ** model.logMeters;
  const kind=facts.mode==='bulk'&&model.display!=='particles' ? phaseTextureKind(facts,model.sample) : null;
  const view = {
    w,
    h,
    cx: w * (w < 430 ? 0.49 : 0.45),
    cy: h * 0.49,
    project: rotation(...angles),
    fov,
    electrons: model.electrons!==false,
  };
  const { cx, cy } = view;
  const ionWidths = facts.spacingM ? fov / facts.spacingM : null;
  const large =
    ionWidths === null
      ? clamp((model.logMeters + 12.0) / 0.6, 0, 1)
      : clamp((Math.log10(ionWidths) - 0.99) / 0.4, 0, 1);
  const nuclearRadius = ((facts.rmsRadiusFm * 1e-15) / fov) * w;
  const isNuclear = facts.mode === 'nuclear';
  const tone = isNuclear ? '#987f86' : '#627681';
  background(ctx, w, h, cx, cy, tone);
  if (facts.mode==='bulk') {
    drawBulkInspection(ctx,facts,view,kind,high);
  } else if (large > 0) {
    ctx.save();
    ctx.globalAlpha = large;
    sampleCube(ctx, facts, view);
    ctx.restore();
  }
  if (facts.mode!=='bulk' && large < 1) {
    ctx.save();
    ctx.globalAlpha = 1 - large;
    if(view.electrons&&!isNuclear&&facts.spacingM){
      ctx.fillStyle=gradient(ctx,cx,cy,Math.max(w,h)*.55,[[0,'#426c9b58'],[.6,'#284d8543'],[1,'#263b6b00']]);
      ctx.fillRect(0,0,w,h);
    }
    ionSlice(ctx, facts, view);
    selectedNucleus(ctx, facts, view);
    ctx.restore();
  }
  if (isNuclear) nucleusInset(ctx, facts, view);
  const title = isNuclear
    ? facts.speciesLabel + ' · 原子核结构'
    : large > 0.5
      ? kind ? '中心物质 · 推测材质' : '中心物质 · 连续介质'
      : facts.crystalline
        ? '中心固相 · 晶格示意'
        : '局部等离子体 · 离子薄层';
  const sub = isNuclear ? '均方根电荷半径  ' + facts.rmsRadiusFm + ' fm' : facts.phase;
  ctx.fillStyle = '#0a1117c9';
  ctx.fillRect(0, 0, w, 48);
  label(ctx, 14, 15, title, '#e0e7e9', 12);
  label(ctx, 14, 34, sub, '#9eafb8', 10);
  let legend;
  if (isNuclear)
    legend = nuclearRadius < 9 ? '十字标记定位选定核素' : '橙色 p⁺ 质子  ·  蓝色 n 中子';
  else if (large > 0.5)
    legend = kind?'推测纹路与色调 · 非实拍':facts.density ? '左：体元主标尺 · 右：离子近观' : '密度未定 · 体元几何示意';
  else if (facts.crystalline) legend = '晶胞虚线 · 碳青色 / 氧紫色 · 电子背景蓝色';
  else legend = '离子点径放大 · 电子背景蓝色';
  const legendWidth = w < 410 ? w - 109 : w - 150;
  ctx.fillStyle = '#0a1117db';
  ctx.fillRect(0, h - 35, w, 35);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, h - 35, legendWidth, 35);
  ctx.clip();
  label(ctx, 14, h - 18, legend, '#b8c6d0', w < 410 ? 9.5 : 10.5);
  ctx.restore();
  scaleBar(ctx, view);
  return facts;
}

export function createMaterialView(container, { onZoom } = {}) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab;background:#091017';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  container.append(canvas);
  const reference = document.createElement('a');
  reference.textContent = '数据来源 ↗';
  reference.target = '_blank';
  reference.rel = 'noreferrer';
  reference.style.cssText =
    'position:absolute;right:12px;top:10px;background:#101a20d9;color:#c1cbd2;border:1px solid #37464f;border-radius:4px;padding:3px 6px;font:10px/1.5 system-ui,sans-serif';
  container.append(reference);
  let model = { logMeters: 0, stageIndex: 0, sample: {} },
    rotationAngles = [0.47, 0.21],
    raf = 0,
    destroyed = false;
  let lastLabel = '';
  function paint() {
    raf = 0;
    if (destroyed || !canvas.clientWidth || !canvas.clientHeight) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(devicePixelRatio || 1, 3, Math.sqrt(5000000/(w*h)));
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(width/w, 0, 0, height/h, 0, 0);
    const facts = draw(ctx, w, h, model, rotationAngles);
    const src =
      facts.mode === 'nuclear'
        ? facts.radiusSource
        : { label: model.sample?.provenance, url: model.sample?.sourceUrl };
    reference.href = src.url || materialSources.crystallization.url;
    reference.title = src.label || '碳氧物质结晶模型';
    const kind=facts.mode==='bulk'&&model.display!=='particles'?phaseTextureKind(facts,model.sample):null;
    const summary = facts.phase + '，视场宽 ' + metricLength(10 ** model.logMeters) + '。'
      + (kind ? textureStyles[kind].description : facts.observation);
    if (summary !== lastLabel) {
      canvas.setAttribute('aria-label', summary);
      lastLabel = summary;
    }
  }
  function invalidate() {
    if (!raf && !destroyed) raf = requestAnimationFrame(paint);
  }
  const observer = new ResizeObserver(invalidate);
  observer.observe(canvas);
  const events = new AbortController(),
    pointers = new Map();
  const listen = (name, fn, options = {}) =>
    canvas.addEventListener(name, fn, { ...options, signal: events.signal });
  const getPoint = (e) => ({ x: e.clientX, y: e.clientY });
  const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  listen('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, getPoint(e));
    canvas.style.cursor = 'grabbing';
    canvas.focus({ preventScroll: true });
  });
  listen('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const next = getPoint(e);
    if (pointers.size === 1) {
      rotationAngles = [
        rotationAngles[0] + (next.x - prev.x) * 0.01,
        clamp(rotationAngles[1] + (prev.y - next.y) * 0.008, -1.5, 1.5),
      ];
      invalidate();
    } else if (pointers.size === 2 && onZoom) {
      const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
      const before = distance(prev, other),
        after = distance(next, other);
      if (before > 5 && after > 5) onZoom(Math.log10(before / after));
    }
    pointers.set(e.pointerId, next);
  });
  const release = (e) => {
    pointers.delete(e.pointerId);
    canvas.style.cursor = pointers.size ? 'grabbing' : 'grab';
  };
  listen('pointerup', release);
  listen('pointercancel', release);
  listen('lostpointercapture', release);
  listen(
    'wheel',
    (e) => {
      if (!onZoom) return;
      e.preventDefault();
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1);
      onZoom(clamp(px * 0.002, -0.8, 0.8));
    },
    { passive: false },
  );
  listen('keydown', (e) => {
    const increments = {
      ArrowLeft: [-0.12, 0],
      ArrowRight: [0.12, 0],
      ArrowUp: [0, 0.12],
      ArrowDown: [0, -0.12],
    };
    if (increments[e.key]) {
      e.preventDefault();
      rotationAngles[0] += increments[e.key][0];
      rotationAngles[1] = clamp(rotationAngles[1] + increments[e.key][1], -1.5, 1.5);
      invalidate();
    } else if (onZoom && ['+', '=', '-'].includes(e.key)) {
      e.preventDefault();
      onZoom(e.key === '-' ? 0.25 : -0.25);
    }
  });
  return {
    getRotation() { return [...rotationAngles]; },
    setRotation(yaw,pitch) {
      rotationAngles=[yaw,pitch];
      invalidate();
    },
    update(next) {
      if (Number.isFinite(next.logMeters))
        model = { ...model, ...next, logMeters: clamp(next.logMeters, -15, 11.5) };
      invalidate();
    },
    async exportPng() {
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)throw new Error('No visible material view');
      const dpr=Math.min(3840/Math.max(w,h),Math.sqrt(8300000/(w*h)));
      const target=document.createElement('canvas');
      target.width=Math.round(w*dpr);target.height=Math.round(h*dpr);
      const ctx=target.getContext('2d');ctx.setTransform(target.width/w,0,0,target.height/h,0,0);
      draw(ctx,w,h,model,rotationAngles,true);
      const blob=await new Promise(resolve=>target.toBlob(resolve,'image/png'));
      return {blob,width:target.width,height:target.height};
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      events.abort();
      canvas.remove();
      reference.remove();
    },
  };
}
