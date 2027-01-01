@echo off
setlocal
cd /d "%~dp0\.."
where node >nul 2>nul || (echo Node.js is required. & pause & exit /b 1)
if not exist "goal\node_modules\@future-agi\omega-core\dist\index.js" (
  echo Installing pinned dependencies for the test.
  call npm --prefix goal ci --ignore-scripts --no-audit --no-fund
  if errorlevel 1 (pause & exit /b 1)
)
echo Use only a free-tier Gemini key. Maximum two model requests, no retries or billing setup. The synthetic proposal will not execute automatically.
powershell.exe -NoProfile -Command "$k=Read-Host 'Paste your Gemini API key (masked)' -AsSecureString; $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($k);try{$env:DEXREWIND_GEMINI_KEY=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr); node extras/gemini-judge.mjs propose; exit $LASTEXITCODE}finally{Remove-Item Env:DEXREWIND_GEMINI_KEY -ErrorAction SilentlyContinue;[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}"
if errorlevel 1 (echo Test proposal failed; no generated code was run. & pause & exit /b 1)
echo Review the generated REVIEW.json and independent checker before any execution. Send REVIEW.json to Dexcon for review. Do not send your key.
pause
