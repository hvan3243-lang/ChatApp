@echo off
echo Monitoring DecentralChat Application...
echo URL: https://chatappblockchain-production.up.railway.app
echo.

:loop
echo [%date% %time%] Testing connection...

REM Test main page
curl -s -o nul -w "Main page: %%{http_code} (%%{time_total}s)\n" https://chatappblockchain-production.up.railway.app

REM Test API health
curl -s -o nul -w "API health: %%{http_code} (%%{time_total}s)\n" https://chatappblockchain-production.up.railway.app/api/test

echo.
timeout /t 30 /nobreak >nul
goto loop