@echo off
echo Restarting DecentralChat Server...
echo.

REM Kill existing Node.js processes
echo Stopping existing server processes...
taskkill /f /im node.exe 2>nul
taskkill /f /im tsx.exe 2>nul

REM Wait a moment
timeout /t 2 /nobreak >nul

REM Kill processes on specific ports
echo Freeing up ports...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :4001') do taskkill /f /pid %%a 2>nul
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5000') do taskkill /f /pid %%a 2>nul

echo.
echo Checking port status...
netstat -ano | findstr :4001

echo.
echo Starting fresh server...
call npm run dev

pause