import { structureLayers, radialProfile, interiorBounds } from '../data/solar-interior.js';

export function lengthLabel(meters) {
  if (!(meters > 0)) return '—';
  const scales = [
    [1e9, '百万 km'],
    [1e3, 'km'],
    [1, 'm'],
    [1e-2, 'cm'],
    [1e-3, 'mm'],
    [1e-6, 'μm'],
    [1e-9, 'nm'],
    [1e-12, 'pm'],
    [1e-15, 'fm'],
  ];
  const [unit, label] = scales.find(([value]) => meters >= value) ?? scales.at(-1);
  return (
    new Intl.NumberFormat('zh-CN', { maximumSignificantDigits: 3 }).format(meters / unit) +
    ' ' +
    label
  );
}

export function createRadialView(host, { onPick }) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', '通过恒星中心的平面切片。点击剖面选择壳层。');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none';
  host.append(canvas);
  const ctx = canvas.getContext('2d');
  let current = null,
    projection = null;
  function paint() {
    if (!current || host.hidden || !host.clientWidth) return;
    const { sample, radiusM, widthM, probe } = current;
    const w = host.clientWidth,
      h = host.clientHeight,
      dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cx = w * 0.48,
      cy = h * 0.51,
      pxPerM = w / widthM,
      radiusPx = radiusM * pxPerM;
    projection = { cx, cy, radiusPx };
    const layers = structureLayers[sample.stageIndex];
    ctx.fillStyle = '#080e14';
    ctx.fillRect(0, 0, w, h);
    const bound = Math.hypot(w, h) * 1.3;
    // Clip large circles before rasterizing; the physical scale spans decades.
    for (const [name, edge, color] of [...layers].reverse()) {
      const r = edge * radiusPx;
      ctx.fillStyle = color;
      if (r >= bound) {
        ctx.fillRect(0, 0, w, h);
        continue;
      }
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(250,244,225,.52)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    if (sample.progress === 0) {
      // Encode the reference model's temperature only where the table is defined.
      const outer = Math.min(radiusPx * interiorBounds[1], bound);
      const inner = radiusPx * interiorBounds[0];
      if (outer > inner) {
        const thermal = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
        for (let i = 0; i <= 64; i++) {
          const t = i / 64;
          const r = Math.max(
            interiorBounds[0],
            Math.min(interiorBounds[1], (inner + t * (outer - inner)) / radiusPx),
          );
          const T = radialProfile(r).temperature;
          const heat = clamp01((Math.log10(T) - 4.9) / 2.3);
          thermal.addColorStop(
            t,
            'rgb(' +
              Math.round(60 + 194 * heat) +
              ' ' +
              Math.round(51 + 149 * heat ** 2.7) +
              ' ' +
              Math.round(57 + 52 * heat ** 4) +
              ')',
          );
        }
        ctx.beginPath();
        ctx.arc(cx, cy, outer, 0, 2 * Math.PI);
        ctx.fillStyle = thermal;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(inner, bound), 0, 2 * Math.PI);
      ctx.fillStyle = '#a89483';
      ctx.fill();
    }
    const shade = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.68);
    shade.addColorStop(0, 'rgba(13,19,23,.12)');
    shade.addColorStop(0.65, 'rgba(10,18,24,.32)');
    shade.addColorStop(1, 'rgba(7,12,18,.79)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    const meterStep = 10 ** Math.floor(Math.log10(widthM / 5));
    const step =
      meterStep * pxPerM * (widthM / meterStep > 22 ? 5 : widthM / meterStep > 10 ? 2 : 1);
    ctx.strokeStyle = 'rgba(244,236,219,.105)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    for (let x = cx % step; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = cy % step; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.fillStyle = '#121b20';
    ctx.font = '12px "Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('核心中心', cx, cy - 12);
    ctx.strokeStyle = '#24363e';
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy);
    ctx.lineTo(cx + 6, cy);
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx, cy + 6);
    ctx.stroke();
    for (const [name, edge] of layers) {
      const x = cx + edge * radiusPx;
      if (x < cx + 24 || x > w - 22) continue;
      ctx.strokeStyle = '#d5cebd';
      ctx.beginPath();
      ctx.moveTo(x, cy);
      ctx.lineTo(x - 7, cy + h * 0.12);
      ctx.stroke();
      ctx.save();
      ctx.translate(x - 6, cy + h * 0.12 + 6);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = '#182027';
      ctx.fillText(name, 0, -4);
      ctx.restore();
    }
    if (Number.isFinite(probe) && probe * radiusPx < w * 0.45) {
      const x = cx + probe * radiusPx;
      ctx.strokeStyle = '#fcf1cf';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, cy, 5, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#142027d9';
    ctx.fillRect(10, 10, Math.min(w - 20, 250), 25);
    ctx.fillStyle = '#ecf0f0';
    ctx.fillText(
      sample.progress === 0
        ? 'BS05(OP)  /  当代太阳温度场'
        : '中央剖面  /  ' + (widthM < radiusM * 0.025 ? layers[0][0] : '分层结构'),
      18,
      27,
    );
    if (sample.progress === 0) {
      const gx = w - 114,
        gy = h - 25;
      const legend = ctx.createLinearGradient(gx, 0, gx + 98, 0);
      legend.addColorStop(0, '#3c3339');
      legend.addColorStop(0.5, '#9d493c');
      legend.addColorStop(1, '#fec86d');
      ctx.fillStyle = '#142027e0';
      ctx.fillRect(gx - 5, gy - 15, 107, 32);
      ctx.fillStyle = legend;
      ctx.fillRect(gx, gy, 98, 3);
      ctx.fillStyle = '#e5e2dc';
      ctx.font = '10px Consolas,monospace';
      ctx.fillText('8×10⁴ — 1.6×10⁷ K', gx, gy - 4);
    }
    const barPx = step;
    ctx.fillStyle = '#142027d9';
    ctx.fillRect(9, h - 43, Math.max(120, barPx + 20), 34);
    ctx.fillStyle = '#d8e3e2';
    ctx.fillText(lengthLabel(barPx / pxPerM), 17, h - 24);
    ctx.strokeStyle = '#d8e3e2';
    ctx.beginPath();
    ctx.moveTo(17, h - 19);
    ctx.lineTo(17, h - 15);
    ctx.lineTo(17 + barPx, h - 15);
    ctx.lineTo(17 + barPx, h - 19);
    ctx.stroke();
  }
  let tap;
  canvas.addEventListener('pointerdown', (e) => (tap = { x: e.clientX, y: e.clientY }));
  canvas.addEventListener('pointercancel', () => (tap = null));
  canvas.addEventListener('pointerup', (e) => {
    const start = tap;
    tap = null;
    if (!projection || !start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) return;
    const box = canvas.getBoundingClientRect(),
      r =
        Math.hypot(e.clientX - box.left - projection.cx, e.clientY - box.top - projection.cy) /
        projection.radiusPx;
    if (r <= 1) onPick(r);
  });
  const observer = new ResizeObserver(paint);
  observer.observe(host);
  return {
    update(options) {
      current = options;
      paint();
    },
    destroy() {
      observer.disconnect();
      canvas.remove();
    },
  };
}
function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}
