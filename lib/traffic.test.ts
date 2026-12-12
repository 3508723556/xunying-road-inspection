import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assertTrafficVideo,trafficStats,validateTraffic,validateTrafficRecord,type TrafficRecord,type Vehicle} from './traffic.ts';
import {trafficReportHTML} from './traffic-report.ts';
import type {Batch} from './types.ts';
const object=(id:number,x:number,y=.4):Vehicle=>({id,classId:2,label:'汽车',confidence:.9,x,y,width:.02,height:.02});
function fixture(frames:{time:number;objects:Vehicle[]}[]):TrafficRecord{return {analysis:{version:1,source:{name:'test.mp4',sha256:'a'.repeat(64),width:1000,height:1000,duration:10},model:{name:'test',sha256:'b'.repeat(64),tracker:'ByteTrack',inputSize:960,confidence:.25,device:'cpu'},analyzedAt:'2026-12-12T00:00:00Z',sampleFps:2,elapsedSeconds:1,frames,warnings:[]},config:{scene:'intersection',zones:[],lines:[{id:'line',name:'入口',points:[{x:.5,y:.2},{x:.5,y:.8}]}],stopSeconds:2},reviews:{}};}
test('同一轨迹每条线每方向计一次；有限线段外穿越不计',()=>{
  const r=fixture([{time:0,objects:[object(1,.4),object(2,.4,.9)]},{time:.5,objects:[object(1,.6),object(2,.6,.9)]},{time:1,objects:[object(1,.4)]},{time:1.5,objects:[object(1,.6)]}]);
  const s=trafficStats(r);assert.equal(s.totalPasses,2);assert.equal(s.tracks,2);assert.equal(s.peak,2);
});
test('轨迹中断后跨线不补算，停车排除区不产生停留候选',()=>{
  const r=fixture([{time:0,objects:[object(1,.4)]},{time:3,objects:[object(1,.6)]}]);assert.equal(trafficStats(r).totalPasses,0);
  r.analysis.frames=Array.from({length:9},(_,i)=>({time:i*.5,objects:[object(1,.4)]}));
  const points=[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];r.config.zones=[{id:'road',name:'行驶区',role:'road',points}];
  assert.equal(trafficStats(r).events.length,1);assert.equal(trafficStats(r).events[0].duration,4);
  r.config.zones.push({id:'park',name:'停车',role:'parking',points});assert.equal(trafficStats(r).events.length,0);
});
test('无轨迹ID只贡献画面数量，不贡献去重轨迹或车流量',()=>{
  const r=fixture([{time:0,objects:[{...object(1,.4),id:null}]},{time:.5,objects:[{...object(1,.6),id:null}]}]);
  const s=trafficStats(r);assert.equal(s.peak,1);assert.equal(s.tracks,0);assert.equal(s.totalPasses,0);
});
test('拒绝越界、重复时间和非法区域数据',()=>{
  const r=fixture([{time:0,objects:[object(1,.4)]}]);assert.equal(validateTrafficRecord(r),r);
  r.analysis.frames.push({time:0,objects:[]});assert.throws(()=>validateTraffic(r.analysis));r.analysis.frames.pop();
  r.analysis.frames[0].objects[0].x=.999;assert.throws(()=>validateTraffic(r.analysis));
});
test('分析结果必须与视频指纹及时长对应',()=>{
  const {analysis}=fixture([{time:0,objects:[]}]);assert.doesNotThrow(()=>assertTrafficVideo(analysis,'a'.repeat(64),10));
  assert.throws(()=>assertTrafficVideo(analysis,'b'.repeat(64),10));assert.throws(()=>assertTrafficVideo(analysis,'a'.repeat(64),12));
});
test('交通报告保留模型来源、计数口径和复核，并转义区域名称',()=>{
  const r=fixture([{time:0,objects:[object(1,.4)]},{time:.5,objects:[object(1,.6)]}]);r.config.lines[0].name='<script>alert(1)</script>';
  const batch={traffic:r,frames:[]} as unknown as Batch;const html=trafficReportHTML(batch);
  assert.ok(html.includes('实际离线推理'));assert.ok(html.includes('不代表地理方位'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));
});
