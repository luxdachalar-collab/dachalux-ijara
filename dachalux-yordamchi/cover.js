// DachaLux yordamchi — yozuvli muqova (1-rasm). Mini App'dagi makeCover() bilan bir xil dizayn.
// Bazada muqova bo'lsa o'sha olinadi, bo'lmasa shu yerda 1-rasmdan chiziladi.
(() => {
  const DLX = window.DLX;
  if (!DLX || DLX.photoSources) return;
  const OYLAR = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
  const PHONE = "+998997770222";

  let fontP = null;
  function loadFont() {
    if (!fontP) fontP = (async () => {
      try {
        const buf = await (await fetch(chrome.runtime.getURL("Montserrat.ttf"))).arrayBuffer();
        for (const w of ["600", "700", "800"]) {
          const f = new FontFace("DLX Montserrat", buf, { weight: w });
          await f.load(); document.fonts.add(f);
        }
      } catch (err) { console.warn("DachaLux shrift", err); }
    })();
    return fontP;
  }
  const FONT = '"DLX Montserrat", Montserrat, Arial, sans-serif';

  async function makeCover(e, nomli = false) {
    const src = (e.rasmlar || [])[0];
    if (!src) return null;
    await loadFont();
    const img = await createImageBitmap(await (await fetch(src)).blob());
    const sc = Math.min(1, 1440 / img.width);
    const W = Math.round(img.width * sc), H = Math.round(img.height * sc);
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0, W, H);
    const S = Math.min(W, H), sB = (H - S) / 2 + S, SW = Math.min(W, 0.75 * H), u = SW / 810;
    const val = e.valyuta;
    const n = Number(String(e.narx_ish_kuni || e.narx_dam_olish || "").replace(/[^\d.]/g, ""));
    const sp = (x) => x.toLocaleString("en-US").replace(/,/g, " ");
    const price = n > 0 ? (val === "UZS" ? sp(n) + " so‘m" : "$" + sp(n)) : "";
    let due = "", expired = false;
    if (price && e.narx_muddati) { const d = new Date(e.narx_muddati + "T00:00:00"); if (!isNaN(d)) { if (d >= new Date(new Date().toDateString())) due = `${d.getDate()}-${OYLAR[d.getMonth()]}gacha`.toUpperCase(); else expired = true; } }
    const toBlob = () => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("blob"))), "image/jpeg", 0.9));
    if (!price || expired || nomli) {
      // Narxsiz (yoki muddati o'tgan): dacha nomi + necha kishilik + telefon
      const name = String(e.nomi || "").replace(/^\s*dacha\s*[-–—:|]?\s*/i, "").trim().toUpperCase() || "DACHA";
      const sg = String(e.sigim || "").trim().replace(/\s*-\s*/g, "–");
      const ph = PHONE.replace(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/, "+998 $1 $2 $3 $4");
      const L = [[name, 800, 86, "#E3B65A", 14]];
      if (sg) L.push([`${sg} kishilik`, 700, 40, "#fff", 22]);
      L.push([ph, 700, 34, "#fff", 0]);
      const tot = L.reduce((a, l, i) => a + (l[2] + (i < L.length - 1 ? l[4] : 0)) * u, 0);
      const ny0 = sB - 0.08 * S - tot, ntop = ny0 - 0.22 * S;
      const ngr = g.createLinearGradient(0, ntop, 0, ntop + 0.16 * S);
      ngr.addColorStop(0, "rgba(0,0,0,0)"); ngr.addColorStop(1, "rgba(0,0,0,0.9)");
      g.fillStyle = ngr; g.fillRect(0, ntop, W, H - ntop);
      g.textAlign = "center"; g.textBaseline = "top";
      let ny = ny0;
      for (const [t, w, sz, col, gap] of L) {
        let fs = sz * u; const f = () => { g.font = `${w} ${Math.round(fs)}px ${FONT}`; }; f();
        while (g.measureText(t).width > SW * 0.9 && fs > 12) { fs *= 0.95; f(); }
        g.fillStyle = col; g.fillText(t, W / 2, ny + (sz * u - fs) / 2); ny += (sz + gap) * u;
      }
      return toBlob();
    }
    const t2 = price;
    const t3 = "Dam olish kunlari va bayram kunlari narx o‘zgaradi";
    const f1 = due ? 34 * u : 0, f2 = 64 * u, f3 = 30 * u, g1 = due ? 14 * u : 0, g2 = 22 * u;
    const y0 = sB - 0.08 * S - (f1 + g1 + f2 + g2 + f3), top = y0 - 0.22 * S;
    const gr = g.createLinearGradient(0, top, 0, top + 0.16 * S);
    gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,0.9)");
    g.fillStyle = gr; g.fillRect(0, top, W, H - top);
    g.textAlign = "center"; g.textBaseline = "top";
    const fit = (txt, w, size) => { let fs = size; const f = () => { g.font = `${w} ${Math.round(fs)}px ${FONT}`; }; f(); while (g.measureText(txt).width > SW * 0.9 && fs > 12) { fs *= 0.95; f(); } };
    let y = y0;
    if (due && val !== "UZS") {
      // Dollarda: sana va narx bitta qatorda (sana oq, narx oltin)
      y += f1 + g1;
      const set1 = () => { g.font = `800 ${Math.round(f1)}px ${FONT}`; }, set2 = () => { g.font = `800 ${Math.round(f2)}px ${FONT}`; };
      set1(); const w1 = g.measureText(due + "  ").width; set2(); const w2 = g.measureText(t2).width;
      const x0 = W / 2 - (w1 + w2) / 2;
      g.textAlign = "left"; g.textBaseline = "alphabetic";
      const base = y + f2 * 0.8;
      set1(); g.fillStyle = "#fff"; g.fillText(due + "  ", x0, base);
      set2(); g.fillStyle = "#E3B65A"; g.fillText(t2, x0 + w1, base);
      g.textAlign = "center"; g.textBaseline = "top"; y += f2 + g2;
    } else {
      if (due) { fit(due, 800, f1); g.fillStyle = "#fff"; g.fillText(due, W / 2, y); y += f1 + g1; }
      fit(t2, 800, f2); g.fillStyle = "#E3B65A"; g.fillText(t2, W / 2, y); y += f2 + g2;
    }
    fit(t3, 600, f3); g.fillStyle = "#fff"; g.fillText(t3, W / 2, y);
    return toBlob();
  }

  // Rasmlar ro'yxati: 1-o'rinda yozuvli muqova (bazadagi yoki shu yerda chizilgan), keyin qolgan rasmlar.
  // Element — URL (string) yoki Blob.
  // narxsiz=true (OLX, Facebook profil): muqovada narx yozilmaydi — dacha nomi + necha kishilik + telefon
  DLX.photoSources = async (e, log, narxsiz = false) => {
    const r = e.rasmlar || [];
    if (e.muqova && !narxsiz) return [e.muqova, ...r.slice(1)];
    if (e.muqova && narxsiz) {
      const u = e.muqova.replace(/\.jpg$/, "-nomli.jpg");
      try { const x = await fetch(u, { method: "HEAD" }); if (u !== e.muqova && x.ok) { log && log("🖼 Muqova (dacha nomi bilan) olindi"); return [u, ...r.slice(1)]; } } catch (_) { /* pastda chiziladi */ }
    }
    try {
      const b = await makeCover(e, narxsiz);
      if (b) { log && log("🖼 Muqova (yozuvli 1-rasm) tayyorlandi"); return [b, ...r.slice(1)]; }
    } catch (err) { log && log("⚠️ Muqova chizilmadi, oddiy 1-rasm qo'yiladi"); console.warn("DachaLux muqova", err); }
    return r;
  };
  DLX.toBlob = async (s) => (typeof s === "string" ? await (await fetch(s)).blob() : s);
  DLX.makeCover = makeCover;
})();
