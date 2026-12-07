// Dated NOAA-21 source color mosaic distributed by NASA GIBS.
const widths={low:1024,medium:2048,high:4096};
const order=['low','medium','high'];
const images=new Map(), loading=new Map();
export function earthColorLevel({focus=false,preview=false,zoom=1,hd=false,maxSize=4096,limited=false}={}) {
  if(!focus||preview||maxSize<1024)return null;
  if(maxSize>=4096&&!limited&&hd&&zoom>=1.52)return 'high';
  if(maxSize>=2048&&(hd||zoom>=1.52))return 'medium';
  return 'low';
}
function request(level) {
  if(images.has(level))return Promise.resolve(images.get(level));
  if(!loading.has(level)){
    loading.set(level,new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>img.naturalWidth===widths[level]&&img.naturalHeight===widths[level]/2?resolve(img):reject(new Error('Unexpected VIIRS dimensions'));
      img.onerror=()=>reject(new Error('VIIRS terrain color unavailable'));
      img.src=new URL('../assets/maps/earth-viirs-'+level+'.webp',import.meta.url).href;
    }).then(img=>{images.set(level,img);return img;}).finally(()=>loading.delete(level)));
  }
  return loading.get(level);
}
export function createEarthColorManager(invalidate) {
  let image=null, pixels=null, live=true;
  const watched=new Set(), failed=new Set();
  return {
    update(target,software=false){
      if(!target)return {};
      const index=order.indexOf(target), requested=order.slice(0,index+1).reverse().find(k=>!failed.has(k));
      if(requested&&!images.has(requested)&&!watched.has(requested)){
        watched.add(requested);
        request(requested).catch(()=>{failed.add(requested);}).finally(()=>{watched.delete(requested);if(live)invalidate();});
      }
      const chosen=order.slice(0,index+1).reverse().find(k=>images.has(k))||order.slice(index+1).find(k=>images.has(k));
      const next=images.get(chosen);
      if(!next)return {colorPending:!!requested};
      if(software&&image!==next){
        image=next;
        const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
        pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
        canvas.width=canvas.height=1;
      }
      return {colorImage:next,colorPixels:software?pixels:null,colorWidth:widths[chosen],colorPending:!!requested&&!images.has(requested)};
    },
    dispose(){live=false;image=null;pixels=null;}
  };
}

export function sampleEarthColor({width,height,data},lon,lat,out) {
  const x=(lon+180)/360*width-.5,y=Math.min(height-1,Math.max(0,(90-lat)/180*height-.5));
  const x0=Math.floor(x), y0=Math.floor(y), u=x-x0, v=y-y0;
  const c=(x0+width)%width,d=(c+1)%width,y1=Math.min(y0+1,height-1);
  const a=(y0*width+c)*4,b=(y0*width+d)*4,f=(y1*width+c)*4,g=(y1*width+d)*4;
  for(let i=0;i<4;i++){
    const near=data[a+i]*(1-u)+data[b+i]*u,far=data[f+i]*(1-u)+data[g+i]*u;
    out[i]=near+(far-near)*v;
  }
  return out;
}
