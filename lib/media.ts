import { sampleTimes } from './domain';
export async function fingerprint(file: File) {
  const bytes = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(bytes)].map(n => n.toString(16).padStart(2, '0')).join('');
}
function wait(video: HTMLVideoElement, event: 'loadedmetadata' | 'seeked', signal: AbortSignal, action: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (error?: Error) => { clearTimeout(timer); video.removeEventListener(event, ok); video.removeEventListener('error', fail); signal.removeEventListener('abort', cancel); error ? reject(error) : resolve(); };
    const ok = () => finish(), fail = () => finish(new Error('浏览器无法解码此视频，请改用H.264编码的MP4。')), cancel = () => finish(new Error('操作已取消。'));
    const timer = setTimeout(() => finish(new Error('视频读取超时，请重新导入。')), 15_000);
    video.addEventListener(event, ok, { once: true }); video.addEventListener('error', fail, { once: true }); signal.addEventListener('abort', cancel, { once: true });
    if (signal.aborted) return cancel();
    try { action(); } catch (e) { finish(e instanceof Error ? e : new Error('视频无法读取。')); }
  });
}
export async function readVideo(url: string, signal: AbortSignal) {
  const video = document.createElement('video'); video.preload = 'auto'; video.muted = true; video.playsInline = true;
  await wait(video, 'loadedmetadata', signal, () => { video.src = url; video.load(); });
  if (!Number.isFinite(video.duration) || video.duration <= 0 || video.duration > 60) { video.removeAttribute('src'); video.load(); throw new Error('请选择不超过60秒的短视频，建议30至60秒。'); }
  if (video.videoWidth < 32 || video.videoHeight < 32 || video.videoWidth * video.videoHeight > 33_200_000) { video.removeAttribute('src'); video.load(); throw new Error('视频分辨率不受支持，请使用不高于4K的素材。'); }
  return video;
}
export async function capture(video: HTMLVideoElement, time: number, signal: AbortSignal) {
  const target = Math.max(0.001, Math.min(video.duration - 0.02, time));
  if (Math.abs(video.currentTime - target) > 0.001 || video.readyState < 2) await wait(video, 'seeked', signal, () => { video.currentTime = target; });
  if (signal.aborted) throw new Error('操作已取消。');
  if (video.readyState < 2) throw new Error('此时间点的画面尚不可用，请换一个时间点。');
  const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement('canvas'); canvas.width = Math.round(video.videoWidth * scale); canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('当前浏览器不支持抓取画面。');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const image = canvas.toDataURL('image/jpeg', 0.86);
  if (image.length > 2_500_000) throw new Error('抓拍图片过大，请降低视频分辨率。');
  return { image, time: Math.round(video.currentTime * 1000) / 1000 };
}
export async function extract(url: string, signal: AbortSignal, onFrame: (frame: { image: string; time: number }, duration: number) => void, count=6) {
  const video = await readVideo(url, signal);
  try { for (const time of sampleTimes(video.duration,count)) onFrame(await capture(video, time, signal), video.duration); return video.duration; }
  finally { video.removeAttribute('src'); video.load(); }
}
