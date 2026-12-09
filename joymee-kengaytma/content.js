// DachaLux → Joymee yordamchi (dacha IJARASI, «Kunlik ijaraga beraman → Hovli/dacha»)
// Faqat formani to'ldiradi. "Tayyor" tugmasini foydalanuvchi o'zi bosadi.
(() => {
  if (window.__dachaluxJoymee) return;
  window.__dachaluxJoymee = true;

  const API = "https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot?api=list";
  const FORM_PATH = "/announcements/entity";
  const PENDING = "dachaluxJoymeePending";
  const MAX_PHOTOS = 10;
  const MAX_DESC = 1000;
  const PHONE = "+998 99 777 02 22";
  const VILOYAT = "Toshkent viloyati";
  const TUMAN = "Bo'stonliq tumani";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const norm = (t) => String(t || "").replace(/\s+/g, " ").trim();

  const RU = {
    Bochka: "Бочка", Humson: "Хумсан", Qoronqul: "Каранкуль", Yusufxona: "Юсуфхона", Sijjak: "Сиджак",
    Chorvoq: "Чарвак", "G'azalkent": "Газалкент",
    Gaz: "Газ", Svet: "Свет", Suv: "Вода", Kanalizatsiya: "Канализация", Mebel: "Мебель", Parking: "Парковка",
    "Qo'riqlash": "Охрана", "Bolalar maydonchasi": "Детская площадка", Manzara: "Красивый вид",
    "Ochiq basseyn": "Открытый бассейн", "Yopiq basseyn": "Крытый бассейн", "Sauna: Turk": "Сауна: хаммам",
    "Sauna: Fin": "Сауна: финская", "Mangal / Barbeku": "Мангал / барбекю", PlayStation: "PlayStation", WiFi: "Wi-Fi",
    Bilyard: "Бильярд", Kompyuterlar: "Компьютеры", "Stol tennisi": "Настольный теннис", Karaoke: "Караоке", Kinoteatr: "Кинотеатр",
    "Futbol uchun maydon": "Футбольное поле", "Mini golf": "Мини-гольф", Tapchan: "Тапчан",
    Maktab: "Школа", "Bog'cha": "Детский сад", Magazin: "Магазин", Kafe: "Кафе", Restoran: "Ресторан", Dorixona: "Аптека",
  };
  const ru = (x) => RU[x] || x;
  const fmt = (n) => Number(n || 0).toLocaleString("ru-RU");
  const moneyUz = (n, v) => (v === "USD" ? `${fmt(n)} $` : `${fmt(n)} so'm`);
  const moneyRu = (n, v) => (v === "USD" ? `${fmt(n)} $` : `${fmt(n)} сум`);
  const noEmoji = (t) => String(t || "").replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{25A0}-\u{25FF}]/gu, "").replace(/[ \t]{2,}/g, " ").trim();

  // Telefon: "+998(99)-777-02-22" → "+998 99 777 02 22"
  function phoneFmt(t) {
    const d = String(t || "").replace(/\D/g, "");
    const n = d.length === 9 ? "998" + d : d;
    if (n.length !== 12) return PHONE;
    return `+${n.slice(0, 3)} ${n.slice(3, 5)} ${n.slice(5, 8)} ${n.slice(8, 10)} ${n.slice(10, 12)}`;
  }

  // ---------- React maydonlariga qiymat yozish ----------
  function setVal(el, v) {
    if (!el || v === undefined || v === null || v === "") return false;
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, String(v));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
    return true;
  }
  const inputBy = (ph) => $$("main input").find((i) => i.placeholder === ph);
  const leafText = (t) => $$("main *").find((x) => x.children.length === 0 && norm(x.textContent) === t);

  // ---------- Forma: Kunlik ijaraga beraman → Hovli/dacha ----------
  const hasForm = () => !!inputBy("Sarlavhani kiriting");
  async function openForm(log) {
    if (hasForm()) return true;
    for (const step of ["Kunlik ijaraga beraman", "Hovli/dacha"]) {
      let el = null;
      for (let i = 0; i < 20 && !el; i++) { el = leafText(step); if (!el) await sleep(300); }
      if (!el) { log(`⚠️ «${step}» topilmadi`); return false; }
      el.click();
      await sleep(900);
    }
    for (let i = 0; i < 20 && !hasForm(); i++) await sleep(300);
    return hasForm();
  }

  // Mantine Select: inputni bosib, kerakli variantni tanlash
  async function pickSelect(ph, val) {
    const inp = inputBy(ph);
    if (!inp) return false;
    if (inp.value === val) return true;
    for (let k = 0; k < 3; k++) {
      inp.click(); inp.focus();
      let o = null;
      for (let i = 0; i < 10 && !o; i++) {
        await sleep(250);
        o = $$("[role=option]").find((x) => norm(x.textContent) === val);
      }
      if (o) { o.click(); await sleep(700); }
      if (inp.value === val) { inp.blur(); return true; }
    }
    inp.blur();
    return inp.value === val;
  }

  // ---------- Rasmlar ----------
  async function toFile(u, i) {
    const b = await (await fetch(u)).blob();
    if (/^image\/(jpe?g|png)$/.test(b.type)) {
      const ext = b.type === "image/png" ? "png" : "jpg";
      return new File([b], `dachalux_${i + 1}.${ext}`, { type: b.type });
    }
    // webp va boshqalar → jpg (Joymee faqat jpg/png qabul qiladi)
    const bmp = await createImageBitmap(b);
    const c = document.createElement("canvas");
    c.width = bmp.width; c.height = bmp.height;
    c.getContext("2d").drawImage(bmp, 0, 0);
    const jb = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
    return new File([jb], `dachalux_${i + 1}.jpg`, { type: "image/jpeg" });
  }
  async function uploadPhotos(urls, log) {
    const input = $("main input[type=file]");
    if (!input || !urls.length) return 0;
    const files = [];
    const room = MAX_PHOTOS - photoCount();
    if (room <= 0) { log("⚠️ Formada allaqachon 10 ta rasm bor"); return 0; }
    if (room < MAX_PHOTOS) log(`ℹ️ Formada ${MAX_PHOTOS - room} ta rasm bor edi, yana ${room} ta qo'shiladi`);
    const list = urls.slice(0, room);
    for (const [i, u] of list.entries()) {
      try { files.push(await toFile(u, i)); log(`📷 Rasm ${i + 1}/${list.length} tayyor`); }
      catch (err) { log(`⚠️ Rasm ${i + 1} olinmadi`); }
    }
    if (!files.length) return 0;
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return files.length;
  }
  const photoCount = () => {
    const c = $$("main *").find((x) => x.children.length === 0 && /^\d+\/10$/.test(norm(x.textContent)));
    return c ? parseInt(c.textContent) : 0;
  };

  // ---------- Matnlar ----------
  const cleanName = (e) => String(e.nomi || "").replace(/^\s*dacha\s*[-–—:]?\s*/i, "").trim();
  function buildTitle(e) {
    const nm = cleanName(e);
    if (!nm) return "Ijara Dacha | Аренда Дача";
    let t = `Ijara Dacha - ${nm} | Аренда Дача - ${nm}`;
    if (t.length > 70) t = `Dacha - ${nm} | Дача - ${nm}`;
    return t.slice(0, 70);
  }

  // Tavsif 1000 belgidan oshmasligi kerak: avval to'liq, sig'masa qisqartiriladi
  function buildDesc(e, level = 0) {
    const sh = e.sharoitlar || [];
    const nm = cleanName(e) ? ": " + cleanName(e) : "";
    const tel = phoneFmt(e.telefon);
    const U = [`DACHA IJARASI (sutkalik)${nm}`];
    if (e.hudud) U.push(`Hudud: ${e.hudud}, Bo'stonliq`);
    if (e.narx_ish_kuni) U.push(`Ish kunlari: ${moneyUz(e.narx_ish_kuni, e.valyuta)} / sutka`);
    if (e.narx_dam_olish) U.push(`Dam olish va bayram kunlari: ${moneyUz(e.narx_dam_olish, e.valyuta)} / sutka`);
    else if (e.narx_ish_kuni) U.push("Dam olish va bayram kunlari narx o'zgaradi");
    if (!e.narx_ish_kuni && !e.narx_dam_olish) U.push("Narx: so'rov bo'yicha");
    const fu = [e.sigim && `${e.sigim} kishi`, e.yotoqxona && `${e.yotoqxona} yotoqxona`, e.mehmonxona && `${e.mehmonxona} zal`,
      e.sanuzel && `${e.sanuzel} sanuzel`, e.maydon && `${e.maydon} ${e.maydon_birlik === "sotix" ? "sotix" : "m²"}`,
      e.qavatlar_soni && `${e.qavatlar_soni} qavat`].filter(Boolean);
    if (fu.length) U.push(fu.join(" · "));
    if (sh.length && level < 3) U.push("Sharoitlar: " + sh.join(", "));
    if (e.tavsif && level < 1) U.push("", noEmoji(e.tavsif));
    U.push(`Tel: ${tel}`);

    const R = [`АРЕНДА ДАЧИ (посуточно)${nm}`];
    if (e.hudud) R.push(`Район: ${ru(e.hudud)}, Бостанлык`);
    if (e.narx_ish_kuni) R.push(`Будни: ${moneyRu(e.narx_ish_kuni, e.valyuta)} / сутки`);
    if (e.narx_dam_olish) R.push(`Выходные и праздники: ${moneyRu(e.narx_dam_olish, e.valyuta)} / сутки`);
    else if (e.narx_ish_kuni) R.push("В выходные и праздники цена меняется");
    if (!e.narx_ish_kuni && !e.narx_dam_olish) R.push("Цена: по запросу");
    const fr = [e.sigim && `${e.sigim} чел.`, e.yotoqxona && `спален: ${e.yotoqxona}`, e.mehmonxona && `залов: ${e.mehmonxona}`,
      e.sanuzel && `санузлов: ${e.sanuzel}`, e.maydon && `${e.maydon} ${e.maydon_birlik === "sotix" ? "сот." : "м²"}`,
      e.qavatlar_soni && `этажей: ${e.qavatlar_soni}`].filter(Boolean);
    if (fr.length) R.push(fr.join(" · "));
    if (sh.length && level < 2) R.push("Удобства: " + sh.map(ru).join(", "));
    R.push(`Тел: ${tel}`);

    const s = [...U, "", ...R, "", "Telegram: @dachalux_uz_bot"].join("\n").trim();
    if (s.length > MAX_DESC && level < 3) return buildDesc(e, level + 1);
    return s.slice(0, MAX_DESC);
  }

  // ---------- Asosiy to'ldirish ----------
  async function fill(e, log) {
    log("📂 Forma: Kunlik ijaraga beraman → Hovli/dacha");
    if (!(await openForm(log))) { log("❌ Forma ochilmadi. «E'lon joylash»ni bosib, yana «To'ldirish»ni bos"); return; }
    log("✅ Forma ochildi");
    await sleep(500);

    log("⏳ Rasmlar yuklanmoqda…");
    const pics = [e.muqova, ...(e.rasmlar || [])].filter(Boolean).filter((u, i, a) => a.indexOf(u) === i);
    const before = photoCount();
    const n = await uploadPhotos(pics, log);
    if (n) {
      for (let i = 0; i < 40 && photoCount() < before + n; i++) await sleep(500);
      log(`✅ ${photoCount()} ta rasm qo'shildi` + (pics.length > MAX_PHOTOS ? ` (Joymee'da ko'pi bilan ${MAX_PHOTOS} ta)` : ""));
    } else log("⚠️ Rasm qo'shilmadi");

    setVal(inputBy("Sarlavhani kiriting"), buildTitle(e)) && log("✅ Sarlavha");
    const d = buildDesc(e);
    setVal($('main textarea[name="description"]') || $("main textarea"), d) && log(`✅ Tavsif (UZ + RU, ${d.length}/1000)`);

    const egasi = $$("main input[type=radio]").find((r) => norm(r.closest("label, div")?.textContent) === "Egasi" || r.value === "1");
    if (egasi && !egasi.checked) egasi.click();
    log("✅ Kim joylashtirdi: Egasi");

    const ph = $$("main input[type=tel]").find((i) => i.getClientRects().length);
    if (ph) { ph.focus(); setVal(ph, phoneFmt(e.telefon)); await sleep(200); ph.blur(); log("✅ Telefon"); }

    const odam = (String(e.sigim || "").match(/\d+/g) || []).pop();
    if (odam) setVal(inputBy("Kiriting"), odam) && log(`✅ Necha kishi: ${odam}`);

    const narx = e.narx_ish_kuni || e.narx_dam_olish;
    if (narx) {
      setVal(inputBy("Narxni kiriting"), narx) && log("✅ Narx (ish kuni): " + fmt(narx));
      const want = e.valyuta === "USD" ? "у.e" : "so'm";
      const cb = $$("main button").find((b) => norm(b.textContent) === want);
      if (cb) { cb.click(); log("✅ Valyuta: " + want); } else log("⚠️ Valyutani o'zing tanla");
    } else log("⚠️ Narx yo'q — o'zing yoz");

    (await pickSelect("Viloyat", VILOYAT)) ? log("✅ Viloyat: " + VILOYAT) : log("⚠️ Viloyatni o'zing tanla: " + VILOYAT);
    await sleep(500);
    (await pickSelect("Tuman", TUMAN)) ? log("✅ Tuman: " + TUMAN) : log("⚠️ Tumanni o'zing tanla: " + TUMAN);

    log("🟢 TAYYOR. Hammasini tekshir va «Tayyor»ni O'ZING bos.");
  }

  // ---------- Panel ----------
  function panel() {
    // Shadow DOM: Joymee'ning o'z CSS'i panel ko'rinishini buzmasligi uchun
    const host = document.createElement("div");
    host.id = "dachalux-joymee";
    const w = host.attachShadow({ mode: "open" });
    w.innerHTML = `
      <style>
        :host{all:initial}
        .wrap{position:fixed;right:16px;bottom:16px;z-index:2147483647;width:340px;font:13px/1.4 system-ui,sans-serif;color:#e8f1fa}
        .box{background:#081522;border:1px solid #26394C;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35);overflow:hidden}
        .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#101E2D;cursor:pointer}
        .hd b{flex:1} .hd b span{color:#D4A94F}
        .bd{padding:10px 12px;max-height:60vh;overflow:auto}
        .it{display:flex;gap:8px;align-items:center;padding:6px;border:1px solid #26394C;border-radius:10px;margin-bottom:6px;background:#142536}
        .it img{width:48px;height:48px;object-fit:cover;border-radius:8px;background:#26394C;flex:none}
        .it .tx{flex:1;min-width:0} .it small{color:#8aa3ba;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        button{background:#D4A94F;color:#1a1204;border:0;border-radius:8px;padding:6px 10px;font:600 13px system-ui,sans-serif;cursor:pointer;flex:none}
        button:disabled{opacity:.5}
        .log{white-space:pre-wrap;font-size:12px;color:#b9cde0;margin-top:8px;border-top:1px solid #26394C;padding-top:8px}
        .wrap.min .bd{display:none}
      </style>
      <div class="wrap"><div class="box">
        <div class="hd"><b>DACHA<span>LUX</span> → JOYMEE</b><button data-r>↻</button><span data-t>▾</span></div>
        <div class="bd"><div data-list>Yuklanmoqda…</div><div class="log" data-log></div></div>
      </div></div>`;
    document.body.appendChild(host);
    const list = $("[data-list]", w), logEl = $("[data-log]", w);
    const log = (m) => { logEl.textContent += m + "\n"; logEl.scrollTop = 1e9; };
    $(".hd", w).addEventListener("click", (ev) => { if (!ev.target.closest("[data-r]")) $(".wrap", w).classList.toggle("min"); });
    $("[data-r]", w).addEventListener("click", load);

    let items = [];
    async function run(e, b) {
      if (b) b.disabled = true;
      logEl.textContent = "";
      try { await fill(e, log); } catch (err) { log("❌ Xato: " + err.message); }
      if (b) b.disabled = false;
    }

    async function load() {
      list.textContent = "Yuklanmoqda…";
      try {
        const j = await (await fetch(API)).json();
        items = j.items || [];
        if (!items.length) { list.textContent = "Faol dacha yo'q. Botda dacha qo'shing."; return; }
        list.innerHTML = "";
        for (const e of items) {
          const d = document.createElement("div");
          d.className = "it";
          const price = e.narx_ish_kuni ? moneyUz(e.narx_ish_kuni, e.valyuta) : "Narx so'rov bo'yicha";
          d.innerHTML = `<img alt=""><div class="tx"><b></b><small></small></div><button>To'ldirish</button>`;
          const img = e.muqova || e.kichik || e.rasmlar?.[0];
          if (img) $("img", d).src = img;
          $("b", d).textContent = (e.nomi || "Dacha") + " · " + price;
          $("small", d).textContent = [e.hudud, e.manzil, (e.rasmlar || []).length + " rasm"].filter(Boolean).join(", ");
          $("button", d).addEventListener("click", (ev) => {
            if (location.pathname !== FORM_PATH) {
              sessionStorage.setItem(PENDING, String(e.id));
              location.href = FORM_PATH;
              return;
            }
            run(e, ev.currentTarget);
          });
          list.appendChild(d);
        }
        // Boshqa sahifadan bosilgan bo'lsa: forma ochilgach davom etadi
        const pid = sessionStorage.getItem(PENDING);
        if (pid && location.pathname === FORM_PATH) {
          sessionStorage.removeItem(PENDING);
          const e = items.find((x) => String(x.id) === pid);
          if (e) run(e);
        }
      } catch (err) { list.textContent = "API bilan aloqa yo'q: " + err.message; }
    }
    load();
  }

  const start = () => { if (!$("#dachalux-joymee")) panel(); };
  if (document.body) start(); else addEventListener("DOMContentLoaded", start);
})();
