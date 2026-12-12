"""Create original schematic media for workflow demonstrations, never a real UAV claim."""
from pathlib import Path
import sys, subprocess, math
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "work" / "media-tools"))
import imageio_ffmpeg
root = Path(__file__).resolve().parents[1]
out = root / "public" / "demo"
out.mkdir(parents=True, exist_ok=True)
try:
    font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 17)
    small = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 13)
except OSError:
    font = small = ImageFont.load_default()
def frame(t):
    im = Image.new("RGB", (960,540), "#d6dfd9")
    d = ImageDraw.Draw(im)
    for x,y,w,h in [(22,27,170,116),(220,31,140,110),(395,28,142,112),(570,32,160,110),(769,24,168,118),(20,420,155,100),(215,420,150,100),(404,420,156,100),(600,420,144,100),(785,420,150,100)]:
        d.rounded_rectangle((x+7,y+8,x+w+7,y+h+8), radius=5, fill="#a4b5b1")
        d.rounded_rectangle((x,y,x+w,y+h), radius=5, fill="#f0ede5", outline="#c0ccc7", width=2)
        for k in range(3):
            d.line((x+15,y+22+k*27,x+w-15,y+22+k*27), fill="#d7dbd6", width=2)
    d.rectangle((0,170,960,401),fill="#b9c6c0")
    d.rectangle((0,185,960,389),fill="#43515b")
    d.rectangle((0,280,960,293), fill="#c0b879")
    d.line((0,285,960,285),fill="#ded293",width=2)
    for x in range(0,960,45):
        for y in (232,341):
            d.line((x,y,x+23,y),fill="#dce3de",width=2)
    for x in range(112,171,12):
        d.rectangle((x,190,x+6,274),fill="#d5dfdc")
        d.rectangle((x,299,x+6,384),fill="#d5dfdc")
    for x in range(40,950,62):
        for y in (159,407):
            d.ellipse((x-10,y-10,x+10,y+10),fill="#8aaa94")
            d.ellipse((x-5,y-8,x+8,y+5),fill="#a8c4a9")
    def car(x,y,c,bus=False):
        w=60 if bus else 37
        d.rounded_rectangle((x+2,y+3,x+w+2,y+22),radius=4,fill="#34454f")
        d.rounded_rectangle((x,y,x+w,y+19),radius=4,fill=c)
        d.rectangle((x+8,y+3,x+w-9,y+7),fill="#526d80")
        d.rectangle((x+8,y+12,x+w-9,y+16),fill="#526d80")
    for lane,y,speed,offset in [(0,202,-17,42),(1,247,-22,13),(2,305,15,20),(3,354,20,63)]:
        for k in range(5):
            x=(offset+k*216+t*speed)%1100-90
            if lane==2 and t>=12 and 420<x<690: continue
            car(x,y,["#e9e8df","#b6d4d6","#f1f4ec","#9baec3"][k%4],lane==1 and k==2)
    if t>=12:
        d.rounded_rectangle((614,300,667,324),radius=3,fill="#eea451")
        for x in (608,635,662,689):
            d.polygon([(x,330),(x+5,317),(x+10,330)],fill="#f9b150")
        if t>=18:
            for k in range(4):
                car(548-k*62,306,["#e8e5dc","#b7d7dc","#d2d8e5","#ecdbb9"][k])
    d.rounded_rectangle((20,18,343,55),radius=7,fill="#132e43")
    d.text((32,25),"合成流程示例 · 非真实无人机航拍",font=font,fill="#edf7fa")
    d.rounded_rectangle((759,18,940,54),radius=7,fill="#132e43")
    d.text((774,26),"DEMO  /  "+str(int(t)).zfill(2)+"s",font=font,fill="#d2e4ed")
    d.rounded_rectangle((20,483,318,524),radius=7,fill="#132e43")
    d.text((32,494),"ROAD-01   原创示意素材 · 仅验证流程",font=small,fill="#d7e6ed")
    return im
exe=imageio_ffmpeg.get_ffmpeg_exe()
cmd=[exe,"-y","-loglevel","error","-f","rawvideo","-vcodec","rawvideo","-s","960x540","-pix_fmt","rgb24","-r","8","-i","-","-an","-c:v","libx264","-preset","veryfast","-crf","24","-pix_fmt","yuv420p","-movflags","+faststart",str(out/"traffic-demo.mp4")]
p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
for n in range(240): p.stdin.write(frame(n/8).tobytes())
p.stdin.close()
if p.wait()!=0: raise RuntimeError("Demo encoding failed")
for i,t in enumerate([2.5,7.5,12.5,17.5,22.5,27.5]):
    frame(t).save(out/("frame-"+str(i+1)+".jpg"),quality=90)
frame(22.5).save(out/"poster.jpg",quality=90)
print("Generated original 30-second schematic demo and 6 matching frames.")
