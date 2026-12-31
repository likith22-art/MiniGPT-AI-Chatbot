@echo off
title MiniGPT Launcher
echo ==================================================
echo   Starting MiniGPT - Chat * Learn * Create
echo ==================================================
echo.

if not exist "backend\.env" (
  echo [!] Note: backend\.env was not found yet.
  echo     Copy backend\.env.example to backend\.env and add your GEMINI_API_KEY.
  echo.
)

start "MiniGPT Backend (FastAPI)" cmd /k "cd /d "%~dp0" && python -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000"
start "MiniGPT Frontend (Vite)" cmd /k "cd /d "%~dp0frontend" && npm.cmd run dev"

echo MiniGPT is starting!
echo   Frontend: http://localhost:5173
echo   Backend:  http://127.0.0.1:8000
echo   API Docs: http://127.0.0.1:8000/docs
echo.
pause
