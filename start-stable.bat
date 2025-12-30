@echo off
echo Starting DecentralChat Stable Server...
echo.

REM Kill existing processes
echo Cleaning up existing processes...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :4001') do taskkill /f /pid %%a 2>nul
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5000') do taskkill /f /pid %%a 2>nul

echo.
echo Building application...
call npm run build

echo.
echo Starting server on port 4001...
set PORT=4001
node start-simple.js

pause