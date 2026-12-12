import type {Point,TrafficRecord,Vehicle} from './traffic.ts';

export type DynamicClue={id:string;kind:'move_stop'|'queue_growth'|'dense_traffic';zone:string;title:string;evidence:string;reason:string;start:number;end:number;duration:number;trackIds:number[]};
const inside=(p:Point,ps:Point[])=>{let c=false;for(let i=0,j=ps.length-1;i<ps.length;j=i++){const a=ps[i],b=ps[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)c=!c;}return c;};
const center=(o:Vehicle)=>({x:o.x+o.width/2,y:o.y+o.height/2});
const distance=(a:Vehicle,b:Vehicle)=>Math.hypot(center(a).x-center(b).x,center(a).y-center(b).y)/Math.max(.008,(Math.max(a.width,a.height)+Math.max(b.width,b.height))/2);
const mean=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:0;

export function trafficDynamics(r:TrafficRecord){
  const {analysis:a,config:c}=r,motion=a.warnings.some(w=>/相机运动|机位.*移动|机位.*升高/.test(w));
  const clues:DynamicClue[]=[],conditions:{zone:string;baseline:number;peak:number;slowRatio:number|null;description:string}[]=[];
  for(const z of c.zones.filter(z=>z.role==='road'||z.role==='crosswalk')){
    const rows=a.frames.map(f=>({time:f.time,objects:f.objects.filter(o=>inside(center(o),z.points)&&!c.zones.some(p=>(p.role==='ignore'||p.role==='parking')&&inside(center(o),p.points)))}));
    const measured=rows.map(f=>{const prev=[...rows].reverse().find(p=>p.time<=f.time-.75&&p.time>=f.time-1.5);let pairs=0,slow=0;if(prev)for(const o of f.objects){const old=o.id===null?null:prev.objects.find(p=>p.id===o.id);if(old){pairs++;if(distance(old,o)<=.3)slow++;}}return {...f,pairs,slow};});
    const baseline=mean(rows.filter(f=>f.time<Math.min(2,a.source.duration/3)).map(f=>f.objects.length));
    const windows=measured.filter((_,i)=>i%Math.max(1,Math.round(a.sampleFps/2))===0).map(f=>{const xs=measured.filter(p=>p.time>=f.time&&p.time<=f.time+2);return {start:f.time,end:xs.at(-1)!.time,count:mean(xs.map(p=>p.objects.length)),pairs:xs.reduce((n,p)=>n+p.pairs,0),slow:xs.reduce((n,p)=>n+p.slow,0),ids:[...new Set(xs.flatMap(p=>p.objects.flatMap(o=>o.id===null?[]:[o.id])))]};}).filter(w=>w.end-w.start>=1.75);
    const peak=windows.reduce<typeof windows[number]|null>((best,w)=>!best||w.count>best.count?w:best,null),pairs=measured.reduce((n,p)=>n+p.pairs,0),slow=measured.reduce((n,p)=>n+p.slow,0),ratio=pairs?slow/pairs:null;
    conditions.push({zone:z.name,baseline,peak:peak?.count??Math.max(0,...rows.map(p=>p.objects.length)),slowRatio:motion?null:ratio,description:motion?'机位移动：只展示可见车辆数量，暂不据坐标判断停车':pairs<3?'可比较轨迹不足，需结合连续画面核查':(peak?.count||0)>=3&&ratio!==null&&ratio>=.5?'车辆较集中且移动较少，需区分候灯、停放与积压':'可见车辆通过，仍需关注短时变化'});
    if(motion||c.reviewMode==='strict')continue;
    const growth=windows.filter(w=>w.start>=2&&baseline>=2&&w.count>=baseline+3&&w.count>=baseline*1.5&&w.pairs>=3&&w.slow/w.pairs>=.5).sort((a,b)=>b.count-a.count)[0];
    const dense=!growth?windows.filter(w=>w.count>=6&&w.pairs>=3&&w.slow/w.pairs>=.6).sort((a,b)=>b.count-a.count)[0]:null;
    const w=growth||dense;
    if(w)clues.push({id:'dynamic:'+z.id+':'+(growth?'growth':'dense'),kind:growth?'queue_growth':'dense_traffic',zone:z.name,title:growth?'区域车辆增加，疑似队列积压':'区域车辆集中且移动较少',evidence:(growth?'起始窗口平均约'+baseline.toFixed(1)+'辆，后续窗口约'+w.count.toFixed(1)+'辆；':'连续约2秒平均可见'+w.count.toFixed(1)+'辆；')+'可比较轨迹中约'+Math.round(w.slow/w.pairs*100)+'%呈低位移。这是轨迹测量比例，不是模型置信度。',reason:'需回看是否正常信号等待、停车或通行积压；不能据此判断事故原因。',start:growth?0:w.start,end:w.end,duration:w.end-(growth?0:w.start),trackIds:w.ids});
    const tracks=new Map<number,{time:number;o:Vehicle}[]>();
    for(const f of rows)for(const o of f.objects)if(o.id!==null){const ps=tracks.get(o.id)||[];ps.push({time:f.time,o});tracks.set(o.id,ps);}
    const stops:DynamicClue[]=[];
    for(const [id,ps] of tracks)for(let i=1;i<ps.length;i++){
      const p=ps[i],before=ps.find(q=>q.time>=p.time-1.5&&q.time<=p.time-.75);if(!before||distance(before.o,p.o)<1.2)continue;
      let k=i;while(k+1<ps.length&&ps[k+1].time-ps[k].time<=2.5/a.sampleFps&&distance(p.o,ps[k+1].o)<=.3)k++;
      if(ps[k].time-p.time<3)continue;
      stops.push({id:'dynamic:'+z.id+':move-stop',kind:'move_stop',zone:z.name,title:'车辆先移动后停下，原因待核查',evidence:'轨迹 #'+id+' 先在约'+(p.time-before.time).toFixed(1)+'秒内移动超过一个车身尺度，随后连续约'+(ps[k].time-p.time).toFixed(1)+'秒低位移；不是实际车速或无故停车认定。',reason:'回看车辆是否候灯、让行、排队或临时受阻；信号与原因未知。',start:before.time,end:ps[k].time,duration:ps[k].time-p.time,trackIds:[id]});break;
    }
    if(stops.length){const best=stops.sort((a,b)=>b.duration-a.duration)[0];clues.push({...best,trackIds:[...new Set(stops.flatMap(x=>x.trackIds))]});}
  }
  return {clues,conditions,motion};
}
