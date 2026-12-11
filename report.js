'use strict';

function strataTable(rows, metrics, label) {
  const heads=metrics.map(metric=>'<th scope="col">'+h(metricTitle(metric))+'</th>').join('');
  const body=rows.map(([name,group])=>{
    const scores=metrics.map(metric=>'<td>'+fmt(metric,group.values?.[metric])+'</td>').join('');
    return '<tr><th scope="row">'+h(name)+'<span>'+num(group.n)+' 查询 · '+num(group.molecules)+' 真值</span></th>'+scores+'</tr>';
  }).join('');
  return '<div class="strata-scroll" tabindex="0" role="region" aria-label="'+h(label)+'"><table class="strata-table"><caption class="sr">'+h(label)+'</caption><thead><tr><th scope="col">分组</th>'+heads+'</tr></thead><tbody>'+body+'</tbody></table></div>';
}

function showStrataOverview(model, datasets) {
  const metric=state.strataIndexMetric;
  const groups=[['morgan','seen'],['morgan','high'],['morgan','low'],['kermt','high'],['kermt','low']];
  const values=datasets.flatMap(id=>groups.map(([method,group])=>model.datasets[id].scopes.overall.methods[method][group].values?.[metric])).filter(Number.isFinite);
  const max=Math.max(0,...values);
  const body=datasets.map(id=>{
    const data=model.datasets[id], scope=data.scopes.overall;
    const cells=groups.map(([method,group])=>{
      const part=scope.methods[method][group], v=part.values?.[metric];
      if(!Number.isFinite(v)) return '<td class="index-empty">—<small>0 查询</small></td>';
      const width=max>0?100*v/max:0;
      return '<td class="index-'+(group==='seen'?'seen':method)+'"><strong>'+fmt(metric,v)+'</strong><small>'+num(part.n)+' 查询</small><span class="index-track" aria-hidden="true"><i style="width:'+width+'%"></i></span></td>';
    }).join('');
    return '<tr><th scope="row"><button data-strata-dataset="'+h(id)+'">'+h(db.datasets[id].name)+'</button><small>'+num(scope.queries)+' 查询 · '+num(data.bank)+' 候选</small></th>'+cells+'</tr>';
  }).join('');
  $('matrixTitle').textContent='跨测试集分子分层对比';
  $('context').textContent=model.name+' · '+num(model.seeds)+' 种子均值 · '+metricTitle(metric)+'（'+(metric==='K50'?'越小越好':'越大越好')+'）';
  $('results').innerHTML='<div class="strata-panel"><div class="strata-scroll" role="region" tabindex="0" aria-label="跨测试集分层成绩"><table class="strata-table strata-index"><caption class="sr">各测试集的 '+h(metric)+'、分组和查询数</caption><thead><tr><th scope="col" rowspan="2">测试集</th><th scope="col" rowspan="2">训练集已见</th><th scope="colgroup" colspan="2">Morgan 结构相似度</th><th scope="colgroup" colspan="2">KERMT 表征相似度</th></tr><tr><th scope="col">未见 · 高</th><th scope="col">未见 · 低</th><th scope="col">未见 · 高</th><th scope="col">未见 · 低</th></tr></thead><tbody>'+body+'</tbody></table></div></div>';
  $('guide').textContent='条长按全表统一刻度（0 至 '+fmt(metric,max)+'）。高、低按各测试集未见真值的中位数划分。双药两个组分均已见才计入已见组，其余按较低的组分相似度分组。点击测试集查看明细。';
  $('shown').textContent=num(datasets.length)+' 个测试视图';
}

function showMoleculeStrata() {
  const store=db.moleculeStrata;
  const model=store.models[state.strataModel];
  const available=sets.filter(id=>model.datasets[id]);
  if(!available.includes(state.dataset)) state.dataset=available[0];
  const ds=state.dataset, info=db.datasets[ds], item=model.datasets[ds];
  if(!item.scopes[state.strataScope]) state.strataScope='overall';
  const scope=state.strataScope, section=item.scopes[scope];
  const names={overall:'全部查询',single_drug:'单药查询',double_drug:'双药查询',...info.sources};
  $('strataModel').innerHTML=selectOptions(Object.entries(store.models).map(([id,v])=>[id,v.name]),state.strataModel);
  $('datasetField').hidden=false;
  $('datasetLabel').textContent='外部测试集';
  $('dataset').innerHTML=selectOptions([['all','全部测试集'],...available.map(id=>[id,db.datasets[id].name])],state.strataAll?'all':ds);
  $('strataScopeField').hidden=Object.keys(item.scopes).length===1;
  $('strataScopeLabel').textContent=ds===panacea?'PANACEA 来源':'查询范围';
  $('strataScope').innerHTML=selectOptions(Object.entries(item.scopes).map(([id,v])=>[id,(names[id]||id)+'（'+num(v.queries)+'）']),scope);
  $('strataMetrics').value=state.strataMetrics;
  $('galleryField').hidden=!(measuredByTheory[ds] || theoryByMeasured[ds]);
  document.querySelector('.benchJump').hidden=true;
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view==='strata')));
  $('matrixTitle').textContent='分子分层对比';
  $('agreement').replaceChildren();
  if(state.strataAll) {
    $('strataScopeField').hidden=true;
    $('strataMetricsField').hidden=true;
    $('galleryField').hidden=false;
    const metrics=['K50','MRR','Hits@1','Hits@2','Hits@5','Hits@10','Hits@20','Hits@50'];
    $('strataIndexMetric').innerHTML=selectOptions(metrics.map(k=>[k,metricTitle(k)]),state.strataIndexMetric);
    showStrataOverview(model,available);return;
  }
  const pool=info.name+(scope==='overall'?'':' · '+names[scope]);
  $('context').textContent=pool+' · '+num(section.queries)+' 条查询 · '+num(item.bank)+' 个候选 · '+model.name+'（'+num(model.seeds)+' 种子均值）';
  const metrics=state.strataMetrics==='hits'?['Hits@1','Hits@2','Hits@5','Hits@10','Hits@20','Hits@50']:['K50','MRR','Hits@5','Hits@10'];
  const multi=(ds.includes('dspin_combo') || ds.includes('dspin_mixed')) && scope!=='single_drug';
  const seenLabel=multi?'全部组分已见':'已见分子';
  const methods=[['morgan','结构相似度','Morgan 指纹 · Tanimoto'],['kermt','KERMT 表征相似度','512 维分子向量 · 余弦相似度']];
  const panels=methods.map(([id,title,measure])=>{
    const groups=section.methods[id], cutoff=item.thresholds[id];
    const bound=Number.isFinite(cutoff)?'<span class="strata-cutoff" title="'+h(String(cutoff))+'">高组 ≥ '+h(cutoff.toFixed(6))+'</span>':'';
    return '<section class="strata-panel"><header><div><h3>'+h(title)+'</h3><p>'+h(measure)+'</p></div>'+bound+'</header>'+
      strataTable([[seenLabel,groups.seen],['未见 · 高相似',groups.high],['未见 · 低相似',groups.low]],metrics,pool+' · '+title)+'</section>';
  }).join('');
  const overview=[['全部查询',{n:section.queries,molecules:section.molecules,values:section.all}],[seenLabel,section.methods.morgan.seen],['未见合计',section.unseen]];
  const pairNote=multi?'<p>双药的两种组分都在训练库出现过，才计入「全部组分已见」。其余组合取两个组分最近邻相似度中较低的一个。这里衡量组分的熟悉程度，不推断训练时是否测过这对药。</p>':'';
  $('results').innerHTML='<div class="strata-panels">'+panels+'</div>'+
    '<details class="strata-detail"><summary>已见与未见汇总</summary>'+strataTable(overview,metrics,pool+' · 已见与未见汇总')+'</details>'+
    '<details class="strata-detail strata-explain"><summary>分组与计分规则</summary>'+
    '<p>参考库为 strict_v3 train 的 '+num(store.train)+' 个训练分子结构。沿用 bench_v3 冻结的完整标准 InChIKey；缺少可用键的结构按完整分子图比对，保留立体化学、盐和电荷。</p>'+
    '<p>先判定已见，再对未见真值寻找训练库中相似度最高的邻居。结构用半径 2、2,048 位的 Morgan 指纹，KERMT 用 Landmark 冻结编码器的 512 维投影。两种方法各自在本数据集去重后的未见真值中取中位数为界，等于阈值的归高组。重复查询共享分组。来源和单、双药子集共用所属数据集的阈值。</p>'+pairNote+
    '<p>真值数按不同药物或无序组合去重。每条查询保留在完整候选库里的原始排名。先对每个种子分别计算指标，再取均值。空组显示为「—」。</p></details>';
  $('guide').textContent='每行列出查询数和去重真值数。高、低按该数据集未见真值的最近邻相似度中位数划分。';
  $('shown').textContent=pool+' · '+num(section.queries)+' 条查询';
}

const ablationAverage='macro5';
const ablationNames=new Intl.Collator('zh-Hans',{numeric:true});
const ablationColumns=[
  {key:'name', label:'模型 / 消融配置', order:1},
  {key:'seeds', label:'种子数', order:-1},
  {key:'mrr', label:'MRR ↑', order:-1, format:n=>n.toFixed(4)},
  {key:'fold', label:'MRR 倍数 ↑', order:-1, format:n=>n.toFixed(2)+'×'},
  {key:'k50', label:'K50 ↓', order:1, format:n=>n.toFixed(1)},
  {key:'elimination', label:'1 − K50/L ↑', order:-1, format:n=>(100*n).toFixed(2)+'%'},
  {key:'hits10', label:'Hits@10 ↑', order:-1, format:n=>(100*n).toFixed(2)+'%'},
];
const ablationScoreColumns=ablationColumns.filter(col=>col.format);

function orderAblationRows(members, records, dataset, sort) {
  const rows=members.map(id=>records[id]);
  if(!sort) return rows;
  const {column, order}=sort;
  return rows.sort((left,right)=>{
    if(column==='name') return order*ablationNames.compare(left.name,right.name);
    const values=[left,right].map(row=>column==='seeds'?row.seeds:row.scores[dataset][column]);
    if(values.some(v=>v===null)) return Number(values[0]===null)-Number(values[1]===null);
    return order*(values[0]-values[1]);
  });
}

function ablationBarStats(records,dataset) {
  const scores=Object.values(records).map(row=>row.scores[dataset]);
  return ablationScoreColumns.map(col=>{
    const values=scores.map(score=>score[col.key]);
    return {max:Math.max(0,...values),labelChars:Math.max(...values.map(v=>col.format(v).length))};
  });
}

function ablationBody(group,stats) {
  const data=db.modelComparison, dataset=state.ablationDataset;
  const rows=orderAblationRows([...group.members,...data.baselines],data.rows,dataset,state.ablationSort.get(group.id));
  return rows.map(row=>{
    const seeds=row.seeds===null?'<span aria-label="不适用">—</span>':row.seeds;
    const random=row===data.rows.random;
    const scores=ablationScoreColumns.map((col,i)=>{
      const value=row.scores[dataset][col.key], {max,labelChars}=stats[i];
      const width=max?100*value/max:0;
      return '<td class="scoreCell">'+metricBar(col.format(value),width,labelChars,random)+'</td>';
    }).join('');
    const kind='ablation-'+h(row.kind)+' '+(random?'random':row.kind==='baseline'?'baseline':'model');
    return '<tr class="'+kind+'"><th scope="row">'+h(row.name)+'<span>'+h(row.detail)+'</span></th>'+
      '<td class="seed-count">'+seeds+'</td>'+scores+'</tr>';
  }).join('');
}

function updateAblationSortHeaders(table, sort) {
  for(const button of table.querySelectorAll('[data-ablation-sort]')) {
    const active=button.dataset.ablationSort===sort?.column;
    const marker=button.querySelector('span');
    if(active) button.parentElement.setAttribute('aria-sort',sort.order===1?'ascending':'descending');
    else button.parentElement.removeAttribute('aria-sort');
    marker.textContent=active?(sort.order===1?'▴':'▾'):'↕';
  }
}

function sortAblationGroup(button) {
  const table=button.closest('table');
  const group=db.modelComparison.groups.find(g=>g.id===table.dataset.ablationGroup);
  const col=ablationColumns.find(c=>c.key===button.dataset.ablationSort);
  const prev=state.ablationSort.get(group.id);
  const sort={column:col.key,order:prev?.column===col.key?-prev.order:col.order};
  state.ablationSort.set(group.id,sort);
  const stats=ablationBarStats(db.modelComparison.rows,state.ablationDataset);
  table.tBodies[0].innerHTML=ablationBody(group,stats);
  updateAblationSortHeaders(table,sort);
}

function showModelComparisonView() {
  const data=db.modelComparison;
  const dataset=data.datasets.find(d=>d.id===state.ablationDataset);
  const stats=ablationBarStats(data.rows,state.ablationDataset);
  $('datasetField').hidden=false;
  $('datasetLabel').textContent='评估集';
  $('dataset').innerHTML=selectOptions([[ablationAverage,'五库平均'],...data.datasets.map(d=>[d.id,d.name])],state.ablationDataset);
  $('galleryField').hidden=true;
  document.querySelector('.benchJump').hidden=true;
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view==='models')));
  $('agreement').replaceChildren();
  $('matrixTitle').textContent='模型与消融对比';
  $('context').textContent=dataset
    ? dataset.name+' · '+num(dataset.queries)+' 条查询 · '+num(dataset.candidates)+' 个候选'
    : '五库等权平均 · '+data.datasets.map(d=>d.name).join('、');

  const heads=ablationColumns.map(col=>'<th scope="col"><button type="button" data-ablation-sort="'+col.key+'">'+
    h(col.label)+'<span aria-hidden="true">↕</span></button></th>').join('');
  const jumps=data.groups.map(g=>'<a href="#ablation-'+h(g.id)+'">'+h(g.name)+'</a>').join('');
  $('results').innerHTML=
    '<nav class="ablation-jump" aria-label="消融实验分组">'+jumps+'</nav>'+
    '<p class="ablation-note">'+(dataset?'':'先对种子取均值，再对五库等权汇总。')+
    'MRR 倍数以 Random 的 MRR 为分母，跨库取几何平均。L 是各库候选数。</p>'+
    '<div class="ablation-groups">'+data.groups.map(group=>{
      const id=h(group.id);
      return '<section id="ablation-'+id+'" class="strata-panel" aria-labelledby="heading-'+id+'">'+
        '<header><div><h3 id="heading-'+id+'">'+h(group.name)+'</h3><p>'+h(group.detail)+'</p></div></header>'+
        '<div class="strata-scroll" tabindex="0" role="region" aria-labelledby="heading-'+id+'">'+
        '<table class="strata-table ablation-table" data-ablation-group="'+id+'"><caption class="sr">'+
        h(group.name+'成绩 · '+(dataset?.name||'五库平均'))+'</caption><thead><tr>'+heads+
        '</tr></thead><tbody>'+ablationBody(group,stats)+'</tbody></table></div></section>';
    }).join('')+'</div>';
  for(const table of $('results').querySelectorAll('[data-ablation-group]')) {
    updateAblationSortHeaders(table,state.ablationSort.get(table.dataset.ablationGroup));
  }
  $('guide').textContent='每套测试集均使用完整候选库。';
  $('shown').textContent=data.groups.length+' 组实验 · 点击列名排序';
}

'use strict';
const db = JSON.parse(document.getElementById('reportData').textContent);
const isV2 = db.edition === 'Bench v2';
const $ = id => document.getElementById(id);
const h = value => String(value ?? '').replace(/[&<>"']/g, ch =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
const measuredByTheory = {
  v3_dspin_combo:'v3_dspin_combo_measured_pairs',
  v3_dspin_mixed:'v3_dspin_mixed_measured_pairs'
};
const theoryByMeasured = Object.fromEntries(Object.entries(measuredByTheory).map(([t,m])=>[m,t]));
const baseSets = Object.keys(db.datasets).filter(id=>!theoryByMeasured[id]);
function galleryId(id, mode) {
  const theory=theoryByMeasured[id] || id;
  return mode==='measured' ? measuredByTheory[theory] || theory : theory;
}
let sets = baseSets.map(id=>galleryId(id,'measured'));
for (const [theory,measured] of Object.entries(measuredByTheory)) {
  if (!db.datasets[theory] || !db.datasets[measured]) continue;
  db.datasets[theory].name+='（理论）';
  db.datasets[measured].name=db.datasets[measured].name.replace(/（[^）]*）$/,'')+'（实测）';
}
const mainMetrics = ['K50','MRR','Hits@10'];
const defaultMetric = 'K50';
const panacea = 'v3_panacea';
const variants = {overall:'全部查询',matched:'匹配 strict_v3 train',unmatched:'未匹配 strict_v3 train',single_drug:'混合库 · 单药查询',double_drug:'混合库 · 双药查询'};
const family = {model:'实验模型',pooledModel:'蒸馏模型',baseline:'历史基线',random:'随机期望'};
const methods = new Map(db.models.map(m => [m.id, m]));
const randomModel = db.models.find(m => m.kind === 'random');
const methodClass = m => m.coral401 ? 'coral401' : m.kind === 'coral' && m.pooled ? 'pooledModel' : m.kind;
family.coral401 = 'Coral · 401 维检索';
const direction = m => (m === 'K50' || m === 'Standardized NLL') ? -1 : 1;
const arrow = m => direction(m) < 0 ? '↓' : '↑';
const metricTitle = m => m + ' ' + arrow(m);
const num = n => Number.isFinite(n) ? n.toLocaleString('en-US') : '—';
const extNames = ids => ids.map(k => db.datasets[k].name).join('、');
function initial() {
  return {view:isV2?'cross':'combined', metric:defaultMetric, dataset:sets[0], scopes:new Set(sets), metrics:new Set(mainMetrics),
    methods:new Set(db.models.filter(m=>!m.comparisonOnly).map(m=>m.id)), group:'overall', panaceaSource:'overall', units:'score', anchor:'test', sort:null,
    strataModel:Object.keys(db.moleculeStrata?.models || {})[0], strataScope:'overall', strataMetrics:'core', strataAll:true, strataIndexMetric:'Hits@10',
    gallery:'measured',ablationDataset:ablationAverage,ablationSort:new Map()};
}
let state = initial();
function queryGroup(ds) {
  return ds===panacea && state.group==='overall' ? state.panaceaSource : state.group;
}
function datasetTitle(ds) {
  const info=db.datasets[ds], group=queryGroup(ds);
  return ds===panacea && info.sources?.[group] && group!=='overall' ? info.name+' · '+info.sources[group] : info.name;
}
function inapplicable(ds,metric) {
  return metric==='PairAcc' && db.datasets[ds]?.pairAccValid?.[queryGroup(ds)]===0;
}
function toggleSet(s, k, checked) { if (checked) s.add(k); else s.delete(k); }
function isResearch(m) { return m.kind === 'model' || Boolean(m.pooled); }
function selectableMethods() { return state.view==='combined'?db.models.filter(m=>isResearch(m)&&!m.comparisonOnly&&!m.externalOnly):db.models; }
function fmt(metric, v) {
  if (!Number.isFinite(v)) return '—';
  if (metric === 'K50') return Number.isInteger(v) ? num(v) : v.toFixed(2);
  if (metric.startsWith('Hits@') || metric.endsWith('Acc')) return (v * 100).toFixed(2) + '%';
  return v.toFixed(4);
}
function methodName(m, rich=true) {
  if (!rich) return m.name + (m.badge ? ' [' + m.badge + ']' : '');
  const sides = m.name.split(' | ').map(side => '<span class="side">' + h(side).replace(/\+/g, '+<wbr>') + '</span>');
  const separator=m.name.length>39?'<br><span class="pipe">| </span>':'<wbr><span class="pipe"> | </span>';
  return sides.join(separator) + (m.badge ? '<span class="badge">' + h(m.badge) + ' 训练</span>' : '');
}
function availableMetrics() {
  if (state.view==='combined') return db.metrics.filter(k=>mainMetrics.includes(k)||db.models.some(m=>['dev','test'].some(ds=>Number.isFinite(m.internal[ds]?.[k]))));
  if (['matched','unmatched'].includes(state.group)) return mainMetrics;
  const ds = state.view === 'single' ? [state.dataset] : [...state.scopes];
  return db.metrics.filter(k => !ds.length || ds.some(id => inapplicable(id,k) || db.models.some(m => Number.isFinite(m.external[id]?.[queryGroup(id)]?.[k]))));
}
function numericRank(values) {
  const sorted = values.slice().sort((a,b) => a-b), ranks = new Map();
  for (let i=0; i<sorted.length;) {
    let j=i+1;
    while (j < sorted.length && sorted[j] === sorted[i]) j++;
    ranks.set(sorted[i], (i + j + 1) / 2);
    i=j;
  }
  return ranks;
}
function spearman(x, y) {
  if (x.length < 3) return null;
  const xr = numericRank(x), yr = numericRank(y), mid=(x.length+1)/2;
  let cross=0, xx=0, yy=0;
  x.forEach((v,i) => {
    const a=xr.get(v)-mid, b=yr.get(y[i])-mid;
    cross+=a*b; xx+=a*a; yy+=b*b;
  });
  return xx && yy ? Math.max(-1, Math.min(1, cross/Math.sqrt(xx*yy))) : null;
}
function value(m,c) {
  return c.scope === 'ext' ? m.external[c.ds]?.[queryGroup(c.ds)]?.[c.metric] : m.internal[c.ds]?.[c.metric];
}
function selectOptions(items, selected) {
  return items.map(([k,label])=>'<option value="'+h(k)+'"'+(k===selected?' selected':'')+'>'+h(label)+'</option>').join('');
}
function controls() {
  const single=state.view==='single';
  const study=db.datasets[panacea];
  $('panaceaSourceField').hidden=!study || state.group!=='overall' || !(single?state.dataset===panacea:state.scopes.has(panacea));
  if (study) $('panaceaSource').innerHTML=selectOptions(Object.entries(study.sources).map(([id,name])=>[id,name+'（'+study.queries[id]+'）']),state.panaceaSource);
  document.querySelector('.benchJump').hidden=state.view==='combined';
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view===state.view)));
  $('metricField').hidden=single; $('datasetField').hidden=!single; $('scopeField').hidden=single;
  $('multField').hidden=!single;
  const avail = availableMetrics();
  if (!avail.includes(state.metric)) state.metric=avail.includes(defaultMetric)?defaultMetric:avail[0];
  $('metric').innerHTML=selectOptions(avail.map(k=>[k,metricTitle(k)]),state.metric);
  $('dataset').innerHTML=selectOptions(sets.map(k=>[k,db.datasets[k].name]),state.dataset);
  $('anchor').value=state.anchor; $('units').value=state.units;
  $('scopeText').textContent=state.scopes.size===sets.length?'全部 '+sets.length+' 个评测集':state.scopes.size===1?extNames([...state.scopes]):'已选 '+state.scopes.size+' 个';
  $('multiText').textContent='已选 '+avail.filter(k => state.metrics.has(k)).length+' 个指标';
  const pool=menuMethods();
  $('methodCount').textContent='已选 '+pool.filter(m=>state.methods.has(m.id)).length+' / '+pool.length;
  document.querySelector('[data-preset="ref"]').hidden=state.view==='combined';
  $('scopes').innerHTML=sets.map(k=>check('set',k,db.datasets[k].name,state.scopes.has(k))).join('');
  $('multiChecks').innerHTML=avail.map(k=>check('metric',k,metricTitle(k),state.metrics.has(k))).join('');
}
function check(type, id, label, yes) {
  return '<label><input type="checkbox" data-check="'+type+'" value="'+h(id)+'"'+(yes?' checked':'')+'><span>'+h(label)+'</span></label>';
}
function menuMethods() { return selectableMethods().filter(m=>!m.name.toLowerCase().includes('distill')); }
function buildMethodList() {
  const pool=menuMethods();
  $('methods').innerHTML = [['实验模型',pool.filter(isResearch)],['对照方法',pool.filter(m=>!isResearch(m))]]
    .filter(([,members])=>members.length).map(([name,members])=>'<div class="pick-group">'+name+'</div>'+members.map(m=>check('method',m.id,methodName(m,false),state.methods.has(m.id))).join('')).join('');
}
function externalColumn(ds, metric, single) {
  const info=db.datasets[ds];
  return {id:ds+'_'+metric,scope:'ext',ds,metric,title:single?metricTitle(metric):datasetTitle(ds),
    sub:single?(direction(metric)<0?'越低越好':'越高越好'):
      num(info.queries[queryGroup(ds)])+' 查询 / '+(info.bankLabel || num(info.bank))+' 候选'};
}
function columns() {
  if (state.view === 'single') {
    return availableMetrics().filter(k=>state.metrics.has(k)).map(k=>externalColumn(state.dataset,k,true));
  }
  const ext=sets.filter(ds=>state.scopes.has(ds)).map(ds=>externalColumn(ds,state.metric,false));
  if (state.view==='cross') return ext;
  return [{id:'dev',scope:'int',ds:'dev',title:'dev',sub:'15,872 查询 / 2,722 候选',metric:state.metric},
          {id:'test',scope:'int',ds:'test',title:'test',sub:'8,809 查询 / 2,516 候选',metric:state.metric}, ...ext];
}
function includedRows() {
  const cols=columns();
  return selectableMethods().filter(m=>state.methods.has(m.id)&&cols.some(c=>Number.isFinite(value(m,c)) ||
    (c.scope==='ext' && inapplicable(c.ds,c.metric) && m.external[c.ds]?.[queryGroup(c.ds)])));
}
function pairedBlock(rows,cols) {
  const ds=cols.filter(c=>c.scope==='ext');
  $('anchorField').hidden=true;
  if (state.view!=='combined' || !ds.length) { $('agreement').innerHTML='';return; }
  const anchor=cols.find(c=>c.ds===state.anchor);
  const parts=ds.map(c=>{
    const subset=rows.filter(m=>m.paired&&Number.isFinite(value(m,c))&&Number.isFinite(value(m,anchor)));
    if(subset.length<3)return '';
    const r=spearman(subset.map(m=>value(m,anchor)),subset.map(m=>value(m,c)));
    return '<span>'+h(c.title)+' <b>'+(r===null?'—':(r>0?'+':'')+r.toFixed(2))+'</b> <small>(n='+subset.length+')</small></span>';
  });
  $('anchorField').hidden=!parts.some(Boolean);
  $('agreement').innerHTML=parts.some(Boolean)?'<div class="correlations"><strong>内部 '+state.anchor+' 与外评的排名相关 ρ</strong>'+parts.join('')+'</div>':'';
}
function descriptions() {
  const g=variants[state.group],set=db.datasets[state.dataset],transfer=state.view==='combined';
  $('matrixTitle').textContent=state.view==='single'?datasetTitle(state.dataset)+' 检索指标对比':transfer?'内/外部测试 · '+metricTitle(state.metric):'跨数据集的 '+state.metric+' '+arrow(state.metric);
  let note=state.view==='single'?(set.sources?.[queryGroup(state.dataset)]||g)+' · '+num(set.queries[queryGroup(state.dataset)])+' 条查询，完整候选库 '+(set.bankLabel || num(set.bank))+' 项。'+(set.candidateNote||''):
    transfer?'同一行列出同一模型的内部与外部成绩。'+(isV2?'':'Landmark-KERMT-Qwen4B 展示五个种子的平均指标。'):'各列使用各自数据集的完整候选库。'+(direction(state.metric)<0?'所选指标越低越好。':'所选指标越高越好。');
  if(isV2 && !transfer) note+=' D-SPIN 只统计 CD8⁺ T。标有归档日期或复评配置的行对应独立评测。';
  if (['matched','unmatched'].includes(state.group)) {
    note+=transfer?' 分组仅作用于外评查询。':' 各方法按已评测的查询分组展示。';
    if (state.group==='matched' && (state.view==='single'?state.dataset!=='v3_dspin_mixed':['v3_dspin','v3_dspin_combo'].some(ds=>state.scopes.has(ds)))) {
      note+=' 匹配组样本较少，请结合查询数解读。';
    }
  }
  $('context').textContent=note;
}
function metricBar(label,width,labelChars,reference) {
  const marker=reference?'<i class="ref" aria-hidden="true"></i>':'';
  return '<div class="metricBar" style="--width:'+width+'%;--label-space:'+labelChars+'ch">'+
    '<i class="fill" aria-hidden="true"></i>'+marker+'<span class="number">'+h(label)+'</span></div>';
}

function showMatrix(cols, rows) {
  if (!cols.length||!rows.length) {
    const why=!cols.length&&state.view==='single'?'请选择至少一个展示指标。':!cols.length?'请选择至少一个外部数据集。':
      !selectableMethods().some(m=>state.methods.has(m.id))?'当前未选择比较方法。':'当前选择没有这一查询分组的已发布成绩。';
    $('results').innerHTML='<div class="empty">'+why+'<br><button class="minor-btn" data-recover>恢复本视图的选择</button></div>';
    $('guide').textContent='';$('shown').textContent='';return;
  }
  const transferred=state.view==='combined', ranked=state.units==='rank';
  const firstSort=cols.find(c=>transferred&&c.id===state.anchor)||cols[0];
  const sortCol=cols.find(c=>c.id===state.sort?.id)||firstSort;
  const sign=state.sort?.id===sortCol.id?state.sort.sign:-direction(sortCol.metric);
  const sorted=rows.slice().sort((a,b)=>{
    const x=value(a,sortCol),y=value(b,sortCol);
    if (!Number.isFinite(x)||!Number.isFinite(y)) return Number.isFinite(x) ? -1 : Number.isFinite(y)?1:0;
    return sign*(x-y);
  });
  const stats=cols.map(c=>{
    const vs=rows.map(m=>value(m,c)).filter(Number.isFinite);
    const norm=v=>-direction(c.metric)*v, ranks=numericRank(vs.map(norm));
    const rv=randomModel&&c.scope==='ext'&&state.group==='overall'?value(randomModel,c):undefined;
    const hi=Math.max(0,...vs,Number.isFinite(rv)&&!transferred?rv:0);
    const labelChars=Math.max(1,...vs.map(v=>(ranked?'#'+ranks.get(norm(v)):fmt(c.metric,v)).length));
    return {vs,hi,ranks,norm,labelChars,best:vs.length?(direction(c.metric)<0?Math.min(...vs):Math.max(...vs)):null};
  });
  const bands=transferred?'<tr><th class="groupBand" aria-hidden="true"></th><th class="groupBand" colspan="2" scope="colgroup">内部测试 · CellCLIP strict v3</th>'+
     (cols.length>2?'<th class="groupBand" colspan="'+(cols.length-2)+'" scope="colgroup">外部 · PhenoDock-Bench</th>':'')+'</tr>':'';
  const head=cols.map(c=>{
    const active=c.id===sortCol.id, displaySign=ranked?sign * -direction(c.metric):sign;
    const label=active?(displaySign>0?'升序':'降序'):'点击排序';
    const counts=c.sub.split(' 查询 / ');
    const sub=counts.length===2?'<span class="headMeta counts"><span>'+h(counts[0])+' 查询</span> <span>'+h(counts[1])+'</span></span>':'<span class="headMeta">'+h(c.sub)+'</span>';
    return '<th scope="col" aria-sort="'+(active?(displaySign>0?'ascending':'descending'):'none')+'"><button class="headBtn" data-sort="'+h(c.id)+'" data-active-sign="'+(active?sign:0)+'" title="'+h(c.title)+' · '+label+'"><span class="headText">'+h(c.title)+' <span class="order" aria-hidden="true">'+(active?(displaySign>0?'▲':'▼'):'↕')+'</span></span>'+sub+'</button></th>';
  }).join('');
  const body=sorted.map(m=>{
    const cells=cols.map((c,i)=>{
      const s=stats[i],v=value(m,c);
      if(!Number.isFinite(v)) {
        if(c.scope==='ext' && inapplicable(c.ds,c.metric)) return '<td class="scoreCell"><span class="na" title="该组没有符合协议的错配查询，PairAcc 无分母。">不适用</span></td>';
        return '<td class="scoreCell"><span class="na" title="暂无已发布成绩" aria-label="暂无已发布成绩">—</span></td>';
      }
      const valid=c.scope==='ext' ? ((c.metric==='PairAcc' ? db.datasets[c.ds].pairAccValid?.[queryGroup(c.ds)] : undefined) ??
        (queryGroup(c.ds)==='overall' ? m.external[c.ds].valid?.[c.metric] : undefined)) : undefined;
      const rank=s.ranks.get(s.norm(v));
      const sd=c.scope==='ext'?m.sampleSD?.[c.ds]?.[queryGroup(c.ds)]?.[c.metric]:m.internalSampleSD?.[c.ds]?.[c.metric];
      const spread=Number.isFinite(sd)?' · 五种子标准差 '+((c.metric.startsWith('Hits@')||c.metric.endsWith('Acc'))?(sd*100).toFixed(2)+' 个百分点':fmt(c.metric,sd)):'';
      const tip=methodName(m,false)+' · '+c.title+' · '+c.metric+' = '+v+spread+
        (valid!==undefined?' · 有效查询 '+num(valid):'')+' · 当前方法中第 '+rank+' / '+s.vs.length;
      const width=ranked?100*((s.vs.length+1-rank)/s.vs.length):s.hi?100*(v/s.hi):0;
      const label=ranked?'#'+rank:fmt(c.metric,v);
      return '<td class="scoreCell'+(v===s.best?' best':'')+'" data-metric="'+h(c.metric)+'" data-value="'+v+'" title="'+h(tip)+'">'+
        metricBar(label,width,s.labelChars,m===randomModel&&!ranked&&!transferred)+'</td>';
    }).join('');
    return '<tr class="'+methodClass(m)+'" data-model="'+h(m.id)+'"><th scope="row" class="rowhead"><button class="rowBtn" data-detail="'+h(m.id)+'" aria-label="查看 '+h(methodName(m,false))+' 的来源"><i class="dot" aria-hidden="true"></i><span class="mname">'+methodName(m)+'</span></button></th>'+cells+'</tr>';
  }).join('');
  let methodHeading='方法';
  if (transferred) {
    const better=direction(state.metric)>0?'越高越好':'越低越好';
    const scale=ranked?'方法名次 · 第 1 名最佳':better;
    methodHeading+=' · '+h(metricTitle(state.metric))+'<span class="headMeta">'+scale+'</span>';
  }
  $('results').innerHTML='<div class="scroll" tabindex="0" role="region" aria-label="分数对照表，可水平滚动"><table class="matrix" style="--columns:'+cols.length+'"><caption class="sr">'+h($('matrixTitle').textContent)+'</caption><colgroup><col class="methodCol">'+cols.map(()=>'<col>').join('')+'</colgroup><thead>'+bands+'<tr class="'+(transferred?'withBand':'')+'"><th scope="col" class="first">'+methodHeading+'</th>'+head+'</tr></thead><tbody>'+body+'</tbody></table></div>';
  let guide=ranked?'名次在当前入选方法中计算，并列取平均名次。':'每列独立缩放条长，粗体标出该列最佳。';
  if(!ranked&&!transferred&&rows.includes(randomModel)) guide+=' Random baseline 行的金色虚线标记随机期望。';
  $('guide').textContent=guide;
  $('shown').textContent=rows.length+(isV2?' 条方法配置':' 种方法')+' · 点击列名排序，点击方法名查看配置';
}
function render() {
  const modelTable=state.view==='models' && Boolean(db.modelComparison);
  const strata=state.view==='strata' && Boolean(db.moleculeStrata);
  document.body.classList.toggle('strata-mode',strata || modelTable);
  $('strataModelField').hidden=!strata;
  $('strataMetricsField').hidden=!strata;
  $('strataScopeField').hidden=true;
  $('strataIndexMetricField').hidden=!strata || !state.strataAll;
  $('galleryField').hidden=isV2;
  $('gallery').value=state.gallery;
  if(modelTable) {showModelComparisonView();return;}
  if(strata) {showMoleculeStrata();return;}
  controls(); descriptions();
  const cols=columns(), rows=includedRows();
  const visibleKinds=new Set(rows.map(methodClass));
  document.querySelectorAll('.legend .key').forEach(el=>el.hidden=![...visibleKinds].some(k=>el.classList.contains(k)));
  pairedBlock(rows,cols); showMatrix(cols,rows);
}
function closePickers(except) {
  document.querySelectorAll('.picker[open]').forEach(d=>{if(d!==except)d.open=false;});
}
function setView(next) {
  closePickers(); state.view=next; state.sort=null;
  const url=new URL(location.href);
  if(['strata','models'].includes(next)) url.searchParams.set('view',next);
  else if(['strata','models'].includes(url.searchParams.get('view'))) url.searchParams.delete('view');
  if(next==='models' && state.ablationDataset!==ablationAverage) url.searchParams.set('dataset',state.ablationDataset);
  else if(url.searchParams.has('dataset')) url.searchParams.delete('dataset');
  if(next!=='models' && url.hash.startsWith('#ablation-')) url.hash='';
  history.replaceState(null,'',url);
  buildMethodList();render();
}
function openDetail(id) {
  const m=methods.get(id), entries=[];
  if(!m) return;
  $('detailName').textContent=methodName(m,false);
  const add=(k,v)=>entries.push('<dt>'+h(k)+'</dt><dd>'+v+'</dd>');
  add('来源类别',h(family[methodClass(m)]));
  if (m.release) add('训练数据',h(m.release));
  if (m.seed!=null) add('Seed',h(m.seed));
  if (m.epoch!=null) add('权重轮次（从 1 开始）',h(m.epoch));
  if (m.note || m.adapter) add('模型输入与评分',h([m.note,m.adapter].filter(Boolean).join(' ')));
  if (m.internalNote) add('内部评测',h(m.internalNote));
  if (m.combinationArm) add('Bench-v3 双药与混合候选库',h(m.combinationArm));
  if (m.versions?.length) add('文本特征',m.versions.map(v=>'<code>'+h(v)+'</code>').join('<br>'));
  if (m.sha) add('权重 SHA-256','<code>'+h(m.sha)+'</code>');
  if (m.checkpointSeeds?.length) add('各种子权重 SHA-256',m.checkpointSeeds.map(s=>'Seed '+h(s.seed)+' · Epoch '+h(s.epoch)+'<br><code>'+h(s.sha)+'</code>').join('<br>'));
  if (!isResearch(m)) add('来源',h(m.kind==='random'?'按各测试集的查询和候选库计算随机排序期望。':'对应测试集的外部评测汇总。'));
  if (m.pooled) add('TAS dev+test 合并内评',h('K50 '+m.pooled.K50+' · MRR '+fmt('MRR',m.pooled.MRR)+' · Hits@10 '+fmt('Hits@10',m.pooled['Hits@10'])));
  const coverage=sets.filter(ds=>m.external[ds]?.overall).map(ds=>db.datasets[ds].name+'（'+db.datasets[ds].queries.overall+' 查询）');
  if (coverage.length) add('外评覆盖',h(coverage.join('、')));
  if (isV2) {
    const groups=sets.flatMap(ds=>['matched','unmatched'].flatMap(group=>{
      const v=m.external[ds]?.[group];
      if(!v) return [];
      return [h(db.datasets[ds].name+' · '+variants[group]+'（'+num(db.datasets[ds].queries[group])+' 条） · '+
        mainMetrics.map(k=>k+' '+fmt(k,v[k])).join(' / '))];
    }));
    if(groups.length) add('训练集匹配分组',groups.join('<br>'));
  }
  $('detailBody').innerHTML='<dl>'+entries.join('')+'</dl>';
  if(!$('detail').open) $('detail').showModal();
}
function showCellGemma() {
  const group=sets.filter(id=>methods.get('CellGemma-forward-Pearson')?.external[id]?.overall);
  state.scopes=new Set(group);
  state.methods=new Set(db.models.filter(m=>group.some(id=>m.external[id]?.overall)).map(m=>m.id));
  state.group='overall';
  state.dataset=group[0];
  state.metric=defaultMetric;
  setView('cross');
}
document.querySelector('.benchJump').addEventListener('click',showCellGemma);
window.addEventListener('hashchange',()=>{if(location.hash==='#cellgemma') showCellGemma();});
document.querySelector('.views').addEventListener('click',e=>{
  const b=e.target.closest('[data-view]'); if(b) { if(location.hash==='#cellgemma') history.replaceState(null,'',location.pathname+location.search); setView(b.dataset.view); }
});
document.addEventListener('click',e=>{
  const target=e.target;
  const detailDataset=target.closest('[data-strata-dataset]')?.dataset.strataDataset;
  if(detailDataset && state.view==='strata') {
    state.dataset=detailDataset;state.strataAll=false;state.strataScope='overall';render();
    $('dataset').focus({preventScroll:true});return;
  }
  if(target.closest('summary')?.parentElement?.classList.contains('picker')) closePickers(target.closest('.picker'));
  else if(!target.closest('.picker')) closePickers();
  const b=target.closest('button'); if(!b) return;
  if(b.hasAttribute('data-close')) {const d=b.closest('.picker');d.open=false;d.querySelector('summary').focus();return;}
  if(b.dataset.detail) {openDetail(b.dataset.detail);return;}
  if(b.dataset.ablationSort) {sortAblationGroup(b);return;}
  if(b.dataset.sort) {
    const sign=Number(b.dataset.activeSign),col=columns().find(c=>c.id===b.dataset.sort);
    state.sort={id:col.id,sign:sign?-sign:-direction(col.metric)};
    render();document.querySelector('[data-sort="'+col.id+'"]')?.focus({preventScroll:true});return;
  }
  if(b.hasAttribute('data-preset')) {
    const k=b.dataset.preset;
    selectableMethods().forEach(m=>toggleSet(state.methods,m.id,k==='all'||(k==='model'&&isResearch(m))||(k==='ref'&&!isResearch(m))));
    document.querySelectorAll('[data-check="method"]').forEach(el=>el.checked=state.methods.has(el.value));
    render();return;
  }
  if(b.hasAttribute('data-primary')||b.hasAttribute('data-all-metrics')) {
    state.metrics=new Set(b.hasAttribute('data-primary')?mainMetrics:availableMetrics());state.sort=null;render();return;
  }
  if(b.hasAttribute('data-recover')) {
    state.methods=initial().methods;state.scopes=new Set(sets);state.metrics=new Set(mainMetrics);state.sort=null;
    buildMethodList();render();
  }
});
document.addEventListener('change',e=>{
  const el=e.target, ch=el.dataset.check;
  if(el.id==='bench') {
    const url=new URL(location.href);
    url.searchParams.set('bench',el.value);
    if (state.view==='single') url.searchParams.set('view','single');
    else url.searchParams.delete('view');
    location.assign(url); return;
  }
  if(el.id==='gallery') {
    state.gallery=el.value;
    sets=baseSets.map(id=>galleryId(id,el.value));
    state.dataset=galleryId(state.dataset,el.value);
    state.scopes=new Set([...state.scopes].map(id=>galleryId(id,el.value)));
    state.sort=null;render();return;
  }
  if(ch) {
    const mapping={method:'methods',metric:'metrics',set:'scopes'}; toggleSet(state[mapping[ch]],el.value,el.checked);
    render();
    if(ch!=='method') Array.from(document.querySelectorAll('[data-check="'+ch+'"]')).find(n=>n.value===el.value)?.focus({preventScroll:true});
    return;
  }
  if(el.id==='dataset' && state.view==='strata') {
    state.strataAll=el.value==='all';state.strataScope='overall';
    if(!state.strataAll) state.dataset=el.value;
    render();return;
  }
  if(el.id==='dataset' && state.view==='models') {
    const url=new URL(location.href);
    if(el.value===ablationAverage) url.searchParams.delete('dataset');
    else url.searchParams.set('dataset',el.value);
    history.replaceState(null,'',url);
    state.ablationDataset=el.value;render();return;
  }
  if(['metric','dataset','units','anchor','panaceaSource','strataModel','strataScope','strataMetrics','strataIndexMetric'].includes(el.id)) {
    if(el.id==='dataset' && state.dataset!==el.value) state.strataScope='overall';
    state[el.id]=el.value;if(el.id!=='units')state.sort=null;render();
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape') {const d=document.querySelector('.picker[open]');if(d){d.open=false;d.querySelector('summary').focus();}}
});
$('dismiss').onclick=()=>$('detail').close();
$('detail').addEventListener('click',e=>{if(e.target===$('detail')){const r=$('detail').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('detail').close();}});
$('reset').onclick=()=>{
  $('gallery').value='measured';sets=baseSets.map(id=>galleryId(id,'measured'));
  if(['strata','models'].includes(new URLSearchParams(location.search).get('view'))){
    const url=new URL(location.href);url.searchParams.delete('view');url.searchParams.delete('dataset');
    if(url.hash.startsWith('#ablation-')) url.hash='';
    history.replaceState(null,'',url);
  }
  closePickers();state=initial();buildMethodList();render();
  document.querySelector('[data-view="'+state.view+'"]').focus();window.scrollTo(0,0);
};
$('bench').value=isV2?'v2':'v3';
$('galleryField').hidden=isV2;
$('strataTab').hidden=isV2 || !db.moleculeStrata;
$('modelsTab').hidden=isV2 || !db.modelComparison;
const params=new URLSearchParams(location.search);
if(!$('modelsTab').hidden && params.get('view')==='models') {
  state.view='models';
  const dataset=params.get('dataset');
  if(db.modelComparison.datasets.some(d=>d.id===dataset)) state.ablationDataset=dataset;
}
if(!$('strataTab').hidden && new URLSearchParams(location.search).get('view')==='strata') state.view='strata';
if(new URLSearchParams(location.search).get('view')==='single') state.view='single';
$('edition').textContent=db.edition || 'Bench v3';
$('membershipNote').hidden=!sets.some(ds=>db.datasets[ds].queries.matched!=null);
$('manifest').textContent=db.release;
$('baselineSource').hidden=!db.baselineSha;
$('baselineHash').textContent=db.baselineSha || '';
if(location.hash==='#cellgemma') showCellGemma();
else {buildMethodList();render();}

const date=db.updatedAt.slice(0,10);
$('updated').dateTime=date;
$('updated').setAttribute('aria-label','数据更新于 '+date);
$('updateDate').textContent=date;
const coverCounts=[
  [db.models.filter(m=>isResearch(m)&&!m.comparisonOnly).length,isV2?'个模型配置':'个实验模型'],
  [sets.length,'个外部测试集'],
  [db.models.filter(m=>!isResearch(m)).length,isV2?'个基线配置':'种基线']
];
$('summary').replaceChildren(...coverCounts.map(([n,label])=>{
  const item=document.createElement('span'), count=document.createElement('b');
  count.textContent=String(n);
  item.append(count,document.createTextNode(label));
  return item;
}));
$('notesLink').addEventListener('click',()=>{ $('notes').open=true; });

