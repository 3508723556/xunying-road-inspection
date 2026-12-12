import {trafficService,proxyTraffic} from '../../../lib/traffic-proxy';
export function GET(){return Response.json({configured:!!trafficService()},{headers:{'Cache-Control':'no-store'}});}
export function POST(request:Request){return proxyTraffic(request,'/jobs');}
