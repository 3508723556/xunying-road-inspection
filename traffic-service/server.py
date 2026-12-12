"""Loopback companion, one inference job at a time; hosted deployment can use YOLO_SERVICE_TOKEN."""
import os
import secrets
import shutil
import tempfile
import threading
import time
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from fastapi import FastAPI, UploadFile, HTTPException, Header, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from analyze import analyze, ROOT

app=FastAPI(title='巡鹰 YOLO 车辆分析')
app.add_middleware(CORSMiddleware,allow_origins=[
    'http://127.0.0.1:5174','http://localhost:5174',
    'https://xunying-road-inspection.iridescentbagel64.chatgpt.site'],
    allow_methods=['GET','POST'],allow_headers=['Content-Type','Authorization'],max_age=600)
jobs={};lock=threading.Lock();pool=ThreadPoolExecutor(max_workers=1)
token=os.environ.get('YOLO_SERVICE_TOKEN','')

def auth(request:Request,authorization: str=Header(default='')):
    origin=request.headers.get('origin')
    if origin and origin not in ('http://127.0.0.1:5174','http://localhost:5174','https://xunying-road-inspection.iridescentbagel64.chatgpt.site'):
        raise HTTPException(403,'不支持此网页来源')
    if token and not secrets.compare_digest(authorization,'Bearer '+token):
        raise HTTPException(401,'认证失败')

@app.get('/health')
def health():
    return {'status':'ok','model':Path(os.environ.get('YOLO_WEIGHTS','visdrone-yolov8s.pt')).name,'tracker':'ByteTrack','device':os.environ.get('YOLO_DEVICE','cpu')}

def run_job(job_id,path):
    def progress(n,k):
        with lock: jobs[job_id].update(progress=n,frames=k)
    try:
        result=analyze(path,os.environ.get('YOLO_WEIGHTS',str(ROOT/'work/models/visdrone-yolov8s.pt')),
                       fps=8,imgsz=1280,device=os.environ.get('YOLO_DEVICE','cpu'),progress=progress)
        with lock: jobs[job_id].update(status='done',progress=1,result=result)
    except Exception as e:
        with lock: jobs[job_id].update(status='error',error=str(e)[:300])
    finally:
        shutil.rmtree(Path(path).parent,ignore_errors=True)

@app.post('/jobs',dependencies=[Depends(auth)])
async def create_job(file:UploadFile):
    with lock:
        if any(x['status']=='running' for x in jobs.values()):
            raise HTTPException(429,'已有分析任务，请稍后重试。')
        now=time.time()
        for k in list(jobs):
            if now-jobs[k]['created']>1800: del jobs[k]
        if len(jobs)>=6: jobs.pop(next(iter(jobs)))
        job_id=secrets.token_hex(16)
        jobs[job_id]=dict(status='running',progress=0,frames=0,created=now)
    directory=Path(tempfile.mkdtemp(prefix='xunying-'))
    path=directory/'video.mp4';total=0
    try:
        with path.open('wb') as output:
            while chunk:=await file.read(1024*1024):
                total+=len(chunk)
                if total>50*1024*1024: raise HTTPException(413,'视频超过50MB。')
                output.write(chunk)
        if total==0: raise HTTPException(400,'视频为空。')
    except Exception:
        with lock: jobs.pop(job_id,None)
        shutil.rmtree(directory,ignore_errors=True)
        raise
    finally: await file.close()
    pool.submit(run_job,job_id,path)
    return {'id':job_id}

@app.get('/jobs/{job_id}',dependencies=[Depends(auth)])
def status(job_id:str):
    with lock:
        job=jobs.get(job_id)
        if not job: raise HTTPException(404,'任务不存在或已过期。')
        return {k:v for k,v in job.items() if k not in ('result','created')}

@app.get('/jobs/{job_id}/result',dependencies=[Depends(auth)])
def result(job_id:str):
    with lock:
        job=jobs.get(job_id)
        if not job: raise HTTPException(404,'任务不存在或已过期。')
        if job['status']!='done': raise HTTPException(409,'任务尚未成功完成。')
        return job['result']
