// DachaLux → OLX yordamchi (dacha IJARASI, «Посуточная аренда»)
// Faqat formani to'ldiradi. "Опубликовать" tugmasini foydalanuvchi o'zi bosadi.
(() => {
  if (window.__dachaluxOlx) return;
  window.__dachaluxOlx = true;

  const API = "https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot?api=list";
  const MAX_PHOTOS = 12;
  const PHONE = "+998 99 777 02 22";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // Bo'stonliq nomi ishlatilmaydi: faqat Чарвак yoki Газалкент
  const HUDUD_OLX = (h) => /g.?azalkent|humson|qoronqul/i.test(h || "") ? "Газалкент" : "Чарвак";
  const RU = {
    Bochka: "Бочка", Humson: "Хумсан", Qoronqul: "Каранкуль", Yusufxona: "Юсуфхона", Sijjak: "Сиджак",
    Chorvoq: "Чарвак", "G'azalkent": "Газалкент",
    Gaz: "Газ", Svet: "Свет", Suv: "Вода", Kanalizatsiya: "Канализация", Mebel: "Мебель", Parking: "Парковка",
    "Qo'riqlash": "Охрана", "Bolalar maydonchasi": "Детская площадка", Manzara: "Красивый вид",
    "Ochiq basseyn": "Открытый бассейн", "Yopiq basseyn": "Крытый бассейн", "Sauna: Turk": "Сауна: хаммам",
    "Sauna: Fin": "Сауна: финская", "Mangal / Barbeku": "Мангал / барбекю", PlayStation: "PlayStation", WiFi: "Wi-Fi",
    Bilyard: "Бильярд", "Stol tennisi": "Настольный теннис", Karaoke: "Караоке", "Futbol uchun maydon": "Футбольное поле",
    "Mini golf": "Мини-гольф", Maktab: "Школа", "Bog'cha": "Детский сад", Magazin: "Магазин", Kafe: "Кафе",
    Restoran: "Ресторан", Dorixona: "Аптека",
  };
  const ru = (x) => RU[x] || x;
  const fmt = (n) => Number(n || 0).toLocaleString("ru-RU");
  const plural = (n, one, few, many) => {
    const a = Math.abs(Number(n)) % 100, b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b === 1) return one;
    if (b >= 2 && b <= 4) return few;
    return many;
  };
  const sotkiRu = (n) => `${n} ${plural(n, "сотка", "сотки", "соток")}`;
  const noEmoji = (t) => String(t || "").replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{25A0}-\u{25FF}]/gu, "").replace(/[ \t]{2,}/g, " ").trim();
  const money = (n, v) => v === "USD" ? `${fmt(n)} $` : `${fmt(n)} сум`;
  const moneyUz = (n, v) => v === "USD" ? `${fmt(n)} $` : `${fmt(n)} so'm`;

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
  const byName = (n) => $(`[name="parameters.${n}"]`) || document.getElementById(`parameters.${n}`);

  function tick(groupName, labels) {
    const g = byName(groupName);
    if (!g) return 0;
    let n = 0;
    for (const l of labels) {
      const box = $$('[role=checkbox],[role=radio]', g).find((b) => (b.getAttribute("aria-label") || b.textContent).trim() === l);
      if (box && box.getAttribute("aria-checked") !== "true") { box.click(); n++; }
      else if (box) n++;
    }
    return n;
  }

  function clickChip(prefix) {
    const b = $(`[data-cy="${prefix}"]`) || $(`[data-testid^="${prefix}"]`);
    if (b && b.getAttribute("aria-pressed") !== "true") b.click();
    return !!b;
  }

  async function clickText(texts, root = document, tries = 10) {
    for (let i = 0; i < tries; i++) {
      const el = $$("button, [role=button], [role=radio], li, a", root)
        .find((e) => texts.includes(e.textContent.trim()));
      if (el) { el.click(); return true; }
      await sleep(300);
    }
    return false;
  }

  // OLX ochiladigan ro'yxatidan tanlash (focus bilan ochiladi)
  async function pickDrop(label, val) {
    const d = $$('main [data-testid=dropdown]').find((x) => x.querySelector("label")?.textContent.trim() === label);
    if (!d || !val) return false;
    const inp = d.querySelector("input");
    if (inp.value === val) return true;
    document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    inp.blur(); await sleep(200); inp.focus();
    let o = null;
    for (let i = 0; i < 8 && !o; i++) {
      await sleep(250);
      o = $$("[role=option]").filter((x) => x.getClientRects().length).find((x) => x.textContent.trim() === val);
    }
    if (!o) return false;
    for (const ev of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
      o.dispatchEvent(new MouseEvent(ev, { bubbles: true, cancelable: true, view: window }));
    await sleep(400); inp.blur();
    return inp.value === val;
  }

  // ---------- Rasmlar ----------
  async function uploadPhotos(urls, log) {
    const input = $('[data-testid=attach-photos-input]');
    if (!input || !urls?.length) return 0;
    const files = [];
    for (const [i, u] of urls.slice(0, MAX_PHOTOS).entries()) {
      try {
        const r = await fetch(u);
        const b = await r.blob();
        const ext = (b.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
        files.push(new File([b], `dachalux_${i + 1}.${ext}`, { type: b.type || "image/jpeg" }));
        log(`📷 Rasm ${i + 1}/${Math.min(urls.length, MAX_PHOTOS)} yuklandi`);
      } catch (err) { log(`⚠️ Rasm ${i + 1} yuklanmadi`); }
    }
    if (!files.length) return 0;
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return files.length;
  }

  async function waitFor(fn, ms = 12000) {
    for (let t = 0; t < ms; t += 300) { try { if (fn()) return true; } catch (_) {} await sleep(300); }
    return false;
  }

  // ---------- Matn bo'yicha topish ----------
  const norm = (t) => String(t || "").replace(/\s+/g, " ").replace(/\*/g, "").trim();
  // Belgilash katagi (checkbox) — aria-label bo'yicha
  function tickLabels(labels) {
    let n = 0;
    for (const l of labels) {
      const box = $$("[role=checkbox]").find((x) => norm(x.getAttribute("aria-label")) === l);
      if (!box) continue;
      if (box.getAttribute("aria-checked") !== "true") box.click();
      n++;
    }
    return n;
  }
  // Ochiladigan ro'yxat: yozuv bo'yicha, qiymatni moslab (aniq, bo'lmasa "N и более", bo'lmasa eng kattasi)
  async function dropByLabel(label, wantFn) {
    const d = $$("[data-testid=dropdown]").find((x) => norm(x.querySelector("label")?.textContent || x.parentElement?.textContent).startsWith(label));
    const inp = d?.querySelector("input");
    if (!inp) return false;
    document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    inp.blur(); await sleep(200); inp.focus();
    let opts = [];
    for (let i = 0; i < 8 && !opts.length; i++) {
      await sleep(250);
      opts = $$("[role=option], [role=radio]").filter((x) => x.getClientRects().length);
    }
    const o = wantFn(opts);
    if (!o) return false;
    for (const ev of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
      o.dispatchEvent(new MouseEvent(ev, { bubbles: true, cancelable: true, view: window }));
    await sleep(400); inp.blur();
    return true;
  }
  const pickNum = (n) => (opts) => {
    const want = Math.min(Number(n), 6);
    return opts.find((x) => parseInt(norm(x.textContent)) === want);
  };

  // ---------- Narx va valyuta ----------
  function priceInput() {
    return $("[data-testid=price-input]") || $$("input").find((i) => /price|цена/i.test((i.name || "") + (i.id || "") + (i.getAttribute("data-testid") || "")));
  }
  async function setCurrency(v) {
    const want = String(v || "UZS").toUpperCase() === "UZS" ? "сум" : "у.е.";
    const pin = priceInput();
    let box = pin;
    for (let i = 0; i < 6 && box && !box.querySelector?.("[data-testid=dropdown] input"); i++) box = box.parentElement;
    const inp = (box && box.querySelector("[data-testid=dropdown] input")) || $('[data-cy=price-field] [data-testid=dropdown] input');
    if (!inp) return false;
    if (inp.value === want) return true;
    for (let k = 0; k < 3; k++) {
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      inp.blur(); await sleep(150); inp.focus();
      let opt = null;
      for (let i = 0; i < 8 && !opt; i++) {
        await sleep(250);
        opt = $$("[role=radio], [role=option]").find((r) => norm(r.textContent) === want && r.getClientRects().length);
      }
      if (opt) {
        for (const ev of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
          opt.dispatchEvent(new MouseEvent(ev, { bubbles: true, cancelable: true, view: window }));
        await sleep(400); inp.blur();
        if (inp.value === want || /сум|у\.е\./.test(inp.value)) return true;
      }
    }
    return false;
  }

  // ---------- Kategoriya: Недвижимость → Посуточная аренда → Дома / Дачи ----------
  const catText = () => ($('[data-testid=category-field-container]')?.innerText || "") + " " + ($('[data-testid=posting-select-category]')?.innerText || "");
  const catOk = () => /Посуточн/.test(catText()) && /Дач/.test(catText());
  const hasForm = () => !!$('[data-testid=posting-title]');
  async function setCategory() {
    if (catOk()) return true;
    // 1) OLX o'zi taklif qilgan "Дома / Дачи — Недвижимость / Посуточная аренда"
    const sug = $$("button, [role=button], a, div, li")
      .filter((x) => x.children.length < 6 && /Дома \/ Дачи/.test(x.textContent) && /Посуточн/.test(x.textContent) && x.textContent.length < 120)
      .sort((x, y) => x.textContent.length - y.textContent.length)[0];
    if (sug && !/Изменить/.test(sug.textContent)) { sug.click(); await sleep(1200); if (catOk() || hasForm()) return true; }
    // 2) qo'lda yo'l
    const btn = $('[data-testid=posting-select-category] button') || $$("button, a, [role=button]").find((b) => b.textContent.trim() === "Изменить");
    if (!btn) return hasForm();
    btn.click(); await sleep(900);
    const steps = [["Недвижимость"], ["Посуточная аренда"], ["Дома / Дачи", "Дома/Дачи", "Дачи", "Дома"]];
    for (const st of steps) {
      if (!(await clickText(st, document, 8))) break;
      await sleep(800);
    }
    await sleep(1200);
    return catOk() || hasForm();
  }

  // ---------- Matnlar ----------
  function buildTitle(e) {
    const nm = String(e.nomi || "").replace(/^\s*dacha\s*[-–—:]?\s*/i, "").trim();
    if (!nm) return "Ijara Dacha | Аренда Дача";
    let t = `Ijara Dacha - ${nm} | Аренда Дача - ${nm}`;
    if (t.length > 70) t = `Dacha - ${nm} | Дача - ${nm}`;
    return t.slice(0, 70);
  }

  function priceLinesUz(e) {
    const L = [];
    if (e.narx_ish_kuni) L.push(`Ish kuni narxi (Dush–Juma): ${moneyUz(e.narx_ish_kuni, e.valyuta)} / sutka`);
    if (e.narx_dam_olish) L.push(`Dam olish kuni narxi (Shanba–Yakshanba, bayram): ${moneyUz(e.narx_dam_olish, e.valyuta)} / sutka`);
    if (!L.length) L.push("Narx: so'rov bo'yicha");
    return L;
  }
  function priceLinesRu(e) {
    const L = [];
    if (e.narx_ish_kuni) L.push(`Цена в будни (Пн–Пт): ${money(e.narx_ish_kuni, e.valyuta)} / сутки`);
    if (e.narx_dam_olish) L.push(`Цена в выходные (Сб–Вс, праздники): ${money(e.narx_dam_olish, e.valyuta)} / сутки`);
    if (!L.length) L.push("Цена: по запросу");
    return L;
  }

  function buildDesc(e) {
    const U = [], R = [];
    const row = (A, k, v) => v && A.push(`${k}: ${v}`);
    // O'zbekcha
    U.push(`DACHA IJARASI (sutkalik)${e.nomi ? ": " + e.nomi : ""}`);
    if (e.tavsif) U.push("", noEmoji(e.tavsif));
    U.push("", ...priceLinesUz(e));
    U.push("");
    row(U, "Hudud", e.hudud);
    row(U, "Sig'imi", e.sigim && `${e.sigim} kishi`);
    row(U, "Yotoqxonalar", e.yotoqxona);
    row(U, "Zallar", e.mehmonxona);
    row(U, "Sanuzellar", e.sanuzel);
    row(U, "Hovli maydoni", e.maydon && `${e.maydon} ${e.maydon_birlik === "sotix" ? "sotix" : "m²"}`);
    row(U, "Qavatlar", e.qavatlar_soni);
    const sh = e.sharoitlar || [];
    if (sh.length) U.push("", "Sharoitlari:", ...sh.map((t) => "- " + t + (t === "Ochiq basseyn" && e.basseyn_ochiq ? ` (${e.basseyn_ochiq})` : "") + (t === "Yopiq basseyn" && e.basseyn_yopiq ? ` (${e.basseyn_yopiq})` : "")));
    if (e.atrofida?.length) U.push("", "Atrofida: " + e.atrofida.join(", "));
    U.push("", "Bron va savollar uchun: " + (e.telefon || PHONE));
    // Ruscha
    R.push(`АРЕНДА ДАЧИ (посуточно)${e.nomi ? ": " + e.nomi : ""}`, "", ...priceLinesRu(e), "");
    row(R, "Район", e.hudud && ru(e.hudud) + ", " + HUDUD_OLX(e.hudud));
    row(R, "Вместимость", e.sigim && `${e.sigim} чел.`);
    row(R, "Спальни", e.yotoqxona);
    row(R, "Залы", e.mehmonxona);
    row(R, "Санузлы", e.sanuzel);
    row(R, "Площадь участка", e.maydon && (e.maydon_birlik === "sotix" ? sotkiRu(e.maydon) : `${e.maydon} м²`));
    row(R, "Этажей", e.qavatlar_soni);
    if (sh.length) R.push("", "Удобства:", ...sh.map((t) => "- " + ru(t) + (t === "Ochiq basseyn" && e.basseyn_ochiq ? ` (${e.basseyn_ochiq})` : "") + (t === "Yopiq basseyn" && e.basseyn_yopiq ? ` (${e.basseyn_yopiq})` : "")));
    if (e.atrofida?.length) R.push("", "Рядом: " + e.atrofida.map(ru).join(", "));
    R.push("", "Бронь и вопросы: " + (e.telefon || PHONE));
    let s = [...U, "", "— — —", "", ...R, "", "DachaLux — аренда дач / dacha ijarasi. Telegram: @dachalux_uz_bot"].join("\n").trim();
    while (s.length < 40) s += "\nBatafsil ma'lumot uchun qo'ng'iroq qiling.";
    return s.slice(0, 9000);
  }

  // ---------- Asosiy to'ldirish ----------
  async function fill(e, log) {
    log("📂 Kategoriya: Недвижимость → Посуточная аренда → Дома / Дачи");
    const ok = await setCategory();
    log(ok ? "✅ Kategoriya tanlandi" : "⚠️ Kategoriyani o'zing tanla: Недвижимость → Посуточная аренда, keyin yana \"To'ldirish\"ni bos");
    if (!ok) log("ℹ️ Kategoriya tanlangach, qolgan maydonlar to'ldiriladi");
    await waitFor(() => $("[data-testid=posting-title]") && priceInput() && $("[data-cy=private_business_private]"));
    await sleep(800);

    setVal($('[data-testid=posting-title]'), buildTitle(e)) && log("✅ Sarlavha (ruscha)");
    setVal($('[data-testid=posting-description-text-area]'), buildDesc(e)) && log("✅ Tavsif (UZ + RU)");

    // OLX'da narx maydoni majburiy: ish kuni narxi qo'yiladi, dam olish kuni narxi tavsifda
    const narx = e.narx_ish_kuni || e.narx_dam_olish;
    if (narx) {
      setVal(priceInput(), narx) && log("✅ Narx (ish kuni): " + fmt(narx));
      log((await setCurrency(e.valyuta)) ? "✅ Valyuta" : "⚠️ Valyutani o'zing tanla (у.е. / сум)");
    } else {
      const neg = $$('[data-testid=parameters-field-widget] input[type=checkbox]')[0];
      if (neg && !neg.checked) neg.click();
      log("ℹ️ Narx yo'q → «Договорная»");
    }

    (clickChip("private_business_private") || (await clickText(["Частное лицо"], document, 3))) && log("✅ Частное лицо");

    // Majburiy maydonlar
    const rooms = (Number(e.yotoqxona || 0) + Number(e.mehmonxona || 0)) || "";
    setVal(byName("number_of_rooms"), rooms) && log("✅ Xonalar");
    const m2 = e.maydon_birlik === "sotix" ? "" : e.maydon;
    setVal(byName("total_area"), m2 || e.umumiy_maydon) && log("✅ Umumiy maydon");
    setVal(byName("total_living_area"), e.umumiy_maydon);
    setVal(byName("total_floors"), e.qavatlar_soni);
    setVal(byName("guests"), (String(e.sigim || "").match(/\d+/g) || []).pop());
    const ta = byName("total_area");
    if (ta && !ta.value && e.maydon_birlik === "sotix" && e.maydon) {
      setVal(ta, Number(e.maydon) * 100);
      log(`ℹ️ «Общая площадь» = ${Number(e.maydon) * 100} m² (${e.maydon} sotix). Kerak bo'lsa o'zgartir`);
    } else if (ta && !ta.value) log("⚠️ «Общая площадь» bo'sh — o'zing yoz");

    const has = (re) => (e.sharoitlar || []).some((t) => re.test(t));
    (await pickDrop("Тип дома", "Дача")) && log("✅ Uy turi: Дача");
    (await pickDrop("Электричество", has(/^svet/i) ? "Есть" : "Нет")) && log("✅ Elektr");
    (await pickDrop("Газ", has(/^gaz/i) ? "Магистральный" : "Нет")) && log("✅ Gaz");
    if (e.sanuzel) (await pickDrop("Санузел", Number(e.sanuzel) >= 2 ? "2 санузла и более" : "Раздельный")) && log("✅ Sanuzel");
    if (has(/^suv/i)) tick("water", ["В доме"]) && log("✅ Suv");
    const mebel = has(/mebel/i);
    const fb = $(`[data-testid^="parameters.furnished"][data-testid*="_${mebel ? "yes" : "no"}"]`);
    if (fb && !/_active$/.test(fb.getAttribute("data-testid"))) fb.click();
    const com = $('[data-testid^="parameters.comission_no"]');
    if (com && !/_active$/.test(com.getAttribute("data-testid"))) com.click();
    tick("location", ["В предгорьях"]) && log("✅ Joylashuv turi: В предгорьях");

    const ph = $('[data-testid=phone] input') || $('input[name=phone]');
    const tel = e.telefon || PHONE;
    if (ph && ph.value.replace(/\D/g, "").length < 12) {
      ph.focus(); setVal(ph, tel); await sleep(300); ph.blur();
      log("✅ Telefon");
    }

    // Shahar: Чарвак yoki Газалкент (Бостанлык emas)
    const city = HUDUD_OLX(e.hudud);
    const loc = $('[data-testid=autosuggest-location-search-input]') || $$('input').find((i) => /город|индекс/i.test(i.placeholder || ''));
    if (loc && loc.value === city) log("✅ Shahar: " + city);
    else if (loc) {
      loc.focus(); setVal(loc, ""); setVal(loc, city);
      let opt = null;
      for (let i = 0; i < 15 && !opt; i++) {
        await sleep(300);
        opt = $$('[data-testid=location-list-item]').find((o) => o.textContent.includes(city) && o.textContent.includes("Ташкентская"));
      }
      if (opt) { opt.click(); log("✅ Shahar: " + city); }
      else log("⚠️ Shaharni o'zing tanla: " + city);
    }

    // Spальные места = botdagi sig'imning yuqori soni
    const beds = Number(e.yotoqxona) || 0;
    if (beds && (await dropByLabel("Количество спальных мест", pickNum(beds)))) log("✅ Спальные места: " + beds);
    // Удобства — botdagi sharoitlarga mos
    const SH = [
      [/wifi|wi-fi/i, ["Wi-Fi"]], [/mangal|barbek/i, ["Мангал / Барбек"]],
      [/basseyn/i, ["Бассейн"]], [/sauna/i, ["Баня / Сауна"]],
      [/bilyard/i, ["Бильярд"]], [/karaoke/i, ["Караоке"]], [/stol tennis/i, ["Настольный теннис"]],
      [/futbol/i, ["Футбольное поле"]], [/tapchan/i, ["Тапчан"]], [/parking/i, ["Парковка"]],
      [/playstation/i, ["Телевизор"]], [/manzara/i, ["Терраса / Балкон"]],
      [/bolalar/i, ["Детская площадка"]], [/^suv|\|\s*suv/i, ["Водоснабжение"]], [/kanaliz/i, ["Канализация"]],
    ];
    const shs = (e.sharoitlar || []).join(" | ");
    const am = SH.filter(([re]) => re.test(shs)).flatMap(([, l]) => l);
    const k = tickLabels(am);
    if (am.length) log(`✅ Удобства: ${k} ta belgilandi`);

    log("⏳ Rasmlar yuklanmoqda…");
    const pics = [e.muqova, ...(e.rasmlar || [])].filter(Boolean).filter((u, i, a) => a.indexOf(u) === i);
    const n = await uploadPhotos(pics, log);
    log(n ? `✅ ${n} ta rasm qo'shildi` : "⚠️ Rasm qo'shilmadi");

    // Yakuniy tekshiruv: bo'sh qolganlarini qayta to'ldirish
    const pi = priceInput();
    if (narx && pi && !pi.value) { setVal(pi, narx); await sleep(300); if (await setCurrency(e.valyuta)) log("✅ Narx qayta yozildi"); }
    const pv = $("[data-cy=price-field] [data-testid=dropdown] input");
    if (narx && pv && !pv.value) { (await setCurrency(e.valyuta)) && log("✅ Valyuta qayta tanlandi"); }
    const pr = $("[data-cy=private_business_private]");
    if (pr && pr.getAttribute("aria-pressed") !== "true") { pr.click(); log("✅ Частное лицо qayta bosildi"); }
    log((priceInput()?.value ? "✅ Narx: " + priceInput().value : "⚠️ Narx bo'sh") + " | " + (pv?.value || "valyuta yo'q"));

    log("🟢 TAYYOR. Hammasini tekshir va «Опубликовать»ni O'ZING bos.");
  }

  // ---------- Panel ----------
  function panel() {
    const w = document.createElement("div");
    w.id = "dachalux-olx";
    w.innerHTML = `
      <style>
        #dachalux-olx{position:fixed;right:16px;bottom:16px;z-index:2147483647;width:340px;font:13px/1.4 system-ui,sans-serif;color:#e8f1fa}
        #dachalux-olx .box{background:#081522;border:1px solid #26394C;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35);overflow:hidden}
        #dachalux-olx .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#101E2D;cursor:pointer}
        #dachalux-olx .hd b{flex:1} #dachalux-olx .hd b span{color:#D4A94F}
        #dachalux-olx .bd{padding:10px 12px;max-height:60vh;overflow:auto}
        #dachalux-olx .it{display:flex;gap:8px;align-items:center;padding:6px;border:1px solid #26394C;border-radius:10px;margin-bottom:6px;background:#142536}
        #dachalux-olx .it img{width:48px;height:48px;object-fit:cover;border-radius:8px;background:#26394C}
        #dachalux-olx .it div{flex:1;min-width:0} #dachalux-olx .it small{color:#8aa3ba;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        #dachalux-olx button{background:#D4A94F;color:#1a1204;border:0;border-radius:8px;padding:6px 10px;font-weight:600;cursor:pointer}
        #dachalux-olx button:disabled{opacity:.5}
        #dachalux-olx .log{white-space:pre-wrap;font-size:12px;color:#b9cde0;margin-top:8px;border-top:1px solid #26394C;padding-top:8px}
        #dachalux-olx.min .bd{display:none}
      </style>
      <div class="box">
        <div class="hd"><b>DACHA<span>LUX</span> → OLX</b><button data-r>↻</button><span data-t>▾</span></div>
        <div class="bd"><div data-list>Yuklanmoqda…</div><div class="log" data-log></div></div>
      </div>`;
    document.body.appendChild(w);
    const list = $("[data-list]", w), logEl = $("[data-log]", w);
    const log = (m) => { logEl.textContent += m + "\n"; logEl.scrollTop = 1e9; };
    $(".hd", w).addEventListener("click", (ev) => { if (!ev.target.closest("[data-r]")) w.classList.toggle("min"); });
    $("[data-r]", w).addEventListener("click", load);

    async function load() {
      list.textContent = "Yuklanmoqda…";
      try {
        const j = await (await fetch(API)).json();
        // Faqat OLX belgilangan e'lonlar
        const items = (j.items || []).filter((e) => !e.platformalar?.length || e.platformalar.includes("OLX"));
        if (!items.length) { list.textContent = "OLX uchun belgilangan faol dacha yo'q. Adminda dacha qo'shib, «Qayerga joylansin»da OLX'ni belgilang."; return; }
        list.innerHTML = "";
        for (const e of items) {
          const d = document.createElement("div");
          d.className = "it";
          const price = e.narx_ish_kuni ? moneyUz(e.narx_ish_kuni, e.valyuta) : "Narx so'rov bo'yicha";
          d.innerHTML = `<img alt=""><div><b></b><small></small></div><button>To'ldirish</button>`;
          if (e.muqova || e.rasmlar?.[0]) $("img", d).src = e.muqova || e.rasmlar[0];
          $("b", d).textContent = (e.nomi ? e.nomi + " · " : "") + "Dacha · " + price;
          $("small", d).textContent = [e.hudud, e.manzil].filter(Boolean).join(", ");
          $("button", d).addEventListener("click", async (ev) => {
            const b = ev.currentTarget;
            if (!location.pathname.startsWith("/adding")) { log("ℹ️ Avval «Подать объявление» sahifasini och"); return; }
            b.disabled = true; logEl.textContent = "";
            try { await fill(e, log); } catch (err) { log("❌ Xato: " + err.message); }
            b.disabled = false;
          });
          list.appendChild(d);
        }
      } catch (err) { list.textContent = "API bilan aloqa yo'q: " + err.message; }
    }
    load();
  }

  const start = () => { if (!$("#dachalux-olx")) panel(); };
  if (document.body) start(); else addEventListener("DOMContentLoaded", start);
})();
