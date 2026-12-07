import assert from 'node:assert/strict';
import { atlasRequest, blackHoleExportRatio, exportRatio, frameRatio, gpuAtlasLimit } from '../src/render-quality.js';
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
assert.equal(blackHoleExportRatio(1600,900)*1600,7680);
assert.equal(blackHoleExportRatio(900,1600,true)*1600,3840);
assert.ok(Math.round(blackHoleExportRatio(1200,1200)*1200)**2<=33200000);
const sample={high:'native.jpg', width:8192, compact:'mobile.webp', compactWidth:4096,
  medium:'mid.jpg', mediumWidth:1536, low:'low.jpg', lowWidth:512};
assert.deepEqual(atlasRequest(sample,'high',8192),{url:'native.jpg',width:8192,limit:8192});
assert.deepEqual(atlasRequest(sample,'high',4096),{url:'mobile.webp',width:4096,limit:4096});
assert.deepEqual(atlasRequest(sample,'high',2048),{url:'mobile.webp',width:2048,limit:2048});
assert.deepEqual(atlasRequest(sample,'medium',4096),{url:'mid.jpg',width:1536,limit:Infinity});
assert.deepEqual(atlasRequest({...sample,compact:undefined,width:2048},'high',2048),{url:'native.jpg',width:2048,limit:2048});
console.log('高清画质：绘制像素预算、贴图上限及移动端降级检查通过。');
