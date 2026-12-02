import { Vector3 } from './vendor/three.module.min.js';
import { hues, ids, TAU, clamp } from './space-math.js';

// Orthographic ray/sphere and ray/ring intersections, used if WebGL2 is unavailable.
export function createSoftware(atlases,invalidate) {
  const cache=new Map(), pending=new Set(), failed=new Set(), tile=document.createElement('canvas');
  const tileCtx=tile.getContext('2d');
  let live=true;
  const defaults=hues.map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)));
  function lookup(url) {
    if(!url||failed.has(url)) return null;
    if(cache.has(url)) return cache.get(url);
    if(!pending.has(url)) {
      pending.add(url);
      const img=new Image();
      img.onload=()=>{
        pending.delete(url); if(!live) return;
        const c=document.createElement('canvas');
        c.width=Math.min(4096,img.naturalWidth); c.height=Math.max(1,Math.round(c.width*img.naturalHeight/img.naturalWidth));
        const ctx=c.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(img,0,0,c.width,c.height);
        cache.set(url,ctx.getImageData(0,0,c.width,c.height));invalidate();
      };
      img.onerror=()=>{pending.delete(url);failed.add(url);};img.src=url;
    }
    return null;
  }
  function draw(ctx,item,camera,view) {
    if(item.r < .3) return;
    const id=ids[item.i],saturn=id==='saturn',solar=id==='sun',body=atlases[id];
    const source=body.texture || {}, wanted=item.r*6.3;
    const level=wanted>1150?'high':wanted>465?'medium':'low';
    const map=lookup(source[level])||lookup(source.low);
    const rings=saturn?(lookup(body.ring?.[level==='low'?'low':'high'])||lookup(body.ring?.low)):null;
    const inner=body.ring?.innerRadiusRatio || 1.24,outer=body.ring?.outerRadiusRatio || 2.27;
    const factor=saturn?outer:1;
    const x=Math.max(view.x,Math.floor(item.x-item.r*factor-1)), y=Math.max(view.y,Math.floor(item.y-item.r*factor-1));
    const w=Math.min(view.x+view.w,Math.ceil(item.x+item.r*factor+1))-x, h=Math.min(view.y+view.h,Math.ceil(item.y+item.r*factor+1))-y;
    if(w<1||h<1) return;
    const s=Math.min(2,Math.max(1,720/Math.max(w,h))), nw=Math.round(w*s), nh=Math.round(h*s);
    tile.width=nw; tile.height=nh;
    const bitmap=tileCtx.createImageData(nw,nh), out=bitmap.data, q=item.frame.clone().invert();
    const relative=q.clone().multiply(camera.quaternion);
    const R=new Vector3(1,0,0).applyQuaternion(relative), U=new Vector3(0,1,0).applyQuaternion(relative), F=new Vector3(0,0,1).applyQuaternion(relative), L=item.light.clone().applyQuaternion(q);
    const base=defaults[item.i], ambient=item.overview ? .46 : .22;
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
          if(solar) {
            const k=clamp((.28*red+.55*green+.17*blue)/215,0,1);
            red=239+16*k;green=106+126*k;blue=21+119*k;shade=.84+.16*depth;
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
        out[k]=red;out[k+1]=green;out[k+2]=blue;out[k+3]=255*alpha;
      }
    }
    tileCtx.putImageData(bitmap,0,0);ctx.drawImage(tile,x,y,w,h);
  }
  return {draw,dispose(){live=false;cache.clear();}};
}
