// DachaLux yordamchi — FB Reels bo'limi (shaxsiy profil, Facebook Reels)
// Dachaning tayyor videosini (YouTube Shorts uchun yasalgan, Supabase "videolar/shorts/<id>.mp4") oladi,
// Facebook "Создание видео Reels" oynasiga qo'yadi, «Далее» bilan tavsif sahifasiga o'tadi va UZ + RU matnni yozadi.
// «Отправить» / «Опубликовать» / «Сохранить» tugmasini foydalanuvchi O'ZI bosadi — bu kod uni hech qachon bosmaydi.
(() => {
  if (!window.DLX) return;

  const VIDEO = (id) => `https://xmuatfimdtuhpaitnwnt.supabase.co/storage/v1/object/public/videolar/shorts/${id}.mp4`;
  const FORM_URL = "https://www.facebook.com/reels/create/";
  const DAY_LIMIT = 3;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const visible = (el) => !!(el && el.getClientRects().length);
  const isReelsPage = () => /^\/reels?(\/|$)/.test(location.pathname);

  // «Далее» / «Next» (faqat keyingi qadam; «Опубликовать», «Поделиться», «Сохранить» hech qachon bosilmaydi)
  const NEXT = /^(далее|next|keyingisi|keyingi|davom etish)$/i;
  const dialogs = () => $$('[role="dialog"]').filter(visible);
  const videoInput = () => {
    for (const d of dialogs().reverse()) {
      const i = $$('input[type="file"]', d).find((x) => /video/i.test(x.accept || ""));
      if (i) return i;
    }
    return null;
  };
  const descBox = () => {
    for (const d of dialogs().reverse()) {
      const b = $$('[contenteditable="true"][role="textbox"]', d).find(visible);
      if (b) return b;
    }
    return null;
  };
  const nextBtn = () => {
    for (const d of dialogs().reverse()) {
      const b = $$('[role="button"], button', d).filter(visible)
        .find((x) => NEXT.test((x.innerText || x.getAttribute("aria-label") || "").trim()));
      if (b) return b;
    }
    return null;
  };
  const disabled = (b) => b.getAttribute("aria-disabled") === "true" || b.disabled;
  async function waitFor(fn, ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) { const x = fn(); if (x) return x; await sleep(400); }
    return null;
  }

  // ---------- Hisob: bugun nechta Reels tayyorlandi ----------
  const today = () => new Date().toISOString().slice(0, 10);
  const store = () => { try { return JSON.parse(localStorage.getItem("dachaluxFbr") || "{}"); } catch (_) { return {}; } };
  const save = (s) => localStorage.setItem("dachaluxFbr", JSON.stringify(s));
  const countToday = () => (store().kun === today() ? store().soni || 0 : 0);
  function mark(id) {
    const s = store();
    if (s.kun !== today()) { s.kun = today(); s.soni = 0; }
    s.soni = (s.soni || 0) + 1;
    s.oxirgi = s.oxirgi || {}; s.oxirgi[id] = today();
    save(s);
  }

  async function getVideo(e, log) {
    log("🎬 Video yuklab olinmoqda…");
    const r = await fetch(VIDEO(e.id) + "?t=" + Date.now(), { cache: "no-store" });
    if (r.status === 400 || r.status === 404) return null;
    if (!r.ok) throw new Error("video olinmadi (HTTP " + r.status + ")");
    const b = await r.blob();
    log(`✅ Video olindi (${Math.round(b.size / 1048576)} MB)`);
    return new File([b], `dachalux_${e.id}.mp4`, { type: "video/mp4" });
  }

  async function put(e, log) {
    if (countToday() >= DAY_LIMIT) log(`⚠️ Bugun ${countToday()} ta Reels tayyorladingiz. Kuniga ${DAY_LIMIT} tadan ko'p qilmang.`);
    const file = await getVideo(e, log);
    if (!file) {
      log("⚠️ Bu dachaning videosi hali yo'q. Mini App'da dachaga «YouTube» yoki «FB Reels» belgilab saqlang: video jadval vaqtida yasaladi va shu yerda paydo bo'ladi.");
      return;
    }
    const inp = await waitFor(videoInput, 15000);
    if (!inp) { log("⚠️ «Добавить видео» oynasi topilmadi. Sahifani yangilab, yana bosing."); return; }
    const dt = new DataTransfer();
    dt.items.add(file);
    inp.files = dt.files;
    inp.dispatchEvent(new Event("change", { bubbles: true }));
    log("⏳ Video Facebook'ga yuklanmoqda…");
    // «Далее» ni bosib tavsif sahifasigacha o'tamiz (2 qadam: video → tahrirlash → sozlash)
    for (let step = 0; step < 4 && !descBox(); step++) {
      const b = await waitFor(() => { const x = nextBtn(); return x && !disabled(x) ? x : null; }, 60000);
      if (!b) break;
      b.click();
      await waitFor(descBox, 2500);
    }
    const box = await waitFor(descBox, 10000);
    if (!box) { log("⚠️ Tavsif maydoniga o'tib bo'lmadi. «Далее» ni o'zingiz bosing, keyin «Matnni nusxalash» → Ctrl+V."); return; }
    const text = DLX.fbText ? DLX.fbText(e) : "";
    box.focus();
    await sleep(200);
    try {
      const t = new DataTransfer();
      t.setData("text/plain", text);
      box.dispatchEvent(new ClipboardEvent("paste", { clipboardData: t, bubbles: true, cancelable: true }));
    } catch (_) {}
    await sleep(600);
    const ok = (box.innerText || "").replace(/\s+/g, " ").includes(text.slice(0, 20).replace(/\s+/g, " "));
    if (!ok) { document.execCommand("insertText", false, text); await sleep(400); }
    log((box.innerText || "").trim() ? "✅ Matn qo'yildi (UZ + RU)" : "⚠️ Matn qo'yilmadi. «Matnni nusxalash» ni bosing va Ctrl+V qiling.");
    mark(e.id);
    log("🟢 TAYYOR. Videoni tekshiring va «Отправить» (Опубликовать)ni O'ZINGIZ bosing.");
  }

  DLX.register({
    key: "fbr", name: "FB Reels",
    host: /(^|\.)facebook\.com$/,
    formUrl: FORM_URL,
    prefer: isReelsPage,
    onForm: isReelsPage,
    formHint: "Facebook Reels yaratish oynasi",
    filter: (e) => !e.turi || /dacha/i.test(e.turi),
    note: () => `Video YouTube uchun yasalgan videoning o'zi. Bugun tayyorlangan: ${countToday()} ta (tavsiya: kuniga ${DAY_LIMIT} tagacha)`,
    badge: (e) => { const d = store().oxirgi?.[e.id]; return d ? "✓ Reels tayyorlangan: " + d : ""; },
    actions: [
      { label: "Reels qo'yish", run: put },
      { label: "Matnni nusxalash", small: true, here: true, run: async (e, log) => {
        try { await navigator.clipboard.writeText(DLX.fbText ? DLX.fbText(e) : ""); log("📋 Matn nusxalandi. Tavsif maydoniga Ctrl+V qiling."); }
        catch (_) { log("⚠️ Nusxalab bo'lmadi"); }
      } },
      { label: "Videoni yuklab olish", small: true, here: true, run: async (e, log) => {
        const f = await getVideo(e, log);
        if (!f) { log("⚠️ Bu dachaning videosi hali yo'q."); return; }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(f); a.download = f.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        log("💾 Video kompyuterga saqlandi.");
      } },
    ],
  });
})();
