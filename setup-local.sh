#!/bin/bash
# Local development setup with Firebase Emulator
# Usage: ./setup-local.sh

set -e

PROJECT_ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "🔧 Setting up local development with Firebase Emulator..."
echo

# 1. Install root dependencies
echo "📦 Installing root dependencies..."
cd "$PROJECT_ROOT"
npm install

# 2. Install importer dependencies
echo "📦 Installing importer dependencies..."
cd "$PROJECT_ROOT/importer"
npm install

# 3. Install frontend dependencies
echo "📦 Installing frontend dependencies..."
cd "$PROJECT_ROOT/frontend"
npm install

# 4. Create .env.local if not exists
if [ ! -f "$PROJECT_ROOT/frontend/.env.local" ]; then
    echo "📝 Creating .env.local..."
    cp "$PROJECT_ROOT/frontend/.env.example" "$PROJECT_ROOT/frontend/.env.local"
fi

echo
echo "✅ Setup complete!"
echo
echo "📋 Quick start:"
echo "   1. Start emulator:  cd $PROJECT_ROOT && npm run emulator:start"
echo "   2. Import data:     cd $PROJECT_ROOT && npm run emulator:import"
echo "   3. Start frontend:  cd $PROJECT_ROOT && npm run dev"
echo
echo "   Or use convenience scripts:"
echo "     ./start-emulator.sh   # Start emulator in background"
echo "     ./import-data.sh      # Import to emulator (after starting)"
echo
