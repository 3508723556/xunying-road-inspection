"use client";
import { useEffect, useRef, useState } from 'react';
import type { AppConfig, AnalysisResult, Batch, Frame, Scene } from './types';
import { resetAnalysis } from './domain';
import { capture, extract, fingerprint, readVideo,releaseVideo } from './media';
import { createDemo } from './demo';
import { aerialFootage, savedVideoURL } from './footage';
import { loadBatch, saveBatch,clearChannel } from './storage';
import {mergeFrameResult,upgradeReviewPolicy} from './review-policy';
import {trafficStats,trafficReview} from './traffic';
import {autoTrafficConfig,normalizeApproaches,directionalFlow} from './flow';
import {pickEvidence} from './evidence';
import {runTrafficVideo} from './traffic-client';
export const uid = () => crypto.randomUUID();
export async function readJSON<T>(response: Response): Promise<T> {
  const value = await response.json().catch(() => null) as { error?: string } | null;
  if (!response.ok) throw new Error(value?.error || '请求失败（HTTP ' + response.status + '）。');
  if (!value) throw new Error('服务器未返回有效数据。');
  return value as T;
}
function comparisonFrames(b:Batch,f:Frame){
 const frames=[...b.frames].sort((a,b)=>a.time-b.time),before=frames.filter(x=>x.time<f.time).at(-1),after=frames.find(x=>x.time>f.time);
 return [before,after,...frames.filter(x=>x.id!==f.id).sort((a,b)=>Math.abs(b.time-f.time)-Math.abs(a.time-f.time))].filter((x,i,all):x is Frame=>!!x&&all.findIndex(y=>y?.id===x.id)===i).slice(0,2).map(x=>({time:x.time,image:x.image}));
}
export function useInspection() {
  const [batch, setBatch] = useState<Batch | null>(null), [ready, setReady] = useState(false);
  const [scene, setScene] = useState<Scene>('traffic'), [config, setConfig] = useState<AppConfig | null>(null);
  const [url, setURL] = useState(''), [selected, setSelected] = useState(''), [active, setActive] = useState('');
  const [busy, setBusy] = useState<'import' | 'analyze' | 'capture' | 'pipeline' | null>(null);
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [saved, setSaved] = useState('保存在当前浏览器');
  const current = useRef<Batch | null>(null), sequence = useRef(0), abort = useRef<AbortController | null>(null), objectURL = useRef('');
  const player = useRef<HTMLVideoElement>(null), input = useRef<HTMLInputElement>(null);
  const sourceURL=useRef(''),automating=useRef(false),autoAttempted=useRef(new Set<string>());
  function commit(value: Batch | null | ((old: Batch) => Batch)) {
    const next = typeof value === 'function' ? current.current ? value(current.current) : null : value;
    current.current = next; setBatch(next);
  }
  async function refreshConfig() { try { setConfig(await fetch('/api/config', { cache: 'no-store' }).then(readJSON<AppConfig>)); } catch { setConfig(null); } }
  useEffect(() => {
    let alive = true;
    loadBatch().then(b => { if (!alive || !b) return; b=upgradeReviewPolicy(b); current.current = b; setBatch(b); setScene(b.scene); setSelected(b.frames[0]?.id || ''); const restoredURL = savedVideoURL(b); if (restoredURL) setURL(restoredURL); setNotice(b.sample ? '已保留旧版合成示例记录。点击“真实航拍示例”可载入新素材。' : restoredURL ? b.video.assetId===aerialFootage.id ? '已恢复近距离俯拍录像及复核记录。' : '已恢复真实场景录像及记录。' : '已恢复关键帧与复核记录，重新导入同一原视频即可回看。'); }).catch(() => { if (alive) setNotice('本地记录未能恢复，可重新导入视频。'); }).finally(() => { if (alive) setReady(true); });
    refreshConfig();
    return () => { alive = false; sequence.current++; abort.current?.abort(); if (objectURL.current) URL.revokeObjectURL(objectURL.current); };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => { saveBatch(batch).then(() => setSaved('已保存在当前浏览器')).catch(() => setSaved('本地保存失败，请导出备份')); }, 400);
    return () => clearTimeout(timer);
  }, [batch, ready]);
  function source(next: string, blob = false) { if (objectURL.current) URL.revokeObjectURL(objectURL.current); objectURL.current = blob ? next : ''; sourceURL.current=next;setURL(next); }
  function stop() {
    sequence.current++; abort.current?.abort(); setBusy(null);
    if (current.current) commit(b => ({ ...b,automatic:b.automatic?.status==='running'?{...b.automatic,status:'paused',message:'自动流程已暂停，可点击继续。'}:b.automatic, frames: b.frames.map(f => f.status === 'analyzing' ? { ...f, status: 'error', error: '分析已取消，可重试此帧。' } : f) }));
  }
  function choose(f: Frame, findingId?: string) {
    setSelected(f.id); setActive(findingId || f.findings[0]?.id || '');
    if (player.current && url) { player.current.pause(); player.current.currentTime = f.time; }
  }
  async function importVideo(file: File) {
    if (!file.size || file.size > 50 * 1024 * 1024) return setError('请选择不超过50MB的有效短视频。');
    const token = ++sequence.current; abort.current?.abort(); const controller = new AbortController(); abort.current = controller;
    setBusy('import'); setError(''); setNotice('正在读取视频，随后自动识别车辆、统计车流并挑选疑点画面…');
    const nextURL = URL.createObjectURL(file); let retained = false;
    try {
      const media = await readVideo(nextURL, controller.signal); const duration = media.duration; media.removeAttribute('src'); media.load();
      const hash = await fingerprint(file); if (token !== sequence.current) return;
      if (current.current?.video.fingerprint === hash) { source(nextURL, true); retained = true; setNotice('已关联同一原视频，复核记录保留。'); return; }
      if (current.current && !confirm('新视频会替换当前批次及其本地副本。请先导出需要保留的报告。继续吗？')) { setNotice('已保留当前批次。'); return; }
      commit({ version: 1, id: uid(), name: file.name.replace(/\.[^.]+$/, '').slice(0,120), scene, createdAt: new Date().toISOString(), sample: false,
        video: { name: file.name, size: file.size, duration, fingerprint: hash }, frames: [], cases: [] });
      source(nextURL, true); retained = true; setActive(''); setSelected('');
      await extract(nextURL, controller.signal, f => {
        if (token !== sequence.current) return;
        const frame: Frame = { ...f, id: uid(), status: 'ready', findings: [],selection:{kind:'overview',reason:'导入时保留的场景概览；候选证据将在车辆分析后自动选择。'} };
        commit(b => ({ ...b, frames: [...b.frames, frame] })); if (current.current?.frames.length === 1) setSelected(frame.id);
      },1);
      if (token === sequence.current) setNotice('视频已就绪，车辆识别将自动开始。');
    } catch (e) { if (!controller.signal.aborted && token === sequence.current) setError(e instanceof Error ? e.message : '视频读取失败。'); }
    finally { if (!retained) URL.revokeObjectURL(nextURL); if (token === sequence.current) setBusy(null); }
  }
  async function demo(assetId:string=aerialFootage.id) {
    if(current.current?.video.assetId===assetId){if(current.current.automatic?.status!=='done'){void runAutomatic();return;}setNotice('当前通道已选中；已有结果可直接查看，无需重复分析。');return;}
    if(current.current&&!current.current.video.assetId&&!confirm('切换录像通道前，请先导出当前自导入视频的报告。继续吗？'))return;
    stop();const token=++sequence.current;setBusy('import');setError('');
    try {
      if(current.current)await saveBatch(current.current);
      const cached=await loadBatch('channel:'+assetId);
      let b=cached?upgradeReviewPolicy(cached):await createDemo(assetId);
      if(token!==sequence.current)return;
      if(b.automatic?.status!=='done'){b={...b,automatic:undefined};autoAttempted.current.delete(b.id);}
      commit(b);setScene(b.scene);setSelected(b.frames[0]?.id||'');setActive('');source(savedVideoURL(b));
      setNotice(cached?'已切换并恢复此通道的独立记录；未完成的分析将自动继续。':'真实录像通道已载入，将自动统计车流并解释画面；普通行驶和等红灯不登记为问题。');
    }catch(e){setError(e instanceof Error?e.message:'通道加载失败。');}
    finally{if(token===sequence.current)setBusy(null);}
  }
  async function analyzeFrames(ids?: string[]) {
    const b = current.current; if (!b) return;
    if (!config?.configured) { setError('尚未配置视觉接口，可先人工登记。接入步骤见“接口与保存”。'); return; }
    const frames = b.frames.filter(f => f.status !== 'success' && (!ids || ids.includes(f.id)));
    if (!frames.length) return setNotice('当前关键帧均已分析，可补抓新画面。');
    const token = ++sequence.current; abort.current?.abort(); const controller = new AbortController(); abort.current = controller;
    setBusy('analyze'); setError(''); setNotice('逐帧分析中，结果会陆续出现。可继续查看视频。');
    let success = 0, failed = 0;
    for (const f of frames) {
      if (controller.signal.aborted || token !== sequence.current || current.current?.id !== b.id) break;
      commit(old => ({ ...old, frames: old.frames.map(x => x.id === f.id ? { ...x, status: 'analyzing', error: undefined } : x) }));
      try {
        const result = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
          body: JSON.stringify({ frameId: f.id, time: f.time, scene: b.scene, image: f.image,sequence:comparisonFrames(b,f), context: (b.name+(b.traffic?(()=>{const s=trafficStats(b.traffic);return '。同批次离线车辆测量摘要：'+b.video.duration.toFixed(1)+'秒内处理'+b.traffic.analysis.frames.length+'帧；'+b.traffic.config.lines.length+'条计数线记录'+s.totalPasses+'次过线（多线累加，不是去重车辆数）；'+s.events.length+'段普通低位移观察，不代表问题；普通行驶和等红灯不登记为问题。';})():'' )).slice(0,1000) }) }).then(readJSON<AnalysisResult>);
        if (token !== sequence.current || current.current?.id !== b.id) break;
        if (!result.summary || !Array.isArray(result.findings)) throw new Error('服务器结果不完整，可重试。');
        commit(old=>mergeFrameResult(old,f.id,result,uid)); success++;
      } catch (e) {
        if (controller.signal.aborted || token !== sequence.current) break;
        failed++; commit(old => ({ ...old, frames: old.frames.map(x => x.id === f.id ? { ...x, status: 'error', error: e instanceof Error ? e.message : '分析失败。' } : x) }));
      }
    }
    if (token === sequence.current) { setBusy(null); setNotice('本轮成功 ' + success + ' 帧，失败 ' + failed + ' 帧。疑点需人工复核，失败帧可单独重试。'); }
  }
  async function runAutomatic(force=false){
    const initial=current.current,videoURL=sourceURL.current||url;if(!initial||!videoURL||automating.current)return;
    automating.current=true;const token=++sequence.current;abort.current?.abort();const controller=new AbortController();abort.current=controller;setBusy('pipeline');setError('');
    const alive=()=>!controller.signal.aborted&&sequence.current===token&&current.current?.id===initial.id;
    const message=(text:string)=>{if(!alive())return;setNotice(text);commit(b=>({...b,automatic:{version:2,status:'running',message:text,jobId:b.automatic?.jobId}}));};
    let media:HTMLVideoElement|null=null;
    try{
      message(initial.traffic&&!force?'已读取车辆结果，自动计算分方向车流…':'正在自动启动YOLO车辆识别…');
      if(!initial.traffic||force){
        const analysis=await runTrafficVideo(videoURL,initial.video.name,initial.video.duration,controller.signal,message,id=>{if(alive())commit(b=>({...b,automatic:{version:2,status:'running',message:'车辆分析已提交',jobId:id}}));},force?undefined:initial.automatic?.jobId);
        if(!alive())return;commit(b=>({...b,traffic:{analysis,config:b.traffic?.config.lines.length?b.traffic.config:autoTrafficConfig(analysis),reviews:{}}}));
      }
      const record=current.current!.traffic!;
      const known=record.analysis.source.sha256==='ba4ffc1651aa3577c1004e06325b5d0a317e457776ef6ae10f656b7002ec0ebf';
      const cfg=record.config.lines.length?normalizeApproaches(record.config,known):autoTrafficConfig(record.analysis);
      commit(b=>({...b,traffic:{...b.traffic!,config:cfg}}));
      const picks=pickEvidence({...record,config:cfg});message('按候选事件自动抓取证据，共'+picks.length+'张；不再固定抽6张。');
      media=await readVideo(videoURL,controller.signal);const ids:string[]=[];
      const context=current.current!.frames.find(f=>f.selection?.kind==='overview')||current.current!.frames[0];
      if(context){ids.push(context.id);commit(b=>({...b,frames:b.frames.filter(f=>f.id===context.id||f.selection?.kind==='manual'||f.findings.length||f.status!=='ready'||picks.some(p=>Math.abs(p.time-f.time)<.03)).map(f=>f.id===context.id&&!f.selection?{...f,selection:{kind:'overview',reason:'场景概览，供候选事件解释时核对道路环境。'}}:f)}));}
      for(const pick of picks){
        if(!alive())return;
        const old=current.current!.frames.find(f=>Math.abs(f.time-pick.time)<.03);
        if(old){ids.push(old.id);commit(b=>({...b,frames:b.frames.map(f=>f.id===old.id?{...f,selection:{kind:pick.kind,reason:pick.reason}}:f)}));continue;}
        if(current.current!.frames.length>=18)throw Error('车辆统计已完成，但证据达到18张上限，未能抓取全部候选画面。请先导出并整理证据。');
        const captured=await capture(media,pick.time,controller.signal);if(!alive())return;
        const frame:Frame={...captured,id:uid(),status:'ready',findings:[],selection:{kind:pick.kind,reason:pick.reason}};
        ids.push(frame.id);commit(b=>({...b,frames:[...b.frames,frame].sort((a,b)=>a.time-b.time)}));
      }
      const focus=current.current!.frames.find(f=>f.selection?.kind==='candidate')||current.current!.frames.find(f=>ids.includes(f.id));if(focus){setSelected(focus.id);setActive('');if(player.current?.paused)player.current.currentTime=focus.time;}
      if(!config?.configured)throw Error('车辆统计已完成；大模型尚未配置，可配置后继续自动解释。');
      const targets=current.current!.frames.filter(f=>ids.includes(f.id)&&f.status!=='success');let failures=0;
      for(let i=0;i<targets.length;i++){
        if(!alive())return;const f=targets[i];message('自动对比连续画面 '+(i+1)+'/'+targets.length+' · '+f.time.toFixed(2)+'秒');
        commit(b=>({...b,frames:b.frames.map(x=>x.id===f.id?{...x,status:'analyzing',error:undefined}:x)}));
        try{
          const b=current.current!,flow=directionalFlow(b.traffic!);
          const measured=trafficReview(b.traffic!);
          const context=(b.name+'；路况测量：'+measured.groups.map(g=>(g.title||g.zone)+'：'+(g.evidence||g.reason)).join('；')+'；选帧依据：'+f.selection?.reason+'；轨迹测量：'+flow.rows.map(x=>x.name+(x.covered?'进入'+x.incoming+'次，离开'+x.outgoing+'次':'未设断面，未统计')).join('；')+'。这些为整段录像的轨迹估计；单帧不能认定持续占道或违法。').slice(0,1000);
          const result=await fetch('/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({scene:b.scene,frameId:f.id,time:f.time,image:f.image,sequence:comparisonFrames(b,f),context})}).then(readJSON<AnalysisResult>);
          if(!alive())return;commit(b=>mergeFrameResult(b,f.id,result,uid));
        }catch(e){if(!alive())return;failures++;commit(b=>({...b,frames:b.frames.map(x=>x.id===f.id?{...x,status:'error',error:e instanceof Error?e.message:'解释失败'}:x)}));}
      }
      if(alive()){const text=failures?'车辆分析完成，'+failures+'张证据解释失败，可继续重试。':'自动流程完成：车辆识别、分方向统计与候选画面解释已更新。';commit(b=>({...b,automatic:{version:2,status:failures?'error':'done',message:text}}));setNotice(text);}
    }catch(e){if(alive()){const text=e instanceof Error?e.message:'自动分析失败';setError(text);commit(b=>({...b,automatic:{version:2,status:'error',message:text,jobId:b.automatic?.jobId}}));}}
    finally{if(media)releaseVideo(media);automating.current=false;if(sequence.current===token)setBusy(null);}
  }
  useEffect(()=>{
    sourceURL.current=url;
    if(!ready||!batch||!url||busy||!config||automating.current||batch.automatic?.status==='done'||batch.automatic?.status==='error'||batch.automatic?.status==='paused'||autoAttempted.current.has(batch.id))return;
    const timer=setTimeout(()=>{autoAttempted.current.add(batch.id);void runAutomatic();},350);return()=>clearTimeout(timer);
  },[ready,batch?.id,batch?.scene,url,busy,config]);
  async function captureCurrent() {
    if (!player.current || !current.current || !url) return;
    const time = player.current.currentTime, exists = current.current.frames.find(f => Math.abs(f.time-time) < .15);
    if (exists) { choose(exists); return setNotice('此时间点已有关键帧，已为你定位。'); }
    if (current.current.frames.length >= 18) return setError('每批最多18张关键帧。');
    const token = ++sequence.current; const controller = new AbortController(); abort.current = controller; setBusy('capture'); setError('');
    let media: HTMLVideoElement | null = null;
    try {
      player.current.pause(); media = await readVideo(url, controller.signal); const result = await capture(media, time, controller.signal);
      if (token !== sequence.current) return;
      const frame: Frame = { ...result, id: uid(), status: 'ready', findings: [],selection:{kind:'manual',reason:'人工在播放器中补抓的画面。'} };
      commit(b => ({ ...b, frames: [...b.frames, frame].sort((a,b) => a.time-b.time) })); choose(frame); setNotice('已补抓画面。可分析待处理帧，或人工登记疑点。');
    } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : '抓拍失败。'); }
    finally { if (media) releaseVideo(media); if (token === sequence.current) setBusy(null); }
  }
  function changeScene(next: Scene) {
    if (scene === next) return;
    if (current.current && (current.current.cases.length || current.current.frames.some(f => f.findings.length || f.assessment)) && !confirm('切换场景会清除当前分析、复核和事件记录，保留关键帧。请先导出需要的报告。继续吗？')) return;
    stop(); setScene(next); if (current.current){autoAttempted.current.delete(current.current.id);commit(b => resetAnalysis(b,next));}setActive(''); setNotice('检查场景已更新，将按新场景自动解释候选证据。');
  }
  function clear() { if (confirm('清除当前批次及本地副本？请先导出需要的报告。')) { stop(); if(current.current?.video.assetId)void clearChannel(current.current.video.assetId); commit(null); source(''); setSelected(''); setActive(''); setNotice('当前批次已清除。'); } }
  return { batch, ready, scene, config, url, selected, active, busy, error, notice, saved, player, input, commit, setActive, setError, setNotice,
    refreshConfig, stop, choose, importVideo, demo, analyzeFrames, captureCurrent, changeScene, clear,runAutomatic };
}
