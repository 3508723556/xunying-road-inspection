$ErrorActionPreference='Stop'
$projectRoot=Split-Path $PSScriptRoot -Parent
Set-Location -LiteralPath $projectRoot
$venvPython=Join-Path $projectRoot 'work/yolo-venv/Scripts/python.exe'
if(!(Test-Path -LiteralPath $venvPython)){
  $bundledPython=Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'
  if(Test-Path -LiteralPath $bundledPython){ & $bundledPython -m venv work/yolo-venv }
  else { python -m venv work/yolo-venv }
  if($LASTEXITCODE){throw 'Please install Python 3.12 and retry.'}
}
& $venvPython -m pip install torch==2.6.0 torchvision==0.21.0 --index-url https://download.pytorch.org/whl/cpu
if($LASTEXITCODE){throw 'PyTorch install failed.'}
& $venvPython -m pip install -r traffic-service/requirements.txt
if($LASTEXITCODE){throw 'YOLO dependencies install failed.'}
New-Item -ItemType Directory -Force -Path 'work/models' | Out-Null
$weights=Join-Path $projectRoot 'work/models/visdrone-yolov8s.pt'
$expectedHash='29dae68ac5028cedac1f396333ac89cd9c74232691155243d70d9a1c16cdb24e'
if(!(Test-Path -LiteralPath $weights)){
  Invoke-WebRequest -Uri 'https://huggingface.co/dronefreak/visdrone-yolov8s/resolve/077f878/best.pt' -OutFile $weights
}
if((Get-FileHash -LiteralPath $weights -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expectedHash){throw 'Model checksum mismatch.'}
Write-Host 'Setup complete. Run the YOLO service launcher.'
