@echo off
echo Deploying DecentralChat to Railway...
echo.

echo Building application...
call npm run build

echo.
echo Deploying to Railway...
railway up

echo.
echo Deployment complete!
echo Your app is available at: https://chatappblockchain-production.up.railway.app
echo.

echo Opening app in browser...
railway open

pause