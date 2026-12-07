// Global ETOPO elevation in metres. Row zero is north and cells are pixel-centred.
const sizes = {base:[1800,900], medium:[3600,1800], detail:[7200,3600]};
const pending = new Map(), ready = new Map();

async function decode(level) {
  const response = await fetch(new URL('../data/earth-relief/' + level + '.bin', import.meta.url));
  if (!response.ok) throw new Error('ETOPO ' + level + ': HTTP ' + response.status);
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if(bytes.byteLength<12) throw new Error('Truncated ETOPO grid');
  const width = header.getUint32(4, true), height = header.getUint32(8, true);
  const count = width * height;
  if (header.getUint32(0, false) !== 0x45524831 || width !== sizes[level][0] ||
      height !== sizes[level][1] || bytes.byteLength !== 12 + 2 * count)
    throw new Error('Invalid ETOPO ' + level + ' grid');

  const packed = new Uint8Array(2 * count);
  const highOffset = 12 + count;
  let checkpoint = performance.now();
  for (let r = 0, i = 0; r < height; r++) {
    let elevation = 16384;
    for (let c = 0; c < width; c++, i++) {
      elevation = (elevation + bytes[12 + i] + (bytes[highOffset + i] << 8)) & 65535;
      packed[i * 2] = elevation >>> 8;
      packed[i * 2 + 1] = elevation & 255;
    }
    if ((r & 31) === 31 && performance.now() - checkpoint > 8) {
      // Yield periodically so dragging the model stays responsive during HD loading.
      await new Promise(resolve => setTimeout(resolve, 0));
      checkpoint = performance.now();
    }
  }
  return {width,height,packed};
}

export function loadEarthRelief(level='base') {
  if (!Object.hasOwn(sizes, level)) return Promise.reject(new RangeError('Unknown relief level'));
  if (ready.has(level)) return Promise.resolve(ready.get(level));
  if (!pending.has(level)) {
    pending.set(level, decode(level).then(grid=>{ready.set(level,grid);pending.delete(level);return grid;}).catch(error => {
      pending.delete(level);
      throw error;
    }));
  }
  return pending.get(level);
}

export function sampleEarthElevation(grid, longitudeDeg, latitudeDeg) {
  const {width,height,packed} = grid;
  const x = ((longitudeDeg + 180) / 360) * width - .5;
  const y = Math.min(height - 1, Math.max(0, ((90 - latitudeDeg) / 180) * height - .5));
  const left = Math.floor(x), top = Math.floor(y), dy = y - top, dx = x - left;
  const x0 = ((left % width) + width) % width, x1 = (x0 + 1) % width;
  const y1 = Math.min(height - 1, top + 1);
  const a = 2 * (top * width + x0), b = 2 * (top * width + x1);
  const c = 2 * (y1  * width + x0), d = 2 * (y1  * width + x1);
  const v0 = packed[a] * 256 + packed[a + 1], v1 = packed[b] * 256 + packed[b + 1];
  const v2 = packed[c] * 256 + packed[c + 1], v3 = packed[d] * 256 + packed[d + 1];
  return ((1 - dx) * v0 + dx * v1) * (1 - dy) + ((1 - dx) * v2 + dx * v3) * dy - 16384;
}


const levels=['base','medium','detail'];
export function earthReliefLevel({radiusPx=0,zoom=1,near=false,focus=false,preview=false,
  overview=false,hd=false,maxSize=Infinity,constrained=false,saveData=false,software=false}={}) {
  if (preview || (!focus && radiusPx<28) || maxSize<sizes.base[0]) return null;
  if (overview || !focus || (saveData && !hd)) return 'base';
  const close=near || zoom>=1.52;
  if (!software&&!constrained&&maxSize>=sizes.detail[0]&&radiusPx>=360&&
      ((close&&hd)||radiusPx>=900)) return 'detail';
  if (maxSize>=sizes.medium[0]&&(close||hd||radiusPx>=260)) return 'medium';
  return 'base';
}

// Keep a finished lower tier visible while the requested one arrives. Only the
// current target (or its fallback after an error) is requested, never all three.
export function createEarthReliefManager(invalidate) {
  const watching=new Set(), failed=new Set();
  let live=true;
  return {
    update(targetLevel) {
      if(!targetLevel) return {width:0,target:0,pending:false,level:null,targetLevel:null,grid:null};
      const index=levels.indexOf(targetLevel);
      let request=index;
      while(request>=0&&failed.has(levels[request])) request--;
      const requested=levels[request];
      if(requested&&!ready.has(requested)&&!watching.has(requested)) {
        watching.add(requested);
        loadEarthRelief(requested).then(()=>{},()=>{failed.add(requested);})
          .finally(()=>{watching.delete(requested);if(live)invalidate();});
      }
      let level=levels.slice(0,index+1).reverse().find(name=>ready.has(name));
      if(!level) level=levels.slice(index+1).find(name=>ready.has(name));
      const grid=ready.get(level)||null;
      return {width:grid?.width||0,target:sizes[targetLevel][0],pending:!!requested&&!ready.has(requested),
        level:level||null,targetLevel,grid};
    },
    dispose(){live=false;}
  };
}

// Return elevation and its two derivatives in metres per metre on the surface.
// Differentiating the bilinear cell reuses the four CPU texel reads.
export function sampleEarthTerrain(grid, lon, lat, longitudeScale, result) {
  const {width,height,packed}=grid;
  const x=(lon+180)*width/360-.5, ry=(90-lat)*height/180-.5;
  const y=Math.max(0,Math.min(height-1,ry));
  let left=Math.floor(x),top=Math.floor(y);
  const tx=x-left,ty=y-top;
  if(left<0)left+=width;
  else if(left>=width)left-=width;
  const right=left===width-1?0:left+1;
  const lower=top+1<height?top+1:top;
  const a=(top*width+left)*2,b=(top*width+right)*2,c=(lower*width+left)*2,d=(lower*width+right)*2;
  const z00=packed[a]*256+packed[a+1],z01=packed[b]*256+packed[b+1];
  const z10=packed[c]*256+packed[c+1],z11=packed[d]*256+packed[d+1];
  const upper=z00+tx*(z01-z00),bottom=z10+tx*(z11-z10);
  result[0]=upper+ty*(bottom-upper)-16384;
  // Cell dimensions use the IUGG mean Earth radius, 6371.0088 km.
  result[1]=(z01-z00+ty*(z11-z10-z01+z00))*width/(40030228.9*Math.max(.03,longitudeScale));
  result[2]=ry===y?(upper-bottom)*height/20015114.4:0;
  return result;
}
