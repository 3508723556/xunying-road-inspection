import {crossroadsTrafficConfig,trafficStats,type Approach,type Point,type TrafficAnalysis,type TrafficConfig,type TrafficRecord} from './traffic.ts';
export const approaches:Approach[]=['top','right','bottom','left'];
const screenNames={top:'画面上方',right:'画面右侧',bottom:'画面下方',left:'画面左侧'};
export function approachName(arm:Approach,c:TrafficConfig){
  const index=['north','east','south','west'].indexOf(c.orientation||'unknown');
  return index<0?screenNames[arm]:['北侧','东侧','南侧','西侧'][(index+approaches.indexOf(arm))%4];
}
export function inferApproach(points:[Point,Point]):Approach {
  const [a,b]=points,x=(a.x+b.x)/2,y=(a.y+b.y)/2;
  return Math.abs(b.x-a.x)>=Math.abs(b.y-a.y)?y<.5?'top':'bottom':x<.5?'left':'right';
}
export function normalizeApproaches(c:TrafficConfig,knownNorth=false):TrafficConfig {
  const lines=c.lines.map(l=>({...l,approach:l.approach||inferApproach(l.points)}));
  if(knownNorth&&c.layoutSource!=='manual'&&!lines.some(l=>l.approach==='left'))lines.push({id:'west',name:'画面左侧断面（树荫遮挡）',approach:'left',points:[{x:.34,y:.40},{x:.34,y:.65}]});
  return {...c,orientation:knownNorth&&!c.orientation?'north':c.orientation||'unknown',lines};
}
export function autoTrafficConfig(a:TrafficAnalysis):TrafficConfig {
  // This orientation was explicitly supplied by the user for this exact video only.
  if(a.source.sha256==='ba4ffc1651aa3577c1004e06325b5d0a317e457776ef6ae10f656b7002ec0ebf')return {...normalizeApproaches(crossroadsTrafficConfig(),true),layoutSource:'sample'};
  if(a.source.sha256==='d6ee16ce380dc6ea7b4f8a95b4f90780b6165d8c3368e964acb8241cc349d84c')return {scene:'roundabout',orientation:'unknown',layoutSource:'sample',stopSeconds:12,
    lines:[{id:'rt',layer:'surface',name:'上方地面入口',approach:'top',points:[{x:.44,y:.24},{x:.55,y:.24}]},{id:'rb',layer:'surface',name:'下方地面入口',approach:'bottom',points:[{x:.44,y:.77},{x:.56,y:.77}]},{id:'rl',layer:'underpass',name:'左侧下穿干道',approach:'left',points:[{x:.24,y:.42},{x:.24,y:.56}]},{id:'rr',layer:'underpass',name:'右侧下穿干道',approach:'right',points:[{x:.77,y:.42},{x:.77,y:.56}]}],
    zones:[{id:'ring',name:'环道观察区',role:'road',points:[{x:.41,y:.34},{x:.57,y:.34},{x:.59,y:.68},{x:.42,y:.68}]},{id:'roundpark',name:'左下停车场',role:'parking',points:[{x:0,y:.6},{x:.21,y:.6},{x:.21,y:1},{x:0,y:1}]}]};
  if(a.source.sha256==='618aeeea02d35c13c08a6b241d06adcc122e46983f818edd1dd7cfacdba03a03')return {scene:'interchange',orientation:'unknown',layoutSource:'sample',stopSeconds:12,
    lines:[{id:'ol',layer:'upper',name:'桥面左侧断面',approach:'left',points:[{x:.20,y:.43},{x:.20,y:.59}]},{id:'or',layer:'upper',name:'桥面右侧断面',approach:'right',points:[{x:.80,y:.43},{x:.80,y:.59}]},{id:'ot',layer:'lower',name:'下层上方断面',approach:'top',points:[{x:.25,y:.23},{x:.70,y:.23}]},{id:'ob',layer:'lower',name:'下层下方断面',approach:'bottom',points:[{x:.25,y:.82},{x:.70,y:.82}]}],
    zones:[{id:'upper',name:'上层桥面',role:'road',points:[{x:0,y:.43},{x:1,y:.43},{x:1,y:.59},{x:0,y:.59}]},{id:'lower-top',name:'下层上方可见段',role:'road',points:[{x:.25,y:0},{x:.70,y:0},{x:.70,y:.4},{x:.25,y:.4}]},{id:'lower-bottom',name:'下层下方可见段',role:'road',points:[{x:.25,y:.61},{x:.70,y:.61},{x:.70,y:1},{x:.25,y:1}]}]};
  if(a.source.sha256==='032345ad101ffc70aa5fe103e6f2411a8844e0bdd75b4bff7dfe2a1bdd4a94c0')return {scene:'roundabout',orientation:'unknown',layoutSource:'sample',stopSeconds:12,
    lines:[{id:'close-l',layer:'underpass',name:'左侧下穿可见断面',approach:'left',points:[{x:.33,y:.28},{x:.33,y:.6}]},{id:'close-r',layer:'underpass',name:'右侧下穿可见断面',approach:'right',points:[{x:.64,y:.28},{x:.64,y:.6}]},{id:'close-t',layer:'surface',name:'上侧环道画面断面（非全入口）',approach:'top',points:[{x:.07,y:.15},{x:.91,y:.15}]},{id:'close-b',layer:'surface',name:'下侧环道画面断面（非全出口）',approach:'bottom',points:[{x:.07,y:.85},{x:.91,y:.85}]}],
    zones:[{id:'close-ring-left',name:'左侧环道可见段',role:'road',points:[{x:.08,y:.2},{x:.3,y:.2},{x:.3,y:.8},{x:.08,y:.8}]},{id:'close-ring-right',name:'右侧环道可见段',role:'road',points:[{x:.69,y:.2},{x:.9,y:.2},{x:.9,y:.8},{x:.69,y:.8}]}]};
  const tracks=new Map<number,Point[]>();
  for(const f of a.frames)for(const o of f.objects)if(o.id!==null){const pts=tracks.get(o.id)||[];pts.push({x:o.x+o.width/2,y:o.y+o.height/2});tracks.set(o.id,pts);}
  const paths=[...tracks.values()].filter(p=>p.length>=4&&Math.max(...p.map(x=>x.x))-Math.min(...p.map(x=>x.x))+Math.max(...p.map(x=>x.y))-Math.min(...p.map(x=>x.y))>.08),moving=paths.flat();
  const c:TrafficConfig={scene:'intersection',stopSeconds:5,zones:[],lines:[],orientation:'unknown',layoutSource:'trajectory'};
  if(!moving.length)return c;
  for(const arm of approaches){
    const horizontal=arm==='top'||arm==='bottom',position=arm==='top'||arm==='left'?.25:.75;
    const values=moving.filter(p=>Math.abs((horizontal?p.y:p.x)-position)<.045).map(p=>horizontal?p.x:p.y).sort((a,b)=>a-b);
    for(const path of paths)for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],u=horizontal?a.y:a.x,v=horizontal?b.y:b.x;
      if((u-position)*(v-position)<0&&Math.hypot(b.x-a.x,b.y-a.y)<=.25){const k=(position-u)/(v-u);values.push(horizontal?a.x+k*(b.x-a.x):a.y+k*(b.y-a.y));}
    }
    values.sort((a,b)=>a-b);if(!values.length)continue;
    const lo=Math.max(0,values[Math.floor(values.length*.04)]-.035),hi=Math.min(1,values[Math.floor(values.length*.96)]+.035);
    if(hi-lo<.04)continue;
    const points:[Point,Point]=horizontal?[{x:lo,y:position},{x:hi,y:position}]:[{x:position,y:lo},{x:position,y:hi}];
    c.lines.push({id:'auto-'+arm,name:screenNames[arm]+'自动断面',points,approach:arm});
    const minX=horizontal?lo:Math.max(0,position-.09),maxX=horizontal?hi:Math.min(1,position+.09),minY=horizontal?Math.max(0,position-.09):lo,maxY=horizontal?Math.min(1,position+.09):hi;
    c.zones.push({id:'auto-zone-'+arm,name:screenNames[arm]+'轨迹观察区',role:'road',points:[{x:minX,y:minY},{x:maxX,y:minY},{x:maxX,y:maxY},{x:minX,y:maxY}]});
  }
  return c;
}
export function directionalFlow(r:TrafficRecord){
  const stats=trafficStats(r),rows=approaches.map(arm=>({arm,name:approachName(arm,r.config),covered:r.config.lines.some(l=>(l.approach||inferApproach(l.points))===arm),incoming:new Set<number>(),outgoing:new Set<number>()}));
  const firstIn=new Map<number,{arm:Approach;time:number;layer?:string}>(),firstOut=new Map<number,{arm:Approach;time:number}>();
  const inward={top:{x:0,y:1},bottom:{x:0,y:-1},right:{x:-1,y:0},left:{x:1,y:0}};
  for(const p of stats.passes){
    const l=r.config.lines.find(l=>l.id===p.lineId);if(!l)continue;const arm=l.approach||inferApproach(l.points),[a,b]=l.points,dir=inward[arm];
    const positiveIn=(-(b.y-a.y)*dir.x+(b.x-a.x)*dir.y)>0,isIn=(p.direction==='A→B')===positiveIn,row=rows.find(x=>x.arm===arm)!;
    (isIn?row.incoming:row.outgoing).add(p.trackId);
    if(isIn&&!firstIn.has(p.trackId))firstIn.set(p.trackId,{arm,time:p.time,layer:l.layer});
    if(!isIn&&firstIn.has(p.trackId)&&p.time>firstIn.get(p.trackId)!.time&&firstIn.get(p.trackId)!.layer===l.layer&&!firstOut.has(p.trackId))firstOut.set(p.trackId,{arm,time:p.time});
  }
  const movements=new Map<string,{from:string;to:string;count:number}>();
  for(const [id,entry] of firstIn){const exit=firstOut.get(id);if(!exit)continue;const from=approachName(entry.arm,r.config),to=approachName(exit.arm,r.config),key=from+'-'+to;const m=movements.get(key)||{from,to,count:0};m.count++;movements.set(key,m);}
  const groups=[['top','bottom'],['left','right']].map((arms,i)=>{const selected=rows.filter(r=>arms.includes(r.arm)),names=selected.map(x=>x.name).join('＋');return {name:names+'轴',count:new Set(selected.flatMap(x=>[...x.incoming])).size,covered:selected.every(x=>x.covered)};});
  return {rows:rows.map(x=>({...x,incoming:x.incoming.size,outgoing:x.outgoing.size})),totalIncoming:firstIn.size,groups,movements:[...movements.values()],unpaired:firstIn.size-firstOut.size};
}
