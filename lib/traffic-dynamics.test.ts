import test from 'node:test';
import assert from 'node:assert/strict';
import {trafficDynamics} from './traffic-dynamics.ts';
import type {TrafficRecord,Vehicle} from './traffic.ts';
const car=(id:number,x:number,y=.4):Vehicle=>({id,x,y,width:.025,height:.015,classId:2,label:'汽车',confidence:.9});
const fixture=(objects:(time:number)=>Vehicle[]):TrafficRecord=>({analysis:{version:1,source:{name:'test.mp4',sha256:'a'.repeat(64),width:1000,height:1000,duration:8},model:{name:'test.pt',sha256:'b'.repeat(64),tracker:'ByteTrack',device:'cpu',inputSize:960,confidence:.25},sampleFps:4,elapsedSeconds:1,analyzedAt:'now',warnings:[],frames:Array.from({length:32},(_,i)=>({time:i/4,objects:objects(i/4)}))},config:{scene:'intersection',stopSeconds:5,zones:[{id:'road',name:'道路',role:'road',points:[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}]}],lines:[]},reviews:{}});
test('先行驶再连续停下生成停车原因待核查；始终停放与持续行驶不伪称突然停车',()=>{
 const changed=fixture(t=>[car(1,t<2?.15+t*.1:.35)]);assert.ok(trafficDynamics(changed).clues.some(c=>c.kind==='move_stop'));
 assert.ok(!trafficDynamics(fixture(()=>[car(1,.35)])).clues.some(c=>c.kind==='move_stop'));
 assert.ok(!trafficDynamics(fixture(t=>[car(1,.15+t*.07)])).clues.some(c=>c.kind==='move_stop'));
});
test('新增车辆并伴随低位移形成队列增长；车辆多但持续移动不判积压',()=>{
 const r=fixture(t=>Array.from({length:t<3?3:7},(_,i)=>car(i+1,.1+i*.1)));assert.ok(trafficDynamics(r).clues.some(c=>c.kind==='queue_growth'));
 const flowing=fixture(t=>Array.from({length:7},(_,i)=>car(i+1,.1+i*.08+t*.025)));assert.equal(trafficDynamics(flowing).clues.length,0);
});
test('停车排除区和相机运动不产生固定坐标停车候选',()=>{
 const r=fixture(t=>[car(1,t<2?.15+t*.1:.35)]);r.config.zones.push({...r.config.zones[0],id:'parking',role:'parking'});assert.equal(trafficDynamics(r).clues.length,0);
 r.config.zones.pop();r.analysis.warnings=['机位缓慢升高，存在相机运动'];const result=trafficDynamics(r);assert.equal(result.clues.length,0);assert.equal(result.conditions[0].slowRatio,null);
});
