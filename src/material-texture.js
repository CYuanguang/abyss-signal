// Procedural phase portraits, not photos, resolved turbulence, or a physical micrograph.
export function phaseTextureKind(facts,sample) {
  if (!facts.spacingM || facts.hypothetical) return null;
  if (facts.crystalline) return 'crystal';
  if (sample?.branch === 'bedard') return 'liquid';
  return 'plasma';
}
export const textureStyles = Object.freeze({
  plasma:{title:'弥散光雾 · 无固定轮廓', swatch:'linear-gradient(34deg,#573640,#b87d67,#ffe9d2)', description:'用浅金白光雾和柔和的不规则细纹表现高温电离物质，没有固体表面或固定纹路。亮线不是磁力线，也不是实际测得的流动。'},
  liquid:{title:'深青流纹 · 无固定晶界', swatch:'linear-gradient(34deg,#163149,#568f97,#bbc8ce)', description:'用深青、石墨灰和细薄的卷曲流纹表现液态离子流体的无序。流纹是视觉类比，不是白矮星核心的流体模拟，也不是碳氧条带。'},
  crystal:{title:'银灰晶面 · 规则排列的示意', swatch:'linear-gradient(34deg,#233849,#638c9c,#bda9c8,#dfedf0)', description:'用银灰、淡蓝紫的棱面和细纹表现结晶态的有序。画中的晶面大小、晶界、反光和颜色都是推测性表现，不代表实际晶粒尺寸，不是钻石。'},
});
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
const lerp=(a,b,t)=>a+(b-a)*t;
function hash(i,j,s){
  let n=Math.imul(i+8917,374761393)^Math.imul(j+3371,668265263)^Math.imul(s+19,1274126177);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function noise(x,y,s){
  const i=Math.floor(x),j=Math.floor(y);
  let a=x-i,b=y-j;
  a=a*a*(3-2*a);b=b*b*(3-2*b);
  return lerp(lerp(hash(i,j,s),hash(i+1,j,s),a),lerp(hash(i,j+1,s),hash(i+1,j+1,s),a),b);
}
function fb(x,y,s){
  return .58*noise(x,y,s)+.26*noise(x*2.02+5,y*2.02-3,s)+.11*noise(x*4.1-3,y*4.1,s)+.05*noise(x*8.3,y*8.3-5,s);
}
const palettes={
  plasma:[[29,21,34],[88,48,59],[160,91,74],[221,158,119],[255,231,202]],
  liquid:[[11,23,35],[23,49,64],[42,82,96],[112,145,146],[203,211,208]],
  crystal:[[18,30,44],[48,68,91],[87,116,140],[149,171,188],[222,229,235]],
};
const grains=Array.from({length:64},(_,i)=>{
  const x=i%8-1,y=(i>>3)-1;
  return [x+.17+hash(x,y,32)*.66,y+.17+hash(x,y,33)*.66,hash(x,y,34),hash(x,y,35)];
});
export function texturePixels(kind,w,h){
  if (!Object.hasOwn(palettes,kind)||!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1)
    throw new RangeError('Unknown phase or invalid raster');
  const px=new Uint8ClampedArray(w*h*4), pal=palettes[kind];
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
    const u=(i+.5)/w,v=(j+.5)/h;
    const x=u*5.1,y=v*4.4;
    const f=fb(x*.88+2,y*.88-3,21);
    const d=fb(x+7,y-8,15)-.5;
    let t,tint=0;
    if(kind==='plasma'){
      const c=fb(x+3*d,y+2.1*(f-.5),51);
      const fine=noise(x*29+4*c,y*31,29)-.5;
      const fil=Math.exp(-Math.abs(c-.55)*20);
      const soft=fb(x*2.2+3*f,y*1.8-3*d,8);
      t=.11+f*.39+c*.29+fil*.11+soft*.19+fine*.043;
      t+=.095*Math.exp(-8*((u-.33)**2+(v-.42)**2));
    }else if(kind==='liquid'){
      const bend=fb(x*1.7+2*d,y*1.36-1.8*f,45);
      const c=fb(x+5*(bend-.5),y+3*d,40);
      const ribs=Math.pow(.5+.5*Math.sin(26*c+1.1*x-.73*y+2.2*bend),5);
      const streak=fb(x*2+2*c,y*5.5+3*d,31);
      t=.09+.57*c+.16*streak+.13*ribs;
      tint=.35*(f-.5);
    }else{
      const gx=u*5.65,gy=v*5.45;
      let first=1e6,second=1e6,cell=grains[0];
      const ix=Math.floor(gx)+1,iy=Math.floor(gy)+1;
      for(let yy=iy-1;yy<=iy+1;yy++)for(let xx=ix-1;xx<=ix+1;xx++){
        const g=grains[yy*8+xx];
        const r=(g[0]-gx)**2+(g[1]-gy)**2;
        if(r<first){second=first;first=r;cell=g;}else if(r<second)second=r;
      }
      const angle=cell[2]*Math.PI;
      const s=(gx-cell[0])*Math.cos(angle)+(gy-cell[1])*Math.sin(angle);
      const edge=Math.exp(-Math.max(0,second-first)*15);
      const rib=Math.pow(.5+.5*Math.sin(s*78+5*f),5);
      const facet=((gx-cell[0])*.9+(cell[1]-gy)*.8)*.17;
      t=.23+.46*cell[3]+facet+.12*rib+.10*f-.17*edge;
      tint=(cell[2]-.52)*.42;
    }
    const vignette=.9+.1*Math.max(0,1-2*((u-.38)**2+(v-.4)**2));
    t=clamp(t*vignette+(hash(i,j,77)-.5)*.025);
    const p=t*(pal.length-1),a=Math.min(pal.length-2,Math.floor(p)),b=p-a;
    px[k]=lerp(pal[a][0],pal[a+1][0],b)+45*tint;
    px[k+1]=lerp(pal[a][1],pal[a+1][1],b)-12*tint;
    px[k+2]=lerp(pal[a][2],pal[a+1][2],b)+33*tint;
    px[k+3]=255;
  }
  return px;
}
const cache=new Map();
export function phaseTexture(kind,high=false){
  const width=high?1536:768,height=Math.round(width*2/3);
  const key=kind+':'+width;
  if(!cache.has(key)){
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d'), img=ctx.createImageData(width,height);
    img.data.set(texturePixels(kind,width,height));ctx.putImageData(img,0,0);
    cache.set(key,canvas);
    if(cache.size>4)cache.delete(cache.keys().next().value);
  }
  return cache.get(key);
}
