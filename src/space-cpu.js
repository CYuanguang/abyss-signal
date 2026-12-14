import { Vector3 } from './vendor/three.module.min.js';
import { earthPixel, prepareEarth } from './earth-surface.js';
import { EARTH_AIR_RADIUS, atmosphereScatter } from './earth-atmosphere.js';
import { createEarthReliefManager, earthReliefLevel } from './earth-relief.js';
import { createEarthColorManager, earthColorLevel } from './earth-color.js';
import { sampleSunSurface } from './sun-surface.js';
import { nightURL } from './earth-night.js';
import { atlasRequest } from './render-quality.js';
import { hues, ids, TAU, clamp } from './space-math.js';

// Orthographic ray/sphere and ray/ring intersections, used if WebGL2 is unavailable.
export function createSoftware(atlases,invalidate) {
  let earthRequested=false;
  const earthColor=createEarthColorManager(invalidate);
  const earthRelief=createEarthReliefManager(invalidate);
  const saveData=!!navigator.connection?.saveData;
  const cache=new Map(), pending=new Set(), failed=new Set(), tile=document.createElement('canvas');
  let largeBytes=0;
  const tileCtx=tile.getContext('2d');
  let live=true;
  const defaults=hues.map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)));
  function lookup(url,limit=4096) {
    if(!url||failed.has(url)) return null;
    const key=url+'@'+limit;
    if(cache.has(key)) {
      const hit=cache.get(key);cache.delete(key);cache.set(key,hit);return hit;
    }
    if(!pending.has(key)) {
      pending.add(key);
      const img=new Image();
      img.onload=()=>{
        pending.delete(key); if(!live) return;
        const c=document.createElement('canvas');
        c.width=Math.min(limit,img.naturalWidth); c.height=Math.max(1,Math.round(c.width*img.naturalHeight/img.naturalWidth));
        const ctx=c.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(img,0,0,c.width,c.height);
        const map=ctx.getImageData(0,0,c.width,c.height);
        cache.set(key,map);
        c.width=c.height=1;
        if(map.width>1536 && map.height>256) largeBytes+=map.data.byteLength;
        for(const [oldKey,old] of cache) {
          if(largeBytes<=72*1024**2) break;
          if(oldKey!==key && old.width>1536 && old.height>256) {
            largeBytes-=old.data.byteLength;cache.delete(oldKey);
          }
        }
        invalidate();
      };
      img.onerror=()=>{pending.delete(key);failed.add(url);invalidate();};img.src=url;
    }
    return null;
  }
  function draw(ctx,item,camera,view) {
    if(item.r < .3) return;
    const id=ids[item.i],saturn=id==='saturn',solar=id==='sun',body=atlases[id];
    const source=(item.useSurface?body.surfaceLayer || body.texture:body.texture) || {}, wanted=item.r*6.3;
    const level=item.hd||wanted>1150?'high':wanted>465?'medium':'low';
    const earth=id==='earth', procedural=solar||earth;
    // Keep four active atlases resident during side-by-side comparisons.
    const limit=item.focus&&!item.preview?4096:2048;
    const request=atlasRequest(source,level,limit);
    const map=procedural?null:lookup(request.url,limit)||(level==='high'&&lookup(source.medium,limit))||lookup(source.low,limit);
    const detail=source.detail && item.focus && !item.preview ? lookup(source.detail.url) : null;
    const bounds=source.detail?.bounds;
    if (earth && !earthRequested) {earthRequested=true;prepareEarth(invalidate);}
    const rgb=[0,0,0];
    const rings=saturn?(lookup(body.ring?.[level==='low'?'low':'high'])||lookup(body.ring?.low)):null;
    const inner=body.ring?.innerRadiusRatio || 1.24,outer=body.ring?.outerRadiusRatio || 2.27;
    const hasAir=earth&&item.showAtmosphere;
    const factor=saturn?outer:hasAir?EARTH_AIR_RADIUS:1;
    const x=Math.max(view.x,Math.floor(item.x-item.r*factor-1)), y=Math.max(view.y,Math.floor(item.y-item.r*factor-1));
    const w=Math.min(view.x+view.w,Math.ceil(item.x+item.r*factor+1))-x, h=Math.min(view.y+view.h,Math.ceil(item.y+item.r*factor+1))-y;
    if(w<1||h<1) return;
    const night=earth&&item.night?lookup(nightURL):null;
    const budget=item.preview?52000:item.exporting?1000000:item.moving?48000:item.hd?360000:190000;
    const s=procedural ? Math.min(1.5,Math.sqrt(budget/(w*h))) : item.moving ? Math.min(1,Math.sqrt(165000/(w*h))) : item.hd ? Math.min(2, Math.sqrt(900000/(w*h))) : Math.min(2,Math.max(1,720/Math.max(w,h)));
    const relief=earth?earthRelief.update(earthReliefLevel({radiusPx:item.r*s,zoom:item.zoom,
      focus:item.focus,near:item.closeDetail,hd:item.hd,overview:item.overview,preview:item.preview,
      maxSize:3600,software:true,saveData})):null;
    const color=earth?earthColor.update(earthColorLevel({focus:item.focus,preview:item.preview,zoom:item.zoom,hd:item.hd,maxSize:2048,limited:true}),true):null;
    const nw=Math.max(1,Math.round(w*s)), nh=Math.max(1,Math.round(h*s));
    tile.width=nw; tile.height=nh;
    const bitmap=tileCtx.createImageData(nw,nh), out=bitmap.data, q=item.frame.clone().invert();
    const relative=q.clone().multiply(camera.quaternion);
    const R=new Vector3(1,0,0).applyQuaternion(relative), U=new Vector3(0,1,0).applyQuaternion(relative), F=new Vector3(0,0,1).applyQuaternion(relative), L=item.light.clone().applyQuaternion(q);
    const base=defaults[item.i], ambient=item.overview ? .55 : night ? .095 : item.closeDetail ? .25 : .16;
    const air=[0,0,0,0], observerSun=F.dot(L), airFootprint=clamp(1.25/(item.r*s),.00018,.012);
    const density=rr=> {
      if(rr<inner||rr>outer) return 0;
      const u=(rr-inner)/(outer-inner);
      return rings ? rings.data[Math.floor(rings.width*Math.min(.999999,u))*4+Math.floor(rings.height*.5)*rings.width*4+3]/255 : .68+.12*Math.sin(rr*86);
    };
    for(let a=0,k=0;a<nh;a++) {
      const v=(item.y-y-(a+.5)/s)/item.r;
      for(let b=0;b<nw;b++,k+=4) {
        const u=(x+(b+.5)/s-item.x)/item.r, d=u*u+v*v;
        if(d>factor*factor) continue;
        const xx=u*R.x+v*U.x, yy=u*R.y+v*U.y, zz=u*R.z+v*U.z;
        let red=0, green=0, blue=0, alpha=0, depth=-Infinity;
        if(d<=1) {
          depth=Math.sqrt(1-d);
          const nx=xx+depth*F.x, ny=yy+depth*F.y, nz=zz+depth*F.z;
          const lon=(1.5-Math.atan2(nz,nx)/TAU)%1, lat=.5-Math.asin(clamp(ny,-1,1))/Math.PI;
          const p=map?4*(Math.min(map.height-1,Math.floor(lat*map.height))*map.width+Math.floor(lon*map.width)):0;
          let shade=1;
          red=map?map.data[p]:base[0];green=map?map.data[p+1]:base[1];blue=map?map.data[p+2]:base[2];
          if(map && detail && lon>=bounds[0] && lon<bounds[2] && lat>=bounds[1] && lat<bounds[3]) {
            const x=Math.min(detail.width-1,Math.floor((lon-bounds[0])*detail.width/(bounds[2]-bounds[0])));
            const y=Math.min(detail.height-1,Math.floor((lat-bounds[1])*detail.height/(bounds[3]-bounds[1])));
            const d=4*(y*detail.width+x), weight=detail.data[d+3]/255;
            red+=(detail.data[d]-red)*weight;
            green+=(detail.data[d+1]-green)*weight;
            blue+=(detail.data[d+2]-blue)*weight;
          }
          if(procedural) {
            if(solar) sampleSunSurface(nx,ny,nz,depth,item.motionSeconds,item.r,rgb);
            else earthPixel(nx,ny,nz,L.x*nx+L.y*ny+L.z*nz,depth,item.motionSeconds*.019,rgb,item.showAtmosphere,ambient,relief?.grid,L,color?.colorPixels,1/(item.r*s),night,observerSun);
            [red,green,blue]=rgb;
          } else {
            let shadow=1;
            if(saturn&&Math.abs(L.y)>.002) {
              const t=-ny/L.y;
              if(t>0) shadow-=.8*density(Math.hypot(nx+t*L.x,nz+t*L.z));
            }
            shade=ambient+(1.07-ambient)*Math.pow(Math.max(0,L.x*nx+L.y*ny+L.z*nz),.6)*shadow;
          }
          red*=shade; green*=shade; blue*=shade;alpha=1;
          if(item.grid && Math.min(Math.abs(lon*12-Math.round(lon*12)),Math.abs(lat*6-Math.round(lat*6)))<1.45/item.r){
            red=(red+160)/2;green=(green+222)/2;blue=(blue+231)/2;
          }
        }
        if(saturn && Math.abs(F.y)>1e-4) {
          const t=-yy/F.y, rx=xx+t*F.x, rz=zz+t*F.z, rr=Math.hypot(rx,rz);
          const op=t>depth?density(rr):0;
          if(op>0) {
            const ridx=rings ? (Math.floor(rings.height*.5)*rings.width+Math.floor(Math.min(.99999,(rr-inner)/(outer-inner))*rings.width))*4:0;
            const dlight=-(rx*L.x+rz*L.z);
            const sh=dlight>0 && rr*rr-dlight*dlight<1?.25:1;
            const mix=(old,primary,def)=>((old*alpha*(1-op))+(rings?rings.data[ridx+primary]:def)*sh*op)/(op+alpha*(1-op));
            red=mix(red,0,200);green=mix(green,1,181);blue=mix(blue,2,146);alpha=op+alpha*(1-op);
          }
        }
        if(hasAir&&d>.66) {
          atmosphereScatter(d,xx*L.x+yy*L.y+zz*L.z,observerSun,airFootprint,air);
          const a=air[3], over=a+alpha*(1-a);
          if(over>0) {
            const base=alpha*(1-a);
            red=(red*base+air[0]*a)/over;
            green=(green*base+air[1]*a)/over;
            blue=(blue*base+air[2]*a)/over;
            alpha=over;
          }
        }
        out[k]=red;out[k+1]=green;out[k+2]=blue;out[k+3]=255*alpha;
      }
    }
    tileCtx.putImageData(bitmap,0,0);ctx.drawImage(tile,x,y,w,h);
    return relief?{...relief,colorWidth:color?.colorWidth,colorPending:color?.colorPending}:{width:map?.width||0,target:request.width,pending:pending.has(request.url+'@'+limit),detailLoaded:Boolean(detail&&map)};
  }
  return {draw,dispose(){live=false;cache.clear();earthRelief.dispose();earthColor.dispose();}};
}
