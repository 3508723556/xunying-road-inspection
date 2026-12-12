import {trafficDynamics,type DynamicClue} from './traffic-dynamics.ts';
export type Point = { x: number; y: number };
export type Vehicle = Point & { width:number; height:number; id:number|null; classId:number; label:string; confidence:number };
export type TrafficAnalysis = {
  version:1; source:{name:string;sha256:string;width:number;height:number;duration:number};
  model:{name:string;sha256:string;tracker:string;inputSize:number;confidence:number;device:string;dataset?:string};
  analyzedAt:string;sampleFps:number;elapsedSeconds:number;frames:{time:number;objects:Vehicle[]}[];warnings:string[];
};
export type Zone = {id:string;name:string;role:'road'|'parking'|'crosswalk'|'ignore';points:Point[]};
export type Approach = 'top'|'right'|'bottom'|'left';
export type CountLine = {id:string;name:string;points:[Point,Point];approach?:Approach;layer?:'surface'|'underpass'|'upper'|'lower'};
export type TrafficConfig = {scene:'intersection'|'roundabout'|'interchange';zones:Zone[];lines:CountLine[];stopSeconds:number;orientation?:'unknown'|'north'|'east'|'south'|'west';reviewMode?:'balanced'|'strict';layoutSource?:'sample'|'trajectory'|'manual'};
export type TrafficEvent = {id:string;trackId:number;zone:string;start:number;end:number;duration:number;label:string};
export type TrafficRecord = {analysis:TrafficAnalysis;config:TrafficConfig;reviews:Record<string,'confirmed'|'excluded'>};
export const trafficSceneLabels={intersection:'十字路口',roundabout:'环岛',interchange:'立交桥'};
export const emptyTrafficConfig=():TrafficConfig=>({scene:'intersection',zones:[],lines:[],stopSeconds:5});
export const crossroadsTrafficConfig=():TrafficConfig=>({scene:'intersection',stopSeconds:5,
  lines:[{id:'upper',name:'画面上方断面',points:[{x:.39,y:.25},{x:.64,y:.25}]},{id:'lower',name:'画面下方断面',points:[{x:.37,y:.91},{x:.65,y:.91}]},{id:'right',name:'画面右侧断面',points:[{x:.84,y:.40},{x:.84,y:.65}]}],
  zones:[{id:'center-road',name:'中央道路观察区',role:'road',points:[{x:.37,y:.15},{x:.65,y:.15},{x:.65,y:.97},{x:.37,y:.97}]},
    {id:'right-road',name:'右侧道路观察区',role:'road',points:[{x:.66,y:.4},{x:1,y:.4},{x:1,y:.65},{x:.66,y:.65}]},
    {id:'parking',name:'右下停车场排除区',role:'parking',points:[{x:.70,y:.70},{x:1,y:.70},{x:1,y:.91},{x:.70,y:.91}]},
    {id:'building',name:'左上建筑与树冠忽略区',role:'ignore',points:[{x:.24,y:0},{x:.35,y:0},{x:.35,y:.12},{x:.24,y:.12}]},
    {id:'sidewalk',name:'右上人行道忽略区',role:'ignore',points:[{x:.85,y:.34},{x:1,y:.34},{x:1,y:.43},{x:.85,y:.43}]}]});
const number=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const str=(x:unknown,max:number):x is string=>typeof x==='string'&&x.length<=max;
const point=(p:Point)=>!!p&&number(p.x,0,1)&&number(p.y,0,1);
export function validateTraffic(value:unknown):TrafficAnalysis {
  const a=value as TrafficAnalysis;
  if(!a||a.version!==1||!a.source||!str(a.source.name,250)||!str(a.source.sha256,64)||!/^[a-f0-9]{64}$/.test(a.source.sha256)||!number(a.source.duration,.01,60.1)||!number(a.source.width,1,7680)||!number(a.source.height,1,4320)||!a.model||!str(a.model.name,120)||!str(a.model.sha256,64)||!str(a.model.tracker,80)||!str(a.model.device,80)||(a.model.dataset!==undefined&&!str(a.model.dataset,80))||!number(a.model.confidence,0,1)||!number(a.model.inputSize,32,4096)||!number(a.sampleFps,.1,60)||!number(a.elapsedSeconds,0,86400)||!str(a.analyzedAt,80)||!Array.isArray(a.frames)||!a.frames.length||a.frames.length>3601||!Array.isArray(a.warnings)||a.warnings.length>20||a.warnings.some(x=>!str(x,500)))throw Error('车辆分析文件格式无效。');
  let last=-1;
  for(const f of a.frames){
    if(!number(f.time,0,a.source.duration)||f.time<=last||!Array.isArray(f.objects)||f.objects.length>500)throw Error('车辆分析时间轴无效。');
    last=f.time;const ids=new Set<number>();
    for(const o of f.objects){
      if(!point(o)||!number(o.width,.000001,1)||!number(o.height,.000001,1)||o.x+o.width>1.00001||o.y+o.height>1.00001||!number(o.confidence,0,1)||![1,2,3,5,7].includes(o.classId)||!str(o.label,30)||(o.id!==null&&(!number(o.id,1,1e8)||!Number.isInteger(o.id)||ids.has(o.id))))throw Error('车辆框或轨迹编号无效。');
      if(o.id!==null)ids.add(o.id);
    }
  }
  return a;
}
export function validateTrafficRecord(value:unknown):TrafficRecord {
  const r=value as TrafficRecord;validateTraffic(r?.analysis);
  const c=r.config;
  if(c?.reviewMode!==undefined&&!['balanced','strict'].includes(c.reviewMode))throw Error('复核范围无效。');
  if(c?.orientation!==undefined&&!['unknown','north','east','south','west'].includes(c.orientation))throw Error('朝向设置无效。');
  if(!c||!['intersection','roundabout','interchange'].includes(c.scene)||!number(c.stopSeconds,2,60)||!Array.isArray(c.zones)||c.zones.length>20||!Array.isArray(c.lines)||c.lines.length>20||!r.reviews||typeof r.reviews!=='object'||Array.isArray(r.reviews)||Object.entries(r.reviews).length>5000||Object.entries(r.reviews).some(([k,v])=>!str(k,160)||!['confirmed','excluded'].includes(v)))throw Error('交通配置无效。');
  const ids=new Set<string>();
  for(const z of [...c.zones,...c.lines]){
    if(!str(z.id,80)||ids.has(z.id)||!str(z.name,80)||!Array.isArray(z.points)||z.points.length<2||z.points.length>30||z.points.some(p=>!point(p)))throw Error('区域坐标无效。');ids.add(z.id);
  }
  for(const z of c.zones)if(!['road','parking','crosswalk','ignore'].includes(z.role)||z.points.length<3||Math.abs(z.points.reduce((n,p,i)=>{const q=z.points[(i+1)%z.points.length];return n+p.x*q.y-q.x*p.y;},0))<.0002)throw Error('区域类型无效或面积过小。');
  for(const l of c.lines)if(l.points.length!==2||Math.hypot(l.points[0].x-l.points[1].x,l.points[0].y-l.points[1].y)<.01||(l.approach!==undefined&&!['top','right','bottom','left'].includes(l.approach))||(l.layer!==undefined&&!['surface','underpass','upper','lower'].includes(l.layer)))throw Error('计数线无效。');
  return r;
}
export function assertTrafficVideo(a:TrafficAnalysis,hash:string,duration:number){
  if(a.source.sha256!==hash||Math.abs(a.source.duration-duration)>.15)throw Error('此分析文件不属于当前视频，已拒绝关联。');
}
export function contains(p:Point,polygon:Point[]) {
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}
const center=(o:Vehicle):Point=>({x:o.x+o.width/2,y:o.y+o.height/2});
const side=(a:Point,b:Point,p:Point)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
export function trafficStats(record:TrafficRecord) {
  const {analysis:a,config:c}=record,maxGap=2.5/a.sampleFps;
  const ids=new Map<number,string>(),previous=new Map<string,{p:Point;time:number;sign:number}>(),crossed=new Set<string>();
  const passes:{time:number;trackId:number;line:string;lineId:string;direction:'A→B'|'B→A'}[]=[];
  const stays=new Map<string,{p:Point;start:number;last:number;label:string;eventId:string}>(),events=new Map<string,TrafficEvent>();
  const lines=c.lines.map(l=>({id:l.id,name:l.name,forward:0,backward:0}));
  const bins=Array.from({length:Math.max(1,Math.ceil(a.source.duration/5))},(_,i)=>({start:i*5,end:Math.min(a.source.duration,(i+1)*5),count:0,visible:0}));
  const zoneSeries:{time:number;counts:Record<string,number>}[]=[];
  let peak=0;
  for(const f of a.frames){
    const counts:Record<string,number>={};for(const z of c.zones)counts[z.id]=0;
    const objects=f.objects.filter(o=>!c.zones.some(z=>z.role==='ignore'&&contains(center(o),z.points)));
    peak=Math.max(peak,objects.length);const bin=bins[Math.min(bins.length-1,Math.floor(f.time/5))];bin.visible=Math.max(bin.visible,objects.length);
    for(const o of objects){
      const p=center(o);for(const z of c.zones)if(contains(p,z.points))counts[z.id]++;
      if(o.id===null)continue;ids.set(o.id,o.label);
      const parked=c.zones.some(z=>z.role==='parking'&&contains(p,z.points));
      for(let i=0;i<c.lines.length;i++){
        const l=c.lines[i],key=l.id+':'+o.id,[u,v]=l.points,d=side(u,v,p),sign=Math.abs(d)/Math.hypot(v.x-u.x,v.y-u.y)<.002?0:Math.sign(d),prev=previous.get(key);
        if(parked){previous.delete(key);continue;}
        if(!sign)continue;
        if(prev&&f.time-prev.time<=maxGap&&prev.sign!==sign&&side(prev.p,p,u)*side(prev.p,p,v)<=0){
          const direction=sign>0?'A→B':'B→A',id=key+':'+direction;
          if(!crossed.has(id)){crossed.add(id);passes.push({time:f.time,trackId:o.id,line:l.name,lineId:l.id,direction});bin.count++;if(sign>0)lines[i].forward++;else lines[i].backward++;}
        }
        previous.set(key,{p,time:f.time,sign});
      }
      for(const z of c.zones.filter(z=>z.role==='road'||z.role==='crosswalk')){
        const key=z.id+':'+o.id;
        if(parked||!contains(p,z.points)){stays.delete(key);continue;}
        let state=stays.get(key);
        if(!state||f.time-state.last>maxGap||Math.hypot(p.x-state.p.x,p.y-state.p.y)>.008){state={p,start:f.time,last:f.time,label:o.label,eventId:key+':'+f.time.toFixed(3)};stays.set(key,state);}
        state.last=f.time;
        if(f.time-state.start>=c.stopSeconds)events.set(state.eventId,{id:state.eventId,trackId:o.id,zone:z.name,start:state.start,end:f.time,duration:f.time-state.start,label:state.label});
      }
    }
    zoneSeries.push({time:f.time,counts});
  }
  const classes=Array.from(new Set(ids.values())).map(label=>({label,count:[...ids.values()].filter(x=>x===label).length}));
  return {peak,tracks:ids.size,classes,passes,lines,bins,zoneSeries,events:[...events.values()].sort((a,b)=>b.duration-a.duration),totalPasses:passes.length};
}
export function trafficAdvice(record:TrafficRecord):string[] {
  const s=trafficStats(record),screen=trafficReview(record),pending=screen.groups.filter(g=>!g.status).length;
  const tips:string[]=[];
  if(!record.config.lines.length)tips.push('先设置各入口计数线，才能统计通过车辆数；当前框数不能当作车流量。');
  else tips.push('观察时段内记录到 '+s.totalPasses+' 次过线；同一轨迹每条线每方向只计一次，不外推全天流量。');
  if(!record.config.zones.length)tips.push('请划分行驶区和停车排除区，防止把正常路边停车算入停留候选。');
  if(pending)tips.push('有 '+pending+' 条按区域合并的持续低位移候选待回看；先排除正常停放和候灯，再决定是否需要跟进。');
  if(!pending)tips.push(screen.groups.length?'持续低位移候选已完成回看记录；保留原始时间与轨迹依据。':'当前没有达到复核条件的持续低位移候选，未设置问题数量下限。'+screen.note);
  if(record.config.scene==='roundabout')tips.push('环岛：分别设置入口和出口计数线，结合环内轨迹核查入口积压。');
  if(record.config.scene==='interchange')tips.push('立交桥：上下层道路分别划区；二维轨迹相交不能作为车辆冲突依据。');
  tips.push('未接入信号灯相位和地面标定，不生成违法认定、真实车速或具体信号配时指令。');
  return tips;
}
export function trafficReview(record:TrafficRecord){
  const s=trafficStats(record),strict=record.config.reviewMode==='strict',motion=record.analysis.warnings.some(w=>/相机运动|机位.*移动|机位.*升高/.test(w));
  const review=s.events.filter(e=>{const z=record.config.zones.find(z=>z.name===e.zone);
    return !motion&&((z?.role==='crosswalk'&&e.duration>=Math.max(12,record.config.stopSeconds))||(!strict&&z?.role==='road'&&e.duration>=Math.max(15,record.config.stopSeconds)));
  });
  const groupMap=new Map<string,{id:string;zone:string;start:number;end:number;duration:number;trackIds:number[];events:TrafficEvent[];reason:string;kind?:DynamicClue['kind'];title?:string;evidence?:string;status?:'confirmed'|'excluded'}>();
  for(const e of review){const z=record.config.zones.find(z=>z.name===e.zone)!;const id='review-zone:'+z.id;
    const g=groupMap.get(id)||{id,zone:e.zone,start:e.start,end:e.end,duration:e.duration,trackIds:[],events:[],reason:z.role==='crosswalk'?'明确横道内持续低位移，需结合信号与前后画面判断。':'行驶观察区内长时间低位移，核对是正常停放、候灯还是持续占用；尚未认定异常。'};
    g.start=Math.min(g.start,e.start);g.end=Math.max(g.end,e.end);g.duration=Math.max(g.duration,e.duration);if(!g.trackIds.includes(e.trackId))g.trackIds.push(e.trackId);g.events.push(e);groupMap.set(id,g);
  }
  const dynamics=trafficDynamics(record);
  for(const clue of dynamics.clues)groupMap.set(clue.id,{...clue,events:[]});
  const groups=[...groupMap.values()].map(g=>({...g,status:record.reviews[g.id]||(g.events.length>0&&g.events.every(e=>record.reviews[e.id]==='excluded')?'excluded':g.events.length>0&&g.events.every(e=>record.reviews[e.id]==='confirmed')?'confirmed':undefined)}));
  const ids=new Set(review.map(e=>e.id)),observed=new Map<string,{zone:string;trackIds:number[];start:number;end:number;segments:number}>();
  for(const e of s.events.filter(e=>!ids.has(e.id))){const g=observed.get(e.zone)||{zone:e.zone,trackIds:[],start:e.start,end:e.end,segments:0};if(!g.trackIds.includes(e.trackId))g.trackIds.push(e.trackId);g.start=Math.min(g.start,e.start);g.end=Math.max(g.end,e.end);g.segments++;observed.set(e.zone,g);}
  const note=motion?'画面存在相机运动，未用固定坐标生成停留复核任务；可结合关键帧人工核查。':record.analysis.source.duration<15?'录像短于15秒，不能评估长时间道路停留；仍会检查可见障碍及其他明确线索。':strict?'严格模式只保留明确横道内持续至少12秒的候选；普通道路停留仅观察。':'均衡模式保留道路低位移至少15秒、横道至少12秒的回看候选；同一区域合并，停车排除区不参与。';
  return {review,groups,conditions:dynamics.conditions,observations:[...observed.values()],note:note+' 均衡模式另检查先动后停、队列增长及持续车辆集中；均待人工核查。'};
}
export function closestTrafficFrame(a:TrafficAnalysis,time:number){
  let lo=0,hi=a.frames.length-1;
  while(lo<hi){const m=Math.ceil((lo+hi)/2);if(a.frames[m].time<=time)lo=m;else hi=m-1;}
  const f=a.frames[lo];return Math.abs(time-f.time)<=1.6/a.sampleFps?f:null;
}
