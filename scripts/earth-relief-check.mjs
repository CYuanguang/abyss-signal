import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { loadEarthRelief, sampleEarthElevation } from '../src/earth-relief.js';

const folder=new URL('../data/earth-relief/', import.meta.url);
const manifest=JSON.parse(await readFile(new URL('manifest.json',folder),'utf8'));
// Exercise the browser's actual stream decoder against the included local files.
globalThis.fetch=async url=>new Response(await readFile(url));
const places=[
  ['Tibetan Plateau',88.5,32.5], ['central Pacific',-145,0], ['Greenland ice sheet',-42,72],
  ['Andean Altiplano',-67.5,-21], ['Dead Sea',35.45,31.5]
];

for (const [level,info] of Object.entries(manifest)) {
  const bytes=await readFile(new URL(level+'.bin',folder));
  assert.equal(bytes.length,info.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),info.sha256);
  const grid=await loadEarthRelief(level);
  assert.deepEqual([grid.width,grid.height],[info.width,info.height]);
  assert.equal(grid.packed.length,2*grid.width*grid.height);
  let lowest=Infinity, highest=-Infinity;
  for (let i=0;i<grid.packed.length;i+=2) {
    const metres=grid.packed[i]*256+grid.packed[i+1]-16384;
    lowest=Math.min(lowest,metres); highest=Math.max(highest,metres);
  }
  assert.deepEqual([lowest,highest],[info.minMetres,info.maxMetres]);
  const spacing=info.arcminutes/60;
  for(const [place,lon,lat] of places) {
    // Match the source cell selection exactly, including boundary coordinates.
    const col=Math.floor((lon+180)*grid.width/360);
    const row=Math.floor((90-lat)*grid.height/180);
    const value=sampleEarthElevation(grid,(col+.5)*spacing-180,90-(row+.5)*spacing);
    assert.ok(Math.abs(value-info.testCells[place])<1e-6,level+' '+place+' '+value);
  }
  assert.equal(sampleEarthElevation(grid,180,12),sampleEarthElevation(grid,-180,12));
  assert.equal(sampleEarthElevation(grid,17,91),sampleEarthElevation(grid,17,90));
  assert.equal(sampleEarthElevation(grid,17,-91),sampleEarthElevation(grid,17,-90));
  console.log(level,grid.width+'x'+grid.height,lowest+'…'+highest+' m: file, 5 geographic samples, poles and seam OK');
}

const tiny={width:2,height:2,packed:new Uint8Array([64,0, 64,100, 64,200, 65,44])};
assert.equal(sampleEarthElevation(tiny,0,0),150);
assert.equal(sampleEarthElevation(tiny,-180,0),150);
assert.equal(sampleEarthElevation(tiny,90,45),100);
assert.equal(sampleEarthElevation(tiny,-90,-45),200);
