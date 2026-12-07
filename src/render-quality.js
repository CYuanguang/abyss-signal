export function frameRatio(w,h,device,hd,gpu) {
  const native=Math.max(1,device);

  const desired=!hd ? Math.min(native,w<550?1.7:2) : gpu ? Math.min(3,Math.max(1.65,native*1.25)) : Math.min(2,Math.max(1.5,native));
  const budget=gpu?5000000:2000000;
  return Math.min(desired, Math.sqrt(budget/(w*h)), 8192/w, 8192/h);
}

export function exportRatio(w,h,gpu) {
  // Respect the viewport's aspect ratio; native offline rendering, not a resized screenshot.
  const longEdge=gpu?3840:1600;
  return Math.min(longEdge/Math.max(w,h), Math.sqrt((gpu?9000000:1440000)/(w*h)));
}

export function blackHoleExportRatio(w,h,portable=false) {
  const maxEdge=portable?3840:7680, budget=portable?8300000:33200000;
  const ratio=Math.min(maxEdge/Math.max(w,h),Math.sqrt(budget/(w*h)));
  return Math.round(w*ratio)*Math.round(h*ratio)<=budget ? ratio : ratio-(.5/Math.min(w,h))-1e-9;
}

// Prefer a pre-sized file when the renderer would downsample the original anyway.
export function atlasRequest(source, level, limit=Infinity) {
  if (level==='high' && source.compact && limit <= source.compactWidth) {
    return {url:source.compact, width:Math.min(limit,source.compactWidth), limit};
  }
  const width=level==='high'?Math.min(source.width,limit):source[level+'Width'];
  return {url:source[level], width, limit:level==='high'?limit:Infinity};
}

export function gpuAtlasLimit(sourceWidth,wanted,hardwareLimit,coarse,hd) {
  const desired=hd ? 8192 : 2**Math.ceil(Math.log2(Math.max(wanted,2048)));
  return Math.min(sourceWidth ?? Infinity, desired, hardwareLimit, coarse?4096:8192);
}
