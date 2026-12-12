"use client";
import { useEffect, useRef, useState } from 'react';
import type { AppConfig, AnalysisResult, Batch, Frame, Scene } from './types';
import { resetAnalysis } from './domain';
import { capture, extract, fingerprint, readVideo } from './media';
import { createDemo } from './demo';
import { aerialFootage, savedVideoURL } from './footage';
import { loadBatch, saveBatch } from './storage';
import {trafficStats} from './traffic';
export const uid = () => crypto.randomUUID();
export async function readJSON<T>(response: Response): Promise<T> {
  const value = await response.json().catch(() => null) as { error?: string } | null;
  if (!response.ok) throw new Error(value?.error || '请求失败（HTTP ' + response.status + '）。');
  if (!value) throw new Error('服务器未返回有效数据。');
  return value as T;
}
export function useInspection() {
  const [batch, setBatch] = useState<Batch | null>(null), [ready, setReady] = useState(false);
  const [scene, setScene] = useState<Scene>('traffic'), [config, setConfig] = useState<AppConfig | null>(null);
  const [url, setURL] = useState(''), [selected, setSelected] = useState(''), [active, setActive] = useState('');
  const [busy, setBusy] = useState<'import' | 'analyze' | 'capture' | null>(null);
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [saved, setSaved] = useState('保存在当前浏览器');
  const current = useRef<Batch | null>(null), sequence = useRef(0), abort = useRef<AbortController | null>(null), objectURL = useRef('');
  const player = useRef<HTMLVideoElement>(null), input = useRef<HTMLInputElement>(null);
  function commit(value: Batch | null | ((old: Batch) => Batch)) {
    const next = typeof value === 'function' ? current.current ? value(current.current) : null : value;
    current.current = next; setBatch(next);
  }
  async function refreshConfig() { try { setConfig(await fetch('/api/config', { cache: 'no-store' }).then(readJSON<AppConfig>)); } catch { setConfig(null); } }
  useEffect(() => {
    let alive = true;
    loadBatch().then(b => { if (!alive || !b) return; current.current = b; setBatch(b); setScene(b.scene); setSelected(b.frames[0]?.id || ''); const restoredURL = savedVideoURL(b); if (restoredURL) setURL(restoredURL); setNotice(b.sample ? '已保留旧版合成示例记录。点击“真实航拍示例”可载入新素材。' : restoredURL ? b.video.assetId===aerialFootage.id ? '已恢复近距离俯拍录像及复核记录。' : '已保留旧版广角录像记录。点击“真实航拍示例”可载入新版近距离俯拍。' : '已恢复关键帧与复核记录，重新导入同一原视频即可回看。'); }).catch(() => { if (alive) setNotice('本地记录未能恢复，可重新导入视频。'); }).finally(() => { if (alive) setReady(true); });
    refreshConfig();
    return () => { alive = false; sequence.current++; abort.current?.abort(); if (objectURL.current) URL.revokeObjectURL(objectURL.current); };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => { saveBatch(batch).then(() => setSaved('已保存在当前浏览器')).catch(() => setSaved('本地保存失败，请导出备份')); }, 400);
    return () => clearTimeout(timer);
  }, [batch, ready]);
  function source(next: string, blob = false) { if (objectURL.current) URL.revokeObjectURL(objectURL.current); objectURL.current = blob ? next : ''; setURL(next); }
  function stop() {
    sequence.current++; abort.current?.abort(); setBusy(null);
    if (current.current) commit(b => ({ ...b, frames: b.frames.map(f => f.status === 'analyzing' ? { ...f, status: 'error', error: '分析已取消，可重试此帧。' } : f) }));
  }
  function choose(f: Frame, findingId?: string) {
    setSelected(f.id); setActive(findingId || f.findings[0]?.id || '');
    if (player.current && url) { player.current.pause(); player.current.currentTime = f.time; }
  }
  async function importVideo(file: File) {
    if (!file.size || file.size > 50 * 1024 * 1024) return setError('请选择不超过50MB的有效短视频。');
    const token = ++sequence.current; abort.current?.abort(); const controller = new AbortController(); abort.current = controller;
    setBusy('import'); setError(''); setNotice('正在读取视频并提取6张候选帧…');
    const nextURL = URL.createObjectURL(file); let retained = false;
    try {
      const media = await readVideo(nextURL, controller.signal); const duration = media.duration; media.removeAttribute('src'); media.load();
      const hash = await fingerprint(file); if (token !== sequence.current) return;
      if (current.current?.video.fingerprint === hash) { source(nextURL, true); retained = true; setNotice('已关联同一原视频，复核记录保留。'); return; }
      if (current.current && !confirm('新视频会替换当前批次及其本地副本。请先导出需要保留的报告。继续吗？')) { setNotice('已保留当前批次。'); return; }
      commit({ version: 1, id: uid(), name: file.name.replace(/\.[^.]+$/, '').slice(0,120), scene, createdAt: new Date().toISOString(), sample: false,
        video: { name: file.name, size: file.size, duration, fingerprint: hash }, frames: [], cases: [] });
      source(nextURL, true); retained = true; setActive(''); setSelected('');
      await extract(nextURL, controller.signal, f => {
        if (token !== sequence.current) return;
        const frame: Frame = { ...f, id: uid(), status: 'ready', findings: [] };
        commit(b => ({ ...b, frames: [...b.frames, frame] })); if (current.current?.frames.length === 1) setSelected(frame.id);
      });
      if (token === sequence.current) setNotice('已提取6帧。开始AI分析，或暂停视频手动补抓。');
    } catch (e) { if (!controller.signal.aborted && token === sequence.current) setError(e instanceof Error ? e.message : '视频读取失败。'); }
    finally { if (!retained) URL.revokeObjectURL(nextURL); if (token === sequence.current) setBusy(null); }
  }
  async function demo() {
    if (current.current && !confirm('真实航拍示例将替换当前批次及本地副本，请先导出需要保留的报告。继续吗？')) return;
    stop(); const token = ++sequence.current; setBusy('import'); setError('');
    try { const b = await createDemo(); if (token !== sequence.current) return; commit(b); setScene('traffic'); setSelected(b.frames[0].id); setActive(''); source(savedVideoURL(b)); setNotice('已载入真实航拍、YOLO离线实测框与轨迹；可绘制计数线生成统计。Qwen关键帧尚未分析。'); }
    catch (e) { setError(e instanceof Error ? e.message : '示例加载失败。'); }
    finally { if (token === sequence.current) setBusy(null); }
  }
  async function analyzeFrames(ids?: string[]) {
    const b = current.current; if (!b) return;
    if (!config?.configured) { setError('尚未配置视觉接口，可先人工登记。接入步骤见“接口与保存”。'); return; }
    const frames = b.frames.filter(f => f.status !== 'success' && (!ids || ids.includes(f.id)));
    if (!frames.length) return setNotice('当前关键帧均已分析，可补抓新画面。');
    const token = ++sequence.current; abort.current?.abort(); const controller = new AbortController(); abort.current = controller;
    setBusy('analyze'); setError(''); setNotice('逐帧分析中，结果会陆续出现。可继续查看视频。');
    let success = 0, failed = 0;
    for (const f of frames) {
      if (controller.signal.aborted || token !== sequence.current || current.current?.id !== b.id) break;
      commit(old => ({ ...old, frames: old.frames.map(x => x.id === f.id ? { ...x, status: 'analyzing', error: undefined } : x) }));
      try {
        const result = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
          body: JSON.stringify({ frameId: f.id, time: f.time, scene: b.scene, image: f.image, context: (b.name+(b.traffic?(()=>{const s=trafficStats(b.traffic);return '。同批次离线车辆测量摘要：'+b.video.duration.toFixed(1)+'秒内处理'+b.traffic.analysis.frames.length+'帧；'+b.traffic.config.lines.length+'条计数线记录'+s.totalPasses+'次过线（多线累加，不是去重车辆数）；'+s.events.length+'条低位移候选，需复核交通信号，不能视为违法。';})():'' )).slice(0,1000) }) }).then(readJSON<AnalysisResult>);
        if (token !== sequence.current || current.current?.id !== b.id) break;
        if (!result.summary || !Array.isArray(result.findings)) throw new Error('服务器结果不完整，可重试。');
        const { findings, ...assessment } = result;
        commit(old => ({ ...old, frames: old.frames.map(x => x.id === f.id ? { ...x, status: 'success', error: undefined, assessment,
          findings: [...x.findings.filter(i => i.origin !== 'ai'), ...findings.map(i => ({ ...i, id: uid(), origin: 'ai' as const, review: 'pending' as const, note: '' }))] } : x) })); success++;
      } catch (e) {
        if (controller.signal.aborted || token !== sequence.current) break;
        failed++; commit(old => ({ ...old, frames: old.frames.map(x => x.id === f.id ? { ...x, status: 'error', error: e instanceof Error ? e.message : '分析失败。' } : x) }));
      }
    }
    if (token === sequence.current) { setBusy(null); setNotice('本轮成功 ' + success + ' 帧，失败 ' + failed + ' 帧。疑点需人工复核，失败帧可单独重试。'); }
  }
  async function captureCurrent() {
    if (!player.current || !current.current || !url) return;
    const time = player.current.currentTime, exists = current.current.frames.find(f => Math.abs(f.time-time) < .15);
    if (exists) { choose(exists); return setNotice('此时间点已有关键帧，已为你定位。'); }
    if (current.current.frames.length >= 18) return setError('每批最多18张关键帧。');
    const token = ++sequence.current; const controller = new AbortController(); abort.current = controller; setBusy('capture'); setError('');
    let media: HTMLVideoElement | null = null;
    try {
      player.current.pause(); media = await readVideo(url, controller.signal); const result = await capture(media, time, controller.signal);
      if (token !== sequence.current) return;
      const frame: Frame = { ...result, id: uid(), status: 'ready', findings: [] };
      commit(b => ({ ...b, frames: [...b.frames, frame].sort((a,b) => a.time-b.time) })); choose(frame); setNotice('已补抓画面。可分析待处理帧，或人工登记疑点。');
    } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : '抓拍失败。'); }
    finally { if (media) { media.removeAttribute('src'); media.load(); } if (token === sequence.current) setBusy(null); }
  }
  function changeScene(next: Scene) {
    if (scene === next) return;
    if (current.current && (current.current.cases.length || current.current.frames.some(f => f.findings.length || f.assessment)) && !confirm('切换场景会清除当前分析、复核和事件记录，保留关键帧。请先导出需要的报告。继续吗？')) return;
    stop(); setScene(next); if (current.current) commit(b => resetAnalysis(b,next)); setActive(''); setNotice('检查场景已更新，请重新分析关键帧。');
  }
  function clear() { if (confirm('清除当前批次及本地副本？请先导出需要的报告。')) { stop(); commit(null); source(''); setSelected(''); setActive(''); setNotice('当前批次已清除。'); } }
  return { batch, ready, scene, config, url, selected, active, busy, error, notice, saved, player, input, commit, setActive, setError, setNotice,
    refreshConfig, stop, choose, importVideo, demo, analyzeFrames, captureCurrent, changeScene, clear };
}
