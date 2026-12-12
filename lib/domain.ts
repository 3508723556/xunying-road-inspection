import type { Batch, Case, Finding, Frame, Review } from './types.ts';
import { knownFootage } from './footage.ts';
import { trafficReview,validateTrafficRecord } from './traffic.ts';

export function sampleTimes(duration: number, count = 6): number[] {
  if (!Number.isFinite(duration) || duration <= 0 || duration > 60 || !Number.isInteger(count) || count < 1 || count > 12) throw new Error('请选择不超过60秒的有效视频。');
  return Array.from({ length: count }, (_, i) => Math.round(duration * (i + 0.5) / count * 1000) / 1000);
}
export function clock(seconds: number): string {
  const n = Math.max(0, Math.floor(seconds));
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
}
export function allFindings(batch: Batch) {
  return batch.frames.flatMap(frame => frame.findings.map(finding => ({ frame, finding })));
}
export function stats(batch: Batch) {
  const findings = allFindings(batch),rulePending=batch.traffic?trafficReview(batch.traffic).groups.filter(g=>!g.status).length:0;
  return {
    rulePending,frames: batch.frames.length, analyzed: batch.frames.filter(f => f.status === 'success').length,
    failed: batch.frames.filter(f => f.status === 'error').length,
    pending: findings.filter(x => x.finding.review === 'pending').length,
    confirmed: findings.filter(x => x.finding.review === 'confirmed').length,
    excluded: findings.filter(x => x.finding.review === 'excluded').length,
    recheck: findings.filter(x => x.finding.review === 'recheck').length,
    cases: batch.cases.length, closed: batch.cases.filter(x => x.status === 'closed').length,
  };
}
export function nextSteps(batch: Batch): string[] {
  const s = stats(batch), entries = allFindings(batch);
  const urgent = entries.filter(x => x.finding.priority === 'high' && x.finding.review === 'pending').length;
  const steps: string[] = [];
  if (urgent) steps.push('先回看 ' + urgent + ' 条优先复核线索的前后画面，核对可见证据。');
  if (s.pending) steps.push('还有 ' + s.pending + ' 条候选线索待人工复核，确认、排除或要求补拍。');
  if(s.rulePending)steps.push('还有 '+s.rulePending+' 条轨迹回看任务：查看前中后画面，先排除正常停车或等红灯，再记录结论。');
  if (s.recheck) steps.push('为 ' + s.recheck + ' 条需补拍线索补充更清晰的画面或现场信息。');
  if (s.failed) steps.push('重试 ' + s.failed + ' 张失败帧；失败不代表画面正常。');
  const waiting = batch.frames.filter(f => f.status === 'ready' || f.status === 'analyzing').length;
  if (waiting) steps.push('还有 ' + waiting + ' 张关键帧未完成AI分析，可补充人工检查或配置视觉接口后分析。');
  const open = s.cases - s.closed;
  if (open) steps.push('跟进 ' + open + ' 起未关闭事件，记录现场核查与实际处理进展。');
  if (!steps.length) steps.push(entries.length ? '本批次当前登记项目已复核；仍需关注抽样间隔及未覆盖时段。' : '当前没有登记候选疑点，仍需结合抽样范围及原视频核对，不能据此判定道路正常。');
  return steps;
}
export function reviewFinding(batch: Batch, id: string, review: Review, note: string, target?: { caseId?: string; title?: string; newId: string }): Batch {
  const entry = allFindings(batch).find(x => x.finding.id === id);
  if (!entry) throw new Error('该候选项已不存在，请重新选择。');
  if (review === 'excluded' && !note.trim()) throw new Error('请填写排除依据，便于报告追溯。');
  if (target?.caseId && !batch.cases.some(c => c.id === target.caseId)) throw new Error('所选事件已不存在。');
  let cases = batch.cases.map(c => ({ ...c, findingIds: c.findingIds.filter(f => f !== id) }));
  if (review === 'confirmed') {
    if (!target) throw new Error('请指定事件归属。');
    if (target.caseId) cases = cases.map(c => c.id === target.caseId ? { ...c, findingIds: [...c.findingIds, id] } : c);
    else cases.push({ id: target.newId, title: (target.title || entry.finding.title).trim().slice(0, 120), findingIds: [id], status: 'todo', assignee: '', note: '', createdAt: new Date().toISOString() });
  }
  cases = cases.filter(c => c.findingIds.length);
  return { ...batch, cases, frames: batch.frames.map(f => ({ ...f, findings: f.findings.map(x => x.id === id ? { ...x, review, note: note.trim().slice(0, 2000) } : x) })) };
}
export function resetAnalysis(batch: Batch, scene: Batch['scene']): Batch {
  return { ...batch, scene,automatic:undefined, cases: [], frames: batch.frames.map(f => ({ id: f.id, time: f.time, image: f.image,selection:f.selection, status: 'ready', findings: [] })) };
}
export function escapeHTML(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
export function csvCell(value: unknown) {
  let text = String(value ?? '');
  if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
export function validRegion(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  return ['x','y','width','height'].every(k => typeof r[k] === 'number' && Number.isFinite(r[k])) &&
    (r.x as number) >= 0 && (r.y as number) >= 0 && (r.width as number) > 0 && (r.height as number) > 0 &&
    (r.x as number)+(r.width as number) <= 1.000001 && (r.y as number)+(r.height as number) <= 1.000001;
}
export function restoreBatch(value: unknown): Batch {
  const b = value as Batch;
  const str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n;
  if (!b || b.version !== 1 || !str(b.id, 100) || !str(b.name, 120) || !['traffic', 'parking', 'facilities'].includes(b.scene) || typeof b.sample !== 'boolean' || !b.video || !str(b.video.name, 250) || !str(b.video.fingerprint, 100) || !Number.isFinite(b.video.duration) || b.video.duration <= 0 || b.video.duration > 60 || !Array.isArray(b.frames) || b.frames.length > 18 || !Array.isArray(b.cases) || b.cases.length > 100) throw new Error('本地记录格式无效。');
  if (b.video.assetId !== undefined && !knownFootage(b.video.assetId)) throw new Error('本地素材标识无效。');
  if(b.traffic)validateTrafficRecord(b.traffic);
  if(b.reviewPolicyVersion!==undefined&&b.reviewPolicyVersion!==2&&b.reviewPolicyVersion!==3&&b.reviewPolicyVersion!==4)throw Error('复核规则版本无效。');
  if(b.automatic&&(b.automatic.version!==2||!['running','done','error','paused'].includes(b.automatic.status)||!str(b.automatic.message,1000)||(b.automatic.jobId!==undefined&&!/^[a-f0-9]{32}$/.test(b.automatic.jobId))))throw Error('自动分析记录无效。');
  const ids = new Set<string>();
  for (const f of b.frames) {
    if(f.selection&&(!['overview','candidate','manual'].includes(f.selection.kind)||!str(f.selection.reason,400)))throw Error('选帧依据无效。');
    if(f.assessment?.comparedTimes&&(!Array.isArray(f.assessment.comparedTimes)||f.assessment.comparedTimes.length>3||f.assessment.comparedTimes.some(t=>!Number.isFinite(t)||t<0||t>b.video.duration)))throw Error('对比画面时间无效。');
    if(f.assessment?.observations&&(!Array.isArray(f.assessment.observations)||f.assessment.observations.length>40||f.assessment.observations.some(o=>!str(o.title,120)||!str(o.location,400)||!str(o.evidence,800)||!str(o.reason,400))))throw Error('观察记录无效。');
    if (!str(f.id, 100) || ids.has(f.id) || !Number.isFinite(f.time) || f.time < 0 || f.time > b.video.duration || !str(f.image, 2_500_000) || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.image) || !['ready', 'analyzing', 'success', 'error'].includes(f.status) || !Array.isArray(f.findings) || f.findings.length > 20) throw new Error('本地关键帧记录无效。');
    ids.add(f.id);
    for (const x of f.findings) {
      if (!str(x.id, 120) || ids.has(x.id) || !str(x.title, 120) || !str(x.evidence, 800) || !str(x.location, 400) || !str(x.recommendation, 800) || !str(x.note, 2000) || !['pending', 'confirmed', 'excluded', 'recheck'].includes(x.review) || !['ai', 'manual', 'sample'].includes(x.origin) || !['high', 'medium', 'low'].includes(x.priority) || !['obstruction', 'lane_occupation', 'vehicle_queue', 'parking_access', 'facility_damage', 'other'].includes(x.type)) throw new Error('本地复核记录无效。');
      ids.add(x.id);
      if(x.evidenceFrameIds&&(!Array.isArray(x.evidenceFrameIds)||x.evidenceFrameIds.length>18||x.evidenceFrameIds.some(id=>!b.frames.some(f=>f.id===id))))throw Error('关联关键帧无效。');
      if (x.region && (!validRegion(x.region) || !['ai','manual'].includes(x.region.origin))) throw new Error('本地图片标注无效。');
    }
    if (f.assessment && (!str(f.assessment.summary, 800) || !Array.isArray(f.assessment.limitations) || f.assessment.limitations.some(x => !str(x, 400)) || !str(f.assessment.model, 120) || !str(f.assessment.analyzedAt, 80) || !['usable', 'limited', 'unusable'].includes(f.assessment.quality) || !['suspected', 'clear', 'uncertain'].includes(f.assessment.outcome))) throw new Error('本地分析记录无效。');
    if (f.status === 'analyzing') { f.status = 'error'; f.error = '上次分析被中断，可重试。'; }
    if (f.status === 'success' && !f.assessment) throw new Error('本地分析记录不完整。');
  }
  const confirmed = new Set(b.frames.flatMap(f => f.findings.filter(x => x.review === 'confirmed').map(x => x.id)));
  const linked = new Set<string>();
  for (const c of b.cases) {
    if (!str(c.id, 100) || ids.has(c.id) || !str(c.title, 120) || !str(c.assignee, 80) || !str(c.note, 2000) || !['todo', 'doing', 'closed'].includes(c.status) || !Array.isArray(c.findingIds) || !c.findingIds.length) throw new Error('本地事件记录无效。');
    ids.add(c.id);
    for (const id of c.findingIds) { if (!confirmed.has(id) || linked.has(id)) throw new Error('事件证据关联无效。'); linked.add(id); }
  }
  if (confirmed.size !== linked.size) throw new Error('已确认疑点缺少事件归属。');
  return b;
}
