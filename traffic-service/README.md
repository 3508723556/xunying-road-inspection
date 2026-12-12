# 巡鹰车辆分析服务

使用现成车辆预训练模型，不重新训练。网页保留Qwen图像初筛；本服务负责连续检测和ByteTrack跟踪。

## 本机启动

1. 在项目根目录执行 `powershell -ExecutionPolicy Bypass -File traffic-service/setup.ps1`，或已有独立环境时跳过安装。
2. 双击根目录的 `启动YOLO服务.cmd`。默认仅监听127.0.0.1:8788，CPU推理。
3. 网页导入视频后会自动分析，无需再点击本机分析按钮。浏览器若限制访问本机服务，可使用以下命令生成JSON，再在网页导入。

```powershell
./work/yolo-venv/Scripts/python.exe traffic-service/analyze.py ./your-video.mp4 --weights ./work/models/visdrone-yolov8s.pt --output ./outputs/traffic.json --fps 8 --imgsz 1280
```

视频限定60秒、50MB。JSON保留视频SHA-256，网页拒绝把其他视频的框绑定到当前素材。JSON只包含检测数据，不嵌入视频。检测框按视频时间同步播放，不是无人机直播。默认示例结果为实际离线推理，载入示例不重新调用YOLO。

## 模型来源

- 航拍模型：[dronefreak/visdrone-yolov8s](https://huggingface.co/dronefreak/visdrone-yolov8s)，版本077f878，作者标注AGPL-3.0；并非团队自行训练。模型卡提供的基准指标不作为本站视频的识别准确率。
- 权重SHA-256：`29dae68ac5028cedac1f396333ac89cd9c74232691155243d70d9a1c16cdb24e`。
- 软件：[Ultralytics](https://github.com/ultralytics/ultralytics)，AGPL-3.0。复用时保留相应许可与来源，分发/提供服务时遵循相关条款。
- 通用基线：用户提供的COCO `2/2/yolov8n.pt`，SHA-256 `31e20dde3def09e2cf938c7be6fe23d9150bbbe503982af13345706515f2ef95`。已实测本航拍素材漏检较多，因此改用航拍预训练权重。
- 没有使用检测无人机的DUT-Anti-UAV `best.pt`。

## 统计口径

框中心为归一化坐标。区域、计数线在网页设置；同一ID每条线每方向只计一次。连续低位移只生成候选，正常信号等待也可能触发。停车排除区不产生停留候选。忽略区不参与统计。ID切换可能导致重复/漏计。

十字路口、环岛和立交桥共用引擎，按场景提示手工划区。当前只有十字路口素材完成实际推理，环岛和立交桥尚无实测。

## 线上接入

当前Sites Worker不运行PyTorch。若需要分析任意上传视频，部署本服务到可达的HTTPS服务器，并在网站后端配置 `YOLO_SERVICE_URL`（仅服务根地址，不含/jobs）和可选 `YOLO_SERVICE_TOKEN`。服务端设置同名token，网站通过同源代理转发，密钥不会发到浏览器。外网部署须设置token；默认启动器仅绑定本机。

没有配置线上推理服务器时，线上网页可以播放现有实际分析、设置区域、生成统计和报告；新视频使用本机服务或导入JSON。线上不能自行访问开发者电脑上的127.0.0.1。

依赖使用Python 3.12、PyTorch 2.6 CPU版验证。若改用GPU，需另行安装与驱动兼容的CUDA版PyTorch并设置 `YOLO_DEVICE=0`；本次不修改系统驱动。
