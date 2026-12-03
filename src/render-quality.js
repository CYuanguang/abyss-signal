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

export function gpuAtlasLimit(sourceWidth,wanted,hardwareLimit,coarse,hd) {
  const desired=hd ? 8192 : 2**Math.ceil(Math.log2(Math.max(wanted,2048)));
  return Math.min(sourceWidth ?? Infinity, desired, hardwareLimit, coarse?4096:8192);
}
