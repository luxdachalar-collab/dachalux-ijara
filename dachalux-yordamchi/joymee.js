// DachaLux yordamchi — Joymee bo'limi (dacha IJARASI, «Kunlik ijaraga beraman → Hovli/dacha»)
// Faqat formani to'ldiradi. "Tayyor" tugmasini foydalanuvchi o'zi bosadi.
(() => {
  if (!window.DLX) return;

  const FORM_PATH = "/announcements/entity";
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
    "Futbol uchun maydon": "Футбольное поле", "Mini golf": "Мини-гольф", Tapchan: "Топчан", Terassa: "Терраса",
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

  // Tavsif OLX'dagidek qatorma-qator. 1000 belgidan oshsa bosqichma-bosqich qisqaradi:
  // 1) foydalanuvchi tavsifi olinadi, 2) ruscha sharoitlar bir qatorga, 3) o'zbekcha ham bir qatorga, 4) ruscha sharoitlar olinadi
  function buildDesc(e, level = 0) {
    const sh = e.sharoitlar || [];
    const nm = cleanName(e) ? ": " + cleanName(e) : "";
    const tel = phoneFmt(e.telefon);
    const extra = (t) => (t === "Ochiq basseyn" && e.basseyn_ochiq ? ` (${e.basseyn_ochiq})` : "") + (t === "Yopiq basseyn" && e.basseyn_yopiq ? ` (${e.basseyn_yopiq})` : "");
    const row = (A, k, v) => v && A.push(`${k}: ${v}`);
    const list = (A, title, arr, oneLine) => {
      if (!arr.length) return;
      A.push("");
      if (oneLine) A.push(`${title}: ${arr.join(", ")}`);
      else A.push(`${title}:`, ...arr.map((t) => "- " + t));
    };

    const U = [`DACHA IJARASI (sutkalik)${nm}`];
    if (e.tavsif && level < 1) U.push("", noEmoji(e.tavsif));
    U.push("");
    if (e.narx_ish_kuni) U.push(`Ish kuni narxi (Dush–Juma): ${moneyUz(e.narx_ish_kuni, e.valyuta)} / sutka`);
    if (e.narx_dam_olish) U.push(`Dam olish kuni narxi (Shanba–Yakshanba, bayram): ${moneyUz(e.narx_dam_olish, e.valyuta)} / sutka`);
    else if (e.narx_ish_kuni) U.push("Dam olish va bayram kunlari narx o'zgaradi");
    if (!e.narx_ish_kuni && !e.narx_dam_olish) U.push("Narx: so'rov bo'yicha");
    U.push("");
    row(U, "Hudud", e.hudud && `${e.hudud}, Bo'stonliq`);
    row(U, "Sig'imi", e.sigim && `${e.sigim} kishi`);
    row(U, "Yotoqxonalar", e.yotoqxona);
    row(U, "Zallar", e.mehmonxona);
    row(U, "Sanuzellar", e.sanuzel);
    row(U, "Hovli maydoni", e.maydon && `${e.maydon} ${e.maydon_birlik === "sotix" ? "sotix" : "m²"}`);
    row(U, "Qavatlar", e.qavatlar_soni);
    list(U, "Sharoitlari", sh.map((t) => t + extra(t)), level >= 3);
    U.push("", `Tel: ${tel}`);

    const R = [`АРЕНДА ДАЧИ (посуточно)${nm}`, ""];
    if (e.narx_ish_kuni) R.push(`Цена в будни (Пн–Пт): ${moneyRu(e.narx_ish_kuni, e.valyuta)} / сутки`);
    if (e.narx_dam_olish) R.push(`Цена в выходные (Сб–Вс, праздники): ${moneyRu(e.narx_dam_olish, e.valyuta)} / сутки`);
    else if (e.narx_ish_kuni) R.push("В выходные и праздники цена меняется");
    if (!e.narx_ish_kuni && !e.narx_dam_olish) R.push("Цена: по запросу");
    R.push("");
    row(R, "Район", e.hudud && `${ru(e.hudud)}, Бостанлык`);
    row(R, "Вместимость", e.sigim && `${e.sigim} чел.`);
    row(R, "Спальни", e.yotoqxona);
    row(R, "Залы", e.mehmonxona);
    row(R, "Санузлы", e.sanuzel);
    row(R, "Площадь участка", e.maydon && `${e.maydon} ${e.maydon_birlik === "sotix" ? "сот." : "м²"}`);
    row(R, "Этажей", e.qavatlar_soni);
    if (level < 4) list(R, "Удобства", sh.map((t) => ru(t) + extra(t)), level >= 2);
    R.push("", `Тел: ${tel}`);

    const s = [...U, "", "— — —", "", ...R, "", "Telegram: @dachalux_uz_bot"].join("\n").trim();
    if (s.length > MAX_DESC && level < 4) return buildDesc(e, level + 1);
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

  DLX.register({
    key: "joymee", name: "Joymee",
    host: /(^|\.)joymee\.uz$/,
    formUrl: "https://joymee.uz" + FORM_PATH,
    onForm: () => location.pathname === FORM_PATH,
    formHint: "«E'lon joylash» sahifasi",
    actions: [{ label: "To'ldirish", run: fill }],
  });
})();
