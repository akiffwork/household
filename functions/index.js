// Sends a push to someone's phones when a chore is assigned to them.
// The app sets `newFor` (a member id) on a chore when one person assigns it to another,
// and saves each phone's push token in households/<h>/tokens/<token> with that person's member id.
const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');
admin.initializeApp();

const DEAD = /registration-token-not-registered|invalid-registration-token|invalid-argument/;

// Pushes are grouped, never one per change (Akeep: no flood of notifications when opening the app).
// Each kind of push has one tag, so a new one replaces the old one on the phone, and one Web Push Topic,
// so pushes waiting for a phone that is offline replace each other instead of all arriving at once.
// Everything else the family changed is listed under the bell in the app.
const push = (tokens, data, ttl) => admin.messaging().sendEachForMulticast({ tokens, data,
  webpush: { headers: { Urgency: 'high', TTL: String(ttl || 86400), Topic: String(data.tag || 'rumah').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || 'rumah' } } });
const forget = (db, base, tokens, res) => Promise.all(res.responses.map((r, i) =>
  !r.success && DEAD.test((r.error && r.error.code) || '') ? db.doc(`${base}/tokens/${tokens[i]}`).delete() : null));
const lower = s => String(s || '').toLowerCase();
const list = (a, n) => a.slice(0, n).map(t => '• ' + t).join('\n') + (a.length > n ? `\n+ ${a.length - n} more` : '');

// Sends a push when chores are newly given to someone. Editing a chore, or putting a deleted one back
// (Undo or the Bin), does not push again. One notification lists all the chores still new for that person.
exports.choreAssigned = functions
  .region('asia-southeast1')
  .firestore.document('households/{h}/chores/{id}')
  .onWrite(async (change, ctx) => {
    const after = change.after.exists ? change.after.data() : null;
    if (!after || !after.newFor || after.ex) return;
    if (change.before.exists) {
      const before = change.before.data();
      if (before.newFor === after.newFor) return; // nothing new
    } else {
      // A brand new chore has one history line and a fresh stamp. A restored one brings its old history back.
      const fresh = after.edAt && Date.now() - Date.parse(after.edAt) < 10 * 60000;
      if ((after.hist || []).length > 1 || !fresh) return;
    }
    if (after.tolongAt && Date.now() - Date.parse(after.tolongAt) < 120000) return; // the "minta tolong" note already sent one push

    const db = admin.firestore();
    const base = `households/${ctx.params.h}`;
    const [bySnap, tokSnap, toSnap, newSnap] = await Promise.all([
      after.by ? db.doc(`${base}/members/${after.by}`).get() : Promise.resolve(null),
      db.collection(`${base}/tokens`).where('member', '==', after.newFor).get(),
      db.doc(`${base}/members/${after.newFor}`).get(),
      db.collection(`${base}/chores`).where('newFor', '==', after.newFor).get(),
    ]);
    if (tokSnap.empty) return;
    const byName = bySnap && bySnap.exists ? bySnap.data().name : 'Someone';
    const toName = toSnap.exists ? toSnap.data().name : '';
    const titles = newSnap.docs.map(d => d.data()).filter(c => !c.ex && !(c.freq === 'once' && c.doneAt)).map(c => c.title || 'a chore');
    if (!titles.includes(after.title || 'a chore')) titles.unshift(after.title || 'a chore');
    const tokens = tokSnap.docs.map(d => d.id);
    const res = await push(tokens, titles.length > 1 ? {
      title: `${titles.length} new chores for you`,
      body: `${list(titles, 4)}\nTerima kasih! Love, ${byName} 💕`,
      url: './#chores', tag: 'chores-new',
    } : {
      title: `${byName} assigned a chore for you!`,
      body: `${toName ? toName + ', tolong ' : 'Tolong '}${lower(after.title || 'buat satu kerja')}. Terima kasih! Love, ${byName} 💕`,
      url: './#chores', tag: 'chores-new',
    });
    await forget(db, base, tokens, res);
  });

// Chore reminders. At 1 pm and 8 pm Malaysia time, each person gets ONE notification that lists their chores
// due today or late and not done (it used to be one per chore, each one staying and alerting again).
// On-time-only chores (like solat) whose day has passed are missed, not late, so they are left out.
const myDate = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
exports.choreNudge = functions.region('asia-southeast1').pubsub.schedule('0 13,20 * * *').timeZone('Asia/Kuala_Lumpur').onRun(async () => {
  const db = admin.firestore(); const t = myDate(); let sent = 0;
  const homes = await db.collection('households').get();
  for (const h of homes.docs) {
    const base = `households/${h.id}`;
    const [ch, tok, mem] = await Promise.all([db.collection(`${base}/chores`).get(), db.collection(`${base}/tokens`).get(), db.collection(`${base}/members`).get()]);
    if (tok.empty || ch.empty) continue;
    const names = Object.fromEntries(mem.docs.map(d => [d.id, d.data().name || '']));
    const toks = {}; tok.docs.forEach(d => { const m = d.data().member; if (m) (toks[m] = toks[m] || []).push(d.id); });
    const due = {};
    for (const c of ch.docs) { const x = c.data();
      if (x.ex || !x.who || !toks[x.who] || (x.freq === 'once' && x.doneAt) || !x.due || x.due > t) continue;
      if (x.strict && x.due < t) continue;
      (due[x.who] = due[x.who] || []).push({ title: x.title || 'a chore', late: x.due < t });
    }
    for (const [who, items] of Object.entries(due)) {
      const tokens = toks[who], nm = names[who] || '', late = items.filter(i => i.late).length;
      const one = items.length === 1;
      const res = await push(tokens, {
        title: one ? (items[0].late ? `Chore still waiting: ${items[0].title}` : `Chore for today: ${items[0].title}`)
          : `${items.length} chores waiting${late ? ` (${late} late)` : ''}`,
        body: one ? `${nm ? nm + ', tolong ' : 'Tolong '}siapkan ${lower(items[0].title)}${items[0].late ? ' (lewat)' : ''}. Tick it done in Rumah.`
          : `${nm ? nm + ', tolong siapkan:' : 'Tolong siapkan:'}\n${list(items.map(i => i.title + (i.late ? ' (lewat)' : '')), 5)}\nTick them done in Rumah.`,
        url: './#chores', tag: 'chores-due',
      }, 21600);
      sent += res.successCount;
      await forget(db, base, tokens, res);
    }
  }
  console.log('choreNudge', t, sent);
});

// Sends a push when someone leaves a note. `to` is a member id, or '' for everyone except the writer.
exports.noteAdded = functions
  .region('asia-southeast1')
  .firestore.document('households/{h}/notes/{id}')
  .onCreate(async (snap, ctx) => {
    const n = snap.data() || {};
    if (n.ex || (!n.text && !n.photo)) return;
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
    const raw = n.text || '';
    const text = (n.photo ? '📷 ' : '') + (raw ? (raw.length > 240 ? raw.slice(0, 240) + '…' : raw) : 'Sent you a selfie');
    // One tag for notes: a newer note replaces the older one on the phone. All of them are under the bell.
    const res = await push(tokens, { title: n.title ? String(n.title).slice(0, 80) : `Note from ${fromName}`, body: text, url: n.kind === 'tolong' ? './#chores' : './#home', tag: 'notes' });
    await forget(db, base, tokens, res);
  });

// Payment alerts from a phone (Android automation app or iPhone Shortcut).
// GET or POST .../payIn?k=<key>&t=<notification text>  (or amt=12.50&to=Shop).
// The key maps to one person in households/<h>/paykeys/<key>; the payment lands in that person's
// private inbox (people/<email>/inbox) and their phones get a "log it?" push.
const PAID = /\b(?:paid|payment|sent|spent|purchase|debited|deducted|charged|transaction|successful(?:ly)? paid|pembayaran|bayaran|dibayar|transfer(?:red)?|pindahan|DuitNow)\b/i;
const PROMO = /\b(?:deals?|vouchers?|promos?|promotions?|coupons?|discounts?|offers?|flash sale|claim|redeem|grab (?:it|yours|now)|use it|shop now|limited time|free (?:gift|shipping|delivery))\b|\d+\s?% off/i;
const GOT = /\b(?:received|receive|credited|terima|diterima|refund|cashback|masuk)\b/i;
function parsePay(t) {
  const c = String(t).replace(/,/g, ''), m = c.match(/(?:RM|MYR)\s?(\d+(?:\.\d{1,2})?)/i) || c.match(/(\d+(?:\.\d{1,2})?)\s?(?:MYR|RM)\b/i);
  return { amt: m ? Number(m[1]) : 0, to: payee(t) };
}
// Who was paid. Card alerts say "charged to your Debit Card on 03-12-26 at PSS GAMBANG RSA",
// so skip "to your card/account" and prefer the shop after at/di/merchant.
const NOTPAYEE = /^(?:the back|the no|the number|your|you|my|anda|akaun|account|a\/c|ac|card|kad|debit|credit|kredit|e-?wallet|wallet|\d{1,2}[:.]\d{2}|\d{1,2}\s?(?:am|pm)|\d{1,2}[-\/]\d{1,2})/i;
const STOP = '(?=\\s+(?:on|pada|via|using|with|ref|reference|for|from|successful(?:ly)?|berjaya|has|is|was|dated|at\\s+\\d)\\b|[.!\\n]|\\s*$)';
function payee(t) {
  const s = String(t);
  const tries = [
    new RegExp('\\b(?:merchant(?:\\s+name)?|payee|recipient|penerima|peniaga)\\s*[:\\-]\\s*([^\\n.!]{2,60}?)' + STOP, 'i'),
    new RegExp('\\b(?:at|di|by|from)\\s+([A-Za-z0-9][^\\n.!]{1,60}?)' + STOP, 'gi'),
    new RegExp('\\b(?:to|kepada)\\s+([A-Za-z0-9][^\\n.!]{1,60}?)' + STOP, 'gi'),
  ];
  for (const re of tries) for (const x of s.matchAll(re.global ? re : new RegExp(re.source, 'gi'))) { const v = x[1].trim(); if (v && !NOTPAYEE.test(v)) return v; }
  return '';
}
exports.payIn = functions
  .region('asia-southeast1')
  .https.onRequest(async (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    if (req.method === 'OPTIONS') { res.set('Access-Control-Allow-Headers', 'Content-Type'); return res.status(204).send(''); }
    const q = { ...(req.query || {}), ...(typeof req.body === 'object' && req.body ? req.body : {}) };
    if (typeof req.body === 'string' && req.body && !q.t) q.t = req.body;
    const key = String(q.k || '').trim(), h = String(q.h || 'rumah');
    if (!/^[A-Za-z0-9]{16,64}$/.test(key) || !/^[a-z0-9_-]{1,40}$/.test(h)) return res.status(400).send('bad key');
    const db = admin.firestore(), base = `households/${h}`;
    const ks = await db.doc(`${base}/paykeys/${key}`).get();
    if (!ks.exists) return res.status(403).send('unknown key');
    const { email, member } = ks.data();
    const t = String(q.t || '').slice(0, 400);
    // Remember the last call so the app can show what arrived and what happened to it.
    const note = (r) => ks.ref.update({ last: { at: new Date().toISOString(), res: r, t: t.slice(0, 160), amt: String(q.amt || '').slice(0, 20) } }).catch(() => {});
    // With "any app" selected on the phone, promos also mention RM, so a notification must read like a payment.
    // Our own "Log RM x at y?" alert must never be logged again (the phone app reads all notifications).
    if (t && /Tap to add it to Rumah|^\s*(?:Rumah\s+)?Log RM\s?[\d.,]+ at /i.test(t)) { await note('ignored: Rumah alert'); return res.status(200).send('ignored: Rumah alert'); }
    // Social apps: "sent you a post", "shared a reel" mention RM prices but are not payments.
    if (t && /\b(?:sent you|sent a|shared|a post|a reel|replied|mentioned|commented)\b/i.test(t)) { await note('ignored: not a payment'); return res.status(200).send('ignored: not a payment'); }
    // Shop and wallet promos: "RM1 Deals For You! ... Pay with DuitNow QR" mention RM and pay words but are ads.
    if (t && PROMO.test(t)) { await note('ignored: promo'); return res.status(200).send('ignored: promo'); }
    if (t && !PAID.test(t)) { const r = GOT.test(t) ? 'ignored: money in' : 'ignored: not a payment'; await note(r); return res.status(200).send(r); }
    const p = parsePay(t);
    const amt = Number(String(q.amt || '').replace(/[^\d.]/g, '')) || p.amt;
    const to = String(q.to || '').slice(0, 80).trim() || p.to;
    if (!amt || amt <= 0 || amt > 100000) { await note('ignored: no amount'); return res.status(200).send('ignored: no amount'); }
    const shot = String(q.shot || '') === '1', src = shot ? 'Screenshot' : String(q.src || '').slice(0, 30), inbox = db.collection(`${base}/people/${email}/inbox`);
    // A payment screenshot and the bank's own notification are the same payment: keep one, with the better shop name.
    const near = (await inbox.where('amt', '==', amt).get()).docs.find(d => { const x = d.data(); return Math.abs(Date.now() - Date.parse(x.at || 0)) < 20 * 60000 && (shot || /screenshot/i.test(x.src || '')); });
    if (near) {
      const x = near.data(), better = shot ? (to || x.to) : (x.to || to);
      if (better !== x.to) await near.ref.update({ to: better });
      await note('same payment as before' + (better ? ' (' + better + ')' : ''));
      return res.status(200).send('ok: already there');
    }
    await note('saved RM ' + amt.toFixed(2) + (to ? ' at ' + to : '') + (shot ? ' from a screenshot' : ''));
    const ref = await inbox.add({ amt, to, t, src, at: new Date().toISOString(), ...(q.ref ? { ref: String(q.ref).slice(0, 40) } : {}) });
    const tokSnap = await db.collection(`${base}/tokens`).where('member', '==', member).get();
    if (!tokSnap.empty) {
      const tokens = tokSnap.docs.map(d => d.id);
      // One payment notification at a time; when more are waiting, it says how many. The app lists them all.
      const waiting = (await inbox.get()).size;
      const r = await push(tokens, { title: `Log RM ${amt.toFixed(2)}${to ? ' at ' + to : ''}?`, body: waiting > 1 ? `Tap to add it to Rumah (${waiting} payments waiting)` : 'Tap to add it to Rumah', url: './#home', tag: 'pay', always: '1' });
      await forget(db, base, tokens, r);
    }
    res.status(200).send('ok');
  });

// Diet (from Rumah Kita): reminders from each person's private households/<h>/people/<email>/me/diet.
// Intermittent fasting: window opens, 1 hour before it closes, and closes. Other diets: 10 minutes before each meal time.
// Everyone: 9:30 pm check-in when today has no Eh, Easy!/Hampir/Terciduk yet. Skipped while muted or reminders are off.
const DIET_TIPS = ['Air kosong: zero calories, zero regret, zero ringgit.', '"Sikit je" is how every second plate starts. We see you.', 'Lauk and sayur first, nasi sikit. Boleh!', 'A teh tarik is about 6 teaspoons of sugar. Kosong wins.', 'One Terciduk day is not a verdict. Esok kita sambung.', 'Every Eh, Easy! day is a ring on your calendar. Fill the month!'];
const hm = s => { const [h, m] = String(s || '').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const hmTxt = n => { n = ((n % 1440) + 1440) % 1440; const h = Math.floor(n / 60), m = n % 60; return ((h + 11) % 12 + 1) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? ' am' : ' pm'); };
function dietDue(d, now, today){ // what to say in this 15-minute slot, or null
  const hit = at => { const x = ((at % 1440) + 1440) % 1440; return x <= now && x > now - 15; };
  const tip = DIET_TIPS[Math.floor(Math.random() * DIET_TIPS.length)];
  if (d.diet === 'if') { const s = hm(d.ifstart || '12:00'), e = s + (24 - parseInt(d.ifwin || '16'));
    if (hit(s)) return ['Your eating window is open', `Eat until ${hmTxt(e)}. Lauk and sayur first. ${tip}`];
    if (hit(e - 60)) return ['1 hour left to eat', `Your window closes at ${hmTxt(e)}. Last meal now if you're hungry.`];
    if (hit(e)) return ['Window closed. Puasa mode on', `Next meal at ${hmTxt(s)}. Air kosong, teh O or kopi O kosong are fine.`];
  } else { const names = ['Breakfast', 'Lunch', 'Dinner'];
    for (let i = 0; i < 3; i++) { const t = (d.times || [])[i]; if (t && hit(hm(t) - 10)) {
      const goal = d.diet === 'cal' ? `Target ${Number(d.kcal || 0).toLocaleString('en-MY')} kcal today.` : d.diet === 'atkins' ? 'Skip the nasi, roti and mee.' : 'No sweet drinks, kosong only.';
      return [`${names[i]} in 10 minutes`, `${goal} ${tip}`]; } } }
  const L = (d.log || {})[today] || {};
  if (hit(hm('21:30')) && !L.r) return ['How did today go?', 'Eh, Easy!, Hampir or Terciduk? Tap to log it before bed.'];
  return null; }
exports.dietNudge = functions.region('asia-southeast1').pubsub.schedule('every 15 minutes').timeZone('Asia/Kuala_Lumpur').onRun(async () => {
  const db = admin.firestore(); const t = myDate(), my = new Date(Date.now() + 8 * 3600e3), now = my.getUTCHours() * 60 + my.getUTCMinutes(); let sent = 0;
  const homes = await db.collection('households').listDocuments(); // the household doc itself may not exist, only its collections
  for (const h of homes) {
    const base = `households/${h.id}`, tok = await db.collection(`${base}/tokens`).get(); if (tok.empty) continue;
    const by = {}; tok.docs.forEach(x => { const e = String(x.data().email || '').toLowerCase(); if (e) (by[e] = by[e] || []).push(x.id); });
    for (const [email, tokens] of Object.entries(by)) {
      const s = await db.doc(`${base}/people/${email}/me/diet`).get(); const d = s.exists ? s.data() : null;
      if (!d || !d.diet || d.rem === false || (d.mute && d.mute >= t)) continue;
      const due = dietDue(d, now, t); if (!due) continue;
      const res = await push(tokens, { title: due[0], body: due[1], url: './#diet', tag: 'diet' }, 1800);
      sent += res.successCount;
      await forget(db, base, tokens, res);
    }
  }
  if (sent) console.log('dietNudge', t, now, sent);
});

// Plan reminders (Akeep: every planned event should remind). Times are Malaysia time.
//   10 pm  "Tomorrow" for plans that start tomorrow.
//   6 am   a "Selamat pagi" greeting with today's plans (title, time, place, notes), including day k of a longer plan.
// One notification per person per day lists all their plans; tag plans-<date>, so the 6 am one replaces last night's.
// Everyone in the home gets plans for the whole family; a plan "For" one person also goes to that person.
// Plans for a child also go to the adults, so parents are reminded of kids' plans. Example entries are skipped.
const PLAN_REP = {weekly: 'every week', monthly: 'every month', yearly: 'every year'};
const pDay = s => Date.parse(s + 'T00:00:00Z');
const pAdd = (s, n) => new Date(pDay(s) + n * 864e5).toISOString().slice(0, 10);
const pDiff = (a, b) => Math.round((pDay(b) - pDay(a)) / 864e5);
// Same rules as occurs()/evDays()/evDayOf() in app.js.
function planOn1(e, d){ if (!e.date || d < e.date || (e.until && d > e.until)) return false; if (d === e.date) return true;
  return e.repeat === 'weekly' ? pDiff(e.date, d) % 7 === 0 : e.repeat === 'monthly' ? d.slice(8) === e.date.slice(8) : e.repeat === 'yearly' ? d.slice(5) === e.date.slice(5) : false; }
const planDays = e => e.end && e.date && e.end > e.date ? Math.min(pDiff(e.date, e.end), 366) + 1 : 1;
function planDayOf(e, d){ for (let k = 0, n = planDays(e); k < n; k++) if (planOn1(e, pAdd(d, -k))) return k + 1; return 0; }
const planTime = s => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ''); if (!m) return ''; const h = +m[1], mi = +m[2]; return ((h + 11) % 12 + 1) + (mi ? ':' + m[2] : '') + (h < 12 ? ' am' : ' pm'); };
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
// One line (plus a notes line) per plan.
function planLine(p, names, me){ const e = p.e, n = planDays(e);
  const bits = [planTime(e.time) || 'All day', clip(e.title || 'A plan', 60)];
  if (n > 1) bits.push(`day ${p.k} of ${n}`);
  if (e.place) bits.push('at ' + clip(e.place, 50));
  if (e.who) bits.push(e.who === me ? 'for you' : names[e.who] ? 'for ' + names[e.who] : '');
  return '• ' + bits.filter(Boolean).join(' · ') + (e.note ? '\n   Notes: ' + clip(e.note, 110) : ''); }
// [title, body] for one person, or null. when: 'eve' (plans tomorrow) or 'am' (plans today).
function planText(when, plans, name, names, me){
  if (!plans.length) return null;
  const list = plans.slice(0, 5).map(p => planLine(p, names, me)).join('\n') + (plans.length > 5 ? `\n+ ${plans.length - 5} more in the calendar` : '');
  const one = plans.length === 1, nm = name ? ', ' + name : '';
  if (when === 'eve') return [one ? `Tomorrow: ${clip(plans[0].e.title || 'a plan', 60)}` : `Tomorrow: ${plans.length} plans`,
    `Just a heads-up${nm}, here is what's on tomorrow:\n${list}\nGet things ready tonight. Selamat malam! 🌙`];
  return [`Selamat pagi${nm}! ☀️`, (one ? 'Today you have a plan:' : `Today you have ${plans.length} plans:`) + `\n${list}\nHave a lovely day! 💕`];
}
// Plans of one home for a day: 'eve' only those that start that day, 'am' every one on that day.
function plansFor(events, d, when){ const out = [];
  for (const e of events) { if (e.ex || e.gone) continue; const k = planDays(e) > 1 ? planDayOf(e, d) : (planOn1(e, d) ? 1 : 0);
    if (!k || (when === 'eve' && k > 1)) continue; out.push({e, k}); }
  return out.sort((a, b) => (a.e.time || '').localeCompare(b.e.time || '')); }
// Who sees a plan: whole family -> everyone; for one person -> that person and the adults (kids' plans need a parent).
const planFor = (e, member, kids) => !e.who || e.who === member || !kids.has(member);
async function planNudge(when){
  const fdb = admin.firestore(), today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const d = when === 'eve' ? pAdd(today, 1) : today; let sent = 0;
  const homes = await fdb.collection('households').listDocuments(); // the household doc itself may not exist, only its collections
  for (const h of homes) {
    const base = `households/${h.id}`, tok = await fdb.collection(`${base}/tokens`).get(); if (tok.empty) continue;
    const evs = await fdb.collection(`${base}/events`).get(); if (evs.empty) continue;
    const plans = plansFor(evs.docs.map(x => x.data()), d, when); if (!plans.length) continue;
    const mem = await fdb.collection(`${base}/members`).get();
    const names = {}, kids = new Set(); mem.docs.forEach(x => { const m = x.data(); names[x.id] = String(m.name || '').trim(); if (m.role === 'Child') kids.add(x.id); });
    const by = {}; tok.docs.forEach(x => { const m = x.data().member; if (m) (by[m] = by[m] || []).push(x.id); });
    for (const [member, tokens] of Object.entries(by)) {
      const mine = plans.filter(p => planFor(p.e, member, kids)); const txt = planText(when, mine, names[member], names, member); if (!txt) continue;
      const res = await push(tokens, { title: txt[0], body: txt[1], url: './#plan', tag: 'plans' }, when === 'eve' ? 28800 : 21600);
      sent += res.successCount;
      await forget(fdb, base, tokens, res);
    }
  }
  console.log('planNudge', when, d, sent);
}
exports.planEve = functions.region('asia-southeast1').pubsub.schedule('0 22 * * *').timeZone('Asia/Kuala_Lumpur').onRun(() => planNudge('eve'));
exports.planMorning = functions.region('asia-southeast1').pubsub.schedule('0 6 * * *').timeZone('Asia/Kuala_Lumpur').onRun(() => planNudge('am'));
