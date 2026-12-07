// Numeric RESOLVE biome classes, north-to-south rows, 0 for unclassified cells.
let loading;
export function loadEarthBiomes() {
  if (!loading) loading=readBiomes().catch(error=>{loading=undefined;throw error;});
  return loading;
}

async function readBiomes() {
  const response=await fetch(new URL('../data/earth-biomes.bin.gz',import.meta.url));
  if (!response.ok) throw new Error('Earth biomes HTTP '+response.status);
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes=await new Response(stream).arrayBuffer();
  if (bytes.byteLength<8) throw new Error('Truncated Earth biome grid');
  const header=new DataView(bytes);
  const width=header.getUint16(4,true),height=header.getUint16(6,true);
  if(header.getUint32(0)!==0x42494f31 || width!==3600 || height!==1800 || bytes.byteLength!==8+width*height)
    throw new Error('Invalid Earth biome grid');
  return {width,height,data:new Uint8Array(bytes,8)};
}
