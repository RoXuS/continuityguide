#!/bin/bash
# Import scraped data to Firebase PRODUCTION
# Usage: ./import-prod.sh [service-account-key.json]
#
# The service account key can be:
#   1. Passed as argument:    ./import-prod.sh ~/Downloads/serviceAccountKey.json
#   2. Set via env var:       FIREBASE_SERVICE_ACCOUNT_KEY=... ./import-prod.sh
#   3. Set via env var:       FIREBASE_CREDENTIAL_PATH=... ./import-prod.sh
#   4. Or download from: Firebase Console > Project Settings > Service Accounts > Generate new private key

set -e

PROJECT_ROOT="$(cd "$(dirname "$0")" && pwd)"

# Resolve service account key
SERVICE_ACCOUNT_KEY=""

if [ -n "$1" ]; then
  SERVICE_ACCOUNT_KEY="$1"
elif [ -n "$FIREBASE_SERVICE_ACCOUNT_KEY" ]; then
  SERVICE_ACCOUNT_KEY="$FIREBASE_SERVICE_ACCOUNT_KEY"
elif [ -n "$FIREBASE_CREDENTIAL_PATH" ]; then
  SERVICE_ACCOUNT_KEY="$FIREBASE_CREDENTIAL_PATH"
fi

# Check if key file exists
if [ -z "$SERVICE_ACCOUNT_KEY" ] || [ ! -f "$SERVICE_ACCOUNT_KEY" ]; then
  echo "❌ No service account key found."
  echo ""
  echo "Get your key from Firebase Console:"
  echo "  1. Go to https://console.firebase.google.com/project/continuityguide-d2741/settings/serviceaccounts/adminsdk"
  echo "  2. Click \"Generate new private key\""
  echo "  3. Save the JSON file (e.g. ~/Downloads/serviceAccountKey.json)"
  echo "  4. Run: ./import-prod.sh ~/Downloads/serviceAccountKey.json"
  exit 1
fi

echo "🔑 Service account key: $SERVICE_ACCOUNT_KEY"
echo "🚀 Target: PRODUCTION (continuityguide-d2741)"
echo ""

# Step 1: Scrape live site
echo "📦 Scraping live site..."
cd "$PROJECT_ROOT"
node index.js

echo ""

# Step 2: Upload to production Firestore
echo "📤 Uploading to PRODUCTION Firestore..."
cd "$PROJECT_ROOT/importer"
FIREBASE_CREDENTIAL_PATH="$SERVICE_ACCOUNT_KEY" node index.js

echo ""
echo "✅ Production import complete!"
