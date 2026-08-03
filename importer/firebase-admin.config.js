const admin = require('firebase-admin');

/**
 * Initialize Firebase Admin SDK.
 * Connects to the Firebase Emulator when FIRESTORE_EMULATOR_HOST is set.
 * For emulator mode, no credential is needed — any cert works.
 */
function getAdmin() {
  if (admin.apps.length === 0) {
    const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_EMULATOR_HUB;
    const projectId = process.env.FIREBASE_PROJECT_ID || 'continuity-guide';

    if (emulatorHost) {
      // Emulator mode: no credential required, just set the project ID
      app = admin.initializeApp({
        projectId,
      });
    } else {
      // Production mode
      const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
      if (serviceAccount) {
        app = admin.initializeApp({
          credential: admin.credential.cert(JSON.parse(serviceAccount)),
        });
      } else {
        const credPath = process.env.FIREBASE_CREDENTIAL_PATH;
        if (credPath) {
          app = admin.initializeApp({
            credential: admin.credential.cert(credPath),
          });
        } else {
          app = admin.initializeApp();
        }
      }
    }
  }
  return admin;
}

module.exports = { getAdmin };
