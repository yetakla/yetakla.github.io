/* PM kursidan o'qish uchun qo'llanma: ../pm-qollanma.html va pm-qollanma.md. Ishga tushirish: node pm/guide.js (src ichida) */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = {}; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
const dir = path.join(__dirname);
fs.readdirSync(dir).filter(f => /^p\d+\.js$/.test(f)).forEach(f => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx));
const C = ["p0","p1","p2","p3","p4","p5","p6","p7","p8","p9","p10","p11"].map(k => ctx.PM_SECTIONS[k]);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const vis = v => {
  if (!v) return { h: '', m: '' };
  if (v.kpis) return { h: '<ul class="kp">' + v.kpis.map(k => `<li><b>${esc(k[0])}:</b> ${esc(k[1])} <i>${esc(k[2])}</i></li>`).join('') + '</ul>', m: v.kpis.map(k => `- **${k[0]}:** ${k[1]} (${k[2]})`).join('\n') };
  if (v.chips) return { h: '<p class="ch">' + v.chips.map(c => `<span>${esc(c)}</span>`).join('') + '</p>', m: v.chips.join(' · ') };
  if (v.cycle) return { h: '<p class="cy">' + v.cycle.map(esc).join(' → ') + '</p>', m: v.cycle.join(' → ') };
  if (v.bars) return { h: '<ul class="kp">' + v.bars.map(b => `<li>${esc(b[0])}: <b>${esc(String(b[1]))}</b>${v.unit ? ' ' + esc(v.unit) : ''}</li>`).join('') + '</ul>', m: v.bars.map(b => `- ${b[0]}: ${b[1]}${v.unit ? ' ' + v.unit : ''}`).join('\n') };
  if (v.table) return { h: '<table><tr>' + v.table.cols.map(c => `<th>${esc(c)}</th>`).join('') + '</tr>' + v.table.rows.map(r => '<tr>' + r.map(x => `<td>${esc(x)}</td>`).join('') + '</tr>').join('') + '</table>', m: '| ' + v.table.cols.join(' | ') + ' |\n|' + v.table.cols.map(() => '---').join('|') + '|\n' + v.table.rows.map(r => '| ' + r.join(' | ') + ' |').join('\n') };
  return { h: '', m: '' };
};
const ans = st => st.t === 'tf' ? (st.a ? "To'g'ri" : "Noto'g'ri") : st.t === 'match' ? st.pairs.map(p => p[0] + ' — ' + p[1]).join('; ') : st.t === 'fill' ? st.tpl.split('___').reduce((a, p, i) => a + p + (st.a[i] ?? ''), '') : st.t === 'order' ? st.blocks.join(' → ') : st.o[st.a];
let H = '', M = `# Product Management: noldan Middle PM'gacha\n\nYetakla o'quv qo'llanmasi. 12 bo'lim, ${C.reduce((a, s) => a + s.lessons.length, 0)} dars. Interaktiv mashqlar: https://yetakla.github.io/\n\n`;
let toc = '';
C.forEach((s, si) => {
  toc += `<li><a href="#${s.id}">${si}. ${esc(s.title)}</a></li>`;
  H += `<section id="${s.id}"><h2 style="--c:${s.color}"><small>${si}-bo'lim</small>${esc(s.title)}</h2><p class="d">${esc(s.desc)}</p>`;
  M += `## ${si}-bo'lim. ${s.title}\n\n_${s.desc}_\n\n`;
  s.lessons.forEach((l, li) => {
    H += `<article><h3>${si}.${li + 1}. ${esc(l.title)}${l.boss ? ' <em>Boss</em>' : ''}</h3><p class="g">🎯 ${esc(l.goal)}</p><p class="sm">${esc(l.simple)}</p>`;
    M += `### ${si}.${li + 1}. ${l.title}${l.boss ? ' (Boss)' : ''}\n\n🎯 ${l.goal}\n\n> ${l.simple}\n\n`;
    const qs = [];
    l.steps.forEach(st => {
      if (st.t === 'theory') { const v = vis(st.visual); H += `<h4>${esc(st.title)}</h4><p class="an">💡 ${esc(st.analogy)}</p><p>${esc(st.text)}</p>${v.h}`; M += `#### ${st.title}\n\n💡 _${st.analogy}_\n\n${st.text}\n\n${v.m ? v.m + '\n\n' : ''}`; }
      else if (st.t === 'case') { qs.push({ case: st }); }
      else qs.push({ st });
    });
    H += `<details><summary>Mashqlar va javoblar (${qs.length})</summary><ol>`; M += `**Mashqlar va javoblar**\n\n`;
    qs.forEach((q, k) => {
      if (q.case) {
        const c = q.case; H += `<li><b>Case: ${esc(c.title)}.</b> ${esc(c.story)}<ul>` + c.steps.map(x => `<li>${esc(x.q)}<br>✅ <b>${esc(x.o[x.a])}</b>${x.why ? `<br><i>${esc(x.why)}</i>` : ''}</li>`).join('') + `</ul>${c.use ? `<p class="u">📌 ${esc(c.use)}</p>` : ''}</li>`;
        M += `${k + 1}. **Case: ${c.title}.** ${c.story}\n` + c.steps.map(x => `   - ${x.q}\n     ✅ **${x.o[x.a]}**${x.why ? ' — ' + x.why : ''}`).join('\n') + (c.use ? `\n   - 📌 ${c.use}` : '') + '\n';
      } else {
        const st = q.st; H += `<li>${esc(st.q)}<br>✅ <b>${esc(ans(st))}</b>${st.why ? `<br><i>${esc(st.why)}</i>` : ''}${st.use ? `<p class="u">📌 ${esc(st.use)}</p>` : ''}</li>`;
        M += `${k + 1}. ${st.q}\n   ✅ **${ans(st)}**${st.why ? ' — ' + st.why : ''}${st.use ? `\n   📌 ${st.use}` : ''}\n`;
      }
    });
    H += `</ol></details></article>`; M += '\n';
  });
  H += `</section>`;
});
M += `---\nManbalar (real faktlar uchun): TechCrunch, 2026-03-10 (Uzum); Tashkent Times, 2026-06-14 (Click–Uzum); Kun.uz, 2026-05-19 (to'lov bozori); LogRocket va Userpilot (2026 PM trendlari). "To'qima" deb belgilangan kompaniyalar va raqamlar — o'quv misollari.\n`;
const html = `<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Product Management qo'llanmasi — Yetakla</title>
<meta name="description" content="Product Management: noldan Middle PM'gacha. O'zbek tilida to'liq qo'llanma: discovery, strategiya, metrikalar, A/B test, AI, intervyu.">
<style>:root{--bg:#f6f8f6;--ink:#17231b;--mut:#5c6b61;--card:#fff;--line:#dde5df}@media(prefers-color-scheme:dark){:root{--bg:#0f1712;--ink:#e8efe9;--mut:#9fb0a5;--card:#18221c;--line:#2a372f}}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}main{max-width:760px;margin:0 auto;padding:18px 16px 60px}
h1{font-size:30px;line-height:1.2;margin:10px 0}h2{border-left:6px solid var(--c);padding-left:12px;margin:44px 0 4px;font-size:25px;line-height:1.25}h2 small{display:block;font-size:13px;color:var(--mut);text-transform:uppercase;letter-spacing:.06em}
h3{font-size:20px;margin:0 0 6px}h3 em{font-size:12px;background:#e5484d;color:#fff;border-radius:6px;padding:2px 6px;font-style:normal;vertical-align:middle}h4{margin:18px 0 4px;font-size:17px}
article{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;margin:16px 0}.d,.g,.an,i{color:var(--mut)}.sm{background:rgba(124,58,237,.08);border-radius:10px;padding:10px 12px}
.ch span{display:inline-block;border:1px solid var(--line);border-radius:99px;padding:2px 10px;margin:3px 4px 0 0;font-size:14px}.cy{font-weight:600}.kp{padding-left:20px}
table{border-collapse:collapse;font-size:14px}td,th{border:1px solid var(--line);padding:4px 8px}details{margin-top:12px;border-top:1px dashed var(--line);padding-top:8px}summary{cursor:pointer;font-weight:700}
li{margin:8px 0}.u{font-size:14px;color:var(--mut);margin:4px 0}a{color:#7c3aed}.top{display:flex;justify-content:space-between;align-items:center}.btn{background:#7c3aed;color:#fff;text-decoration:none;border-radius:12px;padding:8px 14px;font-weight:700}.toc{columns:2;font-size:15px}@media(max-width:520px){.toc{columns:1}}</style></head>
<body><main><div class="top"><b>Yetakla</b><a class="btn" href="./">Ilovada mashq qilish</a></div>
<h1>Product Management: noldan Middle PM'gacha</h1><p class="d">12 bo'lim, ${C.reduce((a, s) => a + s.lessons.length, 0)} dars, har darsda nazariya, misollar va javobli mashqlar. Real faktlar ochiq manbalardan (TechCrunch, Tashkent Times, Kun.uz, 2026); "to'qima" deb belgilangan kompaniya va raqamlar o'quv misollari.</p>
<h3>Mundarija</h3><ol class="toc" start="0">${toc}</ol>${H}
<p class="d">Interaktiv versiyasi: XP, olov, boss case'lar va takrorlash bilan — <a href="./">yetakla.github.io</a></p></main></body></html>`;
fs.writeFileSync(path.join(dir, '..', '..', 'pm-qollanma.html'), html);
if (process.env.MD) fs.writeFileSync(process.env.MD, M);
console.log('html', html.length, 'md', M.length);
