import type { Batch, Frame } from './types';
import { aerialFootage } from './footage';
import { sampleTimes } from './domain';
import {validateTraffic} from './traffic';
import {autoTrafficConfig} from './flow';
async function imageData(url: string) {
  const response = await fetch(url); if (!response.ok) throw new Error('航拍素材读取失败，请重试。');
  return new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error('无法读取示例图片。')); response.blob().then(b => r.readAsDataURL(b)).catch(reject); });
}
export async function createDemo(): Promise<Batch> {
  const analysis=validateTraffic(await fetch(aerialFootage.path+'/traffic-analysis.json').then(r=>{if(!r.ok)throw Error('YOLO示例结果加载失败');return r.json();}));
  const frames: Frame[] = await Promise.all(sampleTimes(aerialFootage.duration).slice(0,1).map(async (time, i) => ({
    id: 'aerial-frame-' + i, time, image: await imageData(aerialFootage.path + '/frame-' + (i + 1) + '.jpg'), status: 'ready', findings: [],selection:{kind:'overview',reason:'素材概览；候选证据将根据实际轨迹和停留规则自动抓取。'},
  })));
  return {
    version: 1, id: 'aerial-' + Date.now(), name: aerialFootage.label, scene: 'traffic', sample: false, createdAt: new Date().toISOString(),
    video: { name: '十字路口-垂直俯拍.mp4', size: 0, duration: aerialFootage.duration, fingerprint: aerialFootage.id, assetId: aerialFootage.id }, frames,
    cases: [],
    traffic: {analysis,config:autoTrafficConfig(analysis),reviews:{}},
  };
}
