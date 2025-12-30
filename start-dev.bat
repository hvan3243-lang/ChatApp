@echo off
echo Starting DecentralChat Development Server...
echo.

REM Kill any existing processes on port 4001 and 5000
echo Killing existing processes...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :4001') do taskkill /f /pid %%a 2>nul
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5000') do taskkill /f /pid %%a 2>nul

echo.
echo Installing dependencies...
call npm install

echo.
echo Setting environment variables...
set NODE_ENV=development
set PORT=4001

echo.
echo Starting development server on port 4001...
call npm run dev

pause