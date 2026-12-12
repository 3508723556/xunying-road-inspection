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

export const roundaboutFootage={
  id:'mixkit-roundabout-1614-v1',title:'Roundabout city traffic, aerial shot',label:'环岛 · 垂直俯拍录像',author:'Mixkit',filmed:'来源页未注明',sourceURL:'https://mixkit.co/free-stock-video/roundabout-city-traffic-aerial-shot-1614/',authorURL:'https://mixkit.co/',license:'Mixkit Stock Video Free License',licenseURL:'https://mixkit.co/license/#videoFree',
  changes:'保留原片前10秒连续俯拍，1920×1080转码为24fps H.264；未改变播放速度，未循环或添加异常。提取JPEG封面，报告与车辆框为后续叠加。画面含环形地面道路及下穿干道，分层统计，不能把二维轨迹相交当成冲突。',path:'/footage/mixkit-roundabout',duration:10,
} as const;
export const overpassFootage={
  id:'mixkit-overpass-52028-v1',title:'Aerial shot of a highway overpass on a sunny day',label:'立交桥 · 跨线桥俯拍录像',author:'Mixkit',filmed:'来源页未注明',sourceURL:'https://mixkit.co/free-stock-video/aerial-shot-of-a-highway-overpass-on-a-sunny-day-52028/',authorURL:'https://mixkit.co/',license:'Mixkit Stock Video Free License',licenseURL:'https://mixkit.co/license/#videoFree',
  changes:'保留原片前22秒连续俯拍，1920×1080转码为24fps H.264；未改变播放速度，未循环或添加异常。提取JPEG封面，报告与车辆框为后续叠加。此片为上下层分离的跨线桥，非完整互通立交；跨层遮挡段不推断车辆冲突。',path:'/footage/mixkit-overpass',duration:22,
} as const;
export const closeRoundaboutFootage={
  id:'mixkit-roundabout-close-1615-v1',title:'City traffic going around a roundabout from above',label:'环岛 · 近景俯拍录像',author:'Mixkit',filmed:'来源页未注明',sourceURL:'https://mixkit.co/free-stock-video/city-traffic-going-around-a-roundabout-from-above-1615/',authorURL:'https://mixkit.co/',license:'Mixkit Stock Video Free License',licenseURL:'https://mixkit.co/license/#videoFree',
  changes:'取原片前8秒近景连续画面，1920×1080、24fps H.264，未改变播放速度、未添加异常，非全景素材裁切。机位缓慢升高，车辆更清楚但覆盖较小；固定断面计数可能受相机运动影响，仅作参考。环道与下穿道路分层，跨层不推断冲突。',path:'/footage/mixkit-roundabout-close',duration:8,
} as const;
export const roadFootage=[aerialFootage,roundaboutFootage,overpassFootage,closeRoundaboutFootage] as const;
export const droneChannels=[
  {id:'uav-01',label:'无人机 01',scene:'十字路口',views:[aerialFootage]},
  {id:'uav-02',label:'无人机 02',scene:'环岛',views:[roundaboutFootage,closeRoundaboutFootage]},
  {id:'uav-03',label:'无人机 03',scene:'立交桥 · 跨线桥',views:[overpassFootage]},
] as const;
export function channelFor(assetId:string|undefined){return droneChannels.find(c=>c.views.some(v=>v.id===assetId))||null;}


export function knownFootage(assetId: string | undefined) {
  return [...roadFootage, legacyFootage].find(item => item.id === assetId) || null;
}

export function footageFor(batch: Batch) {
  return knownFootage(batch.video.assetId);
}

export function savedVideoURL(batch: Batch) {
  const footage = footageFor(batch);
  if (footage) return footage.path + '/video.mp4';
  return batch.sample ? '/demo/traffic-demo.mp4' : '';
}
