import {trafficReview} from './traffic.ts';
import {trafficReportHTML,vehicleMarksHTML} from './traffic-report.ts';
import { footageFor,channelFor } from './footage.ts';
function localTime(value: string) { const date = new Date(value); return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(date) + '（北京时间）' : value; }
import type { Batch, Frame } from './types.ts';
import { findingLabels, priorityLabels, reviewLabels, sceneLabels } from './types.ts';
import { allFindings, clock, csvCell, escapeHTML as h, nextSteps, stats } from './domain.ts';
function imageHTML(frame: Frame, batch:Batch) {
  const marks = frame.findings.map((f, i) => {
    const r = f.region; if (!r) return '';
    const color = r.origin === 'manual' ? '#3987eb' : '#dfa13b';
    return '<rect x="' + r.x*1000 + '" y="' + r.y*1000 + '" width="' + r.width*1000 + '" height="' + r.height*1000 + '" fill="none" stroke="' + color + '" stroke-width="3" vector-effect="non-scaling-stroke"/><text x="' + (r.x*1000+5) + '" y="' + Math.max(24,r.y*1000-8) + '" fill="' + color + '" font-size="26">' + (i+1) + '</text>';
  }).join('')+vehicleMarksHTML(batch,frame.time);
  return '<div class="frame-image"><img src="' + h(frame.image) + '" alt="采样关键帧与候选标注"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">' + marks + '</svg></div>' + (marks ? '<p class="meta">绿框：YOLO车辆；蓝框：人工标注；橙框：AI候选区域。区域标注需复核，不代表违法或安全结论。</p>' : '');
}

export function reportCSV(batch: Batch) {
  const rows: unknown[][] = [['批次', '视频文件', '时间点(秒)', '来源', '类别', '标题', '相对位置', '可见依据', '复核优先级', '人工结论', '复核备注', '归属事件', '处理状态', '负责人', '处理记录']];
  allFindings(batch).forEach(({ frame, finding: f }) => {
    const c = batch.cases.find(c => c.findingIds.includes(f.id));
    rows.push([batch.name, batch.video.name, frame.time, f.origin === 'ai' ? 'AI初筛' : f.origin === 'sample' ? '合成示例人工标注' : '人工登记', findingLabels[f.type], f.title, f.location, f.evidence, priorityLabels[f.priority], reviewLabels[f.review], f.note, c?.title || '', c ? ({ todo: '待处理', doing: '处理中', closed: '已关闭' }[c.status]) : '', c?.assignee || '', c?.note || '']);
  });
  if(batch.traffic)for(const g of trafficReview(batch.traffic).groups)rows.push([batch.name,batch.video.name,g.start,'YOLO轨迹规则',g.title||'持续低位移回看',g.zone,g.zone,g.trackIds.length+'条轨迹；'+(g.evidence||'最长连续片段'+g.duration.toFixed(1)+'秒')+'；'+g.reason,'需回看',g.status==='excluded'?'已核对，正常现象':g.status==='confirmed'?'已核对，需跟进':'待回看','','','','','']);
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
export function reportHTML(batch: Batch) {
  const s = stats(batch), entries = allFindings(batch), source = footageFor(batch),ruleGroups=batch.traffic?trafficReview(batch.traffic).groups:[];
  const sourceNote = source ? '<p class="notice"><b>真实航拍录像 · 非直播</b><br>演示通道：'+h(channelFor(source.id)?.label||'历史录像')+' · 录像独立记录，不代表真实设备在线<br>素材：' + h(source.title) + ' · 署名／提供方：' + h(source.author) + ' · 素材日期：' + h(source.filmed) + '<br>来源：<a href="' + source.sourceURL + '">原始素材页</a> · <a href="' + source.licenseURL + '">' + source.license + '</a><br>修改说明：' + h(source.changes) + '</p>' : '';
  const cases = batch.cases.map(c => {
    const refs = entries.filter(x => c.findingIds.includes(x.finding.id));
    return '<article><h3>' + h(c.title) + '</h3><p>' + h(({ todo: '待处理', doing: '处理中', closed: '已关闭' })[c.status]) + ' · 负责人：' + h(c.assignee || '未指定') + '</p><p>关联证据：' + refs.map(x => h(clock(x.frame.time))).join('、') + '</p><p>处理记录：' + h(c.note || '尚未记录') + '</p></article>';
  }).join('');
  const frames = [...batch.frames].sort((a, b) => a.time - b.time).map(f => {
    const content = f.findings.map(x => '<article><h3>' + h(x.title) + ' <em>' + h(reviewLabels[x.review]) + '</em></h3><p>来源：' + h(x.origin === 'ai' ? 'AI初筛' : x.origin === 'sample' ? '合成示例人工标注' : '人工登记') + ' · 类别：' + h(findingLabels[x.type]) + ' · ' + h(priorityLabels[x.priority]) + '</p><p><b>位置：</b>' + h(x.location) + '</p><p><b>可见依据：</b>' + h(x.evidence) + '</p><p><b>复核建议：</b>' + h(x.recommendation) + '</p>'+ (x.evidenceFrameIds?.length?'<p><b>同一线索的补充证据时间：</b>'+x.evidenceFrameIds.map(id=>batch.frames.find(f=>f.id===id)).filter((f):f is Frame=>!!f).map(f=>h(f.time.toFixed(2))+'秒').join('、')+'</p>':'') + '<p><b>人工备注：</b>' + h(x.note || '未填写') + '</p></article>').join('');
    return '<section class="frame"><h2>采样 ' + h(clock(f.time)) + ' <small>' + h(f.time.toFixed(2)) + ' 秒</small></h2>' + imageHTML(f,batch) + (f.selection?'<p><b>选帧依据：</b>'+h(f.selection.reason)+'</p>':'<p>选帧依据：旧版抽样记录</p>') + '<p><b>分析状态：</b>' + h(({ ready: '未分析', analyzing: '尚未完成', success: 'AI分析完成', error: '分析失败' })[f.status]) + '</p>' + (f.assessment ? '<p><b>AI概述：</b>' + h(f.assessment.summary) + '</p><p><b>模型：</b>' + h(f.assessment.model) + ' · ' + h(localTime(f.assessment.analyzedAt)) + '</p><p><b>局限：</b>' + h(f.assessment.limitations.join('；') || '仍需结合原视频与现场信息复核') + '</p>' : '') + (f.error ? '<p>失败原因：' + h(f.error) + '</p>' : '') + (f.assessment?.observations?.length?'<details><summary>普通观察信息（未登记为问题） '+f.assessment.observations.length+'条</summary>'+f.assessment.observations.map(o=>'<p><b>'+h(o.title)+'</b>：'+h(o.reason)+'<br>原始可见描述：'+h(o.evidence)+'</p>').join('')+'</details>':'') + (content || '<p>本帧没有登记需复核问题；观察记录与分析局限仍应保留。</p>') + '</section>';
  }).join('');
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + h(batch.name) + ' · 巡查报告</title><style>body{font:16px/1.75 system-ui,"Microsoft YaHei",sans-serif;color:#183047;max-width:950px;margin:36px auto;padding:0 24px}h1{font-size:30px;line-height:1.3}h2{font-size:21px;border-bottom:1px solid #dbe4eb;padding-bottom:10px}h3{font-size:17px;margin:0 0 8px}small{font-size:14px;font-weight:400;color:#617284}em{font-size:14px;font-style:normal;background:#eaf1f6;padding:4px 9px;border-radius:4px}article{background:#f5f8fa;border:1px solid #dbe4eb;border-radius:9px;padding:16px;margin:12px 0}p{margin:7px 0;white-space:pre-wrap;overflow-wrap:anywhere}img{width:100%;max-height:420px;object-fit:contain;background:#102231;border-radius:8px}.notice{background:#fff5df;padding:14px;border-left:4px solid #db9a28}.frame{break-before:auto;margin:30px 0}.meta{color:#617284}footer{margin-top:40px;border-top:1px solid #dbe4eb;padding-top:16px;color:#617284}@media print{body{margin:0;max-width:none;font-size:11pt}article,img{break-inside:avoid}h2,h3{break-after:avoid}img{max-height:280px}}.frame-image{position:relative;line-height:0}.frame-image img{width:100%;height:auto;max-height:none!important;display:block}.frame-image svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}</style></head><body><p class="meta">巡鹰 · 道路交通视频巡查工作台</p><h1>' + h(batch.name) + '</h1><p>场景：' + h(sceneLabels[batch.scene]) + ' · 视频：' + h(batch.video.name) + ' · 时长：' + h(batch.video.duration.toFixed(1)) + '秒</p><p class="meta">批次创建：' + h(localTime(batch.createdAt)) + ' · 导出：' + h(localTime(new Date().toISOString())) + '</p>' + sourceNote + (batch.sample ? '<p class="notice">合成流程示例，非真实航拍。示例人工标注不代表模型识别结果。</p>' : '') + '<p class="notice">本报告为视频抽样初筛及人工复核记录，不覆盖全部视频时段，不构成交通违法、事故责任或设施安全鉴定。未完成分析、失败帧及待复核项均保留，未自动视为正常。</p><h2>批次概况</h2><p>关键帧 ' + s.frames + ' 张 · AI分析完成 ' + s.analyzed + ' 张 · 分析失败 ' + s.failed + ' 张</p><p>候选条目：待复核 ' + s.pending + ' · 已确认 ' + s.confirmed + ' · 已排除 ' + s.excluded + ' · 需补拍 ' + s.recheck + '</p><p>轨迹回看：待回看 '+s.rulePending+' · 已核对保留 '+ruleGroups.filter(g=>g.status==='confirmed').length+' · 正常排除 '+ruleGroups.filter(g=>g.status==='excluded').length+'。按区域合并，与图像候选分列；均不等于已确认异常。</p><p>归档事件 ' + s.cases + ' 起 · 已关闭 ' + s.closed + ' 起。事件数按人工归档计算，同一事件可以关联多张抓拍。</p><p>实际采样时间点：' + [...batch.frames].sort((a,b) => a.time-b.time).map(f => h(f.time.toFixed(2)) + '秒').join('、') + '</p><h2>本批次复核建议</h2><ul>' + nextSteps(batch).map(s => '<li>' + h(s) + '</li>').join('') + '</ul><p class="meta">建议随本批次记录生成，不属于实时交通调度。</p><h2>事件与处理记录</h2>' + (cases || '<p>暂无已确认归档事件。</p>') + trafficReportHTML(batch) + '<h2>逐帧证据与复核</h2>' + frames + '<footer>原视频未包含在此报告中。关键帧及记录来源于本批次；回看需保留原视频。</footer></body></html>';
}
export function download(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name.replace(/[\\/:*?"<>|]/g, '_'); document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
