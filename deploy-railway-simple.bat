@echo off
echo 🚂 RAILWAY DEPLOYMENT SCRIPT
echo ============================

echo.
echo ✅ Step 1: Check Railway CLI
railway --version
if %errorlevel% neq 0 (
    echo ❌ Railway CLI not found. Installing...
    npm install -g @railway/cli
)

echo.
echo ✅ Step 2: Check login status
railway whoami
if %errorlevel% neq 0 (
    echo ❌ Not logged in to Railway
    echo Please run: railway login
    echo Then run this script again
    pause
    exit /b 1
)

echo.
echo ✅ Step 3: Build project
npm run build
if %errorlevel% neq 0 (
    echo ❌ Build failed
    pause
    exit /b 1
)

echo.
echo ✅ Step 4: Deploy to Railway
railway up --detach

echo.
echo ✅ Step 5: Set environment variables
railway variables set NODE_ENV=production
railway variables set SESSION_SECRET=decentralchat-super-secret-key-change-this
railway variables set MAX_FILE_SIZE=50mb

echo.
echo 🎉 Deployment completed!
echo Run 'railway open' to view your app
echo Run 'railway logs' to view logs
pause