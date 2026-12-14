/* Yetakla bildirishnomalari (Web Push), Duolingo uslubida.
   GitHub Actions ishga tushiradi (tg-remind.yml: cron + tashqi cron'dan repository_dispatch). Vaqt — Toshkent (UTC+5).
   Turlar (foydalanuvchi Profil → Bildirishnomalar'da tanlaydi, users/{uid}.push):
     streak — tanlangan soatda, bugun dars qilinmagan bo'lsa
     quest  — 13:00 da, kunlik vazifalar tugallanmagan bo'lsa
     mist   — 13:00 da, vazifalar tugagan, lekin 3+ xato savol takrorlashni kutayotgan bo'lsa
     rank   — 10:00–22:00 oralig'ida (har ~2 soatda tekshiriladi), kimdir o'tib ketsa (kuniga 1 marta)
     week   — yakshanba 19:00 da haftalik natija
   VAPID kalitlari birinchi ishga tushishda yaratiladi va Firestore meta/vapid ga yoziladi
   (faqat server o'qiy oladi). Ochiq kalit saytdagi push-key.json fayliga yoziladi. */
const fs = require("fs");
const path = require("path");

const SITE = "https://yetakla.github.io/";
const QUEST_H = 13, WEEK_H = 19;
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

// GitHub'ning rejali ishga tushishi kechikishi mumkin, shuning uchun "oyna" mantig'i:
// ish qachon ishga tushsa ham, vaqti kelgan va bugun hali yuborilmagan eslatmalar yuboriladi.
const RANK_FROM = 10, RANK_TO = 22, RANK_EVERY = 2, LAST_H = 23;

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
  if (T.hour < 7) return { sent: 0 }; // tunda hech narsa yubormaymiz

  // 2) Holat: kim bugun nima olgan
  const mref = db.doc("meta/push"), ms = await mref.get(), meta = ms.exists ? ms.data() : {};
  const sentAll = meta.sent || {};
  meta.rank = meta.rank && meta.rank.week === T.week ? meta.rank : { week: T.week, r: {}, at: "" };
  const users = (await db.collection("users").where("push.on", "==", true).get()).docs;
  let board = null;
  const getBoard = async () => {
    if (board) return board;
    const snap = await db.collection("boards").doc(T.week).collection("users").orderBy("wxp", "desc").limit(200).get();
    return (board = snap.docs.map(d => Object.assign({ id: d.id }, d.data())));
  };
  const rankDue = T.hour >= RANK_FROM && T.hour <= RANK_TO && (!meta.rank.at || meta.rank.at < `${T.day}:${pad(T.hour - RANK_EVERY + 1)}`);
  const weekDue = T.dow === 0 && T.hour >= WEEK_H && T.hour <= LAST_H;
  let pos = {}; if (rankDue || weekDue) (await getBoard()).forEach((r, i) => { pos[r.id] = i + 1; });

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

  const sentNow = {}, keepRank = {};
  for (const d of users) {
    const data = d.data(), p = data.push || {}, h = p.h || 20, name = first(data.name), s = parse(data.s);
    const got = sentAll[d.id] && typeof sentAll[d.id] === "object" ? sentAll[d.id] : {};
    const mine = {}; for (const k in got) if (got[k] === T.day) mine[k] = T.day; // faqat bugungisi
    try {
      // Bir yugurishda bitta foydalanuvchiga ko'pi bilan bitta xabar
      let msg = null, kind = "";
      if (weekDue && !mine.week && on(p, "week")) { msg = weekMsg(name, s, T, pos[d.id]); kind = "week"; }
      if (!msg && T.hour >= h && T.hour <= LAST_H && !mine.streak) {
        mine.streak = T.day; if (on(p, "streak")) { msg = streakMsg(name, s, T); kind = "streak"; }
      }
      if (!msg && T.hour >= QUEST_H && T.hour < h && T.hour <= 21 && !mine.quest && Math.abs(h - QUEST_H) > 1) {
        mine.quest = T.day; msg = questMsg(name, s, T, p); kind = "quest";
      }
      if (!msg && rankDue && !mine.rank && on(p, "rank")) {
        const me = pos[d.id], was = meta.rank.r[d.id];
        if (me && was && me > was) {
          const above = (await getBoard())[me - 2];
          msg = { t: `🏆 ${above ? first(above.name) + " sizdan o'tib ketdi!" : "Reytingda pastga tushdingiz"}`, b: `Endi ${me}-o'rindasiz. Bitta dars bilan joyingizni qaytarib oling!`, tag: "rank" };
          kind = "rank";
        }
      }
      if (msg && kind !== "rank" && rankDue && pos[d.id] && meta.rank.r[d.id] && pos[d.id] > meta.rank.r[d.id]) keepRank[d.id] = meta.rank.r[d.id]; // keyingi safar aytamiz
      if (msg) { await deliver(d, msg); mine[kind] = T.day; }
    } catch (e) { log("xato", d.id, e.message); }
    if (Object.keys(mine).length) sentNow[d.id] = mine;
  }
  meta.sent = sentNow;
  if (rankDue) { meta.rank.r = Object.assign({}, pos, keepRank); meta.rank.at = `${T.day}:${pad(T.hour)}`; }
  await mref.set(meta);
  log("bildirishnoma yuborildi:", sent, "foydalanuvchilar:", users.length);
  return { sent };
}

module.exports = { run, tashkent, streakMsg, questMsg, weekMsg, streakInfo };

if (require.main === module) {
  const SA = process.env.FIREBASE_SA;
  if (!SA) { console.log("FIREBASE_SA yo'q — o'tkazib yuborildi"); process.exit(0); }
  const admin = require("firebase-admin"), webpush = require("web-push");
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(SA)) });
  run({ db: admin.firestore(), FieldValue: admin.firestore.FieldValue, webpush, send: (sub, body, opt) => webpush.sendNotification(sub, body, opt) })
    .catch(e => { console.error(e); process.exit(1); });
}
