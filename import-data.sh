#!/bin/bash
# Import scraped data to Firebase Emulator
# Usage: ./import-data.sh
#
# Step 1: Scrape the live site (root index.js uses correct AoK parser)
# Step 2: Upload to Firestore (with cleanup for idempotency)

set -e

PROJECT_ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "📦 Scraping live site..."
cd "$PROJECT_ROOT"
node index.js

echo ""
echo "📤 Uploading to Firestore Emulator (with cleanup)..."
cd "$PROJECT_ROOT/importer"
FIRESTORE_EMULATOR_HOST=localhost:8080 node -e "
const db = JSON.parse(require('fs').readFileSync('$PROJECT_ROOT/continuity-database.json', 'utf-8'));
const { uploadToFirestore } = require('./upload');
uploadToFirestore(db);
"
