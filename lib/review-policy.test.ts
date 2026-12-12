import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {screenFindings,upgradeReviewPolicy,mergeFrameResult} from './review-policy.ts';
import {roadFootage,knownFootage,droneChannels,channelFor} from './footage.ts';
import {autoTrafficConfig} from './flow.ts';
import {validateTraffic,trafficReview} from './traffic.ts';
import type {Batch,Finding,AnalysisResult} from './types.ts';
const candidate=(type:Finding['type'],title:string,evidence:string)=>({type,title,evidence,location:'右侧道路',priority:'medium' as const,recommendation:'回看'});
test('普通行驶、排队、阴影不登记为问题；明确倒伏障碍保留',()=>{
  const items=[candidate('lane_occupation','车辆正在通过斑马线','汽车位于横道内正常行驶'),candidate('vehicle_queue','右侧多辆车排队','可见车辆紧密排列'),candidate('other','路口阴影覆盖','高杆阴影落在斑马线上'),candidate('obstruction','疑似障碍物','一辆红色公交车正在转弯')];
  const result=screenFindings(items);assert.equal(result.findings.length,0);assert.equal(result.observations.length,4);
  assert.equal(screenFindings([candidate('obstruction','护栏倒伏','可见倒伏护栏横在车道内，车辆绕行')]).findings.length,1);
});
test('历史迁移只整理待复核AI线索，保留人工确认和归档内容',()=>{
  const ai={...candidate('vehicle_queue','普通排队','车辆紧密排列'),id:'a',origin:'ai',review:'pending',note:''} as Finding;
  const confirmed={...ai,id:'b',review:'confirmed'} as Finding,manual={...ai,id:'m',origin:'manual'} as Finding;
  const b={version:1,frames:[{id:'f',time:1,image:'x',status:'success',findings:[ai,confirmed,manual],assessment:{quality:'usable',outcome:'suspected',summary:'观察',limitations:[],model:'vl',analyzedAt:'now'}}],cases:[{id:'case',findingIds:['b']}]} as unknown as Batch;
  const next=upgradeReviewPolicy(b);assert.deepEqual(next.frames[0].findings.map(x=>x.id),['b','m']);assert.equal(next.frames[0].assessment?.observations?.length,1);assert.equal(next.cases,b.cases);assert.equal(upgradeReviewPolicy(next),next);
});
test('同一区域重复AI问题合并并保留另一帧的证据关联',()=>{
  const b={frames:[{id:'f1',time:1,findings:[],status:'ready'},{id:'f2',time:3,findings:[],status:'ready'}]} as unknown as Batch;
  const result={quality:'usable',outcome:'suspected',summary:'倒伏',limitations:[],model:'vl',analyzedAt:'now',findings:[candidate('obstruction','护栏倒伏','可见倒伏护栏横在车道内')]} as AnalysisResult;
  const a=mergeFrameResult(b,'f1',result,()=> 'id1'),c=mergeFrameResult(a,'f2',result,()=> 'id2');assert.equal(c.frames.flatMap(f=>f.findings).length,1);assert.deepEqual(c.frames[0].findings[0].evidenceFrameIds,['f2']);assert.equal(c.frames[1].status,'success');
});
test('三个通道、四段录像有对应真实视频和识别结果，不复用同一素材',()=>{
  assert.equal(roadFootage.length,4);assert.equal(droneChannels.length,3);assert.equal(droneChannels[1].views.length,2);const hashes=new Set<string>();
  for(const footage of roadFootage){const bytes=readFileSync(new URL('../public'+footage.path+'/video.mp4',import.meta.url)),a=validateTraffic(JSON.parse(readFileSync(new URL('../public'+footage.path+'/traffic-analysis.json',import.meta.url),'utf8')));assert.equal(createHash('sha256').update(bytes).digest('hex'),a.source.sha256);assert.equal(a.source.duration,footage.duration);hashes.add(a.source.sha256);assert.equal(knownFootage(footage.id)?.id,footage.id);assert.equal(trafficReview({analysis:a,config:autoTrafficConfig(a),reviews:{}}).review.length,0);}
  assert.equal(hashes.size,4);assert.equal(channelFor(roadFootage[3].id)?.id,'uav-02');
});
