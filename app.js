import { firebaseConfig, HOUSEHOLD, googleClientId, vapidKey } from './config.js';
import { AVATARS, AVMAP } from './avatars.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const COLS = ['members','chores','goals','cats','spend','bills','groceries','tax','settings','events','meals','dishes','lists','notes','extras','pocket','rewards','redeems','upkeep','trash','wishes'];
const S = {}; COLS.forEach(c => S[c] = []);
const mem = {};
let db = null, mode = 'loading', loaded = false;
const ui = { tab: 'home', money: 'budget', month: null, who: 'all', year: null, plan: 'calendar', chore: 'list', doneRange: 'today', house: 'repair', calMonth: null, day: null, week: 0 };
const MEALS = [['b','Breakfast'],['l','Lunch'],['d','Dinner']];
// Starter dish ideas (Malaysian home cooking). ingredients feed the grocery list.
const STARTER = [
 ['Nasi lemak','b','beras, santan, ikan bilis, kacang tanah, timun, telur, cili kering'],['Roti canai & dhal','b','roti canai sejuk beku, dhal, bawang'],
 ['Mee goreng mamak','b','mee kuning, taugeh, tauhu, telur, sawi'],['Bihun goreng','b','bihun, sawi, telur, lobak merah'],
 ['Roti bakar & telur separuh masak','b','roti, telur, kaya, mentega'],['Oat, pisang & susu','b','oat, pisang, susu'],
 ['Bubur ayam','b','beras, ayam, halia, daun bawang'],['Lontong','b','nasi impit, santan, kubis, lobak merah, tempe'],
 ['Ayam masak merah','ld','ayam, tomato, cili kering, bawang besar, serai'],['Ikan bakar & air asam','ld','ikan kembung, limau nipis, cili, bawang merah'],
 ['Sup ayam & sayur','ld','ayam, lobak merah, kentang, saderi'],['Kari ayam','ld','ayam, serbuk kari, kentang, santan'],
 ['Daging masak hitam','ld','daging, kicap manis, bawang besar, halia'],['Sayur campur','ld','brokoli, lobak merah, cendawan, sos tiram'],
 ['Telur dadar & bayam','ld','telur, bayam, bawang putih'],['Asam pedas ikan','ld','ikan pari, asam keping, bendi, tomato, daun kesum'],
 ['Nasi goreng kampung','ld','beras, ikan bilis, kangkung, telur, cili'],['Spaghetti bolognese','ld','spaghetti, daging kisar, sos tomato, bawang besar'],
 ['Tomyam campur','ld','udang, sotong, pes tomyam, cendawan, serai'],['Udang masak lemak cili api','ld','udang, santan, kunyit, cili api'],
 ['Chicken chop','ld','ayam, kentang, sos lada hitam, kobis'],['Ikan goreng kunyit & sayur','ld','ikan selar, kunyit, sawi']];
const AISLE_WORDS = [['Meat & fish',/ayam|daging|ikan|udang|sotong|chicken/],['Dairy & eggs',/telur|susu|mentega|keju/],['Rice, dry & tins',/beras|mee|bihun|spaghetti|oat|kicap|santan|serbuk|pes|asam|sos|roti|kaya|kacang|nasi impit|tepung|gula|minyak/]];
const aisleFor = n => (AISLE_WORDS.find(([a,re]) => re.test(n.toLowerCase())) || ['Produce'])[0];
const COLORS = ['#c4704f','#6f9572','#d9a03f','#6f8fb5','#9b86bd','#d4849a','#5f9e98','#a09656'];
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const AISLES = ['Produce','Meat & fish','Dairy & eggs','Rice, dry & tins','Drinks & snacks','Household','Baby & kids','Other'];
const KINDS = ['Bill','Loan','Insurance','Subscription','Rent','Saving','Other'];
// Approximate LHDN personal relief caps (YA2025 list). Check hasil.gov.my before filing.
const RELIEF = [
 ['lifestyle','Lifestyle: books, phone, PC, internet',2500],['sports','Sports equipment, gym, classes',1000],
 ['medself','Medical: self, spouse, child',10000],['medparent','Parents: medical and care',8000],
 ['edu','Education fees (self)',7000],['childcare','Childcare / kindergarten fees',3000],
 ['sspn','SSPN deposits (net)',8000],['breast','Breastfeeding equipment',1000],
 ['epf','EPF and life insurance / takaful',7000],['eduins','Education and medical insurance',4000],
 ['prs','PRS and deferred annuity',3000],['socso','SOCSO and EIS',350],['ev','EV charging, home composting',2500],
 ['disab','Equipment for disabled family',6000],['donation','Donations, zakat, fitrah',0],['other','Other (keep for records)',0]];
const RMAP = Object.fromEntries(RELIEF.map(r => [r[0], r]));
// Guess a relief type from a category, note or commitment name. Empty when it does not look like a tax receipt.
const RGUESS = [[/takaful|insurans|insurance|great eastern|prudential|aia|allianz|etiqa/i,'eduins'],[/book|buku|kedai buku|popular|mph|laptop|komputer|computer|phone|telefon|tablet|internet|unifi|maxis fibre|time fibre|gadget/i,'lifestyle'],[/gym|sukan|sport|badminton|futsal|swim|renang|raket|kasut sukan/i,'sports'],[/klinik|clinic|hospital|doktor|doctor|ubat|farmasi|pharmac|medic|dental|gigi|vaksin|vaccin|optik|spectacle/i,'medself'],[/taska|tadika|nursery|childcare|kindergarten|pra.?sekolah|daycare/i,'childcare'],[/sspn/i,'sspn'],[/\bprs\b/i,'prs'],[/\bepf\b|kwsp/i,'epf'],[/socso|perkeso|\beis\b/i,'socso'],[/zakat|fitrah|derma|donat|sedekah|wakaf/i,'donation'],[/breast ?pump|pam susu/i,'breast'],[/ev charg|chargev|gentari/i,'ev']];
const reliefFor = (...t) => { const s = t.filter(Boolean).join(' '); const g = RGUESS.find(([re]) => re.test(s)); return g ? g[1] : ''; };
const catName = id => (S.cats.find(c => c.id === id) || {}).name || '';

/* ---------- dates & money ---------- */
const iso = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
// Today's date in Malaysia, whatever the phone's time zone or locale.
const today = () => { try { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Kuala_Lumpur', year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(new Date()).map(x => [x.type, x.value])); return p.year + '-' + p.month + '-' + p.day; } catch(e) { return iso(new Date()); } };
const pd = s => { const [y,m,d] = String(s).split('-').map(Number); return new Date(y, (m||1)-1, d||1); };
const ym = s => String(s).slice(0,7);
const addDays = (s,n) => { const d = pd(s); d.setDate(d.getDate()+n); return iso(d); };
const addMonths = (k,n) => { const [y,m] = k.split('-').map(Number); const d = new Date(y, m-1+n, 1); return iso(d).slice(0,7); };
const daysIn = k => { const [y,m] = k.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const mLabel = k => pd(k+'-01').toLocaleDateString('en-MY',{month:'long',year:'numeric'});
const dShort = s => pd(s).toLocaleDateString('en-MY',{day:'numeric',month:'short'});
const diff = s => Math.round((pd(s) - pd(today()))/864e5);
let hideMoney = false; try { hideMoney = localStorage.getItem('rumah:hideMoney') === '1'; } catch(e) {}
const rm = (n, dec) => hideMoney ? 'RM •••' : 'RM ' + Number(n||0).toLocaleString('en-MY',{minimumFractionDigits:dec?2:0,maximumFractionDigits:dec?2:0});
const rm2 = n => rm(n, Math.round(n) !== Number(n));
const num = v => { const n = parseFloat(String(v).replace(/[^0-9.\-]/g,'')); return isFinite(n) ? Math.round(n*100)/100 : 0; };
function dueLabel(s){ const n = diff(s); if (n < 0) return [n === -1 ? '1 day late' : (-n)+' days late','late']; if (n === 0) return ['Today','soon']; if (n === 1) return ['Tomorrow','soon']; if (n < 7) return [pd(s).toLocaleDateString('en-MY',{weekday:'long'}),'']; return [dShort(s),'']; }
function nextDue(due, f){ const step = d => f === 'daily' ? addDays(d,1) : f === 'weekly' ? addDays(d,7) : f === 'biweekly' ? addDays(d,14) : (() => { const k = addMonths(ym(d),1); return k + '-' + String(Math.min(pd(due).getDate(), daysIn(k))).padStart(2,'0'); })(); let d = step(due); while (d <= today()) d = step(d); return d; }
const FREQ = {once:'One-off',daily:'Every day',weekly:'Every week',biweekly:'Every 2 weeks',monthly:'Every month'};

/* ---------- store: Firebase Firestore (offline-first), or this browser only in ?demo ---------- */
// Extra Firestore listeners started after sign-in: each gets the unsubs list to push onto.
const LISTENERS = [];
const DEMO = new URLSearchParams(location.search).has('demo') || !!window.RUMAH_DEMO;
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
let FB = null, fs = null, auth = null, user = null, fbApp = null;
const P = c => FB.collection(fs, 'households', HOUSEHOLD, c);
const D = (c, id) => FB.doc(fs, 'households', HOUSEHOLD, c, id);
// Private items live under people/<my email>/..., which only I can read (see firestore.rules).
const myKey = () => user ? user.email.toLowerCase() : 'demo';
const PC = c => FB.collection(fs, 'households', HOUSEHOLD, 'people', myKey(), c);
const DP = (c, id) => FB.doc(fs, 'households', HOUSEHOLD, 'people', myKey(), c, id);
const PRIV = ['bills','goals','spend'];
const SS = {}, SPv = {}; PRIV.forEach(c => { SS[c] = []; SPv[c] = []; });
function merge(c){ S[c] = PRIV.includes(c) ? [...SS[c], ...SPv[c]] : S[c]; }
const isPriv = (c, id) => !!(S[c].find(x => x.id === id) || {}).priv;
let myMoney = {};
function saveMyMoney(d){ myMoney = {...myMoney, ...d}; if (fs) return guard(FB.setDoc(FB.doc(fs, 'households', HOUSEHOLD, 'people', myKey(), 'me', 'money'), myMoney)); try { localStorage.setItem('rumah-demo:mymoney', JSON.stringify(myMoney)); } catch(e) {} render(); }
function lsLoad(c){ try { return JSON.parse(localStorage.getItem('rumah-demo:'+c) || '{}'); } catch(e) { return {}; } }
function lsSave(c){ try { localStorage.setItem('rumah-demo:'+c, JSON.stringify(mem[c])); } catch(e) {} }
function localEmit(c){ S[c] = Object.entries(mem[c]).map(([id,v]) => ({id, ...v})); render(); }
// Saves the app makes by itself (rolling missed chores on, emptying the Bin, marking notes seen) fail quietly:
// they run on every screen refresh, so a toast for them would come back each time it is closed.
let bgWrite = false;
const bg = f => { const was = bgWrite; bgWrite = true; try { return f(); } finally { bgWrite = was; } };
// iPhone (Safari) can drop the app's saved copy (IndexedDB) after it sits in the background. Nothing saves until the app reloads.
const idbLost = e => !!e && /indexed ?db|indexed database/i.test(String(e.message || e));
let saveQuiet = 0, idbSaid = false;
function saveErr(e, quiet){ console.error(e);
 if (idbLost(e)) { if (idbSaid) return; idbSaid = true; return toast('Could not save: this phone closed the app\'s saved copy. Reload to fix it.', {action: {label: 'Reload', fn: () => location.reload()}, ms: 15000}); }
 if (quiet) return;
 // One toast at a time: once shown, the same failure is not shown again for a minute (5 minutes after you close it).
 if (Date.now() < saveQuiet) return;
 saveQuiet = Date.now() + 60e3;
 toast(e && e.code === 'permission-denied' ? 'Not saved: this Google account is not on the family list.' : e && e.code === 'resource-exhausted' ? 'Storage is full. Delete old receipts first.' : 'Could not save. Check your connection and try again.', {ms: 6000, onClose: byYou => { if (byYou) saveQuiet = Date.now() + 5 * 60e3; }}); }
// Writes show on screen at once and sync in the background (also when offline), so we never wait for the server.
function guard(p){ const quiet = bgWrite; p.catch(e => saveErr(e, quiet)); return Promise.resolve(true); }
const api = {
 add(c,d){ if (fs) return guard(FB.addDoc(d.priv ? PC(c) : P(c), d)); const id = rid(); mem[c][id] = d; lsSave(c); localEmit(c); return Promise.resolve(true); },
 set(c,id,d){ if (fs) return guard(FB.setDoc(d.priv ? DP(c,id) : D(c,id), d)); mem[c][id] = d; lsSave(c); localEmit(c); return Promise.resolve(true); },
 upd(c,id,d){ if (fs) return guard(FB.updateDoc(isPriv(c,id) ? DP(c,id) : D(c,id), d)); mem[c][id] = {...mem[c][id], ...d}; lsSave(c); localEmit(c); return Promise.resolve(true); },
 del(c,id){ if (fs) return guard(FB.deleteDoc(isPriv(c,id) ? DP(c,id) : D(c,id))); delete mem[c][id]; lsSave(c); localEmit(c); return Promise.resolve(true); }
};
const strip = o => { const {id, ...r} = o; return JSON.parse(JSON.stringify(r)); };
/* ---------- who changed what, the Bin, and locks ---------- */
// Shared entries remember who added and last changed them. Deleted ones wait 30 days in the Bin.
const TRACK = new Set(['wishes','chores','spend','bills','goals','events','lists','tax','upkeep','rewards','notes','pocket','extras','cats','members','dishes']);
const QUIET = new Set(['newFor']);
const raw = {add: api.add, set: api.set, upd: api.upd, del: api.del};
const stampNow = () => new Date().toISOString();
const histAdd = (x, a) => [...((x && x.hist) || []), {by: meId() || '', at: stampNow(), a}].slice(-12);
function addWithId(c, d){ const id = rid(); api.set(c, id, {...d, ex: false, edBy: meId() || '', edAt: stampNow(), hist: histAdd(null, 'added')}); return id; }
const catLike = re => (S.cats.find(c => re.test(c.name)) || S.cats[0] || {}).id || '';
api.add = (c, d) => TRACK.has(c) ? raw.add(c, {...d, edBy: meId() || '', edAt: stampNow(), hist: histAdd(null, 'added')}) : raw.add(c, d);
api.set = (c, id, d) => { if (TRACK.has(c) && S.trash && S.trash.some(t => t.id === c + '__' + id)) raw.del('trash', c + '__' + id); return raw.set(c, id, d); };
api.upd = (c, id, d, quiet) => { if (!TRACK.has(c) || quiet || Object.keys(d).every(k => QUIET.has(k))) return raw.upd(c, id, d); const x = (S[c] || []).find(y => y.id === id); return raw.upd(c, id, {...d, edBy: meId() || '', edAt: stampNow(), hist: histAdd(x, 'changed')}); };
api.del = (c, id, quiet) => { const x = (S[c] || []).find(y => y.id === id); if (TRACK.has(c) && !quiet && x && !x.ex && !x.priv && !isPriv(c, id)) raw.set('trash', c + '__' + id, {col: c, oid: id, data: strip(x), by: meId() || '', at: stampNow()}); return raw.del(c, id); };
const isLockedForMe = x => !!(x && x.lock && meId() && x.lock !== meId());
function whoLine(x){ if (!x || !x.id) return ''; const h = x.hist || [], first = h.find(e => e.a === 'added');
 const bits = []; if (first && first.by) bits.push('Added by ' + mName(first.by) + ' ' + ago(first.at)); if (x.edBy && x.edAt && (!first || x.edAt !== first.at)) bits.push('last changed by ' + mName(x.edBy) + ' ' + ago(x.edAt));
 return bits.length || h.length ? '<details class="who"><summary>'+esc(bits.join(', ') || 'History')+'</summary>'+(h.length ? h.slice().reverse().map(e => '<div>'+esc(mName(e.by))+' '+esc(e.a)+' it, '+esc(ago(e.at))+'</div>').join('') : '')+'</details>' : ''; }
const binTitle = t => { const d = t.data || {}; return d.title || d.name || d.note || d.merchant || d.text || 'Entry'; };
const BINCOL = {chores:'Chore', spend:'Spending', bills:'Commitment', goals:'Savings goal', events:'Event', lists:'List', tax:'Tax receipt', upkeep:'House', rewards:'Reward', notes:'Note', pocket:'Pocket money', extras:'Extra chip-in', cats:'Category', members:'Family member', dishes:'Dish'};
function binForm(){ const items = S.trash.slice().sort((a, b) => (b.at||'').localeCompare(a.at||''));
 openSheet({title: 'Bin', body: '<p class="note" style="margin-top:0">Deleted entries stay here for 30 days. Restore puts them back exactly as they were.</p>' + (items.length ? items.map(t => '<div class="row"><div class="main"><div class="t">'+esc(binTitle(t))+'</div><div class="m">'+esc(BINCOL[t.col] || t.col)+' · deleted by '+esc(mName(t.by))+' '+esc(ago(t.at))+'</div></div><button type="button" class="btn ghost" data-restore="'+esc(t.id)+'">Restore</button></div>').join('') : '<div class="m" style="color:var(--muted)">The Bin is empty.</div>')}); }
const purgedNow = new Set();
function purgeBin(){ const cut = new Date(Date.now() - 30*864e5).toISOString(); (S.trash || []).filter(t => (t.at||'') < cut && !purgedNow.has(t.id)).forEach(t => { purgedNow.add(t.id); raw.del('trash', t.id); const f = t.data && t.data.file; if (f) setTimeout(() => delFile(f), 100); }); }
const settings = () => S.settings.find(s => s.id === 'home') || {};
const member = id => S.members.find(m => m.id === id);
function av(id, size){ const m = member(id); if (!m) return '<span class="av" style="background:var(--line);color:var(--muted)'+(size?';width:'+size+'px;height:'+size+'px':'')+'">?</span>'; if (m.pic === 'photo' && okPhoto(m.photo)) return '<span class="av avp" title="'+esc(m.name)+'"><img src="'+m.photo+'" alt=""></span>'; if (m.pic && AVMAP[m.pic]) return '<span class="av avp" title="'+esc(m.name)+'">'+AVMAP[m.pic][2]+'</span>'; return '<span class="av" title="'+esc(m.name)+'" style="background:'+esc(m.color||COLORS[0])+'">'+esc((m.name||'?').trim().charAt(0).toUpperCase())+'</span>'; }
const mName = id => (member(id) || {}).name || 'Anyone';
const ROLES = ['Husband','Wife','Child','Other'];
const ADULT = m => m && (m.email || m.role === 'Husband' || m.role === 'Wife');
// Kids view on a shared phone: this device acts as the child until a parent enters the PIN.
let kidId = (() => { try { return localStorage.getItem('rumah:kid') || ''; } catch(e) { return ''; } })();
const kidMode = () => !!kidId && !!S.members.find(x => x.id === kidId);
const meId = () => { if (kidMode()) return kidId; const m = user ? S.members.find(x => (x.email || '').toLowerCase() === user.email.toLowerCase()) : (DEMO ? S.members.find(ADULT) || S.members[0] : null); return m ? m.id : ''; };
const me = () => member(meId()) || null;
const spouse = () => S.members.find(m => m.id !== meId() && ADULT(m)) || null;
const isHome = x => (x.scope || 'home') === 'home';
const isMine = x => !isHome(x) && x.owner === meId();
const mineOrHome = x => isHome(x) || isMine(x);
// Who pays is separate from who it is for: a household item can be paid from someone's own money.
const payer = x => x.paidFrom || (isHome(x) ? 'home' : (x.owner || ''));
const fromPot = x => payer(x) === 'home';
const fromMe = x => !!meId() && payer(x) === meId();
const inScope = (x, sc) => sc === 'home' ? isHome(x) : sc === 'mine' ? isMine(x) : (!isHome(x) && x.owner === sc);
// "For" picker used by commitments, savings and spending. Personal items are private unless shared.
function scopeFields(x){ const sp = spouse(); const sc = x.scope || ui.scopeNew || 'home'; const can = !!meId();
 return field('For', '<select name="scope" id="scopeSel">'+opt('home','Household (both of us)', sc)+(can ? opt('mine','Just me' + (me() ? ' (' + me().name + ')' : ''), sc) : '')+'</select>') +
 '<label class="cb" id="shareRow"'+(sc === 'home' ? ' hidden' : '')+'><input type="checkbox" name="share" '+(x.scope === 'mine' && !x.priv ? 'checked' : '')+'> Let '+esc(sp ? sp.name : 'my spouse')+' see this</label>' +
 field('Paid from', '<select name="paidFrom">'+opt('home', 'Household pot', payer(x) || (sc === 'home' ? 'home' : meId()))+S.members.filter(ADULT).map(m => opt(m.id, m.id === meId() ? 'My own money ('+m.name+')' : m.name+'\'s own money', x.id ? payer(x) : (sc === 'home' ? 'home' : meId()))).join('')+'</select>') +
 (can ? '' : '<p class="note">Link yourself to a member under Household to add personal items.</p>'); }
function wireScope(){ const s = $('#scopeSel'), r = $('#shareRow'); if (s && r) s.onchange = () => { r.hidden = s.value === 'home'; }; }
function scopeData(f, x){ const scope = f.scope ? f.scope.value : 'home'; const paidFrom = f.paidFrom ? f.paidFrom.value : ''; return scope === 'home' ? {scope, owner: '', priv: false, paidFrom} : {scope, owner: x.owner && x.scope === 'mine' ? x.owner : meId(), priv: !f.share.checked, paidFrom}; }
// Save an edit; moves the item between shared and private storage when that changed.
function saveItem(c, x, d){ if (!x.id) return api.add(c, {...d, ex:false}); if (!!x.priv !== !!d.priv) { const full = {...strip(x), ...d}; api.del(c, x.id); return api.set(c, x.id, full); } return api.upd(c, x.id, d); }
const scopeTag = x => (isHome(x) ? '' : ' · ' + (x.owner === meId() ? (x.priv ? 'Just me, private' : 'Just me, shared') : esc(mName(x.owner)) + '\'s')) + (isHome(x) && payer(x) !== 'home' ? ' · paid by ' + esc(payer(x) === meId() ? 'me' : mName(payer(x))) : !isHome(x) && payer(x) === 'home' ? ' · from the pot' : '');

/* ---------- toast with undo ---------- */
const TICON = {ok:'<path d="M5 12.5l4.5 4.5L19 7.5"/>', err:'<path d="M12 7v6M12 17h.01"/><circle cx="12" cy="12" r="9"/>', info:'<path d="M12 11v6M12 7h.01"/><circle cx="12" cy="12" r="9"/>', busy:'<path d="M12 3a9 9 0 1 0 9 9"/>', heart:'<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>', party:'<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'};
const ERR_RE = /^(Could not|Not saved|Not allowed|Storage is full|Lost connection|No internet|Allow the|Sign-in is blocked|Drive permission|Google Drive did not|Choose the Drive|That |Use a photo)/;
// toast(msg, undoFn) or toast(msg, {undo, action:{label, fn}, icon:'ok'|'err'|'info'|'busy', ms}). Returns {update, close}.
// Tap to keep it open, swipe sideways to dismiss. Several stack.
function toast(msg, o){ if (typeof o === 'function') o = {undo: o}; o = o || {};
 const box = $('#toasts');
 // The same message twice shows once (it restarts the first one's timer instead of stacking).
 const same = [...box.querySelectorAll('.toast:not(.out)')].find(t => t._msg === msg && !o.undo); if (same && same._api) { same._api.update(msg, o); return same._api; }
 const el = document.createElement('div'); el._msg = msg; el.className = 'toast in'; el.setAttribute('role', 'status');
 let timer = null, hold = false, gone = false;
 const close = byYou => { if (gone) return; gone = true; clearTimeout(timer); el.classList.add('out'); setTimeout(() => el.remove(), 220); if (o.onClose) try { o.onClose(byYou === true); } catch(er) {} };
 const arm = ms => { clearTimeout(timer); const lf = el.querySelector('.life'); if (!ms) { if (lf) lf.remove(); return; } if (lf) lf.style.animationDuration = ms + 'ms'; if (!hold) timer = setTimeout(close, ms); el._ms = ms; el._t0 = Date.now(); };
 const draw = (m, p) => { const icon = p.icon || (ERR_RE.test(m) ? 'err' : 'ok'); el.className = 'toast ' + icon + (hold ? ' hold' : '');
  const acts = []; if (p.undo) acts.push(['Undo', p.undo]); if (p.action) acts.push([p.action.label, p.action.fn]);
  el.innerHTML = '<span class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round">'+TICON[icon]+'</svg></span><span class="msg">'+esc(m)+'</span>' + (acts.length ? '<span class="acts">'+acts.map((a,i) => '<button type="button" data-i="'+i+'">'+esc(a[0])+'</button>').join('')+'</span>' : '') + '<button type="button" class="x" aria-label="Dismiss">×</button>' + (icon === 'busy' ? '' : '<i class="life"></i>');
  el.querySelectorAll('.acts button').forEach(b => b.onclick = ev => { ev.stopPropagation(); acts[+b.dataset.i][1](); close(); });
  el.querySelector('.x').onclick = ev => { ev.stopPropagation(); close(true); };
  arm(p.ms !== undefined ? p.ms : icon === 'busy' ? 0 : (acts.length ? 7000 : 4500)); };
 draw(msg, o);
 el.addEventListener('click', () => { hold = !hold; el.classList.toggle('hold', hold); if (hold) clearTimeout(timer); else if (el._ms) timer = setTimeout(close, 2500); });
 let x0 = null, dx = 0;
 el.addEventListener('pointerdown', ev => { if (ev.target.closest('button')) return; x0 = ev.clientX; dx = 0; el.style.transition = 'none'; });
 el.addEventListener('pointermove', ev => { if (x0 === null) return; dx = ev.clientX - x0; if (Math.abs(dx) > 6) { el.style.transform = 'translateX(' + dx + 'px) rotate(' + dx/40 + 'deg)'; el.style.opacity = String(1 - Math.min(1, Math.abs(dx)/220)); } });
 const end = () => { if (x0 === null) return; x0 = null; el.style.transition = ''; if (Math.abs(dx) > 80) { el.style.transform = 'translateX(' + (dx > 0 ? 400 : -400) + 'px)'; close(true); } else { el.style.transform = ''; el.style.opacity = ''; } if (Math.abs(dx) > 6) el.addEventListener('click', e => e.stopImmediatePropagation(), {capture: true, once: true}); };
 el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
 box.appendChild(el); const all = box.querySelectorAll('.toast:not(.out)'); if (all.length > 3) all[0]._api.close();
 el._api = {update: (m, p) => { if (!gone) draw(m, p || {}); }, close}; return el._api; }

/* ---------- bottom sheet ---------- */
let sheetSubmit = null;
function openSheet({title, body, submit, onSubmit, onDelete, item, col}){
 const kidLock = kidMode() && item && item.id && !(['chores','wishes','notes'].includes(col) && item.by === meId()); const locked = isLockedForMe(item) || kidLock, canLock = item && item.id && col && TRACK.has(col) && meId() && !item.priv && !locked && !kidMode();
 if (locked) { body = '<div class="banner" style="margin-top:0">'+(kidLock ? 'Only Ayah or Mama can change this one.' : '🔒 Locked by '+esc(mName(item.lock))+'. Only '+esc(mName(item.lock))+' can change or delete it.')+'</div><fieldset disabled style="border:0;padding:0;margin:0;min-width:0">'+body+'</fieldset>'; submit = null; onSubmit = null; onDelete = null; }
 if (item && item.id) body += whoLine(item);
 if (canLock) { body += '<label class="cb lockcb"><input type="checkbox" name="lockme"'+(item.lock === meId() ? ' checked' : '')+'> 🔒 Lock it: only I can change or delete this</label>'; const inner = onSubmit; onSubmit = async f => { const r = inner ? await inner(f) : undefined; if (r === false) return false; const want = f.lockme && f.lockme.checked ? meId() : ''; if (want !== (item.lock || '')) setTimeout(() => api.upd(col, item.id, {lock: want}), 300); return r; }; }
 $('#sheetTitle').textContent = title; $('#sheetBody').innerHTML = body;
 $('#sheetFoot').innerHTML = (onDelete ? '<button type="button" class="btn danger" id="sheetDel">Delete</button>' : '') + (submit ? '<button class="btn" id="sheetOk">'+esc(submit)+'</button>' : '');
 sheetSubmit = onSubmit; $('#sheet').hidden = false;
 if (onDelete) { const b = $('#sheetDel'); b.onclick = () => { if (b.dataset.arm) { closeSheet(); onDelete(); } else { b.dataset.arm = 1; b.textContent = 'Tap again to delete'; } }; }
 const f = $('#sheetBody').querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file])'); if (f && matchMedia('(min-width:700px)').matches) f.focus();
}
function closeSheet(){ $('#sheet').hidden = true; sheetSubmit = null; }
$('#sheetClose').onclick = closeSheet; $('#scrim').onclick = closeSheet;
$('#sheetForm').addEventListener('submit', async e => { e.preventDefault(); if (!sheetSubmit) return; const f = e.target.elements; const ok = await sheetSubmit(f); if (ok !== false) closeSheet(); });
const opt = (v, l, sel) => '<option value="'+esc(v)+'"'+(String(v) === String(sel) ? ' selected' : '')+'>'+esc(l)+'</option>';
const memberOpts = (sel, anyone) => (anyone ? opt('', anyone, sel) : '') + S.members.map(m => opt(m.id, m.name, sel)).join('');
const field = (label, html) => '<label>'+label+'</label>'+html;
const inp = (name, val, attrs) => '<input name="'+name+'" value="'+esc(val ?? '')+'" '+(attrs||'')+'>';

/* ---------- forms ---------- */
function choreForm(c){ c = c || {freq:'weekly', due:today(), pts:1, who:''}; openSheet({item: c, col: 'chores', title: c.id ? 'Edit chore' : 'New chore', submit: 'Save', body:
 field('Chore', inp('title', c.title, 'required placeholder="e.g. Take out the rubbish" autocomplete="off"')) +
 '<div class="two"><div>'+field('Who', '<select name="who">'+memberOpts(c.who,'Anyone')+'</select>')+'</div><div>'+field('Repeats', '<select name="freq">'+Object.entries(FREQ).map(([k,v]) => opt(k,v,c.freq)).join('')+'</select>')+'</div></div>' +
 '<div class="two"><div>'+field('Next due', inp('due', c.due, 'type="date"'))+'</div><div>'+field('Points', inp('pts', c.pts, 'type="number" min="0" max="20" inputmode="numeric"'))+'</div></div>' +
 field('Details (optional)', '<textarea name="note" rows="2" placeholder="e.g. Use the blue cloth, fold towels in thirds">'+esc(c.note||'')+'</textarea>') + attachField(c.file, 'Photo (optional)') +
 '<label class="cb"><input type="checkbox" name="rotate" '+(c.rotate?'checked':'')+'> Take turns: pass to the next person when done</label>' +
 '<label class="cb"><input type="checkbox" name="verify" '+(c.verify?'checked':'')+'> Needs checking: points only after the person who set it approves</label>' +
 '<label class="cb"><input type="checkbox" name="needPhoto" '+(c.needPhoto?'checked':'')+'> Needs a photo to finish</label>' +
 '<label class="cb"><input type="checkbox" name="strict" '+(c.strict?'checked':'')+'> On time only: if missed, it counts as missed and does not carry over (e.g. solat)</label>' +
 '<div id="strictBy"'+(c.strict?'':' hidden')+'>'+field('Must be done by (optional)', inp('byTime', c.byTime, 'type="time"'))+'</div>' + (c.by && member(c.by) ? '<p class="note">Assigned by '+esc(mName(c.by))+'.</p>' : ''),
 onDelete: c.id ? () => { const prev = strip(c); api.del('chores', c.id); toast('Chore deleted', {undo: () => api.set('chores', c.id, prev), ms: 6000}); setTimeout(() => { if (!byId('chores', c.id)) delFile(c.file); }, 6500); } : null,
 onSubmit: async f => { const title = f.title.value.trim(); if (!title) { f.title.focus(); return false; } const d = {title, note: f.note.value.trim(), who: f.who.value, freq: f.freq.value, due: f.due.value || today(), pts: num(f.pts.value), rotate: f.rotate.checked, verify: f.verify.checked, needPhoto: f.needPhoto.checked, strict: f.strict.checked, byTime: f.strict.checked ? f.byTime.value : ''}; try { const nf = await getAtt(f, false); if (nf !== undefined) d.file = nf; } catch(e) { $('#attMsg').textContent = attachErr(e); return false; } if (!c.id || d.who !== c.who) { d.by = meId(); d.newFor = d.who && d.who !== meId() ? d.who : ''; } if (c.id) api.upd('chores', c.id, d); else api.add('chores', {...d, done: [], ex: false}); } });
 const getAtt = wireAttach(c.file); const sf = $('#sheetForm'); sf.strict.onchange = () => { $('#strictBy').hidden = !sf.strict.checked; }; }

// Photo-proof chores ask for a photo first, then finish.
function photoDone(c){ openSheet({title: 'Photo to finish: ' + c.title, submit: 'Done, send photo', body:
  '<p class="note" style="margin-top:0">This chore needs a photo of the finished job'+(c.verify ? ', then '+esc(mName(c.by) === 'Anyone' ? 'a parent' : mName(c.by))+' checks it' : '')+'.</p>' + attachField(null, 'Photo of the finished job'),
  onSubmit: async f => { const x = (f.attcam && f.attcam.files[0]) || (f.attfile && f.attfile.files[0]); if (!x) { $('#attMsg').textContent = 'Take or choose a photo first.'; return false; }
   try { const nf = await getAtt(f, false); completeChore(c, nf); } catch(e) { $('#attMsg').textContent = attachErr(e); return false; } } });
 const getAtt = wireAttach(null); }
function completeChore(c, photo){
 if (c.needPhoto && !photo) return photoDone(c);
 const prev = strip(c); const by = c.who || meId(); const full = Number(c.pts)||0, late = !!c.due && c.due < today(); const done = [...(c.done||[]), {d: today(), by, p: late ? full / 2 : full, due: c.due || today(), late, ...(photo ? {file: photo} : {}), ...(c.verify ? {pending: true} : {})}].slice(-1000);
 if (c.freq === 'once') api.upd('chores', c.id, {doneAt: today(), done});
 else { let who = c.who; if (c.rotate && S.members.length) { const i = S.members.findIndex(m => m.id === c.who); who = S.members[(i+1) % S.members.length].id; } api.upd('chores', c.id, {due: nextDue(c.due || today(), c.freq), done, who}); }
 const undo = () => api.set('chores', c.id, prev);
 if (c.verify) return toast('Done! Sent to ' + (member(c.by) ? mName(c.by) : 'a parent') + ' to check. Points come after they approve.', {icon: 'ok', undo, ms: 7000});
 // Kind words: a thank-you for every chore, and a bigger one when today's list is cleared.
 const t = today(); const left = S.chores.filter(x => x.id !== c.id && choreOpen(x) && (x.due || t) <= t).length;
 const name = member(by) ? member(by).name : ''; const pick = a => a[Math.floor(Math.random() * a.length)];
 if (!left) { const doneToday = S.chores.reduce((n, x) => n + (x.done || []).filter(e => e.d === t).length, 0) + 1;
  return toast(pick(['All done for today! Terima kasih, everyone. Rest well.', 'Today\'s list is clear. Thank you for looking after the home together.', 'Every chore done today. Well done, team. Time for teh tarik.']) + (doneToday > 1 ? ' (' + doneToday + ' jobs today)' : ''), {undo, icon: 'party', ms: 9000}); }
 const who = name ? name : 'you';
 toast(pick(['Terima kasih, ' + who + '! ' + c.title + ' is done.', 'Thank you, ' + who + '. One less thing today.', 'Nice work, ' + who + '! ' + left + ' more to go today.', 'Done and dusted. Thanks, ' + who + '!', 'Rajinnya, ' + who + '! ' + c.title + ' done.']), {undo, icon: 'heart'});
}

const myHM = at => { try { return new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).format(new Date(at)); } catch(e) { return ''; } };
const spTime = x => x.time || (x.hist && x.hist[0] && x.hist[0].at && myDay(x.hist[0].at) === x.date ? myHM(x.hist[0].at) : '');
const spKey = x => (x.date || '') + ' ' + (spTime(x) || '00:00') + ' ' + ((x.hist && x.hist[0] && x.hist[0].at) || x.edAt || '');
function spendForm(x){ x = x || {date: today(), cat: (S.cats[0]||{}).id || ''}; if (!S.cats.length) { catsForm(); toast('Add a budget category first'); return; } openSheet({item: x, col: 'spend', title: x.id ? 'Edit spending' : 'Add spending', submit:'Save', body:
 field('Amount (RM)', inp('amt', x.amt, 'inputmode="decimal" required placeholder="0.00"')) +
 '<div class="two"><div>'+field('Date', inp('date', x.date, 'type="date"'))+'</div><div>'+field('Time', inp('time', x.id ? spTime(x) : (x.time || nowHM()), 'type="time"'))+'</div></div>' +
 field('Category', '<select name="cat">'+S.cats.map(c => opt(c.id, c.name, x.cat)).join('')+'</select>') +
 field('What for', inp('note', x.note, 'placeholder="e.g. Lotus\'s weekly shop" autocomplete="off"')) +
 field('Paid by', '<select name="who">'+memberOpts(x.who || meId(),'Not set')+'</select>') + scopeFields(x) + attachField(x.file) + taxBlock(x),
 onDelete: x.id ? () => { const prev = strip(x), tr = x.taxId && byId('tax', x.taxId), tp = tr && strip(tr); api.del('spend', x.id); if (tr) api.del('tax', tr.id); toast(tr ? 'Removed, with its tax receipt' : 'Removed', {undo: () => { api.set('spend', x.id, prev); if (tp) api.set('tax', tr.id, tp); }, ms: 6000}); setTimeout(() => { if (!byId('spend', x.id)) delFile(x.file); }, 6500); } : null,
 onSubmit: async f => { const amt = num(f.amt.value); if (!amt) { f.amt.focus(); return false; } const d = {amt, date: f.date.value || today(), time: f.time.value || '', cat: f.cat.value, note: f.note.value.trim(), who: f.who.value, ...scopeData(f, x)};
  try { const nf = await getAtt(f, d.priv); if (nf !== undefined) d.file = nf; else if (x.file && !!x.file.priv !== !!d.priv) d.file = x.file; } catch(e) { $('#attMsg').textContent = attachErr(e); return false; }
  const tOn = f.tx && f.tx.checked;
  const cur = x.taxId && byId('tax', x.taxId), tid = tOn ? (cur ? cur.id : rid()) : ''; d.taxId = tid;
  let sid = x.id; if (sid) saveItem('spend', x, d); else sid = addWithId('spend', d);
  if (tOn) { const td = {amt: d.amt, date: d.date, cat: f.trel.value, merchant: d.note || catName(d.cat), who: f.twho.value, spendId: sid, scope: d.scope || 'home', owner: d.owner || '', priv: !!d.priv, file: d.file !== undefined ? d.file : (x.file || null)}; if (cur && (cur.file || {}).id !== (td.file || {}).id) td.drive = null;
   if (cur && !!cur.priv !== !!td.priv) saveItem('tax', cur, td); else if (cur) api.upd('tax', cur.id, td); else { api.set('tax', tid, {...td, ex: false, edBy: meId() || '', edAt: stampNow(), hist: histAdd(null, 'added')}); if (!x._inbox && !x._shop) toast('Saved, and filed under Money > Tax as ' + (RMAP[td.cat] || RMAP.other)[1].split(':')[0], {icon: 'ok'}); } setTimeout(() => copyPending(false), 800); }
  else if (cur) api.del('tax', cur.id);
  if (x._inbox) inboxDel(x._inbox); if (x._shop) { markBuys(unloggedBuys()); toast('Shop logged as one spending. Terima kasih!', {icon: 'ok'}); } } }); wireScope(); const getAtt = wireAttach(x.file); wireTax(x); }
function taxBlock(x){ const tr = x.taxId && byId('tax', x.taxId), g = tr ? tr.cat : reliefFor(catName(x.cat), x.note), on = tr ? true : !x.id && !!g && g !== 'donation';
 return '<label class="cb" style="margin-top:14px"><input type="checkbox" name="tx"'+(on ? ' checked' : '')+'> Tax relief: keep this as a tax receipt</label><div id="txBox"'+(on ? '' : ' hidden')+'><div class="two"><div>'+field('Relief type', '<select name="trel">'+RELIEF.map(r => opt(r[0], r[1], g || 'lifestyle')).join('')+'</select>')+'</div><div>'+field('Claimed by', '<select name="twho">'+memberOpts(tr ? tr.who : (x.who || meId()), 'Not set')+'</select>')+'</div></div><p class="note" style="margin-top:-4px">The photo above is the receipt. It is filed under Money &gt; Tax'+(driveCfg().root ? ' and copied to Google Drive' : '')+'.</p></div><div id="txMsg" class="note" style="color:var(--chili)"></div>'; }
function wireTax(x){ const f = $('#sheetForm'); if (!f.tx) return; let touched = !!x.id; f.tx.onchange = () => { touched = true; $('#txBox').hidden = !f.tx.checked; };
 const guess = () => { if (touched) return; const g = reliefFor(catName(f.cat.value), f.note.value); if (g && g !== 'donation') { f.trel.value = g; f.tx.checked = true; $('#txBox').hidden = false; } else { f.tx.checked = false; $('#txBox').hidden = true; } };
 let tm; f.cat.addEventListener('change', guess); f.note.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(guess, 400); }); }

// Category names are shared. Limits belong to the view: Household limits sit on the category, my own limits sit in my private money doc.
const limScope = () => ui.tab === 'money' && ui.scope === 'mine' ? 'mine' : ui.tab === 'money' && ui.scope && ui.scope !== 'home' ? 'other' : 'home';
function limOf(c, sc){ sc = sc || limScope(); return sc === 'mine' ? Number((myMoney.limits || {})[c.id]) || 0 : sc === 'other' ? 0 : Number(c.limit) || 0; }
function catsForm(){ const sc = limScope() === 'mine' ? 'mine' : 'home'; const rows = S.cats.map(c => '<div class="two" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr)"><input name="n_'+esc(c.id)+'" value="'+esc(c.name)+'" aria-label="Category name"><input name="l_'+esc(c.id)+'" value="'+esc(limOf(c, sc) || '')+'" inputmode="decimal" placeholder="No limit" aria-label="Monthly limit"></div>').join('<div style="height:8px"></div>');
 openSheet({title: sc === 'mine' ? 'My category limits' : 'Household category limits', submit:'Save', body:
 (S.cats.length ? '<p class="note">'+(sc === 'mine' ? 'These limits are only for your own money and only you see them. Household limits stay as they are.' : 'These limits are for the household pot. Each person sets their own under Mine.')+' Category names are shared by everyone. Clear a name to remove it.</p>' + rows : '<p class="note">No categories yet. Start with a typical Malaysian family set and change the limits, or add your own.</p><button type="button" class="btn ghost" id="typCats" style="width:100%;margin-top:10px">Add typical categories</button>') +
 field('Add a category', '<div class="two" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr)">'+inp('newn','','placeholder="e.g. Kids\' school"')+inp('newl','','inputmode="decimal" placeholder="Limit"')+'</div>'),
 onSubmit: f => { const ml = {...(myMoney.limits || {})}; let mlCh = false;
  S.cats.forEach(c => { const n = f['n_'+c.id].value.trim(), l = num(f['l_'+c.id].value); if (!n) { api.del('cats', c.id); if (c.id in ml) { delete ml[c.id]; mlCh = true; } return; }
   if (sc === 'mine') { if (n !== c.name) api.upd('cats', c.id, {name:n}); if (l !== limOf(c, 'mine')) { if (l) ml[c.id] = l; else delete ml[c.id]; mlCh = true; } }
   else if (n !== c.name || l !== (Number(c.limit)||0)) api.upd('cats', c.id, {name:n, limit:l}); });
  const nn = f.newn.value.trim(), nl = num(f.newl.value); if (nn) { const id = rid(); api.set('cats', id, {name: nn, limit: sc === 'mine' ? 0 : nl, order: S.cats.length, ex:false, edBy: meId() || '', edAt: stampNow()}); if (sc === 'mine' && nl) { ml[id] = nl; mlCh = true; } }
  if (mlCh) saveMyMoney({limits: ml}); } });
 const t = $('#typCats'); if (t) t.onclick = () => { TYPICAL.forEach((c,i) => api.add('cats', {name:c[0], limit:0, order:i, ex:false})); closeSheet(); toast('Added 8 categories with no limits. Tap Edit limits to set your own.'); };
}
const TYPICAL = [['Groceries',1200],['Eating out',500],['Petrol & tolls',450],['Utilities top-ups',150],['Kids & school',400],['Health',200],['Personal & clothes',300],['Other',300]];

function billForm(b, mk){ b = b || {kind:'Bill', day: 1}; const k = mk || (ui.tab === 'money' ? monthK(scopeView()) : ym(today())); const rf = (b.rcpt || {})[k]; openSheet({item: b, col: 'bills', title: b.id ? 'Edit commitment' : 'New commitment', submit:'Save', body:
 field('Name', inp('name', b.name, 'required placeholder="e.g. TNB electricity, car loan" autocomplete="off"')) +
 '<div class="two"><div>'+field('Monthly amount (RM)', inp('amt', b.amt, 'inputmode="decimal" placeholder="0.00"'))+'</div><div>'+field('Due day of month', inp('day', b.day, 'type="number" min="1" max="31" inputmode="numeric"'))+'</div></div>' +
 '<div class="two"><div>'+field('Type', '<select name="kind">'+KINDS.map(k => opt(k,k,b.kind)).join('')+'</select>')+'</div><div>'+field('Last payment (optional)', inp('ends', b.ends, 'type="month"'))+'</div></div>' +
 field('Tax relief (optional)', '<select name="brel">'+opt('', 'Not a tax relief', b.id ? (b.relief || '') : reliefFor(b.name))+RELIEF.filter(r => r[0] !== 'other').map(r => opt(r[0], r[1], b.id ? b.relief : reliefFor(b.name))).join('')+'</select>') +
 '<div id="saveGoalRow"'+(b.kind === 'Saving' ? '' : ' hidden')+'>'+tabungSel(b)+'<p class="note" style="margin-top:-4px">When you tick it paid each month, the amount is added to this goal.</p></div>' +
 '<div class="two"><div>'+field('Who pays', '<select name="who">'+memberOpts(b.who,'Not set')+'</select>')+'</div><div>'+field('Remind me', '<select name="remind">'+[[0,'On the day'],[1,'1 day before'],[3,'3 days before'],[5,'5 days before'],[7,'1 week before']].map(([v,l]) => opt(v,l,b.remind ?? 3)).join('')+'</select>')+'</div></div>' +
 scopeFields(b) + attachField(rf, 'Receipt for ' + mLabel(k) + ' (optional)') + '<p class="note">Household commitments are paid from the pot you both chip into. For loans, set the last payment month to see how many months are left.</p>',
 onDelete: b.id ? () => { const prev = strip(b); api.del('bills', b.id); toast('Removed', () => api.set('bills', b.id, prev)); } : null,
 onSubmit: async f => { const name = f.name.value.trim(); if (!name) { f.name.focus(); return false; } const d = {name, amt: num(f.amt.value), day: Math.min(31, Math.max(1, parseInt(f.day.value)||1)), kind: f.kind.value, ends: f.ends.value, who: f.who.value, remind: +f.remind.value, relief: f.brel.value, ...scopeData(f, b)}; d.goalId = d.kind === 'Saving' ? f.goalId.value : ''; if (d.goalId === 'new') d.goalId = newGoalFor(name, 0, d.paidFrom || 'home', ''); let nf; try { nf = await getAtt(f, d.priv); } catch(e) { $('#attMsg').textContent = attachErr(e); return false; }
  if (nf !== undefined) { const r = {...(b.rcpt || {})}; if (nf) r[k] = nf; else delete r[k]; d.rcpt = r; if (nf && !(b.paid || {})[k]) d.paid = {...(b.paid || {}), [k]: today()}; }
  saveItem('bills', b, b.id ? d : {paid:{}, ...d}); if (b.id && d.relief) { const tr = billTax(b, k); if (tr && nf !== undefined) api.upd('tax', tr.id, {file: nf, drive: null}); else if (!tr && (d.paid || b.paid || {})[k]) billToTax({...b, ...d}, k, true); } if (nf) toast('Receipt saved' + (!(b.paid || {})[k] ? ' and marked paid for ' + mLabel(k) : '')); } }); wireScope(); const getAtt = wireAttach(rf);
 const sf = $('#sheetForm'), sg = $('#saveGoalRow'); sf.kind.onchange = () => { sg.hidden = sf.kind.value !== 'Saving'; }; if (!b.id) { let picked = false; sf.brel.onchange = () => { picked = true; }; sf.name.addEventListener('change', () => { if (!picked) sf.brel.value = reliefFor(sf.name.value); }); } }
// A Saving commitment adds its amount to the linked goal when ticked paid, and takes it back when unticked.
// A commitment tagged with a relief files a tax receipt each month it is ticked paid, and removes it when unticked.
const billTax = (b, k) => S.tax.find(t => t.bill === b.id && t.k === k);
function billToTax(b, k, on){ if (!b.relief || b.priv) return; const tr = billTax(b, k);
 if (on && !tr) { api.add('tax', {amt: b.amt || 0, date: today(), cat: b.relief, merchant: b.name, who: b.who || meId() || '', bill: b.id, k, file: (b.rcpt || {})[k] || null, ex: false}); setTimeout(() => copyPending(false), 800); }
 if (!on && tr) api.del('tax', tr.id, true); }
function billToGoal(b, k, on){ const g = b.goalId && byId('goals', b.goalId); if (!g) return; const log = (g.log||[]).filter(l => !(l.bill === b.id && l.k === k)); const had = (g.log||[]).length !== log.length;
 if (on && !had) return api.upd('goals', g.id, {saved: Math.round(((g.saved||0) + (b.amt||0))*100)/100, log: [...log, {d: today(), a: b.amt||0, by: meId() || '', bill: b.id, k}].slice(-60)});
 if (!on && had) { const a = (g.log||[]).filter(l => l.bill === b.id && l.k === k).reduce((t, l) => t + (Number(l.a)||0), 0); return api.upd('goals', g.id, {saved: Math.max(0, Math.round(((g.saved||0) - a)*100)/100), log}); } }

function goalForm(g){ g = g || {saved:0}; openSheet({item: g, col: 'goals', title: g.id ? 'Edit goal' : 'New savings goal', submit:'Save', body:
 field('Saving for', inp('name', g.name, 'required placeholder="e.g. Emergency fund, Raya, Umrah" autocomplete="off"')) +
 '<div class="two"><div>'+field('Target (RM)', inp('target', g.target, 'inputmode="decimal"'))+'</div><div>'+field('Saved so far (RM)', inp('saved', g.saved, 'inputmode="decimal"'))+'</div></div>' +
 field('Reach it by (optional)', inp('by', g.by, 'type="month"')) + field('Kept where (optional)', inp('where', g.where, 'placeholder="e.g. ASB, Tabung Haji, FD"')) +
 (() => { const sb = saveBill(g); return '<div class="two"><div>'+field('Save each month (RM, optional)', inp('mamt', sb ? sb.amt : '', 'inputmode="decimal" placeholder="e.g. 200"'))+'</div><div>'+field('On day', inp('mday', sb ? sb.day : '', 'type="number" min="1" max="31" inputmode="numeric" placeholder="e.g. 25"'))+'</div></div><p class="note" style="margin-top:-4px">It shows in Commitments each month. Tick it when the money moves and it is added here.</p>'; })() + scopeFields(g),
 onDelete: g.id ? () => { const prev = strip(g); api.del('goals', g.id); toast('Goal removed', () => api.set('goals', g.id, prev)); } : null,
 onSubmit: f => { const name = f.name.value.trim(); if (!name) { f.name.focus(); return false; } const d = {name, target: num(f.target.value), saved: num(f.saved.value), by: f.by.value, where: f.where.value.trim(), ...scopeData(f, g)}; let gid = g.id; if (gid) saveItem('goals', g, d); else gid = addWithId('goals', {...d, log: []});
  const ma = num(f.mamt.value), md = Math.min(31, Math.max(1, parseInt(f.mday.value) || 25)), sb = saveBill(g.id ? g : {id: gid});
  if (ma && sb) api.upd('bills', sb.id, {amt: ma, day: md, name: 'Save for ' + name, scope: d.scope, owner: d.owner, priv: d.priv, paidFrom: d.paidFrom});
  else if (ma) api.add('bills', {name: 'Save for ' + name, amt: ma, day: md, kind: 'Saving', goalId: gid, ends: '', who: '', remind: 0, paid: {}, scope: d.scope, owner: d.owner, priv: d.priv, paidFrom: d.paidFrom, ex: false});
  else if (sb) api.del('bills', sb.id); } }); wireScope(); }
const saveBill = g => g && g.id ? S.bills.find(b => b.kind === 'Saving' && b.goalId === g.id) : null;

function depositForm(g){ openSheet({title:'Add to ' + g.name, submit:'Add', body:
 field('Amount (RM)', inp('amt','','inputmode="decimal" required placeholder="0.00"')) + '<label class="cb"><input type="checkbox" name="wd"> This is a withdrawal</label>',
 onSubmit: f => { let a = num(f.amt.value); if (!a) { f.amt.focus(); return false; } if (f.wd.checked) a = -a; const prev = strip(g); api.upd('goals', g.id, {saved: Math.max(0, Math.round(((g.saved||0)+a)*100)/100), log: [...(g.log||[]), {d: today(), a, by: meId()}].slice(-60)}); toast((a > 0 ? 'Added ' : 'Took out ') + rm2(Math.abs(a)) + (a > 0 && isHome(g) ? '. Terima kasih for saving together!' : ''), () => api.set('goals', g.id, prev)); } }); }

function groceryForm(x){ openSheet({title:'Edit item', submit:'Save', body:
 field('Item', inp('name', x.name, 'required')) + '<div class="two"><div>'+field('How much', inp('qty', x.qty, 'placeholder="e.g. 2 pack, 10kg"'))+'</div><div>'+field('Aisle', '<select name="aisle">'+AISLES.map(a => opt(a,a,x.aisle)).join('')+'</select>')+'</div></div>' +
 field('Status', '<select name="st">'+opt('need','Need to buy',x.st)+opt('low','Running low',x.st)+opt('ok','Have at home',x.st)+'</select>') +
 ((x.buys || []).length ? '<details class="who" open><summary>Price history ('+x.buys.length+')</summary>'+x.buys.slice().reverse().map((b, i) => '<div class="fl" style="display:flex;justify-content:space-between;gap:10px;padding:4px 0"><span>'+esc(dShort(b.d))+(b.shop ? ' · '+esc(b.shop) : '')+(b.n ? ' · '+b.n+' '+esc(b.unit||'') : '')+'</span><b>'+rmE(b.price)+' <button type="button" class="link" data-delbuy="'+(x.buys.length - 1 - i)+'" aria-label="Remove this price">✕</button></b></div>').join('')+'</details>' : ''),
 onDelete: () => delGrocery(x),
 onSubmit: f => { const name = f.name.value.trim(); if (!name) return false; api.upd('groceries', x.id, {name, qty: f.qty.value.trim(), aisle: f.aisle.value, st: f.st.value}); } });
 document.querySelectorAll('[data-delbuy]').forEach(b => b.onclick = () => { const i = +b.dataset.delbuy, nb = (x.buys || []).filter((_, j) => j !== i); api.upd('groceries', x.id, {buys: nb}); x = {...x, buys: nb}; b.closest('.fl').remove(); }); }

/* ---------- receipt files: shrunk on the phone, stored in Firestore in chunks (works offline) ---------- */
const CH = 700000, MAXB = 4500000;
const fileUrls = new Map(), demoFiles = new Map();
const safeUrl = u => /^https:\/\//.test(String(u||'')) ? String(u) : '';
const dataUrl = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(blob); });
const loadImg = blob => new Promise((ok, no) => { const u = URL.createObjectURL(blob); const i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 1000); }; i.onerror = () => { URL.revokeObjectURL(u); no({code:'unsupported_type'}); }; i.src = u; });
async function shrink(img, max, q){ const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth*sc); c.height = Math.round(img.naturalHeight*sc); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(img, 0, 0, c.width, c.height); return new Promise(ok => c.toBlob(ok, 'image/jpeg', q)); }
async function prepFile(file){ const type = file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : '');
 if (type === 'application/pdf') { if (file.size > MAXB) throw {code:'too_large'}; return {blob: file, type, thumb: ''}; }
 if (!type.startsWith('image/')) throw {code:'unsupported_type'};
 const img = await loadImg(file); let blob = await shrink(img, 2000, .82); if (blob.size > MAXB) blob = await shrink(img, 1400, .7);
 return {blob, type: 'image/jpeg', thumb: await dataUrl(await shrink(img, 160, .7))}; }
async function putFile(blob, type, name, thumb, priv){ const id = rid(); const FD = (i) => priv ? DP('files', i) : D('files', i);
 if (!fs) { demoFiles.set(id, blob); return {id, type, name, n: 0, thumb}; }
 const b64 = (await dataUrl(blob)).split(',')[1]; const n = Math.ceil(b64.length / CH); const b = FB.writeBatch(fs);
 for (let i = 0; i < n; i++) b.set(FD(id + '_' + i), {d: b64.slice(i*CH, (i+1)*CH), i, n});
 guard(b.commit()); fileUrls.set(id, URL.createObjectURL(blob)); return {id, type, name, n, thumb, ...(priv ? {priv: true} : {})}; }
async function getFileUrl(f){ if (!f || !f.id) return ''; if (fileUrls.has(f.id)) return fileUrls.get(f.id);
 let blob = demoFiles.get(f.id);
 if (!blob && fs) { const parts = []; for (let i = 0; i < (f.n||0); i++) { const s = await FB.getDoc(f.priv ? DP('files', f.id + '_' + i) : D('files', f.id + '_' + i)); if (!s.exists()) throw {code:'missing'}; parts.push(s.data().d); }
  const bin = atob(parts.join('')); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); blob = new Blob([u8], {type: f.type}); }
 if (!blob) return ''; const u = URL.createObjectURL(blob); fileUrls.set(f.id, u); return u; }
const fileRefs = f => !f || !f.id ? 0 : S.spend.filter(x => x.file && x.file.id === f.id).length + S.tax.filter(x => x.file && x.file.id === f.id).length + S.bills.filter(b => Object.values(b.rcpt || {}).some(r => r && r.id === f.id)).length;
function delFile(f){ if (!f || !f.id) return; if (fileRefs(f)) return; if ((S.trash || []).some(t => t.data && t.data.file && t.data.file.id === f.id)) return; if (!fs) { demoFiles.delete(f.id); return; } for (let i = 0; i < (f.n||0); i++) guard(FB.deleteDoc(f.priv ? DP('files', f.id + '_' + i) : D('files', f.id + '_' + i))); }
function fileName(r){ return ((r.date || '') + ' ' + (r.merchant || (RMAP[r.cat] || RMAP.other)[1]) + ' RM' + r.amt).replace(/[\\/:*?"<>|]/g, '-').slice(0, 120) + (String(r.file.type) === 'application/pdf' ? '.pdf' : '.jpg'); }
// Share sheet on phones (pick Google Drive, WhatsApp, Files...), download elsewhere.
async function shareFile(r){ try { const u = await getFileUrl(r.file); const blob = await (await fetch(u)).blob(); const file = new File([blob], fileName(r), {type: r.file.type});
 if (navigator.canShare && navigator.canShare({files: [file]})) { try { await navigator.share({files: [file], title: file.name}); } catch(e) {} return; }
 const a = document.createElement('a'); a.href = u; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); } catch(e) { toast('Could not open the file. Go online once so it can download.'); } }

/* ---------- receipt photo or PDF on spending and commitments ---------- */
const CAM = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
const CLIP = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L14 7"/></svg>';
function attachField(f, label){ return '<label>'+esc(label || 'Receipt (optional)')+'</label><div class="attach">' +
 (f ? '<button type="button" class="thumb big" id="attOpen">'+(f.thumb ? '<img src="'+esc(f.thumb)+'" alt="Receipt">' : 'PDF')+'</button>' : '') +
 '<label class="btn ghost att">'+CAM+'<span>'+(f ? 'Retake' : 'Take photo')+'</span><input type="file" name="attcam" accept="image/*" capture="environment" hidden></label>' +
 '<label class="btn ghost att">'+CLIP+'<span>'+(f ? 'Replace' : 'Upload photo/PDF')+'</span><input type="file" name="attfile" accept="image/*,application/pdf" hidden></label>' +
 (f ? '<button type="button" class="link" id="attDel" style="color:var(--chili)">Remove</button>' : '') + '</div><div class="note" id="attMsg"></div>'; }
// Wires the preview, the chosen-file name, and remove. Returns a getter for the form's submit.
function wireAttach(f){ let removed = false; const msg = $('#attMsg');
 document.querySelectorAll('.attach input[type=file]').forEach(i => i.onchange = () => { const x = i.files[0]; if (x) { msg.textContent = 'Attached: ' + x.name; document.querySelectorAll('.attach input[type=file]').forEach(o => { if (o !== i) o.value = ''; }); } });
 const o = $('#attOpen'); if (o) o.onclick = async () => { try { const u = await getFileUrl(f); if (u) window.open(u, '_blank'); } catch(e) { toast('Could not open the file. Go online once so it can download.'); } };
 const d = $('#attDel'); if (d) d.onclick = () => { removed = true; d.closest('.attach').querySelectorAll('.thumb').forEach(t => t.remove()); d.remove(); msg.textContent = 'Receipt will be removed when you save.'; };
 return async (form, priv) => { const x = (form.attcam && form.attcam.files[0]) || (form.attfile && form.attfile.files[0]);
  if (x) { msg.textContent = 'Preparing ' + x.name + '...'; const p = await prepFile(x); const nf = await putFile(p.blob, p.type, x.name, p.thumb, priv); if (f) delFile(f); return nf; }
  if (removed) { if (f) delFile(f); return null; } return undefined; }; }
const attachErr = e => e && e.code === 'too_large' ? 'That PDF is over 4.5 MB. Try a photo of it instead.' : e && e.code === 'unsupported_type' ? 'Use a photo (JPG, PNG) or a PDF.' : 'Could not read that file. Try again.';
const clipMark = f => f ? '<span class="clip" title="Has receipt">'+CLIP+'</span>' : '';

/* ---------- automatic copy of receipts to the shared Google Drive folder ----------
   Uses the drive.file permission: the app only sees the folder each person picks once, and files it made. */
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
let gTok = null, gTokExp = 0, tokenClient = null, driveBusy = false;
const driveCfg = () => settings().drive || {};
const pickedKey = () => 'rumah:drivePicked:' + (user ? user.email : 'demo');
const pickedHere = () => { try { return localStorage.getItem(pickedKey()) === driveCfg().root; } catch(e) { return false; } };
const driveAvail = () => !!(googleClientId && user && !DEMO);
const driveReady = () => driveAvail() && !!driveCfg().root && pickedHere();
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
let gisP = null;
function loadGoogle(){ return gisP || (gisP = Promise.all([loadScript('https://accounts.google.com/gsi/client'), loadScript('https://apis.google.com/js/api.js')]).catch(e => { gisP = null; throw e; })); }
// Must be called straight from a tap: the first time, Google shows a small permission window.
function getToken(){ if (gTok && Date.now() < gTokExp) return Promise.resolve(gTok);
 if (!window.google || !google.accounts) return Promise.reject({code:'not_loaded'});
 return new Promise((ok, no) => {
  if (!tokenClient) tokenClient = google.accounts.oauth2.initTokenClient({client_id: googleClientId, scope: DRIVE_SCOPE, callback: () => {}});
  tokenClient.callback = r => { if (r.error) return no({code: r.error}); gTok = r.access_token; gTokExp = Date.now() + (Number(r.expires_in || 3600) - 120) * 1000; ok(gTok); };
  tokenClient.error_callback = e => no({code: e && e.type || 'popup'});
  tokenClient.requestAccessToken({prompt: '', login_hint: user ? user.email : undefined}); }); }
function pickFolder(){ const tp = getToken();
 return tp.then(tok => new Promise((ok, no) => gapi.load('picker', {callback: () => {
  const P = google.picker; const mine = new P.DocsView(P.ViewId.FOLDERS).setSelectFolderEnabled(true).setIncludeFolders(true).setMimeTypes('application/vnd.google-apps.folder').setParent('root');
  const shared = new P.DocsView(P.ViewId.FOLDERS).setSelectFolderEnabled(true).setIncludeFolders(true).setMimeTypes('application/vnd.google-apps.folder').setOwnedByMe(false);
  new P.PickerBuilder().setTitle('Choose the receipts folder').addView(mine).addView(shared).setOAuthToken(tok).setDeveloperKey(firebaseConfig.apiKey).setAppId(firebaseConfig.messagingSenderId)
   .setCallback(d => { if (d.action === P.Action.PICKED) { const f = d.docs[0]; ok({root: f.id, name: f.name, url: f.url || 'https://drive.google.com/drive/folders/' + f.id}); } else if (d.action === P.Action.CANCEL) no({code:'cancel'}); }).build().setVisible(true); }, onerror: () => no({code:'not_loaded'}) }))); }
async function chooseDriveFolder(){ try { const f = await pickFolder(); try { localStorage.setItem('rumah:drivePicked:' + user.email, f.root); } catch(e) {}
  api.set('settings', 'home', {...strip(settings()), drive: {...driveCfg(), ...f, ...(f.root !== driveCfg().root ? {sel: '', mem: ''} : {})}}); toast('Receipts will copy to ' + f.name); setTimeout(render, 100); copyPending(true); }
 catch(e) { if (e.code !== 'cancel') toast(driveErr(e)); } }
function driveErr(e){ const c = e && e.code; return c === 'not_loaded' ? 'Google Drive did not load. Check your connection.' : c === 'popup_closed' || c === 'popup_failed_to_open' || c === 'popup' ? 'Allow the Google window to open, then try again.' : c === 'access_denied' ? 'Drive permission was not given.' : c === 'nofolder' ? 'Choose the Drive folder again on this phone (Household).' : 'Could not copy to Google Drive' + (c ? ' (' + c + ')' : '') + '.'; }
async function driveUpload(tok, blob, type, name){
 const meta = {name, parents: [driveCfg().root], mimeType: type};
 const fd = new FormData(); fd.append('metadata', new Blob([JSON.stringify(meta)], {type: 'application/json'})); fd.append('file', blob);
 const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink', {method: 'POST', headers: {Authorization: 'Bearer ' + tok}, body: fd});
 if (res.status === 401) { gTok = null; throw {code:'expired'}; }
 if (res.status === 404 || res.status === 403) { try { localStorage.removeItem(pickedKey()); } catch(e) {} throw {code:'nofolder'}; }
 if (!res.ok) throw {code: 'http_' + res.status};
 const j = await res.json(); return {id: j.id, url: safeUrl(j.webViewLink) || 'https://drive.google.com/file/d/' + j.id + '/view'}; }
async function copyOne(tok, r, blob){ if (!blob) blob = await (await fetch(await getFileUrl(r.file))).blob();
 const g = await driveUpload(tok, blob, r.file.type, fileName(r)); api.upd('tax', r.id, {drive: g}); return g; }
const pendingDrive = () => S.tax.filter(r => !r.priv && r.file && !r.drive && !r.file.drive && !r.file.pv && !r.ex);
// interactive: true only when called from a tap (may show the Google window).
async function copyPending(interactive){ if (!driveReady() || driveBusy || !navigator.onLine) return; const list = pendingDrive(); if (!list.length) return;
 if (!interactive && !(gTok && Date.now() < gTokExp)) return;
 driveBusy = true; let n = 0;
 try { const tok = await getToken(); for (const r of list) { try { await copyOne(tok, r); n++; } catch(e) { if (e.code === 'nofolder' || e.code === 'expired') throw e; } } if (n) toast('Copied ' + n + ' receipt' + (n === 1 ? '' : 's') + ' to Google Drive'); }
 catch(e) { if (interactive) toast(driveErr(e)); }
 finally { driveBusy = false; render(); } }
addEventListener('online', () => copyPending(false));

function receiptForm(r){ r = r || {date: today(), cat: 'lifestyle'};
 openSheet({item: r, col: 'tax', title: r.id ? 'Tax receipt' : 'Add tax receipt', submit: r.id ? 'Save' : 'Save receipt', body:
 (r.file ? '<div style="margin:4px 0 8px">'+(String(r.file.type).startsWith('image/') ? '<a id="rOpen" href="#" ><img id="rImg" src="'+esc(r.file.thumb||'')+'" alt="Receipt" style="max-height:260px;min-width:80px;border-radius:12px;background:var(--card)"></a>' : '<button type="button" class="btn ghost" id="rOpenPdf">Open '+esc(r.file.name || 'PDF')+'</button>')+'</div><p style="margin:0 0 6px"><button type="button" class="link" id="rShare">Save or share this receipt (Google Drive, WhatsApp...)</button></p>' : '') +
 (r.drive && safeUrl(r.drive.url) ? '<p style="margin:0 0 6px"><a class="link" href="'+esc(safeUrl(r.drive.url))+'" target="_blank" rel="noopener">Open the copy in Google Drive</a></p>' : '') +
 field(r.file ? 'Replace photo or PDF' : 'Photo or PDF of the receipt', '<input type="file" name="file" accept="image/*,application/pdf">') +
 '<div class="two"><div>'+field('Amount (RM)', inp('amt', r.amt, 'inputmode="decimal" required placeholder="0.00"'))+'</div><div>'+field('Date', inp('date', r.date, 'type="date"'))+'</div></div>' +
 field('Relief category', '<select name="cat">'+RELIEF.map(x => opt(x[0], x[1], r.cat)).join('')+'</select>') +
 field('Shop or provider', inp('merchant', r.merchant, 'placeholder="e.g. Popular, Klinik Mediviron" autocomplete="off"')) +
 field('Claimed by', '<select name="who">'+memberOpts(r.who,'Not set')+'</select>') +
 (r.spendId && byId('spend', r.spendId) ? '<p class="note">Also in spending, so it counts in the budget. Changes to the amount or date update both.</p>' : r.bill ? '<p class="note">From the commitment '+esc((byId('bills', r.bill) || {}).name || '')+' ('+esc(mLabel(r.k || ''))+').</p>' : S.cats.length ? '<label class="cb"><input type="checkbox" name="inb"> Also log it as spending in the budget</label><div id="inbBox" hidden>'+field('Budget category', '<select name="scat">'+S.cats.map(c => opt(c.id, c.name, '')).join('')+'</select>')+'</div><p class="note" style="margin-top:0">Leave it off for EPF, SOCSO, PRS and anything paid outside the household budget.</p>' : '') +
 '<div id="upmsg" class="note"></div>',
 onDelete: r.id ? () => { const sp = r.spendId && byId('spend', r.spendId); if (sp) api.upd('spend', sp.id, {taxId: ''}); api.del('tax', r.id); delFile(r.file); toast(sp ? 'Tax receipt removed. The spending stays.' : 'Receipt deleted'); } : null,
 onSubmit: async f => { const amt = num(f.amt.value); if (!amt) { f.amt.focus(); return false; } const d = {amt, date: f.date.value || today(), cat: f.cat.value, merchant: f.merchant.value.trim(), who: f.who.value};
  const file = f.file && f.file.files[0];
  const tokP = file && driveReady() && navigator.onLine && !(kTaxPend && kTaxPend.priv) ? getToken() : null; if (tokP) tokP.catch(() => {});
  if (file) { $('#upmsg').textContent = 'Preparing ' + file.name + '...'; $('#sheetOk').disabled = true;
   try { const p = await prepFile(file); d.file = await putFile(p.blob, p.type, file.name, p.thumb); d.blob = p.blob; if (r.file && fileRefs(r.file) <= 1) setTimeout(() => delFile(r.file), 3000); }
   catch(e) { $('#sheetOk').disabled = false; $('#upmsg').textContent = e && e.code === 'too_large' ? 'That PDF is over 4.5 MB. Try a photo of it instead.' : e && e.code === 'unsupported_type' ? 'Use a photo (JPG, PNG) or a PDF.' : 'Could not read that file. Try again.'; return false; } }
  const blob = d.blob; delete d.blob; if (d.file) d.drive = null; const id = r.id || rid();
  const sp = r.spendId && byId('spend', r.spendId);
  if (sp) api.upd('spend', sp.id, {amt: d.amt, date: d.date, ...(d.file ? {file: d.file} : {})});
  else if (f.inb && f.inb.checked) { d.spendId = addWithId('spend', {amt: d.amt, date: d.date, time: d.date === today() ? nowHM() : '', cat: f.scat.value, note: d.merchant || (RMAP[d.cat] || RMAP.other)[1].split(':')[0], who: d.who || meId() || '', scope: 'home', owner: '', priv: false, paidFrom: 'home', file: d.file || r.file || null, taxId: id}); }
  if (r.id) api.upd('tax', r.id, d); else api.set('tax', id, {...d, ex:false});
  if (tokP && blob) { const tt = toast('Receipt saved. Copying to Google Drive...', {icon:'busy'}); const go = () => tokP.then(tok => copyOne(tok, {...r, ...d, id}, blob)).then(g => tt.update('Copied to Google Drive', {action: {label:'Open', fn: () => window.open(g.url, '_blank')}}), e => tt.update(driveErr(e) + ' It will copy later.', {icon:'err', action: {label:'Retry', fn: () => copyPending(true)}})); go(); }
  else toast(file && driveCfg().root ? 'Receipt saved. It will copy to Google Drive when you are online.' : 'Receipt saved'); } });
 if (r.file) { const show = async () => { try { return await getFileUrl(r.file); } catch(e) { toast('This receipt has not downloaded yet. Go online once.'); return ''; } };
  const img = $('#rImg'); if (img) show().then(u => { if (u && $('#rImg') === img) img.src = u; });
  const ro = $('#rOpen'); if (ro) ro.onclick = async e => { e.preventDefault(); const u = await show(); if (u) window.open(u, '_blank'); };
  const rp = $('#rOpenPdf'); if (rp) rp.onclick = async () => { const u = await show(); if (u) window.open(u, '_blank'); };
  $('#rShare').onclick = () => shareFile(r); }
 const fm = $('#sheetForm'); if (fm.inb) fm.inb.onchange = () => { $('#inbBox').hidden = !fm.inb.checked; }; }

/* ---------- privacy screen for amounts ---------- */
const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/></svg>';
function toggleMoney(){ hideMoney = !hideMoney; try { localStorage.setItem('rumah:hideMoney', hideMoney ? '1' : '0'); } catch(e) {} render(); toast(hideMoney ? 'Amounts hidden' : 'Amounts showing', {icon:'info', ms: 2000}); }

/* ---------- day / night ---------- */
const THEME_ICON = {auto:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>', light:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>', dark:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>'};
const themePref = () => { try { return localStorage.getItem('rumah:theme') || 'auto'; } catch(e) { return 'auto'; } };
const themeName = () => ({auto:'Auto (follows phone)', light:'Day', dark:'Night'})[themePref()];
function applyTheme(){ const t = themePref(); if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
 const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#7f4a37' : '#c97a5b'; }
function setTheme(t){ try { localStorage.setItem('rumah:theme', t); } catch(e) {} applyTheme(); render(); }
function cycleTheme(){ const order = ['auto','light','dark']; setTheme(order[(order.indexOf(themePref()) + 1) % 3]); toast('Theme: ' + themeName(), {icon:'info', ms: 2500}); }
applyTheme(); try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch(e) {}

// Own photo: cropped to a square and shrunk to 192px JPEG (about 10 KB), kept on the member record.
const okPhoto = p => typeof p === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(p) && p.length < 120000;
async function squarePhoto(file, S2 = 192, q = 0.82){ const url = URL.createObjectURL(file); try { const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }); const c = document.createElement('canvas'); c.width = c.height = S2; const k = Math.min(img.naturalWidth, img.naturalHeight), sx = (img.naturalWidth - k) / 2, sy = (img.naturalHeight - k) / 3; c.getContext('2d').drawImage(img, sx, Math.max(0, sy), k, k, 0, 0, S2, S2); return c.toDataURL('image/jpeg', q); } finally { URL.revokeObjectURL(url); } }
// Picture picker: the first letter in their colour, or one of the drawn family pictures.
const picGrid = m => '<div class="avgrid" data-for="'+esc(m.id)+'"><button type="button" class="'+(m.pic && AVMAP[m.pic] ? '' : 'on')+'" data-pic="" aria-label="First letter"><span class="av" style="background:'+esc(m.color||COLORS[0])+'">'+esc((m.name||'?').trim().charAt(0).toUpperCase())+'</span></button>'+AVATARS.map(a => '<button type="button" class="'+(m.pic === a[0] ? 'on' : '')+'" data-pic="'+a[0]+'" aria-label="'+esc(a[1])+'" title="'+esc(a[1])+'"><span class="av avp">'+a[2]+'</span></button>').join('')+(okPhoto(m.photo) ? '<button type="button" class="'+(m.pic === 'photo' ? 'on' : '')+'" data-pic="photo" aria-label="Own photo"><span class="av avp"><img src="'+m.photo+'" alt=""></span></button>' : '')+'<label class="avup" title="Upload a photo"><input type="file" accept="image/*" hidden data-photo-for="'+esc(m.id)+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg><span>Upload</span></label></div>';
function wirePics(){ document.querySelectorAll('#sheetBody [data-photo-for]').forEach(i => i.onchange = async () => { const f = i.files[0], id = i.dataset.photoFor; if (!f) return; try { const p = await squarePhoto(f); if (!okPhoto(p)) throw 0; api.upd('members', id, {pic: 'photo', photo: p}); const g = i.closest('.avgrid'); g.querySelectorAll('button').forEach(x => x.classList.remove('on')); let b = g.querySelector('[data-pic=photo]'); if (!b) { b = document.createElement('button'); b.type = 'button'; b.dataset.pic = 'photo'; b.setAttribute('aria-label', 'Own photo'); i.closest('label').before(b); } b.className = 'on'; b.innerHTML = '<span class="av avp"><img src="'+p+'" alt=""></span>'; wirePics(); setTimeout(() => { const t = document.querySelector('#sheetBody [data-avt="'+id+'"]'); if (t) t.innerHTML = av(id); }, 300); toast('Photo saved', {icon: 'ok'}); } catch(e) { toast('Could not read that photo. Try a JPG or PNG.'); } i.value = ''; });
 document.querySelectorAll('#sheetBody .avgrid button').forEach(b => b.onclick = () => { const g = b.closest('.avgrid'), id = g.dataset.for, m = member(id); if (!m) return; api.upd('members', id, {pic: b.dataset.pic}); g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); const t = document.querySelector('#sheetBody [data-avt="'+id+'"]'); if (t) t.innerHTML = av(id); }); 
 document.querySelectorAll('#sheetBody [data-avt]').forEach(t => t.onclick = () => { const g = document.querySelector('#sheetBody .avgrid[data-for="'+t.dataset.avt+'"]'); if (!g) return; const open = g.hidden; document.querySelectorAll('#sheetBody .avgridw .avgrid').forEach(x => { x.hidden = true; }); g.hidden = !open; }); }
function meForm(){ const m = me();
 openSheet({title: m ? m.name : 'Me', submit: m ? 'Save' : '', body:
 (m ? '<label>My picture</label>' + picGrid(m) : '') +
 (me() ? '<label>My money ('+esc(me().name)+')</label><div class="two"><div>'+field('Take-home income (RM), private', inp('myinc', myMoney.income, 'inputmode="decimal" placeholder="After EPF, SOCSO, PCB"'))+'</div><div>'+field('Regular chip-in each month (RM)', inp('mychip', me().chip, 'inputmode="decimal" placeholder="Each month"'))+'</div></div>'+field('My payday (day of the month), private', inp('mypay', myMoney.payDay || '', 'inputmode="numeric" placeholder="Empty = my month starts on the 1st"'))+'<p class="note">With a payday set, the app asks if your pay has arrived. Your tap closes your old month and starts the new one. The household pot always starts on the 1st.</p>'+field('I transfer my chip-in on day', inp('mychipday', me().chipDay, 'inputmode="numeric" placeholder="e.g. 25 (payday)"'))+(me().role === 'Husband' && spouse() ? '<div class="two"><div>'+field('Nafkah to '+esc(spouse().name)+' (RM)', inp('mynaf', me().nafkah, 'inputmode="decimal" placeholder="Each month"'))+'</div><div>'+field('Paid on day', inp('mynafday', me().nafkahDay, 'inputmode="numeric" placeholder="e.g. 25"'))+'</div></div><p class="note">Nafkah is hers alone. When you tick it paid, it counts in '+esc(spouse().name)+'\'s own income, not the household pot. She sees the amount you pay her.</p>' : '')+'<p class="note">Only you can see your income. Your chip-in is shown to both of you and funds the household pot.</p>' + zakatFields() : '') +
 (m ? '' : '<p class="note">Link yourself to a member under Household to set your own money.</p>') +
 '<label>Auto-log payments</label><div class="row" style="border:0;padding-top:0"><div class="main"><div class="m">'+(myMoney.payKey ? 'Set up on this account. Bank and e-wallet payments land in Payments to log.' : 'Log bank and e-wallet payments from their notifications.')+'</div></div><button type="button" class="btn ghost" data-act="payalerts">'+(myMoney.payKey ? 'Open' : 'Set up')+'</button></div>' +
 '<label>Look</label><div class="chips" style="margin-bottom:0">'+[['auto','Auto'],['light','Day'],['dark','Night']].map(([v,l]) => '<button type="button" class="chip'+(themePref()===v?' on':'')+'" data-themeset="'+v+'">'+THEME_ICON[v]+l+'</button>').join('')+'</div><p class="note">Auto follows your phone\'s dark mode. Saved on this phone only.</p>' +
 '<p class="note">'+(user ? 'Signed in as '+esc(user.email)+'. Everything syncs between your phones and works offline.' : 'Demo mode: changes stay in this browser only.')+'</p>' +
 ('Notification' in window ? '<label>Phone notifications</label><div class="row" style="border:0;padding-top:0"><div class="main"><div class="t">'+(Notification.permission === 'granted' ? 'On for this phone' : 'Off')+'</div><div class="m">Get a nudge when someone assigns you a chore.</div></div>'+(Notification.permission === 'granted' ? '' : '<button type="button" class="btn ghost" data-act="notify">Turn on</button>')+'</div>' : '') +
 '<p class="note">To install: open this page in Chrome on Android and tap Install app (or menu, Add to Home screen). On iPhone, open it in Safari, tap Share, then Add to Home Screen.</p>' +
 '<label>Household</label><div class="row" style="border:0;padding-top:0"><div class="main"><div class="t">'+esc(settings().name || 'Our home')+'</div><div class="m">Family members, kids view, Bin, receipts folder.</div></div><button type="button" class="btn ghost" data-act="settings">Open</button></div>' +
 (user ? '<div style="border-top:1px solid var(--line);margin-top:16px;padding-top:14px"><button type="button" class="btn ghost" id="meSignOut" style="width:100%">Sign out</button><p class="note" style="text-align:center">Your home stays as it is; sign in again any time.</p></div>' : ''),
 onSubmit: f => {
  if (f.myinc && me()) { const inc = num(f.myinc.value), chip = num(f.mychip.value); const pp = payDayPatch(Math.min(31, Math.max(0, Math.round(num(f.mypay.value)))) || 0); if (inc !== (myMoney.income||0) || 'payDay' in pp) saveMyMoney({income: inc, ...pp}); if ('payDay' in pp) { ui.month = null; toast(pp.payDay ? 'Your own month now starts when your pay arrives, around day ' + pp.payDay + '.' : 'Your own month starts on the 1st again.', {icon: 'ok'}); } if (chip !== (me().chip||0)) api.upd('members', me().id, {chip}); const cd = Math.min(31, Math.max(0, Math.round(num(f.mychipday.value)))) || 0; if (cd !== (me().chipDay||0)) api.upd('members', me().id, {chipDay: cd});
   if (f.mynaf) { const na = num(f.mynaf.value), nd = Math.min(31, Math.max(0, Math.round(num(f.mynafday.value)))) || 0; if (na !== (me().nafkah||0) || nd !== (me().nafkahDay||0) || (na && me().nafkahTo !== spouse().id)) api.upd('members', me().id, {nafkah: na, nafkahDay: nd, nafkahTo: na ? spouse().id : ''}); }
   saveZakat(f); }
 } });
 const f = $('#sheetForm').elements; wirePics();
 if (f.zon) { f.zon.onchange = () => { $('#zbox').hidden = !f.zon.checked; }; f.zst.onchange = () => { const n = NISAB.find(x => x[0] === f.zst.value); f.znis.value = n && n[1] ? n[1] : ''; }; }
}
function settingsForm(){ const s = settings();
 openSheet({title:'Household', submit:'Save', body:
 field('Household name', inp('hname', s.name, 'placeholder="e.g. Rumah Akeep"')) +
 '<label>Family members</label>' + (S.members.length ? S.members.map(m => '<div class="row" style="flex-wrap:wrap"><button type="button" class="avt" data-avt="'+esc(m.id)+'" aria-label="Change '+esc(m.name)+'\'s picture">'+av(m.id)+'</button><div class="avgridw" style="flex-basis:100%;order:9">'+picGrid(m).replace('<div class="avgrid"', '<div class="avgrid" hidden')+'</div><div class="main" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,8em);gap:8px"><input name="mn_'+esc(m.id)+'" value="'+esc(m.name)+'" aria-label="Name"><select name="mr_'+esc(m.id)+'" aria-label="Role">'+opt('', 'Role', m.role || '')+ROLES.map(r => opt(r, r, m.role)).join('')+'</select><input name="me_'+esc(m.id)+'" value="'+esc(m.email)+'" type="email" placeholder="Google email they sign in with" aria-label="Google email" style="grid-column:1/-1"'+(m.role === 'Child' ? ' hidden' : '')+'><label class="mini"><span>Birthday'+(m.bday ? ' <span class="m">· '+esc(ageTxt(m))+'</span>' : '')+'</span><input type="date" name="mb_'+esc(m.id)+'" value="'+esc(m.bday||'')+'"></label><label class="mini"'+(m.role === 'Child' ? ' hidden' : '')+'>'+'<span>Anniversary'+(m.anniv ? ' <span class="m">· '+esc(annTxt(m.anniv))+'</span>' : '')+'</span><input type="date" name="ma_'+esc(m.id)+'" value="'+esc(m.anniv||'')+'"></label></div>'+(m.id === meId() ? '<span class="tag ok">You</span>' : '<button type="button" class="link" data-rm="'+esc(m.id)+'" style="color:var(--chili)">Remove</button>')+'</div>').join('') + '<p class="note">Give each adult the Google email they sign in with, so the app knows who is who. Children need only a name. Tap a picture to change it.</p>' : '<p class="note">Nobody added yet.</p>') +
 field('Add someone', '<div class="two" style="grid-template-columns:minmax(0,1fr) minmax(0,7em) auto">'+inp('newm','','placeholder="Name" autocomplete="off"')+'<select name="newr" aria-label="Role">'+ROLES.map(r => opt(r, r, S.members.length ? 'Child' : '')).join('')+'</select><button type="button" class="btn" id="addm">Add</button></div>') +
 '<div class="colors" style="margin-top:10px">'+COLORS.map((c,i) => '<label><input type="radio" name="mc" value="'+c+'"'+(i === S.members.length % COLORS.length ? ' checked' : '')+'><span style="background:'+c+'"></span></label>').join('')+'</div>' +
 '<label>Try it out</label><div style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn ghost" id="exLoad">Fill with example data</button><button type="button" class="btn ghost" id="exClear">Remove example data</button></div>' +
 (S.members.some(m => m.role === 'Child') ? '<label>Kids view</label><div class="row" style="border:0;padding-top:0;flex-wrap:wrap;gap:8px"><div class="main" style="flex-basis:100%"><div class="m">Hand this phone to a child: they only see their chores, points, notes and wishes. Leaving needs the parent PIN.</div></div>'+S.members.filter(m => m.role === 'Child').map(m => '<button type="button" class="btn ghost" data-kid="'+esc(m.id)+'">Open '+esc(m.name)+'\'s view</button>').join('')+'<button type="button" class="link" data-act="kidpin">'+(settings().kidPin ? 'Change PIN' : 'Set PIN')+'</button></div>' : '') + '<label>Bin</label><div class="row" style="border:0;padding-top:0"><div class="main"><div class="m">Deleted entries wait here for 30 days so you can bring them back. '+(S.trash.length ? S.trash.length + ' in the Bin now.' : 'Empty now.')+'</div></div><button type="button" class="btn ghost" data-act="bin">Open Bin</button></div>' + '<label>Start fresh</label><div class="row" style="border:0;padding-top:0"><div class="main"><div class="m">Deletes every chore, bill, spending, saving, receipt, event, meal, list and grocery item for both of you. Keeps family members who have an email, the household name, and your Drive folder.</div></div><button type="button" class="btn ghost" id="wipeAll" style="color:var(--chili)">Delete everything</button></div>' +
 (driveAvail() ? '<label>Google Drive folder for photos</label><div class="row" style="border:0;padding-top:0"><div class="main"><div class="t">'+(s.drive && s.drive.root ? esc(s.drive.name || 'Chosen folder') : 'No folder chosen')+'</div><div class="m">'+(s.drive && s.drive.root ? (pickedHere() ? 'Connected on this phone.' : 'Not connected on this phone yet. Tap Connect and pick the same folder.') : 'Pick your shared folder. Photos and receipts go there. Each of you does this once on your own phone.')+'</div></div><button type="button" class="btn ghost" data-act="drivepick">'+(s.drive && s.drive.root ? (pickedHere() ? 'Change' : 'Connect') : 'Choose')+'</button></div>' + kdRow() : ''),
 onSubmit: f => { S.members.forEach(m => { const el = f['mn_'+m.id]; if (!el) return; const n = el.value.trim() || m.name, r = f['mr_'+m.id].value, e = f['me_'+m.id].value.trim().toLowerCase(); const bd = f['mb_'+m.id] ? f['mb_'+m.id].value : (m.bday||''), an = f['ma_'+m.id] && r !== 'Child' ? f['ma_'+m.id].value : (m.anniv||''); if (n !== m.name || r !== (m.role||'') || e !== (m.email||'') || bd !== (m.bday||'') || an !== (m.anniv||'')) api.upd('members', m.id, {name: n, role: r, email: e, bday: bd, anniv: an});
  if (an && an !== (m.anniv||'')) { const sp2 = S.members.find(x => x.id !== m.id && ADULT(x) && x.role !== 'Child' && ((m.role === 'Husband' && x.role === 'Wife') || (m.role === 'Wife' && x.role === 'Husband'))); if (sp2 && !sp2.anniv && !(f['ma_'+sp2.id] && f['ma_'+sp2.id].value)) api.upd('members', sp2.id, {anniv: an}); } });
  addMember(f); api.set('settings', 'home', {...strip(settings()), name: f.hname.value.trim()}); } });
 const f = $('#sheetForm').elements; wirePics();
 $('#addm').onclick = () => { addMember(f); setTimeout(settingsForm, 60); };
 document.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { if (b.dataset.arm) { api.del('members', b.dataset.rm); setTimeout(settingsForm, 60); } else { b.dataset.arm = 1; b.textContent = 'Tap to confirm'; } });
 if (f.zon) { f.zon.onchange = () => { $('#zbox').hidden = !f.zon.checked; }; f.zst.onchange = () => { const n = NISAB.find(x => x[0] === f.zst.value); f.znis.value = n && n[1] ? n[1] : ''; }; }
 $('#exLoad').onclick = () => { loadExamples(); closeSheet(); };
 $('#exClear').onclick = () => { let n = 0; COLS.forEach(c => S[c].filter(x => x.ex).forEach(x => { if (c === 'members' && x.email) { api.upd('members', x.id, {ex: false, chip: 0}); return; } n++; delFile(x.file); api.del(c, x.id, true); })); closeSheet(); toast(n ? 'Removed ' + n + ' example entries' : 'No example data left', {icon: n ? 'ok' : 'info'}); };
 $('#wipeAll').onclick = e => { const b = e.currentTarget; if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Tap again to delete all'; return; } closeSheet(); wipeAll(); };
}
async function wipeAll(){ const t = toast('Deleting everything…', {icon:'busy', ms: 0}); let n = 0;
 for (const c of COLS) for (const x of [...S[c]]) { if (c === 'settings') continue; if (c === 'members' && x.email) { if (x.chip || x.ex) api.upd('members', x.id, {chip: 0, ex: false}); continue; } n++; api.del(c, x.id, true); }
 if (fs) { try { for (const col of [P('files'), PC('files')]) { const s = await FB.getDocs(col); s.docs.forEach(d => guard(FB.deleteDoc(d.ref))); } } catch(e) {} } else demoFiles.clear();
 t.update ? t.update('Deleted ' + n + ' entries. Fresh start!', {icon:'ok', ms: 3500}) : toast('Deleted ' + n + ' entries. Fresh start!');
 location.hash = '#home'; render();
}
function addMember(f){ const n = f.newm.value.trim(); if (!n) return; const c = [...f.mc].find(r => r.checked); const first = !S.members.length && user; api.add('members', {name: n, color: c ? c.value : COLORS[0], role: f.newr ? f.newr.value : '', email: first ? user.email.toLowerCase() : '', ex:false}); f.newm.value = ''; }

/* ---------- views ---------- */
// ----- my own month: the 1st, or the day my pay arrives -----
// The household pot always runs from the 1st. With a payday set (private, in myMoney), my own month k runs from the day
// I tapped "pay arrived" (payStarts[k]) until the next tap, so late pay just keeps the old month running.
// Months up to payFrom (the month I was in when I set the payday) keep starting on the 1st, so old figures never move.
const payStart = k => (myMoney.payStarts || {})[k] || (!myMoney.payDay || k <= myMoney.payFrom ? k + '-01' : '');
function myMonth(d){ for (let k = addMonths(ym(d), 1), i = 0; i < 600; i++, k = addMonths(k, -1)) { const a = payStart(k); if (a && a <= d) return k; } return ym(d); }
const monthOf = (d, view) => !d ? '' : view === 'me' ? myMonth(d) : ym(d);
const curK = view => monthOf(today(), view);
// ui.month is null while looking at "now", because now can be January for me and still December for the pot.
const monthK = view => ui.month || curK(view);
const scopeView = () => me() && ui.scope === 'mine' ? 'me' : 'home';
// Payday on the 20th or later is for the next month, the same rule as chip-ins and nafkah.
const payDue = k => billDue({day: myMoney.payDay}, myMoney.payDay >= 20 ? addMonths(k, -1) : k);
function monthRange(k, view){ if (view !== 'me') return ''; const a = payStart(k), b = payStart(addMonths(k, 1));
 if (!a) return 'Starts when your pay arrives';
 if (k === curK('me')) return myMoney.payDay ? 'Since ' + dShort(a) + ', until your next pay' : a === k + '-01' ? '' : 'Since ' + dShort(a);
 return b && (a !== k + '-01' || b !== addMonths(k, 1) + '-01') ? dShort(a) + ' to ' + dShort(addDays(b, -1)) : ''; }
function payAsk(early){ if (!me() || kidMode() || !myMoney.payDay) return ''; const cur = curK('me'), k = addMonths(cur, 1), due = payDue(k), n = diff(due), nm = mLabel(k).split(' ')[0], cm = mLabel(cur).split(' ')[0];
 if (n > 0) return early && n <= 10 ? '<p class="note">Pay came early? <button type="button" class="link" data-pay="date" data-k="'+k+'">Start '+esc(nm)+' now</button></p>' : '';
 return '<div class="ask"><b>Has your pay for '+esc(nm)+' arrived?</b><span>Expected '+(n === 0 ? 'today' : esc(dShort(due)))+'. Your own '+esc(cm)+' budget keeps running until you tap.</span><div class="acts"><button type="button" class="btn" data-pay="today" data-k="'+k+'">Yes, it came today</button><button type="button" class="btn ghost" data-pay="date" data-k="'+k+'">It came on another day</button></div></div>'; }
// Start month k on date d ('' takes the start back). The month before gets a new end, so its leftover is asked again.
function setPayStart(k, d){ const pk = addMonths(k, -1), prev = {payStarts: myMoney.payStarts || {}, carryOk: myMoney.carryOk || {}}, st = {...prev.payStarts}, ok = {...prev.carryOk};
 if (d) st[k] = d; else delete st[k];
 delete ok[pk]; ui.month = null; saveMyMoney({payStarts: st, carryOk: ok});
 return () => saveMyMoney(prev); }
function startPay(k, d){ const undo = setPayStart(k, d); toast('Your ' + mLabel(k).split(' ')[0] + ' budget started' + (d === today() ? '' : ' on ' + dShort(d)) + '. Alhamdulillah!', {icon: 'ok', undo}); }
function payDateForm(k){ const has = (myMoney.payStarts || {})[k], nm = mLabel(k).split(' ')[0], pm = mLabel(addMonths(k, -1)).split(' ')[0], min = addDays(payStart(addMonths(k, -1)), 1), due = myMoney.payDay ? payDue(k) : '';
 openSheet({title: 'When did your pay for ' + nm + ' arrive?', submit: has ? 'Save' : 'Start ' + nm, body:
  field('Date', '<input type="date" name="d" min="'+min+'" max="'+today()+'" value="'+(has || (due >= min && due < today() ? due : today()))+'">') +
  '<p class="note">Your own spending from this day counts in '+esc(nm)+'. Anything before it stays in '+esc(pm)+'. The household pot still runs from the 1st.</p>' +
  (has ? '<button type="button" class="link" data-pay="undo" data-k="'+k+'">My pay has not arrived, go back to '+esc(pm)+'</button>' : ''),
  onSubmit: f => { const d = f.d.value; if (!d || d < min || d > today()) { toast('Pick a day from ' + dShort(min) + ' to today.', {icon: 'info'}); return false; } if (d !== has) startPay(k, d); } }); }
// Switching payday on keeps the month I am in; switching it off goes back to starting on the 1st.
const payDayPatch = d => d === (myMoney.payDay || 0) ? {} : d && !myMoney.payDay ? {payDay: d, payFrom: curK('me')} : {payDay: d};
const activeBills = (k, f) => S.bills.filter(b => (!b.ends || b.ends >= k) && (f ? f(b) : mineOrHome(b)));
const monthSpend = (k, f, view) => S.spend.filter(x => monthOf(x.date, view) === k && (f ? f(x) : mineOrHome(x)));
const sum = (a, f) => a.reduce((t, x) => t + (Number(f ? f(x) : x) || 0), 0);
const choreOpen = c => !(c.freq === 'once' && c.doneAt);
const nowHM = () => { try { return new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).format(new Date()); } catch(e) { const d = new Date(); return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0'); } };
// On-time-only chores (like solat): past their time they are missed, not late.
const missedNow = c => c.strict && choreOpen(c) && !!c.due && (c.due < today() || (c.due === today() && !!c.byTime && nowHM() > c.byTime));
// After their day, on-time-only chores log a miss and move to the next day they are due.
// Each chore is rolled on once per opening of the app, so a save that fails is not sent again on every refresh.
const rolledNow = new Set();
function rollMissed(){ const t = today(); S.chores.filter(c => c.strict && choreOpen(c) && c.due && c.due < t && !rolledNow.has(c.id + ':' + c.due + ':' + t)).forEach(c => { rolledNow.add(c.id + ':' + c.due + ':' + t);
 const done = [...(c.done||[])]; let d = c.due, n = 0; const who = c.who || '';
 if (c.freq === 'once') { if (!done.some(e => e.missed && e.due === d)) done.push({d, by: who, p: 0, due: d, missed: true}); api.upd('chores', c.id, {done: done.slice(-1000), doneAt: d, missed: true}, true); return; }
 const step = x => c.freq === 'daily' ? addDays(x,1) : c.freq === 'weekly' ? addDays(x,7) : c.freq === 'biweekly' ? addDays(x,14) : (() => { const k = addMonths(ym(x),1); return k + '-' + String(Math.min(pd(c.due).getDate(), daysIn(k))).padStart(2,'0'); })();
 while (d < t && n < 400) { if (!done.some(e => e.missed && e.due === d)) done.push({d, by: who, p: 0, due: d, missed: true}); d = step(d); n++; }
 api.upd('chores', c.id, {done: done.slice(-1000), due: d}, true); }); }
const sortChores = a => a.slice().sort((x,y) => (x.due||'').localeCompare(y.due||''));
function choreRow(c){ const miss = missedNow(c); const [l, cls] = c.freq === 'once' && c.doneAt ? [c.missed ? 'Missed' : 'Done '+dShort(c.doneAt), c.missed ? 'late' : 'ok'] : miss ? ['Missed', 'late'] : dueLabel(c.due || today());
 return '<div class="row'+(c.newFor && c.newFor === meId() ? ' fresh' : '')+'">'+(c.file && c.file.thumb ? '<div class="thumb sm"><img src="'+esc(c.file.thumb)+'" alt=""></div>' : av(c.who))+'<div class="main" data-edit-chore="'+esc(c.id)+'"><div class="t">'+esc(c.title)+'</div>'+(c.note ? '<div class="m" style="color:var(--muted)">'+esc(c.note.split('\n')[0].slice(0, 80))+'</div>' : '')+'<div class="m">'+(c.by && c.by !== c.who && member(c.by) ? esc(mName(c.by))+' → '+esc(mName(c.who)) : esc(mName(c.who)))+' · '+esc(FREQ[c.freq]||'')+(c.rotate?', taking turns':'')+(c.verify ? ', checked' : '')+(c.needPhoto ? ', photo' : '')+(c.strict ? ', on time only'+(c.byTime ? ' by '+esc(fmtTime(c.byTime)) : '') : '')+(c.pts ? ' · '+esc(c.pts)+' pt'+(c.pts==1?'':'s') : '')+'</div></div><span class="tag '+cls+'">'+esc(l)+'</span>'+(miss ? '' : choreOpen(c) ? '<button class="chk" data-done="'+esc(c.id)+'" aria-label="Mark done">'+CHECK+'</button>' : '<button class="chk on" data-undone="'+esc(c.id)+'" aria-label="Mark not done">'+CHECK+'</button>')+'</div>'; }
function billDue(b, k){ return k + '-' + String(Math.min(b.day||1, daysIn(k))).padStart(2,'0'); }
function billRow(b, k){ const paid = b.paid && b.paid[k]; const due = billDue(b, k); const n = diff(due);
 const [l, cls] = paid ? ['Paid','ok'] : n < 0 ? ['Late','late'] : n <= 7 ? [n === 0 ? 'Due today' : 'Due '+dShort(due),'soon'] : ['Due '+dShort(due),''];
 let left = ''; if (b.ends) { const [ey,em] = b.ends.split('-').map(Number), [cy,cm] = k.split('-').map(Number); const ml = (ey*12+em) - (cy*12+cm) + 1; left = ml > 0 ? ' · ' + ml + ' month' + (ml === 1 ? '' : 's') + ' left' : ''; }
 return '<div class="row"><div class="main" data-edit-bill="'+esc(b.id)+'" data-k="'+k+'"><div class="t">'+esc(b.name)+'</div><div class="m">'+clipMark((b.rcpt||{})[k])+esc(b.kind||'Bill')+(b.goalId && byId('goals', b.goalId) ? ' → '+esc(byId('goals', b.goalId).name) : '')+left+(b.who ? ' · '+esc(mName(b.who)) : '')+scopeTag(b)+'</div></div><div style="text-align:right"><div class="amt">'+rm2(b.amt)+'</div><span class="tag '+cls+'">'+esc(l)+'</span></div><button class="chk'+(paid?' on':'')+'" data-paid="'+esc(b.id)+'" data-k="'+k+'" aria-label="'+(paid?'Mark unpaid':'Mark paid')+'">'+CHECK+'</button></div>'; }
const ART = '<svg class="art" viewBox="0 0 132 96" aria-hidden="true"><ellipse cx="66" cy="88" rx="52" ry="6" fill="var(--layer)"/><path d="M14 84c10-14 26-18 40-12s30 4 44-6 24-4 22 18z" fill="var(--sageSoft)"/><g transform="translate(3 3)" fill="var(--layer)"><path d="M36 46 66 20l30 26v36H36z"/></g><path d="M36 46 66 20l30 26v36H36z" fill="var(--card)"/><path d="M30 48 66 16l36 32-5 5-31-27-31 27z" fill="var(--pandan)"/><rect x="58" y="58" width="16" height="24" rx="3" fill="var(--mango)"/><rect x="42" y="52" width="11" height="11" rx="2" fill="var(--peach)"/><rect x="79" y="52" width="11" height="11" rx="2" fill="var(--peach)"/><circle cx="108" cy="22" r="8" fill="var(--mango)" opacity=".7"/></svg>';
const empty = (t, s, btn, act) => '<div class="empty">'+ART+'<b>'+t+'</b>'+s+(btn ? '<div style="margin-top:12px"><button class="btn" data-act="'+act+'">'+btn+'</button></div>' : '')+'</div>';

// Money in and out for a month. view 'home' = household pot, 'me' = my own money.
function moneyParts(k, view){ const sv = savedIn(k, view);
 const p = view === 'home' ? [['Commitments', sum(activeBills(k, fromPot), b => b.amt), '#f6d37f'], ['Spent', sum(monthSpend(k, fromPot), x => x.amt), '#7d3a26'], ...(givenFrom('home', k) ? [['Given to family', Math.max(0, givenFrom('home', k) - repaidTo('home', k)), '#d9a98f']] : [])]
  : [['Chip-in', myChip(k), '#fff1e2'], ...(nafOut(k) ? [['Nafkah', nafOut(k), '#e8b4a0']] : []), ...(zakatOut(k) ? [['Zakat', zakatOut(k), '#a9c4a0']] : []), ...(givenFrom(meId(), k) ? [['Given to family', Math.max(0, givenFrom(meId(), k) - repaidTo(meId(), k)), '#d9a98f']] : []), ['My commitments', sum(activeBills(k, fromMe), b => b.amt), '#f6d37f'], ['My spending', sum(monthSpend(k, fromMe, 'me'), x => x.amt), '#7d3a26']];
 return sv ? [...p, ['Saved', sv, '#8fb08a']] : p; }
// Money put into savings goals this month (withdrawals count back). Goals follow their Paid from.
const savedIn = (k, view) => sum(S.goals.filter(g => view === 'me' ? fromMe(g) : fromPot(g)), g => sum((g.log||[]).filter(l => l.d && !l.bill && !l.out && monthOf(l.d, view) === k), l => Number(l.a) || 0));
const incOf = (k, view) => view === 'me' ? (Number(myMoney.income) || 0) + nafIn(k) : potIn(k);
const CARRY_START = '2026-11';
// Starting point for carry forward: a month and what was already there at its start. Set with "Adjust balance".
const opening = view => { const o = view === 'me' ? myMoney.opening : settings().opening; return o && o.k ? {k: o.k, amt: Number(o.amt) || 0, at: o.at, mode: o.mode} : {k: CARRY_START, amt: 0}; };
// What was not spent or saved in earlier months rolls into this month (a shortfall rolls too).
// A month's leftover only carries once someone confirms it (yes, a corrected figure, or start fresh). Until then nothing carries.
const carryOk = view => (view === 'me' ? myMoney.carryOk : settings().carryOk) || {};
function carryIn(k, view){ const o = opening(view); if (k < o.k) return 0; if (k === o.k) return o.amt; const ok = carryOk(view)[addMonths(k, -1)]; return ok ? (ok.t === 'fresh' ? 0 : Number(ok.amt) || 0) : 0; }
// The month before k is waiting for a yes/no on its leftover.
const closePending = (k, view) => { const pk = addMonths(k, -1); return k <= curK(view) && pk >= opening(view).k && !carryOk(view)[pk] ? pk : null; };
function setCarry(view, pk, d){ const prev = carryOk(view), nx = {...prev, [pk]: {...d, at: today(), by: meId() || ''}};
 if (view === 'me') saveMyMoney({carryOk: nx}); else api.set('settings', 'home', {...strip(settings()), carryOk: nx});
 return () => view === 'me' ? saveMyMoney({carryOk: prev}) : api.set('settings', 'home', {...strip(settings()), carryOk: prev}); }
function closeAsk(k, view){ const pk = closePending(k, view); if (!pk) return ''; const left = leftNow(pk, view), pm = mLabel(pk).split(' ')[0];
 return '<div class="ask"><b>'+esc(pm)+' is closed. '+(view === 'me' ? 'You' : 'The household pot')+' ended with '+(left < 0 ? 'a shortfall of ' : '')+rm2(Math.abs(left))+(left < 0 ? '' : ' left')+'.</b><span>Is that right? If someone forgot to log spending, fix it first or type the real figure.</span><div class="acts"><button type="button" class="btn" data-carry="yes" data-v="'+view+'" data-pk="'+pk+'">Yes, carry it over</button><button type="button" class="btn ghost" data-carry="fix" data-v="'+view+'" data-pk="'+pk+'">Not right</button><button type="button" class="btn ghost" data-carry="fresh" data-v="'+view+'" data-pk="'+pk+'">Start fresh</button></div></div>'; }
function carryFixForm(view, pk){ const left = leftNow(pk, view), pm = mLabel(pk).split(' ')[0];
 openSheet({title: 'What was really left in ' + pm + '?', submit: 'Carry this over', body:
  '<p class="note" style="margin-top:0">The app worked out '+rm2(left)+' from what was logged. If spending was missed, you can <button type="button" class="link" data-goto-month="'+pk+'">open '+esc(pm)+' and add it</button>, or just type the real amount here.</p>' +
  field('Amount left (RM)', inp('amt', Math.abs(left), 'inputmode="decimal"')) + '<label class="cb"><input type="checkbox" name="neg"'+(left < 0 ? ' checked' : '')+'> This is a shortfall (we overspent)</label>',
  onSubmit: f => { let a = Math.abs(num(f.amt.value)); if (f.neg.checked) a = -a; const undo = setCarry(view, pk, {t: 'fix', amt: a}); toast(rm2(a) + ' carried into ' + mLabel(addMonths(pk, 1)).split(' ')[0] + '.', {icon: 'ok', undo}); } }); }
const leftNow = (k, view) => Math.round((incOf(k, view) + carryIn(k, view) - sum(moneyParts(k, view), p => p[1])) * 100) / 100;
function balanceForm(view){ const k = monthK(view), mo = mLabel(k).split(' ')[0], who = view === 'me' ? 'your own money' : 'the household pot', o = opening(view);
 openSheet({title: 'Adjust balance', submit: 'Save', body:
  '<p class="note" style="margin-top:0">If the app does not match what is really in '+who+', type the real figure here. The app works out the rest from your entries. Only '+(view === 'me' ? 'you' : 'this household')+' see'+(view === 'me' ? '' : 's')+' it.</p>' +
  field('What do you want to set?', '<select name="mode"><option value="now">What is left right now in '+esc(mo)+'</option><option value="start">What was there at the start of a month</option><option value="zero">Reset: start from zero in '+esc(mo)+'</option></select>') +
  '<div id="balAmt">'+field('Amount (RM)', inp('amt', '', 'inputmode="decimal" placeholder="e.g. 1250"'))+'<label class="cb"><input type="checkbox" name="neg"> This is a shortfall (we are short, not left over)</label></div>' +
  (view === 'home' ? '<label class="cb" id="balChip" hidden><input type="checkbox" name="mvchip" checked> Chip-ins ticked for '+esc(mLabel(addMonths(k,-1)).split(' ')[0])+' count for '+esc(mo)+' instead (pay came late in '+esc(mLabel(addMonths(k,-1)).split(' ')[0])+')</label>' : '') +
  '<div id="balMonth" hidden>'+field('Month', '<input type="month" name="k" value="'+esc(k)+'">')+'</div>' +
  '<p class="note">Right now the app says '+rm2(leftNow(k, view))+' is left in '+esc(mo)+'. Counting starts from '+esc(mLabel(o.k))+(o.amt ? ' with '+rm2(o.amt) : '')+'.</p>',
  onSubmit: f => { const mode = f.mode.value; let amt = Math.abs(num(f.amt.value)); if (f.neg.checked) amt = -amt; let op;
   if (mode === 'zero') { op = {k, amt: 0}; const pk = addMonths(k, -1);
    if (f.mvchip && f.mvchip.checked) S.members.forEach(m => { const cp = {...(m.chipPaid||{})}; if (cp[pk] && !cp[k]) { cp[k] = cp[pk]; delete cp[pk]; api.upd('members', m.id, {chipPaid: cp}); } }); }
   else if (mode === 'start') op = {k: f.k.value || k, amt};
   else { const base = Math.round((incOf(k, view) - sum(moneyParts(k, view), p => p[1])) * 100) / 100; op = {k, amt: Math.round((amt - base) * 100) / 100}; }
   op.at = today(); op.by = meId() || ''; op.mode = mode;
   const prev = opening(view);
   if (view === 'me') saveMyMoney({opening: op}); else api.set('settings', 'home', {...strip(settings()), opening: op});
   const undo = () => view === 'me' ? saveMyMoney({opening: prev}) : api.set('settings', 'home', {...strip(settings()), opening: prev});
   toast(mode === 'zero' ? 'Balance reset. Counting starts fresh from ' + mLabel(k) + '.' : 'Balance adjusted. ' + mo + ' now shows ' + rm2(leftNow(k, view)) + ' left.', {icon: 'ok', undo}); } });
 const f = $('#sheetForm'), sync = () => { $('#balMonth').hidden = f.mode.value !== 'start'; $('#balAmt').hidden = f.mode.value === 'zero'; if ($('#balChip')) $('#balChip').hidden = f.mode.value !== 'zero' || !S.members.some(m => m.chipPaid && m.chipPaid[addMonths(k,-1)] && !m.chipPaid[k]); if (f.mode.value === 'start') { f.amt.value = Math.abs(o.amt); f.neg.checked = o.amt < 0; } else if (f.mode.value === 'now') { const v = leftNow(k, view); f.amt.value = Math.abs(v); f.neg.checked = v < 0; } };
 f.mode.onchange = sync; sync(); }
function moneyHeader(k){ const view = ui.view === 'me' && me() ? 'me' : 'home';
 const sw = me() ? '<div class="vsw" role="tablist">'+[['home','Household'],['me','Me']].map(([v,l]) => '<button type="button" role="tab" aria-selected="'+(view===v)+'" class="'+(view===v?'on':'')+'" data-view="'+v+'">'+l+'</button>').join('')+'</div>' : '';
 let inc, parts, lab, missing;
 const carry = carryIn(k, view === 'me' ? 'me' : 'home');
 if (view === 'home') { inc = potIn(k) + carry;
  parts = moneyParts(k, 'home');
  lab = 'Household pot, ' + mLabel(k); missing = 'Set each person\'s chip-in in their own Me page (tap your picture, top right) to see what is left in the pot.'; }
 else { inc = (Number(myMoney.income) || 0) + nafIn(k) + carry;
  parts = moneyParts(k, 'me');
  lab = 'Left for me, ' + mLabel(k); missing = 'Add your income in Me (your picture, top right). Only you will see it.'; }
 const out = sum(parts, p => p[1]), left = inc - out;
 if (!inc) return '<div class="hero">'+sw+'<div class="lab">'+esc(lab)+'</div><div class="big">'+rm(out)+'</div><div class="lab">going out this month. <button class="link" data-act="me" style="color:var(--onHead);text-decoration:underline">'+esc(missing)+'</button></div></div>';
 const w = v => Math.max(0, Math.min(100, v/inc*100)).toFixed(1)+'%';
 return '<div class="hero">'+sw+'<div class="lab">'+esc(lab)+'</div><div class="big">'+(left < 0 ? '−' : '')+rm(Math.abs(left))+'</div>' +
 '<div class="mbar" role="img" aria-label="Where the money goes">'+parts.map(p => '<i style="width:'+w(p[1])+';background:'+p[2]+'"></i>').join('')+'<i style="flex:1;background:rgba(255,255,255,.35)"></i></div>' +
 '<div class="legend">'+parts.map(p => '<span><b style="background:'+p[2]+'"></b>'+esc(p[0])+' '+rm(p[1])+'</span>').join('')+'<span><b style="background:rgba(255,255,255,.35)"></b>'+(view === 'home' ? 'Chipped in ' : 'Income ')+rm(inc - carry)+(carry ? (carry > 0 ? ' + carried ' : ' − short from last month ')+rm(Math.abs(carry)) : '')+(view === 'me' ? (nafIn(k) ? ' incl. nafkah '+rm(nafIn(k)) : '')+(nafInPending(k) ? ', nafkah '+rm(nafInPending(k))+' not received yet' : '')+' (private)' : '')+'</span></div></div>'; }

function vHome(){ const k = ym(today()); const t = today();
 const due = sortChores(S.chores.filter(c => choreOpen(c) && (c.due||t) <= t));
 const soon = sortChores(S.chores.filter(c => choreOpen(c) && c.due > t && diff(c.due) <= 2));
 const nk = addMonths(k,1); const upcoming = [...activeBills(k).map(b => [b,k]), ...activeBills(nk).map(b => [b,nk])].filter(([b,kk]) => !(b.paid && b.paid[kk]) && diff(billDue(b,kk)) <= (b.remind ?? 3) && (kk === k || diff(billDue(b,kk)) >= 0)).sort((a,b) => billDue(a[0],a[1]).localeCompare(billDue(b[0],b[1])));
 const need = S.groceries.filter(g => g.st !== 'ok');
 let h = '';
 if (!S.members.length) h += '<div class="card"><h3>Set up your household</h3><p class="note" style="margin:0 0 12px">Add who lives here so chores and receipts can be assigned. Or fill the app with example data to look around first.</p><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" data-act="settings">Add family members</button><button class="btn ghost" data-act="examples">Show example data</button></div></div>';
 h += clockCard() + notesCard();
 h += inboxCard() + checkCard();
 { const wa = S.wishes.filter(w => w.status === 'asked'); if (wa.length) h += '<div class="card"><h3>Wishes from the kids <a href="#wishes">All</a></h3>'+wa.slice(0, 3).map(wishRow).join('')+'</div>'; }
 { const id = meId(), mine = due.filter(c => id && c.who === id), any = due.filter(c => !c.who), rest = due.filter(c => c.who && c.who !== id), mySoon = soon.filter(c => id && c.who === id), doneToday = S.chores.some(c => (c.done||[]).some(e => e.d === t && (!id || e.by === id)));
  h += '<div class="card"><h3>'+(id ? 'Your chores today' : 'Chores today')+' <span style="display:flex;gap:12px"><button class="link" data-act="ask">Ask</button><a href="#chores">All chores</a></span></h3>' + (mine.length ? mine.map(choreRow).join('') : !S.chores.length ? '<div class="m" style="color:var(--muted)">No chores yet. <button class="link" data-act="chore">Add a chore</button></div>' : '<div class="m" style="color:var(--pandan);font-weight:700">'+(doneToday ? 'All yours are done. Terima kasih!' : 'Nothing for you today.')+'</div>') +
   (any.length ? '<div class="subhead">Anyone can do</div>' + any.map(choreRow).join('') : '') + (mySoon.length ? '<details style="margin-top:6px"><summary>Yours in the next 2 days ('+mySoon.length+')</summary>'+mySoon.map(choreRow).join('')+'</details>' : '') + '</div>';
  if (rest.length) { const by = [...new Set(rest.map(c => c.who))]; h += '<details class="card"><summary>Everyone else today <span class="m">'+rest.length+' · '+by.map(w => esc(mName(w))).join(', ')+'</span></summary>' + by.map(w => '<div class="subhead">'+esc(mName(w))+'</div>' + rest.filter(c => c.who === w).map(choreRow).join('')).join('') + '</details>'; } }
 h += '<div class="card"><h3>Shopping list <a href="#groceries">Open</a></h3>' + (need.length ? '<div style="font-size:15px">'+need.slice(0,8).map(g => '<span class="tag '+(g.st==='low'?'soon':'')+'" style="display:inline-block;margin:0 6px 6px 0;font-size:13px">'+esc(g.name)+'</span>').join('')+(need.length > 8 ? '<span class="m"> and '+(need.length-8)+' more</span>' : '')+'</div>' : '<div class="m" style="color:var(--muted)">Nothing to buy.</div>') + '</div>';
 const tm = S.meals.find(m => m.id === t) || {}; const ev = agenda(t, 7);
 h += '<div class="card"><h3>Coming up <a href="#plan" data-plan="calendar">Calendar</a></h3>' + (ev.length ? ev.slice(0,5).map(x => agendaRow(x)).join('') : '<div class="m" style="color:var(--muted)">Nothing on the calendar this week. <button class="link" data-act="event">Add an event</button></div>') + '</div>';
 h += '<div class="card"><h3>Today\'s meals <a href="#plan" data-plan="meals">Menu</a></h3>' + MEALS.map(([k2,l]) => '<button class="slot" data-meal="'+t+'|'+k2+'"><span class="k">'+l+'</span><span class="v'+(tm[k2]?'':' none')+'">'+esc(tm[k2] || 'Not planned')+'</span></button>').join('') + '</div>';
 { const hu = S.upkeep.filter(x => (x.kind === 'repair' && !x.doneAt && x.urg === 'urgent') || (x.kind === 'service' && diff(svcDue(x)) <= 7)); if (hu.length) h += '<div class="card"><h3>House <a href="#house">All</a></h3>'+hu.slice(0, 4).map(houseRow).join('')+'</div>'; }
 h += (() => { const k0 = ym(today()); return payAsk() + closeAsk(k0, 'home') + (me() ? closeAsk(curK('me'), 'me') : ''); })();
 const cdue = chipsDue(), ndue = nafDueRows(), zdue = zakatDueRows(); h += '<div class="card"><h3>Bill reminders <a href="#money" data-money="bills">All</a></h3>' + zdue.map(zakatRow).join('') + ndue.map(([m,kk]) => nafRow(m, kk)).join('') + cdue.map(([m,kk]) => chipRow(m, kk)).join('') + (upcoming.length || cdue.length || ndue.length || zdue.length ? upcoming.map(([b,kk]) => billRow(b,kk)).join('') : '<div class="m" style="color:var(--muted)">Nothing to pay right now. Each bill shows up here a few days before it is due.</div>') + '</div>';
 { const kk = ym(today()), hl = leftNow(kk, 'home'), ml = me() ? leftNow(curK('me'), 'me') : null; if (potIn(kk) || ml) h += '<div class="card"><h3>Money this month <a href="#money">Money</a></h3><div class="stats" style="margin:0">'+(potIn(kk) ? '<div class="stat"><div class="l">Household pot left</div><div class="v" style="color:'+(hl<0?'var(--chili)':'var(--pandan)')+'">'+(hl<0?'−':'')+rm(Math.abs(hl))+'</div></div>' : '')+(ml != null && (Number(myMoney.income)||0) ? '<div class="stat"><div class="l">Left for me</div><div class="v" style="color:'+(ml<0?'var(--chili)':'var(--pandan)')+'">'+(ml<0?'−':'')+rm(Math.abs(ml))+'</div></div>' : '')+'</div></div>'; }
 h += '<div class="card"><h3>Savings <a href="#money" data-money="savings">All</a></h3>' + (S.goals.filter(mineOrHome).length ? S.goals.filter(mineOrHome).map(g => { const p = g.target ? Math.min(100, (g.saved||0)/g.target*100) : 0; return '<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;gap:8px"><b>'+esc(g.name)+'</b><span class="amt">'+rm(g.saved)+' <span class="m">of '+rm(g.target)+'</span></span></div><div class="bar"><i style="width:'+p.toFixed(1)+'%"></i></div></div>'; }).join('') : '<div class="m" style="color:var(--muted)">No goals yet. <button class="link" data-act="goal">Start one</button></div>') + '</div>';
 return h; }

/* ---------- chip-ins: a regular amount each month, plus extras for a given month ---------- */
const extrasOf = k => S.extras.filter(e => e.k === k);
const potIn = k => (sum(S.members, m => m.chip) + sum(extrasOf(k), e => e.amt)) || Number(settings().income) || 0;
const myChip = k => me() ? (Number(me().chip) || 0) + sum(extrasOf(k).filter(e => e.who === meId()), e => e.amt) : 0;
// Chip-in transfer day: on payday each person ticks "Transferred". Payday on the 25th counts toward the next month.
const chipMonth = (m, k) => m.chipDay >= 20 ? addMonths(k, -1) : k; // month in which the transfer for budget month k happens
const chipDue = (m, k) => billDue({day: m.chipDay}, chipMonth(m, k));
const chipDone = (m, k) => !!(m.chipPaid && m.chipPaid[k]);
function chipRow(m, k){ const dd = diff(chipDue(m, k)); const done = chipDone(m, k);
 return '<div class="row">'+av(m.id)+'<div class="main"><div class="t">'+esc(m.name)+'\'s chip-in for '+esc(mLabel(k).split(' ')[0])+'</div><div class="m">'+(done ? 'Transferred' : 'Transfer on '+esc(dShort(chipDue(m, k)))+(dd < 0 && dd >= -10 ? ' · late' : dd === 0 ? ' · today' : ''))+'</div></div><div class="amt">'+rm(m.chip)+'</div><button class="chk'+(done?' on':'')+'" data-chipdone="'+esc(m.id)+'" data-k="'+k+'" aria-label="'+(done?'Mark not transferred':'Mark transferred')+'">'+CHECK+'</button></div>'; }
function chipsDue(){ const t = today(), k = ym(t), nk = addMonths(k, 1); const out = [];
 S.members.filter(m => m.chip && m.chipDay).forEach(m => [k, nk].forEach(kk => { if (chipDone(m, kk) || kk < opening('home').k) return; const dd = diff(chipDue(m, kk)); if (dd <= 3 && dd >= -10) out.push([m, kk]); }));
 return out; }

// Nafkah: the husband sets an amount and a day for his wife; once he ticks it paid, it counts as her income that month.
const nafMonth = (m, k) => (m.nafkahDay||1) >= 20 ? addMonths(k, -1) : k;
const nafDue = (m, k) => billDue({day: m.nafkahDay || 1}, nafMonth(m, k));
const nafPaid = (m, k) => !!(m.nafkahPaid && m.nafkahPaid[k]);
const nafPayers = () => S.members.filter(m => m.nafkah > 0 && m.nafkahTo && member(m.nafkahTo));
const nafOut = k => { const m = me(); return m && m.nafkah > 0 && m.nafkahTo && member(m.nafkahTo) ? m.nafkah : 0; };
const nafIn = k => sum(nafPayers().filter(m => m.nafkahTo === meId() && nafPaid(m, k)), m => m.nafkah);
const nafInPending = k => sum(nafPayers().filter(m => m.nafkahTo === meId() && !nafPaid(m, k)), m => m.nafkah);
function nafRow(m, k){ const done = nafPaid(m, k), dd = diff(nafDue(m, k)), mine = m.id === meId();
 return '<div class="row">'+av(m.id)+'<div class="main"><div class="t">Nafkah for '+esc(mName(m.nafkahTo))+', '+esc(mLabel(k).split(' ')[0])+'</div><div class="m">'+(done ? 'Paid by '+esc(m.name) : (mine ? 'Pay on ' : 'From '+esc(m.name)+', due ')+esc(dShort(nafDue(m, k)))+(dd < 0 && dd >= -10 ? ' · late' : dd === 0 ? ' · today' : ''))+'</div></div><div class="amt">'+rm(m.nafkah)+'</div>'+(mine ? '<button class="chk'+(done?' on':'')+'" data-nafpaid="'+esc(m.id)+'" data-k="'+k+'" aria-label="'+(done?'Mark not paid':'Mark paid')+'">'+CHECK+'</button>' : (done ? '<span class="tag">Received</span>' : ''))+'</div>'; }
function nafDueRows(){ const t = today(), k = ym(t), nk = addMonths(k, 1), out = [];
 nafPayers().filter(m => m.id === meId()).forEach(m => [k, nk].forEach(kk => { if (nafPaid(m, kk)) return; const dd = diff(nafDue(m, kk)); if (dd <= 3 && dd >= -10) out.push([m, kk]); }));
 return out; }
// Tell the wife once when it arrives.
// Like the other in-app notes: one toast, and only for a payment that arrives while the app is open.
function announceNafkah(){ if (!meId()) return; const neu = []; nafPayers().filter(m => m.nafkahTo === meId()).forEach(m => Object.entries(m.nafkahPaid || {}).forEach(([k, d]) => { const key = 'rumah:naf:' + m.id + ':' + k; let seen = true; try { seen = !!localStorage.getItem(key); localStorage.setItem(key, '1'); } catch(e) {} if (!seen && diff(d) >= -3) neu.push([m, k]); }));
 if (!neu.length || !isLive()) return; const [m, k] = neu[0];
 toast(neu.length === 1 ? m.name + ' has paid your nafkah for ' + mLabel(k) + ': ' + rm(m.nafkah) : neu.length + ' nafkah payments came in', {icon:'heart', ms: 9000}); }

/* ---------- zakat pendapatan: 2.5% of income, private to each person ---------- */
// Nisab is set by each state's zakat centre from 85 g of gold (2026: WP RM33,996 a year; Selangor RM42,047 for Jan to Jun).
const NISAB = [['Pahang', 0], ['Selangor', 42047], ['Wilayah Persekutuan', 33996], ['Other state', 0]];
const zk = () => myMoney.zakat || {};
function zakatCalc(){ const z = zk(); if (!z.on) return {amt: 0}; if (z.method === 'fixed') return {amt: num(z.fixed), how: 'Fixed amount'};
 const base = num(z.base) || (Number(myMoney.income) || 0), net = Math.max(0, base - (z.method === 'net' ? num(z.deduct) : 0)); const nis = num(z.nisab);
 if (nis && net * 12 < nis) return {amt: 0, below: true, base, net, nis};
 return {amt: Math.round(net * 0.025 * 100) / 100, base, net, nis, how: (z.method === 'net' ? 'After deductions' : 'Gross') + ': 2.5% of ' + rm(net)}; }
const zakatOut = k => { const p = (myMoney.zakatPaid || {})[k]; return p ? num(p.amt) : zakatCalc().amt; };
const zakatPaidK = k => !!(myMoney.zakatPaid || {})[k] || (zk().salary && zk().on);
function zakatFields(){ const z = zk(), on = !!z.on;
 return '<label>Zakat pendapatan</label><label class="cb"><input type="checkbox" name="zon"'+(on?' checked':'')+'> I pay zakat pendapatan each month</label><div id="zbox"'+(on?'':' hidden')+'>' +
  '<div class="two"><div>'+field('How to count', '<select name="zm">'+[['gross','Gross: 2.5% of all income'],['net','After deductions (had kifayah)'],['fixed','Fixed amount (e.g. salary deduction)']].map(([v,l]) => opt(v, l, z.method || 'gross')).join('')+'</select>')+'</div><div>'+field('Income for zakat (RM a month)', inp('zbase', z.base, 'inputmode="decimal" placeholder="Gross salary + allowances"'))+'</div></div>' +
  '<div class="two"><div>'+field('Deductions (RM a month)', inp('zded', z.deduct, 'inputmode="decimal" placeholder="Self, spouse, kids, EPF"'))+'</div><div>'+field('Fixed amount (RM a month)', inp('zfix', z.fixed, 'inputmode="decimal" placeholder="Only for fixed"'))+'</div></div>' +
  '<div class="two"><div>'+field('Pay to (state where you work)', '<select name="zst">'+NISAB.map(([s]) => opt(s, s, z.state || 'Pahang')).join('')+'</select>')+'</div><div>'+field('Nisab (RM a year)', inp('znis', z.nisab, 'inputmode="decimal" placeholder="From your zakat centre"'))+'</div></div>' +
  '<div class="two"><div>'+field('Pay on day', inp('zday', z.day, 'inputmode="numeric" placeholder="e.g. 26"'))+'</div><div style="display:flex;align-items:end"><label class="cb"><input type="checkbox" name="zsal"'+(z.salary?' checked':'')+'> Deducted from my salary (no reminder)</label></div></div>' +
  '<p class="note">Rate is 2.5%. Zakat is due when your yearly income (after deductions, if you use that method) reaches the nisab of the state where you work. Deduction amounts for self, spouse and each child differ by state, so use your zakat centre\'s calculator (Pusat Kutipan Zakat Pahang for Pahang, LZS for Selangor, PPZ-MAIWP for KL). Leave nisab empty to skip the check. Nisab moves with the gold price, so check it each year. Only you see your amount; your spouse only sees whether it is paid.</p></div>'; }
function saveZakat(f){ if (!f.zon) return; const on = f.zon.checked; const z = {on, method: f.zm.value, base: num(f.zbase.value) || '', deduct: num(f.zded.value) || '', fixed: num(f.zfix.value) || '', state: f.zst.value, nisab: num(f.znis.value) || 0, day: Math.min(31, Math.max(0, Math.round(num(f.zday.value)))) || 0, salary: f.zsal.checked};
 if (JSON.stringify(z) !== JSON.stringify(zk())) { saveMyMoney({zakat: z}); api.upd('members', me().id, {zakatOn: on, zakatDay: z.day, zakatSalary: z.salary}); } }
function zakatRow(k){ const c = zakatCalc(), z = zk(), done = zakatPaidK(k), due = billDue({day: z.day || daysIn(k)}, k), dd = diff(due);
 return '<div class="row"><div class="main"><div class="t">Zakat pendapatan, '+esc(mLabel(k).split(' ')[0])+'</div><div class="m">'+(z.salary ? 'Deducted from salary' : done ? 'Paid' : 'Pay by '+esc(dShort(due))+(dd < 0 && dd >= -10 ? ' · late' : dd === 0 ? ' · today' : ''))+' · private</div></div><div class="amt">'+rm2(zakatOut(k))+'</div>'+(z.salary ? '' : '<button class="chk'+(done?' on':'')+'" data-zpaid="'+k+'" aria-label="'+(done?'Mark not paid':'Mark paid')+'">'+CHECK+'</button>')+'</div>'; }
function zakatDueRows(){ const z = zk(); if (!z.on || z.salary || !zakatCalc().amt) return []; const k = ym(today()); return zakatPaidK(k) || diff(billDue({day: z.day || daysIn(k)}, k)) > 3 ? [] : [k]; }
function zakatYear(y){ return sum(Object.entries(myMoney.zakatPaid || {}).filter(([k]) => k.startsWith(String(y))), ([,p]) => num(p.amt)); }
// Household: who has paid this month (status only, never amounts).
function zakatHouseCard(k){ const ms = S.members.filter(m => m.zakatOn); if (!ms.length) return '';
 return '<div class="card"><h3>Zakat pendapatan, '+esc(mLabel(k))+'</h3>'+ms.map(m => { const paid = m.zakatSalary || !!(m.zakatPaid||{})[k]; return '<div class="row">'+av(m.id)+'<div class="main"><div class="t">'+esc(m.name)+'</div><div class="m">'+(m.zakatSalary ? 'Deducted from salary' : paid ? 'Paid' : m.zakatDay ? 'Due by '+esc(dShort(billDue({day: m.zakatDay}, k))) : 'Not paid yet')+'</div></div>'+(paid ? '<span class="tag">Paid</span>' : '')+'</div>'; }).join('')+'<p class="note">Amounts stay private to each person.</p></div>'; }

/* ---------- pockets: money given to a family member (snacks, living, gift, loan), their spending and repayments ---------- */
const PK = {snack: 'Pocket money', living: 'Living money', gift: 'Gift', loan: 'Loan', repay: 'Loan repaid', spent: 'Spent'};
const pkBal = id => sum(S.pocket.filter(x => x.to === id && x.kind !== 'spent' && x.kind !== 'repay'), x => x.amt) - sum(S.pocket.filter(x => x.to === id && x.kind === 'spent'), x => x.amt) - sum(S.pocket.filter(x => x.from === id && x.kind === 'repay' && !x.outside), x => x.amt);
const loanLeft = l => Math.max(0, l.amt - sum(S.pocket.filter(x => x.kind === 'repay' && x.loan === l.id), x => x.amt));
const loansOf = id => S.pocket.filter(x => x.kind === 'loan' && x.to === id && loanLeft(x) > 0);
const srcName = f => f === 'home' ? 'Household pot' : mName(f);
const srcView = src => src === 'home' ? 'home' : 'me';
const givenFrom = (src, k) => sum(S.pocket.filter(x => x.from === src && !['spent','repay'].includes(x.kind) && monthOf(x.date, srcView(src)) === k), x => x.amt);
const repaidTo = (src, k) => sum(S.pocket.filter(x => x.to === src && x.kind === 'repay' && monthOf(x.date, srcView(src)) === k), x => x.amt);
function pkRow(x){ const sign = x.kind === 'spent' || x.kind === 'repay' ? '−' : '+'; const who = x.kind === 'repay' ? x.from : x.to;
 return '<div class="row">'+av(who)+'<div class="main" data-edit-pk="'+esc(x.id)+'"><div class="t">'+esc(x.note || PK[x.kind])+'</div><div class="m">'+esc(dShort(x.date))+' · '+esc(PK[x.kind])+(x.kind === 'spent' ? '' : x.kind === 'repay' ? ' to '+esc(srcName(x.to)) : ' from '+esc(srcName(x.from)))+'</div></div><div class="amt">'+sign+rm2(x.amt)+'</div></div>'; }
function vPockets(){ const ms = S.members; if (!ms.length) return '<div class="card">'+empty('Add your family first', 'Pockets keep track of money you give each person.', 'Add family members', 'settings')+'</div>';
 let h = '<div class="pockets">' + ms.map(m => { const b = pkBal(m.id), ln = loansOf(m.id), owe = sum(ln, loanLeft);
  return '<div class="card pocket"><div style="display:flex;align-items:center;gap:10px">'+av(m.id)+'<b style="font-size:17px">'+esc(m.name)+'</b></div><div class="pv">'+(b < 0 ? '−' : '')+rm2(Math.abs(b))+'</div><div class="m">in pocket'+(owe ? ' · owes '+rm2(owe) : '')+'</div><div class="pa"><button class="btn" data-give="'+esc(m.id)+'">Give</button><button class="btn ghost" data-spent="'+esc(m.id)+'">Spent</button></div></div>'; }).join('') + '</div>';
 const loans = S.pocket.filter(x => x.kind === 'loan' && loanLeft(x) > 0);
 if (loans.length) h += '<div class="card"><h3>Loans</h3>'+loans.map(l => '<div class="row">'+av(l.to)+'<div class="main"><div class="t">'+esc(mName(l.to))+' owes '+esc(srcName(l.from))+'</div><div class="m">'+esc(l.note || 'Loan')+' · '+rm2(l.amt)+' on '+esc(dShort(l.date))+'</div></div><div class="amt">'+rm2(loanLeft(l))+'</div><button class="btn ghost" data-repay="'+esc(l.id)+'" style="min-height:36px;padding:6px 12px">Repay</button></div>').join('')+'</div>';
 const recent = S.pocket.slice().sort((a,b) => (b.date+b.at).localeCompare(a.date+a.at));
 h += '<div class="card"><h3>History</h3>' + (recent.length ? recent.slice(0, 30).map(pkRow).join('') : '<div class="m" style="color:var(--muted)">Nothing yet. Tap Give to send money to someone: duit belanja for school, living money, a gift, or a loan.</div>') + '</div>';
 return h + '<p class="note">Money given from the household pot comes off the pot that month. Money given from you comes off your own money in Me. Loan repayments come back the same way.</p>'; }
function giveForm(to, x){ x = x || {kind: 'snack', from: meId() || 'home', to: to || '', date: today()};
 const srcs = [['home', 'Household pot'], ...S.members.filter(m => ADULT(m)).map(m => [m.id, m.id === meId() ? 'Me ('+m.name+')' : m.name])];
 openSheet({item: x, col: 'pocket', title: x.id ? 'Edit' : 'Give money', submit: 'Save', body:
  field('To', '<select name="to">'+S.members.map(m => opt(m.id, m.name, x.to)).join('')+'</select>') +
  '<div class="two"><div>'+field('From', '<select name="from">'+srcs.map(([v,l]) => opt(v, l, x.from)).join('')+'</select>')+'</div><div>'+field('Type', '<select name="kind">'+['snack','living','gift','loan'].map(k => opt(k, PK[k], x.kind)).join('')+'</select>')+'</div></div>' +
  '<div class="two"><div>'+field('Amount (RM)', inp('amt', x.amt, 'inputmode="decimal" required'))+'</div><div>'+field('Date', '<input type="date" name="date" value="'+esc(x.date)+'">')+'</div></div>' +
  field('Note (optional)', inp('note', x.note, 'placeholder="e.g. Duit belanja sekolah, minggu ini"')),
  onDelete: x.id ? () => { const prev = strip(x); api.del('pocket', x.id); toast('Removed', () => api.set('pocket', x.id, prev)); } : null,
  onSubmit: f => { const amt = num(f.amt.value); if (!amt) { f.amt.focus(); return false; } const d = {to: f.to.value, from: f.from.value, kind: f.kind.value, amt, date: f.date.value || today(), note: f.note.value.trim()};
   if (x.id) api.upd('pocket', x.id, d); else { api.add('pocket', {...d, by: meId() || '', at: new Date().toISOString(), ex: false}); toast(rm2(amt) + ' ' + (d.kind === 'loan' ? 'lent to ' : 'given to ') + mName(d.to), {icon:'heart'}); } } }); }
function spentForm(who, x){ x = x || {kind: 'spent', to: who, date: today()};
 openSheet({title: 'Spent from ' + mName(x.to) + '\'s pocket', submit: 'Save', body:
  '<div class="two"><div>'+field('Amount (RM)', inp('amt', x.amt, 'inputmode="decimal" required'))+'</div><div>'+field('Date', '<input type="date" name="date" value="'+esc(x.date)+'">')+'</div></div>' + field('On what (optional)', inp('note', x.note, 'placeholder="e.g. Kantin, buku"')),
  onDelete: x.id ? () => { const prev = strip(x); api.del('pocket', x.id); toast('Removed', () => api.set('pocket', x.id, prev)); } : null,
  onSubmit: f => { const amt = num(f.amt.value); if (!amt) { f.amt.focus(); return false; } const d = {to: x.to, from: x.to, kind: 'spent', amt, date: f.date.value || today(), note: f.note.value.trim()};
   if (x.id) api.upd('pocket', x.id, d); else api.add('pocket', {...d, by: meId() || '', at: new Date().toISOString(), ex: false}); } }); }
function repayForm(l, x){ x = x || {amt: loanLeft(l), date: today()};
 openSheet({title: mName(l.to) + ' repays ' + srcName(l.from), submit: 'Save', body:
  '<p class="note" style="margin-top:0">Loan of '+rm2(l.amt)+(l.note ? ' for '+esc(l.note) : '')+'. Still owed: '+rm2(loanLeft(l))+'.</p><div class="two"><div>'+field('Amount (RM)', inp('amt', x.amt, 'inputmode="decimal" required'))+'</div><div>'+field('Date', '<input type="date" name="date" value="'+esc(x.date)+'">')+'</div></div>' +
  '<label class="cb"><input type="checkbox" name="frompk"> Pay from '+esc(mName(l.to))+'\'s pocket</label>',
  onDelete: x.id ? () => { const prev = strip(x); api.del('pocket', x.id); toast('Removed', () => api.set('pocket', x.id, prev)); } : null,
  onSubmit: f => { const amt = num(f.amt.value); if (!amt) { f.amt.focus(); return false; } const d = {from: l.to, to: l.from, kind: 'repay', loan: l.id, amt, date: f.date.value || today(), note: 'Repaid' + (l.note ? ': ' + l.note : ''), outside: !f.frompk.checked};
   if (x.id) api.upd('pocket', x.id, d); else { const left = loanLeft(l); api.add('pocket', {...d, by: meId() || '', at: new Date().toISOString(), ex: false}); toast(amt >= left ? 'Loan fully repaid. Alhamdulillah!' : rm2(amt) + ' repaid, ' + rm2(left - amt) + ' to go', {icon: amt >= left ? 'party' : 'ok'}); } } }); }

function addMeForm(){ const n = (user && user.displayName || '').split(' ')[0];
 openSheet({title: 'Add me to the household', submit: 'Add me', body: field('My name', inp('n', n, 'required')) + field('I am', '<select name="r">'+ROLES.filter(r => r !== 'Child').map(r => opt(r, r, S.members.some(m => m.role === 'Husband') ? 'Wife' : 'Husband')).join('')+'</select>') + '<p class="note">Linked to '+esc(user ? user.email : '')+', so the app knows it is you on any phone.</p>',
  onSubmit: f => { const name = f.n.value.trim(); if (!name) { f.n.focus(); return false; } api.add('members', {name, role: f.r.value, email: user.email.toLowerCase(), color: COLORS[S.members.length % COLORS.length], ex: false}); toast('Welcome, ' + name + '!', {icon:'heart'}); } }); }

function extraForm(e){ const k = (e && e.k) || monthK('home'); e = e || {who: meId() || '', k};
 const adults = S.members.filter(m => m.role !== 'Child');
 openSheet({item: e, col: 'extras', title: e.id ? 'Extra chip-in' : 'Add extra chip-in', submit:'Save', body:
  field('Amount (RM)', inp('amt', e.amt, 'inputmode="decimal" placeholder="e.g. 500" required')) +
  '<div class="two"><div>'+field('From', '<select name="who">'+adults.map(m => opt(m.id, m.name, e.who)).join('')+'</select>')+'</div><div>'+field('For month', '<input type="month" name="k" value="'+esc(e.k)+'">')+'</div></div>' +
  field('Note (optional)', inp('note', e.note, 'placeholder="e.g. Bonus, side job, duit raya"')) +
  '<p class="note">This adds to the household pot for that month only. The regular chip-in (set in Me) repeats every month.</p>',
  onDelete: e.id ? () => { const prev = strip(e); api.del('extras', e.id); toast('Extra chip-in removed', () => api.set('extras', e.id, prev)); } : null,
  onSubmit: f => { const amt = num(f.amt.value); if (!amt) { f.amt.focus(); return false; } const d = {amt, who: f.who.value, k: f.k.value || k, note: f.note.value.trim()};
   if (e.id) api.upd('extras', e.id, d); else { api.add('extras', {...d, at: new Date().toISOString(), ex: false}); toast('Terima kasih! ' + rm(amt) + ' extra added to ' + mLabel(d.k), {icon:'heart'}); } } }); }

// The app can stay open for days on a phone: when the date changes, jump the calendar and money views back to today.
let lastDay = today();
function dayRollover(){ const t = today(); if (t === lastDay) return; lastDay = t; ui.month = null; ui.calMonth = ym(t); ui.day = null; render(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) dayRollover(); });
setInterval(dayRollover, 60000);

/* ---------- clock: the time where this phone is, with its place name ---------- */
// The rest of the app (today, due dates, budgets) stays on Malaysia time; only the clock card follows the phone.
const TZ = 'Asia/Kuala_Lumpur';
const phoneTZ = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || TZ; } catch(e) { return TZ; } };
const tzCity = z => z === TZ ? 'Malaysia' : String(z).split('/').pop().replace(/_/g, ' ');
// Place name: from the phone's location (asked once, on a tap), looked up on OpenStreetMap, kept on this phone only.
const CPKEY = 'rumah:clockPlace';
let clkPlace = (() => { try { return JSON.parse(localStorage.getItem(CPKEY) || 'null'); } catch(e) { return null; } })(), clkBusy = false;
function clockFind(manual){ if (clkBusy) return; clkBusy = true; if (manual) clockLabel();
 findPlace(r => { clkBusy = false; if (r && r.place) { clkPlace = {place: r.place, at: Date.now()}; try { localStorage.setItem(CPKEY, JSON.stringify(clkPlace)); } catch(e) {} }
  else if (manual) toast('Could not find where you are. Allow location for this app in your phone settings, then tap again.', {icon: 'info', ms: 6000});
  clockLabel(); }); }
// Refresh by itself (no prompt) when location is already allowed and the name is over 15 minutes old.
function clockAuto(){ if (clkBusy || (clkPlace && Date.now() - clkPlace.at < 15 * 60e3) || !navigator.permissions) return;
 navigator.permissions.query({name: 'geolocation'}).then(s => { if (s.state === 'granted') clockFind(false); }, () => {}); }
function clockTz(){ const z = phoneTZ(), off = new Intl.DateTimeFormat('en-US', {timeZone: z, timeZoneName: 'shortOffset'}).formatToParts(new Date()).find(x => x.type === 'timeZoneName');
 const my = z === TZ ? '' : ' · Malaysia ' + new Intl.DateTimeFormat('en-MY', {timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true}).format(new Date());
 return tzCity(z) + ' time' + (z === TZ ? '' : (off ? ' · ' + off.value : '') + my); }
function clockLabelHtml(){
 if (clkBusy && !clkPlace) return '📍 Finding where you are…';
 if (clkPlace && clkPlace.place) return '<button type="button" class="cplace" data-clkplace="1" aria-label="Update my place">📍 '+esc(clkPlace.place)+'</button><span class="ctzs">'+esc(clockTz())+'</span>';
 return '<button type="button" class="cplace" data-clkplace="1">📍 Show my place</button><span class="ctzs">'+esc(clockTz())+'</span>'; }
function clockLabel(){ const el = document.getElementById('clkZ'); if (el) el.innerHTML = clockLabelHtml(); }
document.addEventListener('click', e => { if (!e.target.closest('[data-clkplace]')) return; e.preventDefault(); clockFind(true); });
function clockParts(){ const d = new Date(), Z = phoneTZ(); const g = o => new Intl.DateTimeFormat('en-MY', {timeZone: Z, ...o}).format(d);
 const hm = g({hour:'numeric', minute:'2-digit', hour12:true}).replace(/\s*(am|pm)$/i, ''); const ap = g({hour:'numeric', hour12:true}).match(/am|pm/i)?.[0].toUpperCase() || '';
 const h24 = +new Intl.DateTimeFormat('en-GB', {timeZone: Z, hour:'2-digit', hour12:false}).format(d) % 24;
 const greet = h24 < 5 ? 'Selamat malam' : h24 < 12 ? 'Selamat pagi' : h24 < 14 ? 'Selamat tengah hari' : h24 < 19 ? 'Selamat petang' : 'Selamat malam';
 return {hm, ap, day: g({weekday:'long'}), hari: g({weekday:'long'}).replace(/^\w+/, w => ({Monday:'Isnin',Tuesday:'Selasa',Wednesday:'Rabu',Thursday:'Khamis',Friday:'Jumaat',Saturday:'Sabtu',Sunday:'Ahad'})[w] || w), date: g({day:'numeric', month:'long', year:'numeric'}), greet}; }
function clockCard(){ const c = clockParts(); return '<div class="card clock" aria-live="off"><div class="cg" id="clkG">'+c.greet+(me() ? ', '+esc(me().name) : '')+'</div><div class="ct"><span id="clkT">'+c.hm+'</span><small id="clkA">'+c.ap+'</small></div><div class="cd"><b id="clkD">'+c.day+'</b> <span class="m" id="clkH">'+c.hari+'</span></div><div class="cdt" id="clkDt">'+c.date+'</div><div class="ctz" id="clkZ">'+clockLabelHtml()+'</div></div>'; }
setInterval(() => { const el = document.getElementById('clkT'); if (!el) return; const c = clockParts(); const set = (id, v) => { const e = document.getElementById(id); if (e && e.textContent !== v) e.textContent = v; };
 set('clkT', c.hm); set('clkA', c.ap); set('clkD', c.day); set('clkH', c.hari); set('clkDt', c.date); set('clkG', c.greet + (me() ? ', ' + me().name : '')); if (new Date().getSeconds() === 0) { clockLabel(); clockAuto(); } }, 1000);
setTimeout(clockAuto, 1500); document.addEventListener('visibilitychange', () => { if (!document.hidden) clockAuto(); });

/* ---------- notes for each other ---------- */
const NOTE_COL = ['#f6dc8c','#f2b8a6','#bcd4b4','#b9cde3'];
const ago = at => { const s = (Date.now() - new Date(at)) / 1000; if (!(s >= 0) || s < 60) return 'just now'; if (s < 3600) return Math.floor(s/60) + ' min ago'; if (s < 86400) return Math.floor(s/3600) + 'h ago'; const d = Math.floor(s/86400); return d === 1 ? 'yesterday' : d + ' days ago'; };
const noteForMe = n => { const m = meId(); return !!m && n.from !== m && (!n.to || n.to === m); };
const noteFresh = n => noteForMe(n) && !(n.seen || []).includes(meId());
// Notes: a selfie makes it a polaroid with the words as its caption. Tap a note to open it. Saved notes leave Home and live in Memories.
const okNotePhoto = p => typeof p === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(p) && p.length < 400000;
const ALBUM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="14" height="15" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/><path d="M10 15.5c-2.6-1.7-4-3-4-4.6 0-1.1.9-1.9 2-1.9.8 0 1.5.4 2 1.1.5-.7 1.2-1.1 2-1.1 1.1 0 2 .8 2 1.9 0 1.6-1.4 2.9-4 4.6z"/></svg>';
// Place tag on selfie notes: the phone's location becomes a short place name (OpenStreetMap, rough position only); only the name is saved.
const geoTag = n => n && n.geo && n.geo.place ? '<div class="ngeo">📍 '+esc(String(n.geo.place).slice(0, 60))+'</div>' : '';
const placeName = a => { a = a || {}; const near = a.neighbourhood || a.suburb || a.village || a.hamlet || a.quarter || a.town || a.city_district || '', big = a.city || a.town || a.municipality || a.county || a.state || ''; return [near, big].filter((x, i, l) => x && l.indexOf(x) === i).join(', '); };
function findPlace(done){ if (!('geolocation' in navigator)) return done(null);
 navigator.geolocation.getCurrentPosition(async pos => { try { const {latitude: la, longitude: lo} = pos.coords;
   const j = await (await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&accept-language=en&lat='+la.toFixed(3)+'&lon='+lo.toFixed(3))).json();
   const place = placeName(j.address).slice(0, 60); done(place ? {place} : null); } catch(e) { done(null); } }, () => done(null), {enableHighAccuracy: false, timeout: 12000, maximumAge: 300000}); }
function noteTile(n, small){ const hearts = n.hearts || [], mine = hearts.includes(meId()), ph = okNotePhoto(n.photo);
 return '<div class="note-p'+(ph ? ' pol' : '')+(noteFresh(n) ? ' fresh' : '')+'" style="--nc:'+NOTE_COL[(n.color||0) % NOTE_COL.length]+'"><div class="nbody" data-nopen="'+esc(n.id)+'" role="button" tabindex="0" aria-label="Open note">'+(ph ? '<img class="nph" src="'+n.photo+'" alt="Selfie from '+esc(mName(n.from))+'">' : '')+(n.text ? '<div class="nt">'+esc(n.text).replace(/\n/g,'<br>')+'</div>' : '')+geoTag(n)+'</div><div class="nm">'+esc(mName(n.from))+' → '+(n.to ? esc(mName(n.to)) : 'Everyone')+' · '+(small && n.at ? esc(dShort(n.at.slice(0,10))) : ago(n.at))+'</div>'+(small ? '' : '<div class="na"><button class="nh'+(mine?' on':'')+'" data-nheart="'+esc(n.id)+'" aria-label="Love this note">♥'+(hearts.length ? ' '+hearts.length : '')+'</button><button class="link" data-nsave="'+esc(n.id)+'">Save</button><button class="link" data-ndone="'+esc(n.id)+'">Done</button></div>')+'</div>'; }
// Replies stick onto the note they answer: the card shows one stack per conversation, newest activity first.
const rootOf = n => { const r = n && n.replyTo && byId('notes', n.replyTo); return r || n; };
const repliesOf = r => S.notes.filter(x => x.replyTo === r.id).sort((a, b) => (a.at||'').localeCompare(b.at||''));
const lastAt = r => repliesOf(r).reduce((t, x) => (x.at||'') > t ? x.at : t, r.at || '');
function noteStack(r){ const rs = repliesOf(r); if (!rs.length) return noteTile(r); const l = rs[rs.length - 1], fresh = rs.some(noteFresh);
 return '<div class="nstack"><div class="nrep'+(fresh ? ' fresh' : '')+'" data-nopen="'+esc(r.id)+'" role="button" tabindex="0" style="--nc:'+NOTE_COL[(l.color||0) % NOTE_COL.length]+'">'+(okNotePhoto(l.photo) ? '<img class="nthumb" src="'+l.photo+'" alt="">' : '')+'<div><div class="nt">'+esc(l.text || 'Selfie')+'</div><div class="nm">↩ '+esc(mName(l.from))+' · '+ago(l.at)+(rs.length > 1 ? ' · '+rs.length+' replies' : '')+'</div></div></div>'+noteTile(r)+'</div>'; }
function notesCard(){ const all = S.notes.filter(n => !n.replyTo || !byId('notes', n.replyTo)).sort((a,b) => lastAt(b).localeCompare(lastAt(a))), ns = all.filter(n => !n.saved), mem = all.filter(n => n.saved).length;
 return '<div class="card"><h3>Notes for each other <span style="display:flex;gap:12px;align-items:center">'+(mem ? '<button class="link memb" data-act="memories" aria-label="Memories, '+mem+' saved">'+ALBUM+'<span>'+mem+'</span></button>' : '')+'<button class="link" data-act="ask">+ Ask or note</button></span></h3>' + (ns.length ? '<div class="notes">'+ns.slice(0,6).map(noteStack).join('')+'</div>'+(ns.length > 6 ? '<details><summary>Older notes ('+(ns.length-6)+')</summary><div class="notes">'+ns.slice(6).map(noteStack).join('')+'</div></details>' : '') : '<div class="m" style="color:var(--muted)">'+(mem ? 'No new notes. Your saved ones are in Memories.' : 'No notes yet. Leave one: "Dah beli susu", "Jangan lupa ambil Aiman pukul 1", or just "Love you". Add a selfie to make it a polaroid.')+'</div>') + '</div>'; }
function noteView(n){ if (!n) return; n = rootOf(n); const ph = okNotePhoto(n.photo), hearts = n.hearts || [], rs = repliesOf(n);
 openSheet({title: 'From ' + mName(n.from), body: '<div class="nview'+(ph ? ' pol' : '')+'" style="--nc:'+NOTE_COL[(n.color||0) % NOTE_COL.length]+'">'+(ph ? '<img src="'+n.photo+'" alt="">' : '')+(n.text ? '<div class="nt">'+esc(n.text).replace(/\n/g,'<br>')+'</div>' : '')+geoTag(n)+'</div>' +
  '<p class="note">'+esc(mName(n.from))+' → '+(n.to ? esc(mName(n.to)) : 'Everyone')+' · '+esc(n.at ? new Date(n.at).toLocaleString('en-MY', {timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit'}) : '')+(hearts.length ? ' · ♥ '+esc(hearts.map(mName).join(', ')) : '')+'</p>' +
  (rs.length ? '<div class="nreplies">'+rs.map(x => '<div class="nrv" style="--nc:'+NOTE_COL[(x.color||0) % NOTE_COL.length]+'">'+(okNotePhoto(x.photo) ? '<img src="'+x.photo+'" alt="">' : '')+(x.text ? '<div class="nt">'+esc(x.text).replace(/\n/g,'<br>')+'</div>' : '')+geoTag(x)+'<div class="nm">↩ '+esc(mName(x.from))+' · '+esc(x.at ? new Date(x.at).toLocaleString('en-MY', {timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'}) : '')+'</div></div>').join('')+'</div>' : '') +
  (n.day ? '<p class="note" style="margin-top:-4px">About '+esc(pd(n.day).toLocaleDateString('en-MY', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}))+'</p>' : '') + '<p style="margin:0 0 10px"><button type="button" class="link" id="nvC">See this day on the calendar</button></p>' +
  '<div class="acts" style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn ghost" id="nvH">'+(hearts.includes(meId()) ? '♥ Loved' : '♥ Love')+'</button><button type="button" class="btn ghost" id="nvS">'+(n.saved ? 'Remove from Memories' : 'Save to Memories')+'</button><button type="button" class="btn ghost" id="nvR">Reply</button>'+(n.saved ? '' : '<button type="button" class="btn ghost" id="nvD">Done</button>')+'</div>'});
 $('#nvH').onclick = () => { if (!meId()) return; api.upd('notes', n.id, {hearts: hearts.includes(meId()) ? hearts.filter(x => x !== meId()) : [...hearts, meId()]}); setTimeout(() => noteView(byId('notes', n.id)), 80); };
 $('#nvS').onclick = () => { closeSheet(); noteSave(n, !n.saved); };
 $('#nvC').onclick = () => { closeSheet(); const d = noteDay(n); ui.day = d; ui.calMonth = ym(d); ui.plan = 'calendar'; location.hash = 'plan'; render(); };
 $('#nvR').onclick = () => { closeSheet(); setTimeout(() => noteForm(n.from !== meId() ? n.from : (n.to || ''), n), 60); };
 const dn = $('#nvD'); if (dn) dn.onclick = () => { closeSheet(); const all = [n, ...rs], prev = all.map(x => [x.id, strip(x)]); all.forEach(x => api.del('notes', x.id)); toast(rs.length ? 'Note and replies cleared' : 'Note cleared', () => prev.forEach(([id, d]) => api.set('notes', id, d))); }; }
function noteSave(n, on){ api.upd('notes', n.id, on ? {saved: true, savedBy: meId() || '', savedAt: new Date().toISOString()} : {saved: false});
 toast(on ? 'Saved to Memories' : 'Back on Home', {icon: on ? 'heart' : 'ok', action: on ? {label: 'Open', fn: memoriesForm} : null, undo: () => api.upd('notes', n.id, {saved: !on})}); }
function memoriesForm(){ const ms = S.notes.filter(n => n.saved && !(n.replyTo && byId('notes', n.replyTo))).sort((a,b) => (b.at||'').localeCompare(a.at||''));
 openSheet({title: 'Memories', body: ms.length ? '<p class="note" style="margin-top:0">Notes you saved. Tap one to open it.</p><div class="notes mem">'+ms.map(n => noteTile(n, true)).join('')+'</div>' : '<p class="note">Nothing saved yet. Open a note and tap Save to Memories.</p>'});
 document.querySelectorAll('#sheetBody [data-nopen]').forEach(x => x.onclick = e => { e.stopPropagation(); noteView(byId('notes', x.dataset.nopen)); }); }
function noteForm(to, re){ const others = S.members.filter(m => m.id !== meId()); re = re ? rootOf(re) : null;
 openSheet({title: re ? 'Reply to ' + mName(re.from === meId() ? (re.to || re.from) : re.from) : 'Leave a note', submit: re ? 'Send reply' : 'Post note', body:
  (re ? '<div class="nquote" style="--nc:'+NOTE_COL[(re.color||0) % NOTE_COL.length]+'">'+(okNotePhoto(re.photo) ? '<img class="nthumb" src="'+re.photo+'" alt="">' : '')+'<div>'+esc((re.text || 'Selfie').slice(0, 120))+'<div class="m">'+esc(mName(re.from))+'</div></div></div><p class="note" style="margin-top:4px">Your reply sticks onto this note.</p>' : '') +
  '<label>For</label><div class="chips" style="margin-bottom:0"><label class="chip"><input type="radio" name="to" value=""'+(to ? '' : ' checked')+' hidden>Everyone</label>'+others.map(m => '<label class="chip"><input type="radio" name="to" value="'+esc(m.id)+'"'+(to === m.id ? ' checked' : '')+' hidden>'+esc(m.name)+'</label>').join('')+'</div>' +
  field('Note', '<textarea name="text" rows="4" maxlength="500" placeholder="e.g. Dah masak nasi, lauk dalam peti"></textarea>') +
  '<label>Selfie (optional)</label><div class="nsel"><label class="btn ghost"><input type="file" name="selfie" accept="image/*" capture="user" hidden>Take a selfie</label><label class="btn ghost"><input type="file" name="selfie2" accept="image/*" hidden>Choose photo</label><img id="nPrev" hidden alt=""></div><p class="note ngeo-f" id="nGeo" hidden></p><p class="note" style="margin-top:4px">With a photo, your note becomes a polaroid and the words are its caption.</p>' +
  field('About a day (optional)', '<input type="date" name="nday" value="">') + '<p class="note" style="margin-top:-4px">Every note shows on the calendar on the day it was posted. Pick a day here to put it on that day instead, like a trip or a school event.</p>' +
  '<label>Paper</label><div class="colors">'+NOTE_COL.map((c,i) => '<label><input type="radio" name="nc" value="'+i+'"'+(i === 0 ? ' checked' : '')+'><span style="background:'+c+'"></span></label>').join('')+'</div>',
  onSubmit: f => { const text = f.text.value.trim(); if (!text && !photo) { f.text.focus(); return false; } const toV = [...document.querySelectorAll('#sheetForm [name=to]')].find(r => r.checked)?.value || '';
   api.add('notes', {text, from: meId() || '', to: toV, at: new Date().toISOString(), color: +([...f.nc].find(r => r.checked)?.value || 0), seen: [], hearts: [], ex: false, ...(photo ? {photo} : {}), ...(photo && geo && geo.place ? {geo: {place: geo.place}} : {}), ...(f.nday.value ? {day: f.nday.value} : {}), ...(re ? {replyTo: re.id, title: (mName(meId()) || 'Someone') + ' replied to your note'} : {})});
   toast('Note left for ' + (toV ? mName(toV) : 'everyone'), {icon:'heart'}); } });
 const chips = () => document.querySelectorAll('#sheetForm .chips .chip').forEach(l => l.classList.toggle('on', l.querySelector('input').checked)); chips();
 document.querySelectorAll('#sheetForm input[name=to]').forEach(r => r.onchange = chips);
 let photo = ''; document.querySelectorAll('#sheetForm .nsel input[type=file]').forEach(i => i.onchange = async () => { const fl = i.files[0]; if (!fl) return; try { const p = await squarePhoto(fl, 640, 0.74); if (!okNotePhoto(p)) throw 0; photo = p; const im = $('#nPrev'); im.src = p; im.hidden = false; if (i.name === 'selfie') { const q = ++geoReq; geo = 'busy'; geoShow(); findPlace(g => { if (q === geoReq) { geo = g; geoShow(); } }); } } catch(e) { toast('Could not read that photo. Try a JPG or PNG.'); } });
 let geo = null, geoReq = 0; const geoShow = () => { const el = $('#nGeo'); if (!el) return; el.hidden = !geo; el.innerHTML = geo === 'busy' ? '📍 Finding where you are…' : geo && geo.place ? '📍 '+esc(geo.place)+' <button type="button" class="link" id="nGeoOff">Remove</button>' : ''; const off = $('#nGeoOff'); if (off) off.onclick = () => { geoReq++; geo = null; geoShow(); }; };
 setTimeout(() => $('#sheetForm textarea')?.focus(), 80); }
const noteSeenNow = new Set();
function noteSeen(){ if (ui.tab !== 'home' || document.hidden || !meId()) return; S.notes.filter(n => noteFresh(n) && !noteSeenNow.has(n.id)).forEach(n => { noteSeenNow.add(n.id); setTimeout(() => bg(() => api.upd('notes', n.id, {seen: [...(n.seen||[]), meId()]}, true)), 5000); }); }
const announcedNotes = new Set();
function announceNotes(){ const neu = S.notes.filter(n => noteFresh(n) && !announcedNotes.has(n.id)); if (!neu.length) return; neu.forEach(n => announcedNotes.add(n.id));
 const n = neu[0]; const msg = neu.length === 1 ? mName(n.from) + ': ' + (n.text.length > 70 ? n.text.slice(0,70) + '…' : n.text) : neu.length + ' new notes for you';
 if (ui.tab !== 'home' && isLive()) toast(msg, {icon:'heart', action: {label:'Read', fn: () => { location.hash = 'home'; }}, ms: 9000}); }

/* ---------- "assigned to you" notes ---------- */
const announced = new Set();
function announce(list){ const neu = list.filter(c => !announced.has(c.id)); if (!neu.length) return; neu.forEach(c => announced.add(c.id));
 if (ui.tab === 'chores' && !document.hidden) { setTimeout(() => neu.forEach(c => api.upd('chores', c.id, {newFor: ''})), 4000); }
 const by = mName(neu[0].by); const msg = neu.length === 1 ? by + ' assigned you: ' + neu[0].title : neu.length + ' new chores for you, from ' + by + (neu.some(c => c.by !== neu[0].by) ? ' and others' : '');
 if (isLive()) toast(msg, {icon:'info', action: {label:'View', fn: () => { location.hash = 'chores'; neu.forEach(c => api.upd('chores', c.id, {newFor: ''})); }}, ms: 9000}); }
// In-app notes only for things that arrive while the app is open. What came in while it was closed
// goes under the bell, so opening the app never replays a pile of old changes.
// (The phone's own notifications come from the push sender only, so they are never doubled here.)
function isLive(){ if (mode === 'local') return true; if (!loaded) { isLive.t = 0; return false; } if (!isLive.t) isLive.t = Date.now(); return Date.now() - isLive.t > 4000; }
// Push to this phone even when the app is closed: register a push token the sender (functions/) can use.
let pushDone = false;
async function registerPush(){ if (pushDone || !vapidKey || !fs || !user || !meId() || !('serviceWorker' in navigator) || Notification.permission !== 'granted') return; pushDone = true;
 try { const M = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js'); if (!(await M.isSupported())) return;
  const token = await M.getToken(M.getMessaging(fbApp), {vapidKey, serviceWorkerRegistration: await navigator.serviceWorker.ready});
  if (token) api.set('tokens', token, {member: meId(), email: user.email.toLowerCase(), at: new Date().toISOString(), ua: navigator.userAgent.slice(0, 120)}); }
 catch(e) { pushDone = false; console.warn('push', e); } }
async function askNotify(){ if (!('Notification' in window)) return toast('This browser can\'t show notifications. On iPhone, add the app to your Home Screen first.', {icon:'err'}); const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Notifications are on for this phone.' : 'Notifications are off. You can allow them in your browser settings.', {icon: p === 'granted' ? 'ok' : 'info'}); closeSheet(); if (p === 'granted') registerPush(); }

function vChores(){ return segBar([['list','To do'],['done','Done'],['rewards','Rewards'], ...(kidMode() ? [] : [['wishes','Wishes']])], ui.chore, 'data-chore-seg') + (ui.chore === 'done' ? vDone() : ui.chore === 'rewards' ? vRewards() : ui.chore === 'wishes' && !kidMode() ? vWishes() : vChoreList()); }
// One switcher style everywhere: icon above a short label, always one row.
const SEGI = {"groceries": "<path d=\"M3 4h2l2.4 11h11l2-8H6.2\"/><circle cx=\"9\" cy=\"19.5\" r=\"1.5\"/><circle cx=\"17\" cy=\"19.5\" r=\"1.5\"/>", "house": "<path d=\"M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z\"/><path d=\"M10 21v-6h4v6\"/>", "tax": "<path d=\"M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/>", "wishes": "<path d=\"M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z\"/>", "list": "<rect x=\"4\" y=\"3\" width=\"16\" height=\"18\" rx=\"2\"/><path d=\"M8 9l2 2 4-4M8 16h8\"/>", "done": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M8 12l3 3 5-6\"/>", "rewards": "<path d=\"M4 11h16v9H4zM3 7h18v4H3zM12 7v13\"/><path d=\"M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0\"/>", "repair": "<path d=\"M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z\"/>", "service": "<path d=\"M20 12a8 8 0 1 1-2.3-5.7\"/><path d=\"M20 4v5h-5\"/>", "plan": "<path d=\"M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z\"/>", "budget": "<path d=\"M12 3v9l7 4\"/><circle cx=\"12\" cy=\"12\" r=\"9\"/>", "bills": "<path d=\"M6 3h12v18l-3-2-3 2-3-2-3 2z\"/><path d=\"M9 8h6M9 12h6\"/>", "savings": "<path d=\"M5 11a7 6 0 0 1 13-2h2v4l-2 1v3h-3v-2H9v2H6v-3a6 6 0 0 1-1-3z\"/><circle cx=\"15\" cy=\"10\" r=\".8\" fill=\"currentColor\"/>", "pockets": "<path d=\"M4 7h16v12H4z\"/><path d=\"M4 7l2-3h12l2 3M14 13h3\"/>", "calendar": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 10h18M8 3v4M16 3v4\"/>", "meals": "<path d=\"M4 3v8a3 3 0 0 0 6 0V3M7 3v18M17 3c-2 0-3 3-3 6s1 4 3 4v8\"/>", "lists": "<path d=\"M9 6h11M9 12h11M9 18h11\"/><circle cx=\"4.5\" cy=\"6\" r=\"1\"/><circle cx=\"4.5\" cy=\"12\" r=\"1\"/><circle cx=\"4.5\" cy=\"18\" r=\"1\"/>"};
const segBar = (items, cur, attr) => '<div class="seg" style="--n:'+items.length+'" role="tablist">'+items.map(([v,l]) => '<button type="button" role="tab" aria-selected="'+(cur===v)+'" class="'+(cur===v?'on':'')+'" '+attr+'="'+v+'">'+(SEGI[v] ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+SEGI[v]+'</svg>' : '')+(l.includes('|') ? '<span class="lg">'+l.split('|')[0]+'</span><span class="sm">'+l.split('|')[1]+'</span>' : '<span>'+l+'</span>')+'</button>').join('')+'</div>';
/* ---------- kids view and wishes ---------- */
const WK = {packet: 'Money packet', birthday: 'Birthday wish', gift: 'Gift', other: 'Something else'};
const WS = {asked: ['Waiting', 'soon'], ok: ['Approved', 'ok'], no: ['Not now', ''], got: ['Got it!', 'ok'], reward: ['Earn it with points', 'soon']};
const sha = async s => { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('rumah-pin:' + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); };
function pinForm(then){ openSheet({title: settings().kidPin ? 'Change the parent PIN' : 'Set a parent PIN', submit: 'Save PIN', body:
  '<p class="note" style="margin-top:0">Ayah and Mama use this PIN to leave the kids view. Pick 4 to 6 numbers the kids do not know.</p>' + field('New PIN', inp('pin', '', 'type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="6"')) + field('Type it again', inp('pin2', '', 'type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="6"')),
  onSubmit: async f => { const p = f.pin.value.trim(); if (!/^\d{4,6}$/.test(p)) { toast('Use 4 to 6 numbers.', {icon: 'info'}); return false; } if (p !== f.pin2.value.trim()) { toast('The two PINs are different.', {icon: 'info'}); return false; }
   await api.set('settings', 'home', {...strip(settings()), kidPin: await sha(p)}); toast('PIN saved.', {icon: 'ok'}); if (then) setTimeout(then, 200); } }); }
function enterKid(id){ if (!settings().kidPin) return pinForm(() => enterKid(id)); closeSheet(); kidId = id; try { localStorage.setItem('rumah:kid', id); } catch(e) {} ui.chore = 'list'; location.hash = 'home'; render(); toast('This phone is now in ' + mName(id) + '\'s view. Tap Exit and enter the PIN to come back.', {icon: 'ok', ms: 7000}); }
function exitKidForm(){ openSheet({title: 'Parent PIN', submit: 'Unlock', body: field('Enter the PIN to leave ' + esc(mName(kidId)) + '\'s view', inp('pin', '', 'type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="6"')),
  onSubmit: async f => { if ((await sha(f.pin.value.trim())) !== settings().kidPin) { f.pin.value = ''; toast('That PIN is not right.', {icon: 'info'}); return false; } kidId = ''; try { localStorage.removeItem('rumah:kid'); } catch(e) {} render(); toast('Back to the parent view.', {icon: 'ok'}); } }); }
function vKidHome(){ const t = today(), id = kidId; const mine = sortChores(S.chores.filter(c => choreOpen(c) && (c.due || t) <= t && (c.who === id || !c.who))); const b = ptsBook(id), ws = weekStatus(id);
 let h = clockCard() + notesCard() + checkCard();
 h += '<div class="card"><h3>My chores today <a href="#chores">All</a></h3>' + (mine.length ? mine.map(choreRow).join('') : '<div class="m" style="color:var(--pandan);font-weight:700">All done for today. Well done!</div>') + '</div>';
 h += '<div class="card"><h3>My points <a href="#chores" data-chore-seg="rewards">Rewards</a></h3><div style="display:flex;align-items:baseline;gap:10px"><span style="font-size:40px;font-weight:800">'+b.bal+'</span><span class="m">points to spend</span></div>'+(b.lastInt || b.lastBonus ? '<div class="m" style="color:var(--pandan)">'+[b.lastBonus ? '+'+b.lastBonus+' clean week' : '', b.lastInt ? '+'+b.lastInt+' interest' : ''].filter(Boolean).join(', ')+' this Monday</div>' : '')+(!ws.late && ws.left ? '<div class="m">'+ws.left+' more chores this week for a +'+WEEK_BONUS+' bonus</div>' : '')+'</div>';
 const myW = S.wishes.filter(w => w.by === id && w.status !== 'got');
 h += '<div class="card"><h3>My wishes <a href="#wishes">All</a></h3>' + (myW.length ? myW.slice(0, 4).map(wishRow).join('') : '<div class="m" style="color:var(--muted)">Wish for something? <button class="link" data-act="wish">Make a wish</button></div>') + '</div>';
 return h; }
function wishForm(w){ w = w || {kind: 'gift', by: kidMode() ? kidId : ''}; const kids = S.members.filter(m => m.role === 'Child');
 openSheet({item: w, col: 'wishes', title: w.id ? 'Wish' : 'Make a wish', submit: 'Send wish', body:
  (kidMode() ? '' : field('Wish from', '<select name="by">'+(kids.length ? kids : S.members).map(m => opt(m.id, m.name, w.by)).join('')+'</select>')) +
  field('What kind', '<select name="kind">'+Object.entries(WK).map(([k, v]) => opt(k, v, w.kind)).join('')+'</select>') +
  field('What do you wish for?', inp('title', w.title, 'required autocomplete="off" placeholder="e.g. Lego set, new football, duit raya"')) +
  '<div class="two"><div>'+field('About how much (RM)', inp('price', w.price, 'inputmode="decimal" placeholder="e.g. 80"'))+'</div><div>'+field('Link (optional)', inp('link', w.link, 'type="url" placeholder="Shopee, Lazada..."'))+'</div></div>' +
  field('Why, or any details', '<textarea name="note" rows="2" placeholder="Colour, size, why you want it">'+esc(w.note || '')+'</textarea>') + attachField(w.file, 'Photo (optional)') +
  (w.id && !kidMode() ? field('Reply to '+esc(mName(w.by))+' (optional)', inp('reply', w.reply, 'placeholder="e.g. Maybe for your birthday"')) : w.reply ? '<p class="note">Reply: '+esc(w.reply)+'</p>' : ''),
  onDelete: w.id ? () => { const prev = strip(w); api.del('wishes', w.id); toast('Wish removed', {undo: () => api.set('wishes', w.id, prev), ms: 6000}); } : null,
  onSubmit: async f => { const title = f.title.value.trim(); if (!title) { f.title.focus(); return false; } const d = {kind: f.kind.value, title, price: num(f.price.value), link: f.link.value.trim(), note: f.note.value.trim(), by: f.by ? f.by.value : (w.by || meId())}; if (f.reply) d.reply = f.reply.value.trim();
   try { const nf = await getAtt(f, false); if (nf !== undefined) d.file = nf; } catch(e) { $('#attMsg').textContent = attachErr(e); return false; }
   if (w.id) api.upd('wishes', w.id, d); else { api.add('wishes', {...d, status: 'asked', at: today()}); toast(kidMode() ? 'Wish sent to Ayah and Mama!' : 'Wish added.', {icon: 'heart'}); } } });
 const getAtt = wireAttach(w.file); }
function wishRow(w){ const st = WS[w.status] || WS.asked; const th = w.file && w.file.thumb ? '<div class="thumb sm"><img src="'+esc(w.file.thumb)+'" alt=""></div>' : av(w.by);
 const acts = kidMode() ? '' : w.status === 'asked' ? '<div class="acts"><button type="button" class="btn" data-wish-ok="'+esc(w.id)+'">Approve</button><button type="button" class="btn ghost" data-wish-reward="'+esc(w.id)+'">Make it a reward</button><button type="button" class="btn ghost" data-wish-no="'+esc(w.id)+'">Not now</button></div>'
  : w.status === 'ok' ? '<div class="acts">'+(w.kind === 'packet' ? '<button type="button" class="btn ghost" data-wish-pocket="'+esc(w.id)+'">Put in pocket</button>' : '')+'<button type="button" class="btn ghost" data-wish-got="'+esc(w.id)+'">Got it</button></div>' : '';
 return '<div class="row wish">'+th+'<div class="main"><div data-edit-wish="'+esc(w.id)+'"><div class="t">'+esc(w.title)+'</div><div class="m">'+esc(WK[w.kind] || 'Wish')+(kidMode() ? '' : ' · '+esc(mName(w.by)))+(w.price ? ' · about '+rm(w.price) : '')+(w.status === 'reward' && w.rewardId ? (() => { const r = S.rewards.find(x => x.id === w.rewardId); return r ? ' · '+ptsTxt(r.cost) : ''; })() : '')+'</div>'+(w.reply ? '<div class="m" style="color:var(--muted)">“'+esc(w.reply)+'”</div>' : '')+'</div>'+acts+'</div><span class="tag '+st[1]+'">'+st[0]+'</span></div>'; }
function vWishes(){ const all = S.wishes.filter(w => !kidMode() || w.by === kidId).sort((a, b) => (b.at||'').localeCompare(a.at||''));
 const ask = all.filter(w => w.status === 'asked'), open = all.filter(w => ['ok','reward'].includes(w.status)), done = all.filter(w => ['got','no'].includes(w.status));
 if (!all.length) return '<div class="card">'+empty('No wishes yet', kidMode() ? 'Wish for a gift, a birthday present or a money packet. Ayah or Mama will see it.' : 'When the kids make a wish in their view, it shows up here for you to approve, turn into a reward, or say not now.', 'Make a wish', 'wish')+'</div>';
 let h = '';
 if (ask.length) h += '<div class="card"><h3>'+(kidMode() ? 'Sent' : 'Waiting for you')+' <span class="m">'+ask.length+'</span></h3>'+ask.map(wishRow).join('')+'</div>';
 if (open.length) h += '<div class="card"><h3>'+(kidMode() ? 'Coming up' : 'Approved and rewards')+'</h3>'+open.map(wishRow).join('')+'</div>';
 if (done.length) h += '<details class="card"><summary>Done ('+done.length+')</summary>'+done.map(wishRow).join('')+'</details>';
 return h; }
/* ---------- house: repairs, servicing, future plans ---------- */
const HK = {repair: 'Repair', service: 'Service', plan: 'Future plan'};
const URG = {urgent: ['Urgent', 'late'], high: ['Soon', 'soon'], med: ['Can wait a bit', ''], low: ['Whenever', '']};
const URG_ORDER = {urgent: 0, high: 1, med: 2, low: 3};
const EVERY = [[1,'Every month'],[3,'Every 3 months'],[6,'Every 6 months'],[12,'Every year'],[24,'Every 2 years']];
const hkOpen = x => x.kind === 'service' ? true : !x.doneAt;
// Cost, who pays and a linked savings goal (tabung), shared by House items and calendar events.
const payerSel = x => field('Paid by', '<select name="paidFrom">'+opt('home', 'Household pot', x.paidFrom || 'home')+S.members.filter(ADULT).map(m => opt(m.id, m.id === meId() ? 'Me ('+m.name+')' : m.name, x.paidFrom)).join('')+'</select>');
const tabungSel = x => field('Saving for it in (tabung)', '<select name="goalId">'+opt('', 'Not linked', x.goalId || '')+S.goals.filter(mineOrHome).map(g => opt(g.id, g.name + (g.target ? ' ('+rm(g.saved||0)+' of '+rm(g.target)+')' : ''), x.goalId)).join('')+opt('new', '+ Start a new savings goal for this', '')+'</select>');
function newGoalFor(title, target, pf, by){ const gid = rid(), home = pf === 'home'; api.set('goals', gid, {name: title, target, saved: 0, by: by || '', where: '', scope: home ? 'home' : 'mine', owner: home ? '' : pf, priv: false, paidFrom: pf, log: [], ex: false, edBy: meId() || '', edAt: stampNow()}); toast('Savings goal "' + title + '" started under Money > Savings.', {icon: 'ok'}); return gid; }
// Pay a plan from a tabung. The select sets the hidden paidFrom / goalId the form already saves.
const tabPf = g => g.paidFrom || (isHome(g) ? 'home' : (g.owner || meId() || 'home'));
const payOpt = (v, label, pf, gid, cur) => '<option value="'+esc(v)+'" data-pf="'+esc(pf)+'" data-g="'+esc(gid)+'"'+(v === cur ? ' selected' : '')+'>'+esc(label)+'</option>';
function payFromSel(x){ const gs = S.goals.filter(mineOrHome), g = x.goalId && gs.find(y => y.id === x.goalId), cur = g ? 't:' + g.id : (x.paidFrom || 'home');
 return field('Paid from', '<select name="payFrom" onchange="const o=this.selectedOptions[0],f=this.form;f.goalId.value=o.dataset.g;f.paidFrom.value=o.dataset.pf">' +
  payOpt('home', 'Household pot', 'home', '', cur) + S.members.filter(ADULT).map(m => payOpt(m.id, m.id === meId() ? 'Me ('+m.name+')' : m.name, m.id, '', cur)).join('') +
  '<optgroup label="From a tabung (savings)">' + gs.map(y => payOpt('t:' + y.id, 'Tabung ' + y.name + ' · ' + rm(y.saved || 0) + ' saved', tabPf(y), y.id, cur)).join('') + payOpt('t:new', '+ Start a new tabung for this', 'home', 'new', cur) + '</optgroup></select>') +
  '<input type="hidden" name="paidFrom" value="'+esc(g ? tabPf(g) : (x.paidFrom || 'home'))+'"><input type="hidden" name="goalId" value="'+esc(g ? g.id : '')+'">' +
  '<p class="note" style="margin-top:-4px">Pick a tabung like Travel and many plans can share it. Tap Pay on the plan when the money goes out.</p>'; }
// Open plans that will take money from this tabung.
const tabPlans = gid => [...S.events.filter(e => e.goalId === gid && e.cost && !e.paidOut && ((e.end || e.date) >= today() || (e.repeat && e.repeat !== 'none'))).map(e => ({t: e.title, a: e.cost})), ...S.upkeep.filter(u => u.goalId === gid && !u.doneAt && u.budget).map(u => ({t: u.title, a: u.budget}))];
function evPay(e){ const g = e && e.goalId && byId('goals', e.goalId); if (!g || !e.cost) return; const gp = strip(g), ep = strip(e), amt = e.cost;
 api.upd('goals', g.id, {saved: Math.max(0, Math.round(((g.saved||0) - amt)*100)/100), log: [...(g.log||[]), {d: today(), a: -amt, by: meId() || '', out: 1, ev: e.id}].slice(-60)});
 api.upd('events', e.id, {paidOut: today()});
 toast(rm2(amt) + ' taken from tabung ' + g.name + ' for ' + e.title + ((g.saved||0) < amt ? '. The tabung only had ' + rm2(g.saved||0) + '.' : '.'), {icon: 'ok', undo: () => { api.set('goals', g.id, gp); api.set('events', e.id, ep); }, ms: 8000}); }
document.addEventListener('click', ev => { const b = ev.target.closest('[data-evpay]'); if (!b) return; ev.preventDefault(); ev.stopPropagation(); evPay(byId('events', b.dataset.evpay)); }, true);
function tabungBar(x, fallback){ const g = x.goalId ? byId('goals', x.goalId) : null; if (!g) return '';
 const tp = tabPlans(g.id); if (tp.length > 1) { const need = sum(tp, p => Number(p.a) || 0), sv = g.saved || 0, gp = need ? Math.min(100, sv / need * 100) : 0;
  return '<div class="tabung"><div class="m">Tabung <b>'+esc(g.name)+'</b>: '+rm(sv)+' saved for '+tp.length+' plans ('+rm(need)+')'+(sv >= need ? ' · enough' : ' · short '+rm(need - sv))+'</div><div class="bar"><i style="width:'+gp.toFixed(1)+'%"></i></div></div>'; } const gt = g.target || fallback || 0, gp = gt ? Math.min(100, (g.saved||0) / gt * 100) : 0;
 return '<div class="tabung"><div class="m">Tabung <b>'+esc(g.name)+'</b>: '+rm(g.saved||0)+(gt ? ' of '+rm(gt)+' · '+Math.floor(gp)+'%' : '')+(gt && (g.saved||0) >= gt ? ' · ready' : '')+'</div><div class="bar"><i style="width:'+gp.toFixed(1)+'%"></i></div></div>'; }
const payTxt = x => !x.paidFrom ? '' : x.paidFrom === 'home' ? 'household pot' : 'paid by ' + (x.paidFrom === meId() ? 'me' : mName(x.paidFrom));
const svcDue = x => x.next || today();
const addMonthsDate = (d, n) => { const k = addMonths(ym(d), n); return k + '-' + String(Math.min(pd(d).getDate(), daysIn(k))).padStart(2,'0'); };
function houseForm(x){ x = x || {kind: ui.house || 'repair', urg: 'med', every: 6, next: addMonthsDate(today(), 6)};
 openSheet({item: x, col: 'upkeep', title: x.id ? 'Edit ' + HK[x.kind].toLowerCase() : 'Add to House', submit: 'Save', body:
  field('Type', '<select name="kind">'+Object.entries(HK).map(([k,v]) => opt(k, v, x.kind)).join('')+'</select>') +
  field('What', inp('title', x.title, 'required autocomplete="off" placeholder="e.g. Aircond service, leaking sink, new sofa"')) +
  '<div class="two"><div>'+field('Where in the house', inp('area', x.area, 'placeholder="e.g. Kitchen, master bedroom"'))+'</div><div>'+field('Cost (RM)', inp('budget', x.budget, 'inputmode="decimal" placeholder="e.g. 250"'))+'</div></div>' +
  payerSel(x) +
  '<div data-k="plan repair">'+tabungSel(x)+'</div>' +
  '<div class="two" data-k="repair plan"><div>'+field('Urgency', '<select name="urg">'+Object.entries(URG).map(([k,v]) => opt(k, v[0], x.urg)).join('')+'</select>')+'</div><div data-k="plan">'+field('Aim for (month)', '<input type="month" name="by" value="'+esc(x.by||'')+'">')+'</div><div data-k="repair">'+field('Who handles it', '<select name="who">'+memberOpts(x.who, 'Not decided / contractor')+'</select>')+'</div></div>' +
  '<div class="two" data-k="service"><div>'+field('Repeats', '<select name="every">'+EVERY.map(([v,l]) => opt(v, l, x.every)).join('')+'</select>')+'</div><div>'+field('Next due', inp('next', x.next, 'type="date"'))+'</div></div>' +
  '<div data-k="service">'+field('Done by (shop and phone)', inp('vendor', x.vendor, 'placeholder="e.g. Ah Seng Aircond 012-345 6789"'))+'</div>' +
  field('Details (optional)', '<textarea name="note" rows="3" placeholder="What is wrong, sizes, quotes you got...">'+esc(x.note||'')+'</textarea>') + attachField(x.file, 'Photo (optional)'),
  onDelete: x.id ? () => { const prev = strip(x); api.del('upkeep', x.id); toast('Deleted', {undo: () => api.set('upkeep', x.id, prev), ms: 6000}); setTimeout(() => { if (!byId('upkeep', x.id)) delFile(x.file); }, 6500); } : null,
  onSubmit: async f => { const title = f.title.value.trim(); if (!title) { f.title.focus(); return false; } const kind = f.kind.value;
   const d = {kind, title, area: f.area.value.trim(), budget: num(f.budget.value), note: f.note.value.trim(), urg: kind === 'service' ? '' : f.urg.value, by: kind === 'plan' ? f.by.value : '', who: kind === 'repair' ? f.who.value : '', every: kind === 'service' ? Number(f.every.value) : 0, next: kind === 'service' ? (f.next.value || today()) : '', vendor: kind === 'service' ? f.vendor.value.trim() : '', paidFrom: f.paidFrom.value, goalId: kind === 'service' ? '' : f.goalId.value};
   if (d.goalId === 'new') d.goalId = newGoalFor(title, d.budget, d.paidFrom, d.by);
   try { const nf = await getAtt(f, false); if (nf !== undefined) d.file = nf; } catch(e) { $('#attMsg').textContent = attachErr(e); return false; }
   ui.house = kind; if (x.id) api.upd('upkeep', x.id, d); else api.add('upkeep', {...d, log: [], addedBy: meId() || '', at: today(), ex: false}); } });
 const getAtt = wireAttach(x.file); const sf = $('#sheetForm');
 const sync = () => { const k = sf.kind.value; sf.querySelectorAll('[data-k]').forEach(el => el.hidden = !el.dataset.k.split(' ').includes(k)); };
 sf.kind.onchange = sync; sync(); }
function houseRow(x){ const th = x.file && x.file.thumb ? '<div class="thumb sm"><img src="'+esc(x.file.thumb)+'" alt=""></div>' : '';
 let tag = '', meta = [];
 if (x.area) meta.push(esc(x.area));
 if (x.kind === 'service') { const dd = diff(svcDue(x)); tag = dd < 0 ? '<span class="tag late">Overdue</span>' : dd <= 14 ? '<span class="tag soon">'+(dd === 0 ? 'Today' : 'In '+dd+'d')+'</span>' : ''; meta.push('Next '+esc(dShort(svcDue(x)))); meta.push(esc((EVERY.find(e => e[0] === x.every)||[0,''])[1].toLowerCase())); const last = (x.log||[]).slice(-1)[0]; if (last) meta.push('last done '+esc(dShort(last.d))); }
 else if (x.doneAt) { tag = '<span class="tag ok">Done</span>'; meta.push((x.kind === 'plan' ? 'Done ' : 'Fixed ') + esc(dShort(x.doneAt))); }
 else { const u = URG[x.urg] || URG.med; tag = '<span class="tag '+u[1]+'">'+u[0]+'</span>'; if (x.by) meta.push('aim '+esc(mLabel(x.by))); if (x.who) meta.push(esc(mName(x.who))); }
 const cost = x.doneAt && x.cost ? rm(x.cost) + ' spent' : x.budget ? rm(x.budget) : '';
 if (x.paidFrom) meta.push(esc(payTxt(x)));
 const tab = x.doneAt ? '' : tabungBar(x, x.budget);
 return '<div class="row">'+th+'<div class="main" data-edit-house="'+esc(x.id)+'"><div class="t">'+esc(x.title)+'</div><div class="m">'+meta.filter(Boolean).join(' · ')+(x.note ? '<br><span style="color:var(--muted)">'+esc(x.note.split('\n')[0].slice(0, 80))+'</span>' : '')+'</div>'+tab+'</div><div style="text-align:right">'+(cost ? '<div class="amt">'+cost+'</div>' : '')+tag+'</div>'+(x.kind === 'service' || !x.doneAt ? '<button class="chk" data-house-done="'+esc(x.id)+'" aria-label="'+(x.kind === 'service' ? 'Mark serviced' : 'Mark done')+'">'+CHECK+'</button>' : '<button class="chk on" data-house-undo="'+esc(x.id)+'" aria-label="Not done">'+CHECK+'</button>')+'</div>'; }
function vHouse(){ const all = S.upkeep, t = today();
 const rep = all.filter(x => x.kind === 'repair'), svc = all.filter(x => x.kind === 'service'), pl = all.filter(x => x.kind === 'plan');
 const openRep = rep.filter(x => !x.doneAt), dueSvc = svc.filter(x => diff(svcDue(x)) <= 30), openPl = pl.filter(x => !x.doneAt);
 let h = segBar([['repair','Repairs'],['service','Servicing'],['plan','Plans']], ui.house, 'data-house-seg');
 h += '<div class="stats"><div class="stat"><div class="l">Repairs to do</div><div class="v">'+openRep.length+'</div></div><div class="stat"><div class="l">Servicing in 30 days</div><div class="v">'+dueSvc.length+'</div></div><div class="stat"><div class="l">Budget needed</div><div class="v">'+rm(sum(openRep, x => x.budget) + sum(dueSvc, x => x.budget) + sum(openPl, x => x.budget))+'</div></div></div>';
 if (ui.house === 'repair') { const a = openRep.slice().sort((p, q) => (URG_ORDER[p.urg]??2) - (URG_ORDER[q.urg]??2) || (p.at||'').localeCompare(q.at||'')), done = rep.filter(x => x.doneAt).sort((p, q) => q.doneAt.localeCompare(p.doneAt));
  h += '<div class="card"><h3>To fix <span class="m">'+rm(sum(a, x => x.budget))+'</span></h3>' + (a.length ? a.map(houseRow).join('') : empty('Nothing broken', 'Snap a photo when something needs fixing, like a leaking pipe or a broken door hinge. Give it a budget and how urgent it is.', 'Add a repair', 'house')) + '</div>';
  if (done.length) h += '<details class="card"><summary>Fixed ('+done.length+')</summary>'+done.slice(0, 40).map(houseRow).join('')+'</details>'; }
 else if (ui.house === 'service') { const a = svc.slice().sort((p, q) => svcDue(p).localeCompare(svcDue(q)));
  h += '<div class="card"><h3>Servicing schedule <span class="m">'+rm(sum(svc, x => x.budget * 12 / (x.every || 12)))+' a year</span></h3>' + (a.length ? a.map(houseRow).join('') : empty('No servicing yet', 'Add things that need regular care: aircond every 6 months, water filter, car, gas tank, pest control, gutters.', 'Add servicing', 'house')) + '</div>' +
   (a.length ? '' : '<div class="card"><h3>Quick add</h3><div class="chips">'+[['Aircond service',6,150],['Water filter change',6,120],['Pest control',6,200],['Gutter and roof check',12,150],['Water heater check',12,100],['Car service',6,350]].map(([n,e,b]) => '<button class="chip" data-svc-quick="'+esc(n)+'" data-e="'+e+'" data-b="'+b+'">+ '+esc(n)+'</button>').join('')+'</div></div>'); }
 else { const a = openPl.slice().sort((p, q) => (p.by||'9999').localeCompare(q.by||'9999') || (URG_ORDER[p.urg]??2) - (URG_ORDER[q.urg]??2)), done = pl.filter(x => x.doneAt);
  h += '<div class="card"><h3>Future plans <span class="m">'+rm(sum(a, x => x.budget))+' total</span></h3>' + (a.length ? a.map(houseRow).join('') : empty('No plans yet', 'Dream a little: swap out the sofa, build a kitchen cabinet, repaint the living room. Give each a budget and a target month.', 'Add a plan', 'house')) + '<p class="note">Tip: for a big plan, pick "Start a new savings goal" in its form. The tabung progress then shows here.</p></div>';
  if (done.length) h += '<details class="card"><summary>Done ('+done.length+')</summary>'+done.map(houseRow).join('')+'</details>'; }
 return h; }
function houseDone(x){ const prev = strip(x), g = x.goalId && byId('goals', x.goalId), svc = x.kind === 'service';
 openSheet({title: (x.kind === 'repair' ? 'Fixed: ' : 'Done: ') + x.title, submit: 'Done', body:
  field('What did it cost? (RM)', inp('amt', x.budget || '', 'inputmode="decimal" placeholder="Leave empty if nothing"')) +
  (g ? '<label class="cb"><input type="checkbox" name="tab" checked> Take it from the tabung "'+esc(g.name)+'" ('+rm2(g.saved||0)+' saved)</label>' : '') + payerSel(x) +
  '<p class="note">'+(g ? 'Money from the tabung was set aside already, so it does not count against this month\'s budget. ' : '')+'Otherwise the cost is logged as spending in Money, so you do not need to add it again.</p>',
  onSubmit: f => { const amt = num(f.amt.value), pf = f.paidFrom.value, undo = [() => api.set('upkeep', x.id, prev)]; let nx = '', how = '';
   if (svc) { nx = addMonthsDate(t0(x), x.every || 6); api.upd('upkeep', x.id, {log: [...(x.log||[]), {d: today(), by: meId() || '', a: amt}].slice(-60), next: nx, paidFrom: pf}); }
   else api.upd('upkeep', x.id, {doneAt: today(), cost: amt, paidFrom: pf});
   if (amt && g && f.tab && f.tab.checked) { const gp = strip(g); api.upd('goals', g.id, {saved: Math.max(0, Math.round(((g.saved||0) - amt)*100)/100), log: [...(g.log||[]), {d: today(), a: -amt, by: meId() || '', out: 1, up: x.id}].slice(-60)}); undo.push(() => api.set('goals', g.id, gp)); how = ', ' + rm2(amt) + ' taken from ' + g.name; }
   else if (amt) { const sid = addWithId('spend', {...houseSpend({...x, paidFrom: pf}), amt, cat: catLike(/house|rumah|repair|baiki|maint|util/i), who: meId() || ''}); undo.push(() => api.del('spend', sid, true)); how = ', ' + rm2(amt) + ' logged as spending'; }
   toast((svc ? x.title + ' done' + how + '. Next one ' + dShort(nx) : (x.kind === 'plan' ? 'Done: ' : 'Fixed: ') + x.title + how + '. Alhamdulillah!'), {icon: svc ? 'ok' : 'party', undo: () => undo.forEach(u => u()), ms: 8000}); } }); }
const houseSpend = x => { const pf = x.paidFrom || 'home', home = pf === 'home' || pf !== meId(); return {date: today(), time: nowHM(), amt: x.budget, note: x.title, cat: (S.cats[0]||{}).id || '', scope: home ? 'home' : 'mine', paidFrom: pf}; };
const t0 = x => { const d = svcDue(x); return d > today() ? d : today(); };
/* ---------- done list and rewards ---------- */
// Finished chores waiting for the person who set them (or any parent if nobody set it) to approve.
const canCheck = c => !!meId() && ((c.by && c.by === meId()) || ((!c.by || !member(c.by)) && ADULT(me())));
const toCheck = () => { const out = []; S.chores.forEach(c => (c.done||[]).forEach((e, i) => { if (e.pending && canCheck(c)) out.push({c, e, i}); })); return out.sort((a, b) => a.e.d.localeCompare(b.e.d)); };
const proofThumb = (e, c, i) => e.file ? '<button type="button" class="thumb sm" data-proof="'+esc(c.id)+'" data-i="'+i+'">'+(e.file.thumb ? '<img src="'+esc(e.file.thumb)+'" alt="Photo">' : 'PDF')+'</button>' : av(e.by);
function checkCard(){ const q = toCheck(); if (!q.length) return '';
 return '<div class="card"><h3>To check <span class="m">'+q.length+'</span></h3>'+q.map(({c, e, i}) => '<div class="row">'+proofThumb(e, c, i)+'<div class="main"><div class="t">'+esc(c.title)+'</div><div class="m">'+esc(mName(e.by))+' · '+esc(dShort(e.d))+(ePts({...e, pending: false}, c) ? ' · '+ptsTxt(ePts({...e, pending: false}, c)) : '')+'</div></div><button type="button" class="btn ghost" data-reject="'+esc(c.id)+'" data-i="'+i+'">Not done</button><button class="chk" data-approve="'+esc(c.id)+'" data-i="'+i+'" aria-label="Approve">'+CHECK+'</button></div>').join('')+'</div>'; }
const ePts = (e, c) => e.pending || e.rej ? 0 : e.p != null ? Number(e.p) || 0 : Number(c.pts) || 0;
const monOf = t => addDays(t, -((pd(t).getDay()+6)%7));
const doneLog = (from, missed) => { const out = []; S.chores.forEach(c => (c.done||[]).forEach((e, i) => { if (e.d >= from && !!e.missed === !!missed) out.push({c, e, i}); })); return out.sort((a, b) => b.e.d.localeCompare(a.e.d) || a.c.title.localeCompare(b.c.title)); };
const earned = id => S.chores.reduce((n, c) => n + (c.done||[]).filter(e => (e.by||'') === id).reduce((s, e) => s + ePts(e, c), 0), 0);
const spentPts = id => sum(S.redeems.filter(r => r.who === id), r => r.cost);
// Kid-friendly points: late chores earn half, a clean week earns a bonus, unspent points grow every Monday.
const PTS_START = '2026-11-30', WEEK_BONUS = 5, INTEREST = 0.05;
const earnedIn = (id, a, b) => S.chores.reduce((n, c) => n + (c.done||[]).filter(e => (e.by||'') === id && e.d >= a && e.d <= b).reduce((s, e) => s + ePts(e, c), 0), 0);
const redeemedIn = (id, a, b) => sum(S.redeems.filter(r => r.who === id && (r.at||'') >= a && (r.at||'') <= b), r => r.cost);
// A clean week: they finished at least one chore due that week, everything due that week was done on time, and nothing is left open.
function cleanWeek(id, w){ const end = addDays(w, 6); let n = 0, ok = true;
 S.chores.forEach(c => { (c.done||[]).forEach(e => { if ((e.by||'') !== id || !e.due || e.due < w || e.due > end) return; n++; if (e.missed || e.late || e.d > e.due) ok = false; }); if (choreOpen(c) && c.who === id && c.due && c.due >= w && c.due <= end) ok = false; });
 return ok && n > 0; }
function ptsBook(id){ const t = today(), cur = monOf(t); let bal = earnedIn(id, '', addDays(PTS_START, -1)) - redeemedIn(id, '', addDays(PTS_START, -1)), interest = 0, bonus = 0, lastInt = 0, lastBonus = 0;
 for (let w = PTS_START, n = 0; w <= cur && n < 520; w = addDays(w, 7), n++) {
  if (w > PTS_START) { const prevW = addDays(w, -7); lastBonus = cleanWeek(id, prevW) ? WEEK_BONUS : 0; bonus += lastBonus; bal += lastBonus; lastInt = bal > 0 ? Math.floor(bal * INTEREST) : 0; interest += lastInt; bal += lastInt; }
  bal += earnedIn(id, w, addDays(w, 6)) - redeemedIn(id, w, addDays(w, 6)); }
 return {bal: Math.round(bal * 10) / 10, interest: Math.round(interest * 10) / 10, bonus, lastInt, lastBonus}; }
const ptsLeft = id => ptsBook(id).bal;
// This week so far, for the "keep going" nudge.
const weekStatus = id => { const w = monOf(today()), end = addDays(w, 6); let late = 0, left = 0; S.chores.forEach(c => { (c.done||[]).forEach(e => { if ((e.by||'') === id && e.due >= w && e.due <= end && (e.missed || e.late || e.d > e.due)) late++; }); if (choreOpen(c) && c.who === id && c.due && c.due <= end) left++; }); return {late, left}; };
const ptsTxt = n => n + ' pt' + (n == 1 ? '' : 's');
function vDone(){ const t = today(), from = ui.doneRange === 'week' ? monOf(t) : t; const chk = checkCard();
 const log = doneLog(from).filter(x => ui.who === 'all' || (x.e.by||'') === ui.who);
 const openToday = S.chores.filter(c => choreOpen(c) && !missedNow(c) && (c.due||t) <= t && (ui.who === 'all' || c.who === ui.who));
 let h = chk + '<div class="chips">'+[['today','Today'],['week','This week']].map(([v,l]) => '<button class="chip'+(ui.doneRange===v?' on':'')+'" data-done-range="'+v+'">'+l+'</button>').join('')+'</div>';
 h += '<div class="chips"><button class="chip'+(ui.who==='all'?' on':'')+'" data-who="all">Everyone</button>'+S.members.map(m => '<button class="chip'+(ui.who===m.id?' on':'')+'" data-who="'+esc(m.id)+'">'+av(m.id)+esc(m.name)+'</button>').join('')+'</div>';
 h += '<div class="stats"><div class="stat"><div class="l">Done '+(ui.doneRange === 'week' ? 'this week' : 'today')+'</div><div class="v">'+log.length+'</div></div><div class="stat"><div class="l">Points earned</div><div class="v">'+sum(log, x => ePts(x.e, x.c))+'</div></div><div class="stat"><div class="l">Still to do today</div><div class="v">'+openToday.length+'</div></div></div>';
 if (!log.length) h += '<div class="card"><div class="m" style="color:var(--muted)">Nothing ticked off '+(ui.doneRange === 'week' ? 'since Monday' : 'today')+' yet.</div></div>';
 else { const days = [...new Set(log.map(x => x.e.d))];
  h += days.map(d => { const rows = log.filter(x => x.e.d === d);
   return '<div class="card"><h3>'+(d === t ? 'Today' : d === addDays(t,-1) ? 'Yesterday' : esc(dShort(d)))+' <span class="m">'+rows.length+' done</span></h3>'+rows.map(({c, e, i}) => '<div class="row">'+proofThumb(e, c, i)+'<div class="main"><div class="t">'+esc(c.title)+'</div><div class="m">'+esc(e.by ? mName(e.by) : 'Someone')+(ePts(e, c) ? ' · +'+ptsTxt(ePts(e, c)) : '')+(e.late ? ' (late, half points)' : '')+(e.pending ? ' · waiting for '+esc(member(c.by) ? mName(c.by) : 'a parent')+' to check' : e.okBy ? ' · checked by '+esc(mName(e.okBy)) : '')+'</div></div><button class="chk on" data-undo-done="'+esc(c.id)+'" data-i="'+i+'" aria-label="Not done after all">'+CHECK+'</button></div>').join('')+'</div>'; }).join(''); }
 const missed = doneLog(from, true).filter(x => ui.who === 'all' || (x.e.by||'') === ui.who);
 if (missed.length) h += '<div class="card"><h3>Missed <span class="m">'+missed.length+'</span></h3>'+missed.map(({c, e}) => '<div class="row">'+av(e.by)+'<div class="main"><div class="t">'+esc(c.title)+'</div><div class="m">'+esc(e.by ? mName(e.by) : 'Someone')+' · '+esc(dShort(e.due))+(c.byTime ? ' · by '+esc(fmtTime(c.byTime)) : '')+'</div></div><span class="tag late">Missed</span></div>').join('')+'</div>';
 if (openToday.length) h += '<div class="card"><h3>Not done yet <span class="m">'+openToday.length+'</span></h3>'+sortChores(openToday).map(choreRow).join('')+'</div>';
 return h; }
function vRewards(){ const pend = S.redeems.filter(r => !r.given).sort((a, b) => (a.at||'').localeCompare(b.at||'')), given = S.redeems.filter(r => r.given).sort((a, b) => (b.givenAt||b.at||'').localeCompare(a.givenAt||a.at||''));
 let h = '';
 if (S.members.length) h += '<div class="card"><h3>Points to spend</h3><div class="board">'+S.members.map(m => { const b = ptsBook(m.id), ws = weekStatus(m.id); return '<div>'+av(m.id)+'<div><div class="v">'+b.bal+'</div><div class="m">'+esc(m.name)+'</div>'+(b.lastInt || b.lastBonus ? '<div class="m" style="color:var(--pandan)">'+[b.lastBonus ? '+'+b.lastBonus+' clean week' : '', b.lastInt ? '+'+b.lastInt+' interest' : ''].filter(Boolean).join(', ')+' this Monday</div>' : '')+(ws.late ? '' : ws.left ? '<div class="m" style="color:var(--muted)">'+ws.left+' to go for +'+WEEK_BONUS+'</div>' : '')+'</div></div>'; }).join('')+'</div><p class="note" style="margin-bottom:0">Each chore adds its points. Done late, it earns half. Finish all your chores on time Monday to Sunday for a +'+WEEK_BONUS+' bonus. Every Monday, unspent points grow by '+Math.round(INTEREST*100)+'% (1 point for every 20 saved), so saving up pays.</p></div>';
 if (pend.length) h += '<div class="card"><h3>Waiting to be given <span class="m">'+pend.length+'</span></h3>'+pend.map(r => '<div class="row">'+av(r.who)+'<div class="main"><div class="t">'+esc(r.title)+'</div><div class="m">'+esc(mName(r.who))+' · '+ptsTxt(r.cost)+' · asked '+esc(dShort(r.at))+'</div></div>'+(kidMode() ? '<span class="tag soon">Waiting</span></div>' : '<button class="btn ghost" data-red-cancel="'+esc(r.id)+'">Cancel</button><button class="chk" data-red-given="'+esc(r.id)+'" aria-label="Mark given">'+CHECK+'</button></div>')).join('')+'</div>';
 const rw = S.rewards.filter(r => !kidMode() || !r.forWho || r.forWho === kidId).slice().sort((a, b) => (Number(a.cost)||0) - (Number(b.cost)||0));
 h += '<div class="card"><h3>Rewards '+(kidMode() ? '' : '<button class="link" data-act="reward">Add</button>')+'</h3>' + (rw.length ? rw.map(r => { const can = S.members.some(m => ptsLeft(m.id) >= (Number(r.cost)||0));
  return '<div class="row"><div class="main" data-edit-reward="'+esc(r.id)+'"><div class="t">'+esc(r.title)+'</div><div class="m">'+ptsTxt(Number(r.cost)||0)+(r.forWho ? ' · just for '+esc(mName(r.forWho)) : '')+(r.note ? ' · '+esc(r.note) : '')+'</div></div><button class="btn'+(can?'':' ghost')+'" data-redeem="'+esc(r.id)+'">Redeem</button></div>'; }).join('') : empty('No rewards yet', 'Add treats the family can earn with chore points, like extra screen time, ice cream, or choosing the weekend outing.', 'Add a reward', 'reward')) + '</div>';
 if (given.length) h += '<details class="card"><summary>Given ('+given.length+')</summary>'+given.slice(0, 40).map(r => '<div class="row">'+av(r.who)+'<div class="main"><div class="t">'+esc(r.title)+'</div><div class="m">'+esc(mName(r.who))+' · '+ptsTxt(r.cost)+' · given '+esc(dShort(r.givenAt||r.at))+'</div></div><button class="chk on" data-red-ungive="'+esc(r.id)+'" aria-label="Not given yet">'+CHECK+'</button></div>').join('')+'</details>';
 return h; }
function rewardForm(r, onSaved){ r = r || {cost: 10};
 openSheet({item: r, col: 'rewards', title: r.id ? 'Edit reward' : 'New reward', submit: 'Save', body:
  field('Reward', inp('title', r.title, 'placeholder="e.g. 30 min extra screen time" required')) +
  '<div class="two"><div>'+field('Costs (points)', inp('cost', r.cost, 'type="number" min="1" max="10000" inputmode="numeric"'))+'</div><div>'+field('Note', inp('note', r.note, 'placeholder="optional"'))+'</div></div>' + field('Who can redeem it', '<select name="forWho">'+memberOpts(r.forWho || '', 'Anyone')+'</select>'),
  onDelete: r.id ? () => { const prev = strip(r); api.del('rewards', r.id); toast('Reward deleted', () => api.set('rewards', r.id, prev)); } : null,
  onSubmit: f => { const title = f.title.value.trim(), cost = Math.round(num(f.cost.value)); if (!title) { f.title.focus(); return false; } if (!(cost > 0)) { f.cost.focus(); return false; } const d = {title, cost, note: f.note.value.trim(), forWho: f.forWho.value}; if (r.id) api.upd('rewards', r.id, d); else { const id = rid(); api.set('rewards', id, {...d, by: meId(), edBy: meId() || '', edAt: stampNow(), hist: histAdd(null, 'added')}); if (onSaved) onSaved(id); } } }); }
function redeemForm(r){ const cost = Number(r.cost)||0; const ms = (kidMode() ? S.members.filter(m => m.id === kidId) : r.forWho ? S.members.filter(m => m.id === r.forWho) : S.members).slice().sort((a, b) => ptsLeft(b.id) - ptsLeft(a.id));
 if (!ms.length) return toast('Add family members first.', {icon: 'info'});
 const first = ms.find(m => ptsLeft(m.id) >= cost);
 if (!first) return toast('Nobody has '+ptsTxt(cost)+' yet. Most is '+ptsTxt(Math.max(0, ptsLeft(ms[0].id)))+' ('+ms[0].name+').', {icon: 'info'});
 openSheet({title: 'Redeem: ' + r.title, submit: 'Redeem', body:
  '<p class="note" style="margin-top:0">Costs '+ptsTxt(cost)+'.</p>' + field('Who is redeeming', '<select name="who">'+ms.map(m => '<option value="'+esc(m.id)+'"'+(first && m.id === first.id ? ' selected' : '')+(ptsLeft(m.id) < cost ? ' disabled' : '')+'>'+esc(m.name)+' ('+ptsTxt(ptsLeft(m.id))+(ptsLeft(m.id) < cost ? ', not enough' : '')+')</option>').join('')+'</select>'),
  onSubmit: f => { const who = f.who.value, m = member(who); if (!m || ptsLeft(who) < cost) { toast('Not enough points yet.', {icon: 'info'}); return false; }
   const left = ptsLeft(who) - cost; const d = {reward: r.id, title: r.title, cost, who, by: meId() || '', at: today(), given: false}; const id = rid(); api.set('redeems', id, d);
   toast(m.name + ' redeemed ' + r.title + '. ' + ptsTxt(left) + ' left.', {icon: 'party', undo: () => api.del('redeems', id), ms: 7000}); } }); }
function vChoreList(){ const t = today(); const list = S.chores.filter(c => kidMode() ? (c.who === kidId || !c.who || c.by === kidId) : (ui.who === 'all' || c.who === ui.who || (ui.who === '' && !c.who)));
 const late = sortChores(list.filter(c => choreOpen(c) && c.due < t)), now = list.filter(c => choreOpen(c) && c.due === t), next = sortChores(list.filter(c => choreOpen(c) && c.due > t)), done = list.filter(c => !choreOpen(c));
 const mon = addDays(t, -((pd(t).getDay()+6)%7)); const pts = {}; S.chores.forEach(c => (c.done||[]).forEach(e => { if (e.d >= mon) pts[e.by||''] = (pts[e.by||''] || 0) + ePts(e, c); }));
 let h = checkCard() + '<div class="chips"><button class="chip'+(ui.who==='all'?' on':'')+'" data-who="all">Everyone</button>'+S.members.map(m => '<button class="chip'+(ui.who===m.id?' on':'')+'" data-who="'+esc(m.id)+'">'+av(m.id)+esc(m.name)+'</button>').join('')+'</div>';
 if (S.members.length) h += '<div class="card"><h3>Points this week</h3><p class="note" style="margin:-4px 0 10px">Counted from Monday. Resets each week.</p><div class="board">'+S.members.map(m => '<div>'+av(m.id)+'<div><div class="v">'+(pts[m.id]||0)+'</div><div class="m">'+esc(m.name)+'</div></div></div>').join('')+'</div></div>';
 if (!list.length) return h + '<div class="card">'+empty('No chores yet', 'Add jobs like washing dishes or taking out the rubbish, give them to someone, and choose how often they repeat.', 'Add a chore', 'chore')+'</div>';
 const sec = (title, a) => a.length ? '<div class="card"><h3>'+title+' <span class="m">'+a.length+'</span></h3>'+a.map(choreRow).join('')+'</div>' : '';
 return h + sec('Late <span class="m">· half points now</span>', late) + sec('Today', now) + sec('Coming up', next) + (done.length ? '<details class="card"><summary>Finished one-off chores ('+done.length+')</summary>'+done.map(choreRow).join('')+'</details>' : ''); }

function vMoney(){ const vk = scopeView(), k = monthK(vk); let h = segBar([['budget','Budget'],['bills','Commitments|Bills'],['savings','Savings'],['pockets','Pockets'],['tax','Tax']], ui.money, 'data-money');
 if (ui.money === 'tax') return h + vTax();
 const sc = ui.scope || 'home'; const sp = spouse(); const spShared = sp && [...S.bills, ...S.goals, ...S.spend].some(x => inScope(x, sp.id));
 if (ui.money === 'pockets') return h + vPockets();
 if (me()) h += '<div class="chips">'+[['home','Household'],['mine','Mine'], ...(spShared ? [[sp.id, sp.name + '\'s (shared)']] : [])].map(([v,l]) => '<button class="chip'+(sc===v?' on':'')+'" data-scope="'+esc(v)+'">'+esc(l)+'</button>').join('')+'</div>';
 const F = x => inScope(x, me() ? sc : 'home'); ui.scopeNew = sc === 'mine' ? 'mine' : 'home';
 if (ui.money !== 'savings') h += '<div class="mnav"><button data-mo="-1" aria-label="Previous month">‹</button><b>'+esc(mLabel(k))+(ui.money === 'budget' && monthRange(k, vk) ? '<span class="m">'+esc(monthRange(k, vk))+'</span>' : '')+'</b><button data-mo="1" aria-label="Next month">›</button></div>';
 if (ui.money === 'budget') h += inboxCard();
 if (ui.money === 'budget') { const sp = monthSpend(k, F, vk); const cats = S.cats.slice().sort((a,b) => (a.order||0)-(b.order||0)); const lim = sum(cats, c => limOf(c, me() ? (sc === 'home' ? 'home' : sc === 'mine' ? 'mine' : 'other') : 'home')), tot = sum(sp, x => x.amt);
  let bAvail = null, bSpent = 0;
  { const inc = sc === 'mine' ? (Number(myMoney.income)||0) + nafIn(k) : sc === 'home' ? potIn(k) : 0;
   if (sc === 'home' || sc === 'mine') { const vw = sc === 'mine' ? 'me' : 'home', carry = carryIn(k, vw), sv = savedIn(k, vw), given = vw === 'me' ? Math.max(0, givenFrom(meId(), k) - repaidTo(meId(), k)) : Math.max(0, givenFrom('home', k) - repaidTo('home', k)); const com = sum(activeBills(k, sc === 'mine' ? fromMe : fromPot), b => b.amt) + (sc === 'mine' && me() ? myChip(k) + nafOut(k) + zakatOut(k) : 0); const avail = inc + carry - com, free = avail - lim; const spentP = sum(monthSpend(k, sc === 'mine' ? fromMe : fromPot, vw), x => x.amt) + given, pot = avail - spentP - sv; bAvail = inc || carry ? avail : null; bSpent = spentP; const nextM = mLabel(addMonths(k, 1)).split(' ')[0], prevM = mLabel(addMonths(k, -1)).split(' ')[0], past = k < curK(vw);
    const line = (l, v, cls) => '<div class="fl'+(cls?' '+cls:'')+'"><span>'+l+'</span><b>'+v+'</b></div>';
    h += (vw === 'me' && !ui.month ? payAsk(true) : '') + closeAsk(k, vw) + '<div class="card flow"><h3>How this month adds up <button class="link" data-act="me">'+(sc === 'mine' ? 'My income' : 'Chip-ins')+'</button></h3>' + (inc ? 
     (sc === 'mine' ? line('My take-home income', rm(Number(myMoney.income)||0)) + nafPayers().filter(m => m.nafkahTo === meId()).map(m => line('+ Nafkah from '+esc(m.name)+(nafPaid(m, k) ? '' : ' <span class="m">(not received yet)</span>'), rm(nafPaid(m, k) ? m.nafkah : 0), 'ex')).join('') + (nafOut(k) ? line('− Nafkah to '+esc(mName(me().nafkahTo)), rm(nafOut(k))) : '') + (zk().on ? line('− Zakat pendapatan' + (zakatCalc().below ? ' <span class="m">(below nisab)</span>' : ''), rm2(zakatOut(k))) : '') : S.members.some(m => m.chip && m.chipDay) ? S.members.filter(m => m.chip).map(m => m.chipDay ? chipRow(m, k) : line(esc(m.name)+'\'s chip-in', rm(m.chip))).join('') : line('Regular chip-ins', rm(sum(S.members, m => m.chip)))) + (sc === 'mine' ? '' : extrasOf(k).map(e => '<div class="fl ex" data-edit-extra="'+esc(e.id)+'"><span>+ Extra from '+esc(mName(e.who))+(e.note ? ' <span class="m">('+esc(e.note)+')</span>' : '')+'</span><b>'+rm(e.amt)+'</b></div>').join('') + '<div class="fl"><button type="button" class="link" data-act="extra">+ Add extra chip-in for '+esc(mLabel(k).split(' ')[0])+'</button></div>' + (extrasOf(k).length ? line('= Chipped in this month', rm(inc), 'tot') : '')) + (carry ? line(k === opening(vw).k ? (opening(vw).mode === 'now' ? (carry > 0 ? '+' : '−') + ' Adjusted to match real balance' : carry > 0 ? '+ Balance at start of month' : '− Short at start of month') : carry > 0 ? '+ Carried from '+esc(prevM) : '− Short from '+esc(prevM), rm(Math.abs(carry)), carry > 0 ? 'ex' : 'bad') : '') + (sc === 'mine' ? (() => { const mb = activeBills(k, fromMe), hb = sum(mb.filter(isHome), x => x.amt), ob = sum(mb.filter(x => !isHome(x)), x => x.amt); return line('− Chip-in to the household pot', rm(myChip(k))) + (hb ? line('− Household commitments I pay', rm(hb)) : '') + line('− My own commitments', rm(ob)); })() : line('− Commitments (bills, loans)', rm(com))) + line('= Budget for spending', rm(avail), 'tot') + line('− Spent' + (given ? ' and given to family' : '') + (past ? '' : ' so far'), rm(spentP)) + line('− Put into savings', rm(sv)) + line(pot < 0 ? '= Overspent by' : past ? '= Not saved, carried to '+esc(nextM) : '= Potential saving', rm(Math.abs(pot)), pot < 0 ? 'bad' : 'good') + '<div class="bar" style="margin-top:8px"><i class="'+(spentP>avail?'over':'')+'" style="width:'+(avail > 0 ? Math.min(100, spentP/avail*100) : 100).toFixed(1)+'%"></i></div><div class="m" style="margin-top:4px">'+(pot > 0 && !past ? 'Move it into a goal under <button type="button" class="link" data-money="savings">Savings</button>. '+(vw === 'me' && myMoney.payDay ? 'When your next pay arrives' : 'At the end of '+esc(mLabel(k).split(' ')[0]))+' the app asks you to check what is left before it carries into '+esc(nextM)+'.' : pot < 0 ? 'At the end of the month you can confirm or correct this before it carries into '+esc(nextM)+'.' : '')+(sc === 'mine' || !lim ? '' : ' Category limits add up to '+rm(lim)+(free < 0 ? ', '+rm(-free)+' more than the budget.' : '.'))+'</div><div class="fl"><button type="button" class="link" data-balance="'+vw+'">Numbers not right? Adjust balance</button></div>' + (vw === 'me' && k === curK('me') ? '<div class="fl">'+(!myMoney.payDay ? '<button type="button" class="link" data-act="me">Paid on another day? Start my month on payday</button>' : (myMoney.payStarts || {})[k] ? '<button type="button" class="link" data-pay="date" data-k="'+k+'">Pay arrived '+esc(dShort(payStart(k)))+'. Change</button>' : '')+'</div>' : '')
     : '<div class="m" style="color:var(--muted)">'+(sc === 'mine' ? 'Add your take-home income in Me (your picture, top right) to see what is left for spending.' : 'Each of you sets a chip-in in Me (your picture, top right). Then this shows chip-ins, minus commitments, and what is left for your categories.')+'</div>') + '</div>'; } }
  if (bAvail != null) { const lf = bAvail - bSpent; h += '<div class="stats"><div class="stat"><div class="l">Budget for spending</div><div class="v">'+rm(bAvail)+'</div></div><div class="stat"><div class="l">Spent</div><div class="v">'+rm(bSpent)+'</div></div><div class="stat"><div class="l">'+(lf<0?'Over by':'Left to spend')+'</div><div class="v" style="color:'+(lf<0?'var(--chili)':'var(--pandan)')+'">'+rm(Math.abs(lf))+'</div></div></div>'; }
  else h += '<div class="stats"><div class="stat"><div class="l">Spent</div><div class="v">'+rm(tot)+'</div></div><div class="stat"><div class="l">Category limits</div><div class="v">'+(lim ? rm(lim) : '<button class="link" data-act="cats" style="font-size:16px">Set limits</button>')+'</div></div>'+(lim ? '<div class="stat"><div class="l">'+(lim-tot<0?'Over by':'Left')+'</div><div class="v" style="color:'+(lim-tot<0?'var(--chili)':'var(--pandan)')+'">'+rm(Math.abs(lim-tot))+'</div></div>' : '')+'</div>';
  if (!cats.length) return h + '<div class="card">'+empty('Set your monthly budget', 'Make categories like groceries and petrol with a monthly limit, then log spending as it happens.', 'Set up categories', 'cats')+'</div>';
  h += '<div class="card"><h3>By category <button class="link" data-act="cats">'+(sc === 'mine' ? 'Edit my limits' : sc === 'home' || !me() ? 'Edit limits' : 'Edit categories')+'</button></h3>' + (lim ? '<p class="note" style="margin:-4px 0 6px">Limits add up to '+rm(lim)+(bAvail != null ? (lim > bAvail ? ', '+rm(lim - bAvail)+' more than your budget for spending.' : ' of your '+rm(bAvail)+' budget for spending.') : '.')+'</p>' : '') + cats.map(c => { const s = sum(sp.filter(x => x.cat === c.id), x => x.amt); const cl = limOf(c, me() ? (sc === 'home' ? 'home' : sc === 'mine' ? 'mine' : 'other') : 'home'), p = cl ? s/cl*100 : 0; return '<div style="padding:8px 0"><div style="display:flex;justify-content:space-between;gap:8px"><b>'+esc(c.name)+'</b><span class="amt">'+rm(s)+' <span class="m">'+(cl ? '/ '+rm(cl) : 'no limit')+'</span></span></div><div class="bar"><i class="'+(p>100?'over':p>85?'warn':'')+'" style="width:'+Math.min(100,p).toFixed(1)+'%"></i></div></div>'; }).join('') + '</div>';
  const rows = sp.slice().sort((a,b) => spKey(b).localeCompare(spKey(a)));
  h += '<div class="card"><h3>Spending <span style="display:flex;gap:12px;align-items:center"><span class="m">'+rows.length+' items</span><button class="link" data-act="payalerts">Auto-log</button></span></h3>' + (rows.length ? rows.map(x => { const c = S.cats.find(c => c.id === x.cat); return '<div class="row"><div class="main" data-edit-spend="'+esc(x.id)+'"><div class="t">'+esc(x.note || (c ? c.name : 'Spending'))+'</div><div class="m">'+clipMark(x.file)+esc(dShort(x.date))+(spTime(x) ? ', '+esc(fmtTime(spTime(x))) : '')+' · '+esc(c ? c.name : 'No category')+(x.who ? ' · '+esc(mName(x.who)) : '')+scopeTag(x)+(x.taxId && byId('tax', x.taxId) ? ' · <span class="tag ok" style="padding:1px 7px;font-size:11px">Tax</span>' : '')+'</div></div><div class="amt">'+rm2(x.amt)+'</div></div>'; }).join('') : '<div class="m" style="color:var(--muted)">Nothing logged this month. Tap + to add.</div>') + '</div>' + stmtCard(k, me() ? sc : 'home');
 }
 if (ui.money === 'bills') { const bl = activeBills(k, F).sort((a,b) => (a.day||0)-(b.day||0)); const tot = sum(bl, b => b.amt), paid = sum(bl.filter(b => b.paid && b.paid[k]), b => b.amt); const inc = sc === 'mine' ? Number(myMoney.income)||0 : sc === 'home' ? potIn(k) : 0; const loans = sum(bl.filter(b => b.kind === 'Loan'), b => b.amt);
  h += '<div class="stats"><div class="stat"><div class="l">Each month</div><div class="v">'+rm(tot)+'</div></div><div class="stat"><div class="l">Still to pay</div><div class="v">'+rm(tot-paid)+'</div></div>'+(inc ? '<div class="stat"><div class="l">Loans vs income</div><div class="v" style="color:'+(loans/inc>.6?'var(--chili)':'inherit')+'">'+Math.round(loans/inc*100)+'%</div></div>' : '')+'</div>';
  h += (sc === 'home' ? zakatHouseCard(k) : sc === 'mine' && zk().on ? '<div class="card"><h3>Zakat pendapatan <button class="link" data-act="me">Settings</button></h3>'+zakatRow(k)+'<p class="note">'+esc(zakatCalc().below ? 'Below the nisab for now, so nothing is due.' : zakatCalc().how || '')+'</p></div>' : '') + (bl.length ? '<div class="card"><h3>'+esc(mLabel(k))+' <span class="m">tick when paid</span></h3>'+bl.map(b => billRow(b,k)).join('')+'</div>' + (inc ? '<p class="note">Loans vs income is a rough debt service ratio. Banks look at gross income and their own rules, so treat it as a guide.</p>' : '') : '<div class="card">'+empty('No commitments yet', 'Add monthly bills, loans, insurance and subscriptions. Tick each one when it is paid and the app reminds you on Home.', 'Add a commitment', 'bill')+'</div>');
 }
 if (ui.money === 'savings') { const goals = S.goals.filter(F); const tot = sum(goals, g => g.saved);
  h += '<div class="stats"><div class="stat"><div class="l">Saved in all goals</div><div class="v">'+rm(tot)+'</div></div><div class="stat"><div class="l">Goals</div><div class="v">'+goals.length+'</div></div></div>';
  h += goals.length ? goals.map(g => { const p = g.target ? Math.min(100, (g.saved||0)/g.target*100) : 0; let pace = ''; if (g.by && g.target > g.saved) { const [y,m] = g.by.split('-').map(Number), [cy,cm] = ym(today()).split('-').map(Number); const ml = (y*12+m) - (cy*12+cm); pace = ml > 0 ? rm(Math.ceil((g.target-g.saved)/ml)) + ' a month to reach it by ' + mLabel(g.by) : 'Target date has passed'; } else if (g.target && g.saved >= g.target) pace = 'Goal reached';
   return '<div class="card"><h3 style="margin-bottom:2px">'+esc(g.name)+' <button class="link" data-edit-goal="'+esc(g.id)+'">Edit</button></h3>'+(S.upkeep.filter(u => u.goalId === g.id && !u.doneAt).map(u => '<div class="m">For House plan: <a href="#house">'+esc(u.title)+'</a></div>').join(''))+(S.bills.filter(c => c.goalId === g.id).map(c => '<div class="m">Monthly '+rm(c.amt)+' from commitment <a href="#money" data-money="bills">'+esc(c.name)+'</a></div>').join(''))+(S.events.filter(v => v.goalId === g.id && ((v.end || v.date) >= today() || (v.repeat && v.repeat !== 'none'))).map(v => '<div class="m">For event: <a href="#plan">'+esc(v.title)+'</a> on '+esc(dShort(v.date))+'</div>').join(''))+((g.where || !isHome(g)) ? '<div class="m" style="color:var(--muted)">'+esc(g.where || '')+scopeTag(g).replace(/^ · /, g.where ? ' · ' : '')+'</div>' : '')+'<div style="display:flex;align-items:baseline;gap:8px;margin-top:8px"><span style="font-size:28px;font-weight:800;letter-spacing:-.02em">'+rm(g.saved)+'</span><span class="m" style="color:var(--muted)">of '+rm(g.target)+' · '+Math.round(p)+'%</span></div><div class="bar" style="height:14px"><i style="width:'+p.toFixed(1)+'%"></i></div><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap"><span class="m" style="color:var(--muted)">'+esc(pace)+(isHome(g) && (g.log||[]).length ? (() => { const l = g.log[g.log.length-1]; return l.by && member(l.by) ? (pace ? '. ' : '') + esc(mName(l.by)) + (l.a > 0 ? ' added ' : ' took out ') + rm2(Math.abs(l.a)) + ' on ' + esc(dShort(l.d)) : ''; })() : '')+'</span><button class="btn" data-dep="'+esc(g.id)+'">Add money</button></div></div>'; }).join('') : '<div class="card">'+empty('No savings goals yet', 'Set a target like an emergency fund, Raya or a family trip, and record what you put in.', 'Start a goal', 'goal')+'</div>';
 }
 return h; }

/* ---------- statements: a month or a year of money in and out, as a PDF or a CSV for Excel ---------- */
// Follows the money the way Budget does: the Household pot, or Me (my own money). Money put into a tabung is
// "saved"; a plan later paid from that tabung is a tabung movement, not spending, so nothing is counted twice.
const stR = n => Math.round((Number(n) || 0) * 100) / 100;
const stRM = n => (stR(n) < 0 ? '-' : '') + 'RM ' + Math.abs(stR(n)).toLocaleString('en-MY', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const stF = view => view === 'me' ? fromMe : fromPot;
const stSrc = view => view === 'me' ? meId() : 'home';
const stMon = k => mLabel(k).split(' ')[0];
// First month worth showing: where carry starts, or the first spending, whichever is earlier.
function stFirst(view){ const ks = S.spend.filter(stF(view)).map(x => monthOf(x.date, view)).filter(Boolean).sort(); const o = opening(view).k; return ks[0] && ks[0] < o ? ks[0] : o; }
function stMonths(view){ const out = [], last = curK(view); for (let k = stFirst(view); k <= last && out.length < 240; k = addMonths(k, 1)) out.push(k); return out.length ? out : [last]; }
function stMonth(k, view){ const F = stF(view), src = stSrc(view), o = opening(view), pk = addMonths(k, -1), carry = carryIn(k, view);
 const carryNote = k < o.k ? '' : k === o.k ? (o.amt ? 'balance at start' : '') : carryOk(view)[pk] ? (carryOk(view)[pk].t === 'fresh' ? 'started fresh' : 'confirmed') : 'not confirmed yet, counted as 0';
 const inc = [];
 if (view === 'me') { if (Number(myMoney.income)) inc.push({t: 'Take-home income', a: Number(myMoney.income)}); nafPayers().filter(m => m.nafkahTo === meId() && nafPaid(m, k)).forEach(m => inc.push({t: 'Nafkah from ' + m.name, a: Number(m.nafkah) || 0})); }
 else { S.members.filter(m => m.chip).forEach(m => inc.push({t: m.name + '\'s chip-in', a: Number(m.chip) || 0, note: m.chipDay ? (chipDone(m, k) ? 'transferred' : 'not ticked yet') : ''})); extrasOf(k).forEach(e => inc.push({t: 'Extra from ' + mName(e.who), a: Number(e.amt) || 0, note: e.note || ''}));
  if (!inc.some(x => x.a) && Number(settings().income)) inc.splice(0, inc.length, {t: 'Household income', a: Number(settings().income)}); }
 const com = activeBills(k, F).slice().sort((a, b) => (a.day||0) - (b.day||0)).map(b => { const g = b.goalId && byId('goals', b.goalId); return {d: billDue(b, k), t: b.name || 'Commitment', kind: (b.kind || 'Bill') + (g ? ' to tabung ' + g.name : ''), a: Number(b.amt) || 0, paid: !!(b.paid && b.paid[k])}; });
 if (view === 'me' && me()) { const m = me(); if (myChip(k)) com.unshift({d: m.chipDay ? chipDue(m, k) : '', t: 'Chip-in to the household pot', kind: 'Chip-in', a: myChip(k), paid: chipDone(m, k)});
  if (nafOut(k)) com.push({d: nafDue(m, k), t: 'Nafkah to ' + mName(m.nafkahTo), kind: 'Nafkah', a: nafOut(k), paid: nafPaid(m, k)});
  if (zakatOut(k)) com.push({d: '', t: 'Zakat pendapatan', kind: 'Zakat', a: zakatOut(k), paid: !!(myMoney.zakatPaid || {})[k]}); }
 const sp = monthSpend(k, F, view).slice().sort((a, b) => spKey(a).localeCompare(spKey(b))).map(x => ({d: x.date, tm: spTime(x), t: x.note || catName(x.cat) || 'Spending', cat: catName(x.cat) || 'No category', who: x.who ? mName(x.who) : '', a: Number(x.amt) || 0}));
 const gv = S.pocket.filter(x => x.from === src && !['spent', 'repay'].includes(x.kind) && monthOf(x.date, view) === k).map(x => ({d: x.date, t: (PK[x.kind] || 'Given') + ' to ' + mName(x.to) + (x.note ? ' (' + x.note + ')' : ''), a: Number(x.amt) || 0}));
 const rp = S.pocket.filter(x => x.to === src && x.kind === 'repay' && monthOf(x.date, view) === k).map(x => ({d: x.date, t: 'Repaid by ' + mName(x.from) + (x.note ? ' (' + x.note + ')' : ''), a: Number(x.amt) || 0}));
 const tab = S.goals.filter(g => view === 'me' ? fromMe(g) : fromPot(g)).map(g => { const L = (g.log || []).filter(l => l.d && monthOf(l.d, view) === k), A = l => Number(l.a) || 0;
  return {name: g.name || 'Tabung', put: sum(L.filter(l => !l.bill && !l.out && A(l) > 0), A), bill: sum(L.filter(l => l.bill), A), took: -sum(L.filter(l => !l.bill && !l.out && A(l) < 0), A),
   plans: L.filter(l => l.out).map(l => ({d: l.d, t: (byId('events', l.ev) || {}).title || 'A plan', a: -A(l)})), moves: L, bal: Number(g.saved) || 0}; }).filter(t => t.put || t.bill || t.took || t.plans.length);
 const tIn = sum(inc, x => x.a), tCom = sum(com, x => x.a), tSp = sum(sp, x => x.a), given = Math.max(0, sum(gv, x => x.a) - sum(rp, x => x.a)), saved = savedIn(k, view);
 const cats = {}; sp.forEach(x => { const c = cats[x.cat] || (cats[x.cat] = {n: 0, a: 0}); c.n++; c.a += x.a; });
 return {k, view, carry, carryNote, inc, com, sp, gv, rp, tab, cats, tIn, tCom, tSp, given, saved, out: tCom + tSp + given, left: stR(tIn + carry - tCom - tSp - given - saved), now: k === curK(view), from: (view === 'me' && payStart(k)) || k + '-01', range: monthRange(k, view)}; }
function stYear(y, view){ const ms = stMonths(view).filter(k => k.startsWith(y + '-')).map(k => stMonth(k, view)); const all = f => ms.flatMap(f);
 const cats = {}; ms.forEach(m => Object.entries(m.cats).forEach(([c, v]) => { const t = cats[c] || (cats[c] = {n: 0, a: 0}); t.n += v.n; t.a += v.a; }));
 const coms = {}; ms.forEach(m => m.com.forEach(c => { const t = coms[c.t] || (coms[c.t] = {kind: c.kind, n: 0, a: 0, unpaid: 0}); t.n++; t.a += c.a; if (!c.paid) t.unpaid++; }));
 const tabs = {}; ms.forEach(m => m.tab.forEach(g => { const t = tabs[g.name] || (tabs[g.name] = {name: g.name, put: 0, bill: 0, took: 0, plans: [], bal: g.bal}); t.put += g.put; t.bill += g.bill; t.took += g.took; t.plans.push(...g.plans); }));
 const T = f => sum(ms, f);
 const o = {y, view, ms, cats, coms, tabs: Object.values(tabs), big: all(m => m.sp).sort((a, b) => b.a - a.a).slice(0, 10), carry: ms.length ? ms[0].carry : 0, tIn: T(m => m.tIn), tCom: T(m => m.tCom), tSp: T(m => m.tSp), given: T(m => m.given), saved: T(m => m.saved), out: T(m => m.out), left: ms.length ? ms[ms.length - 1].left : 0, n: all(m => m.sp).length};
 // Leftovers only carry once confirmed (or as corrected), so the months may not add up on their own: show the gap.
 o.adj = stR(o.left - (o.carry + o.tIn - o.out - o.saved)); return o; }
const stWho = view => view === 'me' ? 'My own money' + (me() ? ' (' + me().name + ')' : '') : 'Household pot';
const stName = (p, view) => 'Statement ' + (view === 'me' ? (me() ? me().name : 'Me') : (settings().name || 'Household')) + ' ' + (p.length === 4 ? p : mLabel(p));

// ----- on screen -----
let stUI = null;
function stmtCard(k, sc){ if (sc && sc !== 'home' && sc !== 'mine') return '';
 return '<div class="card"><h3>Statement <span class="m">PDF or Excel</span></h3><div class="m" style="color:var(--muted);margin-bottom:10px">Money in and out, with spending by category and tabung, to keep or share.</div><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn ghost" data-stmt="'+esc(k)+'" data-stv="'+(sc === 'mine' ? 'me' : 'home')+'">'+esc(mLabel(k))+'</button><button type="button" class="btn ghost" data-stmt="'+esc(k.slice(0, 4))+'" data-stv="'+(sc === 'mine' ? 'me' : 'home')+'">Year '+esc(k.slice(0, 4))+'</button></div></div>'; }
function stmtForm(p, view){ stUI = {p: p || curK(view === 'me' ? 'me' : 'home'), view: view === 'me' && me() ? 'me' : 'home'}; openSheet({title: 'Statement', body: '<div id="stBox"></div>'}); stDraw(); }
function stDraw(){ const box = $('#stBox'); if (!box || !stUI) return; const {p, view} = stUI, yr = p.length === 4, ks = stMonths(view);
 const years = [...new Set([...ks.map(k => k.slice(0, 4)), p.slice(0, 4)])].sort().reverse();
 const s = yr ? stYear(p, view) : stMonth(p, view); const line = (l, v, cls) => '<div class="fl'+(cls ? ' '+cls : '')+'"><span>'+l+'</span><b>'+v+'</b></div>';
 const leftL = yr ? 'Left at end of ' + (s.ms.length ? stMon(s.ms[s.ms.length - 1].k) : p) : s.now ? 'Left so far' : 'Left at end of month';
 box.innerHTML = (me() ? '<div class="chips">'+[['home', 'Household pot'], ['me', 'My own money']].map(([v, l]) => '<button type="button" class="chip'+(view === v ? ' on' : '')+'" data-stv2="'+v+'">'+l+'</button>').join('')+'</div>' : '') +
  '<div class="two"><div>'+field('Statement for', '<select id="stKind"><option value="m"'+(yr ? '' : ' selected')+'>A month</option><option value="y"'+(yr ? ' selected' : '')+'>A whole year</option></select>')+'</div><div>'+field(yr ? 'Year' : 'Month', '<select id="stPick">'+(yr ? years.map(y => opt(y, y, p)).join('') : (ks.includes(p) ? ks : [...ks, p].sort()).slice().reverse().map(k => opt(k, mLabel(k), p)).join(''))+'</select>')+'</div></div>' +
  (!yr && s.range ? '<p class="note" style="margin-top:0">'+esc(s.range)+'</p>' : '') + '<div class="card flow" style="background:var(--bg);margin:6px 0 12px">' +
  (s.carry ? line(s.carry > 0 ? 'Brought forward' : 'Short from before', stRM(Math.abs(s.carry))) : '') + line('+ Money in', stRM(s.tIn)) + line('− Commitments', stRM(s.tCom)) + line('− Spending' + (yr ? '' : ' (' + s.sp.length + ')'), stRM(s.tSp)) + (s.given ? line('− Given to family', stRM(s.given)) : '') + line('− Put into tabung', stRM(s.saved)) + (yr && s.adj ? line((s.adj > 0 ? '+' : '−') + ' Leftovers not carried or corrected', stRM(Math.abs(s.adj))) : '') +
  line(s.left < 0 ? 'Overspent by' : leftL, stRM(Math.abs(s.left)), s.left < 0 ? 'tot bad' : 'tot good') + '</div>' +
  (!yr && s.carryNote === 'not confirmed yet, counted as 0' ? '<p class="note" style="margin-top:0">'+esc(stMon(addMonths(p, -1)))+'\'s leftover is not confirmed yet, so nothing is brought forward. Confirm it on Budget to include it.</p>' : '') +
  '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-stdl="pdf">Download PDF</button><button type="button" class="btn ghost" data-stdl="csv">Excel (CSV)</button>'+(navigator.canShare ? '<button type="button" class="btn ghost" data-stdl="share">Share PDF</button>' : '')+'</div>' +
  '<p class="note">'+(view === 'me' ? 'Covers money paid from your own pocket. Only you can make this one.' : 'Covers money paid from the household pot.')+' Plans paid from a tabung show under Tabung, not as spending, because the money was already counted when it went into the tabung.'+(view === 'me' ? '' : ' Spending paid from someone\'s own money is in their own statement.')+'</p>';
 const kd = $('#stKind'), pk = $('#stPick');
 kd.onchange = () => { stUI.p = kd.value === 'y' ? stUI.p.slice(0, 4) : (stUI.p.length === 4 ? (ks.filter(k => k.startsWith(stUI.p)).pop() || stUI.p + '-12') : stUI.p); stDraw(); };
 pk.onchange = () => { stUI.p = pk.value; stDraw(); }; }
document.addEventListener('click', ev => { const b = ev.target.closest('[data-stmt],[data-stv2],[data-stdl]'); if (!b) return; ev.preventDefault(); ev.stopPropagation();
 if (b.dataset.stmt) return stmtForm(b.dataset.stmt, b.dataset.stv);
 if (b.dataset.stv2) { stUI.view = b.dataset.stv2; return stDraw(); }
 stOut(b.dataset.stdl, b); }, true);

// ----- files -----
async function stOut(kind, b){ const {p, view} = stUI, s = p.length === 4 ? stYear(p, view) : stMonth(p, view), name = stName(p, view);
 if (kind === 'csv') return stSave(new Blob(['﻿' + stCsv(s)], {type: 'text/csv'}), name + '.csv');
 const t0 = b.textContent; b.disabled = true; b.textContent = 'Making PDF…';
 try { const J = await stLib(), blob = stPdf(J, s).output('blob'), file = name + '.pdf';
  if (kind === 'share') { const f = new File([blob], file, {type: 'application/pdf'}); if (navigator.canShare && navigator.canShare({files: [f]})) { try { await navigator.share({files: [f], title: name}); } catch(e) {} return; } }
  stSave(blob, file); }
 catch(e) { toast(e && e.message && /^Could not/.test(e.message) ? e.message : 'Could not make the PDF. Try again.', {icon: 'err'}); }
 finally { b.disabled = false; b.textContent = t0; } }
function stSave(blob, file){ const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = file; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); toast('Saved ' + file + ' to your downloads.', {icon: 'ok'}); }
let stJ = null;
const stLib = () => stJ || (stJ = new Promise((ok, no) => { if (window.jspdf) return ok(window.jspdf.jsPDF); const s = document.createElement('script'); s.src = 'lib/jspdf.umd.min.js';
 s.onload = () => window.jspdf ? ok(window.jspdf.jsPDF) : no(new Error('x')); s.onerror = () => { stJ = null; no(new Error('Could not load the PDF maker. Check your internet and try again.')); }; document.head.appendChild(s); }));

function stCsv(s){ const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"', n = v => v ? stR(v).toFixed(2) : '', L = [];
 const yr = !!s.ms, ms = yr ? s.ms : [s];
 L.push(q(stName(yr ? String(s.y) : s.k, s.view)), q(stWho(s.view)), q('Made ' + today() + (me() ? ' by ' + me().name : '')), '');
 L.push(['', 'Amount (RM)'].map(q).join(','));
 [['Brought forward', s.carry], ['Money in', s.tIn], ['Commitments', -s.tCom], ['Spending', -s.tSp], ['Given to family', -s.given], ['Put into tabung', -s.saved], ...(s.adj ? [['Leftovers not carried between months, or corrected', s.adj]] : []), [s.left < 0 ? 'Overspent' : 'Left', s.left]].forEach(([l, v]) => L.push([q(l), stR(v).toFixed(2)].join(',')));
 L.push('', ['Date', 'Time', 'Month', 'Type', 'Description', 'Category', 'By', 'In (RM)', 'Out (RM)', 'Note'].map(q).join(','));
 ms.forEach(m => { const M = mLabel(m.k), R = (d, tm, ty, t, c, by, i, o, nt) => L.push([d, tm, M, ty, t, c, by, n(i), n(o), nt].map(q).join(','));
  if (m.carry) R(m.from, '', 'Brought forward', m.carry > 0 ? 'Left from before' : 'Short from before', '', '', m.carry > 0 ? m.carry : 0, m.carry < 0 ? -m.carry : 0, m.carryNote);
  m.inc.forEach(x => R(m.from, '', 'Money in', x.t, '', '', x.a, 0, x.note || ''));
  m.com.forEach(x => R(x.d || m.k + '-01', '', 'Commitment', x.t, x.kind, '', 0, x.a, x.paid ? 'paid' : 'not ticked paid'));
  m.sp.forEach(x => R(x.d, x.tm || '', 'Spending', x.t, x.cat, x.who, 0, x.a, ''));
  m.gv.forEach(x => R(x.d, '', 'Given to family', x.t, '', '', 0, x.a, ''));
  m.rp.forEach(x => R(x.d, '', 'Repaid to you', x.t, '', '', x.a, 0, ''));
  m.tab.forEach(g => g.moves.forEach(l => { const a = Number(l.a) || 0; if (l.out) R(l.d, '', 'Paid from tabung', ((byId('events', l.ev) || {}).title || 'A plan') + ' (tabung ' + g.name + ')', '', l.by ? mName(l.by) : '', 0, 0, stRM(-a) + ' from the tabung, not counted as spending');
   else if (l.bill) R(l.d, '', 'Tabung (from commitment)', 'Tabung ' + g.name, '', l.by ? mName(l.by) : '', 0, 0, stRM(a) + ' put in, already counted under Commitments');
   else R(l.d, '', a >= 0 ? 'Put into tabung' : 'Taken out of tabung', 'Tabung ' + g.name, '', l.by ? mName(l.by) : '', a < 0 ? -a : 0, a > 0 ? a : 0, ''); })); });
 return L.join('\r\n'); }

// PDF: A4, paper cut-out look. Standard PDF fonts only know Western letters, so other characters are dropped.
const stTxt = s => String(s ?? '').replace(/[−–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...').replace(/·/g, '-').normalize('NFC').replace(/[^\x20-\x7e\xa0-\xff]/g, '').replace(/\s+/g, ' ').trim();
function stPdf(J, s){ const doc = new J({unit: 'mm', format: 'a4'}), W = 210, H = 297, M = 15, CW = W - 2 * M, yr = !!s.ms, per = yr ? String(s.y) : mLabel(s.k);
 const C = {band: [201, 122, 91], deep: [125, 58, 38], ink: [58, 46, 40], mut: [134, 115, 106], line: [234, 220, 205], card: [255, 250, 244], layer: [236, 220, 202], good: [79, 129, 74], bad: [190, 78, 60], butter: [246, 211, 127]};
 const fill = c => doc.setFillColor(c[0], c[1], c[2]), ink = c => doc.setTextColor(c[0], c[1], c[2]), font = (sz, b) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(sz); };
 const fit = (t, w) => { t = stTxt(t); if (doc.getTextWidth(t) <= w) return t; while (t.length > 1 && doc.getTextWidth(t + '...') > w) t = t.slice(0, -1); return t + '...'; };
 const tx = (t, x, y, o) => doc.text(stTxt(t), x, y, o || {});
 let y = 0;
 const head = first => { if (first) { fill(C.band); doc.rect(0, 0, W, 34, 'F'); for (let x = 0, i = 0; x < W; x += 4, i++) doc.triangle(x, 34, x + 4, 34, x + 2, 34 + [1.6, 2.6, 1.1, 2.2, 1.8][i % 5], 'F');
   font(10, 1); ink([255, 241, 226]); tx(settings().name || 'Rumah', M, 11); font(20, 1); doc.setTextColor(255, 255, 255); tx('Statement, ' + per, M, 21); font(10); doc.setTextColor(255, 241, 226); tx(stWho(s.view) + (s.range ? ' - ' + s.range : '') + ' - made ' + dShort(today()) + ' ' + today().slice(0, 4) + (me() ? ' by ' + me().name : ''), M, 28); y = 46; }
  else { font(9); ink(C.mut); tx((settings().name || 'Rumah') + ' - statement, ' + per + ' - ' + stWho(s.view), M, 12); doc.setDrawColor(...C.line); doc.setLineWidth(.3); doc.line(M, 15, W - M, 15); y = 23; } };
 const room = h => { if (y + h > H - 16) { doc.addPage(); head(false); return true; } return false; };
 const tile = (x, w, l, v, c) => { fill(C.layer); doc.roundedRect(x + 1.3, y + 1.3, w, 19, 3, 3, 'F'); fill(C.card); doc.setDrawColor(...C.line); doc.setLineWidth(.25); doc.roundedRect(x, y, w, 19, 3, 3, 'FD'); font(8.5); ink(C.mut); tx(fit(l, w - 6), x + 3.5, y + 6.5); font(13, 1); ink(c || C.ink); tx(fit(v, w - 6), x + 3.5, y + 14.5); };
 const tiles = a => { const g = 4, w = (CW - g * (a.length - 1)) / a.length; room(24); a.forEach((t, i) => tile(M + i * (w + g), w, t[0], t[1], t[2])); y += 28; };
 const sec = (t, sub) => { room(30); fill(C.band); doc.roundedRect(M, y - 4.2, 2.2, 5.6, 1, 1, 'F'); font(12.5, 1); ink(C.deep); tx(t, M + 5, y); if (sub) { font(8.5); ink(C.mut); tx(fit(sub, CW - 70), W - M, y, {align: 'right'}); } y += 6; };
 // cols: [label, width, align]; rows: arrays of cells; opts: {bold: row index set, tot: last row is a total}
 const table = (cols, rows, o) => { o = o || {}; const hdr = () => { font(8, 1); ink(C.mut); let x = M; cols.forEach(c => { tx(c[0], c[2] === 'r' ? x + c[1] - 1.5 : x + 1.5, y + 3.5, c[2] === 'r' ? {align: 'right'} : {}); x += c[1]; }); y += 5.5; doc.setDrawColor(...C.line); doc.setLineWidth(.35); doc.line(M, y - 1, W - M, y - 1); };
  if (room(16)) {} hdr();
  rows.forEach((r, i) => { const tot = o.tot && i === rows.length - 1; if (room(7)) hdr(); if (tot) { doc.setDrawColor(...C.mut); doc.setLineWidth(.3); doc.line(M, y, W - M, y); } else if (i % 2) { fill([251, 245, 238]); doc.rect(M, y, CW, 6, 'F'); }
   let x = M; cols.forEach((c, j) => { const v = r[j]; const col = v && v.c; font(9, tot || (v && v.b)); ink(col || (j === 0 && !tot ? C.ink : tot ? C.ink : C.ink)); const t = fit(v && typeof v === 'object' ? v.t : v, c[1] - 3); tx(t, c[2] === 'r' ? x + c[1] - 1.5 : x + 1.5, y + 4.2, c[2] === 'r' ? {align: 'right'} : {}); x += c[1]; }); y += 6; });
  if (!rows.length) { font(9); ink(C.mut); tx(o.empty || 'Nothing here.', M + 1.5, y + 4); y += 6; } y += 6; };
 const note = t => { font(8.5); ink(C.mut); doc.splitTextToSize(stTxt(t), CW).forEach(l => { room(5); tx(l, M, y); y += 4.2; }); y += 3; };
 const P = v => v ? stRM(v) : '-', pct = (a, t) => t ? Math.round(a / t * 100) + '%' : '';
 const leftC = s.left < 0 ? C.bad : C.good;
 head(true);
 tiles([['Money in', stRM(s.tIn)], ['Money out', stRM(s.out)], ['Put into tabung', stRM(s.saved)], [s.left < 0 ? 'Overspent by' : yr ? 'Left at end' : s.now ? 'Left so far' : 'Left at end', stRM(Math.abs(s.left)), leftC]]);
 // How it adds up
 sec(yr ? 'How the year adds up' : 'How the month adds up');
 const fl = [];
 if (s.carry || (!yr && s.carryNote)) fl.push([yr ? 'Brought forward into ' + stMon(s.ms[0].k) : 'Brought forward' + (s.carryNote ? ' (' + s.carryNote + ')' : ''), stRM(s.carry)]);
 if (yr) fl.push(['+ Money in', stRM(s.tIn)]); else s.inc.forEach(x => fl.push(['+ ' + x.t + (x.note ? ' (' + x.note + ')' : ''), stRM(x.a)]));
 fl.push(['- Commitments (bills, loans' + (s.view === 'me' ? ', chip-in' : '') + ')', stRM(-s.tCom)], ['- Spending', stRM(-s.tSp)]);
 if (s.given) fl.push(['- Given to family (after repayments)', stRM(-s.given)]);
 fl.push(['- Put into tabung (savings)', stRM(-s.saved)]);
 if (yr && s.adj) fl.push([(s.adj > 0 ? '+' : '-') + ' Leftovers not carried between months, or corrected', stRM(s.adj)]);
 fl.push([{t: s.left < 0 ? '= Overspent' : yr ? '= Left at the end of ' + (s.ms.length ? mLabel(s.ms[s.ms.length - 1].k) : per) : s.now ? '= Left so far' : '= Left at the end of the month', b: 1}, {t: stRM(s.left), b: 1, c: leftC}]);
 table([['', CW - 40, 'l'], ['Amount', 40, 'r']], fl, {tot: true});
 if (!yr && s.carryNote === 'not confirmed yet, counted as 0') note('The leftover from ' + mLabel(addMonths(s.k, -1)) + ' is not confirmed yet in the app, so nothing is brought forward. Confirm it on Money > Budget and make the statement again.');
 if (yr) { sec('Month by month');
  const rows = s.ms.map(m => [mLabel(m.k), P(m.tIn), P(m.tCom), P(m.tSp), P(m.given), P(m.saved), {t: stRM(m.left), c: m.left < 0 ? C.bad : null}]);
  rows.push(['Year', stRM(s.tIn), stRM(s.tCom), stRM(s.tSp), stRM(s.given), stRM(s.saved), '']);
  table([['Month', 38, 'l'], ['In', 24, 'r'], ['Commitments', 26, 'r'], ['Spent', 24, 'r'], ['Given', 20, 'r'], ['Tabung', 22, 'r'], ['Left', CW - 154, 'r']], rows, {tot: true});
  note('Left is what remained at the end of each month, after anything brought forward. A month\'s leftover only carries into the next month once someone confirms it on Money > Budget.'); }
 // Spending by category
 const cats = Object.entries(s.cats).sort((a, b) => b[1].a - a[1].a), nm = yr ? s.ms.length || 1 : 1;
 sec('Spending by category', (yr ? s.n : s.sp.length) + ' items, ' + stRM(s.tSp));
 table(yr ? [['Category', CW - 96, 'l'], ['Items', 18, 'r'], ['Total', 30, 'r'], ['A month', 28, 'r'], ['Share', 20, 'r']] : [['Category', CW - 68, 'l'], ['Items', 18, 'r'], ['Amount', 30, 'r'], ['Share', 20, 'r']],
  cats.map(([c, v]) => yr ? [c, String(v.n), stRM(v.a), stRM(v.a / nm), pct(v.a, s.tSp)] : [c, String(v.n), stRM(v.a), pct(v.a, s.tSp)]), {empty: 'No spending logged.'});
 // Commitments
 if (yr) { const cs = Object.entries(s.coms).sort((a, b) => b[1].a - a[1].a); sec('Commitments', stRM(s.tCom));
  table([['Commitment', CW - 92, 'l'], ['Type', 36, 'l'], ['Months', 20, 'r'], ['Total', 36, 'r']], cs.map(([t, v]) => [t + (v.unpaid ? ' (' + v.unpaid + ' not ticked paid)' : ''), v.kind, String(v.n), stRM(v.a)]), {empty: 'No commitments.'}); }
 else { sec('Commitments', stRM(s.tCom)); table([['Due', 22, 'l'], ['Commitment', CW - 100, 'l'], ['Type', 30, 'l'], ['Paid', 18, 'l'], ['Amount', 30, 'r']], s.com.map(c => [c.d ? dShort(c.d) : '', c.t, c.kind, c.paid ? {t: 'Paid', c: C.good} : {t: 'Not yet', c: C.bad}, stRM(c.a)]), {empty: 'No commitments.'}); }
 // Tabung
 const tabs = yr ? s.tabs : s.tab;
 sec('Tabung (savings)', 'Put in ' + stRM(s.saved));
 table([['Tabung', CW - 118, 'l'], ['Put in', 26, 'r'], ['By commitment', 28, 'r'], ['Taken out', 24, 'r'], ['Balance now', 40, 'r']], tabs.map(t => [t.name, P(t.put), P(t.bill), P(t.took), stRM(t.bal)]), {empty: 'No tabung movements.'});
 const plans = tabs.flatMap(t => t.plans.map(p => ({...p, g: t.name})));
 if (plans.length) { sec('Plans paid from a tabung', 'not counted as spending'); table([['Date', 24, 'l'], ['Plan', CW - 94, 'l'], ['From tabung', 40, 'l'], ['Amount', 30, 'r']], plans.sort((a, b) => a.d.localeCompare(b.d)).map(p => [dShort(p.d), p.t, p.g, stRM(p.a)])); }
 note('"Put in" counts toward this statement as savings. Money that goes into a tabung through a commitment is counted under Commitments. Plans paid from a tabung use money that was already set aside, so they are not counted as spending again.');
 // Given to family
 const gv = yr ? s.ms.flatMap(m => m.gv) : s.gv, rp = yr ? s.ms.flatMap(m => m.rp) : s.rp;
 if (gv.length || rp.length) { sec('Given to family', stRM(s.given)); table([['Date', 24, 'l'], ['What', CW - 54, 'l'], ['Amount', 30, 'r']], [...gv.map(x => [dShort(x.d), x.t, stRM(x.a)]), ...rp.map(x => [dShort(x.d), x.t, {t: stRM(-x.a), c: C.good}])]); }
 // Spending list
 if (yr) { if (s.big.length) { sec('Biggest spending'); table([['Date', 24, 'l'], ['What', CW - 114, 'l'], ['Category', 36, 'l'], ['By', 24, 'l'], ['Amount', 30, 'r']], s.big.map(x => [dShort(x.d), x.t, x.cat, x.who, stRM(x.a)])); }
  note('Every item for the year is in the Excel (CSV) statement.'); }
 else { sec('All spending', s.sp.length + ' items'); table([['Date', 32, 'l'], ['What', CW - 122, 'l'], ['Category', 36, 'l'], ['By', 24, 'l'], ['Amount', 30, 'r']], s.sp.map(x => [dShort(x.d) + (x.tm ? ' ' + fmtTime(x.tm) : ''), x.t, x.cat, x.who, stRM(x.a)]), {empty: 'No spending logged.'}); }
 const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); font(8); ink(C.mut); tx('From what was logged in the app. Amounts in Malaysian ringgit (RM).', M, H - 8); tx('Page ' + i + ' of ' + n, W - M, H - 8, {align: 'right'}); }
 doc.setProperties({title: stName(yr ? String(s.y) : s.k, s.view)}); return doc; }

/* ---------- "Tolong" requests ---------- */
// A friendly ask to one person: chores (optionally assigned to them) and things to buy, sent as a note with its own push title.
const joinMs = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' dan ' + a[a.length - 1];
function tolongText(to, chores, buys, extra){ const me = mName(meId()) || 'Saya', who = mName(to) || ''; const parts = [];
 if (chores.length) parts.push((who ? who + ', tolong ' : 'Tolong ') + joinMs(chores.map(c => c.toLowerCase())) + '.');
 if (buys.length) parts.push((chores.length ? 'Tolong beli juga ' : (who ? who + ', tolong beli ' : 'Tolong beli ')) + joinMs(buys) + '.');
 if (extra) parts.push(extra);
 return parts.join(' ') + '\nTerima kasih! Love, ' + me + ' 💕'; }
function askForm(){ openSheet({title: 'Ask someone', body: '<div class="menu"><button type="button" data-ask="note">Leave a note<span class="m" style="display:block;font-weight:500">A message on Home, no task</span></button><button type="button" data-ask="tolong">Minta tolong<span class="m" style="display:block;font-weight:500">Ask for a few things to do or buy, with a nice message</span></button><button type="button" data-ask="chore">Give a chore<span class="m" style="display:block;font-weight:500">A task with a due date, repeats and points</span></button></div>'});
 document.querySelectorAll('[data-ask]').forEach(b => b.onclick = () => { closeSheet(); setTimeout(() => ({note: () => noteForm(), tolong: () => tolongForm(), chore: () => choreForm()})[b.dataset.ask](), 50); }); }
function tolongForm(to, mode){ const others = S.members.filter(m => m.id !== meId()); if (!others.length) return toast('Add family members under Household first.'); to = to || (spouse() || others[0]).id;
 const ch = sortChores(S.chores.filter(c => choreOpen(c) && (!c.due || diff(c.due) <= 7))), need = S.groceries.filter(g => g.st !== 'ok');
 const box = (name, v, l, sub) => '<label class="cb" style="display:flex;gap:8px;align-items:flex-start;padding:6px 0"><input type="checkbox" name="'+name+'" value="'+esc(v)+'"><span>'+esc(l)+(sub ? ' <span class="m">'+esc(sub)+'</span>' : '')+'</span></label>';
 openSheet({title: 'Minta tolong', submit: 'Send', body:
  '<label>To</label><div class="chips" style="margin-bottom:0">'+others.map(m => '<label class="chip"><input type="radio" name="to" value="'+esc(m.id)+'"'+(to === m.id ? ' checked' : '')+' hidden>'+esc(m.name)+'</label>').join('')+'</div>' +
  (ch.length ? '<details class="who"'+(mode === 'buy' ? '' : ' open')+'><summary>Chores</summary>'+ch.map(c => box('ch', c.id, c.title, c.who ? mName(c.who) : 'anyone')).join('')+'<label class="cb" style="margin-top:4px"><input type="checkbox" name="assign" checked> Also put the chores under their name</label></details>' : '') +
  (need.length ? '<details class="who"'+(mode === 'buy' || !ch.length ? ' open' : '')+'><summary>Things to buy</summary>'+need.map(g => box('gb', g.id, g.name, g.qty || '')).join('')+'</details>' : '') +
  field('Add a line (optional)', inp('extra', '', 'placeholder="e.g. Balik nanti singgah kedai ya" autocomplete="off"')) +
  '<label>They will see</label><div class="note-p" style="--nc:'+NOTE_COL[1 % NOTE_COL.length]+';margin-top:4px"><div class="nt" id="tlPrev"></div></div>',
  onSubmit: f => { const toV = [...$('#sheetForm').querySelectorAll('[name=to]')].find(r => r.checked)?.value; if (!toV) return false;
   const cs = [...$('#sheetForm').querySelectorAll('[name=ch]:checked')].map(i => byId('chores', i.value)).filter(Boolean), gs = [...$('#sheetForm').querySelectorAll('[name=gb]:checked')].map(i => byId('groceries', i.value)).filter(Boolean), extra = f.extra.value.trim();
   if (!cs.length && !gs.length && !extra) { toast('Pick a chore or something to buy.'); return false; }
   const me = mName(meId()) || 'Someone', text = tolongText(toV, cs.map(c => c.title), gs.map(g => g.name + (g.qty ? ' (' + g.qty + ')' : '')), extra);
   const title = cs.length ? me + ' assigned you ' + (cs.length === 1 ? 'a chore' : cs.length + ' chores') + '!' : gs.length ? me + ' minta tolong beli barang 🛒' : me + ' minta tolong';
   api.add('notes', {text, title, kind: 'tolong', from: meId() || '', to: toV, at: new Date().toISOString(), color: 1, seen: [], hearts: [], ex: false});
   if (f.assign && f.assign.checked) cs.filter(c => c.who !== toV).forEach(c => api.upd('chores', c.id, {who: toV, newFor: toV, tolongAt: stampNow()}));
   gs.forEach(g => api.upd('groceries', g.id, {askTo: toV}));
   toast('Sent to ' + mName(toV) + '. Terima kasih!', {icon: 'heart'}); } });
 const sf = $('#sheetForm'), prev = () => { if (!$('#tlPrev') || !sf.extra) { sf.removeEventListener('input', prev); sf.removeEventListener('change', prev); return; } const toV = [...sf.querySelectorAll('[name=to]')].find(r => r.checked)?.value; sf.querySelectorAll('.chips .chip').forEach(l => l.classList.toggle('on', l.querySelector('input').checked));
  $('#tlPrev').innerHTML = esc(tolongText(toV, [...sf.querySelectorAll('[name=ch]:checked')].map(i => (byId('chores', i.value)||{}).title || ''), [...sf.querySelectorAll('[name=gb]:checked')].map(i => { const g = byId('groceries', i.value) || {}; return (g.name || '') + (g.qty ? ' (' + g.qty + ')' : ''); }), sf.extra.value.trim())).replace(/\n/g, '<br>'); };
 sf.addEventListener('input', prev); sf.addEventListener('change', prev); prev(); }
/* ---------- payment alerts inbox ---------- */
// Bank/e-wallet payments sent in by a phone automation (see functions/index.js payIn) wait here, private to me, until logged or ignored.
let INBOX = [], inboxSeen = false;
const PAY_URL = 'https://asia-southeast1-snagwise.cloudfunctions.net/payIn';
const APK_URL = 'https://github.com/akiffwork/household/releases/latest/download/Rumah.apk';
// Opened inside the Android app (Trusted Web Activity): the start link carries ?app=android, remembered on this phone.
try { if (/[?&]app=android/.test(location.search) || document.referrer.startsWith('android-app://com.akiffwork.rumah')) localStorage.setItem('rumah:inApp', '1'); } catch(e) {}
const inApp = () => { try { return localStorage.getItem('rumah:inApp') === '1'; } catch(e) { return false; } };
function inboxDel(id){ INBOX = INBOX.filter(x => x.id !== id); if (fs) guard(FB.deleteDoc(DP('inbox', id))); else { try { localStorage.setItem('rumah-demo:inbox', JSON.stringify(INBOX)); } catch(e) {} } render(); }
const CAT_HINTS = [[/lotus|tesco|mydin|aeon|giant|econsave|speedmart|99 ?speed|jaya grocer|village grocer|nsk|kk ?mart|runcit|pasar|mart\b|grocer|borong/i, /grocer|dapur|barang/i],
 [/petronas|shell|petron|caltex|bhp|five|touch ?n ?go|tng|plus|toll|parking|park/i, /petrol|minyak|toll|transport|kereta/i],
 [/restoran|restaurant|kedai makan|mamak|cafe|kopitiam|kfc|mcd|mcdonald|marrybrown|pizza|sushi|nasi|mee|warung|food|grab ?food|foodpanda|starbucks|zus|tealive|bakery/i, /eat|makan|food/i],
 [/tnb|tenaga|syabas|air selangor|indah water|unifi|maxis|celcom|digi|umobile|yes\b|astro/i, /utilit|bil|top-?up/i],
 [/klinik|clinic|farmasi|pharmacy|guardian|watsons|caring|hospital/i, /health|kesihatan|ubat/i],
 [/sekolah|school|tadika|taska|kindergarten|book|popular|mph/i, /kid|school|anak/i]];
function guessCat(to){ const t = String(to || '').toLowerCase(); if (!t) return '';
 const past = S.spend.filter(x => x.note && x.note.toLowerCase() === t).sort((a, b) => (b.date||'').localeCompare(a.date||''))[0]; if (past && S.cats.some(c => c.id === past.cat)) return past.cat;
 for (const [m, c] of CAT_HINTS) if (m.test(t)) { const cat = S.cats.find(x => c.test(x.name)); if (cat) return cat.id; } return ''; }
function logInbox(x){ const last = S.spend.filter(s => s.who === meId()).sort((a, b) => (b.date||'').localeCompare(a.date||''))[0] || {};
 spendForm({_inbox: x.id, amt: x.amt, note: x.to || '', date: x.at ? myDay(x.at) : today(), time: x.at ? myHM(x.at) : nowHM(), cat: guessCat(x.to) || last.cat || (S.cats[0]||{}).id || '', who: meId(), scope: last.scope || 'home', paidFrom: last.paidFrom || meId(), priv: last.priv, owner: last.owner}); }
function inboxCard(){ if (!INBOX.length) return ''; const a = INBOX.slice().sort((p, q) => (q.at||'').localeCompare(p.at||''));
 return '<div class="card ask"><h3>Payments to log <button class="link" data-act="payalerts">Setup</button></h3>' + a.map(x => '<div class="row"><div class="main" data-loginbox="'+esc(x.id)+'"><div class="t">'+esc(x.to || 'Payment')+'</div><div class="m">'+esc(x.at ? (d => dShort(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')) + ', ' + fmtTime(String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')))(new Date(x.at)) : '')+(x.src ? ' · '+esc(x.src) : '')+'</div></div><div class="amt">'+rm2(x.amt)+'</div><div class="acts" style="display:flex;gap:6px;margin-left:8px"><button class="btn sm" data-loginbox="'+esc(x.id)+'">Log</button><button class="btn ghost sm" data-skipinbox="'+esc(x.id)+'" aria-label="Ignore">✕</button></div></div>').join('') + '</div>'; }
const newKey = () => { const a = new Uint8Array(18); crypto.getRandomValues(a); return Array.from(a, b => 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 56]).join(''); };
async function makePayKey(){ const old = myMoney.payKey, k = newKey(); if (fs) { await FB.setDoc(D('paykeys', k), {email: myKey(), member: meId() || '', at: stampNow()}); if (old) guard(FB.deleteDoc(D('paykeys', old))); } saveMyMoney({payKey: k}); return k; }
function payAlertsForm(){ if (!meId()) return toast('Link yourself to a member under Household first.'); const k = myMoney.payKey, url = k ? PAY_URL + '?k=' + k : '';
 const code = v => '<div style="display:flex;gap:6px;align-items:center;margin:4px 0 10px"><code style="flex:1;min-width:0;overflow-wrap:anywhere;font-size:12px;background:var(--layer);padding:8px;border-radius:8px">'+esc(v)+'</code><button type="button" class="btn ghost sm" data-copy="'+esc(v)+'">Copy</button></div>';
 openSheet({title: 'Payment alerts', submit: 'Done', body:
  '<p class="note">When you pay by bank QR, your phone sends the amount here. Rumah then shows it under "Payments to log" and sends you a notification, so you just pick the category. Only you see your payments.</p>' +
  (k ? '<div class="banner" id="payLast" style="font-size:13px">Checking the last alert…</div>' +
   '<div class="row" style="border:0"><div class="main"><div class="t">Notifications on this phone</div><div class="m">'+(!('Notification' in window) ? 'Not supported here. On iPhone, open Rumah from the Home Screen icon.' : Notification.permission === 'granted' ? (pushDone ? 'On, and this phone is registered.' : 'Allowed, registering this phone…') : Notification.permission === 'denied' ? 'Blocked. Allow notifications for Rumah in your phone settings.' : 'Not turned on yet.')+'</div></div>'+('Notification' in window && Notification.permission === 'default' ? '<button type="button" class="btn sm" data-act="notify">Turn on</button>' : '<button type="button" class="btn ghost sm" id="payTest">Test</button>')+'</div>' +
   (inApp() ? '<a class="btn" style="display:block;width:100%;text-decoration:none;text-align:center;margin:8px 0 14px" href="intent://link?k='+encodeURIComponent(k)+'&u='+encodeURIComponent(PAY_URL)+'#Intent;scheme=rumahpay;package=com.akiffwork.rumah;end">Connect this app / Auto-log settings</a><p class="note">The Rumah app reads your bank notifications itself. No MacroDroid needed. Tap Connect, then allow notification access. <b>Payment screenshots:</b> tap the button above and switch on "Read payment screenshots" (needs app version android-8 or newer).</p>' : /Android/i.test(navigator.userAgent) ? '<div class="banner" style="font-size:13px"><b>Easiest on Android:</b> install the Rumah app. It reads bank notifications by itself, no MacroDroid. <a class="link" href="'+APK_URL+'">Download Rumah.apk</a>, open it, then come back here inside the app and tap Connect.</div>' : '') +
   '<b>Your private link</b>' + code(url) + '<p class="note">Anyone with this link can add payments to your list, so keep it to yourself. <button type="button" class="link" id="newPayKey">Make a new link</button></p>' +
   '<details class="who"><summary>'+(inApp() ? 'Or use MacroDroid instead' : 'Android: MacroDroid (free)')+'</summary><ol style="padding-left:18px;margin:6px 0">' +
   '<li>Install MacroDroid from Play Store. Add macro.</li><li><b>Trigger</b>: Notification → Notification received → pick your bank apps (MAE, CIMB OCTO, RHB, Bank Islam, TNG…) → Text contains <b>RM</b>.</li>' +
   '<li><b>Action</b>: Web interactions → HTTP request. Method <b>GET</b>, URL below. Under Query parameters add <b>t</b> = <code>[notification_title] [notification]</code> (use the … button to insert them).</li>' +
   '<li>Save. Allow MacroDroid notification access when asked.</li></ol>' + code(url + '&src=Android') + '</details>' +
   '<details class="who"><summary>iPhone: Shortcuts</summary><p class="note" style="margin:6px 0">iPhone does not let apps read bank notifications, so this asks you for the amount right after you close your bank app.</p><ol style="padding-left:18px;margin:6px 0">' +
   '<li>Shortcuts → Automation → + → <b>App</b> → choose your bank app → <b>Is Closed</b> → <b>Run Immediately</b>.</li>' +
   '<li>Add <b>Ask for Input</b>: Number, prompt "Paid how much? (blank to skip)".</li><li>Add <b>If</b> Provided Input <b>has any value</b>.</li>' +
   '<li>Inside it add <b>Get Contents of URL</b> with the link below, and tap at the end to insert <b>Provided Input</b> after <code>amt=</code>.</li></ol>' + code(url + '&src=iPhone&amt=') +
   '<p class="note">Apple Pay cards: use the <b>Transaction</b> automation instead and put Amount and Merchant in the link as <code>&amt=</code> and <code>&to=</code>.</p></details>'
  : '<button type="button" class="btn" id="newPayKey" style="width:100%">Turn on payment alerts</button>'),
  onSubmit: () => {} });
 const pt = $('#payTest'); if (pt) pt.onclick = () => { pt.disabled = true; fetch(url + '&src=Test&amt=1&to=' + encodeURIComponent('Test payment')).then(r => r.text()).then(t => toast(t === 'ok' ? 'Test sent. A notification should appear in a few seconds, and it is under Payments to log.' : 'Rumah said: ' + t), () => toast('Could not reach Rumah. Check your connection.')).finally(() => { pt.disabled = false; }); };
 const pl = $('#payLast'); if (pl) { const show = l => { pl.innerHTML = l && l.at ? 'Last alert '+esc(ago(l.at))+': <b>'+esc(l.res)+'</b>'+(l.t ? '<br><span class="m">“'+esc(l.t)+'”</span>' : '') : 'No alert has arrived yet. Make a small payment, or open your link with &amt=1&to=Test added.'; };
  if (fs) FB.getDoc(D('paykeys', k)).then(s => show((s.data()||{}).last)).catch(() => { pl.textContent = 'Could not check the last alert.'; }); else show(null); }
 const nb = $('#newPayKey'); if (nb) nb.onclick = async () => { await makePayKey(); closeSheet(); setTimeout(payAlertsForm, 60); toast('Your payment link is ready'); };
 document.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.copy).then(() => toast('Copied'), () => toast('Could not copy. Press and hold to select it.')); }); }
/* ---------- grocery prices ---------- */
// Each item keeps buys [{d, price, n, unit, shop, by}]: what was paid in total for n units. Used for price ranges and estimates.
const med = a => { const v = a.slice().sort((x, y) => x - y), m = v.length >> 1; return v.length ? (v.length % 2 ? v[m] : (v[m-1] + v[m]) / 2) : 0; };
const parseQty = q => { const m = String(q || '').trim().match(/^(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)?/); return m ? {n: Number(m[1].replace(',', '.')), unit: (m[2] || '').toLowerCase()} : null; };
function priceInfo(g){ const b = (g.buys || []).filter(x => x.price > 0).slice(-12); if (!b.length) return null;
 const tot = b.map(x => x.price), unit = b.filter(x => x.n > 0).map(x => ({u: x.price / x.n, unit: (x.unit || '').toLowerCase()}));
 const last = b[b.length - 1], q = parseQty(g.qty); let est = med(tot);
 if (q && q.n) { const same = unit.filter(x => x.unit === q.unit); if (same.length) est = med(same.map(x => x.u)) * q.n; }
 const shops = {}; b.forEach(x => { if (x.shop && x.n > 0) (shops[x.shop] = shops[x.shop] || []).push(x.price / x.n); });
 const best = Object.entries(shops).map(([k, v]) => [k, med(v)]).sort((a, c) => a[1] - c[1])[0];
 return {est, lo: Math.min(...tot), hi: Math.max(...tot), last, count: b.length, best: Object.keys(shops).length > 1 ? best[0] : ''}; }
const rmE = v => 'RM ' + (v >= 100 ? Math.round(v).toLocaleString('en-MY') : v.toFixed(2).replace(/\.00$/, ''));
function boughtForm(g){ const pi = priceInfo(g), last = (g.buys || []).slice(-1)[0] || {}, q = parseQty(g.qty) || {};
 openSheet({title: 'Bought ' + g.name, submit: 'Save', body:
  (pi ? '<p class="note">Usually '+rmE(pi.lo)+(pi.hi > pi.lo ? ' to '+rmE(pi.hi) : '')+'. Last time '+rmE(pi.last.price)+(pi.last.n ? ' for '+pi.last.n+' '+esc(pi.last.unit||'') : '')+(pi.last.shop ? ' at '+esc(pi.last.shop) : '')+'.</p>' : '<p class="note">Add what you paid. After a few buys the app shows the usual price and estimates your list.</p>') +
  '<div class="two"><div>'+field('Paid (RM, total)', inp('price', '', 'inputmode="decimal" placeholder="'+(pi ? pi.est.toFixed(2) : '0.00')+'" autofocus'))+'</div><div>'+field('Shop (optional)', inp('shop', last.shop || '', 'placeholder="e.g. Lotus\'s, Mydin" list="shopList" autocomplete="off"'))+'</div></div>' +
  '<datalist id="shopList">'+[...new Set(S.groceries.flatMap(x => (x.buys || []).map(b => b.shop)).filter(Boolean))].map(v => '<option value="'+esc(v)+'">').join('')+'</datalist>' +
  '<div class="two"><div>'+field('Amount', inp('n', q.n || last.n || '', 'inputmode="decimal" placeholder="e.g. 2"'))+'</div><div>'+field('Unit', inp('unit', q.unit || last.unit || '', 'placeholder="e.g. kg, pack, biji, L"'))+'</div></div>' +
  '<button type="button" class="btn ghost" id="skipPrice" style="width:100%;margin-top:6px">Bought, skip the price</button>',
  onSubmit: f => { const price = num(f.price.value); const prev = strip(g); const d = {st: 'ok', askTo: ''}; if (price) d.buys = [...(g.buys || []), {d: today(), price, n: num(f.n.value), unit: f.unit.value.trim().toLowerCase(), shop: f.shop.value.trim(), by: meId() || ''}].slice(-40);
   api.upd('groceries', g.id, d); toast('Bought ' + g.name + (price ? ', ' + rmE(price) + ' saved' : ''), () => api.set('groceries', g.id, prev)); } });
 $('#skipPrice').onclick = () => { const prev = strip(g); closeSheet(); api.upd('groceries', g.id, {st: 'ok', askTo: ''}); toast('Bought ' + g.name, () => api.set('groceries', g.id, prev)); }; }
// Done shopping: what I bought today with prices becomes one spending entry (or is marked as already logged).
const unloggedBuys = () => S.groceries.flatMap(g => (g.buys || []).map((b, i) => ({g, b, i}))).filter(x => x.b.d === today() && x.b.price > 0 && !x.b.sp && (x.b.by || '') === (meId() || ''));
function markBuys(list){ const by = {}; list.forEach(x => (by[x.g.id] = by[x.g.id] || []).push(x.i)); Object.entries(by).forEach(([id, is]) => { const g = byId('groceries', id); if (g) api.upd('groceries', id, {buys: (g.buys || []).map((b, i) => is.includes(i) ? {...b, sp: 1} : b)}); }); }
function shopDone(){ const bt = unloggedBuys(); if (!bt.length) return; const shops = [...new Set(bt.map(x => x.b.shop).filter(Boolean))];
 spendForm({date: today(), time: nowHM(), amt: Math.round(sum(bt, x => x.b.price) * 100) / 100, cat: catLike(/grocer|barang|dapur|basah|pasar|runcit|food|makan/i), note: 'Groceries' + (shops.length === 1 ? ' at ' + shops[0] : '') + ': ' + bt.map(x => x.g.name).join(', ').slice(0, 120), _shop: true}); }
function shopCard(){ const bt = unloggedBuys(); if (!bt.length) return ''; const t = sum(bt, x => x.b.price);
 return '<div class="card ask"><h3>Done shopping? <span class="m">'+bt.length+' bought today</span></h3><div class="m">'+esc(bt.map(x => x.g.name).join(', '))+'</div><div class="acts"><button type="button" class="btn" data-act="shopdone">Log '+rm2(t)+' as one spending</button><button type="button" class="btn ghost" data-act="shoplogged">Already logged</button></div><p class="note" style="margin-bottom:0">Tap Already logged if Auto-log or someone else already logged this shop.</p></div>'; }
const grocX = g => '<button type="button" class="gx" data-del-g="'+esc(g.id)+'" aria-label="Delete '+esc(g.name)+'">✕</button>';
function delGrocery(x){ if (!x) return; const prev = strip(x); api.del('groceries', x.id); toast('Deleted ' + x.name, () => api.set('groceries', x.id, prev)); }
function vGroceries(){ const need = S.groceries.filter(g => g.st !== 'ok'), have = S.groceries.filter(g => g.st === 'ok');
 let h = '<form class="qa" id="gAdd"><input id="gName" placeholder="Add an item, e.g. telur" autocomplete="off" aria-label="Item"><select id="gAisle" aria-label="Aisle">'+AISLES.map(a => opt(a,a,ui.aisle||'Other')).join('')+'</select><button class="btn">Add</button></form>' + shopCard();
 const ests = need.map(priceInfo).filter(Boolean), estT = sum(ests, x => x.est);
 h += '<div class="card"><h3>To buy <span style="display:flex;gap:14px"><span class="m">'+need.length+(ests.length ? ' · about '+rmE(estT)+(ests.length < need.length ? ' for '+ests.length+' priced' : '') : '')+'</span>'+(need.length ? '<button class="link" data-act="tolongbuy">Minta tolong</button><button class="link" data-act="copylist">Copy list</button>' : '')+'</span></h3>';
 if (!need.length) h += '<div class="m" style="color:var(--muted)">All stocked up. Add items above, or tap anything under "At home" when it runs out.</div>';
 AISLES.forEach(a => { const it = need.filter(g => (g.aisle||'Other') === a); if (!it.length) return; h += '<div class="m" style="color:var(--muted);font-weight:700;margin-top:10px">'+esc(a)+'</div>' + it.map(g => { const pi = priceInfo(g); return '<div class="row"><button class="chk" data-bought="'+esc(g.id)+'" aria-label="Bought">'+CHECK+'</button><div class="main" data-edit-g="'+esc(g.id)+'"><div class="t">'+esc(g.name)+'</div>'+(g.qty || pi || g.askTo ? '<div class="m">'+[g.qty ? esc(g.qty) : '', pi && pi.hi > pi.lo ? 'usually '+rmE(pi.lo)+'–'+rmE(pi.hi) : '', pi && pi.best ? 'cheapest at '+esc(pi.best) : '', g.askTo ? '🙏 '+esc(g.askTo === meId() ? 'you' : mName(g.askTo))+' to buy' : ''].filter(Boolean).join(' · ')+'</div>' : '')+'</div><div style="text-align:right">'+(pi ? '<div class="amt">~'+rmE(pi.est)+'</div>' : '')+(g.st === 'low' ? '<span class="tag soon">Running low</span>' : '')+'</div>'+grocX(g)+'</div>'; }).join(''); });
 h += '</div>';
 h += '<details class="card" id="gHome"'+((ui.gHome ?? !need.length) ? ' open' : '')+'><summary>At home ('+have.length+')</summary><p class="note">Tap an item when it runs out to put it back on the list. Tap ✕ to delete it.</p><div style="margin-top:8px">'+have.map(g => '<span class="chip gchip"><button type="button" data-need="'+esc(g.id)+'">'+esc(g.name)+'</button>'+grocX(g)+'</span>').join('')+'</div></details>';
 const priced = S.groceries.filter(g => priceInfo(g)).sort((a, b) => a.name.localeCompare(b.name));
 h += '<details class="card"><summary>Price book ('+priced.length+')</summary>' + (priced.length ? '<p class="note">From what you logged when ticking items bought. Tap an item for its full history.</p>' + priced.map(g => { const pi = priceInfo(g), l = pi.last; return '<div class="row"><div class="main" data-edit-g="'+esc(g.id)+'"><div class="t">'+esc(g.name)+'</div><div class="m">'+rmE(pi.lo)+(pi.hi > pi.lo ? '–'+rmE(pi.hi) : '')+' · '+pi.count+' buy'+(pi.count === 1 ? '' : 's')+(l.n ? ' · last '+rmE(l.price)+' for '+l.n+' '+esc(l.unit||'') : '')+(pi.best ? ' · cheapest at '+esc(pi.best) : '')+'</div></div><div class="amt">'+rmE(l.price)+'</div></div>'; }).join('') : '<div class="m" style="color:var(--muted)">No prices yet. When you tick an item bought, add what you paid.</div>') + '</details>';
 return h; }

// One-time tidy-up: tax receipts that match spending already logged (same amount, within 3 days) get linked, so neither is entered twice.
const words = t => String(t || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2);
function taxMatches(){ const used = new Set(), out = [];
 S.tax.filter(r => !r.spendId && !r.bill && !r.ex && r.amt).forEach(r => { const c = S.spend.filter(x => !x.taxId && !x.priv && !used.has(x.id) && Math.abs((x.amt||0) - r.amt) < 0.01 && Math.abs(new Date(x.date) - new Date(r.date)) <= 3 * 864e5);
  if (!c.length) return; const rw = words(r.merchant), sc = x => words(x.note + ' ' + catName(x.cat)).filter(w => rw.includes(w)).length; c.sort((a, b) => sc(b) - sc(a) || Math.abs(new Date(a.date) - new Date(r.date)) - Math.abs(new Date(b.date) - new Date(r.date)));
  if (c.length > 1 && sc(c[0]) === sc(c[1])) return; used.add(c[0].id); out.push([r, c[0]]); }); return out; }
function linkTax(){ const m = taxMatches(); if (!m.length) return; const undo = [];
 m.forEach(([r, x]) => { api.upd('tax', r.id, {spendId: x.id}); api.upd('spend', x.id, {taxId: r.id, ...(x.file || !r.file ? {} : {file: r.file})}); undo.push(() => { api.upd('tax', r.id, {spendId: ''}); api.upd('spend', x.id, {taxId: '', ...(x.file || !r.file ? {} : {file: null})}); }); });
 try { localStorage.setItem('rumah:taxlinked', '1'); } catch(e) {} toast('Linked ' + m.length + ' receipt' + (m.length === 1 ? '' : 's') + ' to spending. Nothing was deleted.', {icon: 'ok', undo: () => undo.forEach(u => u()), ms: 9000}); }
function taxCsv(y, rs){ const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'; const L = [['Relief','Cap (RM)','Total (RM)','Counts (RM)'].map(q).join(',')];
 RELIEF.forEach(r => { const t = sum(rs.filter(x => x.cat === r[0]), x => x.amt); if (t) L.push([r[1], r[2] || '', t.toFixed(2), (r[2] ? Math.min(t, r[2]) : r[0] === 'other' ? 0 : t).toFixed(2)].map(q).join(',')); });
 L.push('', ['Date','Shop or provider','Relief','Claimed by','Amount (RM)','Photo','Google Drive'].map(q).join(','));
 rs.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(r => L.push([r.date, r.merchant, (RMAP[r.cat] || RMAP.other)[1], mName(r.who), (r.amt||0).toFixed(2), r.file ? 'yes' : 'MISSING', r.drive && r.drive.url || ''].map(q).join(',')));
 const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + L.join('\r\n')], {type: 'text/csv'})); a.download = 'Tax receipts ' + y + '.csv'; document.body.appendChild(a); a.click(); a.remove(); }
function vTax(){ const years = [...new Set([new Date().getFullYear(), ...S.tax.map(r => +String(r.date).slice(0,4))])].sort((a,b) => b-a); const y = ui.year || years[0];
 const rs = S.tax.filter(r => String(r.date).startsWith(y)); const tot = sum(rs, r => r.amt);
 let h = '<div class="chips">'+years.map(x => '<button class="chip'+(x===y?' on':'')+'" data-year="'+x+'">'+x+'</button>').join('')+'</div>';
 h += '<div class="stats"><div class="stat"><div class="l">Receipts in '+y+'</div><div class="v">'+rs.length+'</div></div><div class="stat"><div class="l">Total spent</div><div class="v">'+rm(tot)+'</div></div><div class="stat"><div class="l">Claimable, about</div><div class="v">'+rm(sum(RELIEF, r => { const s = sum(rs.filter(x => x.cat === r[0]), x => x.amt); return r[2] ? Math.min(s, r[2]) : (r[0] === 'other' ? 0 : s); }))+'</div></div></div>';
 if (!S.tax.length) return (driveAvail() && !pickedHere() ? '<div class="banner">Copy receipts to Google Drive automatically. <button class="link" data-act="drivepick">'+(driveCfg().root ? 'Connect on this phone' : 'Choose the folder')+'</button></div>' : '') + h + '<div class="card">'+empty('Your tax folder is empty', 'Snap a photo or upload a PDF of each receipt you can claim: books, gadgets, medical, kindergarten, SSPN, insurance. File them by relief type so e-Filing takes minutes.', 'Add a receipt', 'receipt')+'</div>';
 const zy = me() ? zakatYear(y) : 0; if (zy) h += '<div class="banner">You paid <b>'+rm2(zy)+'</b> zakat pendapatan in '+y+'. Claim it under Rebat in e-Filing: it cuts your tax ringgit for ringgit (up to the tax you owe). Keep each official receipt here.</div>';
 { const m = taxMatches(); if (m.length) h += '<div class="card ask"><h3>Link receipts to spending <span class="m">'+m.length+'</span></h3><div class="m">These tax receipts match spending you already logged (same amount, within 3 days). Linking them keeps one entry for both, so you never type them twice. Nothing is deleted.</div>'+m.slice(0, 5).map(([r, x]) => '<div class="row"><div class="main"><div class="t">'+esc(r.merchant || (RMAP[r.cat]||RMAP.other)[1])+'</div><div class="m">'+esc(dShort(r.date))+' · matches "'+esc(x.note || catName(x.cat))+'" on '+esc(dShort(x.date))+'</div></div><div class="amt">'+rm2(r.amt)+'</div></div>').join('')+(m.length > 5 ? '<div class="m">and '+(m.length - 5)+' more</div>' : '')+'<div class="acts"><button type="button" class="btn" data-act="linktax">Link '+(m.length === 1 ? 'it' : 'all '+m.length)+'</button></div></div>'; }
 { const nf = rs.filter(r => !r.file).length; if (nf) h += '<div class="banner">'+nf+' receipt'+(nf === 1 ? ' has' : 's have')+' no photo. LHDN can ask for them for 7 years, so add one when you can.</div>'; }
 const used = RELIEF.filter(r => rs.some(x => x.cat === r[0]));
 h += '<div class="card"><h3>Relief used in '+y+'</h3>' + (used.length ? used.map(r => { const s = sum(rs.filter(x => x.cat === r[0]), x => x.amt); const p = r[2] ? s/r[2]*100 : 0; return '<div style="padding:8px 0"><div style="display:flex;justify-content:space-between;gap:8px"><b style="font-weight:600">'+esc(r[1])+'</b><span class="amt">'+rm(s)+(r[2] ? ' <span class="m">/ '+rm(r[2])+'</span>' : '')+'</span></div>'+(r[2] ? '<div class="bar"><i class="'+(p>=100?'warn':'')+'" style="width:'+Math.min(100,p).toFixed(1)+'%"></i></div>' : '')+(p > 100 ? '<div class="m" style="color:var(--muted)">Over the cap by '+rm(s-r[2])+'; only '+rm(r[2])+' counts.</div>' : '')+'</div>'; }).join('') : '<div class="m" style="color:var(--muted)">No receipts for '+y+' yet.</div>') + '<p class="note">Caps are approximate, from LHDN\'s YA2025 relief list, and some are shared or per person. Check hasil.gov.my before filing. Keep receipts for 7 years.</p></div>';
 h += '<div class="card"><h3>Receipts '+(rs.length ? '<button class="link" data-taxcsv="'+y+'">Download list</button>' : '')+'</h3>' + (rs.length ? rs.slice().sort((a,b) => b.date.localeCompare(a.date)).map(r => '<div class="row"><div class="thumb">'+(r.file ? (r.file.thumb ? '<img src="'+esc(r.file.thumb)+'" alt="">' : 'PDF') : 'NO FILE')+'</div><div class="main" data-edit-tax="'+esc(r.id)+'"><div class="t">'+esc(r.merchant || (RMAP[r.cat]||RMAP.other)[1])+'</div><div class="m">'+esc(dShort(r.date))+' · '+esc((RMAP[r.cat]||RMAP.other)[1])+(r.who ? ' · '+esc(mName(r.who)) : '')+(r.spendId && byId('spend', r.spendId) ? ' · in budget' : r.bill ? ' · commitment' : '')+'</div></div><div style="text-align:right"><div class="amt">'+rm2(r.amt)+'</div>'+(r.drive ? '<span class="tag ok">Drive</span>' : '')+'</div></div>').join('') : '<div class="m" style="color:var(--muted)">Nothing for '+y+'.</div>') + '</div>';
 const dr = driveCfg(), pend = pendingDrive().length;
 if (driveAvail()) { if (!dr.root) h = '<div class="banner">Copy receipts to Google Drive automatically. <button class="link" data-act="drivepick">Choose the folder</button></div>' + h;
  else if (!pickedHere()) h = '<div class="banner">Connect Google Drive on this phone so your receipts copy to '+esc(dr.name || 'the shared folder')+'. <button class="link" data-act="drivepick">Connect</button></div>' + h;
  else if (pend) h = '<div class="banner">'+pend+' receipt'+(pend === 1 ? ' is' : 's are')+' not in Google Drive yet. <button class="link" data-act="drivecopy">'+(driveBusy ? 'Copying...' : 'Copy now')+'</button></div>' + h; }
 if (dr.root && safeUrl(dr.url)) h += '<p class="note">Receipts copy to '+esc(dr.name || 'your Drive folder')+'. <a class="link" href="'+esc(safeUrl(dr.url))+'" target="_blank" rel="noopener">Open the Drive folder</a></p>';
 return h; }

/* ---------- calendar ---------- */
const REP = {none:'Does not repeat', weekly:'Every week', monthly:'Every month', yearly:'Every year'};
const dd = (a,b) => Math.round((pd(b)-pd(a))/864e5);
// Events that last more than one day: date = first day, end = last day. A repeating one repeats the whole period.
const evDays = e => e.end && e.date && e.end > e.date ? Math.min(dd(e.date, e.end), 366) + 1 : 1;
function evDayOf(e, d){ for (let k = 0, n = evDays(e); k < n; k++) if (occurs1(e, addDays(d, -k))) return k + 1; return 0; }
function occurs(e, d){ return evDays(e) > 1 ? evDayOf(e, d) > 0 : occurs1(e, d); }
function occurs1(e, d){ if (!e.date || d < e.date || (e.until && d > e.until)) return false; if (d === e.date) return true;
 return e.repeat === 'weekly' ? dd(e.date,d) % 7 === 0 : e.repeat === 'monthly' ? d.slice(8) === e.date.slice(8) : e.repeat === 'yearly' ? d.slice(5) === e.date.slice(5) : false; }
// Birthdays and anniversaries. Feb 29 shows on Feb 28 in other years.
const yearsOn = (from, d) => { const a = pd(from), b = pd(d); let y = b.getFullYear() - a.getFullYear(); if (b.getMonth() < a.getMonth() || (b.getMonth() === a.getMonth() && b.getDate() < a.getDate())) y--; return y; };
const leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const sameDay = (from, d) => { const md = from.slice(5); return d.slice(5) === md || (md === '02-29' && !leap(+d.slice(0,4)) && d.slice(5) === '02-28'); };
const ageOf = m => m && m.bday && m.bday <= today() ? yearsOn(m.bday, today()) : null;
const ageTxt = m => { const a = ageOf(m); if (a == null) return ''; if (a >= 2) return a + ' years old'; const mo = Math.max(0, Math.floor(dd(m.bday, today()) / 30.44)); return mo + ' month' + (mo === 1 ? '' : 's') + ' old'; };
const annTxt = a => { const y = yearsOn(a, today()); return y >= 1 ? 'married ' + y + ' year' + (y === 1 ? '' : 's') : 'married'; };
function datesOn(d){ const out = [];
 S.members.forEach(m => { if (m.bday && m.bday < d && sameDay(m.bday, d)) out.push({kind:'bd', m, d, n: yearsOn(m.bday, d)}); });
 const seen = new Set(); S.members.forEach(m => { if (!m.anniv || m.anniv >= d || !sameDay(m.anniv, d) || seen.has(m.anniv)) return; seen.add(m.anniv); const ms = S.members.filter(x => x.anniv === m.anniv); out.push({kind:'an', ms, d, n: yearsOn(m.anniv, d)}); });
 return out; }
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th','st','nd','rd'][n % 10] || 'th');
function dayItems(d){ const k = ym(d);
 const ev = S.events.filter(e => occurs(e,d)).sort((a,b) => (a.time||'').localeCompare(b.time||'')).map(e => ({kind:'ev', e, d}));
 return [...datesOn(d), ...ev, ...activeBills(k).filter(b => billDue(b,k) === d).map(b => ({kind:'bill', b, d}))]; }
// Notes land on the calendar: on the day they are about (if picked) or the day they were posted, Malaysia time.
const myDay = at => { try { return new Date(at).toLocaleDateString('en-CA', {timeZone: 'Asia/Kuala_Lumpur'}); } catch(e) { return String(at || '').slice(0, 10); } };
const noteDay = n => n.day || (n.at ? myDay(n.at) : '');
const notesOn = d => S.notes.filter(n => noteDay(n) === d && (!n.to || n.to === meId() || n.from === meId() || !meId())).sort((a, b) => (a.at||'').localeCompare(b.at||''));
const noteRow = n => '<div class="row" data-nopen="'+esc(n.id)+'" style="cursor:pointer">'+(okNotePhoto(n.photo) ? '<img class="nthumb" src="'+n.photo+'" alt="">' : '<span class="nthumb" style="background:'+NOTE_COL[(n.color||0) % NOTE_COL.length]+'"></span>')+'<div class="main"><div class="t">'+esc(n.text ? n.text.split('\n')[0].slice(0, 80) : 'Selfie')+'</div><div class="m">'+esc(mName(n.from))+' → '+(n.to ? esc(mName(n.to)) : 'Everyone')+(n.at ? ' · '+esc(new Date(n.at).toLocaleTimeString('en-MY', {timeZone: 'Asia/Kuala_Lumpur', hour: 'numeric', minute: '2-digit'})) : '')+(n.saved ? ' · in Memories' : '')+'</div></div>'+av(n.from)+'</div>';
function agenda(from, n){ const out = [], seen = new Set(); for (let i = 0; i < n; i++) out.push(...dayItems(addDays(from,i)).filter(x => { if (x.kind !== 'ev' || evDays(x.e) < 2) return true; const s = addDays(x.d, 1 - evDayOf(x.e, x.d)); if (seen.has(x.e.id + s)) return false; seen.add(x.e.id + s); return true; })); return out; }
const fmtTime = t => { if (!t) return 'All day'; let [h,m] = t.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + (m ? ':' + String(m).padStart(2,'0') : '') + ' ' + ap; };
const dayShort = d => { const n = diff(d); return n === 0 ? 'Today' : n === 1 ? 'Tmrw' : pd(d).toLocaleDateString('en-MY',{weekday:'short', day:'numeric'}); };
function agendaRow(x, byTime){ const when = '<div class="when">'+esc(byTime ? (x.kind === 'ev' ? fmtTime(x.e.time) : 'Due') : dayShort(x.d))+'</div>';
 if (x.kind === 'bd') return '<div class="row">'+when+'<div class="main"><div class="t">🎂 '+esc(x.m.name)+'\'s birthday</div><div class="m">Turns '+x.n+(x.d === today() ? ' today. Selamat hari jadi!' : '')+'</div></div>'+av(x.m.id)+'</div>';
 if (x.kind === 'an') return '<div class="row">'+when+'<div class="main"><div class="t">💞 '+esc(x.ms.map(m => m.name).join(' & '))+'\'s anniversary</div><div class="m">'+ordinal(x.n)+' anniversary'+(x.d === today() ? '. Happy anniversary!' : '')+'</div></div></div>';
 if (x.kind === 'bill') { const paid = x.b.paid && x.b.paid[ym(x.d)]; return '<div class="row">'+when+'<div class="main" data-edit-bill="'+esc(x.b.id)+'"><div class="t">Pay '+esc(x.b.name)+'</div><div class="m">'+rm2(x.b.amt)+(x.b.who ? ' · '+esc(mName(x.b.who)) : '')+'</div></div><span class="tag '+(paid?'ok':'soon')+'">'+(paid?'Paid':'Bill')+'</span></div>'; }
 const e = x.e; return '<div class="row">'+when+'<div class="main" data-edit-ev="'+esc(e.id)+'"><div class="t">'+esc(e.title)+'</div><div class="m">'+(evDays(e) > 1 ? (() => { const n = evDays(e), k = evDayOf(e, x.d), s = addDays(x.d, 1 - k); return esc(dShort(s) + ' to ' + dShort(addDays(s, n - 1))) + ' · Day ' + k + ' of ' + n + ' · '; })() : '')+(byTime ? '' : esc(fmtTime(e.time))+' · ')+esc(e.who ? mName(e.who) : 'Whole family')+(e.place ? ' · '+esc(e.place) : '')+(e.repeat && e.repeat !== 'none' ? ' · '+esc(REP[e.repeat]) : '')+(e.cost ? ' · '+rm(e.cost)+(() => { const g = e.goalId && byId('goals', e.goalId); return g ? ', '+(e.paidOut ? 'paid from' : 'from')+' tabung '+esc(g.name) : e.paidFrom ? ', '+esc(payTxt(e)) : ''; })() : '')+'</div>'+(e.paidOut ? '' : tabungBar(e, e.cost)+(e.goalId && e.cost && byId('goals', e.goalId) && (!e.repeat || e.repeat === 'none') ? '<button type="button" class="btn ghost" style="margin-top:6px;padding:6px 12px;font-size:13px" data-evpay="'+esc(e.id)+'">Pay '+rm(e.cost)+' from tabung</button>' : ''))+'</div>'+(e.who ? av(e.who) : '')+'</div>'; }
function eventForm(e){ e = e || {date: ui.day || today(), repeat:'none', who:''}; openSheet({item: e, col: 'events', title: e.id ? 'Edit event' : 'New event', submit:'Save', body:
 field('What', inp('title', e.title, 'required placeholder="e.g. Sara\'s sports day, dentist" autocomplete="off"')) +
 '<div class="two"><div>'+field('From', inp('date', e.date, 'type="date" oninput="const t=this.form.end; t.min=this.value; if (t.value && t.value < this.value) t.value=this.value"'))+'</div><div>'+field('To (if more than a day)', inp('end', e.end || '', 'type="date" min="'+esc(e.date||'')+'"'))+'</div></div>' +
 field('Time (optional)', inp('time', e.time, 'type="time"')) +
 '<div class="two"><div>'+field('For', '<select name="who">'+memberOpts(e.who,'Whole family')+'</select>')+'</div><div>'+field('Repeats', '<select name="repeat">'+Object.entries(REP).map(([k,v]) => opt(k,v,e.repeat)).join('')+'</select>')+'</div></div>' +
 field('Where (optional)', inp('place', e.place, 'placeholder="e.g. SK Taman Melati" autocomplete="off"')) +
 field('Cost (RM, optional)', inp('cost', e.cost, 'inputmode="decimal" placeholder="e.g. 800"')) + payFromSel(e) +
 field('Notes (optional)', '<textarea name="note" rows="2">'+esc(e.note)+'</textarea>'),
 onDelete: e.id ? () => { const prev = strip(e); api.del('events', e.id); toast('Event deleted', () => api.set('events', e.id, prev)); } : null,
 onSubmit: f => { const title = f.title.value.trim(); if (!title) { f.title.focus(); return false; } const d = {title, date: f.date.value || today(), end: '', time: f.time.value, who: f.who.value, repeat: f.repeat.value, place: f.place.value.trim(), note: f.note.value.trim(), cost: num(f.cost.value), paidFrom: f.paidFrom.value, goalId: f.goalId.value}; if (f.end.value > d.date) d.end = f.end.value; if (d.goalId === 'new') d.goalId = newGoalFor(title, d.cost, d.paidFrom, ym(d.date)); ui.day = d.date; if (e.id) api.upd('events', e.id, d); else api.add('events', {...d, ex:false}); } }); }

function vCal(){ const k = ui.calMonth, sel = ui.day || today(), t = today();
 const off = (pd(k+'-01').getDay()+6) % 7, weeks = Math.ceil((off + daysIn(k)) / 7), start = addDays(k+'-01', -off);
 let h = '<div class="mnav"><button data-cm="-1" aria-label="Previous month">‹</button><b>'+esc(mLabel(k))+'</b><button data-cm="1" aria-label="Next month">›</button></div>';
 h += '<div class="card" style="padding:10px"><div class="cal">' + ['M','T','W','T','F','S','S'].map(x => '<div class="dow">'+x+'</div>').join('');
 for (let i = 0; i < weeks*7; i++) { const d = addDays(start, i); const it = dayItems(d).slice(0,3), hasN = notesOn(d).length;
  h += '<button class="'+[ym(d) !== k ? 'out' : '', d === t ? 'today' : '', d === sel ? 'sel' : ''].join(' ')+'" data-day="'+d+'" aria-label="'+esc(pd(d).toDateString())+'">'+pd(d).getDate()+'<span class="dots">'+it.map(x => '<i style="background:'+(x.kind === 'bill' ? 'var(--mango)' : x.kind === 'bd' ? esc(x.m.color || 'var(--chili)') : x.kind === 'an' ? 'var(--chili)' : esc((member(x.e.who)||{}).color || 'var(--chili)'))+'"></i>').join('')+(hasN ? '<i class="ndot"></i>' : '')+'</span></button>'; }
 h += '</div><div class="legend" style="opacity:1;color:var(--muted);padding:8px 4px 0"><span><b style="background:var(--chili);border-radius:50%"></b>Family</span>'+S.members.map(m => '<span><b style="background:'+esc(m.color)+';border-radius:50%"></b>'+esc(m.name)+'</span>').join('')+'<span><b style="background:var(--mango);border-radius:50%"></b>Bill due</span><span><b class="ndot" style="border-radius:50%"></b>Notes</span></div></div>';
 const items = dayItems(sel), dn = notesOn(sel);
 h += '<div class="card"><h3>'+esc(pd(sel).toLocaleDateString('en-MY',{weekday:'long', day:'numeric', month:'long'}))+' <button class="link" data-act="event">Add event</button></h3>' + (items.length ? items.map(x => agendaRow(x, true)).join('') : dn.length ? '' : '<div class="m" style="color:var(--muted)">Nothing planned.</div>') + (dn.length ? '<div class="m" style="color:var(--muted);font-weight:700;margin-top:'+(items.length ? 12 : 0)+'px">Notes</div>' + dn.map(noteRow).join('') : '') + '</div>';
 const up = agenda(t, 14);
 h += '<div class="card"><h3>Next 2 weeks <span class="m">'+up.length+'</span></h3>' + (up.length ? up.map(x => agendaRow(x)).join('') : '<div class="m" style="color:var(--muted)">Add school events, appointments, birthdays and kenduri. Bills show up here on their due dates.</div>') + '</div>';
 return h; }

/* ---------- meals ---------- */
const findDish = n => { const l = String(n).toLowerCase(); const own = S.dishes.find(x => (x.name||'').toLowerCase() === l); if (own) return {name: own.name, ing: own.ing || ''}; const s = STARTER.find(x => x[0].toLowerCase() === l); return s ? {name: s[0], ing: s[2]} : null; };
function dishList(k){ const seen = new Set(), out = []; [...S.dishes.filter(x => !x.t || x.t === 'any' || x.t.includes(k)).map(x => x.name), ...STARTER.filter(x => x[1].includes(k)).map(x => x[0])].forEach(n => { const l = (n||'').toLowerCase(); if (l && !seen.has(l)) { seen.add(l); out.push(n); } }); return out; }
const weekStart = () => addDays(addDays(today(), -((pd(today()).getDay()+6) % 7)), ui.week*7);
function setMeal(d, k, v){ const cur = S.meals.find(m => m.id === d); const doc = cur ? strip(cur) : {}; if (v) doc[k] = v; else delete doc[k]; delete doc.ex; return api.set('meals', d, doc); }
function mealForm(d, k){ const cur = (S.meals.find(m => m.id === d) || {})[k] || ''; ui.mealCtx = [d,k];
 openSheet({title: MEALS.find(m => m[0] === k)[1] + ', ' + pd(d).toLocaleDateString('en-MY',{weekday:'long', day:'numeric', month:'short'}), submit:'Save', body:
 field('Dish', inp('dish', cur, 'placeholder="Type a dish, or tap an idea below" autocomplete="off"')) + '<label>Ideas <span class="m" style="font-weight:500">tap to choose</span></label><div>' + dishList(k).map(n => '<button type="button" class="dish'+(n === cur ? ' on' : '')+'" data-pick="'+esc(n)+'">'+esc(n)+'</button>').join('') + '</div>' + (cur ? '<button type="button" class="link" data-pick="" style="color:var(--chili);margin-top:6px">Clear this meal</button>' : ''),
 onSubmit: f => { setMeal(d, k, f.dish.value.trim()); } }); }
function vMeals(){ const mon = weekStart(), t = today(); const end = addDays(mon, 6);
 let h = '<div class="mnav"><button data-wk="-1" aria-label="Previous week">‹</button><b>'+(ui.week === 0 ? 'This week' : ui.week === 1 ? 'Next week' : esc(dShort(mon)+' to '+dShort(end)))+'</b><button data-wk="1" aria-label="Next week">›</button></div>';
 h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn" data-act="fillmeals">Fill empty with ideas</button><button class="btn ghost" data-act="mealgroc">Add ingredients to groceries</button><button class="btn ghost" data-act="dishes">My dishes</button></div>';
 for (let i = 0; i < 7; i++) { const d = addDays(mon, i); const m = S.meals.find(x => x.id === d) || {};
  h += '<div class="day'+(d === t ? ' istoday' : '')+'"><h4><span>'+esc(pd(d).toLocaleDateString('en-MY',{weekday:'long'}))+'</span><span class="m" style="color:var(--muted);font-weight:600">'+(d === t ? 'Today · ' : '')+esc(dShort(d))+'</span></h4>' + MEALS.map(([k,l]) => '<button class="slot" data-meal="'+d+'|'+k+'"><span class="k">'+l+'</span><span class="v'+(m[k] ? '' : ' none')+'">'+esc(m[k] || 'Add')+'</span></button>').join('') + '</div>'; }
 return h; }
async function fillMeals(){ const mon = weekStart(); const prev = {}; const used = new Set(); let n = 0;
 for (let i = 0; i < 7; i++) MEALS.forEach(([k]) => { const v = (S.meals.find(x => x.id === addDays(mon,i)) || {})[k]; if (v) used.add(v); });
 for (let i = 0; i < 7; i++) { const d = addDays(mon, i); const cur = S.meals.find(x => x.id === d); prev[d] = cur ? strip(cur) : null; const doc = cur ? strip(cur) : {}; let changed = false;
  MEALS.forEach(([k]) => { if (doc[k]) return; const pool = dishList(k); let c = pool.filter(p => !used.has(p)); if (!c.length) c = pool; const pick = c[Math.floor(Math.random()*c.length)]; if (pick) { doc[k] = pick; used.add(pick); changed = true; n++; } });
  if (changed) await api.set('meals', d, doc); }
 toast(n ? 'Filled ' + n + ' meals with ideas' : 'Every meal this week is already planned', n ? () => Object.entries(prev).forEach(([d,v]) => v ? api.set('meals', d, v) : api.del('meals', d)) : null); }
async function mealGroceries(){ const mon = weekStart(); const want = new Map(); let unknown = 0;
 for (let i = 0; i < 7; i++) { const m = S.meals.find(x => x.id === addDays(mon,i)) || {}; MEALS.forEach(([k]) => { if (!m[k]) return; const dsh = findDish(m[k]); if (!dsh || !dsh.ing) { unknown++; return; } dsh.ing.split(',').map(s => s.trim()).filter(Boolean).forEach(s => want.set(s.toLowerCase(), s)); }); }
 let added = 0, home = 0;
 for (const [l, n] of want) { const g = S.groceries.find(x => (x.name||'').toLowerCase() === l); if (g) { if (g.st === 'ok') home++; continue; } await api.add('groceries', {name: n, aisle: aisleFor(n), st:'need', qty:'', ex:false}); added++; }
 toast(!want.size ? 'Plan some meals first' : 'Added ' + added + ' item' + (added === 1 ? '' : 's') + (home ? ', ' + home + ' already at home' : '') + (unknown ? '. ' + unknown + ' meals have no ingredient list.' : '')); }
function dishesForm(){ openSheet({title:'My dishes', submit:'Save', body:
 '<p class="note">Your own dishes come first in the ideas. Add ingredients so the week\'s shopping can be filled in for you.</p>' +
 (S.dishes.length ? S.dishes.map(x => '<div class="row"><div class="main"><div class="t">'+esc(x.name)+'</div><div class="m">'+esc(x.t === 'b' ? 'Breakfast' : x.t === 'ld' ? 'Lunch & dinner' : 'Any meal')+(x.ing ? ' · '+esc(x.ing) : '')+'</div></div><button type="button" class="link" data-rmdish="'+esc(x.id)+'" style="color:var(--chili)">Remove</button></div>').join('') : '') +
 field('Dish name', inp('dname','','placeholder="e.g. Mee kari Ibu" autocomplete="off"')) + field('Usually for', '<select name="dt">'+opt('any','Any meal','any')+opt('b','Breakfast')+opt('ld','Lunch & dinner')+'</select>') +
 field('Ingredients (comma separated)', inp('ding','','placeholder="e.g. mee kuning, ayam, santan, taugeh"')),
 onSubmit: f => { const n = f.dname.value.trim(); if (!n) return; api.add('dishes', {name:n, t:f.dt.value, ing:f.ding.value.trim(), ex:false}); toast('Added ' + n); } });
 document.querySelectorAll('[data-rmdish]').forEach(b => b.onclick = () => { if (b.dataset.arm) { api.del('dishes', b.dataset.rmdish); setTimeout(dishesForm, 60); } else { b.dataset.arm = 1; b.textContent = 'Tap to confirm'; } }); }
/* ---------- lists: checklists and notes to remember ---------- */
const LIST_TPL = [
 ['Checklist', 'check', ''],
 ['Note to remember', 'note', ''],
 ['Balik kampung packing', 'check', 'Baju 3 hari|Telekung & sejadah|Ubat-ubatan|Charger & powerbank|Kad pengenalan|Duit tunai & Touch \'n Go|Buah tangan untuk mak|Lampin & susu budak|Mainan budak|Tutup suis & kunci pintu|Siram pokok sebelum gerak'],
 ['Raya preparation', 'check', 'Beli baju raya|Tempah kuih|Duit raya (tukar duit baru)|Kad ucapan|Kemas & cat rumah|Langsir baru|Ketupat & rendang|Jadual beraya rumah saudara'],
 ['New school term', 'check', 'Yuran PIBG|Buku teks & buku latihan|Kasut & stokin sekolah|Uniform|Beg sekolah|Alat tulis|Botol air & bekas makanan|Label nama'],
 ['Hospital bag', 'check', 'IC & kad klinik|Buku pink|Baju ibu 3 pasang|Tuala & toiletries|Baju bayi & bedung|Lampin newborn|Charger|Kain batik & stokin']];
const listDone = l => (l.items || []).filter(i => i.done).length;
function listCard(l){ const items = l.items || []; const n = listDone(l);
 let h = '<div class="card list"><h3><span>'+esc(l.title)+(l.date ? ' <span class="m">· '+esc(dShort(l.date))+'</span>' : '')+'</span><button class="link" data-edit-list="'+esc(l.id)+'">Edit</button></h3>';
 if (l.kind === 'note') return h + '<div class="notebody">'+esc(l.note || '').replace(/\n/g,'<br>')+'</div>'+(l.by && member(l.by) ? '<p class="note">From '+esc(mName(l.by))+'</p>' : '')+'</div>';
 if (items.length) h += '<div class="bar" style="margin:-4px 0 8px"><i style="width:'+(n/items.length*100).toFixed(1)+'%"></i></div><div class="m" style="color:var(--muted);margin-bottom:4px">'+n+' of '+items.length+' done'+(n ? ' · <button class="link" data-lreset="'+esc(l.id)+'">Untick all</button>' : '')+(n < items.length ? ' · <button class="link" data-l2g="'+esc(l.id)+'">Send to groceries</button>' : '')+'</div>';
 h += items.map((it, i) => '<button class="litem'+(it.done ? ' on' : '')+'" data-litem="'+esc(l.id)+'|'+i+'"><span class="lbox">'+(it.done ? CHECK : '')+'</span><span>'+esc(it.t)+'</span></button>').join('');
 return h + '<form class="ladd" data-ladd="'+esc(l.id)+'"><input name="t" placeholder="Add an item" autocomplete="off" aria-label="Add an item to '+esc(l.title)+'"><button class="btn ghost">Add</button></form></div>'; }
function vLists(){ const ls = S.lists.slice().sort((a,b) => (b.pin?1:0)-(a.pin?1:0) || String(b.at||'').localeCompare(String(a.at||'')));
 let h = '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button class="btn" data-act="newlist">New list or note</button></div>';
 return h + (ls.length ? ls.map(listCard).join('') : '<div class="card">'+empty('Nothing to remember yet', 'Make a checklist for packing, Raya or the new school term, or jot a note like the plumber\'s number or the Wi-Fi password.', 'New list or note', 'newlist')+'</div>'); }
function listForm(l){ const isNew = !l; l = l || {kind:'check', items:[]};
 openSheet({item: l, col: 'lists', title: isNew ? 'New list or note' : 'Edit ' + (l.kind === 'note' ? 'note' : 'list'), submit:'Save', body:
 (isNew ? '<label>Start from</label><div>'+LIST_TPL.map((t,i) => '<button type="button" class="dish'+(i===0?' on':'')+'" data-tpl="'+i+'">'+esc(t[0])+'</button>').join('')+'</div><input type="hidden" name="tpl" value="0">' : '') +
 field('Title', inp('title', l.title, 'placeholder="e.g. Balik kampung packing" autocomplete="off"')) +
 '<div id="noteWrap"'+(l.kind === 'note' ? '' : ' hidden')+'>'+field('Note', '<textarea name="note" rows="5" placeholder="e.g. Plumber Ah Seng 012-345 6789">'+esc(l.note)+'</textarea>')+'</div>' +
 '<div id="itemsWrap"'+(l.kind === 'note' ? ' hidden' : '')+'>'+field('Items, one per line', '<textarea name="items" rows="6">'+esc((l.items||[]).map(i => i.t).join('\n'))+'</textarea>')+'</div>' +
 '<div class="two"><div>'+field('For a date (optional)', inp('date', l.date, 'type="date"'))+'</div><div><label class="cb" style="margin-top:38px"><input type="checkbox" name="pin" '+(l.pin?'checked':'')+'> Pin to top</label></div></div>',
 onDelete: l.id ? () => { const prev = strip(l); api.del('lists', l.id); toast('Deleted', () => api.set('lists', l.id, prev)); } : null,
 onSubmit: f => { const tpl = isNew ? LIST_TPL[+f.tpl.value] : null; const kind = tpl ? tpl[1] : l.kind; const title = f.title.value.trim() || (tpl && tpl[0] !== 'Checklist' && tpl[0] !== 'Note to remember' ? tpl[0] : kind === 'note' ? 'Note' : 'Checklist');
  const old = new Map((l.items||[]).map(i => [i.t, i.done])); const items = f.items.value.split('\n').map(s => s.trim()).filter(Boolean).map(t => ({t, done: !!old.get(t)}));
  const d = {title, kind, note: f.note.value.trim(), items, date: f.date.value, pin: f.pin.checked}; if (l.id) api.upd('lists', l.id, d); else api.add('lists', {...d, by: meId(), at: new Date().toISOString(), ex:false}); } });
 document.querySelectorAll('[data-tpl]').forEach(b => b.onclick = () => { const t = LIST_TPL[+b.dataset.tpl]; const f = $('#sheetForm').elements; f.tpl.value = b.dataset.tpl; document.querySelectorAll('[data-tpl]').forEach(x => x.classList.toggle('on', x === b));
  $('#noteWrap').hidden = t[1] !== 'note'; $('#itemsWrap').hidden = t[1] === 'note'; if (t[2]) f.items.value = t[2].split('|').join('\n'); else if (t[1] === 'check') f.items.value = ''; if (!f.title.value || LIST_TPL.some(x => x[0] === f.title.value)) f.title.value = t[2] ? t[0] : ''; }); }
function toggleItem(id, i){ const l = byId('lists', id); if (!l) return; const items = (l.items||[]).map((x, j) => j === i ? {...x, done: !x.done} : x); api.upd('lists', id, {items});
 if (items[i].done && items.every(x => x.done)) toast(l.title + ': all done! Terima kasih.', {icon:'party'}); }
function vPlan(){ return segBar([['calendar','Calendar'],['meals','Meals'],['lists','Lists'],['groceries','Groceries|Shop'],['house','House']], ui.plan, 'data-plan') + (ui.plan === 'calendar' ? vCal() : ui.plan === 'lists' ? vLists() : ui.plan === 'groceries' ? vGroceries() : ui.plan === 'house' ? vHouse() : vMeals()); }

/* ---------- render ---------- */
const TITLES = {wishes:['Wishes','Wish list and requests'], home:['Today','Everything for the family, at a glance'], plan:['Plan','Family calendar and meals menu'],chores:['Chores','Who does what, and when'], money:['Money','Budget, commitments and savings'], groceries:['Groceries','What to buy, what is at home'], tax:['Tax','Receipts filed by LHDN relief type'], house:['House','Repairs, servicing and future plans']};
// Number on the app icon: my chores due today, finished chores waiting for my OK, and commitments due or late that I or the pot pay.
function badgeCount(){ const t = today(), id = meId(); if (!id) return 0; const k = ym(t);
 const ch = S.chores.filter(c => choreOpen(c) && (c.due||t) <= t && c.who === id).length;
 if (kidMode()) return ch;
 const bl = activeBills(k).filter(b => !(b.paid && b.paid[k]) && diff(billDue(b, k)) <= 0 && (fromPot(b) || fromMe(b))).length;
 return ch + toCheck().length + bl + INBOX.length + bellUnread(); }
function setBadge(){ try { const n = badgeCount(); if (n === setBadge.last) return; setBadge.last = n; if (!('setAppBadge' in navigator)) return; (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {}); } catch(e) {} }
function render(){ try { render0(); } catch(er) { console.error(er); toast('Something went wrong showing this page: ' + (er && er.message || er)); } }
function render0(){ if (!render.rolling) { render.rolling = true; try { bg(rollMissed); bg(purgeBin); } finally { render.rolling = false; } }
 const a = document.activeElement, keep = a && a.id && $('#main').contains(a) ? {id: a.id, v: a.value, s: a.selectionStart} : null;
 const s = settings();
 let top = kidMode() ? '<div class="toprow"><div class="hname">'+esc(s.name || 'Our home')+'</div><div style="display:flex;gap:8px"><button class="gear themeb" data-act="theme" aria-label="Theme">'+THEME_ICON[themePref()]+'</button><button class="gear" data-act="kidexit">🔒 Exit</button></div></div>' : '<div class="toprow"><button type="button" class="hname hbtn" data-act="settings" aria-label="Household settings">'+esc(s.name || 'Our home')+'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div style="display:flex;gap:8px">'+bellBtn()+'<button class="gear themeb" data-act="money-eye" aria-pressed="'+hideMoney+'" aria-label="'+(hideMoney ? 'Show amounts' : 'Hide amounts')+'" title="'+(hideMoney ? 'Show amounts' : 'Hide amounts')+'">'+(hideMoney ? EYE_OFF : EYE)+'</button><button class="gear meb" data-act="me" aria-label="Me: my money, auto-log, look, sign out">'+(me() ? av(meId()) : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>')+'</button></div></div>';
 top += kidMode() && ui.tab === 'home' ? '<h1 class="tabtitle">Hi '+esc(mName(kidId))+'!</h1><div class="sub">Your chores, points and wishes</div>' : ui.tab === 'money' && !subOf() ? moneyHeader(monthK(ui.view === 'me' && me() ? 'me' : 'home')) : '<h1 class="tabtitle">'+TITLES[subOf() || ui.tab][0]+'</h1><div class="sub">'+TITLES[subOf() || ui.tab][1]+'</div>';
 $('#top').innerHTML = top; document.body.classList.toggle('kid', kidMode());
 let body = '';
 document.body.toggleAttribute('data-gate', mode !== 'db' && mode !== 'local');
 if (mode === 'loading') body = '<div class="empty"><b>Opening your household...</b>'+(slow ? '<p class="note">This is taking long. The phone may have closed the app while the camera was open.</p><p><button class="btn" data-act="reload">Try again</button></p><p><button class="link" data-act="freshload">Still stuck? Reload fresh</button></p><p class="note">Reload fresh clears the copy saved on this phone and downloads it again. Nothing in the household is lost.</p>' : '')+'</div>';
 else if (mode === 'config') body = '<div class="card">'+empty('Almost ready', 'This copy of the app has no Firebase settings yet. Paste your Firebase web config into config.js. <a class="link" href="?demo">Try the demo</a>')+'</div>';
 else if (mode === 'signin') body = '<div class="card" style="margin-top:8px">'+empty('Welcome home', 'Sign in with your Google account to see and edit the household. Only family accounts are let in.', 'Sign in with Google', 'signin')+'</div>';
 else if (mode === 'denied') body = '<div class="card">'+empty('This account is not on the family list', esc(user && user.email)+' can\'t open this household. Sign in with your family Google account instead.', 'Use another account', 'signout')+'</div>';
 else { if (mode === 'local') body += '<div class="banner">Demo mode: changes are kept in this browser only.</div>'; if (mode === 'db' && user && !meId() && S.members.length) body += '<div class="banner"><b>Which one are you?</b> Tap your name so the app knows it is you. '+S.members.filter(m => !m.email && m.role !== 'Child').map(m => '<button class="chip" data-iam="'+esc(m.id)+'" style="margin:6px 6px 0 0">'+esc(m.name)+'</button>').join('')+'<button class="chip" data-act="addme" style="margin:6px 0 0">I am not listed, add me</button></div>';
  if (slow && !loaded && mode === 'db') body += '<div class="banner">Offline: showing what is saved on this phone. Changes will sync when you are back online.</div>';
  body += (({kidhome:vKidHome, home:vHome, chores:vChores, money:vMoney, plan:vPlan, groceries:vGroceries, tax:vTax, house:vHouse, wishes:vWishes})[ui.tab === 'home' && kidMode() ? 'kidhome' : ui.tab] || vHome)(); }
 $('#main').innerHTML = body;
 document.querySelectorAll('nav.tabs a').forEach(x => x.classList.toggle('on', x.dataset.t === ui.tab));
 const fresh = meId() ? S.chores.filter(c => c.newFor === meId()) : []; const ct = document.querySelector('nav.tabs a[data-t=chores]'); if (ct) ct.classList.toggle('dot', fresh.length > 0);
 if (fresh.length && (mode === 'db' || mode === 'local')) announce(fresh);
 if (mode === 'db' || mode === 'local') { announceNafkah(); announceNotes(); noteSeen(); const hn = document.querySelector('nav.tabs a[data-t=home]'); if (hn) hn.classList.toggle('dot', ui.tab !== 'home' && S.notes.some(noteFresh)); }
 if (mode === 'db' && loaded && !pushDone) registerPush();
 if (mode === 'db' ? loaded : mode === 'local') setBadge();
 if (keep) { const el = document.getElementById(keep.id); if (el) { el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.s, keep.s); } catch(e) {} } }
 const gh = $('#gHome'); if (gh) gh.querySelector('summary').onclick = () => { ui.gHome = !gh.open; }; // stays open while deleting several
 const ga = $('#gAdd'); if (ga) ga.onsubmit = e => { e.preventDefault(); const n = $('#gName').value.trim(); if (!n) return; ui.aisle = $('#gAisle').value; const ex = S.groceries.find(g => g.name.toLowerCase() === n.toLowerCase()); if (ex) api.upd('groceries', ex.id, {st:'need'}); else api.add('groceries', {name: n, aisle: ui.aisle, st:'need', qty:'', ex:false}); $('#gName').value = ''; $('#gName').focus(); };
}
let slow = false;

/* ---------- events ---------- */
const byId = (c, id) => S[c].find(x => x.id === id);
document.addEventListener('click', e => { const t = e.target.closest('button,[data-nopen],[data-edit-pk],[data-edit-extra],[data-edit-list],[data-edit-chore],[data-edit-reward],[data-edit-wish],[data-edit-house],[data-edit-bill],[data-edit-spend],[data-edit-g],[data-edit-tax],[data-edit-ev],a[data-money],a[data-plan],a[data-chore-seg]'); if (!t) return; const d = t.dataset;
 if (d.act) { e.preventDefault(); ({reload: () => location.reload(), freshload: async () => { try { await FB.terminate(fs); await FB.clearIndexedDbPersistence(fs); } catch(er) { console.warn(er); } location.reload(); }, bell: bellForm, tolong: () => tolongForm(), tolongbuy: () => tolongForm(null, 'buy'), payalerts: () => { closeSheet(); setTimeout(payAlertsForm, 50); }, ask: askForm, memories: memoriesForm, linktax: linkTax, shopdone: shopDone, shoplogged: () => { const bt = unloggedBuys(); markBuys(bt); toast('Marked ' + bt.length + ' item' + (bt.length === 1 ? '' : 's') + ' as already logged', {icon: 'ok'}); }, kidexit: exitKidForm, kidpin: () => { closeSheet(); setTimeout(() => pinForm(), 50); }, wish: () => wishForm(), bin: () => { closeSheet(); setTimeout(binForm, 50); }, addme: addMeForm, extra: () => extraForm(), 'money-eye': toggleMoney, note: () => noteForm(), theme: cycleTheme, settings: () => { closeSheet(); setTimeout(settingsForm, 50); }, me: meForm, chore: () => choreForm(), reward: () => rewardForm(), house: () => houseForm(), cats: catsForm, bill: () => billForm(), goal: () => goalForm(), receipt: () => receiptForm(), examples: loadExamples, copylist: copyList, signin: signIn, notify: askNotify, drivepick: () => { closeSheet(); chooseDriveFolder(); }, drivecopy: () => copyPending(true), signout: () => { closeSheet(); signOut(); }, event: () => eventForm(), fillmeals: fillMeals, newlist: () => listForm(), mealgroc: mealGroceries, dishes: dishesForm})[d.act]?.(); return; }
 if (d.give) return giveForm(d.give);
 if (d.spent) return spentForm(d.spent);
 if (d.repay) { const l = S.pocket.find(x => x.id === d.repay); if (l) repayForm(l); return; }
 if (d.editPk) { const x = S.pocket.find(y => y.id === d.editPk); if (!x) return; if (x.kind === 'spent') return spentForm(x.to, x); if (x.kind === 'repay') { const l = S.pocket.find(y => y.id === x.loan); return l ? repayForm(l, x) : null; } return giveForm(x.to, x); }
 if (d.zpaid) { const zp = {...(myMoney.zakatPaid||{})}; const was = !!zp[d.zpaid]; if (was) delete zp[d.zpaid]; else zp[d.zpaid] = {d: today(), amt: zakatCalc().amt}; saveMyMoney({zakatPaid: zp}); const st = {...(me().zakatPaid||{})}; if (was) delete st[d.zpaid]; else st[d.zpaid] = true; api.upd('members', me().id, {zakatPaid: st}); if (!was) toast('Zakat for ' + mLabel(d.zpaid) + ' paid. Keep the receipt for the LHDN rebate.', {icon:'heart'}); render(); return; }
 if (d.nafpaid) { const m = member(d.nafpaid); if (m) { const np = {...(m.nafkahPaid||{})}; const was = !!np[d.k]; if (was) delete np[d.k]; else np[d.k] = today(); api.upd('members', m.id, {nafkahPaid: np}); if (!was) toast('Nafkah for ' + mLabel(d.k) + ' paid to ' + mName(m.nafkahTo) + '. Semoga berkat.', {icon:'heart'}); } return; }
 if (d.chipdone) { const m = member(d.chipdone); if (m) { const cp = {...(m.chipPaid||{})}; const was = !!cp[d.k]; if (was) delete cp[d.k]; else cp[d.k] = today(); api.upd('members', m.id, {chipPaid: cp}); if (!was) toast('Terima kasih, ' + m.name + '! Chip-in for ' + mLabel(d.k) + ' transferred', {icon:'heart'}); } return; }
 if (d.editExtra) { const x = S.extras.find(y => y.id === d.editExtra); if (x) extraForm(x); return; }
 if (d.nheart) { const n = S.notes.find(x => x.id === d.nheart); if (n && meId()) { const h = n.hearts || []; api.upd('notes', n.id, {hearts: h.includes(meId()) ? h.filter(x => x !== meId()) : [...h, meId()]}); } return; }
 if (d.nreply) { const n = rootOf(S.notes.find(x => x.id === d.nreply)); return noteForm(n && n.from !== meId() ? n.from : (n && n.to) || '', n); }
 if (d.nopen) return noteView(byId('notes', d.nopen));
 if (d.nsave) { const n = byId('notes', d.nsave); if (n) noteSave(n, true); return; }
 if (d.ndone) { const n = S.notes.find(x => x.id === d.ndone); if (n) { const prev = strip(n); api.del('notes', n.id); toast('Note cleared', () => api.set('notes', n.id, prev)); } return; }
 if (d.themeset) { setTheme(d.themeset); document.querySelectorAll('[data-themeset]').forEach(b => b.classList.toggle('on', b.dataset.themeset === d.themeset)); return; }
 if (d.view) { ui.view = d.view; return render(); }
 if (d.scope) { ui.scope = d.scope; return render(); }
 if (d.iam) { api.upd('members', d.iam, {email: user.email.toLowerCase(), ex: false}); return toast('Hi ' + mName(d.iam) + '! The app will remember you.', {icon:'heart'}); }
 if (d.money) { ui.money = d.money; if (t.tagName !== 'A') render(); return; }
 if (d.editList) return listForm(byId('lists', d.editList));
 if (d.litem) { const [lid, li] = d.litem.split('|'); return toggleItem(lid, +li); }
 if (d.l2g) { const l = byId('lists', d.l2g); let n = 0; (l.items || []).filter(x => !x.done && x.t).forEach(x => { const ex = S.groceries.find(g => g.name.toLowerCase() === x.t.trim().toLowerCase()); if (ex) { if (ex.st === 'ok') { api.upd('groceries', ex.id, {st: 'need'}); n++; } } else { api.add('groceries', {name: x.t.trim(), aisle: 'Other', st: 'need', qty: '', ex: false}); n++; } });
  return toast(n ? n + ' item' + (n === 1 ? '' : 's') + ' added to Groceries' : 'Already on the Groceries list', {icon: 'ok', action: {label: 'View', fn: () => { ui.plan = 'groceries'; render(); }}}); }
 if (d.lreset) { const l = byId('lists', d.lreset); return api.upd('lists', l.id, {items: (l.items||[]).map(x => ({...x, done:false}))}); }
 if (d.plan) { ui.plan = d.plan; if (t.tagName !== 'A') render(); return; }
 if (d.pick !== undefined && ui.mealCtx) { setMeal(ui.mealCtx[0], ui.mealCtx[1], d.pick); closeSheet(); return; }
 if (d.meal) { const [md, mk] = d.meal.split('|'); return mealForm(md, mk); }
 if (d.editEv) return eventForm(byId('events', d.editEv));
 if (d.day) { ui.day = d.day; if (ym(d.day) !== ui.calMonth) ui.calMonth = ym(d.day); return render(); }
 if (d.cm) { ui.calMonth = addMonths(ui.calMonth, +d.cm); return render(); }
 if (d.wk) { ui.week += +d.wk; return render(); }
 if (d.balance) return balanceForm(d.balance);
 if (d.kid) return enterKid(d.kid);
 if (d.kq) { closeSheet(); return ({wish: () => wishForm(), chore: () => choreForm(), note: () => noteForm()})[d.kq](); }
 if (d.wishOk || d.wishNo || d.wishGot || d.wishReward || d.wishPocket) { const w = byId('wishes', d.wishOk || d.wishNo || d.wishGot || d.wishReward || d.wishPocket); if (!w) return; const prev = strip(w), undo = () => api.set('wishes', w.id, prev);
  if (d.wishOk) { api.upd('wishes', w.id, {status: 'ok', okBy: meId() || '', okAt: today()}); return toast('Approved ' + w.title + ' for ' + mName(w.by) + '.', {icon: 'heart', undo, action: w.kind === 'packet' ? {label: 'Put in pocket', fn: () => giveForm(w.by, {kind: 'gift', from: meId() || 'home', to: w.by, date: today(), amt: w.price || '', note: w.title})} : null}); }
  if (d.wishNo) { api.upd('wishes', w.id, {status: 'no'}); return toast('Marked not now. Tap the wish to add a reason.', {icon: 'info', undo}); }
  if (d.wishGot) { api.upd('wishes', w.id, {status: 'got', gotAt: today()}); return toast('Yay! ' + w.title + ' is done.', {icon: 'party', undo}); }
  if (d.wishPocket) return giveForm(w.by, {kind: 'gift', from: meId() || 'home', to: w.by, date: today(), amt: w.price || '', note: w.title});
  return rewardForm({title: w.title, cost: Math.max(5, Math.round((Number(w.price) || 20) / 2)), note: 'Wish from ' + mName(w.by), forWho: w.by}, id => api.upd('wishes', w.id, {status: 'reward', rewardId: id})); }
 if (d.editWish) return wishForm(byId('wishes', d.editWish));
 if (d.approve || d.reject) { const c = byId('chores', d.approve || d.reject), i = Number(d.i); if (!c) return; const e = (c.done||[])[i]; if (!e) return; const prev = strip(c); const done = [...c.done];
  if (d.approve) { done[i] = {...e, pending: false, okBy: meId() || '', okAt: today()}; api.upd('chores', c.id, {done}); return toast('Approved. ' + mName(e.by) + ' gets ' + ptsTxt(ePts(done[i], c)) + '. Well done!', {icon: 'party', undo: () => api.set('chores', c.id, prev)}); }
  done.splice(i, 1); const u = {done}; if (c.freq === 'once') u.doneAt = null; else if (e.due && (!c.due || e.due < c.due)) u.due = e.due < today() ? today() : e.due; api.upd('chores', c.id, u); return toast('Sent back to ' + mName(e.by) + '. It is on their list again.', {icon: 'info', undo: () => api.set('chores', c.id, prev)}); }
 if (d.proof) { const c = byId('chores', d.proof), e = c && (c.done||[])[Number(d.i)]; if (e && e.file) { getFileUrl(e.file).then(u => u && window.open(u, '_blank')).catch(() => toast('Could not open the photo. Go online once so it can download.')); } return; }
 if (d.restore) { const tr = S.trash.find(x => x.id === d.restore); if (!tr) return; raw.set(tr.col, tr.oid, tr.data); raw.del('trash', tr.id); toast('Restored: ' + binTitle(tr), {icon: 'ok'}); return setTimeout(binForm, 150); }
 if (d.carry) { const pk = d.pk, v = d.v, nm = mLabel(addMonths(pk, 1)).split(' ')[0];
  if (d.carry === 'fix') return carryFixForm(v, pk);
  if (d.carry === 'yes') { const a = leftNow(pk, v); const undo = setCarry(v, pk, {t: 'yes', amt: a}); return toast(rm2(a) + ' carried into ' + nm + '. Terima kasih for checking!', {icon: 'ok', undo}); }
  const undo = setCarry(v, pk, {t: 'fresh', amt: 0}); return toast(nm + ' starts fresh from zero.', {icon: 'ok', undo}); }
 if (d.gotoMonth) { closeSheet(); ui.month = d.gotoMonth; location.hash = 'money'; ui.money = 'budget'; return render(); }
 if (d.houseSeg) { ui.house = d.houseSeg; return render(); }
 if (d.editHouse) return houseForm(byId('upkeep', d.editHouse));
 if (d.houseDone) return houseDone(byId('upkeep', d.houseDone));
 if (d.houseUndo) return api.upd('upkeep', d.houseUndo, {doneAt: null});
 if (d.svcQuick) { const e = Number(d.e); api.add('upkeep', {kind: 'service', title: d.svcQuick, area: '', budget: Number(d.b), note: '', urg: '', by: '', who: '', every: e, next: addMonthsDate(today(), 0), vendor: '', log: [], addedBy: meId() || '', at: today(), ex: false}); return toast('Added ' + d.svcQuick + '. Tap it to set the real date and price.', {icon: 'ok'}); }
 if (d.choreSeg) { ui.chore = d.choreSeg; return render(); }
 if (d.doneRange) { ui.doneRange = d.doneRange; return render(); }
 if (d.undoDone) { const c = byId('chores', d.undoDone); if (!c) return; const prev = strip(c); const done = (c.done||[]).filter((_, i) => i !== Number(d.i)); const u = {done}; if (c.freq === 'once') u.doneAt = null; api.upd('chores', c.id, u); return toast('Marked not done', {undo: () => api.set('chores', c.id, prev)}); }
 if (d.editReward) return rewardForm(byId('rewards', d.editReward));
 if (d.redeem) return redeemForm(byId('rewards', d.redeem));
 if (d.redGiven) { const r = byId('redeems', d.redGiven); S.wishes.filter(w => w.rewardId && w.rewardId === r.reward && w.by === r.who && w.status === 'reward').forEach(w => api.upd('wishes', w.id, {status: 'got', gotAt: today()})); api.upd('redeems', r.id, {given: true, givenAt: today(), givenBy: meId() || ''}); return toast(r.title + ' given to ' + mName(r.who) + '. Enjoy!', {icon: 'ok', undo: () => api.upd('redeems', r.id, {given: false})}); }
 if (d.redUngive) return api.upd('redeems', d.redUngive, {given: false});
 if (d.redCancel) { const r = byId('redeems', d.redCancel); const prev = strip(r); api.del('redeems', r.id); return toast('Cancelled. ' + ptsTxt(r.cost) + ' back to ' + mName(r.who) + '.', {undo: () => api.set('redeems', r.id, prev)}); }
 if (d.done) return completeChore(byId('chores', d.done));
 if (d.undone) { const c = byId('chores', d.undone); return api.upd('chores', c.id, {doneAt: null}); }
 if (d.editChore) return choreForm(byId('chores', d.editChore));
 if (d.editBill) return billForm(byId('bills', d.editBill), d.k);
 if (d.editSpend) return spendForm(byId('spend', d.editSpend));
 if (d.editGoal) return goalForm(byId('goals', d.editGoal));
 if (d.delG) return delGrocery(byId('groceries', d.delG));
 if (d.editG) return groceryForm(byId('groceries', d.editG));
 if (d.editTax) return receiptForm(byId('tax', d.editTax));
 if (d.dep) return depositForm(byId('goals', d.dep));
 if (d.paid) { const b = byId('bills', d.paid); const p = {...(b.paid||{})}; if (p[d.k]) delete p[d.k]; else p[d.k] = today(); billToGoal(b, d.k, !!p[d.k]); billToTax(b, d.k, !!p[d.k]); const gg = b.goalId && byId('goals', b.goalId); return api.upd('bills', b.id, {paid: p}).then(() => { if (p[d.k]) toast(b.name + ' paid' + (gg ? ', ' + rm2(b.amt) + ' added to ' + gg.name : ''), (b.rcpt||{})[d.k] ? {} : {action: {label: 'Add receipt', fn: () => billForm(byId('bills', b.id), d.k)}}); }); }
 if (d.bought) return boughtForm(byId('groceries', d.bought));
 if (d.loginbox) { const x = INBOX.find(i => i.id === d.loginbox); if (x) logInbox(x); return; }
 if (d.skipinbox) { const x = INBOX.find(i => i.id === d.skipinbox); inboxDel(d.skipinbox); if (x && !fs) return; return toast('Ignored'); }
 if (d.need) return api.upd('groceries', d.need, {st:'need'});
 if (d.who) { ui.who = d.who; return render(); }
 if (d.taxcsv) { const y = d.taxcsv; return taxCsv(y, S.tax.filter(r => String(r.date).startsWith(y))); }
 if (d.year) { ui.year = +d.year; return render(); }
 if (d.mo) { const v = scopeView(), k = addMonths(monthK(v), +d.mo); ui.month = k === curK(v) ? null : k; return render(); }
 if (d.pay) { if (d.pay === 'today') return startPay(d.k, today()); if (d.pay === 'date') return payDateForm(d.k); closeSheet(); const undo = setPayStart(d.k, ''); return toast('Back to your ' + mLabel(addMonths(d.k, -1)).split(' ')[0] + ' budget.', {icon: 'ok', undo}); }
});
document.addEventListener('submit', e => { const f = e.target.closest('[data-ladd]'); if (!f) return; e.preventDefault(); const t = f.t.value.trim(); if (!t) return; const l = byId('lists', f.dataset.ladd); api.upd('lists', l.id, {items: [...(l.items||[]), {t, done:false}]}); ui.focusList = l.id; setTimeout(() => { const nf = document.querySelector('[data-ladd="'+l.id+'"] input'); if (nf) nf.focus(); }, 30); });
$('#fab').onclick = () => { if (kidMode()) { if (ui.tab === 'wishes') return wishForm(); if (ui.tab === 'chores' && ui.chore !== 'rewards') return choreForm(); return openSheet({title: 'Add', body: '<div class="menu"><button type="button" data-kq="wish">A wish</button><button type="button" data-kq="chore">A task for someone</button><button type="button" data-kq="note">A note</button></div>'}); } const f = {plan: () => ui.plan === 'calendar' ? eventForm() : ui.plan === 'lists' ? listForm() : ui.plan === 'groceries' ? $('#gName').focus() : ui.plan === 'house' ? houseForm() : dishesForm(), chores: () => ui.chore === 'rewards' ? rewardForm() : ui.chore === 'wishes' ? wishForm() : choreForm(), house: () => houseForm(), groceries: () => $('#gName').focus(), tax: () => receiptForm(), money: () => ({budget: () => spendForm(), bills: () => billForm(), savings: () => goalForm(), pockets: () => giveForm(), tax: () => receiptForm()})[ui.money]()}[ui.tab];
 if (f) return f();
 openSheet({title:'Add', body:'<div class="menu"><button type="button" data-q="chore">Chore</button><button type="button" data-q="spend">Spending</button><button type="button" data-q="bill">Commitment</button><button type="button" data-q="goal">Savings goal</button><button type="button" data-q="grocery">Grocery item</button><button type="button" data-q="receipt">Tax receipt</button><button type="button" data-q="event">Calendar event</button><button type="button" data-q="meal">Today\'s dinner</button><button type="button" data-q="list">List or note</button><button type="button" data-q="house">House repair or plan</button></div>'});
 document.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { closeSheet(); ({chore: () => choreForm(), spend: () => spendForm(), bill: () => billForm(), goal: () => goalForm(), grocery: () => { ui.plan = 'groceries'; location.hash = 'plan'; render(); setTimeout(() => $('#gName') && $('#gName').focus(), 50); }, receipt: () => receiptForm(), event: () => eventForm(), meal: () => mealForm(today(), 'd'), list: () => listForm(), house: () => houseForm()})[b.dataset.q](); }); };
function copyList(){ const need = S.groceries.filter(g => g.st !== 'ok'); const txt = 'Shopping list\n' + AISLES.map(a => need.filter(g => (g.aisle||'Other') === a).map(g => '- ' + g.name + (g.qty ? ' (' + g.qty + ')' : '')).join('\n')).filter(Boolean).join('\n'); try { navigator.clipboard.writeText(txt).then(() => toast('List copied. Paste it into WhatsApp.'), () => toast('Could not copy here.')); } catch(e) { toast('Could not copy here.'); } }
// Groceries and House live under Plan, Tax under Money, Wishes under Chores. Old links (#groceries) still work.
const SUBS = {groceries: ['plan','plan'], house: ['plan','plan'], tax: ['money','money'], wishes: ['chores','chore']};
const subOf = () => { if (kidMode()) return ''; for (const [k, [t, u]] of Object.entries(SUBS)) if (ui.tab === t && ui[u] === k) return k; return ''; };
function route(){ let h = location.hash.slice(1); if (!kidId && SUBS[h]) { ui[SUBS[h][1]] = h; h = SUBS[h][0]; try { history.replaceState(null, '', '#' + h); } catch(e) {} } ui.tab = TITLES[h] ? h : 'home'; if (kidMode() && !['home','chores','wishes'].includes(ui.tab)) ui.tab = 'home'; if (ui.tab === 'chores' && meId()) setTimeout(() => S.chores.filter(c => c.newFor === meId()).forEach(c => api.upd('chores', c.id, {newFor: ''})), 4000); window.scrollTo(0,0); render(); }
addEventListener('hashchange', route);

/* ---------- example data (marked ex:true so it can be removed) ---------- */
async function loadExamples(){ const t = today(), k = ym(t), ids = {};
 const real = S.members.filter(m => !m.ex);
 for (const [i,[n,c,r,ch]] of [['Ayah','#c4704f','Husband',4000],['Ibu','#d4849a','Wife',2500],['Aiman','#6f8fb5','Child',0],['Sara','#d9a03f','Child',0]].entries()) { if (real.length) { ids[n] = real[i % real.length].id; continue; } const id = rid(); ids[n] = id; await api.set('members', id, {name:n, color:c, role:r, chip:ch, chipDay: ch ? (n === 'Ayah' ? 25 : 1) : 0, ex:true}); if (n === 'Ibu' && ids.Ayah) await api.upd('members', ids.Ayah, {nafkah: 800, nafkahDay: 25, nafkahTo: id}); }
 for (const [ti,o,tm,w,rep,pl] of [['School sports day',3,'08:00','Sara','none','SK Taman Melati'],['Dentist check-up',6,'10:30','Ibu','none','Klinik Pergigian Senyum'],['Family dinner at Tok\'s house',(7-((pd(t).getDay()+6)%7))%7 || 7,'19:30','','weekly',''],['Futsal training',1,'17:00','Aiman','weekly','Arena Futsal'],['PIBG meeting',10,'20:30','Ayah','none','Dewan sekolah']]) await api.add('events', {title:ti, date: addDays(t,o), time:tm, who: w ? ids[w] : '', repeat:rep, place:pl, note:'', ex:true});
 for (const [o,b,l,dn] of [[0,'Nasi lemak','Sup ayam & sayur','Ikan bakar & air asam'],[1,'Roti canai & dhal','','Ayam masak merah'],[2,'','Nasi goreng kampung','Kari ayam']]) { const doc = {ex:true}; if (b) doc.b = b; if (l) doc.l = l; if (dn) doc.d = dn; if (!S.meals.find(x => x.id === addDays(t,o))) await api.set('meals', addDays(t,o), doc); }
 const ch = [['Wash the dishes after dinner','daily',0,'Aiman',1,true],['Take out the rubbish','weekly',0,'Ayah',1,false],['Fold and put away laundry','weekly',1,'Ibu',2,false],['Water the plants','daily',-1,'Sara',1,false],['Clean the bathroom','weekly',3,'Ayah',3,false],['Tidy toys before bed','daily',0,'Sara',1,false],['Pay school PIBG fee','once',4,'Ibu',0,false]];
 for (const [title,freq,o,w,pts,rot] of ch) await api.add('chores', {title, freq, due: addDays(t,o), who: ids[w], by: title === 'Clean the bathroom' ? ids.Ibu : w === 'Ibu' || w === 'Ayah' ? ids[w] : ids.Ibu, newFor: title === 'Clean the bathroom' ? ids.Ayah : '', pts, rotate: rot, done: [{d: addDays(t,-1), by: ids[w]}], ex:true});
 for (const [n, bd, an] of [['Ayah', addDays(t, 40).replace(/^\d{4}/, '1990'), addDays(t, 9).replace(/^\d{4}/, '2014')], ['Ibu', addDays(t, 3).replace(/^\d{4}/, '1992'), addDays(t, 9).replace(/^\d{4}/, '2014')], ['Aiman', '2016-03-14', ''], ['Sara', '2019-08-02', '']]) { const m = member(ids[n]); if (m && m.ex) await api.upd('members', ids[n], {bday: bd, anniv: an}); }
 for (const [title,cost,note] of [['Choose the movie on Friday',5,''],['Ice cream from the shop',8,''],['30 min extra screen time',10,'Weekends only'],['Pick the weekend outing',25,'']]) await api.add('rewards', {title, cost, note, ex:true});
 const cats = {}; for (const [i,[n,l]] of TYPICAL.entries()) { const id = rid(); cats[n] = id; await api.set('cats', id, {name:n, limit:l, order:i, ex:true}); }
 for (const [a,c,n,o] of [[286.4,'Groceries',"Lotus's weekly shop",-2],[64.5,'Eating out','Nasi kandar Sunday',-3],[120,'Petrol & tolls','RON95 full tank',-4],[48,'Kids & school','Buku latihan',-6],[312.8,'Groceries','Mydin monthly stock up',-9],[35,'Health','Panadol and vitamins',-10]]) await api.add('spend', {amt:a, cat:cats[c], note:n, date: addDays(t,o) < k+'-01' ? k+'-01' : addDays(t,o), who: ids.Ibu, ex:true});
 for (const [n,a,d,kind,ends] of [['Home loan (Maybank)',2150,5,'Loan','2049-06'],['Car loan (Myvi)',780,10,'Loan','2028-03'],['TNB electricity',190,15,'Bill',''],['Air Selangor',42,20,'Bill',''],['Unifi fibre',129,1,'Bill',''],['Family takaful',320,25,'Insurance',''],['Netflix',55,12,'Subscription','']]) await api.add('bills', {name:n, amt:a, day:d, kind, ends, who: ids.Ayah, scope: n.startsWith('Car') ? 'mine' : 'home', owner: n.startsWith('Car') ? ids.Ayah : '', priv: n.startsWith('Car'), paid: d < new Date().getDate() - 2 ? {[k]: t} : {}, ex:true});
 await api.add('bills', {name:'Phone plan (Ibu)', amt:68, day:18, kind:'Bill', ends:'', who: ids.Ibu, scope:'mine', owner: ids.Ibu, priv:false, paid:{}, ex:true});
 for (const [n,tg,sv,by,w] of [['Emergency fund',15000,6200,addMonths(k,9),'ASB'],['Raya 2027',3000,900,addMonths(k,3),'Savings account'],['Family trip to Langkawi',5000,1500,addMonths(k,8),'Tabung']]) await api.add('goals', {name:n, target:tg, saved:sv, by, where:w, scope:'home', log:[{d: addDays(t,-5), a:200, by: ids.Ibu}], ex:true});
 await api.add('goals', {name:'New laptop', target:4500, saved:1200, by: addMonths(k,6), where:'Savings account', scope:'mine', owner: ids.Ayah, priv:true, log:[], ex:true});
 for (const [n,q,a,s] of [['Beras','10kg','Rice, dry & tins','need'],['Telur','30 biji','Dairy & eggs','low'],['Susu Dutch Lady','2 x 1L','Dairy & eggs','need'],['Minyak masak','','Rice, dry & tins','low'],['Bawang merah','1kg','Produce','need'],['Ayam','1 ekor','Meat & fish','need'],['Lampin Sara','','Baby & kids','need'],['Sabun basuh','','Household','ok'],['Gula','','Rice, dry & tins','ok'],['Milo','','Drinks & snacks','ok'],['Kicap','','Rice, dry & tins','ok']]) await api.add('groceries', {name:n, qty:q, aisle:a, st:s, ex:true});
 const y = t.slice(0,4); for (const [m,a,c,d,w] of [['Popular Bookstore',230,'lifestyle','-03-14','Ayah'],['Klinik Mediviron',180,'medself','-05-02','Ibu'],['Tadika Seri Bestari (Jan-Jun)',1800,'childcare','-06-30','Ibu'],['Decathlon',260,'sports','-08-19','Ayah'],['SSPN deposit',2000,'sspn','-09-01','Ayah'],['Unifi bill (internet)',129,'lifestyle','-10-05','Ayah']]) await api.add('tax', {merchant:m, amt:a, cat:c, date: y+d, who: ids[w], ex:true});
 if (!settings().name) await api.set('settings','home', {...strip(settings()), name: 'Rumah Kita'}); if (!myMoney.income) saveMyMoney({income: 7800});
 await api.add('lists', {title:'Balik kampung packing', kind:'check', items: LIST_TPL[2][2].split('|').map((t,i) => ({t, done: i < 3})), date: addDays(t, 12), pin:true, by: ids.Ibu, at: new Date().toISOString(), ex:true});
 await api.add('pocket', {to: ids.Aiman, from: ids.Ayah, kind: 'snack', amt: 50, date: addDays(t, -3), note: 'Duit belanja sekolah', by: ids.Ayah, at: new Date().toISOString(), ex:true});
 await api.add('pocket', {to: ids.Aiman, from: ids.Aiman, kind: 'spent', amt: 12, date: addDays(t, -1), note: 'Kantin', by: ids.Ibu, at: new Date().toISOString(), ex:true});
 await api.add('pocket', {to: ids.Sara, from: 'home', kind: 'loan', amt: 120, date: addDays(t, -10), note: 'Kasut sukan', by: ids.Ibu, at: new Date().toISOString(), ex:true});
 await api.add('extras', {amt: 500, who: ids.Ayah, k, note: 'Bonus', at: new Date().toISOString(), ex:true});
 await api.add('notes', {text:'Dah masak nasi, lauk dalam peti. Panaskan je ya', from: ids.Ibu, to: ids.Ayah, at: new Date(Date.now() - 40*60000).toISOString(), color: 0, seen: [], hearts: [], ex:true});
 await api.add('notes', {text:'Jangan lupa ambil Aiman pukul 1 hari Jumaat', from: ids.Ayah, to: '', at: new Date(Date.now() - 26*3600000).toISOString(), color: 2, seen: [], hearts: [ids.Ibu], ex:true});
 await api.add('lists', {title:'Useful numbers', kind:'note', note:'Plumber Ah Seng 012-345 6789\nTNB breakdown 15454\nWi-Fi: RumahKita_5G', items:[], by: ids.Ayah, at: new Date().toISOString(), ex:true});
 toast('Example data added. Remove it any time under Household.');
}

/* ---------- sign-in ---------- */
function authMsg(e){ const c = e && e.code || ''; return c === 'auth/unauthorized-domain' ? 'Sign-in is blocked for this web address. Add it in Firebase, Authentication, Settings, Authorized domains.' : c === 'auth/network-request-failed' ? 'No internet. Connect once to sign in.' : 'Could not sign in' + (c ? ' (' + c + ')' : '') + '.'; }
async function signIn(){ const p = new FB.GoogleAuthProvider(); p.setCustomParameters({prompt: 'select_account'});
 try { await FB.signInWithPopup(auth, p); }
 catch(e) { if (['auth/popup-blocked','auth/operation-not-supported-in-this-environment','auth/cancelled-popup-request'].includes(e.code)) return FB.signInWithRedirect(auth, p); if (e.code !== 'auth/popup-closed-by-user') toast(authMsg(e)); } }
function signOut(){ if (auth) FB.signOut(auth); }

/* ---------- photos in Google Drive (from Rumah Kita) ----------
   The full photo or PDF goes to the household's Google Drive folder (the one picked under Household >
   Google Drive, shared with the family). The app keeps the small thumbnail and a readable preview
   (about 1000 px, ~80 KB) so everyone sees the photo straight away, offline too. Private "My money"
   receipts go to this person's own "Rumah (private)" folder, never shared.
   Selfies: the full-size selfie also goes to <folder>/Selfies; notes saved to Memories go to
   <folder>/Memories as a polaroid or sticky-note picture. The 640 px selfie stays on the note.
   When Drive can't be reached (offline, Google permission expired after an hour), the original waits on
   this phone (IndexedDB rumah-drive) until "Send now" or the next upload. */
const KD_API = 'https://www.googleapis.com/drive/v3/files', KD_UP = 'https://www.googleapis.com/upload/drive/v3/files';
let kdQn = 0, kdBusy = false;
const em = () => (user && user.email) || '';
const kdOn = () => !!googleClientId && !!user && !DEMO && mode === 'db' && !kidMode();
const kdCfg = () => driveCfg();
// Either grown-up may keep their photos in their own Drive instead: myMoney.kdOwn = {id, url, name, shared:[emails], sel, mem},
// a "Rumah (name)" folder in their Drive that the app shares (view only) with the rest of the family.
const kdOwn = () => (myMoney && myMoney.kdOwn && myMoney.kdOwn.id) ? myMoney.kdOwn : null;
const kdUsable = () => kdOn() && (!!kdOwn() || driveReady());
const kdFresh = () => !!gTok && Date.now() < gTokExp;
const kdAsked = () => { try { return localStorage.getItem('rumah:kdOk:' + em()) === '1'; } catch(e) { return false; } };
function kdToken(){ if (kdFresh()) return Promise.resolve(gTok); return loadGoogle().then(getToken).then(t => { try { localStorage.setItem('rumah:kdOk:' + em(), '1'); } catch(e) {} return t; }); }
async function kdReq(url, opt){ const r = await fetch(url, {...opt, headers: {Authorization: 'Bearer ' + gTok, ...((opt || {}).headers || {})}});
 if (r.status === 401) { gTok = null; throw {code: 'expired'}; } if (r.status === 404 || r.status === 403) throw {code: 'http_' + r.status}; if (!r.ok) throw {code: 'http_' + r.status}; return r; }
const kdFolder = async (name, parent) => (await (await kdReq(KD_API + '?fields=id,webViewLink&supportsAllDrives=true', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name, mimeType: 'application/vnd.google-apps.folder', ...(parent ? {parents: [parent]} : {})})})).json());
async function kdUpload(parent, blob, type, name){ const fd = new FormData();
 fd.append('metadata', new Blob([JSON.stringify({name, parents: [parent], mimeType: type})], {type: 'application/json'})); fd.append('file', blob);
 const j = await (await kdReq(KD_UP + '?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink', {method: 'POST', body: fd})).json();
 return {drive: j.id, link: safeUrl(j.webViewLink) || 'https://drive.google.com/file/d/' + j.id + '/view'}; }
async function kdParent(priv){ if (!priv) { if (kdOwn()) return kdOwn().id; if (!kdUsable()) throw {code: 'nofolder'}; return kdCfg().root; }
 if (myMoney.kdPriv) return myMoney.kdPriv; const f = await kdFolder('Rumah (private)'); saveMyMoney({kdPriv: f.id}); return f.id; }
// My own folder: the other grown-ups in the family may open the originals (view only).
async function kdShareOwn(){ const o = kdOwn(); if (!o || !kdFresh()) return;
 const want = S.members.filter(m => m.email && m.role !== 'Child').map(m => m.email.toLowerCase()).filter(e => e !== em().toLowerCase() && !(o.shared || []).includes(e)); if (!want.length) return;
 const done = []; for (const e of want) { try { await kdReq(KD_API + '/' + o.id + '/permissions?sendNotificationEmail=false&supportsAllDrives=true', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({type: 'user', role: 'reader', emailAddress: e})}); done.push(e); } catch(er) {} }
 if (done.length) saveMyMoney({kdOwn: {...kdOwn(), shared: [...(o.shared || []), ...done]}}); }
async function kdOwnOn(){ try { await kdToken(); const nm = 'Rumah (' + ((me() && me().name) || em().split('@')[0]) + ')'; const f = await kdFolder(nm);
  saveMyMoney({kdOwn: {id: f.id, url: safeUrl(f.webViewLink) || 'https://drive.google.com/drive/folders/' + f.id, name: nm, shared: []}});
  toast('Made "' + nm + '" in your own Google Drive. Your photos go there now, and your family can view them.', {icon: 'ok', ms: 7000}); setTimeout(() => { kdShareOwn(); kdFlush(); }, 400); closeSheet(); setTimeout(settingsForm, 80); }
 catch(e) { toast(kdErr(e)); } }
function kdOwnOff(){ saveMyMoney({kdOwn: null}); toast(driveCfg().root ? 'New photos go to the family folder again. Photos already in your folder stay there.' : 'Your own Drive folder is off. Photos already there stay.', {icon: 'ok', ms: 6000}); closeSheet(); setTimeout(settingsForm, 80); }
const kdErr = e => { const c = e && e.code; return c === 'nofolder' ? 'Connect Google Drive on this phone first (Household).' : c === 'http_403' || c === 'http_404' ? 'Google Drive said no. Pick the shared folder again under Household.' : driveErr(e); };

/* Originals waiting on this phone. */
const kdDb = () => new Promise((ok, no) => { const r = indexedDB.open('rumah-drive', 1); r.onupgradeneeded = () => r.result.createObjectStore('q', {keyPath: 'id'}); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function kdQ(m, fn){ const db = await kdDb(); return new Promise((ok, no) => { const t = db.transaction('q', m), req = fn(t.objectStore('q')); t.oncomplete = () => ok(req && req.result); t.onerror = () => no(t.error); }); }
const kdQAll = async () => { try { return ((await kdQ('readonly', s => s.getAll())) || []).filter(x => x.by === em()); } catch(e) { return []; } };
const kdQCount = async () => { const n = (await kdQAll()).length; if (n !== kdQn) { kdQn = n; render(); } return n; };
// Put the Drive fields on every entry that holds this file (receipts, commitments, chore photos...).
function kdPatch(fid, extra){ COLS.forEach(c => (S[c] || []).forEach(doc => Object.keys(doc).forEach(k => { const v = doc[k]; if (k === 'id' || !v || typeof v !== 'object') return; let hit = false;
 const nv = JSON.parse(JSON.stringify(v), (kk, x) => x && typeof x === 'object' && !Array.isArray(x) && x.id === fid && 'n' in x ? (hit = true, {...x, ...extra}) : x); if (hit) api.upd(c, doc.id, {[k]: nv}); }))); }
const kdDelChunks = (f, n) => { for (let i = 0; i < n; i++) guard(FB.deleteDoc(f.priv ? DP('files', f.id + '_' + i) : D('files', f.id + '_' + i))); };
async function kdFlush(){ if (kdBusy || !kdOn() || !navigator.onLine) return; const list = await kdQAll(); if (!list.length) return kdQCount();
 kdBusy = true; let n = 0;
 try { await kdToken(); kdShareOwn(); for (const x of list) { try { if (x.kind) { if (await kdNoteUp(x)) { await kdQ('readwrite', s => s.delete(x.id)); n++; } continue; }
   const up = await kdUpload(await kdParent(x.priv), x.blob, x.type, x.name);
   if (x.pdf) { kdPatch(x.id, {...up, n: 0}); kdDelChunks({id: x.id, priv: x.priv}, x.n || 0); } else kdPatch(x.id, up);
   await kdQ('readwrite', s => s.delete(x.id)); n++; } catch(e) { if (e.code === 'expired' || e.code === 'nofolder') throw e; } }
  if (n) toast(n + ' photo' + (n === 1 ? '' : 's') + ' sent to Google Drive', {icon: 'ok'}); }
 catch(e) { toast(kdErr(e)); } finally { kdBusy = false; kdQCount(); } }

/* Saving: preview in the app, original to Drive (or waiting on this phone). */
const _putFileD = putFile; putFile = async (blob, type, name, thumb, priv) => { if (!kdOn() || (!priv && !kdUsable())) return _putFileD(blob, type, name, thumb, priv);
 const pdf = type === 'application/pdf'; let up = null;
 if (kdFresh() || kdAsked()) { try { await kdToken(); up = await kdUpload(await kdParent(priv), blob, type, name); } catch(e) {} }
 if (pdf && up) return {id: rid(), type, name, n: 0, thumb, pv: 1, ...up, ...(priv ? {priv: true} : {})};
 let prev = blob; if (!pdf) { try { prev = await shrink(await loadImg(blob), 1000, .68); } catch(e) {} }
 const f = {...await _putFileD(prev, type, name, thumb, priv), pv: 1, ...(up || {})}; fileUrls.set(f.id, URL.createObjectURL(blob));
 if (!up) { try { await kdQ('readwrite', s => s.put({id: f.id, by: em(), blob, type, name, priv: !!priv, pdf, n: f.n})); } catch(e) {} kdQCount(); }
 return f; };
// Opening: the original from Drive when this phone may read it, else the preview, else the Drive link.
const _getFileUrlD = getFileUrl; getFileUrl = async f => { if (!f || !f.id) return ''; if (fileUrls.has(f.id)) return fileUrls.get(f.id);
 if (f.drive && kdOn() && kdFresh()) { try { const b = await (await kdReq(KD_API + '/' + f.drive + '?alt=media&supportsAllDrives=true')).blob(); const u = URL.createObjectURL(b); fileUrls.set(f.id, u); return u; } catch(e) {} }
 if (!f.n && f.link) return f.link; return _getFileUrlD(f); };
const _delFileD = delFile; delFile = f => { if (f && f.drive && kdFresh() && !fileRefs(f)) kdReq(KD_API + '/' + f.drive + '?supportsAllDrives=true', {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({trashed: true})}).catch(() => {});
 if (f && f.id) kdQ('readwrite', s => s.delete(f.id)).then(kdQCount, () => {}); return _delFileD(f); };
const _wireAttachD = wireAttach; wireAttach = f => { const r = _wireAttachD(f); try { const o = $('#attOpen'); if (f && f.link && o && !$('#attDrive')) o.insertAdjacentHTML('afterend', '<a id="attDrive" class="link" href="' + esc(f.link) + '" target="_blank" rel="noopener">Open original in Drive</a>'); } catch(e) {} return r; };

/* Moving photos that are already in the app. A tax receipt already copied to Drive keeps that copy. */
const kdOld = () => { const out = new Map(); COLS.forEach(c => (S[c] || []).forEach(doc => JSON.stringify(doc, (k, x) => { if (x && typeof x === 'object' && !Array.isArray(x) && x.id && x.n > 0 && !x.drive && !x.pv && x.type && !doc.ex && !out.has(x.id)) out.set(x.id, {f: x, copy: c === 'tax' && doc.drive && doc.drive.id && doc.file && doc.file.id === x.id ? doc.drive : null}); return x; }))); return [...out.values()]; };
async function kdMoveOld(){ const list = kdOld(); if (!list.length) return kdMoveNotes(); let n = 0; const t = toast('Moving ' + list.length + ' photo' + (list.length === 1 ? '' : 's') + ' to Google Drive...', {icon: 'busy', ms: 60000});
 try { await kdToken(); for (const {f, copy} of list) { try { const blob = await (await fetch(await _getFileUrlD(f))).blob();
   const up = copy ? {drive: copy.id, link: safeUrl(copy.url) || 'https://drive.google.com/file/d/' + copy.id + '/view'} : await kdUpload(await kdParent(f.priv), blob, f.type, f.name || 'photo');
   if (f.type === 'application/pdf') { kdPatch(f.id, {...up, n: 0, pv: 1}); kdDelChunks(f, f.n); }
   else { const p = await _putFileD(await shrink(await loadImg(blob), 1000, .68), f.type, f.name, f.thumb, f.priv); kdPatch(f.id, {...up, id: p.id, n: p.n, pv: 1}); kdDelChunks(f, f.n); }
   n++; } catch(e) { if (e.code === 'expired' || e.code === 'nofolder') throw e; } }
  t.update(n + ' photo' + (n === 1 ? '' : 's') + ' moved. The app now keeps only small previews.', {icon: 'ok'}); kdMoveNotes(); }
 catch(e) { t.update(kdErr(e), {icon: 'err'}); } }

/* Household sheet extras, and a Home banner while originals wait on this phone. */
function kdRow(){ if (!kdOn()) return ''; const o = kdOwn();
 const ownOpt = '<p class="note" style="margin:0 0 12px">' + (o ? '<button type="button" class="link" data-kd="ownoff">' + (driveCfg().root ? 'Use the family folder instead' : 'Stop using my own Drive') + '</button>' : (driveCfg().root ? 'Rather keep your photos in your own Google Drive? ' : 'Or keep your photos in your own Google Drive. ') + '<button type="button" class="link" data-kd="own">Use my own Drive</button>') + '</p>';
 if (!kdUsable()) return ownOpt; const old = kdOld().length + kdOldNotes().length;
 return '<div class="m" style="margin:-6px 0 10px;color:var(--muted)">' + (o ? 'Your photos go to <a href="' + esc(o.url) + '" target="_blank" rel="noopener">' + esc(o.name || 'your folder') + '</a> in your own Drive, and your family can view them. ' : '') + 'Receipts, chore and House photos, selfies and Memories go there. The app keeps small previews.' + (kdQn ? ' ' + kdQn + ' waiting on this phone.' : '') + '</div>'
  + (kdQn || old ? '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">' + (kdQn ? '<button type="button" class="btn" data-kd="flush">Send ' + kdQn + ' now</button>' : '') + (old ? '<button type="button" class="btn ghost" data-kd="move">Move ' + old + ' older photo' + (old === 1 ? '' : 's') + ' to Drive</button>' : '') + '</div>' : '') + ownOpt; }
const _vHomeD = vHome; vHome = (...a) => { const h = _vHomeD(...a); return kdOn() && kdQn && kdUsable() ? '<div class="banner">' + kdQn + ' photo' + (kdQn === 1 ? '' : 's') + ' waiting to go to Google Drive. <button class="link" data-kd="flush">Send now</button></div>' + h : h; };
document.addEventListener('click', e => { const b = e.target.closest('[data-kd]'); if (!b) return; e.preventDefault(); const v = b.dataset.kd;
 if (v === 'own') kdOwnOn(); else if (v === 'ownoff') kdOwnOff(); else if (v === 'flush') kdFlush(); else if (v === 'move') { closeSheet(); kdMoveOld(); } });
let kdBoot = false; const _renderD = render; render = (...a) => { const r = _renderD(...a); if (!kdBoot && kdOn() && loaded) { kdBoot = true; kdQCount(); } return r; };

/* Selfies and Memories. */
let kdSelfie = null;
document.addEventListener('change', e => { const i = e.target; if (i && i.matches && i.matches('#sheetForm .nsel input[type=file]') && i.files && i.files[0]) kdSelfie = i.files[0]; }, true);
const _noteFormD = noteForm; noteForm = (...a) => { kdSelfie = null; return _noteFormD(...a); };
const kdSubKey = {sel: 'sel', mem: 'mem'}, kdSubName = {sel: 'Selfies', mem: 'Memories'};
async function kdSub(kind){ const c = kdCfg(), k = kdSubKey[kind], o = kdOwn();
 if (o) { if (o[k]) return o[k]; try { const f = await kdFolder(kdSubName[kind], o.id); saveMyMoney({kdOwn: {...kdOwn(), [k]: f.id}}); return f.id; } catch(e) { if (e.code === 'expired') throw e; return o.id; } }
 if (c[k]) return c[k]; if (!kdUsable()) throw {code: 'nofolder'};
 try { const f = await kdFolder(kdSubName[kind], c.root); await api.set('settings', 'home', {...strip(settings()), drive: {...kdCfg(), [k]: f.id}}); return f.id; } catch(e) { if (e.code === 'expired') throw e; return c.root; } }
const kdNoteOf = x => (S.notes || []).find(n => x.nid ? n.id === x.nid : n.dk === x.dk);
async function kdNoteUp(x){ if (!kdNoteOf(x) && x.dk && !x.tries) { x.tries = 1; await new Promise(r => setTimeout(r, 4000)); }
 const n0 = kdNoteOf(x); if (!n0 && (x.nid || x.tries)) return true;
 let up; try { up = await kdUpload(await kdSub(x.kind), x.blob, 'image/jpeg', x.name); }
 catch(e) { if (e.code === 'expired' || e.code === 'nofolder') throw e; up = await kdUpload(kdOwn() ? kdOwn().id : kdCfg().root, x.blob, 'image/jpeg', x.name); }
 const n = kdNoteOf(x); if (n) api.upd('notes', n.id, {[x.kind === 'sel' ? 'sdrive' : 'mdrive']: up}); return true; }
async function kdNoteSend(x){ x = {id: 'note:' + x.kind + ':' + (x.nid || x.dk), by: em(), ...x};
 if (kdFresh() || kdAsked()) { try { await kdToken(); if (await kdNoteUp(x)) return; } catch(e) {} }
 try { await kdQ('readwrite', s => s.put(x)); } catch(e) {} kdQCount(); }
const kdStamp = at => { const d = at ? new Date(at) : new Date(), p = k => d.toLocaleString('en-CA', {timeZone: 'Asia/Kuala_Lumpur', ...k});
 return p({year: 'numeric', month: '2-digit', day: '2-digit'}) + ' ' + p({hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).replace(':', ''); };
const kdFile = (what, n) => (what + ' ' + kdStamp(n.at) + ' ' + (mName(n.from) || '')).replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.jpg';
const kdBlob = url => fetch(url).then(r => r.blob());
const _apiAddDN = api.add; api.add = (c, d, ...a) => {
 if (c === 'notes' && d && d.photo && kdUsable() && !d.ex) { const dk = rid(), orig = kdSelfie; kdSelfie = null; d = {...d, dk};
  const r = _apiAddDN.call(api, c, d, ...a);
  (async () => { let b = null; try { b = orig ? await shrink(await loadImg(orig), 2048, .86) : null; } catch(e) {} if (!b) b = await kdBlob(d.photo);
   kdNoteSend({kind: 'sel', dk, blob: b, name: kdFile('Selfie', d)}); })().catch(() => {});
  return r; }
 return _apiAddDN.call(api, c, d, ...a); };
function kdWrap(g, text, w){ const out = []; String(text || '').split('\n').forEach(par => { let line = ''; par.split(/\s+/).forEach(wd => { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > w && line) { out.push(line); line = wd; } else line = t; }); out.push(line); }); return out; }
async function kdCard(n){ const W = 1080, P = 64, ff = getComputedStyle(document.body).fontFamily || 'sans-serif', ph = okNotePhoto(n.photo);
 let img = null; if (ph) { try { img = await loadImg(await kdBlob(n.photo)); } catch(e) {} }
 const c = document.createElement('canvas'), g = c.getContext('2d'), tw = W - P * 2, fs = img ? 44 : 60;
 g.font = '500 ' + fs + 'px ' + ff; const lines = kdWrap(g, n.text, tw).slice(0, img ? 6 : 14);
 const top = img ? P + tw : P + 40, H = Math.max(img ? 0 : W, top + (lines.filter(Boolean).length ? 40 + lines.length * fs * 1.35 : 0) + 150);
 c.width = W; c.height = Math.round(H);
 g.fillStyle = img ? '#fffdf8' : NOTE_COL[(n.color || 0) % NOTE_COL.length]; g.fillRect(0, 0, W, c.height);
 if (img) { const k = Math.min(img.naturalWidth, img.naturalHeight); g.drawImage(img, (img.naturalWidth - k) / 2, (img.naturalHeight - k) / 3, k, k, P, P, tw, tw); }
 g.fillStyle = '#3b2a22'; g.font = '500 ' + fs + 'px ' + ff; g.textBaseline = 'top';
 let y = top + (img ? 44 : 40); lines.forEach(l => { g.fillText(l, P, y); y += fs * 1.35; });
 const when = n.at ? new Date(n.at).toLocaleDateString('en-MY', {timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', year: 'numeric'}) : '';
 const foot = [(mName(n.from) || '') + ' → ' + (n.to ? mName(n.to) : 'Everyone'), when, n.geo && n.geo.place].filter(Boolean).join(' · ');
 g.font = '400 30px ' + ff; g.fillStyle = 'rgba(59,42,34,.62)'; g.fillText(foot, P, c.height - P - 34);
 g.font = '700 30px ' + ff; g.textAlign = 'right'; g.fillStyle = 'rgba(59,42,34,.45)'; g.fillText((settings().name || 'Rumah').trim(), W - P, c.height - P - 34);
 return new Promise(ok => c.toBlob(ok, 'image/jpeg', .9)); }
const _noteSaveD = noteSave; noteSave = (n, on, ...a) => { const r = _noteSaveD(n, on, ...a);
 if (on && n && !n.mdrive && !n.ex && kdUsable()) kdCard(n).then(b => b && kdNoteSend({kind: 'mem', nid: n.id, blob: b, name: kdFile('Memory', n)})).catch(() => {});
 return r; };
const kdOldNotes = () => (S.notes || []).filter(n => !n.ex && ((okNotePhoto(n.photo) && !n.sdrive) || (n.saved && !n.mdrive && !(n.replyTo && byId('notes', n.replyTo)))));
async function kdMoveNotes(){ const list = kdOldNotes(); if (!list.length || !kdUsable()) return; let k = 0; const t = toast('Sending selfies and Memories to Google Drive...', {icon: 'busy', ms: 60000});
 try { await kdToken(); for (const n of list) { try {
   if (okNotePhoto(n.photo) && !n.sdrive) { await kdNoteUp({kind: 'sel', nid: n.id, blob: await kdBlob(n.photo), name: kdFile('Selfie', n)}); k++; }
   if (n.saved && !n.mdrive && !(n.replyTo && byId('notes', n.replyTo))) { const b = await kdCard(n); if (b) { await kdNoteUp({kind: 'mem', nid: n.id, blob: b, name: kdFile('Memory', n)}); k++; } }
  } catch(e) { if (e.code === 'expired' || e.code === 'nofolder') throw e; } }
  t.update(k + ' selfies and Memories sent to Google Drive.', {icon: 'ok'}); }
 catch(e) { t.update(kdErr(e), {icon: 'err'}); } }
const _memoriesFormD = memoriesForm; memoriesForm = (...a) => { const r = _memoriesFormD(...a); try { const c = kdCfg(); if (kdOn() && c.mem && !$('#kdMem')) $('#sheetBody').insertAdjacentHTML('beforeend', '<p class="note" id="kdMem">Also kept in Google Drive. <a class="link" target="_blank" rel="noopener" href="https://drive.google.com/drive/folders/' + esc(c.mem) + '">Open Memories folder</a></p>'); } catch(e) {} return r; };

/* ---------- phone notifications are cleared when the app opens ----------
   Akeep: opening the app should not bring a pile of notifications. Once the app is open (and each time it comes
   back to the front), every Rumah notification on this phone is cleared: what they said is under the bell. */
function clearShown(){ if (!('serviceWorker' in navigator)) return;
 navigator.serviceWorker.getRegistration().then(r => r && r.getNotifications ? r.getNotifications() : []).then(ns => ns.forEach(n => n.close())).catch(() => {});
 setBadge.last = undefined; setBadge(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && loaded) clearShown(); });
const _renderCN = render; render = (...a) => { const r = _renderCN(...a); try { if (loaded && !clearShown.done) { clearShown.done = true; clearShown(); } } catch(e) {} return r; };


/* ---------- Tax split into Household and Mine, like Money (from Rumah Kita) ----------
   Akeep: tax receipts can be the household's (both adults see them, as before) or one person's own,
   private unless they choose to let their spouse see it. Private receipts live under people/<email>/tax
   (PRIV), their photos go to that person's private Drive folder and are never copied to the shared receipts folder. "Mine" shows everything I claim:
   my own receipts plus household receipts with Claimed by = me, so the relief caps are mine alone
   (LHDN caps are per person). A spending entry kept as a tax receipt takes the spending's For. */
PRIV.push('tax'); SS.tax = []; SPv.tax = [];
let kTaxPend = null;
const ktxMine = x => isMine(x) || (isHome(x) && !!meId() && x.who === meId());
const _vTaxS = vTax; vTax = (...a) => { if (!me() || kidMode()) return _vTaxS(...a);
 const sp = spouse(), spShared = sp && S.tax.some(x => !isHome(x) && x.owner === sp.id), sc = ui.tscope || 'home';
 const chips = '<div class="chips">' + [['home', 'Household'], ['mine', 'Mine'], ...(spShared ? [[sp.id, sp.name + '\'s (shared)']] : [])].map(([v, l]) => '<button class="chip' + (sc === v ? ' on' : '') + '" data-tscope="' + esc(v) + '">' + esc(l) + '</button>').join('') + '</div>'
  + (sc === 'mine' ? '<p class="note" style="margin:-4px 0 10px">Everything you claim: your own receipts and household ones where Claimed by is you. Relief caps here are yours alone.</p>' : sc === 'home' ? '' : '<p class="note" style="margin:-4px 0 10px">Receipts ' + esc(sp.name) + ' chose to share with you.</p>');
 const all = S.tax; S.tax = all.filter(x => sc === 'home' ? isHome(x) : sc === 'mine' ? ktxMine(x) : (!isHome(x) && x.owner === sc));
 try { return chips + _vTaxS(...a); } finally { S.tax = all; } };
document.addEventListener('click', e => { const b = e.target.closest('[data-tscope]'); if (!b) return; e.preventDefault(); ui.tscope = b.dataset.tscope; render(); });
// The receipt form: "For" (Household or Just me, with "Let <spouse> see this"), like spending.
const _receiptFormS = receiptForm; receiptForm = (r, ...a) => { kTaxPend = null; const x = r || {}; const keep = ui.scopeNew; ui.scopeNew = ui.tscope === 'mine' ? 'mine' : 'home';
 const res = _receiptFormS(r, ...a); ui.scopeNew = keep;
 try { if (meId()) { const w = $('#sheetForm [name=who]');
  const box = document.createElement('div'); box.id = 'ktxScope'; box.innerHTML = scopeFields(x.id ? x : {...x, scope: ui.tscope === 'mine' ? 'mine' : 'home'});
  const pf = box.querySelector('[name=paidFrom]'); if (pf) { const l = pf.previousElementSibling; if (l && l.tagName === 'LABEL') l.remove(); pf.remove(); }
  const sel = box.querySelector('#scopeSel'); if (sel) sel.options[0].textContent = 'Household (both of us see it)';
  const sh = box.querySelector('[name=share]'); if (sh && !x.id) sh.checked = false;
  if (w) w.insertAdjacentElement('afterend', box); wireScope();
  if (!x.id && ui.tscope === 'mine' && w) w.value = meId(); } } catch(e) {}
 return res; };
document.addEventListener('submit', e => { const f = e.target; if (!f || f.id !== 'sheetForm' || !f.querySelector('#ktxScope')) return;
 const sc = f.scope ? f.scope.value : 'home'; kTaxPend = sc === 'home' ? {scope: 'home', owner: '', priv: false} : {scope: 'mine', owner: meId(), priv: !(f.share && f.share.checked)}; }, true);
// Private receipt photos stay private (people/<me>/files and my private Drive folder).
const _putFileS = putFile; putFile = (blob, type, name, thumb, priv) => _putFileS(blob, type, name, thumb, priv || !!(kTaxPend && kTaxPend.priv));
const _apiSetS = api.set, _apiUpdS = api.upd;
api.set = (c, id, d) => { if (c === 'tax' && kTaxPend) { d = {...d, ...kTaxPend}; kTaxPend = null; } return _apiSetS(c, id, d); };
api.upd = (c, id, d) => { if (c === 'tax' && kTaxPend) { const p = kTaxPend; kTaxPend = null; const x = byId('tax', id);
  if (x && !!x.priv !== !!p.priv) { const full = {...strip(x), ...d, ...p}; api.del('tax', id); return _apiSetS('tax', id, full); }
  d = {...d, ...p}; } return _apiUpdS(c, id, d); };


/* ---------- Diet ("Seriously, I need this!", from Rumah Kita) ----------
   Plan > Diet: a 5-question setup, then Today / Progress / Challenge / Makan apa?. Home card, rings on the
   Plan calendar for your own winning days, + button menu, meal-time reminders (functions dietNudge).
   Private: households/<h>/people/<my email>/me/diet holds the plan, the day log and my diet menu.
   Shared: households/<h>/dietchal/<id> holds challenges between grown-ups; each person writes only
   their own score (sc.<member id>), so weights never leave their private doc. */
let DIET = {}, DCH = [], dietL = false;
const DW = {step: 1}; // setup answers before they are saved
const DV = {sub: 'today', menu: '', tip: Math.floor(Math.random() * 50)};
const DTARGETS = {raya: ['Raya', '2027-03-10'], cny: ['CNY', '2027-02-06'], merdeka: ['Merdeka', '2027-08-31'], deepavali: ['Deepavali', '2027-10-29']};
const DDIETS = {
 nosugar: ['No sugar', 'No sweet drinks, kuih or dessert. Easiest to start.'],
 if: ['Intermittent fasting', 'Eat only inside a time window, like 12 pm to 8 pm.'],
 atkins: ['Atkins', 'Low carb: skip nasi, roti and mee, more lauk and sayur.'],
 cal: ['Calorie deficit', 'Eat anything, but keep under a daily calorie number.']};
const DFOODS = [['Nasi lemak', 590], ['Roti canai', 420], ['Roti telur', 400], ['Chapati', 100], ['Thosai', 170], ['Teh tarik', 155], ['Teh O kosong', 5], ['Kopi O kosong', 5], ['Milo ais', 200], ['Nasi campur (1 lauk 2 sayur)', 650], ['Nasi putih 1 cup', 200], ['Mee goreng mamak', 800], ['Nasi goreng', 560], ['Char kuey teow', 620], ['Nasi ayam', 650], ['Tandoori quarter', 280], ['Sup ayam', 250], ['Soto ayam', 360], ['Ikan bakar', 380], ['Satay (1 cucuk)', 45], ['Kuih (1 piece)', 150], ['Buah potong', 80], ['Telur rebus', 75], ['Kacang rebus (cawan)', 150]];
const DCHAL = [
 {id: 'raya', t: 'Raya duel', len: 'raya', d: 'Most points by Raya. Eh, Easy! days plus % of body weight lost.', prize: 'Loser belanja baju raya', pts: 200},
 {id: 'kosong', t: 'Kosong week', len: 7, d: 'No sweet drinks for 7 days. Most Eh, Easy! days wins.', prize: 'Loser masak Saturday dinner', pts: 30},
 {id: 'mamak', t: 'Mamak detox', len: 14, d: 'No roti canai, mee goreng or nasi kandar banjir. Most clean days wins.', prize: 'Winner picks the next makan luar', pts: 50},
 {id: 'drop', t: 'Biggest % drop', len: 30, d: 'Points for Eh, Easy! days and % of body weight lost. Fair for big and small.', prize: 'Winner gets breakfast in bed', pts: 100}];
const D_TIPS = {
 any: [['Encouraging', 'You’re still here. Most people quit before the teh tarik even cools. Steady!'], ['Satire', 'Breaking news: local man discovers teh O kosong, survives. More at 8.'], ['Countdown', '{n} days to {e}. Baju dah tempah? Now let’s make sure it zips.'], ['Cheeky', '“Sikit je” is how every second plate of nasi lemak starts. We see you.'],
  ['Encouraging', 'A Terciduk day is one day, not a verdict. Esok kita sambung.'], ['Satire', 'Scientists still searching for the person who ate just one kuih at an open house.'], ['Cheeky', 'Air kosong: zero calories, zero regret, zero ringgit. Triple win.'], ['Encouraging', 'Every Eh, Easy! day is a ring on your calendar. Fill the month!'],
  ['Satire', 'Economists confirm “nasi tambah” is Malaysia’s fastest growing sector.'], ['Countdown', '{n} days to {e}. Future you in that photo says terima kasih.'], ['Cheeky', 'Pasar malam is a test. You are the main character. Walk past the apam balik.'], ['Encouraging', 'Down a bit, up a bit is normal. Watch the 7-day line, not one morning.'], ["Satire", "Breaking: kenduri guest who said “I’m on a diet” found at dessert table 4 minutes later. Investigation ongoing."], ["Satire", "Study finds 9 out of 10 Malaysians start a diet “after raya”. The 10th is still deciding which raya."], ["Satire", "Kementerian confirms: walking to the car after makan does not count as cardio."], ["Satire", "Local aunty offers seconds, thirds and a tapau. Witnesses say resistance was futile."], ["Satire", "Report: “Jom minum” has never once meant air kosong in recorded history."], ["Satire", "Man claims Milo ais is “basically breakfast”. Nutritionists unavailable for comment, still crying."], ["Satire", "Weighing scale moved to the kitchen “for accuracy”. Scale has requested a transfer."], ["Cheeky", "Durian season is not a food group. Two ulas, then walk away like a hero."], ["Cheeky", "Your WhatsApp group is sharing a cendol spot. Mute it like your ex."], ["Cheeky", "Grab food at 11 pm is a plot twist nobody asked for. Close the app, boss."], ["Cheeky", "Kuih raya jar opened “just to check it’s still fresh”. It is. Close it."], ["Cheeky", "“Makan sikit je, tak baik tolak rezeki.” Rezeki can also be a smaller plate."], ["Cheeky", "Teh tarik kurang manis, kurang susu, kurang tarik. Basically teh O. Order teh O."], ["Encouraging", "Tidur cukup matters. Tired you wants roti bakar kaya. Rested you can say no."], ["Encouraging", "Drink a glass of air kosong before you makan. Half the time it was thirst, not lapar."], ["Encouraging", "Walk to the surau, the kedai or around the taman after dinner. 15 minutes, no gym fees."], ["Encouraging", "You don’t need a perfect week. You need more Eh, Easy! days than last week."], ["Encouraging", "Tambah sayur first, then decide if you still want tambah nasi. Usually you don’t."], ["Countdown", "{n} days to {e}. Small wins every day, big photo at the end."], ["Countdown", "{n} days to {e}. Each Eh, Easy! day is one less “eh, gemuk sikit” from Mak Long."]],
 if: [['Cheeky', 'Window closed. The fridge light is not a lighthouse, bro. You don’t need to visit it.'], ['Encouraging', 'Break the fast with lauk and sayur first, not kuih. Your window, your rules.'], ['Satire', 'Local woman finishes 16 hours without food, immediately asked “dah makan?” by 4 relatives.'], ["Satire", "Officials confirm the 5 pm pasar Ramadan smell is legally a form of psychological warfare."], ["Cheeky", "Black coffee in the window? Yes. Kopi susu with 3 sudu gula? That’s breakfast in disguise."], ["Encouraging", "Hungry waves pass in 20 minutes. Drink water, fold baju, check again."], ["Cheeky", "Last meal is not a farewell party. No need to invite the whole menu."], ["Encouraging", "Keep the window the same each day. Your body likes a routine, like your boss."]],
 atkins: [['Cheeky', 'Roti canai is calling your name. Let it go to voicemail.'], ['Encouraging', 'Nasi campur without nasi is still nasi campur. Tambah sayur, boss.'], ["Satire", "Man orders nasi lemak without nasi. Mak cik serves sambal, ikan bilis and a long stare."], ["Cheeky", "Satay yes. Nasi impit no. Kuah kacang? Sikit je, it hides sugar."], ["Encouraging", "Telur is cheap, fast and fills you up. Rebus a few for the week."], ["Cheeky", "Roti john is roti wearing a costume. Still roti."], ["Encouraging", "Ayam bakar, ikan bakar, sayur campur. Every warung has an Atkins plate if you ask."]],
 nosugar: [['Encouraging', 'Kurang manis isn’t the sad version of the drink. You are the sweet one already.'], ['Cheeky', 'A teh tarik is 6 teaspoons of sugar wearing a nice froth.'], ["Satire", "Bubble tea shop reports 0% sugar option ordered once in 2019. Customer still a legend."], ["Cheeky", "Sos cili, kicap manis, sos tiram: the sneaky sugar gang. Check the label."], ["Encouraging", "Taste buds reset in about two weeks. Soon teh tarik will taste like syrup. Promise."], ["Cheeky", "Air sirap bandung at the kenduri is pink sugar water. Air kosong is free and sexy."], ["Encouraging", "Craving manis? Buah first: jambu, betik, epal. If still nak, then think about it."]],
 cal: [['Cheeky', 'Mee goreng mamak: 800 kcal. Chapati with dhal: about 200. Choose your fighter.'], ['Encouraging', 'Log it even when it’s nasi lemak. Honest numbers beat perfect days.'], ["Satire", "Nasi kandar banjir officially reclassified as a beverage. Calories unchanged."], ["Cheeky", "Roti canai: about 300. Roti canai with telur and extra kuah: you don’t want to know."], ["Encouraging", "Use a smaller plate. Same nasi campur, less space for “sikit lagi”."], ["Cheeky", "Teh tarik 2 times a day is about 300 kcal. That’s a whole lunch, mostly gula."], ["Encouraging", "Log before you eat, not after. It’s easier to change a plan than a regret."]]};
const D_MENU = {
 atkins: ['Skip nasi, roti, mee. Extra sayur instead. Watch kicap manis.', [['Breakfast','Telur dadar bawang cili, teh O kosong','Telur separuh masak x2, kopi O kosong'],['Lunch','Ayam masak merah (no sugar), kangkung belacan','Economy rice tanpa nasi: 1 lauk, 2 sayur, kuah sikit'],['Dinner','Ikan bakar air asam, sambal terung','Ayam percik or tandoori, salad, no naan'],['Snack','Kacang tanah segenggam, timun with sambal','Satay 3 cucuk, kuah kacang asing']]],
 if: ['Break the fast with protein and sayur first, not kuih. The window is not a buffet licence.', [['Before window','Air kosong, kopi O or teh O kosong','Same, at any kedai'],['First meal','Half nasi, ikan goreng kunyit, sayur campur, telur','Nasi campur: half nasi, ikan, 2 sayur'],['Snack','Jambu batu, betik, tembikai, yogurt','Kacang rebus, jagung rebus'],['Last meal','Sup ayam with sayur and tauhu','Sup tulang or soto ayam, no extra nasi impit']]],
 nosugar: ['A teh tarik can hide 6 teaspoons of sugar. Kosong or air suam wins.', [['Breakfast','Oats with pisang (no sugar), telur rebus','Roti telur or chapati with dhal, teh O kosong'],['Lunch','Nasi, ikan asam pedas (no sugar), sayur','Nasi kerabu with ikan, no sambal manis'],['Dinner','Ayam bakar with kicap cair, salad','Ikan bakar air asam, nasi putih'],['Snack','Buah segar, kacang','Buah potong at pasar malam']]],
 cal: ['Mee goreng mamak alone can be 700 to 900 kcal.', [['Breakfast','2 wholemeal bread, 2 telur (about 300)','2 chapati with dhal, teh O kosong (about 250)'],['Lunch','1 cup nasi, ayam panggang, sayur (about 500)','Nasi campur: 1 scoop, 1 lauk, 2 sayur, no banjir'],['Dinner','Sup ayam tauhu sayur, half cup nasi (about 450)','Tandoori quarter with acar (about 300)'],['Snack','Buah, yogurt (about 150)','Jagung rebus']]]};
const DCHECK = {atkins: ['No nasi, roti or mee', 'No sweet drinks', 'Sayur with every meal'], nosugar: ['No sweet drinks (kosong only)', 'No kuih or dessert', 'No sos manis / kicap manis']};
const DSLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Any time'];
const DACT = [[1.2, 'Mostly sitting', 'Office work, little walking'], [1.375, 'Light', 'Walk or exercise 1 to 3 days a week'], [1.55, 'Moderate', 'Exercise 3 to 5 days a week'], [1.725, 'Very active', 'Hard exercise or physical job most days']];
const RM_WEEK = 7700; // kcal in about 1 kg of body fat

/* ---------- storage ---------- */
const dietDoc = () => FB.doc(fs, 'households', HOUSEHOLD, 'people', myKey(), 'me', 'diet');
function dietSave(){ DIET = JSON.parse(JSON.stringify(DIET)); if (fs && mode === 'db') return guard(FB.setDoc(dietDoc(), DIET)); try { localStorage.setItem('rumah-demo:diet', JSON.stringify(DIET)); } catch(e) {} render(); }
function chalPut(id, doc){ if (fs && mode === 'db') return guard(FB.setDoc(FB.doc(fs, 'households', HOUSEHOLD, 'dietchal', id), doc)); const i = DCH.findIndex(c => c.id === id); if (i >= 0) DCH[i] = {id, ...doc}; else DCH.push({id, ...doc}); dchLocal(); }
function chalPatch(id, patch){ if (fs && mode === 'db') return guard(FB.updateDoc(FB.doc(fs, 'households', HOUSEHOLD, 'dietchal', id), patch));
 const c = DCH.find(x => x.id === id); if (!c) return; Object.entries(patch).forEach(([k, v]) => { const p = k.split('.'); let o = c; while (p.length > 1) { const q = p.shift(); o = o[q] = o[q] || {}; } o[p[0]] = v; }); dchLocal(); }
function chalDel(id){ if (fs && mode === 'db') return guard(FB.deleteDoc(FB.doc(fs, 'households', HOUSEHOLD, 'dietchal', id))); DCH = DCH.filter(c => c.id !== id); dchLocal(); }
function dchLocal(){ try { localStorage.setItem('rumah-demo:dietchal', JSON.stringify(DCH)); } catch(e) {} render(); }
LISTENERS.push(unsubs => { DIET = {}; DCH = [];
  unsubs.push(FB.onSnapshot(dietDoc(), s => { DIET = s.data() || {}; render(); }, e => console.warn('diet', e.code)));
  unsubs.push(FB.onSnapshot(FB.collection(fs, 'households', HOUSEHOLD, 'dietchal'), s => { DCH = s.docs.map(d => ({id: d.id, ...d.data()})); render(); }, e => console.warn('dietchal', e.code))); });
if (DEMO) try { DIET = JSON.parse(localStorage.getItem('rumah-demo:diet') || '{}'); DCH = JSON.parse(localStorage.getItem('rumah-demo:dietchal') || '[]'); } catch(e) {}

/* ---------- helpers ---------- */
const dOn = () => !!DIET.diet;
const dLog = d => (DIET.log || {})[d] || {};
const dSetLog = (d, patch) => { DIET.log = DIET.log || {}; DIET.log[d] = {...dLog(d), ...patch}; Object.keys(DIET.log[d]).forEach(k => DIET.log[d][k] === null && delete DIET.log[d][k]); };
const dWeights = () => Object.keys(DIET.log || {}).sort().filter(d => DIET.log[d].kg).map(d => [d, DIET.log[d].kg]);
const dKg0 = () => Number(DIET.kg0) || 0, dGoal = () => Number(DIET.goal) || 0;
const dNow = () => { const w = dWeights(); return w.length ? w[w.length - 1][1] : dKg0(); };
const dEnd = () => DIET.target === 'own' ? (DIET.own || addDays(today(), 60)) : (DTARGETS[DIET.target] || DTARGETS.raya)[1];
const dEndName = () => DIET.target === 'own' ? 'your date' : (DTARGETS[DIET.target] || DTARGETS.raya)[0];
const dDays = () => Math.max(0, diff(dEnd()));
const dRes = d => dLog(d).r;
const dDaysIn = () => Object.keys(DIET.log || {}).filter(d => DIET.log[d].r && d >= (DIET.start || '')).length;
const dWon = () => Object.values(DIET.log || {}).filter(x => x.r === 'w').length;
const dStreak = () => { let n = 0, d = dRes(today()) ? today() : addDays(today(), -1); while (dRes(d) === 'w') { n++; d = addDays(d, -1); } return n; };
const dBest = () => { let best = 0, n = 0, d = DIET.start || today(); while (d <= today()) { n = dRes(d) === 'w' ? n + 1 : 0; best = Math.max(best, n); d = addDays(d, 1); } return best; };
const dFood = () => dLog(today()).food || [];
const dKcal = () => dFood().reduce((a, f) => a + (Number(f.k) || 0), 0);
const dTips = () => [...(D_TIPS[DIET.diet] || []), ...D_TIPS.any].filter(t => DIET.sat !== false || t[0] !== 'Satire');
const dTipTxt = t => t[1].replace('{n}', dDays()).replace('{e}', dEndName());
const dKL = () => new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hour12: false}).format(new Date()).replace(/^24/, '00');
const dTime = s => { if (!s) return ''; const [h, m] = s.split(':').map(Number); return ((h + 11) % 12 + 1) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? ' am' : ' pm'); };
const dWinEnd = (o = DIET) => { const [h, m] = (o.ifstart || '12:00').split(':').map(Number), eat = 24 - parseInt(o.ifwin || '16'); return String((h + eat) % 24).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };
const dSub = (o = DIET) => o.diet === 'if' ? (o.ifwin || '16:8') + ' · eat ' + dTime(o.ifstart || '12:00') + ' to ' + dTime(dWinEnd(o)) : o.diet === 'cal' ? Number(o.kcal || 0).toLocaleString('en-MY') + ' kcal a day' : o.diet === 'atkins' ? (o.mode === 'strict' ? 'Strict, about 20 g carbs' : 'Easy, about 50 g carbs') : (o.mode === 'strict' ? 'Strict, no added sugar' : 'Easy, kurang manis allowed');
const dAdults = () => S.members.filter(m => ADULT(m) && m.id !== meId());
const dWho = id => (member(id) || {}).name || 'them';
const dRow = (l, v) => '<div class="row" style="justify-content:space-between;gap:10px;padding:6px 0"><span>'+l+'</span><b style="white-space:nowrap">'+v+'</b></div>';
const dTile = (v, l, bg, fg) => '<div class="stat dtile" style="background:'+bg+'"><div class="v" style="color:'+(fg||'inherit')+'">'+v+'</div><div class="l">'+l+'</div></div>';
const dRing = r => r === 'w' ? 'dw' : r === 'h' ? 'dh' : '';
const dOpt = (k, v, title, sub) => '<button type="button" class="dopt'+(DW[k] === v ? ' on' : '')+'" data-dset="'+k+':'+v+'"><b>'+esc(title)+'</b>'+(sub ? '<span>'+esc(sub)+'</span>' : '')+'</button>';
const dChip = (k, v, l) => '<button type="button" class="chip'+(String(DW[k]) === String(v) ? ' on' : '')+'" data-dset="'+k+':'+v+'">'+esc(l)+'</button>';
const dCheckBtns = () => '<div class="dres"><button type="button" class="btn dw" data-dact="w">Eh, Easy!</button><button type="button" class="btn ghost" data-dact="h">Hampir</button><button type="button" class="btn ghost dk" data-dact="k">Terciduk</button></div>';
const dPicked = r => '<div class="banner" style="margin:0;display:flex;justify-content:space-between;gap:8px;background:'+({w:'var(--sageSoft)',h:'var(--mangoSoft)',k:'var(--chiliSoft)'})[r]+'"><span>'+({w:'Eh, Easy! '+dStreak()+'-day streak. Green ring on your calendar.',h:'Hampir. Dashed ring on your calendar.',k:'Terciduk today. One day is not a verdict. Your total stays.'})[r]+'</span><button type="button" class="link" data-dact="undo">Undo</button></div>';

/* ---------- calorie deficit: maintenance calculator (Mifflin-St Jeor) ---------- */
const dBMR = (o = DW) => { const kg = parseFloat(o.kg0), cm = parseFloat(o.cm), age = parseFloat(o.age); if (!(kg > 30 && cm > 120 && age >= 18 && age < 100)) return 0; return Math.round(10 * kg + 6.25 * cm - 5 * age + (o.sex === 'f' ? -161 : 5)); };
const dMaint = (o = DW) => Math.round(dBMR(o) * (Number(o.act) || 1.375) / 10) * 10;
const dFloor = (o = DIET) => o.sex === 'f' ? 1200 : 1500;
function dKcalWarn(o = DW){ const t = Number(o.kcal) || 0, m = dMaint(o), b = dBMR(o), w = [];
 if (t < dFloor(o)) w.push('Under '+dFloor(o).toLocaleString('en-MY')+' kcal a day is too low for most '+(o.sex === 'f' ? 'women' : 'men')+' without a doctor watching. You may miss nutrients, lose muscle and feel weak.');
 if (b && t < b) w.push('It is below what your body burns just resting ('+b.toLocaleString('en-MY')+' kcal).');
 if (m && m - t > 1000) w.push('It cuts over 1,000 kcal a day, more than 1 kg a week. Fast loss is hard to keep.');
 return w; }
const dKcalOpts = () => { const m = dMaint(); return [[250, 'Gentle'], [500, 'Steady'], [750, 'Faster']].map(([d, l]) => [Math.max(800, Math.round((m - d) / 10) * 10), l]); };
function dCalcOut(){ const m = dMaint();
 if (!m) return '<p class="note">Fill in your weight above, plus height and age, to get your number. You must be 18 or older.</p>';
 const opts = dKcalOpts(); if (!DW.kcalOwn && !opts.some(o => o[0] === Number(DW.kcal))) DW.kcal = opts[1][0];
 return '<div class="dburn"><div class="m">You burn about</div><div class="big">'+m.toLocaleString('en-MY')+' kcal <span>a day</span></div><div class="m" style="font-size:12px">Resting: '+dBMR().toLocaleString('en-MY')+' kcal · eat this much and your weight stays the same</div></div>'
  + '<span class="dlbl">Your daily target</span><div class="chips" style="flex-wrap:wrap">' + opts.map(([k, l]) => '<button type="button" class="chip'+(Number(DW.kcal) === k && !DW.kcalOwn ? ' on' : '')+'" data-dkcal="'+k+'">'+l+' · '+k.toLocaleString('en-MY')+'</button>').join('') + '</div>'
  + '<p class="note" style="margin:2px 0 0">Gentle about 0.25 kg a week, Steady about 0.5 kg, Faster about 0.75 kg.</p>'; }
function dCalcWarn(){ const m = dMaint(); if (!m) return ''; const w = dKcalWarn();
 return w.length ? '<div class="banner" style="margin:10px 0 0;background:var(--chiliSoft)"><b>Too low, please be careful.</b> '+w.map(esc).join(' ')+' Try at least '+Math.max(dFloor(DW), dBMR()).toLocaleString('en-MY')+' kcal.</div>'
  : '<div class="banner" style="margin:10px 0 0;background:var(--sageSoft)">'+Number(DW.kcal).toLocaleString('en-MY')+' kcal a day looks safe. About '+Math.max(0, (m - DW.kcal) * 7 / RM_WEEK).toFixed(2)+' kg a week.</div>'; }
function dCalc(){
 return '<span class="dlbl">Your maintenance calories</span><p class="note" style="margin:0 0 6px">A quick estimate of what you burn in a day, so we can set a safe target.</p>'
  + '<div class="chips">' + dChip('sex', 'm', 'Lelaki') + dChip('sex', 'f', 'Perempuan') + '</div>'
  + '<div class="dgrid2"><label><span class="dlbl" style="margin-top:0">Height (cm)</span><input id="dCm" data-dw="cm" inputmode="numeric" placeholder="170" value="'+esc(DW.cm || '')+'"></label><label><span class="dlbl" style="margin-top:0">Age</span><input id="dAge" data-dw="age" inputmode="numeric" placeholder="35" value="'+esc(DW.age || '')+'"></label></div>'
  + '<span class="dlbl">How active are you?</span><select id="dAct" data-dw="act">' + DACT.map(([v, l, d]) => opt(v, l + ' · ' + d, DW.act || 1.375)).join('') + '</select>'
  + '<div id="dCalcOut">' + dCalcOut() + '</div>'
  + '<label class="dlbl" for="dKcalIn">Or type your own (kcal)</label><input id="dKcalIn" data-dw="kcalIn" inputmode="numeric" value="'+(DW.kcalOwn ? esc(DW.kcal) : '')+'" placeholder="'+esc(DW.kcal || '')+'">'
  + '<div id="dCalcWarn">' + dCalcWarn() + '</div>'
  + '<p class="note" style="font-size:12px;margin-top:10px">Estimate only (Mifflin-St Jeor formula), not medical advice. Real needs differ by body and health. Not for under 18s, pregnancy or breastfeeding, or if you have diabetes, kidney or heart problems or an eating disorder: please see a doctor or dietitian first.</p>';
}
// Typing only updates the numbers around the box, never the box itself, so the cursor and keyboard stay put.
document.addEventListener('input', e => { const t = e.target.closest && e.target.closest('[data-dw]'); if (!t) return; const k = t.dataset.dw, v = t.value;
 if (k === 'kcalIn') { const n = parseInt(v); DW.kcalOwn = n > 0; if (n > 0) DW.kcal = n; } else DW[k] = k === 'act' ? Number(v) : v;
 if (DW.diet === 'cal' && DW.step === 2) { const o = $('#dCalcOut'), w = $('#dCalcWarn'); if (o && k !== 'kcalIn') o.innerHTML = dCalcOut(); if (w) w.innerHTML = dCalcWarn();
  document.querySelectorAll('[data-dkcal]').forEach(b => b.classList.toggle('on', !DW.kcalOwn && +b.dataset.dkcal === Number(DW.kcal))); }
 const nb = document.querySelector('[data-dact=next]'); if (nb) { const ok = dStepOk(); nb.disabled = !ok; nb.style.opacity = ok ? '' : '.5'; }
 const l = $('#dLose'); if (l) l.textContent = dLoseTxt(); });
document.addEventListener('change', e => { if (e.target.matches && e.target.matches('select[data-dw]')) e.target.dispatchEvent(new Event('input', {bubbles: true})); });

/* ---------- setup: one question per screen ---------- */
const dLoseTxt = () => { const l = (parseFloat(DW.kg0) || 0) - (parseFloat(DW.goal) || 0); return l > 0 ? 'That\'s ' + l.toFixed(1) + ' kg to lose.' : ''; };
function dStepOk(){ const s = DW.step;
 if (s === 1) return !!DW.diet;
 if (s === 2) return parseFloat(DW.kg0) > 30 && parseFloat(DW.goal) > 30 && (DW.diet !== 'cal' || (dMaint() > 0 && Number(DW.kcal) >= 800));
 if (s === 3) return DW.target !== 'own' || (DW.own && DW.own > today());
 if (s === 5) return !!DW.wantChal;
 return true; }
function dWizStart(edit){ Object.keys(DW).forEach(k => delete DW[k]);
 Object.assign(DW, {step: 1, ifwin: '16:8', ifstart: '12:00', mode: 'easy', target: 'raya', own: '', times: ['08:00', '13:00', '20:00'], sat: true, inches: false, sex: 'm', act: 1.375, kcal: 0, kcalOwn: false, wantChal: null},
  edit ? {diet: DIET.diet, ifwin: DIET.ifwin || '16:8', ifstart: DIET.ifstart || '12:00', mode: DIET.mode || 'easy', kg0: String(dNow() || ''), goal: String(DIET.goal || ''), inches: !!DIET.inches, target: DIET.target || 'raya', own: DIET.own || '', times: [...(DIET.times || ['08:00', '13:00', '20:00'])], sat: DIET.sat !== false, sex: DIET.sex || 'm', age: DIET.age || '', cm: DIET.cm || '', act: DIET.act || 1.375, kcal: DIET.kcal || 0, kcalOwn: !!DIET.kcalOwn, wantChal: 'none', edit: true} : {}); }
function dWizard(){
 if (!DW.diet && DW.step === 1 && DW.ifwin === undefined) dWizStart();
 const s = DW.step, N = DW.edit ? 4 : 5; let q = '', body = '';
 if (s === 1) { q = 'Which diet are you doing?'; body = Object.entries(DDIETS).map(([k, [n, d]]) => dOpt('diet', k, n, d)).join('')
   + (DW.diet === 'if' ? '<span class="dlbl">Window</span><div class="chips">' + ['16:8','14:10','18:6'].map(w => dChip('ifwin', w, w)).join('') + '</div><span class="dlbl">First meal from</span><div class="chips">' + ['10:00','12:00','13:00'].map(w => dChip('ifstart', w, dTime(w))).join('') + '</div><p class="note">You eat '+dTime(DW.ifstart)+' to '+dTime(dWinEnd(DW))+'.</p>' : '')
   + (DW.diet === 'atkins' || DW.diet === 'nosugar' ? '<span class="dlbl">How strict?</span><div class="chips">' + dChip('mode', 'easy', 'Easy') + dChip('mode', 'strict', 'Strict') + '</div><p class="note">'+esc(dSub(DW))+'</p>' : ''); }
 if (s === 2) { q = 'What\'s your goal?';
   body = '<div class="dgrid2"><label><span class="dlbl">Weight now (kg)</span><input id="dKg" data-dw="kg0" inputmode="decimal" placeholder="84.0" value="'+esc(DW.kg0 || '')+'"></label><label><span class="dlbl">Goal (kg)</span><input id="dGoal" data-dw="goal" inputmode="decimal" placeholder="76.0" value="'+esc(DW.goal || '')+'"></label></div><p class="note" id="dLose">'+dLoseTxt()+'</p>'
   + (DW.diet === 'cal' ? dCalc() : '')
   + '<span class="dlbl">Track inches too?</span><div class="chips">' + dChip('inches', true, 'Yes, every 2 weeks') + dChip('inches', false, 'Just weight') + '</div>'
   + (DW.inches && !DW.edit ? '<div class="dgrid2">' + ['Waist','Hip','Arm','Thigh'].map(n => '<label><span class="dlbl">'+n+' (inch)</span><input id="dIn'+n+'" data-dw="in'+n+'" inputmode="decimal" value="'+esc(DW['in' + n] || '')+'"></label>').join('') + '</div>' : ''); }
 if (s === 3) { q = 'Until when?'; const end = DW.target === 'own' ? DW.own : (DTARGETS[DW.target] || DTARGETS.raya)[1], days = end ? diff(end) : 0, per = days > 0 ? ((parseFloat(DW.kg0) || 0) - (parseFloat(DW.goal) || 0)) / (days / 7) : 0;
   body = '<p class="note" style="margin-top:0">Pick a date to count down to. Tips will talk about it.</p><div class="chips" style="flex-wrap:wrap">' + Object.entries(DTARGETS).filter(([, [, d]]) => d > addDays(today(), 7)).map(([k, [n, d]]) => dChip('target', k, n + ' · ' + pd(d).toLocaleDateString('en-MY', {day: 'numeric', month: 'short'}))).join('') + dChip('target', 'own', 'Pick a date') + '</div>'
   + (DW.target === 'own' ? '<input type="date" id="dOwn" data-dw="own" value="'+esc(DW.own || '')+'" min="'+addDays(today(), 7)+'">' : '')
   + (days > 0 ? '<div class="banner" style="margin:12px 0 0;background:'+(per > 1 ? 'var(--chiliSoft)' : 'var(--sageSoft)')+'"><b>'+days+' days.</b> That\'s about '+Math.max(0, per).toFixed(1)+' kg a week. '+(per > 1 ? 'A bit fast. Under 1 kg a week is safer, so pick a later date or a smaller goal.' : 'Realistic. Boleh!')+'</div>' : ''); }
 if (s === 4) { q = 'Reminders and tips';
   body = (DW.diet === 'if' ? '<p class="note" style="margin-top:0">We\'ll remind you when your window opens ('+dTime(DW.ifstart)+'), 1 hour before it closes, and when it closes ('+dTime(dWinEnd(DW))+').</p>'
     : '<span class="dlbl" style="margin-top:0">Your meal times</span><div class="dgrid3">' + ['Breakfast','Lunch','Dinner'].map((n, i) => '<label><span class="m" style="font-size:12px;color:var(--muted)">'+n+'</span><input type="time" id="dT'+i+'" data-dwt="'+i+'" value="'+esc(DW.times[i])+'"></label>').join('') + '</div><p class="note">A reminder comes 10 minutes before each, with your tip and target.</p>')
   + '<p class="note">Plus a 9:30 pm check-in if you haven\'t logged. Turn on notifications in Me if you haven\'t.</p><span class="dlbl">Tip style</span>' + dOpt('sat', true, 'Cheeky, with some satire', 'Like a kawan who roasts you but means well') + dOpt('sat', false, 'Gentle only', 'Encouraging, no roasting'); }
 if (s === 5) { q = 'Challenge someone?';
   body = '<p class="note" style="margin-top:0">More fun with a rival. Scores stay hidden until the reveal. You can also do this later.</p>' + (dAdults().length ? DCHAL.map(c => dOpt('wantChal', c.id, c.t + ' · ' + dLen(c.len), c.d)).join('') : '<p class="note">Add another grown-up to your home first.</p>') + dOpt('wantChal', 'none', 'Not now', 'Just me for now'); }
 const ok = dStepOk();
 return '<div class="card dwiz"><div class="dstep">' + Array.from({length: N}, (_, i) => '<i class="'+(i < s ? 'on' : '')+'"></i>').join('') + '</div><div class="m" style="color:var(--muted);font-size:12px">Step '+s+' of '+N+(s === 1 && !DW.edit ? ' · takes a minute' : '')+'</div><h2 class="dq">'+q+'</h2>' + body
  + '<div style="display:flex;gap:8px;margin-top:16px">' + (s > 1 ? '<button type="button" class="btn ghost" data-dact="back">Back</button>' : DW.edit ? '<button type="button" class="btn ghost" data-dact="cancelwiz">Cancel</button>' : '') + '<button type="button" class="btn" style="flex:1'+(ok ? '' : ';opacity:.5')+'" data-dact="next"'+(ok ? '' : ' disabled')+'>'+(s === N ? (DW.edit ? 'Save' : 'Jom start') : 'Next')+'</button></div></div>'
  + (s === 1 ? '<p class="note" style="padding:0 6px">Pregnant, breastfeeding, or on diabetes or blood pressure medicine? Check with your doctor first. Your weight stays private to you.</p>' : '');
}
document.addEventListener('input', e => { const t = e.target.closest && e.target.closest('[data-dwt]'); if (t) DW.times[+t.dataset.dwt] = t.value; });
const dLen = l => l === 'raya' ? 'Until Raya' : l + ' days';
function dFinish(){ const t = today(), first = !DIET.diet;
 const keep = ['diet','ifwin','ifstart','mode','target','own','times','sat','inches','sex','age','cm','act','kcal','kcalOwn']; keep.forEach(k => DIET[k] = DW[k]);
 if (DW.diet !== 'if') { delete DIET.ifwin; delete DIET.ifstart; } if (DW.diet !== 'cal') { delete DIET.kcal; delete DIET.kcalOwn; }
 DIET.goal = Number(DW.goal); if (first || !DIET.kg0) { DIET.kg0 = Number(DW.kg0); DIET.start = t; } DIET.rem = DIET.rem !== false;
 if (Number(DW.kg0) && (first || Number(DW.kg0) !== dNow())) dSetLog(t, {kg: Number(DW.kg0)});
 if (first && DW.inches) { const inch = {}; ['Waist','Hip','Arm','Thigh'].forEach(n => { const v = parseFloat(DW['in' + n]); if (v) inch[n] = v; }); if (Object.keys(inch).length) dSetLog(t, {inch}); }
 DIET.dmenu = DIET.dmenu || []; DV.sub = 'today';
 const c = DCHAL.find(x => x.id === DW.wantChal); dWizStart(); dietSave(); render();
 if (c && first) setTimeout(() => dChalForm(c), 300);
 toast(first ? 'All set! '+dDays()+' days to '+dEndName()+'. Jom!' : 'Diet updated', {icon: 'ok'}); }

/* ---------- challenges ---------- */
const dMyChal = () => DCH.filter(c => (c.from === meId() || c.to === meId()) && c.st !== 'declined' && !(c.st === 'done' && c.end < addDays(today(), -14)));
const dRivalOf = c => c.from === meId() ? c.to : c.from;
const dChalEnd = c => c.end || addDays(c.start, 6);
const dRevealed = (d) => d < today() || (d === today() && dKL() >= '21:00');
function dScore(from, to){ // my points between two dates: Eh, Easy! 1, Hampir 0.5, 2 per 1% of body weight lost
 let m = 0, h = 0; for (let d = from; d <= to && d <= today(); d = addDays(d, 1)) { const r = dRes(d); if (r === 'w') m++; if (r === 'h') h++; }
 const w = dWeights(), before = [...w].reverse().find(([d]) => d < from) || w.find(([d]) => d >= from && d <= to), after = [...w].reverse().find(([d]) => d <= to);
 const pct = before && after && before[1] ? Math.max(0, (before[1] - after[1]) / before[1] * 100) : 0;
 return {m, h, pct: Math.round(pct * 10) / 10, p: Math.round((m + h * 0.5 + pct * 2) * 10) / 10}; }
const dWeeks = c => { const out = [], end = dChalEnd(c); for (let s = c.start; s <= end; s = addDays(s, 7)) out.push([s, addDays(s, 6) < end ? addDays(s, 6) : end]); return out; };
function dSyncScores(){ if (!dOn()) return; const me = meId(); if (!me) return;
 dMyChal().filter(c => c.st === 'on' && c.start <= today()).forEach(c => { const sc = {}; dWeeks(c).filter(([s]) => s <= today()).forEach(([s, e]) => sc[s] = dScore(s, e)); sc.all = dScore(c.start, dChalEnd(c)); sc.upd = today() > dChalEnd(c) ? addDays(dChalEnd(c), 1) : today();
  if (JSON.stringify(sc) !== JSON.stringify((c.sc || {})[me])) chalPatch(c.id, {['sc.' + me]: sc}); });
 // Final reveal: the winner's points go into Rewards once (a done chore, so it shows in Done too).
 // Wait until both phones have sent their final score (or 3 days, if one never opens the app).
 dMyChal().filter(c => c.st === 'on' && dRevealed(dChalEnd(c)) && (['from', 'to'].every(k => (((c.sc || {})[c[k]] || {}).upd || '') >= dChalEnd(c)) || today() > addDays(dChalEnd(c), 3))).forEach(c => { const a = ((c.sc || {})[c.from] || {}).all || {p: 0}, b = ((c.sc || {})[c.to] || {}).all || {p: 0}; const win = a.p > b.p ? c.from : b.p > a.p ? c.to : '';
  chalPatch(c.id, {st: 'done', win}); if (win && c.pts) api.set('chores', 'dietwin_' + c.id, {title: 'Won ' + (c.t || 'diet challenge'), freq: 'once', who: win, by: c.from, pts: Number(c.pts) || 0, due: today(), doneAt: today(), done: [{d: today(), by: win, p: Number(c.pts) || 0}], diet: true}); }); }
function dChalForm(c){
 const adults = dAdults(); if (!adults.length) return toast('Add another grown-up under Household first', {icon: 'info'});
 openSheet({title: c ? c.t : 'Make my own challenge', submit: 'Send invite', body:
  (c ? '<p class="note" style="margin-top:0">'+esc(c.d)+'</p>' : field('Name', inp('t', '', 'placeholder="Teh tarik ban" maxlength="40"')) + field('Rule', inp('d', '', 'placeholder="No teh tarik, most clean days wins" maxlength="120"')))
  + field('Challenge who?', '<select name="who">'+adults.map(m => opt(m.id, m.name)).join('')+'</select>')
  + '<div class="two"><div>' + field('How long', '<select name="len">'+[7, 14, 30, 60, 'raya'].filter(l => l !== 'raya' || DTARGETS.raya[1] > addDays(today(), 7)).map(l => opt(l, dLen(l), c ? c.len : 14)).join('')+'</select>') + '</div><div>' + field('Reveal', '<select name="rev">'+opt('weekly','Sundays 9 pm')+opt('end','At the end')+'</select>') + '</div></div>'
  + field('Prize', inp('prize', c ? c.prize : '', 'placeholder="Loser masak dinner" maxlength="60"')) + field('Reward points for the winner', inp('pts', c ? c.pts : 50, 'inputmode="numeric"'))
  + '<p class="note">Starts tomorrow. Both of you need a diet set up in the app. Weights stay private: only Eh, Easy! days and % lost count.</p>',
  onSubmit: f => { const len = f.len.value, start = addDays(today(), 1), end = len === 'raya' ? DTARGETS.raya[1] : addDays(start, Number(len) - 1);
   chalPut(rid(), {t: c ? c.t : (f.t.value.trim() || 'Diet challenge'), d: c ? c.d : f.d.value.trim(), len: len === 'raya' ? 'raya' : Number(len), start, end, from: meId(), to: f.who.value, st: 'invited', rev: f.rev.value, prize: f.prize.value.trim(), pts: Math.max(0, parseInt(f.pts.value) || 0), at: new Date().toISOString(), sc: {}});
   DV.sub = 'chal'; toast('Invite sent to '+dWho(f.who.value)+'. It shows on their Home.', {icon: 'ok'}); }});
}
function dChalCard(c){
 const me = meId(), rv = dRivalOf(c), rvN = esc(dWho(rv)), mine = (c.sc || {})[me] || {}, theirs = (c.sc || {})[rv] || {};
 let h = '<div class="card"><div class="dkick">'+esc((c.t || '').toUpperCase())+' · '+esc(dLen(c.len).toUpperCase())+'</div><div style="font-size:22px;font-weight:800;margin-top:2px">You vs '+rvN+'</div><div class="m" style="color:var(--muted)">'+esc(pd(c.start).toLocaleDateString('en-MY', {day: 'numeric', month: 'short'}))+' to '+esc(pd(dChalEnd(c)).toLocaleDateString('en-MY', {day: 'numeric', month: 'short'}))+' · '+(c.rev === 'end' ? 'reveal at the end' : 'reveal Sundays 9 pm')+(c.prize ? ' · '+esc(c.prize) : '')+'</div>';
 if (c.st === 'invited') return h + (c.to === me ? '<p style="margin:12px 0 0">'+rvN+' challenged you'+(c.d ? ': '+esc(c.d) : '.')+'</p><div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="btn ghost" style="flex:1" data-dchal-no="'+c.id+'">Not this time</button><button type="button" class="btn" style="flex:2" data-dchal-ok="'+c.id+'">Terima! Game on</button></div>'
   : '<div class="banner" style="margin:12px 0 0">Waiting for '+rvN+' to accept. They see it on their Home.</div><button type="button" class="link" style="display:block;margin:10px auto 0;color:var(--muted)" data-dchal-del="'+c.id+'">Cancel invite</button>') + '</div>';
 if (c.st === 'done') { const w = c.win; return h + '<div class="dwinbox"><div class="dkick" style="color:inherit">FINAL RESULT</div><div style="font-size:28px;font-weight:800">'+(w ? (w === me ? 'You win!' : esc(dWho(w))+' wins') : 'Seri! A draw')+'</div><div><b>'+((mine.all || {}).p || 0)+'</b> vs '+((theirs.all || {}).p || 0)+'</div>'+(w && c.pts ? '<div class="m">+'+c.pts+' reward points to '+esc(w === me ? 'you' : dWho(w))+'</div>' : '')+(c.prize ? '<div style="margin-top:6px">Prize: '+esc(c.prize)+'</div>' : '')+'</div></div>'; }
 if (c.start > today()) return h + '<div class="banner" style="margin:12px 0 0">Starts tomorrow. Jom, both of you!</div></div>';
 const wks = dWeeks(c), cur = wks.find(([s, e]) => s <= today() && e >= today()) || wks[wks.length - 1], last = c.rev === 'end' ? null : [...wks].reverse().find(([, e]) => dRevealed(e) && e < dChalEnd(c));
 h += '<div class="dgrid2" style="margin-top:12px"><div class="dme"><b>You</b><div class="big">'+(((mine[cur[0]] || {}).p) || 0)+'</div><div class="m">points this week</div></div><div class="drv"><b>'+rvN+'</b><div class="big" style="letter-spacing:.1em">? ?</div><div class="m">'+(theirs[cur[0]] ? 'logged this week' : 'no log yet')+'</div></div></div>';
 if (!DIET.log || !theirs.all) h += '<p class="note" style="text-align:center">'+(theirs.all ? '' : rvN+' hasn\'t logged yet. ')+'Rival is quiet. Too quiet.</p>';
 if (last) { const a = (mine[last[0]] || {}).p || 0, b = (theirs[last[0]] || {}).p || 0; h += '<div class="dwinbox"><div class="dkick" style="color:inherit">WEEK OF '+esc(pd(last[0]).toLocaleDateString('en-MY', {day: 'numeric', month: 'short'}).toUpperCase())+'</div><div style="font-size:22px;font-weight:800">'+(a > b ? 'You won the week!' : b > a ? rvN+' won the week' : 'Seri this week')+'</div><div><b>'+a+'</b> vs '+b+'</div></div>'; }
 return h + '</div>';
}
function dChallenge(){
 const mine = dMyChal(); let h = mine.map(dChalCard).join('');
 h += '<div class="card"><h3>How points work</h3>' + dRow('Eh, Easy! day', '1 pt') + dRow('Hampir day', '0.5 pt') + dRow('Every 1% of body weight lost', '2 pts') + '<p class="note">At the end, the winner\'s reward points go into Rewards, same as chores.</p></div>';
 h += '<div class="card"><h3>'+(mine.length ? 'Start another' : 'Challenge someone')+'</h3><p class="note" style="margin-top:0">Pick one and invite a grown-up in your home. Scores stay hidden until the reveal.</p>' + DCHAL.map(c => '<button type="button" class="dopt" data-dchal="'+c.id+'"><b>'+esc(c.t)+' · '+esc(dLen(c.len))+'</b><span>'+esc(c.d)+' Prize idea: '+esc(c.prize)+'.</span></button>').join('') + '<button type="button" class="btn ghost" style="width:100%" data-dchal="own">Make my own</button></div>';
 return h;
}

/* ---------- Home card ---------- */
function dietHomeCard(){
 if (kidMode() || !meId()) return '';
 const inv = DCH.filter(c => c.to === meId() && c.st === 'invited');
 const invH = inv.map(c => '<div class="card"><h3>Diet challenge from '+esc(dWho(c.from))+'</h3><p class="note" style="margin-top:0">'+esc(c.t)+' · '+esc(dLen(c.len))+(c.prize ? ' · '+esc(c.prize) : '')+'</p>'+(dOn() ? '<div style="display:flex;gap:8px"><button type="button" class="btn ghost" style="flex:1" data-dchal-no="'+c.id+'">Not this time</button><button type="button" class="btn" style="flex:2" data-dchal-ok="'+c.id+'">Terima! Game on</button></div>' : '<a class="btn" href="#diet" style="display:block;text-align:center;text-decoration:none">Set up my diet to accept</a>')+'</div>').join('');
 if (!dOn()) return invH;
 const r = dRes(today()), tips = dTips(), tip = tips[DV.tip % tips.length], ch = dMyChal().find(c => c.st === 'on');
 return invH + '<div class="card"><h3><span>Diet <span class="m" style="font-weight:600">· '+esc(DDIETS[DIET.diet][0])+'</span></span><a href="#diet">Open</a></h3>'
  + '<div class="dgrid3">' + dTile(dDays(), 'days to '+esc(dEndName()), 'var(--layer)') + dTile(Math.max(0, dKg0() - dNow()).toFixed(1)+' kg', 'down so far', 'var(--sageSoft)', 'var(--sage)') + (DIET.diet === 'cal' ? dTile(dKcal(), 'of '+DIET.kcal+' kcal', 'var(--mangoSoft)') : dTile(dStreak(), 'day streak', 'var(--mangoSoft)')) + '</div>'
  + '<div style="font-weight:700;font-size:14px;margin:12px 0 8px">How did today go?</div>' + (r ? dPicked(r) : dCheckBtns())
  + '<div class="dtip">'+esc(dTipTxt(tip))+'</div>'
  + (ch ? '<a href="#diet" data-dgo="chal" class="dchalrow"><span><b>'+esc(ch.t)+'</b> vs '+esc(dWho(dRivalOf(ch)))+'</span><span>'+(ch.rev === 'end' ? 'Reveal at the end' : 'Reveal Sun 9 pm')+'</span></a>' : '') + '</div>';
}

/* ---------- Today: shape follows the diet ---------- */
function dTop(){ const L = dLog(today());
 if (DIET.diet === 'if') { const now = dKL(), s = DIET.ifstart || '12:00', e = dWinEnd(), open = s < e ? now >= s && now < e : now >= s || now < e;
  return '<div class="card dhero"><div class="m">Intermittent fasting · '+esc(dSub())+'</div><div class="big">'+(open ? 'Window open' : 'Window closed')+'</div><div>'+(open ? 'Closes at '+dTime(e) : 'Opens '+dTime(s)+(now >= e && s < e ? ' tomorrow' : ''))+'</div>'
   + '<div class="dgrid2" style="margin-top:12px"><div class="dpill"><div class="m">First meal</div><b>'+(L.first ? dTime(L.first) : '–')+'</b></div><div class="dpill"><div class="m">Last meal</div><b>'+(L.last ? dTime(L.last) : '–')+'</b></div></div>'
   + '<button type="button" class="btn" style="width:100%;margin-top:10px" data-dact="eat">'+(L.first ? 'I just ate (update last meal)' : 'I\'m eating now')+'</button></div>'; }
 if (DIET.diet === 'cal') { const k = dKcal(), left = (DIET.kcal || 0) - k;
  return '<div class="card dhero"><div class="m">Calorie deficit · '+Number(DIET.kcal || 0).toLocaleString('en-MY')+' kcal a day</div><div class="big">'+k.toLocaleString('en-MY')+' <span>kcal eaten</span></div><div class="dbar"><i style="width:'+Math.min(100, k / (DIET.kcal || 1) * 100)+'%;background:'+(left < 0 ? 'var(--chili)' : 'var(--sage)')+'"></i></div>'
   + (DIET.kcal < dFloor() ? '<div class="dwarn">Your target is below '+dFloor().toLocaleString('en-MY')+' kcal. Please check with a doctor. <button type="button" class="link" data-dact="edit">Change</button></div>' : '')
   + '<div style="margin-top:6px">'+(left >= 0 ? left.toLocaleString('en-MY')+' kcal left today' : (-left).toLocaleString('en-MY')+' kcal over. Esok kita sambung.')+'</div>'
   + '<div class="chips" style="margin:10px 0 0;flex-wrap:wrap">' + [...(DIET.dmenu || []).filter(x => x.kcal).slice(0, 3).map(x => [x.name, x.kcal]), ...DFOODS.filter(f => ['Nasi lemak','Roti canai','Chapati','Teh tarik','Nasi campur (1 lauk 2 sayur)','Teh O kosong'].includes(f[0]))].slice(0, 6).map(([n, c]) => '<button type="button" class="chip dq-chip" data-dquick="'+esc(n)+'|'+c+'">+ '+esc(n)+' '+c+'</button>').join('') + '</div></div>'; }
 const C = DCHECK[DIET.diet] || [], ck = L.chk || {};
 return '<div class="card dhero"><div class="m">'+esc(DDIETS[DIET.diet][0])+' · '+esc(dSub())+'</div><div class="big" style="font-size:24px;margin-bottom:6px">Today so far</div>'
  + C.map((t, i) => '<button type="button" class="dcheck" data-dcheck="'+i+'"><span class="'+(ck[i] ? 'on' : '')+'">'+(ck[i] ? '✓' : '')+'</span>'+esc(t)+'</button>').join('') + '</div>';
}
function dSuggest(){ const L = dLog(today()), nc = Object.values(L.chk || {}).filter(Boolean).length, k = dKcal();
 if (DIET.diet === 'cal') return k && k <= DIET.kcal ? 'w' : k > DIET.kcal ? 'k' : '';
 if (DIET.diet === 'if') { const s = DIET.ifstart || '12:00', e = dWinEnd(); return L.first ? (L.first >= s && (!L.last || L.last <= e) ? 'w' : 'k') : ''; }
 return nc === 3 ? 'w' : nc ? 'h' : ''; }
function dToday(){
 const tips = dTips(), tip = tips[DV.tip % tips.length], food = dFood(), r = dRes(today()), sug = dSuggest();
 let h = dTop();
 h += '<div class="card"><h3>Log</h3><div class="dgrid'+(DIET.inches ? 3 : 2)+'"><button type="button" class="btn ghost dlogb" data-dact="logmeal">+ Meal</button><button type="button" class="btn ghost dlogb" data-dact="logw">+ Weight</button>'+(DIET.inches ? '<button type="button" class="btn ghost dlogb" data-dact="login">+ Inches</button>' : '')+'</div>'
  + (food.length ? '<div style="margin-top:10px">' + food.map((f, i) => '<div class="dfood"><span><b>'+esc(f.n)+'</b><span class="m" style="color:var(--muted)"> · '+dTime(f.t)+(f.f ? ' · '+esc(f.f) : '')+'</span></span><span style="display:flex;gap:10px;align-items:center">'+(f.k ? '<b style="white-space:nowrap">'+f.k+' kcal</b>' : '')+'<button type="button" class="link" aria-label="Remove '+esc(f.n)+'" data-ddel="'+i+'">✕</button></span></div>').join('') + '</div>' : '<p class="note">Nothing logged today. Weigh-in is best on Mondays before breakfast.</p>') + '</div>';
 h += '<div class="card"><h3>How did today go?</h3>' + (sug && !r ? '<p class="note" style="margin-top:0">From your log, today looks like <b>'+({w:'Eh, Easy!',h:'Hampir',k:'Terciduk'})[sug]+'</b>.</p>' : '') + (r ? dPicked(r) : dCheckBtns()) + '</div>';
 h += '<div class="card"><h3><span class="dkick">TIP · '+esc(tip[0].toUpperCase())+'</span><button type="button" class="link" data-dact="tip">Another</button></h3><div style="font-size:15px">'+esc(dTipTxt(tip))+'</div></div>';
 const muted = DIET.mute && DIET.mute >= today();
 h += '<div class="card"><div class="row" style="justify-content:space-between;gap:10px"><div><b>Kenduri tomorrow?</b><div class="m" style="color:var(--muted)">'+(muted ? 'Reminders are off until '+(DIET.mute === today() ? 'tomorrow' : pd(DIET.mute).toLocaleDateString('en-MY', {weekday: 'long'}))+'.' : 'Mute reminders for a day. Streak won\'t break.')+'</div></div><button type="button" class="btn'+(muted ? '' : ' ghost')+'" style="white-space:nowrap;flex:none" data-dact="mute">'+(muted ? 'Unmute' : 'Mute 1 day')+'</button></div>'
  + '<div class="row" style="justify-content:space-between;margin-top:12px;padding-top:10px;border-top:1px dashed var(--line)"><button type="button" class="link" data-dact="edit">Change my diet or goal</button><button type="button" class="link" style="color:var(--muted)" data-dact="remtoggle">Reminders '+(DIET.rem === false ? 'off' : 'on')+'</button></div><div class="row" style="justify-content:flex-end;margin-top:8px"><button type="button" class="link" style="color:var(--muted);font-size:13px" data-dact="stop">Stop this diet</button></div></div>';
 return h;
}

/* ---------- log forms ---------- */
function dMealForm(){
 const list = [...(DIET.dmenu || []).map(x => [x.name, x.kcal, 1]), ...DFOODS];
 openSheet({title: 'Log a meal', submit: 'Add', body:
  field('What did you eat?', '<input name="name" list="dFoods" placeholder="Nasi campur, sup ayam…" autocomplete="off" maxlength="60"><datalist id="dFoods">'+list.map(([n, c, mine]) => '<option value="'+esc(n)+'">'+(mine ? 'My diet menu' + (c ? ' · ' : '') : '')+(c ? c+' kcal' : '')+'</option>').join('')+'</datalist>')
  + '<div class="two"><div>' + field('Time', '<input type="time" name="t" value="'+dKL()+'">') + '</div><div>' + (DIET.diet === 'cal' ? field('Calories (kcal)', inp('kcal', '', 'inputmode="numeric" placeholder="Auto from list"')) : field('Fits my diet?', '<select name="fit">'+opt('Yes','Yes')+opt('A bit off','A bit off')+opt('No','No, cheat')+'</select>')) + '</div></div>'
  + (DIET.diet === 'cal' ? '' : field('Calories (optional)', inp('kcal', '', 'inputmode="numeric" placeholder="Auto from list"')))
  + '<p class="note">Pick from your diet menu or Malaysian favourites and the calories fill in for you.</p>',
  onSubmit: f => { const n = f.name.value.trim(); if (!n) return false; const known = list.find(x => x[0].toLowerCase() === n.toLowerCase() && x[1]);
   const it = {n, t: f.t.value || dKL(), k: parseInt(f.kcal.value) || (known ? known[1] : 0)}; if (DIET.diet !== 'cal') it.f = f.fit.value;
   dAddFood(it); toast('Logged '+n, {icon: 'ok'}); }});
}
function dAddFood(it){ const L = dLog(today()), food = [...(L.food || []), it].sort((a, b) => a.t.localeCompare(b.t)), patch = {food};
 if (DIET.diet === 'if') { if (!L.first || it.t < L.first) patch.first = it.t; if (!L.last || it.t > L.last) patch.last = it.t; }
 dSetLog(today(), patch); dietSave(); }
function dWeightForm(){
 openSheet({title: 'Log weight', submit: 'Save', body: '<div class="two"><div>' + field('Date', '<input type="date" name="d" value="'+today()+'" max="'+today()+'" min="'+(DIET.start || '')+'">') + '</div><div>' + field('Weight (kg)', inp('kg', dNow() ? dNow().toFixed(1) : '', 'inputmode="decimal"')) + '</div></div><p class="note">Same day each week, before breakfast, is most honest. Daily swings are mostly water.</p>',
  onSubmit: f => { const kg = parseFloat(f.kg.value), d = f.d.value || today(); if (!(kg > 30 && kg < 300)) { toast('Type your weight in kg', {icon: 'info'}); return false; } const prev = dNow(); dSetLog(d, {kg}); dietSave();
   toast(kg < prev ? (prev - kg).toFixed(1)+' kg down. Mantap!' : 'Saved. Watch the 7-day line, not one day.', {icon: 'ok'}); }});
}
const dInchLog = () => Object.keys(DIET.log || {}).sort().filter(d => DIET.log[d].inch);
function dInchForm(){ const last = dInchLog().slice(-1)[0], v = last ? DIET.log[last].inch : {};
 openSheet({title: 'Log inches', submit: 'Save', body: '<div class="two">' + ['Waist','Hip','Arm','Thigh'].map(n => '<div>' + field(n+' (inch)', inp(n, v[n] || '', 'inputmode="decimal"')) + '</div>').join('') + '</div><p class="note">Every 2 weeks is enough. Same spot on the tape each time.</p>',
  onSubmit: f => { const inch = {}; ['Waist','Hip','Arm','Thigh'].forEach(n => { const x = parseFloat(f[n].value); if (x) inch[n] = x; }); if (!Object.keys(inch).length) return false; DIET.inches = true; dSetLog(today(), {inch}); dietSave(); toast('Inches saved', {icon: 'ok'}); }});
}

/* ---------- Progress ---------- */
function dChart(){ const w = dWeights(); if (w.length < 2) return '<p class="note">Log your weight once a week and your line shows up here.</p>';
 const kg = w.map(x => x[1]), W = 320, H = 120, lo = Math.min(...kg, dGoal() || Infinity) - .4, hi = Math.max(...kg) + .4, x = i => 10 + i * (W - 20) / (w.length - 1), y = v => 10 + (hi - v) / (hi - lo) * (H - 30);
 const avg = w.map(([d], i) => { const s = w.filter(([dd]) => dd <= d && dd > addDays(d, -7)).map(z => z[1]); return s.reduce((a, b) => a + b, 0) / s.length; });
 return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto" role="img" aria-label="Weight from '+kg[0]+' to '+kg[kg.length - 1]+' kg">'+(dGoal() ? '<line x1="0" x2="'+W+'" y1="'+y(dGoal()).toFixed(0)+'" y2="'+y(dGoal()).toFixed(0)+'" stroke="var(--sage)" stroke-dasharray="4 4"/><text x="'+(W-4)+'" y="'+(y(dGoal())-4).toFixed(0)+'" font-size="10" fill="var(--sage)" text-anchor="end">goal '+dGoal()+' kg</text>' : '')
  + '<polyline points="'+kg.map((v,i) => x(i).toFixed(0)+','+y(v).toFixed(0)).join(' ')+'" fill="none" stroke="var(--peach)" stroke-width="1.5"/>'+kg.map((v,i) => '<circle cx="'+x(i).toFixed(0)+'" cy="'+y(v).toFixed(0)+'" r="2.5" fill="var(--pandan)"/>').join('')
  + '<polyline points="'+avg.map((v,i) => x(i).toFixed(0)+','+y(v).toFixed(0)).join(' ')+'" fill="none" stroke="var(--pandanDeep)" stroke-width="3" stroke-linecap="round"/><text x="10" y="'+(H-4)+'" font-size="10" fill="var(--muted)">'+esc(pd(w[0][0]).toLocaleDateString('en-MY',{day:'numeric',month:'short'}))+'</text><text x="'+(W-10)+'" y="'+(H-4)+'" font-size="10" fill="var(--muted)" text-anchor="end">'+esc(pd(w[w.length-1][0]).toLocaleDateString('en-MY',{day:'numeric',month:'short'}))+'</text></svg>'; }
function dProgress(){
 const lost = Math.max(0, dKg0() - dNow()), days = Math.max(1, -diff(DIET.start || today()) + 1), rate = lost / days * 7, wks = rate > 0 ? (dNow() - dGoal()) / rate : 0, at = dNow() - rate * dDays() / 7, logged = dDaysIn();
 let h = '<div class="dgrid3" style="margin-bottom:14px">' + dTile(dWon()+' / '+logged, 'days won', 'var(--card)') + dTile('−'+lost.toFixed(1)+' kg', (dKg0() ? lost / dKg0() * 100 : 0).toFixed(1)+'% of body', 'var(--card)', 'var(--sage)') + dTile(dStreak(), 'day streak · best '+dBest(), 'var(--card)') + '</div>';
 h += '<div class="card"><h3>Your diet days <a href="#plan" data-plan="calendar">Calendar</a></h3><p class="note" style="margin-top:0">Green ring = Eh, Easy!, dashed = Hampir. Only you see them, on the family calendar too.</p>'
  + '<div class="cal">' + ['M','T','W','T','F','S','S'].map(x => '<div class="dow">'+x+'</div>').join('') + (() => { const st = addDays(today(), -14 - ((pd(today()).getDay() + 6) % 7)); let c = ''; for (let i = 0; i < 21; i++) { const d = addDays(st, i), r = dRes(d); c += '<div class="dcal'+(d === today() ? ' today' : '')+'"><span class="dring '+dRing(r)+'">'+pd(d).getDate()+'</span></div>'; } return c; })() + '</div></div>';
 h += '<div class="card"><h3>Weight <span class="m">bold = 7-day average</span></h3>'+dChart()+(rate > 0 ? '<p class="note">At this pace: about '+at.toFixed(1)+' kg by '+esc(dEndName())+(wks > 0 ? ', and your goal of '+dGoal()+' kg in about '+Math.ceil(wks)+' weeks' : '')+'.</p>' : '')+'<button type="button" class="link" data-dact="logw">+ Weight</button></div>';
 const il = dInchLog();
 if (DIET.inches || il.length) { const a = il.length ? DIET.log[il[0]].inch : {}, b = il.length > 1 ? DIET.log[il[il.length - 1]].inch : {};
  h += '<div class="card"><h3>Inches <button type="button" class="link" data-dact="login">+ Inches</button></h3>' + (il.length ? '<div class="row dinch m"><span></span><span>Start</span><span>Latest</span><span>Change</span></div>' + ['Waist','Hip','Arm','Thigh'].filter(n => a[n] || b[n]).map(n => { const s0 = a[n], s1 = b[n]; return '<div class="row dinch"><span>'+n+'</span><span class="m">'+(s0 || '–')+'</span><span>'+(s1 || '–')+'</span><b>'+(s0 && s1 ? (s0 - s1 >= 0 ? '−' : '+')+Math.abs(s0 - s1).toFixed(1)+'″' : '')+'</b></div>'; }).join('') : '<p class="note" style="margin:0">No measurements yet.</p>') + '</div>'; }
 else h += '<div class="card"><div class="row" style="justify-content:space-between;gap:10px"><span class="m">Not tracking inches.</span><button type="button" class="link" data-dact="login">Track inches too</button></div></div>';
 return h;
}

/* ---------- Makan apa?: my diet menu (private, with calories) + ideas ---------- */
function dDishForm(i, pre){
 const list = DIET.dmenu || [], x = i != null ? list[i] : (pre || {slot: 'Lunch', how: 'masak'}), known = DFOODS.find(f => f[0].toLowerCase() === (x.name || '').toLowerCase());
 openSheet({title: i != null ? 'Edit diet dish' : 'Add to my diet menu', submit: 'Save', onDelete: i != null ? () => { DIET.dmenu.splice(i, 1); dietSave(); toast('Removed from your diet menu', {icon: 'ok'}); } : null, body:
  field('Dish', inp('name', x.name || '', 'placeholder="Ayam bakar + salad" list="dFoods2" autocomplete="off" maxlength="60"') + '<datalist id="dFoods2">'+DFOODS.map(([n, c]) => '<option value="'+esc(n)+'">'+c+' kcal</option>').join('')+'</datalist>')
  + '<div class="two"><div>' + field('When', '<select name="slot">'+DSLOTS.map(v => opt(v, v, x.slot)).join('')+'</select>') + '</div><div>' + field('Masak or beli?', '<select name="how">'+opt('masak', 'Masak sendiri', x.how)+opt('beli', 'Beli', x.how)+'</select>') + '</div></div>'
  + field('Calories per serving (kcal)', inp('kcal', x.kcal || (known ? known[1] : ''), 'inputmode="numeric" placeholder="Optional, e.g. 450"'))
  + '<p class="note" style="margin-top:4px">Not sure? Leave it blank, or check the pack label. Rough is fine.</p>'
  + field('Note', inp('note', x.note || '', 'placeholder="Recipe tip, which kedai, portion" maxlength="80"'))
  + '<p class="note">Your diet menu is private to you and separate from the family dishes in Meals.</p>',
  onSubmit: f => { const n = f.name.value.trim(); if (!n) return false; const d = {name: n, slot: f.slot.value, how: f.how.value, kcal: parseInt(f.kcal.value) || 0, note: f.note.value.trim()};
   DIET.dmenu = [...list]; if (i != null) DIET.dmenu[i] = d; else DIET.dmenu.push(d); dietSave(); toast(i != null ? 'Saved' : 'Added to your diet menu', {icon: 'ok'}); }});
}
function dMeals(){
 const cur = DV.menu || DIET.diet, [note, rows] = D_MENU[cur], mine = (DIET.dmenu || []).map((x, i) => [x, i]).sort((a, b) => DSLOTS.indexOf(a[0].slot) - DSLOTS.indexOf(b[0].slot));
 let h = '<div class="card"><h3>My diet menu <button type="button" class="link" data-dact="adddish">+ Add dish</button></h3><p class="note" style="margin-top:0">Your own diet dishes, with calories. Private, and separate from the family dishes in Meals.</p>'
  + (mine.length ? mine.map(([x, i]) => '<div class="dfood"><button type="button" class="dfoodb" data-ddish="'+i+'"><b>'+esc(x.name)+'</b><div class="m">'+esc(x.slot)+' · '+(x.how === 'beli' ? 'Beli' : 'Masak')+(x.note ? ' · '+esc(x.note) : '')+'</div></button><span class="dfoodr">'+(x.kcal ? '<span class="tag">'+x.kcal+' kcal</span>' : '<span class="m">no kcal</span>')+'<button type="button" class="link" data-dlogdish="'+i+'">Log it</button></span></div>').join('')
   : '<div class="m" style="color:var(--muted)">Nothing yet. Add your own, or save one of the ideas below.</div>') + '</div>';
 h += '<div class="subhead" style="margin:6px 4px 8px">Ideas for your diet</div><div class="chips" style="margin-bottom:10px">' + Object.keys(D_MENU).map(k => '<button type="button" class="chip'+(cur === k ? ' on' : '')+'" data-dmenu="'+k+'">'+(k === DIET.diet ? 'Mine: ' : '')+DDIETS[k][0].replace('Intermittent fasting','IF').replace('Calorie deficit','Calorie')+'</button>').join('') + '</div><p class="note" style="margin:0 0 12px">'+esc(note)+' All halal, from the pasar or any kedai.</p>';
 h += rows.map(([sl, a, b], r) => '<div class="card"><h3>'+esc(sl)+'</h3><div class="didea"><span class="k1">MASAK</span><span>'+esc(a)+'</span><button type="button" class="link" data-dsave="'+r+':masak">+ Save</button><span class="k2">BELI</span><span>'+esc(b)+'</span><button type="button" class="link" data-dsave="'+r+':beli">+ Save</button></div></div>').join('');
 return h + '<div class="card dhero"><h3>Ordering cheat sheet</h3><div style="font-size:14px;line-height:1.55"><b>Mamak:</b> tandoori, chapati, sup ayam. Say "kuah asing".<br><b>Economy rice:</b> half nasi, 1 lauk not battered, 2 sayur.<br><b>Kenduri:</b> lauk first, nasi sikit, one kuih only.<br><b>Air:</b> kosong, O kosong, limau suam kosong.</div></div>';
}

/* ---------- the Diet sub-tab ---------- */
TITLES.diet = ['Diet', 'Seriously, I need this!'];
SUBS.diet = ['plan', 'plan'];
Object.assign(SEGI, {
 diet: '<path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z"/><path d="M8 12h2l1-2 2 4 1-2h2"/>',
 dtoday: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
 dprog: '<path d="M4 19h16M6 16l4-5 3 3 5-7"/>',
 dchal: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6"/>',
 dmeal: '<path d="M7 3v8M5 3v4a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 0-3 3-3 6s1 4 3 4v8"/>'});
function vDiet(){
 if (!meId()) return '<div class="card"><p class="note" style="margin:0">Tap your name on Home first so your diet is saved as yours.</p></div>';
 if (!dOn() || DW.edit) return dWizard();
 try { dSyncScores(); } catch(e) { console.warn('diet scores', e); }
 return segBar([['dtoday','Today'],['dprog','Progress'],['dchal','Challenge'],['dmeal','Makan apa?']], 'd' + DV.sub, 'data-dsub')
  + (DV.sub === 'prog' ? dProgress() : DV.sub === 'chal' ? dChallenge() : DV.sub === 'meal' ? dMeals() : dToday());
}
function dPick(r){ dSetLog(today(), {r}); dietSave(); toast(r === 'w' ? 'Eh, Easy! Green ring added to your calendar' : r === 'h' ? 'Hampir. Dashed ring on your calendar' : 'Logged. Tomorrow is a fresh day', {icon: 'ok'}); }

document.addEventListener('click', e => { const t = e.target.closest('[data-dsub],[data-dact],[data-dmenu],[data-dgo],[data-dset],[data-dcheck],[data-dquick],[data-ddel],[data-dchal],[data-dkcal],[data-ddish],[data-dlogdish],[data-dsave],[data-dchal-ok],[data-dchal-no],[data-dchal-del]'); if (!t) return; const d = t.dataset;
 if (d.dgo) { DV.sub = d.dgo; ui.plan = 'diet'; return; }
 e.preventDefault(); e.stopPropagation(); if ($('#sheet') && !$('#sheet').hidden && t.closest('#sheet')) closeSheet();
 if (d.dsub) DV.sub = d.dsub.slice(1);
 else if (d.dmenu) DV.menu = d.dmenu;
 else if (d.dset) { const i = d.dset.indexOf(':'), k = d.dset.slice(0, i), v = d.dset.slice(i + 1); DW[k] = v === 'true' ? true : v === 'false' ? false : v; if (k === 'sex' && !DW.kcalOwn) DW.kcal = 0; }
 else if (d.dkcal) { DW.kcal = +d.dkcal; DW.kcalOwn = false; }
 else if (d.dcheck) { const L = dLog(today()), chk = {...(L.chk || {})}; chk[d.dcheck] = !chk[d.dcheck]; dSetLog(today(), {chk}); return dietSave(); }
 else if (d.dquick) { const [n, c] = d.dquick.split('|'); dAddFood({n, k: Number(c), t: dKL()}); return toast('Added '+n+' · '+c+' kcal', {icon: 'ok'}); }
 else if (d.ddel) { const food = [...dFood()]; food.splice(+d.ddel, 1); dSetLog(today(), {food}); return dietSave(); }
 else if (d.dchal) return dChalForm(d.dchal === 'own' ? null : DCHAL.find(c => c.id === d.dchal));
 else if (d.dchalOk) { chalPatch(d.dchalOk, {st: 'on'}); DV.sub = 'chal'; ui.plan = 'diet'; location.hash = 'diet'; toast('Game on! Scores stay hidden until the reveal.', {icon: 'ok'}); return; }
 else if (d.dchalNo) { chalPatch(d.dchalNo, {st: 'declined'}); return toast('Declined. Maybe next time!', {icon: 'ok'}); }
 else if (d.dchalDel) { chalDel(d.dchalDel); return toast('Invite cancelled', {icon: 'ok'}); }
 else if (d.ddish) return dDishForm(+d.ddish);
 else if (d.dlogdish) { const x = DIET.dmenu[+d.dlogdish]; dAddFood({n: x.name, k: x.kcal || 0, t: dKL(), ...(DIET.diet === 'cal' ? {} : {f: 'Yes'})}); return toast('Logged '+x.name+(x.kcal ? ' · '+x.kcal+' kcal' : ''), {icon: 'ok'}); }
 else if (d.dsave) { const [r, how] = d.dsave.split(':'), row = D_MENU[DV.menu || DIET.diet][1][+r]; return dDishForm(null, {name: (how === 'beli' ? row[2] : row[1]).replace(/\s*\(about \d+\)$/, ''), slot: DSLOTS.find(v => row[0].startsWith(v)) || 'Any time', how}); }
 else if (d.dact === 'next') { if (!dStepOk()) return; if (DW.step === (DW.edit ? 4 : 5)) return dFinish(); DW.step++; window.scrollTo(0, 0); }
 else if (d.dact === 'back') DW.step--;
 else if (d.dact === 'cancelwiz') dWizStart();
 else if (['w','h','k'].includes(d.dact)) return dPick(d.dact);
 else if (d.dact === 'undo') { dSetLog(today(), {r: null}); return dietSave(); }
 else if (d.dact === 'tip') DV.tip++;
 else if (d.dact === 'mute') { DIET.mute = DIET.mute && DIET.mute >= today() ? null : addDays(today(), 1); if (!DIET.mute) delete DIET.mute; else toast('Diet reminders off until the day after tomorrow', {icon: 'ok'}); return dietSave(); }
 else if (d.dact === 'remtoggle') { DIET.rem = DIET.rem === false; toast(DIET.rem ? 'Diet reminders on' : 'Diet reminders off', {icon: 'ok'}); return dietSave(); }
 else if (d.dact === 'eat') { const n = dKL(), L = dLog(today()); dSetLog(today(), {first: L.first || n, last: n}); dietSave(); return toast('Meal time saved: '+dTime(n), {icon: 'ok'}); }
 else if (d.dact === 'logmeal') return dMealForm();
 else if (d.dact === 'logw') return dWeightForm();
 else if (d.dact === 'login') return dInchForm();
 else if (d.dact === 'adddish') return dDishForm();
 else if (d.dact === 'edit') { dWizStart(true); ui.plan = 'diet'; if (location.hash !== '#diet') location.hash = 'diet'; }
 else if (d.dact === 'stop') { if (!t.dataset.arm) { t.dataset.arm = 1; t.textContent = 'Tap again to stop (your log is kept)'; return; } const keep = {log: DIET.log || {}, dmenu: DIET.dmenu || []}; DIET = keep; dietSave(); dWizStart(); return toast('Diet stopped. Your log and diet menu are kept.', {icon: 'ok'}); }
 render(); }, true);

{ const _vPlan = vPlan, ITEMS = [['calendar','Calendar'],['meals','Meals'],['lists','Lists'],['groceries','Groceries|Shop'],['house','House'],['diet','Diet']];
  vPlan = (...a) => kidMode() ? _vPlan(...a) : ui.plan === 'diet' ? segBar(ITEMS, 'diet', 'data-plan') + vDiet() : _vPlan(...a).replace(/<div class="seg"[^]*?<\/div>/, segBar(ITEMS, ui.plan, 'data-plan'));
  const _vHome = vHome; vHome = (...a) => { const h = _vHome(...a), c = dietHomeCard(), m = '<div class="card"><h3>Shopping list'; return !c ? h : h.includes(m) ? h.replace(m, c + m) : h + c; };
  const _vCal = vCal; vCal = (...a) => { const h = _vCal(...a); if (!dOn() || kidMode()) return h; return h.replace(/(data-day="(\d{4}-\d\d-\d\d)"[^>]*>)(\d+)<span class="dots">/g, (s, a1, d, n) => { const r = dRes(d); return r === 'w' || r === 'h' ? a1+'<span class="dring '+dRing(r)+'">'+n+'</span><span class="dots">' : s; }).replace('<span><b class="ndot"', '<span><b class="dkey"></b>My diet win</span><span><b class="ndot"'); };
  const _renderD = render; render = (...a) => { const r = _renderD(...a); try { document.body.classList.toggle('ondwiz', !!document.querySelector('#main .dwiz')); } catch(e) {} return r; };
  // + on the Diet tab: diet things to add, not the family dishes.
  const _fab = $('#fab').onclick; $('#fab').onclick = (...a) => { if (ui.tab !== 'plan' || ui.plan !== 'diet' || kidMode()) return _fab(...a);
   if (!dOn()) return toast('Answer the quick questions first, then + adds meals, weight and more', {icon: 'info'});
   openSheet({title: 'Add to my diet', body: '<div class="menu"><button type="button" data-dact="logmeal">Log a meal</button><button type="button" data-dact="logw">Log my weight</button><button type="button" data-dact="login">Log my inches</button><button type="button" data-dact="adddish">Add a dish to my diet menu</button><button type="button" data-dchal="own">Start a challenge</button></div>'}); }; }

/* ---------- arrange Home (each person, from Rumah Kita) ----------
   Hold any Home card to start arranging: drag a card by its bar, or tap the small up and down buttons, hide what you
   don't need, then Save (Cancel drops the changes).
   Private: households/<h>/people/<my email>/me/home = {order: [key...], hide: [key...]}, so it follows them to every phone.
   Banners and one-off prompts (month closing, diet invites) are not arranged:
   they stay at the top so nothing that needs a tap gets lost. Kids view keeps the normal Home. */
let HOMEP = null, HOA = null, hoDrag = null, hoPend = false;
const HCARDS = [
 ['clock', 'Clock and greeting', c => c.classList.contains('clock')],
 ['notes', 'Notes', (c, t) => /^Notes/.test(t)],
 ['inbox', 'Payments to log', (c, t) => /^Payments to log/.test(t)],
 ['check', 'Chores to check', (c, t) => /^To check/.test(t)],
 ['wishes', 'Wishes from the kids', (c, t) => /^Wishes from/.test(t)],
 ['chores', 'Your chores today', (c, t) => /^(Your c|C)hores today/.test(t)],
 ['others', 'Everyone else\'s chores', (c, t) => /^Everyone else today/.test(t)],
 ['diet', 'Diet', (c, t) => /^Diet(?! challenge)/.test(t)],
 ['shopping', 'Shopping list', (c, t) => /^Shopping list/.test(t)],
 ['coming', 'Coming up', (c, t) => /^Coming up/.test(t)],
 ['meals', 'Today\'s meals', (c, t) => /^Today's meals/.test(t)],
 ['house', 'House', (c, t) => /^House/.test(t)],
 ['bills', 'Bill reminders', (c, t) => /^Bill reminders/.test(t)],
 ['money', 'Money this month', (c, t) => /^Money this month/.test(t)],
 ['savings', 'Savings', (c, t) => /^Savings/.test(t)]];
const HKEYS = HCARDS.map(x => x[0]), HLAB = Object.fromEntries(HCARDS.map(x => [x[0], x[1]]));
const homeDoc = () => FB.doc(fs, 'households', HOUSEHOLD, 'people', myKey(), 'me', 'home');
// Saved order, plus any card added to the app later, slotted in after the card it follows by default.
function hoOrder(p){ const o = ((p && p.order) || []).filter(k => HKEYS.includes(k));
 HKEYS.forEach((k, i) => { if (o.includes(k)) return; const prev = HKEYS.slice(0, i).reverse().find(q => o.includes(q)); o.splice(prev ? o.indexOf(prev) + 1 : 0, 0, k); });
 return o; }
const hoCustom = () => !!(HOMEP && ((HOMEP.order || []).length || (HOMEP.hide || []).length));
const hoOK = () => !kidMode() && (mode === 'db' || mode === 'local');
function hoSave(p){ HOMEP = p; if (fs && mode === 'db' && myKey()) guard(FB.setDoc(homeDoc(), p)); else try { localStorage.setItem('rumah-demo:home', JSON.stringify(p)); } catch(e) {} }
function hoKey(c){ const h = c.querySelector(':scope > h3, :scope > summary'), t = h ? h.textContent.trim() : '';
 const m = HCARDS.find(([, , f]) => f(c, t)); return m ? m[0] : null; }
function hoSplit(h){ const t = document.createElement('template'); t.innerHTML = h; const top = [], by = {};
 [...t.content.children].forEach(c => { const k = hoKey(c); if (!k) top.push(c); else (by[k] = by[k] || []).push(c); }); return {top, by}; }
const ohtml = a => (a || []).map(c => c.outerHTML).join('');
function hoApply(h){ if (!hoOK()) return h;
 if (HOA) { const {by} = hoSplit(h), ks = hoOrder(HOA).filter(k => by[k]);
  return '<div class="hobar"><div><b>Arrange Home</b><div class="m">Drag a bar, or tap ↑ ↓</div></div><div class="hobtns"><button type="button" class="btn ghost sm" data-ho="cancel">Cancel</button><button type="button" class="btn sm" data-ho="save">Save</button></div></div><div id="hoList">'
   + ks.map((k, i) => { const off = HOA.hide.includes(k);
    return '<div class="hogrp' + (off ? ' off' : '') + '" data-hk="' + k + '"><div class="hoctl"><span class="hodrag" aria-hidden="true">⠿</span><b>' + esc(HLAB[k]) + '</b>'
     + '<button type="button" class="hob" data-ho="up" aria-label="Move ' + esc(HLAB[k]) + ' up"' + (i ? '' : ' disabled') + '>↑</button>'
     + '<button type="button" class="hob" data-ho="down" aria-label="Move ' + esc(HLAB[k]) + ' down"' + (i < ks.length - 1 ? '' : ' disabled') + '>↓</button>'
     + '<button type="button" class="hos" data-ho="hide">' + (off ? 'Show' : 'Hide') + '</button></div><div class="hobody">' + ohtml(by[k]) + '</div></div>'; }).join('')
   + '</div><div class="hoarr"><button type="button" class="link" data-ho="reset">Back to the usual order</button></div>'; }
 const hint = hoCustom() ? '' : '<p class="hoarr m">Tip: hold any card to arrange your Home.</p>';
 if (!hoCustom()) return h + hint;
 const {top, by} = hoSplit(h); return ohtml(top) + hoOrder(HOMEP).filter(k => !(HOMEP.hide || []).includes(k)).map(k => ohtml(by[k])).join(''); }
const _vHomeO = vHome; vHome = (...a) => hoApply(_vHomeO(...a));
// Don't redraw Home in the middle of a drag; leaving Home drops unsaved changes.
const _renderO = render; render = (...a) => { if (hoDrag) { hoPend = true; return; } if (HOA && ui.tab !== 'home') HOA = null;
 document.body.classList.toggle('hoon', !!HOA); return _renderO(...a); };
// Write the on-screen order back into the draft: the cards showing take the slots they had, in their new order.
function hoFromDom(){ const L = $('#hoList'); if (!L || !HOA) return; const dom = [...L.querySelectorAll('.hogrp')].map(g => g.dataset.hk), full = hoOrder(HOA);
 let i = 0; HOA.order = full.map(k => dom.includes(k) ? dom[i++] : k);
 const gs = [...L.querySelectorAll('.hogrp')]; gs.forEach((g, j) => { g.querySelector('[data-ho=up]').disabled = !j; g.querySelector('[data-ho=down]').disabled = j === gs.length - 1; }); }
function hoStart(k){ HOA = {order: hoOrder(HOMEP), hide: ((HOMEP && HOMEP.hide) || []).slice()}; try { navigator.vibrate && navigator.vibrate(15); } catch(e) {}
 try { getSelection().removeAllRanges(); } catch(e) {} render(); const g = document.querySelector('.hogrp[data-hk="' + k + '"]'); if (g) g.scrollIntoView({block: 'center'}); }
// Hold to start (half a second, without moving).
{ let tm = null, x0 = 0, y0 = 0, eatUntil = 0;
 const stop = () => { clearTimeout(tm); tm = null; };
 document.addEventListener('pointerdown', e => { stop(); if (HOA || ui.tab !== 'home' || !hoOK() || e.button > 0) return;
  const c = e.target.closest('#main > .card, #main > details.card'), k = c && hoKey(c); if (!k) return;
  x0 = e.clientX; y0 = e.clientY; tm = setTimeout(() => { tm = null; eatUntil = Date.now() + 800; hoStart(k); }, 500); });
 document.addEventListener('pointermove', e => { if (tm && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) stop(); });
 ['pointerup', 'pointercancel', 'scroll'].forEach(n => document.addEventListener(n, stop, true));
 document.addEventListener('contextmenu', e => { if ((tm || Date.now() < eatUntil) && e.target.closest('#main')) e.preventDefault(); });
 document.addEventListener('click', e => { if (Date.now() < eatUntil) { e.preventDefault(); e.stopPropagation(); eatUntil = 0; } }, true); }
// Drag by the card's bar.
document.addEventListener('pointerdown', e => { const bar = e.target.closest('.hoctl'); if (!bar || !HOA || e.target.closest('button')) return;
 const g = bar.parentElement, r = g.getBoundingClientRect(); e.preventDefault();
 hoDrag = {g, off: e.clientY - r.top, id: e.pointerId}; g.classList.add('drag'); try { g.setPointerCapture(e.pointerId); } catch(er) {} });
document.addEventListener('pointermove', e => { const d = hoDrag; if (!d || e.pointerId !== d.id) return; e.preventDefault(); const g = d.g, y = e.clientY;
 if (y < 70) scrollBy(0, -14); else if (y > innerHeight - 110) scrollBy(0, 14);
 const prev = g.previousElementSibling, next = g.nextElementSibling, mid = el => { const b = el.getBoundingClientRect(); return b.top + b.height / 2; };
 if (prev && y < mid(prev)) g.parentElement.insertBefore(g, prev); else if (next && y > mid(next)) g.parentElement.insertBefore(next, g);
 g.style.transform = ''; const nat = g.getBoundingClientRect().top; g.style.transform = 'translateY(' + (y - d.off - nat) + 'px)'; }, {passive: false});
const hoDrop = e => { const d = hoDrag; if (!d || e.pointerId !== d.id) return; d.g.style.transform = ''; d.g.classList.remove('drag'); hoDrag = null; hoFromDom(); if (hoPend) { hoPend = false; render(); } };
document.addEventListener('pointerup', hoDrop); document.addEventListener('pointercancel', hoDrop);
document.addEventListener('click', e => { const b = e.target.closest('[data-ho]'); if (!b) return; e.preventDefault(); const a = b.dataset.ho, g = b.closest('.hogrp');
 if (a === 'cancel') { HOA = null; return render(); }
 if (a === 'save') { hoSave(HOA); HOA = null; render(); return toast('Home saved. Hold any card to change it again.', {icon: 'ok'}); }
 if (a === 'reset') { HOA = {order: HKEYS.slice(), hide: []}; render(); return toast('Back to the usual order. Tap Save to keep it.', {icon: 'ok'}); }
 if (!g || !HOA) return; const k = g.dataset.hk;
 if (a === 'hide') { const i = HOA.hide.indexOf(k); if (i >= 0) HOA.hide.splice(i, 1); else HOA.hide.push(k); g.classList.toggle('off', i < 0); b.textContent = i < 0 ? 'Show' : 'Hide'; return; }
 const s = a === 'up' ? g.previousElementSibling : g.nextElementSibling; if (!s) return;
 if (a === 'up') g.parentElement.insertBefore(g, s); else g.parentElement.insertBefore(s, g);
 hoFromDom(); const f = g.querySelector('[data-ho="' + a + '"]'); if (f && !f.disabled) f.focus(); else b.blur(); g.scrollIntoView({block: 'nearest'}); });
LISTENERS.push(unsubs => { HOMEP = null; unsubs.push(FB.onSnapshot(homeDoc(), s => { HOMEP = s.data() || null; render(); }, e => console.warn('home', e.code))); });
if (DEMO) try { HOMEP = JSON.parse(localStorage.getItem('rumah-demo:home') || 'null'); } catch(e) {}

/* ---------- small fixes from Rumah Kita ---------- */
// Me: Sign out needs a second tap, so it is never hit by accident.
document.addEventListener('click', e => { const b = e.target.closest('#meSignOut'); if (!b) return; e.preventDefault();
 if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Tap again to sign out'; setTimeout(() => { if (b.isConnected) { delete b.dataset.arm; b.textContent = 'Sign out'; } }, 4000); return; }
 closeSheet(); signOut(); setTimeout(() => toast('Signed out.', {icon: 'ok'}), 300); });
// Some phones (seen on a Nothing Phone 2, in Chrome and installed) never switch page on same-page links like
// href="#chores". Handle those links ourselves so the tabs and "All" links work everywhere.
document.addEventListener('click', e => { if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey) return;
 const a = e.target.closest('a[href^="#"]'); if (!a) return; const h = a.getAttribute('href'); if (h.length < 2) return;
 e.preventDefault(); if (location.hash !== h) { try { history.pushState(null, '', h); } catch(er) { location.hash = h; return; } } route(); });
// If anything breaks (not only while drawing a page), say so on screen once per message, so it can be screenshotted.
const oopsSeen = new Set();
function oops(e, where){ const msg = String((e && (e.message || e.reason && e.reason.message || e.reason)) || e || 'error').slice(0, 140); console.error('Rumah', where, e);
 if (oopsSeen.has(msg)) return; oopsSeen.add(msg);
 try { toast('Something went wrong (' + where + '): ' + msg + '. A screenshot helps fix it.', {icon: 'err', ms: 15000}); } catch(x) {} }
window.addEventListener('error', e => { if (e && e.message && !/ResizeObserver|Script error/.test(e.message)) oops(e.error || e.message, (e.filename || '').split('/').pop() + ':' + (e.lineno || '')); });

/* ---------- the bell: what the family changed, with an unread count ----------
   Akeep: like Facebook, a bell with a number. Tapping it lists who added, changed or deleted what, and when,
   and marks it all read. It is worked out from each entry's history (who changed what) and the Bin, so nothing
   extra is saved per change. Only "read up to" is saved, in my private people/<email>/me/bell, so both of my phones agree. */
let BELL = {};
const bellDoc = () => FB.doc(fs, 'households', HOUSEHOLD, 'people', myKey(), 'me', 'bell');
LISTENERS.push(unsubs => { BELL = {}; unsubs.push(FB.onSnapshot(bellDoc(), s => { BELL = {...(s.data() || {}), ok: true}; render(); }, e => console.warn('bell', e.code))); });
if (DEMO) try { BELL = {...JSON.parse(localStorage.getItem('rumah-demo:bell') || '{}'), ok: true}; } catch(e) {}
const BELL_TAB = {chores:'chores', rewards:'chores', wishes:'wishes', spend:'money', bills:'money', goals:'money', cats:'money', extras:'money', pocket:'money', tax:'tax', events:'plan', lists:'plan', dishes:'plan', upkeep:'house', notes:'home', members:'home'};
const BELL_KIND = {spend:'spending entry', upkeep:'house job', cats:'budget category', pocket:'pocket money entry'};
const BELL_WORD = {added:'added', changed:'updated', deleted:'deleted'};
// Before the first visit to the bell, the last 2 days count as new.
const bellSeen = () => BELL.seenAt || new Date(Date.now() - 2 * 864e5).toISOString();
const bellName = x => { x = x || {}; const t = x.title || x.name || x.merchant || x.text || x.note || ''; return String(t).replace(/\s+/g, ' ').trim().slice(0, 70); };
function bellItems(){ const me = meId(); if (!me) return [];
 const since = new Date(Date.now() - 14 * 864e5).toISOString(), out = [];
 TRACK.forEach(c => (S[c] || []).forEach(x => { if (x.ex) return; (x.hist || []).forEach(e => { if (e.by && e.by !== me && e.at && e.at > since) out.push({c, id: x.id, by: e.by, at: e.at, a: e.a, name: bellName(x)}); }); }));
 (S.trash || []).forEach(t => { if (t.by && t.by !== me && t.at && t.at > since && !(t.data && t.data.ex)) out.push({c: t.col, id: t.oid, by: t.by, at: t.at, a: 'deleted', name: bellName(t.data)}); });
 out.sort((p, q) => q.at.localeCompare(p.at));
 // Many quick edits to one entry by one person show once.
 const last = {}; return out.filter(i => { const k = i.c + '|' + i.id + '|' + i.by + '|' + i.a, prev = last[k]; last[k] = i.at; return !prev || Date.parse(prev) - Date.parse(i.at) > 30 * 60000; }).slice(0, 60); }
function bellUnread(){ if (kidMode() || !meId() || !BELL.ok) return 0; const s = bellSeen(); return bellItems().filter(i => i.at > s).length; }
const BELL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/></svg>';
function bellBtn(){ if (!meId()) return ''; const n = bellUnread();
 return '<button class="gear themeb bellb" data-act="bell" aria-label="'+(n ? n + ' new ' + (n === 1 ? 'change' : 'changes') : 'Changes by the family')+'">'+BELL_SVG+(n ? '<b class="bellc">'+(n > 99 ? '99+' : n)+'</b>' : '')+'</button>'; }
function bellMarkRead(){ const now = stampNow(); BELL = {...BELL, seenAt: now, ok: true};
 if (fs && mode === 'db') guard(FB.setDoc(bellDoc(), {seenAt: now}, {merge: true})); else try { localStorage.setItem('rumah-demo:bell', JSON.stringify({seenAt: now})); } catch(e) {}
 render(); }
function bellForm(){ const seen = bellSeen(), items = bellItems();
 const row = i => { const kind = (BELL_KIND[i.c] || BINCOL[i.c] || i.c).toLowerCase(), live = i.a !== 'deleted' && byId(i.c, i.id);
  return '<div class="row bellrow'+(i.at > seen ? ' unread' : '')+'"'+(live && BELL_TAB[i.c] ? ' role="button" tabindex="0" data-bell-go="'+esc(BELL_TAB[i.c])+'"' : '')+'>'+av(i.by)+'<div class="main"><div class="t">'+esc(mName(i.by))+' '+esc(BELL_WORD[i.a] || i.a)+' '+(/^[aeiou]/.test(kind) ? 'an ' : 'a ')+esc(kind)+'</div><div class="m">'+(i.name ? '"'+esc(i.name)+'" · ' : '')+esc(ago(i.at))+'</div></div></div>'; };
 const neu = items.filter(i => i.at > seen), old = items.filter(i => i.at <= seen);
 openSheet({title: 'What changed', body: items.length
  ? (neu.length ? '<div class="bellh">New</div>' + neu.map(row).join('') : '') + (old.length ? '<div class="bellh">Earlier</div>' + old.map(row).join('') : '') + '<p class="note">Changes by the family in the last 14 days. Deleted entries wait in the Bin for 30 days.</p>'
  : '<div class="empty"><b>Nothing new</b>When someone in the family adds, changes or deletes something, it shows here.</div>'});
 $('#sheetBody').querySelectorAll('[data-bell-go]').forEach(el => { const go = () => { closeSheet(); location.hash = el.dataset.bellGo; }; el.onclick = go; el.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } }; });
 if (neu.length || !BELL.seenAt) bellMarkRead(); }

/* ---------- boot ---------- */
ui.calMonth = ym(today()); route();
(async () => {
 if (DEMO) { mode = 'local'; COLS.forEach(c => { mem[c] = lsLoad(c); S[c] = Object.entries(mem[c]).map(([id,v]) => ({id, ...v})); }); try { myMoney = JSON.parse(localStorage.getItem('rumah-demo:mymoney') || '{}'); INBOX = JSON.parse(localStorage.getItem('rumah-demo:inbox') || '[]'); } catch(e) {} render(); if (window.RUMAH_DEMO && !S.members.length) loadExamples(); return; }
 if (!firebaseConfig.apiKey || /PASTE/.test(firebaseConfig.apiKey)) { mode = 'config'; return render(); }
 const V = 'https://www.gstatic.com/firebasejs/10.14.1/';
 try { const [a, au, st] = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-auth.js'), import(V + 'firebase-firestore.js')]); FB = {...a, ...au, ...st}; }
 catch(e) { $('#main').innerHTML = '<div class="card">'+empty('Could not load the app', 'Check your internet connection and open the app again.')+'</div>'; return; }
 const app = FB.initializeApp(firebaseConfig); fbApp = app;
 fs = FB.initializeFirestore(app, {localCache: FB.persistentLocalCache({tabManager: FB.persistentMultipleTabManager()}), ignoreUndefinedProperties: true});
 auth = FB.initializeAuth(app, {persistence: [FB.indexedDBLocalPersistence, FB.browserLocalPersistence], popupRedirectResolver: FB.browserPopupRedirectResolver});
 FB.getRedirectResult(auth).catch(e => toast(authMsg(e)));
 let unsubs = [], timer;
 FB.onAuthStateChanged(auth, u => { user = u; unsubs.forEach(f => f()); unsubs = []; clearTimeout(timer); COLS.forEach(c => S[c] = []); loaded = false; slow = false;
  if (!u) { mode = 'signin'; gTok = null; return render(); }
  if (googleClientId) loadGoogle().catch(() => {});
  mode = 'loading'; render(); timer = setTimeout(() => { slow = true; render(); }, 10000);
  myMoney = {}; PRIV.forEach(c => { SS[c] = []; SPv[c] = []; });
  const denied = e => { if (e.code === 'permission-denied') { mode = 'denied'; render(); } else if (!denied.said) { denied.said = true; toast('Lost connection to saved data. Reopen the app to try again.'); } };
  unsubs = [...PRIV.map(c => FB.onSnapshot(PC(c), s => { SPv[c] = s.docs.map(x => ({id: x.id, ...x.data()})); merge(c); render(); }, e => console.warn('private', c, e.code))),
   FB.onSnapshot(FB.doc(fs, 'households', HOUSEHOLD, 'people', myKey(), 'me', 'money'), s => { myMoney = s.data() || {}; render(); }, e => console.warn('money', e.code)),
   FB.onSnapshot(PC('inbox'), s => { const before = new Set(INBOX.map(x => x.id)), first = !inboxSeen; inboxSeen = true; INBOX = s.docs.map(x => ({id: x.id, ...x.data()})); const nw = first || !isLive() ? [] : INBOX.filter(x => !before.has(x.id)); if (nw.length === 1) toast('New payment ' + rm2(nw[0].amt) + (nw[0].to ? ' to ' + nw[0].to : ''), {icon: 'info', action: {label: 'Log', fn: () => logInbox(nw[0])}, ms: 10000}); else if (nw.length) toast(nw.length + ' new payments to log', {icon: 'info', ms: 10000}); render(); }, e => console.warn('inbox', e.code))];
  unsubs.push(...COLS.map(c => FB.onSnapshot(P(c), {includeMetadataChanges: true}, s => { const rows = s.docs.map(x => ({id: x.id, ...x.data()})); if (PRIV.includes(c)) { SS[c] = rows; merge(c); } else S[c] = rows; if (!s.metadata.fromCache) { loaded = true; slow = false; clearTimeout(timer); } if (mode === 'loading') mode = 'db'; render(); },
   denied)));
  LISTENERS.forEach(f => f(unsubs));
 });
})();
