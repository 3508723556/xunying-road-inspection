import type { Batch, Finding, Frame } from './types';
const baseFinding = (id: string, title: string, type: Finding['type'], evidence: string): Finding => ({
  id, title, type, evidence, location: '合成画面右侧下行通道附近', priority: 'medium', recommendation: '回看前后画面，核对现象后记录人工结论。',
  origin: 'sample', review: 'pending', note: '',
});
async function imageData(url: string) {
  const response = await fetch(url); if (!response.ok) throw new Error('示例素材读取失败，请重试。');
  return new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error('无法读取示例图片。')); response.blob().then(b => r.readAsDataURL(b)).catch(reject); });
}
export async function createDemo(): Promise<Batch> {
  const frames: Frame[] = await Promise.all([2.5,7.5,12.5,17.5,22.5,27.5].map(async (time, i) => ({
    id: 'demo-frame-' + i, time, image: await imageData('/demo/frame-' + (i + 1) + '.jpg'), status: 'ready', findings: [],
  })));
  frames[2].findings = [{ ...baseFinding('demo-finding-1', '橙色障碍物示意', 'obstruction', '合成画面中可见橙色障碍物及锥桶图形；这是预置人工标注，不是AI识别。'), review: 'confirmed', note: '流程示例：已人工确认图形存在，待记录后续处理。' }];
  frames[4].findings = [baseFinding('demo-finding-2', '车辆聚集示意待复核', 'vehicle_queue', '合成画面中，障碍物左侧绘制了数辆靠近排列的车辆；仅为流程示例。')];
  frames[5].findings = [baseFinding('demo-finding-3', '同一区域的后续抓拍', 'obstruction', '后续合成画面再次出现橙色障碍物，可练习归入已有事件，避免重复计数。')];
  frames[2].findings[0].region = {x:.625,y:.54,width:.12,height:.09,origin:'manual'};
  frames[5].findings[0].region = {x:.625,y:.54,width:.12,height:.09,origin:'manual'};
  return {
    version: 1, id: 'demo-' + Date.now(), name: '道路巡查 · 合成流程示例', scene: 'traffic', sample: true, createdAt: new Date().toISOString(),
    video: { name: '原创合成道路示例.mp4', size: 0, duration: 30, fingerprint: 'demo-traffic-v1' }, frames,
    cases: [{ id: 'demo-case-1', title: '橙色障碍物示意', findingIds: ['demo-finding-1'], status: 'todo', assignee: '', note: '合成示例，不代表真实现场事件。', createdAt: new Date().toISOString() }],
  };
}
