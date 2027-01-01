@echo off
setlocal
cd /d "%~dp0"
echo DexRewind judge demo: captured Gemini proposal, actual Omega replay.
echo No AI credentials, uploads, billing setup or repository changes.
where node >nul 2>nul || (echo Node.js 24+ is required. & pause & exit /b 1)
where npm >nul 2>nul || (echo npm is required. & pause & exit /b 1)
if not exist "goal\node_modules\@future-agi\omega-core\dist\index.js" (
  echo Installing pinned dependencies. Internet access may be needed for this one-time step.
  call npm --prefix goal ci --ignore-scripts --no-audit --no-fund
  if errorlevel 1 (echo Install failed. Demo was not run. & pause & exit /b 1)
)
call npm run judge:demo
set "result=%errorlevel%"
echo Demo exit code: %result%
pause
exit /b %result%
