import assert from 'node:assert/strict';
import { exportRatio, frameRatio, gpuAtlasLimit } from '../src/render-quality.js';
assert.equal(frameRatio(920,600,1,false,true),1);
assert.equal(frameRatio(920,600,1,true,true),1.65);
for(const gpu of [true,false]) {
  const ratio=frameRatio(3840,2160,2,true,gpu);
  assert.ok(ratio>=frameRatio(3840,2160,2,false,gpu));
  assert.ok(ratio**2*3840*2160<=(gpu?5000000:2000000)+1e-6);
}
assert.equal(gpuAtlasLimit(8192,1800,16384,false,true),8192);
assert.equal(gpuAtlasLimit(8192,1800,16384,true,true),4096);
assert.equal(gpuAtlasLimit(8192,1800,4096,false,true),4096);
assert.equal(gpuAtlasLimit(2048,2900,16384,false,true),2048);
assert.equal(gpuAtlasLimit(7200,1800,16384,false,false),2048);
assert.equal(exportRatio(1600,900,true)*1600,3840);
assert.equal(exportRatio(1600,900,false)*1600,1600);
assert.ok(exportRatio(1000,1000,true)**2*1000**2<=9000000);
console.log('高清画质：绘制像素预算、贴图上限及移动端降级检查通过。');
