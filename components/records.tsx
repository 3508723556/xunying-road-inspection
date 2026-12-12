"use client";
import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { Batch, Case, Frame } from '../lib/types';
import { findingLabels } from '../lib/types';
import { allFindings, clock, nextSteps, stats } from '../lib/domain';
export function Recommendations({ batch }: { batch: Batch }) {
  return <section className="panel recommendations"><div><h2>本批次复核建议</h2><span>随当前记录更新 · 非实时交通调度</span></div><ul>{nextSteps(batch).map(step=><li key={step}>{step}</li>)}</ul></section>;
}
export function Charts({ batch }: { batch: Batch }) {
  const s=stats(batch), values=[{label:'待复核',count:s.pending,color:'#9aacc1'},{label:'已确认',count:s.confirmed,color:'#159b82'},{label:'已排除',count:s.excluded,color:'#6074d9'},{label:'需补拍',count:s.recheck,color:'#dda453'}];
  const total=values.reduce((n,x)=>n+x.count,0),c=2*Math.PI*45; let offset=0;
  const entries=allFindings(batch),rows=Object.entries(findingLabels).map(([key,label])=>({label,count:batch.cases.filter(c=>entries.find(x=>x.finding.id===c.findingIds[0])?.finding.type===key).length})).filter(x=>x.count);
  const max=Math.max(1,...rows.map(x=>x.count));
  return <section className="analytics" aria-label="本批次统计"><article className="panel"><div className="panel-heading"><h2>复核结果分布</h2><span>按候选条目</span></div><div className="pie-layout"><div className="pie"><svg viewBox="0 0 120 120" role="img" aria-label={values.map(x=>x.label+x.count+'条').join('，')}><circle cx="60" cy="60" r="45" fill="none" stroke="#edf2f7" strokeWidth="19"/>{total>0&&values.filter(x=>x.count).map(x=>{const length=x.count/total*c,start=offset;offset+=length;return <circle key={x.label} cx="60" cy="60" r="45" fill="none" stroke={x.color} strokeWidth="19" strokeDasharray={length+' '+(c-length)} strokeDashoffset={-start} transform="rotate(-90 60 60)"/>;})}</svg><div><strong>{total}</strong><small>条线索</small></div></div><ul>{values.map(x=><li key={x.label}><i style={{background:x.color}}/>{x.label}<strong>{x.count}</strong></li>)}</ul></div></article><article className="panel"><div className="panel-heading"><h2>已确认事件类型</h2><span>按归档事件</span></div><div className="bars" role="img" aria-label={rows.map(x=>x.label+x.count+'起').join('，')||'暂无归档事件'}>{rows.length?rows.map(x=><div className="bar-row" key={x.label}><span>{x.label}</span><div><i style={{width:x.count/max*100+'%'}}/></div><strong>{x.count}<small>起</small></strong></div>):<p className="hint">确认并归档后，显示实际事件类型分布。</p>}</div><p className="chart-note">同一事件只统计一次，主类别取首条关联线索。</p></article></section>;
}
export function CaseCard({ item, batch, save, jump }: { item: Case; batch: Batch; save:(c:Case)=>void; jump:(f:Frame)=>void }) {
  const [editing,setEditing]=useState(false),refs=allFindings(batch).filter(x=>item.findingIds.includes(x.finding.id));
  return <article className="case-card"><div className="case-top"><span className={'case-state '+item.status}>{({todo:'待处理',doing:'处理中',closed:'已关闭'})[item.status]}</span><span className="hint">{refs.length} 条证据</span><button className="text-btn" onClick={()=>setEditing(!editing)}>{editing?'收起':'编辑处理记录'}</button></div><h3>{item.title}</h3><div className="evidence-list">{refs.map(x=><button key={x.finding.id} onClick={()=>jump(x.frame)}><img src={x.frame.image} alt=""/><span>{clock(x.frame.time)}<small>{x.finding.origin==='sample'?'示例人工标注':x.finding.origin==='manual'?'人工登记':'AI初筛后确认'}</small></span><ChevronRight size={16}/></button>)}</div>{editing?<form className="form case-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);save({...item,title:String(f.get('title')).trim(),status:String(f.get('status')) as Case['status'],assignee:String(f.get('assignee')).trim(),note:String(f.get('note')).trim()});setEditing(false);}}><label>事件名称<input name="title" required maxLength={120} defaultValue={item.title}/></label><div className="form-grid"><label>状态<select name="status" defaultValue={item.status}><option value="todo">待处理</option><option value="doing">处理中</option><option value="closed">已关闭</option></select></label><label>负责人<input name="assignee" maxLength={80} defaultValue={item.assignee} placeholder="内部记录，不发送通知"/></label></div><label>处理记录<textarea name="note" rows={3} maxLength={2000} defaultValue={item.note}/></label><button className="btn primary small">保存处理记录</button></form>:<div className="case-notes"><p><strong>负责人：</strong>{item.assignee||'未指定'}</p><p><strong>处理记录：</strong>{item.note||'尚未记录'}</p></div>}</article>;
}

export function ObservationSummary({batch,jump}:{batch:Batch;jump:(frame:Frame)=>void}){
 const groups=new Map<string,{reason:string;titles:Set<string>;frames:Frame[]}>();
 for(const f of batch.frames)for(const o of f.assessment?.observations||[]){const g=groups.get(o.reason)||{reason:o.reason,titles:new Set<string>(),frames:[]};g.titles.add(o.title);if(!g.frames.some(x=>x.id===f.id))g.frames.push(f);groups.set(o.reason,g);}
 if(!groups.size)return null;
 return <details className="panel observation-summary"><summary>观察信息 · {groups.size}类（证据不足，未登记为问题）</summary>{[...groups.values()].map(g=><article key={g.reason}><strong>{g.reason}</strong><p>{[...g.titles].slice(0,3).join('；')}{g.titles.size>3?'等':''}</p><div>{g.frames.map(f=><button className="text-btn" key={f.id} onClick={()=>jump(f)}>回看 {clock(f.time)}</button>)}</div></article>)}</details>;
}
