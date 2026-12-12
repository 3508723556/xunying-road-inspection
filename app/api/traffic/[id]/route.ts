import {proxyTraffic} from '../../../../lib/traffic-proxy';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;if(!/^[a-f0-9]{32}$/.test(id))return Response.json({error:'任务编号无效。'},{status:400});
  return proxyTraffic(request,'/jobs/'+id+(new URL(request.url).searchParams.get('result')==='1'?'/result':''));
}
