// NASA Earth Observatory, Black Marble 2016. This is an annual night
// composite, not a real-time view or a calibrated city brightness layer.
export const nightURL=new URL('../assets/maps/night-2016.jpg',import.meta.url).href;
export function cityGlow(image,lon,lat,mu) {
  if(!image||mu>=.045)return 0;
  const x=(lon/360+.5)*image.width-.5,y=Math.max(0,Math.min(image.height-1,(.5-lat/180)*image.height-.5));
  const u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v;
  const p=4*(v*image.width+(u+image.width)%image.width);
  const q=(u+1)%image.width?4:4*(1-image.width),s=v+1<image.height?image.width*4:0;
  const d=image.data;
  const light=((1-a)*d[p]+a*d[p+q])*(1-b)+((1-a)*d[p+s]+a*d[p+s+q])*b;
  const t=Math.max(0,Math.min(1,(.045-mu)/.21));
  return 1.15*t*t*(3-2*t)*(Math.max(0,(light-3)/252)**.72);
}
