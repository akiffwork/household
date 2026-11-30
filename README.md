# Rumah Household

Our family's shared home app: chores with turns and points, monthly budget, commitments and bill reminders, savings goals, family calendar, weekly meals menu, grocery list, and a tax-receipt folder sorted by LHDN relief.

- Hosted on GitHub Pages. Installable on phones and works offline.
- Data is stored in Firebase Firestore and syncs between phones. Sign-in is with Google, and only the accounts listed in the security rules can get in.
- Receipt photos are shrunk on the phone and stored in Firestore. Use "Save or share" on a receipt to put a copy in Google Drive.
- Try it without Firebase by adding `?demo` to the address. Demo data stays in that browser.

## Setup

1. **Firebase** (console.firebase.google.com)
   - Authentication › Sign-in method › Google › Enable.
   - Authentication › Settings › Authorized domains › add `<your-github-name>.github.io`.
   - Firestore Database › Create database (asia-southeast1 is closest to Malaysia).
   - Firestore › Rules › paste `firestore.rules` with your two emails filled in › Publish.
   - Project settings › Your apps › Web app › copy its config into `config.js`.
2. **GitHub Pages**: repository Settings › Pages › Deploy from a branch › `main`, folder `/ (root)`.

After changing any app file, bump `V` in `sw.js` so phones pick up the new version.
