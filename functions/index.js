// Sends a push to someone's phones when a chore is assigned to them.
// The app sets `newFor` (a member id) on a chore when one person assigns it to another,
// and saves each phone's push token in households/<h>/tokens/<token> with that person's member id.
const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');
admin.initializeApp();

const DEAD = /registration-token-not-registered|invalid-registration-token|invalid-argument/;

exports.choreAssigned = functions
  .region('asia-southeast1')
  .firestore.document('households/{h}/chores/{id}')
  .onWrite(async (change, ctx) => {
    const after = change.after.exists ? change.after.data() : null;
    if (!after || !after.newFor) return;
    const before = change.before.exists ? change.before.data() : {};
    if (before.newFor === after.newFor && before.who === after.who) return; // nothing new

    const db = admin.firestore();
    const base = `households/${ctx.params.h}`;
    const [bySnap, tokSnap] = await Promise.all([
      after.by ? db.doc(`${base}/members/${after.by}`).get() : Promise.resolve(null),
      db.collection(`${base}/tokens`).where('member', '==', after.newFor).get(),
    ]);
    if (tokSnap.empty) return;

    const byName = bySnap && bySnap.exists ? bySnap.data().name : 'Someone';
    const tokens = tokSnap.docs.map(d => d.id);
    const res = await admin.messaging().sendEachForMulticast({
      tokens,
      data: {
        title: 'New chore for you',
        body: `${byName} assigned you: ${after.title || 'a chore'}`,
        url: './#chores',
        tag: `chore-${ctx.params.id}`,
      },
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    });
    // Forget phones that uninstalled the app or turned notifications off.
    await Promise.all(res.responses.map((r, i) =>
      !r.success && DEAD.test((r.error && r.error.code) || '') ? db.doc(`${base}/tokens/${tokens[i]}`).delete() : null));
  });

// Sends a push when someone leaves a note. `to` is a member id, or '' for everyone except the writer.
exports.noteAdded = functions
  .region('asia-southeast1')
  .firestore.document('households/{h}/notes/{id}')
  .onCreate(async (snap, ctx) => {
    const n = snap.data() || {};
    if (n.ex || !n.text) return;
    const db = admin.firestore();
    const base = `households/${ctx.params.h}`;
    let tokSnap;
    if (n.to) tokSnap = await db.collection(`${base}/tokens`).where('member', '==', n.to).get();
    else tokSnap = await db.collection(`${base}/tokens`).get();
    const docs = tokSnap.docs.filter(d => d.data().member && d.data().member !== n.from);
    if (!docs.length) return;
    const fromSnap = n.from ? await db.doc(`${base}/members/${n.from}`).get() : null;
    const fromName = fromSnap && fromSnap.exists ? fromSnap.data().name : 'Someone';
    const tokens = docs.map(d => d.id);
    const text = n.text.length > 120 ? n.text.slice(0, 120) + '…' : n.text;
    const res = await admin.messaging().sendEachForMulticast({
      tokens,
      data: { title: `Note from ${fromName}`, body: text, url: './#home', tag: `note-${ctx.params.id}` },
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    });
    await Promise.all(res.responses.map((r, i) =>
      !r.success && DEAD.test((r.error && r.error.code) || '') ? db.doc(`${base}/tokens/${tokens[i]}`).delete() : null));
  });
