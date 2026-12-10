#!/usr/bin/env bash
set -e
echo "=== Healthy Hands — Local Installer (macOS / Linux) ==="
if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js 20.19 or newer is required. Install from https://nodejs.org/"
  exit 1
fi
echo "1/3 Installing dependencies..."
npm install
echo "2/3 Running Vitest unit tests..."
npm run test
echo "3/3 Starting local development server..."
npm run dev
