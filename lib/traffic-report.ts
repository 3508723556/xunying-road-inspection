import {directionalFlow} from './flow.ts';
import type {Batch} from './types.ts';
import {trafficReview,closestTrafficFrame,trafficAdvice,trafficSceneLabels,trafficStats} from './traffic.ts';
import {escapeHTML as h} from './domain.ts';
export function trafficReportHTML(batch:Batch){
  const r=batch.traffic;if(!r)return '<h2>车辆连续分析</h2><p>本批次未导入YOLO连续分析结果，不提供车流量或停留时长估计。</p>';
  const a=r.analysis,s=trafficStats(r),flow=directionalFlow(r),screen=trafficReview(r);
  const table=(headers:string[],rows:unknown[][])=>'<table style="width:100%;border-collapse:collapse" border="1" cellpadding="8"><thead><tr>'+headers.map(x=>'<th>'+h(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+h(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  const bars=s.bins.map(b=>'<div style="display:flex;gap:12px;margin:8px 0"><span>'+b.start+'—'+b.end+'秒</span><span style="display:inline-block;background:#4283cf;width:'+Math.max(1,b.count/Math.max(1,...s.bins.map(x=>x.count))*300)+'px">&nbsp;</span><b>'+b.count+'次</b></div>').join('');
  const zones=r.config.zones.map(z=>'<polygon points="'+z.points.map(p=>p.x*1000+','+p.y*1000).join(' ')+'" fill="#358acf28" stroke="#3183db" stroke-width="3"/><text x="'+z.points[0].x*1000+'" y="'+z.points[0].y*1000+'" fill="white" stroke="#10263c" paint-order="stroke" font-size="24">'+h(z.name)+'</text>').join('');
  const lines=r.config.lines.map(l=>'<line x1="'+l.points[0].x*1000+'" y1="'+l.points[0].y*1000+'" x2="'+l.points[1].x*1000+'" y2="'+l.points[1].y*1000+'" stroke="#ffdd66" stroke-width="4"/>').join('');
  const evidence=screen.review.slice(0,20).map(e=>{
    const available=batch.frames.filter(f=>f.time>=e.start&&f.time<=e.end),selected=new Map<string,Batch['frames'][number]>();
    for(const t of [e.start,(e.start+e.end)/2,e.end]){const f=[...available].sort((a,b)=>Math.abs(a.time-t)-Math.abs(b.time-t))[0];if(f)selected.set(f.id,f);}
    return '<article><h3>轨迹 #'+e.trackId+' · '+h(e.zone)+' · '+e.start.toFixed(2)+'—'+e.end.toFixed(2)+'秒</h3><p>以下为该时间段内邻近的已保存采样帧，实际时间见图注；不代表精确起止瞬间。绿色框编号可与轨迹核对。</p>'+[...selected.values()].sort((a,b)=>a.time-b.time).map(f=>'<figure><div class="frame-image"><img src="'+h(f.image)+'" alt="停留候选邻近采样证据"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none">'+vehicleMarksHTML(batch,f.time)+'</svg></div><figcaption>实际采样 '+f.time.toFixed(2)+' 秒 · 目标轨迹 #'+e.trackId+'</figcaption></figure>').join('')+(!selected.size?'<p>该区间没有已保存采样帧，请按起止时间回看原视频补抓。</p>':'')+'</article>';
  }).join('');
  return '<h2>YOLO车辆感知与交通统计</h2><p><b>实际离线推理 · 非直播。</b>场景配置：'+h(trafficSceneLabels[r.config.scene])+'。车辆分析与Qwen关键帧分析分别记录。</p>'+table(['分析帧数','采样率','末次分析时间','推理耗时','运行设备'],[[a.frames.length,a.sampleFps.toFixed(2)+'帧/秒',a.frames.at(-1)?.time.toFixed(3)+'秒',a.elapsedSeconds+'秒',a.model.device]])+
  '<p>检测模型：'+h(a.model.name)+' · 跟踪器：'+h(a.model.tracker)+' · 输入尺寸 '+a.model.inputSize+' · 检测阈值 '+a.model.confidence+'</p><p>视频SHA-256：'+h(a.source.sha256)+'<br>权重SHA-256：'+h(a.model.sha256)+'<br>分析时间：'+h(a.analyzedAt)+'</p>'+
  '<h3>区域与统计口径</h3>'+ (batch.frames[0]?'<div class="frame-image"><img src="'+h(batch.frames[0].image)+'" alt="交通统计区域及计数线"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none">'+zones+lines+'</svg></div>':'')+
  table(['区域','用途','归一化坐标'],r.config.zones.map(z=>[z.name,({road:'行驶观察',parking:'停车排除',crosswalk:'横道观察',ignore:'忽略'})[z.role],JSON.stringify(z.points)]))+
  '<p>过线以车辆框中心穿越有限线段计算；同一轨迹每条线每方向只计一次。A→B为有向线右侧到左侧，不代表地理方位。停车区内车辆不参与过线和停留候选；忽略区不参与统计。轨迹可能断裂和切换。</p>'+
  table(['画面车辆峰值','观察轨迹数','计数线通过次数','轨迹回看区域 / 待回看'],[[s.peak,s.tracks,r.config.lines.length?s.totalPasses:'未设置计数线',screen.groups.length+' / '+screen.groups.filter(g=>!g.status).length]])+
  '<h3>各方向进入与离开</h3><p>画面上方对应：'+h(({north:'北',east:'东',south:'南',west:'西',unknown:'未确认'})[r.config.orientation||'unknown'])+'。'+(r.config.orientation&&r.config.orientation!=='unknown'?'当前朝向按用户设置显示，新素材需重新核对。':'朝向未确认，仅按画面上下左右显示。')+'断面依据：'+h(r.config.layoutSource==='trajectory'?'自动移动轨迹估计，待核对':'已配置区域，可人工修订')+'</p>'+table(['来车方向','进入次数','离开次数','覆盖情况'],flow.rows.map(x=>[x.name,x.covered?x.incoming:'未统计',x.covered?x.outgoing:'未统计',x.covered?'已设断面':'未覆盖']))+table(['方向轴','进入轨迹数','覆盖'],flow.groups.map(x=>[x.name,x.count,x.covered?'已覆盖':'仅已覆盖方向']))+'<p>按入口归并后的进入轨迹：'+flow.totalIncoming+'条。进入与离开分开统计；同一跟踪编号每入口每方向只计一次，多断面原始次数不等于去重车辆数。遮挡、漏检、编号切换均会影响计数。0仅表示未观测过线，不代表实际无车。</p>'+table(['来向','去向','可关联轨迹数'],flow.movements.map(x=>[x.from,x.to,x.count]))+'<h3>原始断面与车型记录</h3>'+table(['计数线','A→B次数','B→A次数','合计'],s.lines.map(l=>[l.name,l.forward,l.backward,l.forward+l.backward]))+table(['车型','轨迹数（不等同真实去重车辆数）'],s.classes.map(x=>[x.label,x.count]))+
  (r.config.lines.length?'<h3>分时过线次数</h3>'+bars:'<p>未配置计数线，未生成车流量。</p>')+
  '<h3>区域回看任务（不等于已确认异常）</h3><p>'+h(screen.note)+'</p>'+table(['区域','类型','轨迹数','比较或停留片段(秒)','测量依据','核查建议','人工结论'],screen.groups.map(g=>[g.zone,g.title||'持续低位移',g.trackIds.length,g.duration.toFixed(2),g.evidence||'持续低位移'+g.duration.toFixed(1)+'秒',g.reason,g.status==='excluded'?'已核对，正常现象':g.status==='confirmed'?'已核对，需继续跟进':'待回看']))+
  '<h3>连续证据与人工结论</h3><p>低位移记录：同一轨迹位于指定区域，归一化中心距起点不超过0.008，记录阈值为 '+r.config.stopSeconds+' 秒；不是实际速度或违规判定。未使用交通信号相位。</p>'+
  table(['轨迹','区域','首次/最后时间(秒)','持续(秒)','人工结论'],screen.review.map(e=>['#'+e.trackId+' '+e.label,e.zone,e.start.toFixed(3)+' / '+e.end.toFixed(3),e.duration.toFixed(2),({confirmed:'已确认观察现象',excluded:'已排除'})[r.reviews[e.id]]||'待复核']))+
  '<h3>普通低位移观察（不算问题）</h3>'+table(['观察区域','轨迹数','记录片段数','时间范围(秒)'],screen.observations.map(g=>[g.zone,g.trackIds.length,g.segments,g.start.toFixed(2)+'—'+g.end.toFixed(2)]))+'<p>普通停车、正常等待和静止车辆不会因此被认定异常。时间范围不代表连续停留总时长。</p><h3>需核查事件邻近画面</h3>'+evidence+'<h3>交通过线明细</h3>'+table(['时间(秒)','轨迹ID','计数线','方向'],s.passes.map(p=>[p.time.toFixed(3),p.trackId,p.line,p.direction]))+
  '<h3>连续路况分析</h3>'+table(['区域','起始窗口平均车辆','较多窗口平均车辆','可比较轨迹低位移比例','说明'],screen.conditions.map(c=>[c.zone,c.baseline.toFixed(1),c.peak.toFixed(1),c.slowRatio===null?'未计算':Math.round(c.slowRatio*100)+'%（非置信度）',c.description]))+
  '<h3>路况与疏导参考</h3><ul>'+trafficAdvice(r).map(x=>'<li>'+h(x)+'</li>').join('')+'</ul><h3>数据质量与局限</h3><ul>'+a.warnings.map(x=>'<li>'+h(x)+'</li>').join('')+'</ul><p>本次仅分析 '+a.source.duration.toFixed(2)+' 秒录像，不外推全天流量或高峰预测。十字路口、环岛和跨线桥均有实际录像识别结果；尚未进行人工标注的计数误差评估。</p>';
}
export function vehicleMarksHTML(batch:Batch,time:number){
  if(!batch.traffic)return '';const f=closestTrafficFrame(batch.traffic.analysis,time);if(!f||Math.abs(f.time-time)>.001)return '';
  return f.objects.map(o=>'<rect x="'+o.x*1000+'" y="'+o.y*1000+'" width="'+o.width*1000+'" height="'+o.height*1000+'" fill="none" stroke="#159b82" stroke-width="2"/><text x="'+o.x*1000+'" y="'+Math.max(18,o.y*1000-4)+'" fill="#17a079" stroke="white" stroke-width="2" paint-order="stroke" font-size="20">'+h(o.id===null?'未关联':'#'+o.id)+'</text>').join('');
}
