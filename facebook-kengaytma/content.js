// DachaLux → Facebook profil yordamchi
// Shaxsiy profilga post: oynani ochadi, matn va rasmlarni qo'yadi.
// "Опубликовать" / "Post" tugmasini foydalanuvchi O'ZI bosadi — bu kod uni hech qachon bosmaydi.
(() => {
  if (window.__dachaluxFb) return;
  window.__dachaluxFb = true;

  const API = "https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot?api=list";
  const BOT = "dachalux_uz_bot";
  const PHONE = "+998 99 777 02 22";
  const MAX_PHOTOS = 20;
  const DAY_LIMIT = 3; // yangi akkaunt uchun xavfsiz chegara
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const visible = (el) => !!(el && el.getClientRects().length);

  // ---------- Matn ----------
  const RU = {
    Dacha: "Дача", Bochka: "Бочка", Humson: "Хумсан", Qoronqul: "Каранкуль", Yusufxona: "Юсуфхона", Sijjak: "Сиджак",
    Chorvoq: "Чарвак", "G'azalkent": "Газалкент", "Bo'stonliq tumani": "Бостанлыкский район",
    Gaz: "Газ", Svet: "Свет", Suv: "Вода", Kanalizatsiya: "Канализация", Mebel: "Мебель", Parking: "Парковка",
    "Qo'riqlash": "Охрана", "Bolalar maydonchasi": "Детская площадка", Manzara: "Красивый вид",
    "Ochiq basseyn": "Открытый бассейн", "Yopiq basseyn": "Крытый бассейн", "Sauna: Turk": "Сауна: хаммам",
    "Sauna: Fin": "Сауна: финская", "Mangal / Barbeku": "Мангал / барбекю", PlayStation: "PlayStation", WiFi: "Wi-Fi",
    Bilyard: "Бильярд", "Stol tennisi": "Настольный теннис", Karaoke: "Караоке", "Futbol uchun maydon": "Футбольное поле",
    "Mini golf": "Мини-гольф", Kompyuterlar: "Компьютеры", Maktab: "Школа", "Bog'cha": "Детский сад", Magazin: "Магазин",
    Kafe: "Кафе", Restoran: "Ресторан", Dorixona: "Аптека", "Aylanma yo'l": "Объездная дорога",
  };
  const ru = (x) => RU[String(x)] ?? String(x);
  const BASE = ["Gaz", "Svet", "Suv", "Kanalizatsiya"];
  const fmt = (n) => Number(n).toLocaleString("en-US").replace(/,/g, " ");
  const money = (n, v, r) => (v === "USD" ? "$" + fmt(n) : fmt(n) + (r ? " сум" : " so'm"));
  const ph = (p) => {
    const t = String(p ?? "").trim(); let d = t.replace(/\D/g, "");
    if (t.startsWith("+998") || (d.length === 12 && d.startsWith("998"))) d = d.slice(3);
    return d.length === 9 ? `+998 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 7)} ${d.slice(7)}` : String(p || PHONE);
  };
  // Narx muddati o'tgan bo'lsa narx ko'rsatilmaydi
  const priceOk = (e) => !e.narx_muddati || new Date(e.narx_muddati + "T23:59:59") >= new Date();
  function narx(e, r) {
    const L = [];
    if (priceOk(e)) {
      if (e.narx_ish_kuni != null) L.push(`${r ? "Будни (Пн–Пт)" : "Ish kuni (Dush–Juma)"}: ${money(e.narx_ish_kuni, e.valyuta, r)}`);
      if (e.narx_dam_olish != null) L.push(`${r ? "Выходные (Сб–Вс, праздники)" : "Dam olish kuni (Shan–Yak, bayram)"}: ${money(e.narx_dam_olish, e.valyuta, r)}`);
    }
    if (!L.length) L.push(r ? "Цена по запросу" : "Narx so'rov bo'yicha");
    return L;
  }

  function buildText(e) {
    const sh = e.sharoitlar || [];
    const kom = sh.filter((t) => BASE.includes(t));
    const rest = sh.filter((t) => !BASE.includes(t));
    const extra = (t, r) => (t === "Ochiq basseyn" && e.basseyn_ochiq ? ` (${e.basseyn_ochiq})` : "") +
      (t === "Yopiq basseyn" && e.basseyn_yopiq ? ` (${e.basseyn_yopiq})` : "") +
      (t === "Kompyuterlar" && e.kompyuter ? ` (${e.kompyuter} ${r ? "шт." : "ta"})` : "");
    const block = (r) => {
      const w = (x) => (r ? ru(x) : String(x));
      const L = [r
        ? `🇷🇺 ${e.nomi ? e.nomi + " — " : ""}дача в аренду (посуточно)${e.hudud ? ", " + ru(e.hudud) : ""}`
        : `🏡 ${e.nomi ? e.nomi + " — " : ""}dacha ijaraga (sutkalik)${e.hudud ? ", " + e.hudud : ""}`];
      for (const p of narx(e, r)) L.push("💰 " + p);
      L.push("");
      const row = (uz, rus, v) => { if (v !== null && v !== undefined && v !== "") L.push(`▫️ ${r ? rus : uz}: ${v}`); };
      row("Manzil", "Адрес", e.manzil);
      row("Mo'ljal", "Ориентир", e.moljal);
      row("Sig'imi", "Вместимость", e.sigim && `${e.sigim} ${r ? "чел." : "kishi"}`);
      row("Yotoqxonalar", "Спальни", e.yotoqxona);
      row("Zallar", "Залы", e.mehmonxona);
      row("Sanuzellar", "Санузлы", e.sanuzel);
      row("Maydoni", "Площадь", e.maydon && `${e.maydon} ${e.maydon_birlik === "sotix" ? (r ? "сот." : "sotix") : "m²"}`);
      row("Qavatlar soni", "Этажность", e.qavatlar_soni);
      if (kom.length) L.push("", `⚡️ ${r ? "Коммуникации" : "Kommunikatsiya"}: ` + kom.map(w).join(", "));
      if (rest.length) L.push(`✅ ${r ? "Удобства" : "Sharoitlari"}: ` + rest.map((t) => w(t) + extra(t, r)).join(", "));
      if (e.atrofida?.length) L.push(`📍 ${r ? "Рядом" : "Atrofida"}: ` + e.atrofida.map(w).join(", "));
      return L.join("\n");
    };
    const tav = e.tavsif ? String(e.tavsif).trim().slice(0, 800) : "";
    const tail = [
      `📞 ${ph(e.telefon)}`,
      `🔎 Batafsil va barcha rasmlar / Подробнее и все фото: https://t.me/${BOT}?startapp=e${e.id}`,
      "",
      ["#dachalux", "#dacha", "#dachaijara", "#bostonliq", "#toshkent", "#дача", "#арендадачи"].join(" "),
    ].join("\n");
    return [block(false) + (tav ? "\n\n" + tav : ""), block(true), tail].join("\n\n");
  }

  // ---------- Hisob: bugun nechta post ----------
  const today = () => new Date().toISOString().slice(0, 10);
  const store = () => { try { return JSON.parse(localStorage.getItem("dachaluxFb") || "{}"); } catch (_) { return {}; } };
  const save = (s) => localStorage.setItem("dachaluxFb", JSON.stringify(s));
  const countToday = () => (store().kun === today() ? store().soni || 0 : 0);
  function mark(id) {
    const s = store();
    if (s.kun !== today()) { s.kun = today(); s.soni = 0; }
    s.soni = (s.soni || 0) + 1;
    s.oxirgi = s.oxirgi || {}; s.oxirgi[id] = today();
    save(s);
  }

  // ---------- Facebook post oynasi ----------
  const PROMPT = /на уме|у вас нового|what'?s on your mind|xayolingizda|nima yangilik|нима янгилик|write something|напишите что-нибудь/i;
  const editorIn = (root) => $$('[contenteditable="true"][role="textbox"]', root).find(visible);
  const composerDialog = () => $$('[role="dialog"]').filter(visible).reverse().find((d) => editorIn(d));

  async function openComposer(log) {
    let d = composerDialog();
    if (d) return d;
    const trig = $$('[role="button"], [role="textbox"], span').filter(visible)
      .find((el) => PROMPT.test(el.textContent || el.getAttribute("aria-label") || "") && (el.textContent || "").length < 120);
    if (!trig) { log("⚠️ «Что у вас нового?» maydoni topilmadi. Bosh sahifa yoki profilingizni oching."); return null; }
    (trig.closest('[role="button"]') || trig).click();
    for (let i = 0; i < 30 && !d; i++) { await sleep(300); d = composerDialog(); }
    if (!d) log("⚠️ Post oynasi ochilmadi. O'zingiz «Что у вас нового?» ni bosing, keyin yana «Joylash».");
    return d;
  }

  async function putText(box, text) {
    box.focus();
    await sleep(200);
    const want = text.slice(0, 25).replace(/\s+/g, " ");
    const ok = () => (box.innerText || "").replace(/\s+/g, " ").includes(want);
    // 1-usul: "paste" hodisasi (qatorlar saqlanadi)
    try {
      const dt = new DataTransfer();
      dt.setData("text/plain", text);
      box.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    } catch (_) {}
    await sleep(500);
    if (ok()) return true;
    // 2-usul: insertText
    document.execCommand("insertText", false, text);
    await sleep(500);
    return ok();
  }

  async function getFiles(urls, log) {
    const files = [];
    const list = (urls || []).slice(0, MAX_PHOTOS);
    for (const [i, u] of list.entries()) {
      try {
        const b = await (await fetch(u)).blob();
        const ext = (b.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
        files.push(new File([b], `dachalux_${i + 1}.${ext}`, { type: b.type || "image/jpeg" }));
        log(`📷 Rasm ${i + 1}/${list.length} olindi`);
      } catch (_) { log(`⚠️ Rasm ${i + 1} olinmadi`); }
    }
    return files;
  }

  const imgInput = (root) => $$('input[type="file"]', root).find((i) => /image|video|\*/.test(i.accept || "*")) || null;

  async function putPhotos(dialog, files, box) {
    if (!files.length) return false;
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    let inp = imgInput(dialog);
    if (!inp) {
      // "Фото/видео" tugmasi faqat rasm maydonini ochadi (post qilmaydi)
      const btn = $$('[role="button"], [aria-label]', dialog).find((b) => /фото|photo|rasm|surat/i.test(b.getAttribute("aria-label") || ""));
      if (btn) { btn.click(); for (let i = 0; i < 10 && !inp; i++) { await sleep(300); inp = imgInput(composerDialog() || dialog); } }
    }
    if (inp) {
      inp.files = dt.files;
      inp.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    // Zaxira: rasmlarni matn maydoniga "paste" qilish
    box.focus();
    box.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    return true;
  }

  async function post(e, log) {
    if (countToday() >= DAY_LIMIT) log(`⚠️ Bugun ${countToday()} ta post qildingiz. Yangi akkaunt uchun kuniga ${DAY_LIMIT} tadan ko'p qilmang.`);
    log("📝 Post oynasi ochilmoqda…");
    const d = await openComposer(log);
    if (!d) return;
    const box = editorIn(d);
    const text = buildText(e);
    log((await putText(box, text)) ? "✅ Matn qo'yildi (UZ + RU)" : "⚠️ Matn qo'yilmadi. «Matnni nusxalash» ni bosing va Ctrl+V qiling.");
    log("⏳ Rasmlar yuklanmoqda…");
    const files = await getFiles(e.rasmlar, log);
    if (files.length && (await putPhotos(d, files, box))) log(`✅ ${files.length} ta rasm qo'shildi`);
    else log("⚠️ Rasm qo'shilmadi. Rasmlarni o'zingiz qo'shing.");
    mark(e.id);
    log("🟢 TAYYOR. Tekshiring va «Опубликовать»ni O'ZINGIZ bosing.");
  }

  // ---------- Panel (chap pastda; OLX paneli o'ngda) ----------
  function panel() {
    const w = document.createElement("div");
    w.id = "dachalux-fb";
    w.className = "min";
    w.innerHTML = `
      <style>
        #dachalux-fb{position:fixed;left:16px;bottom:16px;z-index:2147483646;width:340px;font:13px/1.4 system-ui,sans-serif;color:#e8f1fa}
        #dachalux-fb .box{background:#081522;border:1px solid #26394C;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35);overflow:hidden}
        #dachalux-fb .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#101E2D;cursor:pointer}
        #dachalux-fb .hd b{flex:1} #dachalux-fb .hd b span{color:#D4A94F}
        #dachalux-fb .bd{padding:10px 12px;max-height:60vh;overflow:auto}
        #dachalux-fb .it{display:flex;gap:8px;align-items:center;padding:6px;border:1px solid #26394C;border-radius:10px;margin-bottom:6px;background:#142536}
        #dachalux-fb .it img{width:48px;height:48px;object-fit:cover;border-radius:8px;background:#26394C}
        #dachalux-fb .it>div{flex:1;min-width:0} #dachalux-fb .it small{color:#8aa3ba;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        #dachalux-fb .it em{color:#7fd18b;font-style:normal;font-size:11px}
        #dachalux-fb .bt{display:flex;flex-direction:column;gap:4px}
        #dachalux-fb button{background:#D4A94F;color:#1a1204;border:0;border-radius:8px;padding:6px 10px;font-weight:600;cursor:pointer}
        #dachalux-fb button.c{background:#26394C;color:#e8f1fa;font-weight:500;font-size:11px;padding:4px 8px}
        #dachalux-fb button:disabled{opacity:.5}
        #dachalux-fb .log{white-space:pre-wrap;font-size:12px;color:#b9cde0;margin-top:8px;border-top:1px solid #26394C;padding-top:8px}
        #dachalux-fb .lim{font-size:11px;color:#8aa3ba;margin-bottom:6px}
        #dachalux-fb.min{width:auto} #dachalux-fb.min .bd{display:none}
      </style>
      <div class="box">
        <div class="hd"><b>DACHA<span>LUX</span> → FB</b><button data-r>↻</button><span data-t>▴</span></div>
        <div class="bd"><div class="lim" data-lim></div><div data-list>Yuklanmoqda…</div><div class="log" data-log></div></div>
      </div>`;
    document.body.appendChild(w);
    const list = $("[data-list]", w), logEl = $("[data-log]", w), lim = $("[data-lim]", w);
    const log = (m) => { logEl.textContent += m + "\n"; logEl.scrollTop = 1e9; };
    const showLim = () => { lim.textContent = `Bugun tayyorlangan: ${countToday()} ta (tavsiya: kuniga ${DAY_LIMIT} tagacha)`; };
    $(".hd", w).addEventListener("click", (ev) => {
      if (ev.target.closest("[data-r]")) return;
      w.classList.toggle("min");
      $("[data-t]", w).textContent = w.classList.contains("min") ? "▴" : "▾";
    });
    $("[data-r]", w).addEventListener("click", load);

    async function load() {
      showLim();
      list.textContent = "Yuklanmoqda…";
      try {
        const j = await (await fetch(API)).json();
        const items = (j.items || []).filter((e) => !e.turi || /dacha/i.test(e.turi));
        if (!items.length) { list.textContent = "Faol dacha yo'q. Avval adminda dacha qo'shing."; return; }
        list.innerHTML = "";
        const old = store().oxirgi || {};
        for (const e of items) {
          const d = document.createElement("div");
          d.className = "it";
          d.innerHTML = `<img alt=""><div><b></b><small></small><em></em></div><div class="bt"><button data-p>Joylash</button><button class="c" data-c>Matnni nusxalash</button></div>`;
          if (e.rasmlar?.[0]) $("img", d).src = e.rasmlar[0];
          $("b", d).textContent = e.nomi || "Dacha";
          const n0 = priceOk(e) && e.narx_ish_kuni != null ? money(e.narx_ish_kuni, e.valyuta) : "Narx so'rov bo'yicha";
          $("small", d).textContent = [n0, e.hudud].filter(Boolean).join(" · ");
          if (old[e.id]) $("em", d).textContent = "✓ tayyorlangan: " + old[e.id];
          $("[data-p]", d).addEventListener("click", async (ev) => {
            const b = ev.currentTarget;
            b.disabled = true; logEl.textContent = "";
            try { await post(e, log); } catch (err) { log("❌ Xato: " + err.message); }
            b.disabled = false; showLim();
            if (old[e.id] || store().oxirgi?.[e.id]) $("em", d).textContent = "✓ tayyorlangan: " + today();
          });
          $("[data-c]", d).addEventListener("click", async () => {
            try { await navigator.clipboard.writeText(buildText(e)); log("📋 Matn nusxalandi. Post oynasiga Ctrl+V qiling."); }
            catch (_) { log("⚠️ Nusxalab bo'lmadi"); }
          });
          list.appendChild(d);
        }
      } catch (err) { list.textContent = "API bilan aloqa yo'q: " + err.message; }
    }
    load();
  }

  const start = () => { if (!$("#dachalux-fb")) panel(); };
  if (document.body) start(); else addEventListener("DOMContentLoaded", start);
})();
