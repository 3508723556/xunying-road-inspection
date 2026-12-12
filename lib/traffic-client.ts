import {assertTrafficVideo,validateTraffic,type TrafficAnalysis} from './traffic.ts';
export async function runTrafficVideo(url:string,name:string,duration:number,signal:AbortSignal,progress:(text:string)=>void,onJob:(id:string)=>void,resume?:string):Promise<TrafficAnalysis>{
  async function json(response:Response){const x=await response.json() as Record<string,unknown>;if(!response.ok)throw Error(String(x.error||x.detail||'车辆服务请求失败'));return x;}
  const config=await fetch('/api/traffic',{signal}).then(json),remote=!!config.configured,base=remote?'/api/traffic':'http://127.0.0.1:8788/jobs';
  const options=remote?{}:{targetAddressSpace:'loopback'};
  async function request(path:string,init:RequestInit={}){try{return await fetch(path,{...options,...init,signal}).then(json);}catch(e){if(signal.aborted)throw e;throw Error((e instanceof Error&&e.message!=='Failed to fetch'?e.message:'无法连接车辆分析服务')+(remote?'，请检查服务器。':'。请运行“启动YOLO服务.cmd”；浏览器若提示本机访问，请允许本站连接。'));}}
  let job=resume;
  if(job){try{const status=await request(base+'/'+job);if(status.status==='error')job=undefined;}catch{if(signal.aborted)throw Error('已停止');job=undefined;}}
  let bytes:ArrayBuffer|undefined;
  if(!job){
    progress('自动连接车辆服务并提交视频…');bytes=await fetch(url,{signal}).then(r=>r.arrayBuffer());
    const form=new FormData();form.append('file',new Blob([bytes!],{type:'video/mp4'}),name);
    const created=await request(base,{method:'POST',body:form});job=String(created.id);
    if(!/^[a-f0-9]{32}$/.test(job))throw Error('车辆服务任务编号无效。');onJob(job);
  }
  const start=Date.now();
  while(!signal.aborted){
    const state=await request(base+'/'+job);
    if(state.status==='error')throw Error(String(state.error||'视频分析失败'));
    if(state.status==='done'){
      const raw=await request(base+'/'+job+(remote?'?result=1':'/result')),a=validateTraffic(raw);
      bytes??=await fetch(url,{signal}).then(r=>r.arrayBuffer());
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes!)),n=>n.toString(16).padStart(2,'0')).join('');assertTrafficVideo(a,hash,duration);return a;
    }
    progress('YOLO自动分析 '+Math.round(Number(state.progress)*100)+'% · '+state.frames+'帧');
    if(Date.now()-start>900000)throw Error('分析超过15分钟，请检查服务后继续。');
    await new Promise<void>((resolve,reject)=>{const onAbort=()=>{clearTimeout(t);reject(Error('已停止'));};const t=setTimeout(()=>{signal.removeEventListener('abort',onAbort);resolve();},1200);signal.addEventListener('abort',onAbort,{once:true});});
  }
  throw Error('已停止');
}
