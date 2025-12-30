#!/bin/bash

# Deploy script for DecentralChat
set -e

echo "🚀 Starting deployment process..."

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo "❌ Error: package.json not found. Please run this script from the project root."
    exit 1
fi

# Install dependencies
echo "📦 Installing dependencies..."
npm ci

# Run type checking
echo "🔍 Running type checks..."
npm run check

# Build the application
echo "🏗️ Building application..."
npm run build

# Check if build was successful
if [ ! -f "dist/index.js" ]; then
    echo "❌ Error: Build failed. dist/index.js not found."
    exit 1
fi

echo "✅ Build completed successfully!"

# Deploy based on platform
if [ "$1" = "vercel" ]; then
    echo "🚀 Deploying to Vercel..."
    npx vercel --prod
elif [ "$1" = "railway" ]; then
    echo "🚀 Deploying to Railway..."
    npx railway deploy
elif [ "$1" = "render" ]; then
    echo "🚀 Deploying to Render..."
    echo "Please push to your connected Git repository"
elif [ "$1" = "docker" ]; then
    echo "🐳 Building Docker image..."
    docker build -t decentralchat .
    echo "✅ Docker image built successfully!"
    echo "Run: docker run -p 5000:5000 decentralchat"
else
    echo "✅ Build ready for deployment!"
    echo "Usage: ./scripts/deploy.sh [vercel|railway|render|docker]"
fi

echo "🎉 Deployment process completed!"