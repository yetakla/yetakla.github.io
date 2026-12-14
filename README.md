# Yetakla

Yangi kasblarni o'zbek tilida, o'yin shaklida o'rganish uchun ilova. Yo'nalishlar: Data analitika va Product Management.

**Sayt:** https://yetakla.github.io/

## Product Management

12 bo'lim, 53 dars: PM roli → discovery → bozor va strategiya → prioritet va roadmap → UX va prototip → delivery → metrikalar → A/B testlar → growth va monetizatsiya → AI davridagi PM → stakeholder va launch → intervyu. O'qish uchun qo'llanma: `pm-qollanma.html` (`src` ichida `node pm/guide.js`).

## Data analitika

11 bo'lim, 59 dars: analitik fikrlash → Excel → statistika → SQL asoslari → SQL o'rta va ilg'or → ma'lumotlarni tozalash → Power BI → Tableau va Superset → Python → AI bilan ishlash → karyera.

- Jonli SQL mashqlari (brauzerda sql.js orqali)
- Jonli Excel formula mashqlari
- XP, olov (streak), jonlar, kunlik maqsad, nishonlar
- Xatolar keyingi darslarda takrorlanadi
- Progress foydalanuvchi brauzerida saqlanadi, server kerak emas
- Bildirishnomalar (Web Push): olov, kunlik vazifalar, xatolarni takrorlash, reyting, haftalik natija. Yuboruvchi `bot/push.js` (GitHub Actions: cron va tashqi `repository_dispatch` tick); VAPID kaliti birinchi ishga tushishda Firestore `meta/vapid` ga yoziladi, ochiq qismi `push-key.json` ga

Barcha misollar to'qima ma'lumotlarga asoslangan.

## Tuzilishi

- `index.html` — tayyor sayt (bitta fayl)
- `src/` — manba fayllar:
  - `data.js` — namuna jadvallar
  - `formula.js` — Excel formula dvigateli
  - `content.js` va `sections/` — data analitika kontenti
  - `pm/` — Product Management kontenti (`p0.js`…`p11.js`, `course.js` — yo'nalishlar ro'yxati)
  - `app.js` — ilova mantig'i
  - `style.css` — dizayn

`src/` ichida `node build.js` buyrug'i `datayol-standalone.html` faylini yig'adi. Saytni yangilash uchun shu faylni `index.html` nomi bilan repository ildiziga ko'chiring.
