#!/bin/bash
# Import scraped data to Firebase Emulator
# Usage: ./import-data.sh

set -e

PROJECT_ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "📤 Importing data to Firestore Emulator..."
cd "$PROJECT_ROOT/importer"
FIRESTORE_EMULATOR_HOST=localhost:8080 node index.js
