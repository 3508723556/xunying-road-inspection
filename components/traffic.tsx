"use client";
import {useEffect,useMemo,useRef,useState,type RefObject} from 'react';
import {CartesianGrid,Bar,BarChart,Line,LineChart,Pie,PieChart,Cell,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {Download,ScanLine,Upload,Trash2,LoaderCircle} from 'lucide-react';
import type {Batch} from '../lib/types';
import {assertTrafficVideo,contains,validateTrafficRecord,closestTrafficFrame,emptyTrafficConfig,trafficAdvice,trafficSceneLabels,trafficStats,validateTraffic,type Point,type TrafficConfig,type TrafficRecord} from '../lib/traffic';
import {download} from '../lib/report';
import {clock,csvCell} from '../lib/domain';
const colors=['#2f83d1','#18a087','#e5a442','#8d77d7','#cf7487'];

export function TrafficOverlay({record,time,player}:{record:TrafficRecord;time:number;player:RefObject<HTMLVideoElement|null>}){
  const [bounds,setBounds]=useState({left:0,top:0,width:0,height:0});
  useEffect(()=>{const v=player.current;if(!v)return;
    const resize=()=>{const w=v.clientWidth,h=v.clientHeight,ratio=(v.videoWidth||record.analysis.source.width)/(v.videoHeight||record.analysis.source.height),width=Math.min(w,h*ratio),height=width/ratio;setBounds({left:(w-width)/2,top:(h-height)/2,width,height});};
    const r=new ResizeObserver(resize);r.observe(v);v.addEventListener('loadedmetadata',resize);resize();return()=>{r.disconnect();v.removeEventListener('loadedmetadata',resize);};
  },[player,record.analysis]);
  const frame=closestTrafficFrame(record.analysis,time);if(!frame||!bounds.width)return null;
  const recent=record.analysis.frames.filter(f=>f.time<=frame.time&&f.time>frame.time-1.5);
  return <svg className="traffic-overlay" style={bounds} viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label={'YOLO检测框，分析时间 '+frame.time.toFixed(2)+' 秒'}>
    {record.config.zones.map((z,i)=><polygon key={z.id} points={z.points.map(p=>`${p.x*1000},${p.y*1000}`).join(' ')} fill={colors[i%5]+'20'} stroke={colors[i%5]} strokeWidth="2"/>)}
    {record.config.lines.map(l=><line key={l.id} x1={l.points[0].x*1000} y1={l.points[0].y*1000} x2={l.points[1].x*1000} y2={l.points[1].y*1000} stroke="#ffe280" strokeWidth="4"/>)}
    {frame.objects.filter(o=>!record.config.zones.some(z=>z.role==='ignore'&&contains({x:o.x+o.width/2,y:o.y+o.height/2},z.points))).map((o,i)=><g key={o.id??'u'+i}><polyline points={o.id===null?'':recent.flatMap(f=>f.objects.filter(x=>x.id===o.id).map(x=>(x.x+x.width/2)*1000+','+(x.y+x.height/2)*1000)).join(' ')} fill="none" stroke="#75ffc5" strokeWidth="2"/>
      <rect x={o.x*1000} y={o.y*1000} width={o.width*1000} height={o.height*1000} fill="none" stroke="#48f0ae" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
      <text x={o.x*1000} y={Math.max(17,o.y*1000-4)} fontSize="18" fill="#baffdf" stroke="#102c28" strokeWidth="3" paintOrder="stroke">{o.id===null?'?':'#'+o.id} {o.label}</text></g>)}
  </svg>;
}

export function TrafficWorkbench({batch,url,time,commit,seek}:{batch:Batch;url:string;time:number;commit:(fn:(b:Batch)=>Batch)=>void;seek:(time:number)=>void}){
  const r=batch.traffic,a=r?.analysis,stats=useMemo(()=>r?trafficStats(r):null,[r]);
  const [error,setError]=useState(''),[working,setWorking]=useState(''),[showEditor,setShowEditor]=useState(false),[mode,setMode]=useState('line'),[name,setName]=useState('入口计数线'),[points,setPoints]=useState<Point[]>([]),[remote,setRemote]=useState(false);
  const input=useRef<HTMLInputElement>(null),abort=useRef<AbortController|null>(null);
  useEffect(()=>{fetch('/api/traffic').then(r=>r.json()).then(x=>setRemote(!!(x as {configured?:boolean}).configured)).catch(()=>{});return()=>abort.current?.abort();},[]);
  useEffect(()=>{setPoints([]);setError('');setWorking('');abort.current?.abort();},[batch.id]);
  const config=r?.config||emptyTrafficConfig();
  function update(next:TrafficConfig){if(!r)return;try{validateTrafficRecord({...r,config:next,reviews:{}});commit(b=>b.traffic?{...b,traffic:{...b.traffic,config:next,reviews:{}}}:b);setError('');}catch(e){setError(e instanceof Error?e.message:'区域配置无效');}}
  async function attach(data:unknown,signal?:AbortSignal){
    const analysis=validateTraffic(data);if(!url)throw Error('请先关联原视频，以校验分析文件对应的素材。');
    setWorking('校验视频指纹…');
    let hash=batch.video.fingerprint;
    if(!/^[a-f0-9]{64}$/.test(hash)){const bytes=await fetch(url,{signal}).then(r=>r.arrayBuffer());hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');}
    assertTrafficVideo(analysis,hash,batch.video.duration);
    if(signal?.aborted)return;
    commit(b=>b.id===batch.id?{...b,traffic:{analysis,config:emptyTrafficConfig(),reviews:{}}}:b);
  }
  async function importJSON(file:File){setError('');setWorking('读取实际检测结果…');const ctl=new AbortController();abort.current=ctl;
    try{if(file.size>12*1024*1024)throw Error('分析文件超过12MB。');await attach(JSON.parse(await file.text()),ctl.signal);}catch(e){if(!ctl.signal.aborted)setError(e instanceof Error?e.message:'导入失败');}finally{if(!ctl.signal.aborted)setWorking('');}}
  async function run(){if(!url)return;setError('');setWorking('连接YOLO服务…');const ctl=new AbortController();abort.current=ctl;
    const base=remote?'/api/traffic':'http://127.0.0.1:8788/jobs';
    async function read(response:Response){const x=await response.json() as {error?:string;detail?:string;id:string;status:string;progress:number;frames:number};if(!response.ok)throw Error(x.error||x.detail||'YOLO服务请求失败');return x;}
    try{
      const blob=await fetch(url,{signal:ctl.signal}).then(r=>r.blob());const form=new FormData();form.append('file',blob,batch.video.name);
      const job=await fetch(base,{method:'POST',body:form,signal:ctl.signal}).then(read);const start=Date.now();
      while(!ctl.signal.aborted){
        const state=await fetch(base+'/'+job.id,{signal:ctl.signal,cache:'no-store'}).then(read);
        if(state.status==='error')throw Error(state.error||'视频分析失败');
        if(state.status==='done'){await attach(await fetch(base+'/'+job.id+(remote?'?result=1':'/result'),{signal:ctl.signal}).then(read),ctl.signal);break;}
        setWorking('YOLO连续分析 '+Math.round(state.progress*100)+'% · '+state.frames+' 帧');
        if(Date.now()-start>900_000)throw Error('等待超过15分钟，请检查本机服务。');
        await new Promise<void>((resolve,reject)=>{const onAbort=()=>{clearTimeout(t);reject(new Error('cancelled'));};const t=setTimeout(()=>{ctl.signal.removeEventListener('abort',onAbort);resolve();},1200);ctl.signal.addEventListener('abort',onAbort,{once:true});});
      }
    }catch(e){if(!ctl.signal.aborted)setError((e instanceof Error?e.message:'连接失败')+'。本机分析需先运行“启动YOLO服务.cmd”；若浏览器限制本机连接，可用命令行生成JSON后导入。');}
    finally{if(!ctl.signal.aborted)setWorking('');}
  }
  function saveShape(){if(mode==='line'?points.length!==2:points.length<3)return;
    const shape={id:crypto.randomUUID(),name:name.trim().slice(0,80)||'观察区域',points};
    update(mode==='line'?{...config,lines:[...config.lines,{...shape,points:points as [Point,Point]}]}:{...config,zones:[...config.zones,{...shape,role:mode as 'road'|'parking'|'crosswalk'|'ignore'}]});setPoints([]);
  }
  const frame=a?closestTrafficFrame(a,time):null;
  function csv(){if(!r||!stats)return;const rows:unknown[][]=[['类型','时间/开始(秒)','结束(秒)','轨迹ID','计数线/区域','方向/人工状态','持续(秒)']];stats.passes.forEach(x=>rows.push(['过线',x.time,'',x.trackId,x.line,x.direction,'']));stats.events.forEach(x=>rows.push(['低位移停留候选',x.start,x.end,x.trackId,x.zone,({confirmed:'已确认',excluded:'已排除'})[r.reviews[x.id]]||'待复核',x.duration.toFixed(2)]));download(batch.name+'-交通统计.csv','\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');}
  return <section className="panel traffic-workbench" aria-label="YOLO车辆感知与交通统计"><div className="panel-heading"><div><h2><ScanLine size={18}/>车辆感知与交通统计</h2><p>YOLO车辆模型＋ByteTrack · 录像连续分析 · 与Qwen抽样初筛分别记录</p></div><div className="actions"><button className="btn secondary small" disabled={!!working} onClick={()=>input.current?.click()}><Upload size={15}/>导入分析JSON</button><button className="btn primary small" disabled={!url||!!working} onClick={run}><ScanLine size={16}/>{remote?'后端分析视频':'本机YOLO分析'}</button><input ref={input} className="sr-only" type="file" accept=".json,application/json" aria-label="导入YOLO分析结果" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)importJSON(file);}}/></div></div>
    {working&&<div className="traffic-message" role="status"><LoaderCircle size={17} className="spin"/>{working}<button className="text-btn" onClick={()=>{abort.current?.abort();setWorking('');setError('已停止等待，已提交的本机任务会继续处理。');}}>停止等待</button></div>}
    {error&&<p className="traffic-message error" role="alert">{error}</p>}
    {!a?<div className="traffic-empty"><h3>连续检测后，车辆才会有轨迹和统计</h3><p>载入真实航拍示例可查看实际离线识别结果；自己的视频可交给本机服务分析，或导入对应的JSON文件。文件将按视频SHA-256指纹校验。</p></div>:r&&stats&&<>
      <div className="traffic-source"><strong>实际离线识别结果 · 非直播 · {a.model.name}</strong><span>{a.frames.length} 帧 · {a.sampleFps.toFixed(1)} 分析帧/秒 · 推理耗时 {a.elapsedSeconds.toFixed(1)} 秒 · {a.model.device}</span><span>当前分析时间 {frame?frame.time.toFixed(2)+' 秒':'未覆盖'} · 画面检测 {frame?.objects.length??'—'} 辆 · 轨迹编号可能切换</span></div>
      <div className="traffic-metrics"><div><span>画面车辆峰值</span><strong>{stats.peak}<small>辆</small></strong></div><div><span>观察轨迹数</span><strong>{stats.tracks}<small>条</small></strong></div><div><span>计数线通过次数</span><strong>{config.lines.length?stats.totalPasses:'—'}<small>次</small></strong></div><div><span>停留候选</span><strong>{stats.events.length}<small>条</small></strong></div></div>
      <div className="traffic-controls"><label>道路场景<select value={config.scene} onChange={e=>update({...config,scene:e.target.value as TrafficConfig['scene']})}>{Object.entries(trafficSceneLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>低位移持续阈值<input aria-label="停留阈值秒数" type="number" min="2" max="60" value={config.stopSeconds} onChange={e=>{const n=Number(e.target.value);if(n>=2&&n<=60)update({...config,stopSeconds:n});}}/>秒</label><button className="btn secondary small" onClick={()=>setShowEditor(!showEditor)}>{showEditor?'收起区域设置':'绘制区域与计数线'}</button><button className="btn secondary small" onClick={csv}><Download size={15}/>交通CSV</button><button className="btn secondary small" onClick={()=>download(batch.name+'-YOLO.json',JSON.stringify(a),'application/json')}>检测JSON</button></div>
      <p className="traffic-method">示例区域为人工配置，可按实际情况调整。固定俯拍下，以车辆框中心判断区域。低位移：连续时间内归一化中心距起点不超过0.008，不是测速或违法判断。更改区域或规则会重新计算并清除该模块的复核结论。</p>
      {showEditor&&<div className="traffic-editor"><div className="traffic-controls"><label>绘制类型<select value={mode} onChange={e=>{setMode(e.target.value);setPoints([]);}}><option value="line">计数线（2点）</option><option value="road">行驶观察区</option><option value="parking">停车排除区</option><option value="crosswalk">人行横道观察区</option><option value="ignore">忽略区</option></select></label><label>名称<input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label><button className="btn primary small" disabled={config.lines.length>=20||config.zones.length>=20||(mode==='line'?points.length!==2:points.length<3)} onClick={saveShape}>保存{mode==='line'?'计数线':'区域'}</button><button className="text-btn" onClick={()=>setPoints([])}>重画</button></div><p>点击下图取点，区域至少3点。计数线从第1点指向第2点，A→B表示从该有向线右侧穿向左侧，不自动代表地理方向。</p>
        <div className="traffic-draw"><img src={batch.frames[0]?.image} alt="绘制交通区域的参考关键帧"/><svg viewBox="0 0 1000 1000" preserveAspectRatio="none" onClick={e=>{if(points.length>=(mode==='line'?2:30))return;const b=e.currentTarget.getBoundingClientRect();setPoints([...points,{x:Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),y:Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))}]);}}>
        {config.zones.map((z,i)=><g key={z.id}><polygon points={z.points.map(p=>`${p.x*1000},${p.y*1000}`).join(' ')} stroke={colors[i%5]} fill={colors[i%5]+'30'} strokeWidth="3"/><text x={z.points[0].x*1000} y={z.points[0].y*1000} fill="white" fontSize="24">{z.name}</text></g>)}
        {config.lines.map(l=><g key={l.id}><line x1={l.points[0].x*1000} y1={l.points[0].y*1000} x2={l.points[1].x*1000} y2={l.points[1].y*1000} stroke="#ffe280" strokeWidth="4"/><text x={l.points[0].x*1000} y={l.points[0].y*1000} fill="white" fontSize="24">{l.name}</text></g>)}
        <polyline points={points.map(p=>`${p.x*1000},${p.y*1000}`).join(' ')} fill="none" stroke="#ffdd66" strokeWidth="4"/>{points.map((p,i)=><circle key={i} cx={p.x*1000} cy={p.y*1000} r="7" fill="#ffdd66"/>)}</svg></div>
        <div className="traffic-shapes">{[...config.lines,...config.zones].map(z=><span key={z.id}>{z.name}<button className="icon-btn" aria-label={'删除 '+z.name} onClick={()=>update({...config,lines:config.lines.filter(x=>x.id!==z.id),zones:config.zones.filter(x=>x.id!==z.id)})}><Trash2 size={14}/></button></span>)}</div></div>}
      <div className="traffic-charts"><article><h3>分时过线次数 / 5秒</h3>{config.lines.length?<ResponsiveContainer width="100%" height={220}><BarChart data={stats.bins.map(b=>({...b,label:clock(b.start)}))}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="label"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="count" name="过线次数" fill={colors[0]} radius={[4,4,0,0]}/></BarChart></ResponsiveContainer>:<p className="hint">绘制计数线后开始统计，不以画面车辆数代替流量。</p>}</article><article><h3>车型分布 / 按轨迹编号</h3><ResponsiveContainer width="100%" height={220}><PieChart><Pie data={stats.classes} nameKey="label" dataKey="count" innerRadius={40} outerRadius={75} label={p=>p.name+' '+p.value}>{stats.classes.map((x,i)=><Cell key={x.label} fill={colors[i%5]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer></article><article><h3>区域车辆数量变化</h3>{config.zones.length?<ResponsiveContainer width="100%" height={220}><LineChart data={stats.zoneSeries.filter((_,i)=>i%Math.max(1,Math.round(a.sampleFps))===0).map(x=>({time:x.time.toFixed(1),...x.counts}))}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="time" minTickGap={25}/><YAxis allowDecimals={false}/><Tooltip/>{config.zones.filter(z=>z.role!=='ignore').map((z,i)=><Line key={z.id} dataKey={z.id} name={z.name} stroke={colors[i%5]} dot={false} isAnimationActive={false}/>)}</LineChart></ResponsiveContainer>:<p className="hint">绘制行驶区和停车排除区，查看区域内车辆数量。</p>}</article><article><h3>车辆位置分布 / 画面坐标</h3><PositionMap record={r}/><p className="hint">抽样位置累计，停车会形成热点；不是拥堵热力结论或GPS地图。</p></article></div>
      {!!stats.lines.length&&<div className="traffic-table"><table><thead><tr><th>计数线</th><th>A→B</th><th>B→A</th><th>合计</th></tr></thead><tbody>{stats.lines.map(l=><tr key={l.id}><td>{l.name}</td><td>{l.forward}</td><td>{l.backward}</td><td>{l.forward+l.backward}</td></tr>)}</tbody></table></div>}
      <div className="traffic-advice"><h3>路况与疏导参考</h3><ul>{trafficAdvice(r).map(t=><li key={t}>{t}</li>)}</ul></div>
      <div className="traffic-events"><h3>连续低位移候选 · 需结合信号灯复核</h3>{!stats.events.length?<p className="hint">当前规则未产生候选。请先设置行驶或横道观察区；这不代表视频无异常。</p>:stats.events.map(e=><article key={e.id}><div><strong>#{e.trackId} {e.label} · {e.zone}</strong><span>{e.start.toFixed(2)}—{e.end.toFixed(2)} 秒 · 持续 {e.duration.toFixed(1)} 秒</span><small>{r.reviews[e.id]==='confirmed'?'已确认观察现象':r.reviews[e.id]==='excluded'?'已排除':'待复核'} · 来源：轨迹与区域规则</small></div><button className="btn secondary small" onClick={()=>seek(e.start)}>回看证据</button><select aria-label={'轨迹 '+e.trackId+' 复核'} value={r.reviews[e.id]||''} onChange={event=>commit(b=>{if(!b.traffic)return b;const reviews={...b.traffic.reviews};if(event.target.value)reviews[e.id]=event.target.value as 'confirmed'|'excluded';else delete reviews[e.id];return {...b,traffic:{...b.traffic,reviews}};})}><option value="">待复核</option><option value="confirmed">确认观察现象</option><option value="excluded">排除候选</option></select></article>)}</div>
      <details className="traffic-limits"><summary>模型与统计局限</summary>{a.warnings.map(x=><p key={x}>{x}</p>)}<p>统计区间：0—{a.source.duration.toFixed(2)}秒，末次分析 {a.frames.at(-1)?.time.toFixed(2)} 秒。未处理的间隔可能漏掉快速变化；环岛与立交桥提供区域配置模板，尚未用对应真实素材验证。</p></details>
    </>}
  </section>;
}
function PositionMap({record}:{record:TrafficRecord}){
  const cells=Array.from({length:240},()=>0);for(const f of record.analysis.frames)for(const o of f.objects){if(record.config.zones.some(z=>z.role==='ignore'&&contains({x:o.x+o.width/2,y:o.y+o.height/2},z.points)))continue;const x=Math.min(19,Math.floor((o.x+o.width/2)*20)),y=Math.min(11,Math.floor((o.y+o.height/2)*12));cells[y*20+x]++;}const max=Math.max(1,...cells);
  return <svg className="position-map" viewBox="0 0 400 240" role="img" aria-label="车辆在视频画面归一化坐标中的位置累计"><rect width="400" height="240" fill="#112b3e"/>{cells.map((n,i)=><rect key={i} x={i%20*20} y={Math.floor(i/20)*20} width="19" height="19" fill="#46d5b1" opacity={n?Math.max(.08,n/max):0}/>)}<text x="7" y="17" fill="#b9d7e4" fontSize="12">(0,0)</text><text x="350" y="232" fill="#b9d7e4" fontSize="12">(1,1)</text></svg>;
}
