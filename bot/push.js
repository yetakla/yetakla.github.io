/* Yetakla bildirishnomalari (Web Push), Duolingo uslubida.
   GitHub Actions har 15 daqiqada ishga tushiradi (tg-remind.yml). Vaqt — Toshkent (UTC+5).
   Turlar (foydalanuvchi Profil → Bildirishnomalar'da tanlaydi, users/{uid}.push):
     streak — tanlangan soatda, bugun dars qilinmagan bo'lsa
     quest  — 13:00 da, kunlik vazifalar tugallanmagan bo'lsa
     mist   — 13:00 da, vazifalar tugagan, lekin 3+ xato savol takrorlashni kutayotgan bo'lsa
     rank   — 12:00 va 18:00 da, haftalik reytingda kimdir o'tib ketgan bo'lsa (kuniga 1 marta)
     week   — yakshanba 19:00 da haftalik natija
   VAPID kalitlari birinchi ishga tushishda yaratiladi va Firestore meta/vapid ga yoziladi
   (faqat server o'qiy oladi). Ochiq kalit saytdagi push-key.json fayliga yoziladi. */
const fs = require("fs");
const path = require("path");

const SITE = "https://yetakla.github.io/";
const QUEST_H = 13, RANK_H = [12, 18], WEEK_H = 19;
const HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
const KEY_FILE = path.join(__dirname, "..", "push-key.json");

const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
function tashkent(now) {
  const d = new Date((now || Date.now()) + 5 * 3600e3);
  const mon = new Date(d); mon.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const y = new Date(d); y.setUTCDate(d.getUTCDate() - 1);
  return { day: ymd(d), hour: d.getUTCHours(), dow: d.getUTCDay(), week: ymd(mon), yday: ymd(y) };
}
const first = n => String(n || "").trim().split(/\s+/)[0].slice(0, 24);
const parse = s => { try { return JSON.parse(s || "{}"); } catch (e) { return {}; } };
const on = (p, k) => !p.t || p.t[k] !== false; // sukut bo'yicha hammasi yoqilgan

// Bugun dars qilinganmi va olov hozir qancha (kecha dars qilingan bo'lsa saqlanadi)
function streakInfo(s, T) {
  const did = s.lastDay === T.day;
  const alive = did || s.lastDay === T.yday || (s.lastDay && (s.freezes || 0) > 0 && s.streak > 0);
  return { did, streak: alive ? (s.streak || 0) : 0 };
}

function streakMsg(name, s, T) {
  const { did, streak } = streakInfo(s, T); if (did) return null;
  const n = name ? name + ", " : "";
  const late = T.hour >= 21 ? ` Kun tugashiga ${24 - T.hour} soat qoldi.` : "";
  if (streak > 0) return { t: `🔥 ${streak} kunlik olovingiz o'chmasin!`, b: `${n}bugun hali dars qilmadingiz. 5 daqiqalik bitta dars yetarli.${late}`, tag: "streak" };
  const q = [
    { t: "🐦 Bilag'on sizni kutyapti", b: `${n}bugun bitta dars bilan yangi olov yoqamizmi? Atigi 5 daqiqa.` },
    { t: "📚 5 daqiqa vaqtingiz bormi?", b: `${n}kichik qadamlar katta natija beradi. Bugungi darsni boshlang!` },
    { t: "⚡ Bugungi XP hali 0", b: `${n}bitta dars bilan kunlik maqsadga yaqinlashing.` }
  ];
  return Object.assign({ tag: "streak" }, q[(+T.day.slice(8)) % q.length]);
}

function questMsg(name, s, T, p) {
  const q = s.quests, n = name ? name + ", " : "";
  if (on(p, "quest")) {
    if (!q || q.day !== T.day) return { t: "🎯 Bugungi 3 ta vazifa tayyor", b: `${n}har biri uchun +10 🪙, hammasi uchun yana +20 bonus.`, tag: "quest" };
    const left = (q.ids || []).filter(id => !(q.got || {})[id]).length;
    if (left > 0) return { t: `🎯 ${left} ta vazifa qoldi`, b: `${n}bugun tugatsangiz, +20 🪙 bonus olasiz.`, tag: "quest" };
  }
  if (on(p, "mist")) {
    const due = Object.values(s.pool || {}).filter(x => x && (!x.day || x.day <= T.day)).length;
    if (due >= 3) return { t: "🔁 Xatolar ustida ishlash vaqti", b: `${due} ta savol takrorlashni kutmoqda. Har to'g'ri javob +1 ❤️ beradi.`, tag: "mist" };
  }
  return null;
}

function weekMsg(name, s, T, rank) {
  const xp = s.week === T.week ? Math.round(s.weekXp || 0) : 0, { streak } = streakInfo(s, T);
  if (!xp) return { t: "📊 Yangi hafta ertaga boshlanadi", b: `${name ? name + ", b" : "B"}u hafta XP to'planmadi. Dushanbadan yangi reytingda birinchilardan bo'ling!`, tag: "week" };
  return { t: "📊 Haftalik natijangiz", b: `${xp} XP${rank ? ` · ${rank}-o'rin` : ""}${streak ? ` · 🔥 ${streak} kun` : ""}. Ertaga yangi hafta — natijani oshiramiz!`, tag: "week" };
}

// Qaysi bosqichlar hozir bajarilishi kerak (o'tib ketgan bo'lsa ham 1 soat ichida yetib olamiz)
function dueSlots(T, done) {
  const out = [], fresh = h => T.hour >= h && T.hour - h <= 1;
  for (const h of HOURS) if (fresh(h)) out.push({ key: `${T.day}:s${h}`, kind: "streak", h });
  if (fresh(QUEST_H)) out.push({ key: `${T.day}:q`, kind: "quest" });
  for (const h of RANK_H) if (fresh(h)) out.push({ key: `${T.day}:r${h}`, kind: "rank" });
  if (T.dow === 0 && fresh(WEEK_H)) out.push({ key: `${T.day}:w`, kind: "week" });
  return out.filter(x => !done[x.key]);
}

async function run({ db, FieldValue, send, now, log = console.log, writeKeyFile = true, webpush }) {
  const T = tashkent(now);
  // 1) VAPID kalitlari
  const vref = db.doc("meta/vapid"), vs = await vref.get();
  let vapid = vs.exists ? vs.data() : null;
  if (!vapid || !vapid.pub || !vapid.priv) {
    const k = webpush.generateVAPIDKeys(); vapid = { pub: k.publicKey, priv: k.privateKey };
    await vref.set(Object.assign({ at: FieldValue.serverTimestamp() }, vapid));
    log("yangi VAPID kalitlari yaratildi");
  }
  if (writeKeyFile) {
    const want = JSON.stringify({ key: vapid.pub }) + "\n";
    if (!fs.existsSync(KEY_FILE) || fs.readFileSync(KEY_FILE, "utf8") !== want) { fs.writeFileSync(KEY_FILE, want); log("push-key.json yangilandi"); }
  }
  webpush.setVapidDetails("https://yetakla.github.io", vapid.pub, vapid.priv);

  // 2) Bosqichlar
  const mref = db.doc("meta/push"), ms = await mref.get(), meta = ms.exists ? ms.data() : {};
  const done = {}; for (const k in meta.done || {}) if (k.startsWith(T.day)) done[k] = 1; // eski kunlarni tozalash
  const slots = dueSlots(T, done);
  meta.done = done;
  if (!slots.length) { await mref.set(meta); return { sent: 0, slots: [] }; }

  let all = null, board = null;
  const usersOn = async () => all || (all = (await db.collection("users").where("push.on", "==", true).get()).docs);
  const getBoard = async () => {
    if (board) return board;
    const snap = await db.collection("boards").doc(T.week).collection("users").orderBy("wxp", "desc").limit(200).get();
    board = snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
    return board;
  };
  let sent = 0;
  const deliver = async (doc, msg) => {
    const p = doc.data().push || {}, subs = Array.isArray(p.subs) ? p.subs : [];
    const payload = JSON.stringify({ t: msg.t, b: msg.b, tag: msg.tag, u: SITE + "?from=push&k=" + msg.tag });
    const keep = [];
    for (const sub of subs) {
      try { await send(sub, payload, { TTL: 4 * 3600, urgency: "normal" }); sent++; keep.push(sub); }
      catch (e) {
        if (e && (e.statusCode === 404 || e.statusCode === 410)) log("obuna eskirgan, o'chirildi", doc.id);
        else { keep.push(sub); log("yuborishda xato", doc.id, e && (e.statusCode || e.message)); }
      }
    }
    if (keep.length !== subs.length) await doc.ref.set({ push: { subs: keep, on: keep.length > 0 } }, { merge: true });
  };

  meta.rank = meta.rank && meta.rank.week === T.week ? meta.rank : { week: T.week, r: {}, sent: {} };
  for (const slot of slots) {
    try {
      if (slot.kind === "streak") {
        const docs = (await usersOn()).filter(d => (d.data().push || {}).h === slot.h);
        for (const d of docs) {
          const p = d.data().push || {}; if (!on(p, "streak")) continue;
          const msg = streakMsg(first(d.data().name), parse(d.data().s), T); if (msg) await deliver(d, msg);
        }
      } else if (slot.kind === "quest") {
        for (const d of await usersOn()) {
          const p = d.data().push || {}; if (Math.abs((p.h || 20) - QUEST_H) <= 1) continue; // o'sha payt baribir eslatma oladi
          const msg = questMsg(first(d.data().name), parse(d.data().s), T, p); if (msg) await deliver(d, msg);
        }
      } else if (slot.kind === "rank") {
        const rows = await getBoard(), pos = {}; rows.forEach((r, i) => { pos[r.id] = i + 1; });
        const prev = meta.rank.r || {};
        for (const d of await usersOn()) {
          const p = d.data().push || {}, me = pos[d.id]; if (!me || !on(p, "rank")) continue;
          if (prev[d.id] && me > prev[d.id] && meta.rank.sent[d.id] !== T.day) {
            const above = rows[me - 2];
            const msg = { t: `🏆 ${above ? first(above.name) + " sizdan o'tib ketdi!" : "Reytingda pastga tushdingiz"}`, b: `Endi ${me}-o'rindasiz. Bitta dars bilan joyingizni qaytarib oling!`, tag: "rank" };
            await deliver(d, msg); meta.rank.sent[d.id] = T.day;
          }
        }
        const r = {}; rows.forEach((x, i) => { r[x.id] = i + 1; }); meta.rank.r = r;
      } else if (slot.kind === "week") {
        const rows = await getBoard(), pos = {}; rows.forEach((r, i) => { pos[r.id] = i + 1; });
        for (const d of await usersOn()) {
          const p = d.data().push || {}; if (!on(p, "week")) continue;
          await deliver(d, weekMsg(first(d.data().name), parse(d.data().s), T, pos[d.id]));
        }
      }
      done[slot.key] = 1;
    } catch (e) { log("bosqich xatosi", slot.key, e.message); }
  }
  await mref.set(meta);
  log("bildirishnoma yuborildi:", sent, "bosqichlar:", slots.map(s => s.key).join(","));
  return { sent, slots: slots.map(s => s.key) };
}

module.exports = { run, tashkent, streakMsg, questMsg, weekMsg, dueSlots, streakInfo };

if (require.main === module) {
  const SA = process.env.FIREBASE_SA;
  if (!SA) { console.log("FIREBASE_SA yo'q — o'tkazib yuborildi"); process.exit(0); }
  const admin = require("firebase-admin"), webpush = require("web-push");
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(SA)) });
  run({ db: admin.firestore(), FieldValue: admin.firestore.FieldValue, webpush, send: (sub, body, opt) => webpush.sendNotification(sub, body, opt) })
    .catch(e => { console.error(e); process.exit(1); });
}
