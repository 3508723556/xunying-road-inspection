import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {runTrafficVideo} from './traffic-client.ts';
test('自动请求完成上传、轮询和视频指纹校验，不需要额外启动调用',async()=>{
  const original=globalThis.fetch,bytes=new Uint8Array([1,2,3,4]),sha=createHash('sha256').update(bytes).digest('hex'),calls:string[]=[],job='a'.repeat(32);
  const result={version:1,source:{name:'clip.mp4',sha256:sha,width:1920,height:1080,duration:2},model:{name:'test.pt',sha256:'b'.repeat(64),tracker:'ByteTrack',inputSize:1280,confidence:.25,device:'cpu'},sampleFps:8,elapsedSeconds:1,frames:[{time:0,objects:[]}],warnings:[],analyzedAt:'2026-12-12'};
  globalThis.fetch=(async(input:unknown,options?:RequestInit)=>{
    const url=String(input);calls.push(url);if(url==='/api/traffic'&&options?.method!=='POST')return Response.json({configured:true});
    if(url==='blob:video')return new Response(bytes);
    if(url==='/api/traffic'&&options?.method==='POST')return Response.json({id:job});
    if(options?.method==='POST'){assert.ok(options.body instanceof FormData);return Response.json({id:job});}
    if(url.endsWith('?result=1'))return Response.json(result);
    return Response.json({status:'done',progress:1,frames:1});
  }) as typeof fetch;
  try{const r=await runTrafficVideo('blob:video','clip.mp4',2,new AbortController().signal,()=>{},id=>assert.equal(id,job));assert.equal(r.source.sha256,sha);assert.equal(calls.filter(x=>x==='blob:video').length,1);}
  finally{globalThis.fetch=original;}
});
