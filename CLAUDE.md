# Rumah household app

Akeep's family PWA, shared with his spouse: chores and points, money, bills, goals, calendar, meals, groceries, notes, tax receipts, diet challenge, kids mode. Plain JS, no build step. Hosted on GitHub Pages from `main` (root); data in Firebase Firestore (project `snagwise`); push sender in `functions/`.

## Files

- `index.html` loads `app.js` as one ES module and registers `sw.js`.
- `app.js` (about 430 KB, 2,500+ long lines) holds the whole app. **Never read it whole.** Find what you need with `grep -nE '^(async )?function NAME\b|^(const|let) NAME\b' app.js`, then read only that range with an offset and limit.
- `style.css`, `avatars.js`, `config.js` (Firebase config, household emails), `manifest.webmanifest`, `icons/`.
- `sw.js` caches the app shell. After changing any app file, bump `V` in `sw.js` (for example `rumah-v91` to `rumah-v92`) so phones get the new version.
- `lib/jspdf.umd.min.js` is a vendored, minified library. Don't read or edit it.
- `functions/index.js` sends grouped push notifications (region asia-southeast1).
- `firestore.rules` limits access to the household's accounts.
- `android/` is the Android wrapper; its build folders are ignored.

## Where things are in app.js

Search by these names; line numbers move.

| Area | Functions to grep for |
| --- | --- |
| State, helpers, saving | `S`, `ui`, `today`, `saveItem`, `guard`, `histAdd`, `toast`, `openSheet`, `closeSheet`, `field` |
| Chores, points, rewards | `choreForm`, `completeChore`, `choreRow`, `vChores`, `vChoreList`, `vDone`, `vRewards`, `ptsBook`, `rewardForm` |
| Money, budget, bills | `spendForm`, `billForm`, `billRow`, `moneyParts`, `moneyHeader`, `vMoney`, `myMonth`, `startPay`, `balanceForm` |
| Goals, savings, pockets | `goalForm`, `depositForm`, `tabungBar`, `vPockets`, `giveForm`, `repayForm` |
| Nafkah and zakat | `nafRow`, `announceNafkah`, `zakatCalc`, `saveZakat`, `zakatHouseCard` |
| Statements and PDF | `stmtForm`, `stDraw`, `stCsv`, `stPdf` |
| Tax receipts | `RELIEF`, `taxBlock`, `receiptForm`, `taxMatches`, `taxCsv`, `vTax` |
| Files and Google Drive | `putFile`, `getFileUrl`, `loadGoogle`, `driveUpload`, `kd*` (photo storage in Google Drive, with an upload queue on the phone) |
| Groceries | `groceryForm`, `aisleFor`, `boughtForm`, `vGroceries` |
| Calendar and events | `occurs`, `agenda`, `eventForm`, `vCal` |
| Meals | `STARTER`, `mealForm`, `vMeals`, `mealGroceries`, `dishesForm` |
| Lists and notes | `listForm`, `vLists`, `noteForm`, `noteView`, `notesCard` |
| House repairs | `houseForm`, `houseRow`, `vHouse`, `houseDone` |
| Kids mode and wishes | `kidMode`, `enterKid`, `vKidHome`, `wishForm`, `vWishes` |
| Diet challenge | `d*` functions from `dietDoc` to `vDiet` |
| Home layout | `vHome`, `hoStart`, `hoApply` |
| Bell and push | `bellItems`, `bellUnread`, `bellForm`, `registerPush`, `askNotify`, `announce` |
| Render and routing | `render`, `render0`, `route`, `byId` |
| Settings, theme, sign-in | `settingsForm`, `meForm`, `setTheme`, `signIn`, `signOut` |

## Working here

- Try changes with `?demo` on the address; demo data stays in that browser.
- Work on a branch and open a pull request; Akeep tests on both phones before merging.
- Keep edits to the functions you need. Don't reformat or reorder `app.js`.
