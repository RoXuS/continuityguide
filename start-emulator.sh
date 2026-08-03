#!/bin/bash
set -e

# Firebase Emulator Suite — start all services locally
# Usage: ./start-emulator.sh

PROJECT_ID="continuity-guide"
export FIREBASE_PROJECT_ID="$PROJECT_ID"

echo "🔥 Starting Firebase Emulator Suite..."
echo "   Project: $PROJECT_ID"
echo "   Firestore: http://localhost:8080"
echo "   Auth:      http://localhost:9099"
echo "   Hub:       http://localhost:4000"
echo

# Ensure emulators package is available
npx --yes firebase-emulator-cover

# Start the emulator
npx firebase-tools emulators:start --project "$PROJECT_ID" --import ./emulator-data --export-on-exit
