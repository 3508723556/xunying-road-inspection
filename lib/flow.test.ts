import {test} from 'node:test';
import assert from 'node:assert/strict';
import {autoTrafficConfig,directionalFlow,normalizeApproaches} from './flow.ts';
import {pickEvidence} from './evidence.ts';
import {emptyTrafficConfig,type TrafficRecord,type Vehicle} from './traffic.ts';
const car=(id:number,x:number,y:number):Vehicle=>({id,classId:2,label:'汽车',x,y,width:.02,height:.02,confidence:.9});
function fixture():TrafficRecord{return {analysis:{version:1,source:{name:'test.mp4',sha256:'b'.repeat(64),width:1000,height:1000,duration:10},model:{name:'test.pt',sha256:'a'.repeat(64),tracker:'ByteTrack',inputSize:1280,confidence:.25,device:'cpu'},analyzedAt:'2026-12-12',sampleFps:2,elapsedSeconds:1,frames:[.1,.3,.5,.7,.9].map((y,i)=>({time:i*.5,objects:[car(1,.49,y)]})),warnings:[]},config:{...emptyTrafficConfig(),orientation:'north',lines:[{id:'n',name:'北断面',approach:'top',points:[{x:.3,y:.25},{x:.7,y:.25}]},{id:'s',name:'南断面',approach:'bottom',points:[{x:.3,y:.75},{x:.7,y:.75}]}]},reviews:{}};}
test('北进入南离开只计一条进入轨迹，保留来向去向',()=>{
  const f=directionalFlow(fixture());assert.equal(f.totalIncoming,1);assert.equal(f.rows[0].incoming,1);assert.equal(f.rows[2].outgoing,1);assert.deepEqual(f.movements,[{from:'北侧',to:'南侧',count:1}]);assert.equal(f.rows[1].covered,false);
});
test('反向绘制计数线不会反转进入离开含义',()=>{
  const r=fixture();r.config.lines.forEach(l=>l.points.reverse());const f=directionalFlow(r);assert.equal(f.rows[0].incoming,1);assert.equal(f.rows[2].outgoing,1);
});
test('朝向映射支持旋转，未知朝向只用画面方向',()=>{
  const r=fixture();r.config.orientation='east';assert.equal(directionalFlow(r).rows[0].name,'东侧');r.config.orientation='unknown';assert.equal(directionalFlow(r).rows[0].name,'画面上方');
});
test('任意新素材的自动断面不能继承示例北向，无移动证据不虚构断面',()=>{
  const r=fixture(),c=autoTrafficConfig(r.analysis);assert.equal(c.orientation,'unknown');assert.ok(c.lines.some(l=>l.approach==='top'));assert.ok(!c.lines.some(l=>l.approach==='left'));
  r.analysis.frames.forEach(f=>f.objects=[car(1,.4,.4)]);assert.equal(autoTrafficConfig(r.analysis).lines.length,0);
});
test('没有规则候选时保留起中末概览用于时序对比',()=>{
  const picks=pickEvidence(fixture());assert.equal(picks.length,3);assert.equal(picks[0].kind,'overview');
});
test('普通道路多辆停留只记观察，不按问题机械取六张',()=>{
  const r=fixture();r.config.stopSeconds=2;r.config.zones=[{id:'road',name:'观察区',role:'road',points:[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}]}];
  r.analysis.frames=Array.from({length:7},(_,i)=>({time:i*.5,objects:[car(1,.4,.4),car(2,.6,.4)]}));
  const picks=pickEvidence(r);assert.equal(picks.length,3);assert.ok(picks.every(p=>p.kind==='overview'));
});

test('已配置横道内持续超过12秒才选前中后证据',()=>{
 const r=fixture();r.analysis.source.duration=20;r.config.zones=[{id:'cross',name:'明确横道',role:'crosswalk',points:[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}]}];r.analysis.frames=Array.from({length:27},(_,i)=>({time:i*.5,objects:[car(1,.4,.4)]}));
 const picks=pickEvidence(r);assert.equal(picks.length,3);assert.deepEqual(picks.map(p=>p.time),[0,6.5,13]);
});
