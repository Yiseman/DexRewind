@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 24 is required. & pause & exit /b 1)
where git >nul 2>nul || (echo Git is required. & pause & exit /b 1)
node -e "if(Math.sign(Number(process.versions.node.split('.')[0])-24)===-1) process.exit(1)" || (echo Node.js 24 or newer is required. & pause & exit /b 1)
if not exist "goal\node_modules\@future-agi\omega-core\dist\index.js" (
 echo First launch: installing the pinned dependencies. This requires internet access.
 call npm --prefix goal ci --ignore-scripts --no-audit --no-fund
 if errorlevel 1 (echo Dependency installation failed. No hook configuration was changed. & pause & exit /b 1)
)
set "PORT=8765"
echo DexRewind will open at http://127.0.0.1:8765 . Close this console to stop it.
start "" /b powershell.exe -NoProfile -Command "$endpoint='http://127.0.0.1:8765'; for($i=0;$i -lt 30;$i++){try{$r=Invoke-WebRequest -UseBasicParsing -Uri $endpoint -TimeoutSec 1;if($r.StatusCode -eq 200 -and $r.Content -match 'DexRewind'){Start-Process $endpoint;break}}catch{};Start-Sleep -Seconds 1}"
node app/dashboard.mjs
if errorlevel 1 pause
