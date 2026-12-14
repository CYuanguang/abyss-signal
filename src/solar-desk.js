import {solarGuide,solarTimelinePrelude,solarReferences} from '../data/solar-evolution-guide.js';
import {trackSources} from '../data/stellar-track.js';
import {chapters,chapterSources} from '../data/solar-evolution.js';
import {solarRadiusM} from '../data/solar-interior.js';
import {materialSources,materialFacts,isotopes} from './material-data.js';
import {auMeters,angularArcsec,fieldLength,scaledField} from './observation-scale.js';
import {numeric,clockText,lifeAt,sourceCSV} from './solar-clock.js';
import {createPlot,metrics,quantity,formatQuantity} from './solar-evolution-analytics.js';
import {downloadSolar} from './solar-lab-tools.js';
import {buildProfileProbe} from './profile-probe.js';
import {logDiameterPosition} from './solar-story.js';

const tabs={graphs:'演化曲线',compare:'时点对照',physics:'核心物质',probe:'今日剖面',guide:'阶段解读'};
const labels={structure:'内部结构',mechanism:'能量来源',observable:'如何观测',earth:'对地球的影响',uncertainty:'模型局限',evidence:'证据'};
const link=(label,url)=>'<a target="_blank" rel="noreferrer" href="'+url+'">'+label+' ↗</a>';
const dl=rows=>rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('');
const entries=map=>Object.values(map).map(({label,url})=>link(label,url)).join('');
const optionList=metrics.map(([label,key])=>'<option value="'+key+'">'+label+'</option>').join('');
export function createDesk(root,{seek,pin,notify,pickRadius,selectNucleus}){
  root.innerHTML=`<nav aria-label="太阳演化数据" class="lab-tabs">${Object.entries(tabs).map(([k,label])=>'<button data-lab="'+k+'" aria-controls="lab-'+k+'">'+label+'</button>').join('')}</nav>
    <section id="lab-graphs">
      <div class="graph-grid">
        <article><div class="plot-top"><h3>赫罗图</h3><output id="hr-out"></output></div>
          <p>光度 L☉ · 对数</p><div class="eplot" id="hr-plot"></div>
          <p>表面温度 K · 从左向右降低，虚线表示等半径。</p></article>
        <article><div class="plot-top"><select aria-label="曲线物理量" id="evo-metric">${optionList}</select><select id="evo-axis" aria-label="横轴"><option value="stage">按演化阶段</option><option value="age">按模型年龄</option></select><output id="metric-out"></output></div>
          <p id="metric-unit"></p><div class="eplot" id="evo-series"></div><p id="metric-caption"></p></article>
      </div>
      <div class="graph-key"><span>MIST 演化轨迹</span><span>白矮星冷却序列</span><span>当前时点</span><small>拖动曲线或用方向键定位。两组模型在交界处各自保留原值。</small></div>
    </section>
    <section id="lab-compare" hidden>
      <div class="lab-heading"><h3>比较两个时点</h3><button id="evo-pin">固定当前时点</button><button id="evo-unpin">恢复今日对照</button><button id="evo-csv">导出轨迹 CSV</button></div>
      <p>固定后移动时间轴，右列会随之更新。星龄与冷却年龄分别计时。</p>
      <div class="pair-size"><div id="size-reference"></div><div id="size-now"></div></div>
      <div class="pair-ticks"><span>0.01</span><span>0.1</span><span>1</span><span>10</span><span>100</span><span>1,000 R☉</span></div>
      <p id="size-result"></p>
      <div class="lab-table"><table><thead><tr><th scope="col">物理量</th><th id="ref-name" scope="col"></th><th id="now-name" scope="col"></th></tr></thead>
      <tbody id="comparison-epochs"></tbody></table></div>
    </section>
    <section id="lab-physics" hidden>
      <div class="lab-heading"><h3 id="physics-name"></h3></div><dl id="core-data" class="physics-grid"></dl>
      <h3>核心质量分数</h3><div id="abundance"></div><div class="ion-choices"></div>
      <p id="mix-note"></p><p>选择上方核素可查看质子和中子。离子数密度按完全电离和四种主要核素估算，忽略少量其他成分。电子简并指标为温度与费米温度的比值。</p>
      <details><summary>核素与物质模型来源</summary><div class="reference-links">${entries(materialSources)}</div></details>
    </section>
    <section id="lab-probe" hidden></section>
    <section id="lab-guide" hidden><h3 id="guide-title"></h3><dl id="chapter-notes"></dl><div class="reference-links" id="chapter-refs"></div></section>
    <details id="solar-method"><summary>模型、数据来源与不确定性</summary>
      <p>从前主序到包层流失采用 MIST v1.2 的 1 M☉ 无自转、太阳金属丰度轨迹。今日按星龄 45.7 亿年定位，采用这一年龄的模型量。太阳名义半径为 695,700 km，名义有效温度为 5,772 K。原太阳周围的气尘、表面颜色、结构分层与星云均为示意。</p>
      <p>刻度在各阶段内按模型节点分段分配。数表中的对数变量在对数空间插值。轨迹末端的约 0.54 M☉ 遗骸按相同有效温度接到 0.55 M☉ 厚氢层冷却序列，质量、半径和核心条件可能跳变。冷却年龄从独立模型的起点计算。冷却表在约 1,469 K 结束，此后只展示理论情形。</p>
      <p>移除中间节点后按相邻年龄复算，MIST 半径的中位相对差异约 0.072%，最大约 28.7%。快速演化时段对采样密度较敏感。未来轨道还受恒星风和潮汐影响，光球大小本身不足以判断地球命运。</p>
      <div class="reference-links">${entries(trackSources)}${chapterSources.map(r=>link(...r)).join('')}</div>
    </details>`;
  const q=selector=>root.querySelector(selector);
  const hr=createPlot(q('#hr-plot'),{hr:true,onSeek:seek});
  const graph=createPlot(q('#evo-series'),{onSeek:seek,metric:'tempK'});
  let active,model,view,field,metric=metrics[0],lastChapter;
  const probe=buildProfileProbe(q('#lab-probe'),pickRadius);
  q('#evo-metric').onchange=q('#evo-axis').onchange=()=>{
    metric=metrics.find(m=>m[1]===q('#evo-metric').value);
    graph.choose(metric[1],q('#evo-axis').value==='age');render();
  };
  const ions=Object.entries(isotopes);
  q('.ion-choices').innerHTML=ions.map(([k,a])=>`<button data-ion="${k}" style="--ion:${a.color}">${a.name}<b></b></button>`).join('');
  q('.ion-choices').onclick=e=>{const b=e.target.closest('[data-ion]');if(b)selectNucleus(b.dataset.ion);};
  q('#evo-pin').onclick=()=>pin(model.x);
  q('#evo-unpin').onclick=()=>pin(2);
  q('#evo-csv').onclick=()=>{
    downloadSolar(new Blob(['\ufeff',sourceCSV()],{type:'text/csv;charset=utf-8'}),'太阳演化-模型节点.csv');
    notify('已生成轨迹 CSV，星龄和冷却年龄分列。');
  };
  function choose(name){
    active=name;
    for(const b of root.querySelectorAll('[data-lab]')){
      const open=b.dataset.lab===name;
      b.setAttribute('aria-pressed',open);q('#lab-'+b.dataset.lab).hidden=!open;
    }
    render();
  }
  q('.lab-tabs').onclick=e=>{const key=e.target.closest('[data-lab]')?.dataset.lab;if(key)choose(key);};
  function render(){
    if(!model)return;
    const s=model;
    if(active==='graphs'){
      hr.update(s);graph.update(s);
      q('#hr-out').textContent=s.dataAvailable?numeric(s.tempK)+' K  ·  '+numeric(s.luminositySolar)+' L☉':'数表外';
      q('#metric-out').textContent=formatQuantity(s,metric);
      q('#metric-unit').textContent=metric[0]+' '+metric[2]+(['massSolar','crystallizedFraction'].includes(metric[1])?' · 线性':' · 对数');
      q('#metric-caption').textContent=quantity(s,metric[1])===null?'该时点没有这项数值。':q('#evo-axis').value==='age'?'单位为亿年。星龄为线性轴，冷却年龄为对数轴。':'阶段跨度经过调整，各区间用时不同。';
    }else if(active==='compare'){
      const other=lifeAt(view.pin);
      q('#ref-name').textContent=other.name+' · '+clockText(other,7);
      q('#now-name').textContent=s.name+' · '+clockText(s,7);
      for(const [selector,sample] of [['#size-reference',other],['#size-now',s]]){
        const item=q(selector),at=logDiameterPosition(sample.radiusSolar);
        item.hidden=at===null;if(at!==null)item.style.left=at+'%';
      }
      q('#size-result').textContent=s.radiusSolar&&other.radiusSolar?'对数半径尺 · 当前半径是固定时点的 '+numeric(s.radiusSolar/other.radiusSolar)+' 倍。':'缺少可比较的半径。';
      q('#comparison-epochs').innerHTML=metrics.map(m=>'<tr><th scope="row">'+m[0]+'</th><td>'+formatQuantity(other,m)+'</td><td>'+formatQuantity(s,m)+'</td></tr>').join('');
    }else if(active==='physics'){
      const f=materialFacts({sample:s,stageIndex:s.stageIndex});
      const val=(n,unit)=>n==null?'—':numeric(n)+' '+unit;
      q('#physics-name').textContent=s.name+' · '+f.phase;
      const rad=s.radiusSolar*solarRadiusM;
      const size=scaledField(field.width,field.w,field.h);
      q('#core-data').innerHTML=dl([
        ['中心温度',val(s.coreTempK,'K')],['中心密度',val(s.coreDensity,'g/cm³')],['中心压强',val(s.corePressurePa,'Pa')],
        ['结晶质量分数',formatQuantity(s,metrics.at(-1))],['平均离子间距',fieldLength(f.spacingM)],
        ['离子数密度',val(f.ionDensity,'m⁻³')],['电子数密度',val(f.electronDensity,'m⁻³')],['电子简并指标',numeric(f.fermiRatio)],
        ['中心热谱峰值',fieldLength(f.thermalPeakM)],['恒星直径',fieldLength(2*rad)],
        ['距中心 1 AU 的角直径',rad>=auMeters?'光球内部':val(angularArcsec(rad,auMeters),'角秒')],
        ['视场宽 × 高',size?fieldLength(size.width)+' × '+fieldLength(size.height):'自动取景'],
        ['每屏幕像素',size?fieldLength(size.metersPerCssPixel):'—']
      ]);
      q('#abundance').innerHTML=ions.map(([,a])=>'<i style="width:'+100*(s.coreMassFractions?.[a.key]||0)+'%;background:'+a.color+'"></i>').join('');
      for(const [key,a] of ions){
        const b=q('[data-ion="'+key+'"]');b.disabled=!s.dataAvailable;
        b.querySelector('b').textContent=s.coreMassFractions?numeric(s.coreMassFractions[a.key]*100,3)+'%':'—';
      }
      q('#mix-note').textContent=!s.dataAvailable?'理论阶段没有可用的成分数表。':s.branch==='bedard'?'碳和氧各占一半是冷却模型的输入假设。':'成分取 MIST 中心值。未列出的微量核素保留为空白。';
    }else if(active==='guide'&&lastChapter!==s.chapter){
      lastChapter=s.chapter;
      const c=chapters[s.chapter],guide=s.chapter?solarGuide[c.guide]:solarTimelinePrelude;
      q('#guide-title').textContent=(s.chapter===1||s.chapter===2?'主序星':c.name)+' · 物理过程与观测';
      q('#chapter-notes').innerHTML=dl(Object.entries(labels).map(([k,label])=>[label,guide[k]]));
      q('#chapter-refs').innerHTML=solarReferences.filter(r=>guide.references.includes(r.id)).map(r=>link(r.label,r.url)).join('');
    }
  }
  choose('graphs');
  return {choose,probe,update(s,v,f){model=s;view=v;field=f;render();}};
}
