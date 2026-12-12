export type Scene = 'traffic' | 'parking' | 'facilities';
export type Review = 'pending' | 'confirmed' | 'excluded' | 'recheck';
export type FindingType = 'obstruction' | 'lane_occupation' | 'vehicle_queue' | 'parking_access' | 'facility_damage' | 'other';
export type Priority = 'high' | 'medium' | 'low';
export type Region = { x: number; y: number; width: number; height: number; origin: 'ai' | 'manual' };
export type Finding = {
  evidenceFrameIds?:string[];
  id: string; type: FindingType; title: string; location: string; evidence: string;
  recommendation: string; priority: Priority; review: Review; note: string; origin: 'ai' | 'manual' | 'sample'; region?: Region;
};
export type Assessment = {
  comparedTimes?:number[];
  observations?: {title:string;location:string;evidence:string;reason:string}[];
  quality: 'usable' | 'limited' | 'unusable'; outcome: 'suspected' | 'clear' | 'uncertain';
  summary: string; limitations: string[]; model: string; analyzedAt: string;
};
export type Frame = {
  selection?: {kind:'overview'|'candidate'|'manual';reason:string};
  id: string; time: number; image: string; status: 'ready' | 'analyzing' | 'success' | 'error';
  error?: string; assessment?: Assessment; findings: Finding[];
};
export type Case = {
  id: string; title: string; findingIds: string[]; status: 'todo' | 'doing' | 'closed';
  assignee: string; note: string; createdAt: string;
};
export type Batch = {
  reviewPolicyVersion?:2|3|4;
  automatic?: {version:2;status:'running'|'done'|'error'|'paused';message:string;jobId?:string};
  traffic?: import('./traffic').TrafficRecord;
  version: 1; id: string; name: string; scene: Scene; createdAt: string; sample: boolean;
  video: { name: string; size: number; duration: number; fingerprint: string; assetId?: string };
  frames: Frame[]; cases: Case[];
};
export type AppConfig = { configured: boolean; model: string | null; provider: 'openai-compatible'; message: string };
export type AnalysisInput = { sequence?:{time:number;image:string}[]; scene: Scene; frameId: string; time: number; image: string; context: string };
export type AnalysisResult = Assessment & { findings: Omit<Finding, 'id' | 'review' | 'note' | 'origin'>[] };
export const sceneLabels: Record<Scene, string> = { traffic: '道路交通', parking: '停车区域', facilities: '道路设施' };
export const findingLabels: Record<FindingType, string> = {
  obstruction: '通行障碍', lane_occupation: '疑似占道', vehicle_queue: '车辆聚集',
  parking_access: '通道占用', facility_damage: '设施异常', other: '其他线索',
};
export const priorityLabels: Record<Priority, string> = { high: '优先复核', medium: '常规复核', low: '记录观察' };
export const reviewLabels: Record<Review, string> = { pending: '待复核', confirmed: '已确认', excluded: '已排除', recheck: '需补拍' };
