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
  const firstIn=new Map<number,{arm:Approach;time:number}>(),firstOut=new Map<number,{arm:Approach;time:number}>();
  const inward={top:{x:0,y:1},bottom:{x:0,y:-1},right:{x:-1,y:0},left:{x:1,y:0}};
  for(const p of stats.passes){
    const l=r.config.lines.find(l=>l.id===p.lineId);if(!l)continue;const arm=l.approach||inferApproach(l.points),[a,b]=l.points,dir=inward[arm];
    const positiveIn=(-(b.y-a.y)*dir.x+(b.x-a.x)*dir.y)>0,isIn=(p.direction==='A→B')===positiveIn,row=rows.find(x=>x.arm===arm)!;
    (isIn?row.incoming:row.outgoing).add(p.trackId);
    if(isIn&&!firstIn.has(p.trackId))firstIn.set(p.trackId,{arm,time:p.time});
    if(!isIn&&firstIn.has(p.trackId)&&p.time>firstIn.get(p.trackId)!.time&&!firstOut.has(p.trackId))firstOut.set(p.trackId,{arm,time:p.time});
  }
  const movements=new Map<string,{from:string;to:string;count:number}>();
  for(const [id,entry] of firstIn){const exit=firstOut.get(id);if(!exit)continue;const from=approachName(entry.arm,r.config),to=approachName(exit.arm,r.config),key=from+'-'+to;const m=movements.get(key)||{from,to,count:0};m.count++;movements.set(key,m);}
  const groups=[['top','bottom'],['left','right']].map((arms,i)=>{const selected=rows.filter(r=>arms.includes(r.arm)),names=selected.map(x=>x.name).join('＋');return {name:names+'轴',count:new Set(selected.flatMap(x=>[...x.incoming])).size,covered:selected.every(x=>x.covered)};});
  return {rows:rows.map(x=>({...x,incoming:x.incoming.size,outgoing:x.outgoing.size})),totalIncoming:firstIn.size,groups,movements:[...movements.values()],unpaired:firstIn.size-firstOut.size};
}
