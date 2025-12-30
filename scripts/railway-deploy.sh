#!/bin/bash

# Railway deployment script for DecentralChat
set -e

echo "🚂 Starting Railway deployment..."

# Check if Railway CLI is installed
if ! command -v railway &> /dev/null; then
    echo "📦 Installing Railway CLI..."
    npm install -g @railway/cli
fi

# Check if we're logged in
if ! railway whoami &> /dev/null; then
    echo "🔐 Please login to Railway..."
    railway login
fi

# Build the project
echo "🏗️ Building project..."
npm run build

# Check if build was successful
if [ ! -f "dist/index.js" ]; then
    echo "❌ Build failed! dist/index.js not found."
    exit 1
fi

echo "✅ Build successful!"

# Deploy to Railway
echo "🚀 Deploying to Railway..."
railway deploy

echo "🎉 Deployment completed!"
echo "📱 Your app will be available at your Railway domain"
echo "🔗 Check deployment status: railway status"