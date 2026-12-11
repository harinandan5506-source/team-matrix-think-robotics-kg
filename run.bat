@echo off
REM Think Robotics Customer Knowledge Graph - one-command launcher (Windows)
setlocal
cd /d "%~dp0"
if "%PORT%"=="" set PORT=8000

if not exist .venv (
  echo Creating virtual environment .venv
  py -3 -m venv .venv 2>nul || python -m venv .venv
)
call .venv\Scripts\activate.bat
echo Installing Python dependencies
python -m pip install --quiet --upgrade pip
python -m pip install --quiet -r requirements.txt

if not exist frontend\dist\index.html (
  where npm >nul 2>nul
  if %ERRORLEVEL%==0 (
    echo Building frontend
    pushd frontend
    call npm install --no-audit --no-fund
    call npm run build
    popd
  ) else (
    echo frontend\dist is missing and npm is not installed - API will run, UI will not.
  )
)

echo Think Robotics KG running at http://127.0.0.1:%PORT%
python -m uvicorn backend.main:app --host 127.0.0.1 --port %PORT%
endlocal
