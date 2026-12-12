import type { Batch, Frame } from './types';
import { aerialFootage,roadFootage } from './footage';
import { sampleTimes } from './domain';
import {validateTraffic} from './traffic';
import {autoTrafficConfig} from './flow';
async function imageData(url: string) {
  const response = await fetch(url); if (!response.ok) throw new Error('航拍素材读取失败，请重试。');
  return new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error('无法读取示例图片。')); response.blob().then(b => r.readAsDataURL(b)).catch(reject); });
}
export async function createDemo(assetId:string=aerialFootage.id): Promise<Batch> {
  const footage=roadFootage.find(f=>f.id===assetId)||aerialFootage;
  const analysis=validateTraffic(await fetch(footage.path+'/traffic-analysis.json').then(r=>{if(!r.ok)throw Error('YOLO示例结果加载失败');return r.json();}));
  const frames: Frame[] = await Promise.all([footage.id===aerialFootage.id?2.5:footage.id==='mixkit-overpass-52028-v1'?15:1].map(async (time, i) => ({
    id: 'aerial-frame-' + i, time, image: await imageData(footage.path + '/frame-' + (i + 1) + '.jpg'), status: 'ready', findings: [],selection:{kind:'overview',reason:'素材概览；普通车流仅作观察，证据充足的候选再抓拍。'},
  })));
  return {
    version: 1, id: 'aerial-' + Date.now(), name: footage.label, scene: 'traffic', sample: false, createdAt: new Date().toISOString(),
    video: { name: footage.label+'.mp4', size: 0, duration: footage.duration, fingerprint: footage.id, assetId: footage.id }, frames,
    cases: [],
    traffic: {analysis,config:autoTrafficConfig(analysis),reviews:{}},
  };
}
