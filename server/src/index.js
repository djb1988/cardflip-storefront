import { SCENES, promptFor } from './scenes.js';
import { SETTINGS } from './settings.js';
import { TABLES } from './tables.js';

const DAY = 86400e3, enc = new TextEncoder();
const now = () => Date.now(), today = () => new Date().toISOString().slice(0, 10);
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const rand = (n = 16) => hex(crypto.getRandomValues(new Uint8Array(n)));
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function hmac(key, s) { const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, enc.encode(s))); }
function b64(buf) { const u = new Uint8Array(buf); if (u.toBase64) return u.toBase64(); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }
function unb64(s) { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }

class Stop extends Error { constructor(status, code, text) { super(text); this.status = status; this.code = code; } }
const BY_HAND = 'You can still use the photo form on our home page, and a person makes your preview within 24 hours.';

let secretMemo;
async function secret(env) {
  if (secretMemo) return secretMemo;
  await env.DB.prepare("INSERT OR IGNORE INTO settings(k,v) VALUES('secret',?)").bind(rand(32)).run();
  return (secretMemo = (await env.DB.prepare("SELECT v FROM settings WHERE k='secret'").first()).v);
}
// Adds to a daily count and says whether it is still inside the limit.
async function take(env, k, limit, n = 1) {
  const r = await env.DB.prepare('INSERT INTO counts(day,k,n) VALUES(?1,?2,?3) ON CONFLICT(day,k) DO UPDATE SET n=n+?3 RETURNING n').bind(today(), k, n).first();
  return r.n <= limit;
}
const giveBack = (env, k) => env.DB.prepare('UPDATE counts SET n=MAX(n-1,0) WHERE day=? AND k=?').bind(today(), k).run();

// Who is asking: a member (after log in) or a visitor (a random key kept in their own browser).
async function who(req, env) {
  const t = (req.headers.get('authorization') || '').replace(/^Bearer /, ''), v = req.headers.get('x-visitor') || '';
  const visitor = /^[a-f0-9]{32,64}$/.test(v) ? 'v:' + (await sha(v)) : null;
  if (/^[a-f0-9]{64}$/.test(t)) {
    const u = await env.DB.prepare('SELECT u.id,u.email FROM sessions s JOIN users u ON u.id=s.user WHERE s.hash=? AND s.expires>?').bind(await sha(t), now()).first();
    if (u) return { owner: 'u:' + u.id, visitor, user: u, session: await sha(t) };
  }
  if (!visitor) throw new Stop(401, 'visitor', 'Please reload the page and try again.');
  return { owner: visitor, visitor, user: null };
}
async function ipKey(req, env) { return 'ip:' + (await hmac(await secret(env), today() + (req.headers.get('cf-connecting-ip') || '0'))).slice(0, 20); }

async function google(env, model, parts, config) {
  const r = await fetch(`${env.GOOGLE_BASE || 'https://generativelanguage.googleapis.com'}/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GOOGLE_AI_KEY || '' },
    body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: config }), signal: AbortSignal.timeout(70000),
  });
  if (!r.ok) { console.log('google', model, r.status, (await r.text()).slice(0, 300)); throw new Stop(503, 'busy', 'Our picture maker is taking a break. ' + BY_HAND); }
  return (await r.json()).candidates?.[0]?.content?.parts || [];
}
async function ask(env, question, images) {
  const parts = await google(env, env.CHECK_MODEL, [{ text: question }, ...images.map((i) => ({ inlineData: { mimeType: i.type, data: i.data } }))], { responseMimeType: 'application/json', temperature: 0 });
  try { return JSON.parse(parts.map((p) => p.text || '').join('')); } catch { return null; }
}
async function draw(env, scene, photo) {
  if (env.ENGINE === 'cloudflare') {
    const small = (await env.IMAGES.input(new Blob([unb64(photo.data)]).stream()).transform({ width: 500, height: 500, fit: 'scale-down' }).output({ format: 'image/jpeg' })).response();
    const f = new FormData(); f.append('prompt', promptFor(scene)); f.append('input_image_0', new Blob([await small.arrayBuffer()], { type: 'image/jpeg' })); f.append('width', '960'); f.append('height', '1280');
    const form = new Response(f), out = await env.AI.run('@cf/black-forest-labs/flux-2-klein-4b', { multipart: { body: form.body, contentType: form.headers.get('content-type') } });
    return { data: out.image, type: 'image/jpeg' };
  }
  const parts = await google(env, env.IMAGE_MODEL, [{ text: promptFor(scene) }, { inlineData: { mimeType: photo.type, data: photo.data } }], { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '3:4' } });
  const p = parts.find((x) => x.inlineData?.data && !x.thought); if (!p) return null;
  return { data: p.inlineData.data, type: p.inlineData.mimeType || 'image/png' };
}
const imageBudget = (env) => take(env, 'images', +env.IMAGES_PER_DAY);

async function make(req, env) {
  if (env.OPEN !== 'yes') throw new Stop(503, 'closed', 'Instant pictures are closed right now. ' + BY_HAND);
  if (+(req.headers.get('content-length') || 0) > 5.5e6) throw new Stop(413, 'big', 'That photo is too large. Please pick one under 5 MB.');
  const me = await who(req, env), f = await req.formData(), file = f.get('photo'), scene = String(f.get('scene') || ''), pet = String(f.get('pet') || '').replace(/[<>\u0000-\u001f]/g, '').slice(0, 40);
  if (f.get('website')) throw new Stop(400, 'form', 'Please reload the page and try again.');
  if (!Object.hasOwn(SCENES, scene)) throw new Stop(400, 'scene', 'Please pick a scene.');
  if (!file || typeof file === 'string' || file.size < 2000) throw new Stop(400, 'photo', 'Please add a photo of your pet.');
  if (file.size > 5e6) throw new Stop(413, 'big', 'That photo is too large. Please pick one under 5 MB.');
  const buf = await file.arrayBuffer(), m = new Uint8Array(buf, 0, 4), type = m[0] === 0xff && m[1] === 0xd8 ? 'image/jpeg' : m[0] === 0x89 && m[1] === 0x50 ? 'image/png' : null;
  if (!type) throw new Stop(400, 'photo', 'That file isn’t a JPG or PNG photo. Please pick another one.');

  // Limits first, before anything that costs money.
  const mine = 'who:' + me.owner, ip = await ipKey(req, env), limit = +(me.user ? env.PER_MEMBER : env.PER_VISITOR);
  if (!(await take(env, mine, limit))) throw new Stop(429, 'limit', 'You’ve used today’s free tries. Come back tomorrow. ' + BY_HAND);
  if (!(await take(env, ip, +env.PER_MEMBER * 2))) { await giveBack(env, mine); throw new Stop(429, 'limit', 'Today’s free tries from your connection are used up. ' + BY_HAND); }
  if (!(await take(env, 'checks', +env.IMAGES_PER_DAY * 6))) { await giveBack(env, mine); throw new Stop(503, 'full', 'Today’s free pictures are all taken. ' + BY_HAND); }
  const photo = { data: b64(buf), type };
  try {
    const c = await ask(env, 'Look at this photo. Answer only JSON: {"pet": is a real pet animal (dog, cat, rabbit, bird, horse or similar) clearly visible with its face, true or false, "bad": does it show nudity, sexual content, cruelty or a dead or badly hurt animal, true or false}', [photo]);
    if (!c || c.bad !== false) throw new Stop(422, 'photo', 'We can’t use that photo. Please pick a clear one of your pet.');
    if (c.pet !== true) throw new Stop(422, 'photo', 'We can’t see a pet’s face in that photo. Please pick a clear one, face toward the camera.');
    if (!(await imageBudget(env))) throw new Stop(503, 'full', 'Today’s free pictures are all taken. ' + BY_HAND);
    let pic = await draw(env, scene, photo);
    // The automatic check: same animal, natural body. One new try if it fails, when today's budget allows.
    const judge = async (p) => (p ? await ask(env, 'Photo 1 is a real pet. Photo 2 is an AI picture meant to show the same animal in costume or in a funny place. An impossibly long body or a giant size is intended. Answer only JSON: {"same": does the face, coat color and markings in photo 2 match the animal in photo 1, true or false, "body": is the anatomy free of extra or missing heads, legs, eyes or tails, true or false, "clean": is it free of people, readable words, logos, nudity and gore, true or false}', [photo, p]) : null);
    let j = await judge(pic);
    if (!(j && j.same && j.body && j.clean) && (await imageBudget(env))) { const again = await draw(env, scene, photo), k = await judge(again); if (again && k && k.clean && (!j || !j.clean || +k.same + +k.body >= +j.same + +j.body)) { pic = again; j = k; } }
    if (!pic || !j || !j.clean) throw new Stop(502, 'miss', 'That one didn’t come out right, so we’re not showing it. Try another photo or scene. This try didn’t count.');

    const id = rand(16), bytes = unb64(pic.data), life = 30 * DAY, ttl = { expirationTtl: life / 1000 };
    await env.FILES.put('full:' + id, bytes, { ...ttl, metadata: { type: pic.type } });
    await env.FILES.put('view:' + id, await watermark(env, bytes), { ...ttl, metadata: { type: 'image/jpeg' } });
    await env.DB.prepare("INSERT INTO pics(id,owner,scene,pet,status,created,expires) VALUES(?,?,?,?,'ready',?,?)").bind(id, me.owner, scene, pet, now(), now() + life).run();
    return { id, scene, pet, sure: !!(j.same && j.body), left: Math.max(0, limit - (await used(env, mine))) };
  } catch (e) { await giveBack(env, mine); throw e; }
}
const used = async (env, k) => (await env.DB.prepare('SELECT n FROM counts WHERE day=? AND k=?').bind(today(), k).first())?.n || 0;

// The unpaid view is small and has the mark drawn into it, so the clean file never leaves the server before payment.
async function watermark(env, bytes) {
  const mark = await env.FILES.get('mark', 'stream') || new Response(unb64(MARK)).body;
  const out = await env.IMAGES.input(new Blob([bytes]).stream()).transform({ width: 640 }).draw(env.IMAGES.input(mark), { repeat: true, opacity: 0.55 }).output({ format: 'image/jpeg', quality: 78 });
  return out.response().arrayBuffer();
}

async function myPic(env, me, id) {
  const p = /^[a-f0-9]{32}$/.test(id) ? await env.DB.prepare('SELECT * FROM pics WHERE id=? AND expires>?').bind(id, now()).first() : null;
  if (!p || (p.owner !== me.owner && p.owner !== me.visitor)) throw new Stop(404, 'gone', 'We can’t find that picture. It may have been deleted.');
  return p;
}
async function image(env, id, kind) {
  const { value, metadata } = await env.FILES.getWithMetadata(kind + ':' + id, 'stream'); if (!value) throw new Stop(404, 'gone', 'That picture isn’t stored any more.');
  return new Response(value, { headers: { 'content-type': metadata?.type || 'image/png', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
}
async function me_(env, me) {
  const pics = (await env.DB.prepare('SELECT id,scene,pet,paid,created,expires FROM pics WHERE owner IN (?,?) AND expires>? ORDER BY created DESC LIMIT 60').bind(me.owner, me.visitor || '-', now()).all()).results;
  const c = (await env.DB.prepare('SELECT SUM(n) n FROM credits WHERE owner IN (?,?)').bind(me.owner, me.visitor || '-').first())?.n || 0;
  const first = !pics.some((p) => p.paid);
  return { email: me.user?.email || null, credits: c, pics, open: env.OPEN === 'yes', offer: { link: first ? env.LINK_FIRST : env.LINK_MORE, price: first ? '$2.99' : '$3.99', three: env.LINK_THREE } };
}

async function mail(env, to, subject, text) {
  const r = await fetch(`${env.RESEND_BASE || 'https://api.resend.com'}/emails`, { method: 'POST', headers: { authorization: 'Bearer ' + (env.RESEND_KEY || ''), 'content-type': 'application/json' }, body: JSON.stringify({ from: env.MAIL_FROM, to: [to], reply_to: 'contact@getcardflip.com', subject, text }) });
  if (!r.ok) console.log('mail', r.status, (await r.text()).slice(0, 200)); return r.ok;
}
const cleanEmail = (s) => { const e = String(s || '').trim().toLowerCase(); if (e.length > 200 || !/^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/.test(e)) throw new Stop(400, 'email', 'That email address doesn’t look right.'); return e; };
async function sendCode(req, env) {
  const email = cleanEmail((await req.json()).email), key = await secret(env);
  if (!(await take(env, 'code:' + (await hmac(key, email)).slice(0, 20), 5)) || !(await take(env, 'c' + (await ipKey(req, env)), 10))) throw new Stop(429, 'limit', 'Too many codes for today. Please try again tomorrow.');
  if (!(await take(env, 'codes', +env.CODES_PER_DAY))) throw new Stop(503, 'full', 'We can’t send more codes today. Your picture stays in this browser.');
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0');
  await env.DB.prepare('INSERT INTO codes(email,hash,expires,tries) VALUES(?1,?2,?3,0) ON CONFLICT(email) DO UPDATE SET hash=?2,expires=?3,tries=0').bind(email, await hmac(key, email + code), now() + 6e5).run();
  if (!(await mail(env, email, `${code} is your Cardflip code`, `Your Cardflip code is ${code}\n\nType it on getcardflip.com to log in. It works for 10 minutes.\n\nIf you didn’t ask for it, ignore this email.`))) throw new Stop(502, 'mail', 'We couldn’t send the code. Please try again in a minute.');
  return { sent: true };
}
async function login(req, env) {
  const b = await req.json(), email = cleanEmail(b.email), code = String(b.code || '').replace(/\D/g, '');
  // Counts the try before comparing, so guesses sent at the same time can't share one.
  const c = await env.DB.prepare('UPDATE codes SET tries=tries+1 WHERE email=? AND expires>? AND tries<5 RETURNING hash').bind(email, now()).first();
  if (!c || !same(c.hash, await hmac(await secret(env), email + code))) throw new Stop(401, 'code', 'That code is wrong or too old. Check it, or ask for a new one.');
  await env.DB.prepare('DELETE FROM codes WHERE email=?').bind(email).run();
  await env.DB.prepare('INSERT OR IGNORE INTO users(id,email,created) VALUES(?,?,?)').bind(rand(12), email, now()).run();
  const u = await env.DB.prepare('SELECT id,email FROM users WHERE email=?').bind(email).first(), t = rand(32), v = req.headers.get('x-visitor') || '';
  const jobs = [env.DB.prepare('INSERT INTO sessions(hash,user,expires) VALUES(?,?,?)').bind(await sha(t), u.id, now() + 60 * DAY)];
  if (/^[a-f0-9]{32,64}$/.test(v)) { // what this browser made as a visitor moves into the account
    const from = 'v:' + (await sha(v)), to = 'u:' + u.id;
    jobs.push(env.DB.prepare('UPDATE pics SET owner=? WHERE owner=?').bind(to, from),
      env.DB.prepare('INSERT INTO credits(owner,n) SELECT ?1,n FROM credits WHERE owner=?2 ON CONFLICT(owner) DO UPDATE SET n=n+excluded.n').bind(to, from),
      env.DB.prepare('DELETE FROM credits WHERE owner=?').bind(from));
  }
  await env.DB.batch(jobs);
  return { token: t, email: u.email };
}

async function erase(env, ids) { await Promise.all(ids.flatMap((i) => [env.FILES.delete('full:' + i), env.FILES.delete('view:' + i)])); }
async function keepLonger(env, id) { // paid pictures stay a year
  const { value, metadata } = await env.FILES.getWithMetadata('full:' + id, 'arrayBuffer'); if (!value) return false;
  await env.FILES.put('full:' + id, value, { expirationTtl: 365 * 86400, metadata }); return true;
}
async function unlock(env, me, id) {
  const p = await myPic(env, me, id); if (p.paid) return { ok: true };
  if (!(await keepLonger(env, id))) throw new Stop(404, 'gone', 'That picture isn’t stored any more. Your paid picture is still there to use.');
  const c = await env.DB.prepare('UPDATE credits SET n=n-1 WHERE owner=(SELECT owner FROM credits WHERE owner IN (?,?) AND n>0 LIMIT 1) RETURNING n').bind(me.owner, me.visitor || '-').first();
  if (!c) throw new Stop(402, 'pay', 'There’s no paid picture left to use.');
  await env.DB.prepare('UPDATE pics SET paid=1,expires=? WHERE id=?').bind(now() + 365 * DAY, id).run(); return { ok: true };
}
const linkSig = async (env, id) => (await hmac(await secret(env), 'download:' + id)).slice(0, 40);

async function stripe(req, env, ctx) {
  const raw = await req.text(), h = Object.fromEntries((req.headers.get('stripe-signature') || '').split(',').map((x) => x.split('=')).filter((x) => x[0] === 't')), sigs = (req.headers.get('stripe-signature') || '').split(',').filter((x) => x.startsWith('v1=')).map((x) => x.slice(3));
  if (!env.STRIPE_WEBHOOK_SECRET || !h.t || Math.abs(now() / 1000 - +h.t) > 300) throw new Stop(400, 'sig', 'bad signature');
  const good = await hmac(env.STRIPE_WEBHOOK_SECRET, h.t + '.' + raw); if (!sigs.some((s) => same(s, good))) throw new Stop(400, 'sig', 'bad signature');
  const ev = JSON.parse(raw), s = ev.data?.object || {};
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(ev.type) || s.payment_status !== 'paid') return { ignored: true };
  const deal = JSON.parse(env.LINK_IDS || '{}')[s.payment_link]; if (!deal) return { ignored: true }; // one of the shop's other links
  const id = String(s.client_reference_id || ''), email = s.customer_details?.email || null, short = s.currency !== 'usd' || s.amount_total < deal.cents;
  const p = /^[a-f0-9]{32}$/.test(id) ? await env.DB.prepare('SELECT * FROM pics WHERE id=?').bind(id).first() : null;
  const result = short || !p ? 'NEEDS A PERSON' : p.paid ? 'credited' : 'unlocked', jobs = [env.DB.prepare('INSERT INTO payments(id,pic,link,amount,email,result,created) VALUES(?,?,?,?,?,?,?)').bind(s.id, id, s.payment_link, s.amount_total, email, result, now())];
  if (p && !short) {
    const extra = p.paid ? deal.n : deal.n - 1;
    if (!p.paid) jobs.push(env.DB.prepare('UPDATE pics SET paid=1,expires=? WHERE id=?').bind(now() + 365 * DAY, id));
    if (extra) jobs.push(env.DB.prepare('INSERT INTO credits(owner,n) SELECT owner,?2 FROM pics WHERE id=?1 ON CONFLICT(owner) DO UPDATE SET n=n+?2').bind(id, extra));
  }
  // The payment and the unlock are saved together, once. If the file or the email then fails, we answer with an error, Stripe
  // calls again, and only the unfinished part runs.
  let first = p; try { await env.DB.batch(jobs); } catch (e) {
    if (!/UNIQUE/i.test(e.message)) throw e;
    const old = await env.DB.prepare('SELECT result,sent FROM payments WHERE id=?').bind(s.id).first(); if (old?.sent) return { repeat: true };
    first = { ...p, paid: old.result === 'credited' ? 1 : 0 };
  }
  let told = true;
  if (p && !short && (await keepLonger(env, id))) {
    if (email) told = await mail(env, email, 'Your Cardflip picture is ready', `Thank you! Here is your finished picture, without the watermark:\n${env.SITE}/instant/#get=${id}.${await linkSig(env, id)}\n\nThe link is private and works for a year. ${deal.n > 1 ? `You also have ${first.paid ? deal.n : deal.n - 1} more pictures to use on getcardflip.com, in the same browser or after you log in there.\n\n` : ''}Something off? Reply to this email. We remake it free, and refund you if we still can’t get it right.\n\nCardflip`);
  } else told = await mail(env, 'contact@getcardflip.com', 'PAID, NEEDS A PERSON: instant picture', `Stripe checkout ${s.id} was paid, but the picture or the amount didn’t match.\nReference: ${id.slice(0, 60)}\nLook it up in Stripe, then send the picture or refund it.`);
  if (!told) throw new Stop(502, 'mail', 'email not sent yet');
  await env.DB.prepare('UPDATE payments SET sent=1 WHERE id=?').bind(s.id).run();
  return { ok: true };
}

async function route(req, env, ctx) {
  const url = new URL(req.url), [, , a, b, c] = url.pathname.split('/'), M = req.method;
  if (!url.pathname.startsWith('/api/')) throw new Stop(404, 'none', 'Nothing here.');
  if (a === 'stripe' && M === 'POST') return stripe(req, env, ctx);
  if (a === 'health') return { ok: true, open: env.OPEN === 'yes', google: !!env.GOOGLE_AI_KEY, mail: !!env.RESEND_KEY, stripe: !!env.STRIPE_WEBHOOK_SECRET };
  if (a === 'shared' && M === 'GET') { if (!/^[a-f0-9]{32}$/.test(b || '') || !same(String(c || ''), await linkSig(env, b))) throw new Stop(404, 'gone', 'That link isn’t right.'); const p = await env.DB.prepare('SELECT paid FROM pics WHERE id=?').bind(b).first(); if (!p?.paid) throw new Stop(404, 'gone', 'We can’t find that picture.'); return image(env, b, 'full'); }
  if (a === 'code' && M === 'POST') return sendCode(req, env);
  if (a === 'login' && M === 'POST') return login(req, env);
  if (a === 'make' && M === 'POST') return make(req, env);
  const me = await who(req, env);
  if (a === 'me' && M === 'GET') return me_(env, me);
  if (a === 'logout' && M === 'POST') { if (me.session) await env.DB.prepare('DELETE FROM sessions WHERE hash=?').bind(me.session).run(); return { ok: true }; }
  if (a === 'me' && M === 'DELETE') {
    const ids = (await env.DB.prepare('SELECT id FROM pics WHERE owner IN (?,?)').bind(me.owner, me.visitor || '-').all()).results.map((x) => x.id); await erase(env, ids);
    const jobs = [env.DB.prepare('DELETE FROM pics WHERE owner IN (?,?)').bind(me.owner, me.visitor || '-'), env.DB.prepare('DELETE FROM credits WHERE owner IN (?,?)').bind(me.owner, me.visitor || '-')];
    if (me.user) jobs.push(env.DB.prepare('DELETE FROM sessions WHERE user=?').bind(me.user.id), env.DB.prepare('DELETE FROM codes WHERE email=?').bind(me.user.email), env.DB.prepare('DELETE FROM users WHERE id=?').bind(me.user.id));
    await env.DB.batch(jobs); return { ok: true };
  }
  if (a === 'pic' && b) {
    if (M === 'DELETE') { await myPic(env, me, b); await erase(env, [b]); await env.DB.prepare('DELETE FROM pics WHERE id=?').bind(b).run(); return { ok: true }; }
    if (M === 'POST' && c === 'unlock') return unlock(env, me, b);
    if (M === 'GET') { const p = await myPic(env, me, b); if (c === 'full' && !p.paid) throw new Stop(402, 'pay', 'This one isn’t paid for yet.'); return image(env, b, c === 'full' ? 'full' : 'view'); }
  }
  throw new Stop(404, 'none', 'Nothing here.');
}

// Makes the tables the first time this server runs, so setting it up needs no separate step.
let ready; const tables = (env) => (ready ||= env.DB.batch(TABLES.map((t) => env.DB.prepare(t))).catch((e) => { ready = null; throw e; }));

export default {
  async fetch(req, bound, ctx) {
    const env = { ...SETTINGS, ...bound };
    const from = req.headers.get('origin') || '', okay = from === env.SITE, cors = okay ? { 'access-control-allow-origin': from, vary: 'origin', 'access-control-allow-headers': 'authorization,content-type,x-visitor', 'access-control-allow-methods': 'GET,POST,DELETE', 'access-control-max-age': '86400' } : { vary: 'origin' };
    if (req.method === 'OPTIONS') return new Response(null, { status: okay ? 204 : 403, headers: cors });
    let r;
    try { await tables(env); const x = await route(req, env, ctx); r = x instanceof Response ? x : Response.json(x); }
    catch (e) { if (!(e instanceof Stop)) console.log('error', e.stack || e); r = Response.json({ code: e.code || 'error', message: e instanceof Stop ? e.message : 'Something went wrong on our side. ' + BY_HAND }, { status: e instanceof Stop ? e.status : 500 }); }
    r = new Response(r.body, r); for (const [k, v] of Object.entries(cors)) r.headers.set(k, v); return r;
  },
  async scheduled(_, bound) {
    const env = { ...SETTINGS, ...bound }; await tables(env);
    const old = (await env.DB.prepare('SELECT id FROM pics WHERE expires<? LIMIT 400').bind(now()).all()).results.map((x) => x.id);
    for (let i = 0; i < old.length; i += 20) await erase(env, old.slice(i, i + 20));
    await env.DB.batch([env.DB.prepare('DELETE FROM pics WHERE expires<?').bind(now()), env.DB.prepare('DELETE FROM codes WHERE expires<?').bind(now()), env.DB.prepare('DELETE FROM payments WHERE created<?').bind(now() - 365 * DAY), env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(now()), env.DB.prepare('DELETE FROM counts WHERE day<?').bind(new Date(now() - 2 * DAY).toISOString().slice(0, 10))]);
  },
};
const MARK = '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';
