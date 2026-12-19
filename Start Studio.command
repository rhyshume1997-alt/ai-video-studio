#!/bin/bash
cd "$(dirname "$0")"
if [ ! -d "node_modules" ]; then
  echo "Installing Remotion dependencies (first run only)..."
  npm install || { echo "Please install Node.js 20+ (brew install node)"; read -p "Press Enter..."; exit 1; }
fi
echo "Starting AI Video Studio..."
python3 app.py || { echo "Please install Python 3.10+ and ffmpeg (brew install python ffmpeg)"; read -p "Press Enter..."; exit 1; }
