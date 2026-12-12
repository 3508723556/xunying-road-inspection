import type { Batch } from './types.ts';

const legacyFootage = {
  id: 'jane-byrne-2022-v1',
  title: 'Jane M. Byrne Interchange Traffic',
  label: '芝加哥道路交通 · 真实航拍录像',
  author: 'Sea Cow',
  filmed: '2022-04-01',
  sourceURL: 'https://commons.wikimedia.org/wiki/File:Jane_M._Byrne_Interchange_Traffic.webm',
  authorURL: 'https://commons.wikimedia.org/wiki/User:Sea_Cow',
  license: 'CC BY-SA 4.0',
  licenseURL: 'https://creativecommons.org/licenses/by-sa/4.0/',
  changes: '截取原片前30秒，转码为1600×900、30fps的H.264视频并提取JPEG关键帧，未改变播放速度。报告中的标注为后续叠加。视频、截图及其标注版本按CC BY-SA 4.0提供。',
  path: '/footage/jane-byrne-2022',
  duration: 30,
} as const;

export const aerialFootage = {
  id: 'mixkit-crossroads-60-v1',
  title: 'Busy intersection aerial view',
  label: '十字路口 · 垂直俯拍录像',
  author: 'Mixkit',
  filmed: '来源页未注明',
  sourceURL: 'https://mixkit.co/free-stock-video/busy-intersection-aerial-view-60/',
  authorURL: 'https://mixkit.co/',
  license: 'Mixkit Stock Video Free License',
  licenseURL: 'https://mixkit.co/license/#videoFree',
  changes: '选取原片前30秒的连续固定俯拍画面，保留1920×1080分辨率，转码为24fps H.264并提取JPEG关键帧，未改变播放速度，未循环拼接、未添加异常。页面时间点相对于截取片段。报告标注为后续叠加；素材使用遵循Mixkit Stock Video Free License。',
  path: '/footage/mixkit-crossroads-60',
  duration: 30,
} as const;

export function knownFootage(assetId: string | undefined) {
  return [aerialFootage, legacyFootage].find(item => item.id === assetId) || null;
}

export function footageFor(batch: Batch) {
  return knownFootage(batch.video.assetId);
}

export function savedVideoURL(batch: Batch) {
  const footage = footageFor(batch);
  if (footage) return footage.path + '/video.mp4';
  return batch.sample ? '/demo/traffic-demo.mp4' : '';
}
