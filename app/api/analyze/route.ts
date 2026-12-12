import { analyze, APIError, readInput } from '../../../lib/vision';
export async function POST(request: Request) {
  try { const input = await readInput(request); return Response.json(await analyze(input, request.signal), { headers: { 'Cache-Control': 'no-store' } }); }
  catch (e) { const error = e instanceof APIError ? e : new APIError(500, 'INTERNAL', '分析未完成，请重试。'); return Response.json({ error: error.message, code: error.code }, { status: error.status, headers: { 'Cache-Control': 'no-store' } }); }
}
