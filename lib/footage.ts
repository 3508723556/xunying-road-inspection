import type { Batch } from './types.ts';

export const aerialFootage = {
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

export function footageFor(batch: Batch) {
  return batch.video.assetId === aerialFootage.id ? aerialFootage : null;
}

export function savedVideoURL(batch: Batch) {
  const footage = footageFor(batch);
  if (footage) return footage.path + '/video.mp4';
  return batch.sample ? '/demo/traffic-demo.mp4' : '';
}
