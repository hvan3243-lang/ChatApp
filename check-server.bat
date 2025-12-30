@echo off
echo Checking DecentralChat Server Status...
echo.

echo Port 4001 status:
netstat -ano | findstr :4001
echo.

echo Port 5000 status:
netstat -ano | findstr :5000
echo.

echo Testing server connection...
curl -s http://localhost:4001 >nul 2>&1
if %errorlevel% == 0 (
    echo ✓ Server is responding on port 4001
) else (
    echo ✗ Server is not responding on port 4001
)

curl -s http://localhost:5000 >nul 2>&1
if %errorlevel% == 0 (
    echo ✓ Server is responding on port 5000
) else (
    echo ✗ Server is not responding on port 5000
)

echo.
echo Node.js processes:
tasklist | findstr node.exe
tasklist | findstr tsx.exe

pause