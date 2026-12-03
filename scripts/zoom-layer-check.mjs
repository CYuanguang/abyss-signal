import assert from 'node:assert/strict';
import { zoomLayer, ZOOM_DETAIL_AT } from '../src/zoom-layer.js';
import { bodies } from '../data/bodies.js';
assert.equal(zoomLayer('venus',ZOOM_DETAIL_AT-.01).layer,'base');
assert.equal(zoomLayer('venus',ZOOM_DETAIL_AT).layer,'surface');
for (const { id } of [...bodies,{id:'ton-618'}]) {
  assert.notEqual(zoomLayer(id,1).title,zoomLayer(id,2).title);
  assert.equal(zoomLayer(id,1).near,false);
  assert.equal(zoomLayer(id,2).near,true);
}
console.log('太阳和八大行星缩放图层检查通过。');
