import type {AnalysisResult,Batch,Finding} from './types.ts';
type Candidate=Omit<Finding,'id'|'review'|'note'|'origin'>;
export function observationReason(f:Candidate,temporal=false):string|null{
  const text=f.title+'；'+f.evidence;
  if(/阴影|树荫|树木遮挡|视线遮挡|光照不足|无法看清/.test(text)&&!/倒伏|倾倒|掉落|断裂|坍塌|明火|浓烟/.test(text))return '视野或光照限制，不能作为道路问题。';
  if(['vehicle_queue','lane_occupation','parking_access'].includes(f.type)){
    const blocked=/(堵住|挡住|阻断|堵塞|封堵|通行受阻|被迫绕行|行人绕行|后车绕行)/.test(f.evidence)&&!/(未见|没有|无明显).{0,6}(堵|挡|阻)/.test(f.evidence);
    const location=/(入口|出口|人行横道|斑马线|行车道|交叉口|通道|路口)/.test(f.location+'；'+f.evidence);
    if(!(blocked&&location)&&!(temporal&&f.type==='vehicle_queue'&&/(排队|队列|积压|车辆聚集|车辆集中)/.test(f.evidence)))return '可见车辆聚集或占用位置，但缺少具体通行受阻依据；持续情况由轨迹回看任务核对。';
  }
  if(/正常行驶|正常通行|正在通过|正在转弯|等待信号|停车位内|沿路边停放/.test(text)&&!/掉落|倒伏|断裂|明火|浓烟|坍塌/.test(text))return '符合正常通行或停放的可能，先作为观察记录。';
  if(f.type==='obstruction'&&!/掉落物|散落物|遗撒|倒伏|倾倒|断裂|坍塌|围挡|货物掉落|碎片|积水/.test(f.evidence))return '缺少明确障碍物及其阻碍通行的可见依据。';
  if(f.type==='other'&&!/明火|浓烟|掉落|倒伏|坍塌|散落物|断裂|车体变形|车辆侧翻|碰撞碎片/.test(text))return '普通场景描述或推测，暂不登记为问题。';
  if(f.type==='facility_damage'&&!/破损|断裂|倒伏|脱落|缺失|倾倒/.test(text))return '设施损坏证据不明确，保留观察。';
  return null;
}
export function screenFindings(items:Candidate[],temporal=false){
  const findings:Candidate[]=[],observations:NonNullable<AnalysisResult['observations']>=[];
  for(const item of items){const reason=observationReason(item,temporal);if(reason)observations.push({title:item.title,location:item.location,evidence:item.evidence,reason});else if(!findings.some(f=>f.type===item.type&&f.location===item.location))findings.push(item);}
  return {findings,observations};
}
export function upgradeReviewPolicy(b:Batch):Batch{
  if(b.reviewPolicyVersion===4)return b;
  return {...b,reviewPolicyVersion:4,automatic:undefined,frames:b.frames.map(f=>{
    const observed:NonNullable<AnalysisResult['observations']>=[...(f.assessment?.observations||[])];
    const findings=f.findings.filter(x=>{if(x.origin!=='ai'||x.review!=='pending')return true;const reason=observationReason(x);if(!reason)return true;observed.push({title:x.title,location:x.location,evidence:x.evidence,reason});return false;});
    return {...f,status:f.assessment?'ready':f.status,findings,assessment:f.assessment?{...f.assessment,observations:observed.slice(0,40),outcome:f.assessment.outcome==='suspected'&&!findings.length?'uncertain':f.assessment.outcome}:undefined};
  })};
}
function overlap(a:Finding['region'],b:Finding['region']){
  if(!a||!b)return false;const area=Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));return area/(a.width*a.height+b.width*b.height-area)>.35;
}
export function mergeFrameResult(b:Batch,frameId:string,result:AnalysisResult,uid:()=>string):Batch{
  const {findings:incoming,...assessment}=result,target=b.frames.find(f=>f.id===frameId);if(!target)return b;
  const related=b.frames.filter(f=>f.id!==frameId&&result.comparedTimes?.some(t=>Math.abs(t-f.time)<.03)).map(f=>f.id);
  let frames=b.frames.map(f=>({...f,findings:f.id===frameId?f.findings.filter(x=>x.origin!=='ai'||x.review!=='pending'):[...f.findings]}));
  for(const item of incoming){
    const duplicate=frames.flatMap(f=>f.findings.map(x=>({f,x}))).find(({f,x})=>x.origin==='ai'&&x.type===item.type&&Math.abs(f.time-target.time)<20&&(overlap(x.region,item.region)||(x.location===item.location&&x.title===item.title)));
    if(duplicate){const next={...duplicate.x,evidenceFrameIds:[...new Set([...(duplicate.x.evidenceFrameIds||[]),frameId,...related])]};frames=frames.map(f=>f.id===duplicate.f.id?{...f,findings:f.findings.map(x=>x.id===next.id?next:x)}:f);}
    else frames=frames.map(f=>f.id===frameId?{...f,findings:[...f.findings,{...item,id:uid(),origin:'ai',review:'pending',note:'',...(related.length?{evidenceFrameIds:related}:{})}]}:f);
  }
  return {...b,reviewPolicyVersion:4,frames:frames.map(f=>f.id===frameId?{...f,status:'success',assessment,error:undefined}:f)};
}
