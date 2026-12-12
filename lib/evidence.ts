import {trafficStats,trafficReview,type TrafficRecord} from './traffic.ts';
export type EvidencePick={time:number;kind:'candidate'|'overview';reason:string};
export function pickEvidence(r:TrafficRecord):EvidencePick[]{
  const a=r.analysis,s=trafficStats(r),picks:EvidencePick[]=[],groups=new Map<string,typeof s.events>();
  const snap=(t:number)=>a.frames.reduce((best,f)=>Math.abs(f.time-t)<Math.abs(best.time-t)?f:best,a.frames[0]).time;
  const add=(t:number,kind:EvidencePick['kind'],reason:string)=>{const time=snap(t),exists=picks.find(p=>Math.abs(p.time-time)<.75);if(exists){if(kind==='candidate'){exists.kind=kind;exists.reason=(exists.reason+'；'+reason).slice(0,400);}return;}if(picks.length<8)picks.push({time,kind,reason:reason.slice(0,400)});};
  for(const e of trafficReview(r).review){const xs=groups.get(e.zone)||[];xs.push(e);groups.set(e.zone,xs);}
  // Group repeated tracks from the same area; do not request a model call per vehicle per frame.
  for(const [zone,events] of groups){const e=events.reduce((a,b)=>a.duration>=b.duration?a:b);for(const t of [e.start,(e.start+e.end)/2,e.end])add(t,'candidate',zone+'：低位移候选的前/中/后证据，涉及'+events.length+'条轨迹片段；不是违法结论。');}
  for(const z of r.config.zones.filter(z=>z.role==='crosswalk')){
    const peak=s.zoneSeries.reduce((best,f)=>f.counts[z.id]>best.counts[z.id]?f:best,s.zoneSeries[0]);
    const counts=s.zoneSeries.map(f=>f.counts[z.id]||0).sort((a,b)=>a-b),median=counts[Math.floor(counts.length/2)];
    if(peak.counts[z.id]>=6&&peak.counts[z.id]>=Math.max(6,median*1.7)&&trafficReview(r).review.length)add(peak.time,'candidate',z.name+'：横道持续占用并出现车辆聚集的候选画面；需核查信号与实际通行。');
  }
  if(!picks.length){const peak=a.frames.reduce((best,f)=>f.objects.length>best.objects.length?f:best,a.frames[0]);add(peak.time,'overview','未产生停留规则候选，仅保留车辆较多的一帧作场景核对；不能据此排除其他异常。');}
  return picks.sort((a,b)=>a.time-b.time);
}
