"""Real YOLOv8 + ByteTrack inference. No fabricated detections or events."""
import argparse
import hashlib
import json
import math
import os
import time
from datetime import datetime, timezone
from pathlib import Path

LABELS = {1: '自行车', 2: '汽车', 3: '摩托车', 5: '公交车', 7: '货车'}
ROOT = Path(__file__).resolve().parent.parent


def analyze(video, weights, fps=8, imgsz=960, device='cpu', confidence=.25, progress=None):
    import cv2
    import torch
    settings=ROOT/'work/yolo-config';settings.mkdir(parents=True,exist_ok=True)
    os.environ.setdefault('YOLO_CONFIG_DIR',str(settings))
    from ultralytics import YOLO
    torch.set_num_threads(4)
    path = Path(video)
    sha = hashlib.sha256(path.read_bytes()).hexdigest()
    cap = cv2.VideoCapture(str(path))
    source_fps = cap.get(cv2.CAP_PROP_FPS)
    count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    width, height = int(cap.get(3)), int(cap.get(4))
    if not cap.isOpened() or source_fps <= 0 or count <= 0:
        cap.release()
        raise ValueError('视频无法解码。请使用H.264 MP4。')
    duration = count / source_fps
    if duration > 60.1 or width * height > 3840 * 2160:
        cap.release()
        raise ValueError('仅支持60秒以内、最高4K的视频。')
    step = max(1, round(source_fps / fps))
    model = YOLO(str(weights))
    if all(model.names.get(k) == name for k, name in {2:'car',5:'bus',7:'truck'}.items()):
        mapping={k:(k,v) for k,v in LABELS.items()}
        dataset='COCO'
    elif all(model.names.get(k) == name for k,name in {3:'car',5:'truck',8:'bus'}.items()):
        mapping={2:(1,'自行车'),3:(2,'汽车'),4:(2,'面包车'),5:(7,'货车'),6:(3,'三轮车'),7:(3,'棚式三轮车'),8:(5,'公交车'),9:(3,'摩托车')}
        dataset='VisDrone'
    else:
        cap.release()
        raise ValueError('需要COCO或VisDrone车辆权重，不能使用UAV单类别best.pt。')
    start = time.perf_counter()
    frames = []
    frame_index = 0
    try:
        while True:
            ok, image = cap.read()
            if not ok:
                break
            if frame_index % step == 0:
                result = model.track(image, persist=True, tracker='bytetrack.yaml', classes=list(mapping),
                                     conf=confidence, imgsz=imgsz, device=device, verbose=False)[0]
                objects = []
                if result.boxes is not None:
                    for box in result.boxes:
                        # Unassociated detections are kept, but never used for unique-ID counts.
                        x1,y1,x2,y2 = box.xyxyn[0].cpu().tolist()
                        cls,label = mapping[int(box.cls.item())]
                        objects.append(dict(id=int(box.id.item()) if box.id is not None else None,
                            classId=cls, label=label, confidence=round(float(box.conf.item()),4),
                            x=round(max(0,x1),6), y=round(max(0,y1),6),
                            width=round(min(1,x2)-max(0,x1),6), height=round(min(1,y2)-max(0,y1),6)))
                frames.append(dict(time=round(frame_index/source_fps,6),objects=objects))
                if progress:
                    progress(min(.99,(frame_index+1)/count),len(frames))
            frame_index += 1
        if frame_index < count - 1:
            raise ValueError('视频提前解码结束，结果不完整，请转码后重试。')
    finally:
        cap.release()
    elapsed = round(time.perf_counter()-start,2)
    return dict(version=1, source=dict(name=path.name,sha256=sha,width=width,height=height,duration=duration),
        model=dict(name=Path(weights).name,sha256=hashlib.sha256(Path(weights).read_bytes()).hexdigest(),
                   tracker='ByteTrack',inputSize=imgsz,confidence=confidence,device=device,dataset=dataset),
        analyzedAt=datetime.now(timezone.utc).isoformat(),sampleFps=source_fps/step,elapsedSeconds=elapsed,
        frames=frames,warnings=[f'{dataset}预训练模型，俯拍小目标可能漏检或错分；未提供本站视频经人工标注的准确率评估。',
            '轨迹ID可能发生切换；过线计数和持续停留为观察估计，需人工核对。',
            '坐标为画面归一化坐标，不代表GPS、实际距离或车速。'])


if __name__ == '__main__':
    p=argparse.ArgumentParser()
    p.add_argument('video');p.add_argument('--output',required=True)
    p.add_argument('--weights',default=str(ROOT/'work/models/visdrone-yolov8s.pt'))
    p.add_argument('--fps',type=float,default=8);p.add_argument('--imgsz',type=int,default=960)
    p.add_argument('--device',default='cpu');p.add_argument('--confidence',type=float,default=.25)
    args=p.parse_args()
    if not 1 <= args.fps <= 30 or not .05 <= args.confidence <= .9:
        p.error('fps应为1–30，confidence应为0.05–0.9')
    result=analyze(args.video,args.weights,args.fps,args.imgsz,args.device,args.confidence,
                   lambda n,k: print(f'progress={n:.0%} frames={k}',flush=True) if k%30==0 else None)
    out=Path(args.output);out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print(json.dumps(dict(output=str(out),frames=len(result['frames']),seconds=result['elapsedSeconds'])))
