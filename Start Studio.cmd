@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 20+ is not installed. Run: winget install OpenJS.NodeJS.LTS
  pause
  exit /b 1
)
where ffmpeg >nul 2>&1
if errorlevel 1 (
  echo ffmpeg is not installed. Run: winget install Gyan.FFmpeg
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installing Remotion dependencies (first run only, ~1 minute)...
  call npm install
  if errorlevel 1 (
    echo Failed to install Node dependencies.
    pause
    exit /b 1
  )
)
echo Starting AI Video Studio...
where py >nul 2>&1
if not errorlevel 1 (
  py -3 app.py
  goto :done
)
python app.py
:done
if errorlevel 1 (
  echo Make sure Python 3.10+ is installed: winget install Python.Python.3.12
  pause
)
