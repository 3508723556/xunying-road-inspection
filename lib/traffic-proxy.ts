export function trafficService(){
  const base=process.env.YOLO_SERVICE_URL?.replace(/\/+$/,'');if(!base)return null;
  try{const u=new URL(base);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)return null;return {base,token:process.env.YOLO_SERVICE_TOKEN||''};}catch{return null;}
}
export async function proxyTraffic(request:Request,path:string){
  const config=trafficService();if(!config)return Response.json({error:'尚未配置线上YOLO服务，可使用本机服务或导入分析JSON。'},{status:503});
  const origin=request.headers.get('Origin');if(request.method==='POST'&&origin&&origin!==new URL(request.url).origin)return Response.json({error:'仅支持本站请求。'},{status:403});
  if(Number(request.headers.get('Content-Length'))>52*1024*1024)return Response.json({error:'文件超过大小限制。'},{status:413});
  const headers=new Headers();if(config.token)headers.set('Authorization','Bearer '+config.token);
  if(request.method==='POST'){const type=request.headers.get('Content-Type')||'';if(!type.startsWith('multipart/form-data;'))return Response.json({error:'请上传视频文件。'},{status:400});headers.set('Content-Type',type);}
  try{
    const upstream=await fetch(config.base+path,{method:request.method,headers,body:request.method==='POST'?request.body:undefined,redirect:'manual',signal:AbortSignal.timeout(60_000),...{duplex:'half'}} as RequestInit);
    if(upstream.status>=300&&upstream.status<400)return Response.json({error:'YOLO服务不应重定向。'},{status:502});
    if(!upstream.ok)return Response.json({error:'YOLO服务返回 HTTP '+upstream.status+'，请检查服务状态或任务记录。'},{status:upstream.status>=500?502:upstream.status});
    return new Response(upstream.body,{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  }catch{return Response.json({error:'YOLO服务连接失败或超时，请检查后端配置。'},{status:502});}
}
