const path = require('path');
const REPO = path.resolve(__dirname, '../..');

(async () => {
  const admin = require(path.join(REPO, 'functions/node_modules/firebase-admin'));
  const projectId = 'cleanza-d4662';
  if (!admin.apps.length) {
    admin.initializeApp({ projectId, credential: admin.credential.applicationDefault() });
  }
  const emails = [
    'release.provider.standard@cleanza.com.tr',
    'customer.test@cleanza.com.tr',
    'provider.test@cleanza.com.tr',
  ];
  for (const email of emails) {
    try {
      const u = await admin.auth().getUserByEmail(email);
      console.log(email, 'OK', u.uid);
    } catch (e) {
      console.log(email, 'ERR', e.code || e.message?.slice(0, 80));
    }
  }
})();
