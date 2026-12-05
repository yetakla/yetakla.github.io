/* Yetakla yo'nalishlari: Data analitika (DY_COURSE) va Product Management (PM_COURSE). */
(function (g) {
  const P = g.PM_SECTIONS || {};
  g.PM_COURSE = ["p0", "p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9", "p10", "p11"].map(k => P[k]).filter(Boolean);
  g.DY_SUBJECTS = [
    { id: "data", title: "Data analitika", sub: "Excel, SQL, Power BI, Python", ic: "chart", color: "#1f9d55", course: g.DY_COURSE, about: "11 bo'lim: analitik fikrlash → Excel → statistika → SQL → tozalash → Power BI → Tableau va Superset → Python → AI → karyera. Barcha misollar to'qima ma'lumotlar." },
    { id: "pm", title: "Product Management", sub: "Discovery, metrikalar, AI, intervyu", ic: "target", color: "#7c3aed", course: g.PM_COURSE, guide: "pm-qollanma.html", about: "12 bo'lim, noldan Middle darajagacha: PM roli → discovery → strategiya → prioritet → UX → delivery → metrikalar → A/B testlar → growth → AI davridagi PM → liderlik → intervyu. Case'larda ochiq manbalardagi real faktlar va \"to'qima\" deb belgilangan o'quv vaziyatlari." }
  ];
})(typeof window !== "undefined" ? window : globalThis);
