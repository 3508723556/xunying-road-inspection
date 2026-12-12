import { appConfig } from '../../../lib/vision';
export function GET() { return Response.json(appConfig(), { headers: { 'Cache-Control': 'no-store' } }); }
