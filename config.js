// Firebase web app settings (Firebase console > Project settings > Your apps > Web app).
// These values are not secret: access is controlled by Firestore security rules (see README).
export const firebaseConfig = {
  apiKey: 'AIzaSyBzCly19UznRjVcoQ8Dpaf1Cc09IPk1GK4',
  authDomain: 'snagwise.firebaseapp.com',
  projectId: 'snagwise',
  storageBucket: 'snagwise.firebasestorage.app',
  messagingSenderId: '237180193744',
  appId: '1:237180193744:web:71d08ea016866bb6b4c7d5'
};

// All household data lives under households/<HOUSEHOLD> in Firestore.
export const HOUSEHOLD = 'rumah';

// Google OAuth web client ID, used to copy receipts to Google Drive. Leave empty to turn that off.
export const googleClientId = '237180193744-ndj2ptnnvstr1gg5ncp6t9p0f0litdsm.apps.googleusercontent.com';

// Web Push certificate key pair (Firebase console > Project settings > Cloud Messaging > Web Push certificates).
// Leave empty to turn off pushes when the app is closed.
export const vapidKey = 'BGRFvLNENvmJk1joLs_4FQiyO5vAFo5TgohgTKGWFu--RMXJD0YeazHwlikOPzpwpzVfRRerf7V2Hym-ghc87qs';
