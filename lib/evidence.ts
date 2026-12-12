import {trafficStats,trafficReview,type TrafficRecord} from './traffic.ts';
export type EvidencePick={time:number;kind:'candidate'|'overview';reason:string};
export function pickEvidence(r:TrafficRecord):EvidencePick[]{
  const a=r.analysis,s=trafficStats(r),picks:EvidencePick[]=[];
  const snap=(t:number)=>a.frames.reduce((best,f)=>Math.abs(f.time-t)<Math.abs(best.time-t)?f:best,a.frames[0]).time;
  const add=(t:number,kind:EvidencePick['kind'],reason:string)=>{const time=snap(t),exists=picks.find(p=>Math.abs(p.time-time)<.75);if(exists){if(kind==='candidate'){exists.kind=kind;exists.reason=(exists.reason+'；'+reason).slice(0,400);}return;}if(picks.length<8)picks.push({time,kind,reason:reason.slice(0,400)});};
  // Capture before/during/after each measured change, rather than only static stops.
  for(const g of trafficReview(r).groups){for(const t of [g.start,(g.start+g.end)/2,g.end])add(t,'candidate',g.zone+'：'+(g.title||'持续低位移')+'；'+(g.evidence||g.reason));}
  for(const z of r.config.zones.filter(z=>z.role==='crosswalk')){
    const peak=s.zoneSeries.reduce((best,f)=>f.counts[z.id]>best.counts[z.id]?f:best,s.zoneSeries[0]);
    const counts=s.zoneSeries.map(f=>f.counts[z.id]||0).sort((a,b)=>a-b),median=counts[Math.floor(counts.length/2)];
    if(peak.counts[z.id]>=6&&peak.counts[z.id]>=Math.max(6,median*1.7)&&trafficReview(r).review.length)add(peak.time,'candidate',z.name+'：横道持续占用并出现车辆聚集的候选画面；需核查信号与实际通行。');
  }
  if(!picks.length){for(const t of [a.frames[0].time,(a.frames[0].time+a.frames.at(-1)!.time)/2,a.frames.at(-1)!.time])add(t,'overview','未产生轨迹候选，保留起、中、末画面比较停车与队列变化；不是随机抽样，不代表覆盖整段。');}
  return picks.sort((a,b)=>a.time-b.time);
}
