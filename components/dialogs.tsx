"use client";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowDownToLine, Download, FileText, X } from 'lucide-react';
import type { Batch, Finding, Review, Scene } from '../lib/types';
import { findingLabels, priorityLabels } from '../lib/types';
import { reportCSV, reportHTML, download } from '../lib/report';
import { uid } from '../lib/use-inspection';
export function Modal({ title, children, close, wide = false }: { title: string; children: ReactNode; close: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  return <dialog ref={ref} className={'modal '+(wide?'wide':'')} onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===ref.current)close();}}><header><h2>{title}</h2><button className="icon-btn" aria-label="关闭窗口" onClick={close}><X size={20}/></button></header><div className="modal-body">{children}</div></dialog>;
}
export function ManualForm({ scene, save, close }: { scene: Scene; save: (f: Omit<Finding,'id'|'origin'|'review'|'note'>) => void; close: () => void }) {
  const kinds = scene==='traffic'?['obstruction','lane_occupation','vehicle_queue','other']:scene==='parking'?['parking_access','obstruction','other']:['facility_damage','obstruction','other'];
  function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);save({title:String(f.get('title')).trim(),type:String(f.get('type')) as Finding['type'],location:String(f.get('location')).trim(),evidence:String(f.get('evidence')).trim(),recommendation:String(f.get('recommendation')||'').trim()||'回看原视频并进一步核查。',priority:String(f.get('priority')) as Finding['priority']});}
  return <form className="form" onSubmit={submit}><p className="hint">人工登记会标明来源，不计入AI分析完成数。</p><label>线索标题<input name="title" required maxLength={120} autoFocus/></label><div className="form-grid"><label>类别<select name="type">{kinds.map(k=><option key={k} value={k}>{findingLabels[k as Finding['type']]}</option>)}</select></label><label>复核优先级<select name="priority" defaultValue="medium">{Object.entries(priorityLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div><label>图中相对位置<input name="location" required maxLength={400} placeholder="例如：画面右侧出入口附近"/></label><label>可见依据<textarea name="evidence" required maxLength={800} rows={3}/></label><label>复核建议<textarea name="recommendation" maxLength={800} rows={2}/></label><footer><button type="button" className="btn secondary" onClick={close}>取消</button><button className="btn primary">保存人工线索</button></footer></form>;
}
export function ReviewForm({ batch, finding, action, save, close }: { batch: Batch; finding: Finding; action: Review; save: (note: string, target?: { caseId?: string; title?: string; newId: string })=>void; close:()=>void }) {
  const existing=batch.cases.find(c=>c.findingIds.includes(finding.id)),[target,setTarget]=useState(existing?.id||'new');
  function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);save(String(f.get('note')||''),action==='confirmed'?{newId:uid(),caseId:target==='new'?undefined:target,title:String(f.get('title')||finding.title)}:undefined);}
  return <form className="form" onSubmit={submit}><p className="hint">{finding.title}</p>{action==='confirmed'&&<><label>事件归属<select value={target} onChange={e=>setTarget(e.target.value)}><option value="new">新建一个事件</option>{batch.cases.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select></label>{target==='new'&&<label>事件名称<input name="title" required maxLength={120} defaultValue={finding.title}/></label>}<p className="hint">同一问题的后续抓拍可归入已有事件，按一件事件统计。</p></>}<label>{action==='excluded'?'排除依据（必填）':action==='recheck'?'补拍或核查要求':'人工复核备注'}<textarea name="note" defaultValue={finding.note} required={action==='excluded'} maxLength={2000} rows={4}/></label>{existing&&action!=='confirmed'&&<p className="hint">更改后会移除事件关联；事件若无剩余证据，其处理记录也会移除。</p>}<footer><button type="button" className="btn secondary" onClick={close}>取消</button><button className="btn primary">保存复核结果</button></footer></form>;
}
export function Report({ batch, close }: { batch: Batch; close:()=>void }) {
  const html=useMemo(()=>reportHTML(batch),[batch]),ref=useRef<HTMLIFrameElement>(null),[loaded,setLoaded]=useState(false);
  return <Modal title="巡查报告预览" close={close} wide><div className="report-tools"><span>保留关键帧、人工结论与处理记录</span><div><button className="btn secondary small" onClick={()=>download(batch.name+'.csv',reportCSV(batch),'text/csv;charset=utf-8')}><Download size={15}/>CSV清单</button><button className="btn secondary small" onClick={()=>download(batch.name+'.html',html,'text/html;charset=utf-8')}><ArrowDownToLine size={15}/>下载报告</button><button className="btn primary small" disabled={!loaded} onClick={()=>ref.current?.contentWindow?.print()}><FileText size={15}/>打印 / PDF</button></div></div><iframe ref={ref} title="巡查报告正文" srcDoc={html} sandbox="allow-same-origin allow-modals" className="report-frame" onLoad={()=>setLoaded(true)}/></Modal>;
}
