// DachaLux — dacha ijarasi: Telegram bot + Mini App API
// Asos: Uy Taklif boti (faqat dacha qismi). Depozit va bron yo'q: faqat narx va ma'lumot.
import { createClient } from "jsr:@supabase/supabase-js@2";

const TOKEN = Deno.env.get("BOT_TOKEN") ?? "";
const ADMIN_IDS = (Deno.env.get("ADMIN_IDS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
let SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
if (!SERVICE_KEY) {
  try { SERVICE_KEY = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default ?? ""; } catch (_) { /* */ }
}
const db = createClient(SUPABASE_URL, SERVICE_KEY);
const API = "https://api.telegram.org/bot" + TOKEN;
const MINI_URL = Deno.env.get("MINI_URL") ?? "https://luxdachalar-collab.github.io/dachalux-ijara/";
const MINI_VER = "44"; // Mini App yangilanganda oshiring — Telegram keshini yangilaydi
const BUCKET = "dacha-rasmlar";
const TABLE = "dachalar";
// egasi_tel va izoh bu yerda YO'Q — ular faqat admin uchun
const PUBLIC_FIELDS = "id,turi,nomi,dacha_kodi,hudud,manzil,moljal,narx_ish_kuni,narx_dam_olish,narx_muddati,dam_kelishuv,valyuta,sigim,yotoqxona,mehmonxona,sanuzel,maydon,maydon_birlik,umumiy_maydon,qavatlar_soni,sharoitlar,basseyn_ochiq,basseyn_yopiq,kompyuter,atrofida,tavsif,telefon,rasmlar,muqova,kichik,platformalar,yaratilgan,video_instagram,video_youtube,mehmon_turi";
const STATUSES = ["faol", "yashirin"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
};
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { ...CORS, "content-type": "application/json" } });

const enc = new TextEncoder();
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
async function hmac(key: Uint8Array, msg: string) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
async function webhookSecret(): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", enc.encode("dachalux:" + TOKEN));
  return hex(new Uint8Array(h)).slice(0, 48);
}

// Telegram Mini App initData tekshiruvi (rasmiy usul)
async function verifyInit(initData: string): Promise<any | null> {
  if (!initData) return null;
  const p = new URLSearchParams(initData);
  const hash = p.get("hash");
  if (!hash) return null;
  p.delete("hash");
  const dcs = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => k + "=" + v).join("\n");
  const secret = await hmac(enc.encode("WebAppData"), TOKEN);
  if (hex(await hmac(secret, dcs)) !== hash) return null;
  const age = Date.now() / 1000 - Number(p.get("auth_date") ?? 0);
  if (age > 7 * 86400) return null;
  try { return JSON.parse(p.get("user") ?? "null"); } catch (_) { return null; }
}

const BOT_USERNAME = Deno.env.get("BOT_USERNAME") ?? "dachalux_uz_bot";
async function tg(method: string, body: Record<string, unknown>) {
  const r = await fetch(API + "/" + method, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return await r.json();
}

const isAdmin = (id: number | string) => ADMIN_IDS.includes(String(id));
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// Telefon: +998(99)-008-72-72
const ph = (p: unknown) => {
  const t = String(p ?? "").trim(); let d = t.replace(/\D/g, ""); if (t.startsWith("+998") || (d.length === 12 && d.startsWith("998"))) d = d.slice(3);
  return d.length === 9 ? `+998(${d.slice(0, 2)})-${d.slice(2, 5)}-${d.slice(5, 7)}-${d.slice(7)}` : String(p ?? "");
};
const fmt = (n: unknown) => (n == null ? "—" : Number(n).toLocaleString("en-US").replace(/,/g, " "));
// Narx: ish kuni va dam olish kuni alohida
const money = (n: unknown, val: unknown, ru = false) =>
  n == null ? "" : val === "USD" ? "$" + fmt(n) : fmt(n) + (ru ? " сум" : " so'm");
function narxLines(e: any, ru = false): string[] {
  const L: string[] = [];
  if (e.narx_ish_kuni != null) L.push(`${ru ? "Будни" : "Ish kuni"}: ${money(e.narx_ish_kuni, e.valyuta, ru)}`);
  if (e.dam_kelishuv) L.push(`${ru ? "Выходные" : "Dam olish kuni"}: ${ru ? "договорная" : "kelishuv asosida"}`);
  else if (e.narx_dam_olish != null) L.push(`${ru ? "Выходные" : "Dam olish kuni"}: ${money(e.narx_dam_olish, e.valyuta, ru)}`);
  if (!L.length) L.push(ru ? "Цена договорная" : "Narx kelishuv asosida");
  return L;
}

async function notifyAdmins(html: string) {
  for (const id of ADMIN_IDS) {
    await tg("sendMessage", { chat_id: id, text: html, parse_mode: "HTML", disable_web_page_preview: true });
  }
}

// ---------- Til (UZ / RU) ----------
type Lang = "uz" | "ru";
const TXT = {
  uz: {
    homes: "🏡 Dachalar", contact: "📞 Bog'lanish", lang: "🌐 Tilni o'zgartirish", back: "⬅️ Orqaga",
    sendPhone: "📞 Raqamni yuborish", askPhone: "📞 Biz bilan bog'lanish:\n☎️ +998 99 777 02 22\n✈️ Telegram: @dachalux1",
    thanks: "✅ Rahmat! Operatorimiz tez orada siz bilan bog'lanadi.",
    welcome: "Assalomu alaykum! 🏡 DachaLux botiga xush kelibsiz.\nIjaraga beriladigan dachalarni ko'rish uchun pastdagi tugmani bosing 👇",
    open: "🏡 Dachalarni ko'rish", orMenu: "Yoki menyudan tanlang:", menuBtn: "🏡 Dachalar",
    interest: (n: number) => `✅ Dacha #${n} bo'yicha so'rovingiz qabul qilindi!\nTezroq bog'lanishimiz uchun raqamingizni yuboring 👇`,
  },
  ru: {
    homes: "🏡 Дачи", contact: "📞 Связаться", lang: "🌐 Сменить язык", back: "⬅️ Назад",
    sendPhone: "📞 Отправить номер", askPhone: "📞 Связаться с нами:\n☎️ +998 99 777 02 22\n✈️ Telegram: @dachalux1",
    thanks: "✅ Спасибо! Наш оператор скоро свяжется с вами.",
    welcome: "Здравствуйте! 🏡 Добро пожаловать в бот DachaLux.\nЧтобы посмотреть дачи в аренду, нажмите кнопку ниже 👇",
    open: "🏡 Смотреть дачи", orMenu: "Или выберите в меню:", menuBtn: "🏡 Дачи",
    interest: (n: number) => `✅ Ваша заявка по даче #${n} принята!\nОтправьте свой номер, чтобы мы быстрее связались с вами 👇`,
  },
};
const miniUrl = (l: Lang, extra = "") => MINI_URL + "?v=" + MINI_VER + "&lang=" + l + extra;
async function getLang(id: number): Promise<Lang | null> {
  const { data } = await db.from("bot_foydalanuvchilar").select("til").eq("tg_id", id).maybeSingle();
  return data?.til === "ru" ? "ru" : data?.til === "uz" ? "uz" : null;
}
async function setLang(id: number, til: Lang) {
  await db.from("bot_foydalanuvchilar").upsert({ tg_id: id, til });
}
const langPicker = {
  inline_keyboard: [[{ text: "🇺🇿 O'zbekcha", callback_data: "lang:uz" }, { text: "🇷🇺 Русский", callback_data: "lang:ru" }]],
};
const clientKeyboard = (l: Lang) => ({
  keyboard: [[{ text: TXT[l].homes, web_app: { url: miniUrl(l) } }], [{ text: TXT[l].contact }, { text: TXT[l].lang }]],
  resize_keyboard: true,
});
const adminKeyboard = (l: Lang) => ({
  keyboard: [
    [{ text: "⚙️ Admin panel", web_app: { url: MINI_URL + "?v=" + MINI_VER + "&mode=admin" } }],
    [{ text: TXT[l].homes, web_app: { url: miniUrl(l) } }],
    [{ text: TXT[l].lang }],
  ],
  resize_keyboard: true,
});
const contactKeyboard = (l: Lang) => ({
  keyboard: [[{ text: TXT[l].sendPhone, request_contact: true }], [{ text: TXT[l].back }]],
  resize_keyboard: true,
  one_time_keyboard: true,
});
const isTxt = (text: string, key: "contact" | "lang" | "back") => text === TXT.uz[key] || text === TXT.ru[key];

async function welcome(chat: number, from: number, l: Lang, send: Send) {
  await tg("setChatMenuButton", { chat_id: chat, menu_button: { type: "web_app", text: TXT[l].menuBtn, web_app: { url: miniUrl(l) } } });
  if (isAdmin(from)) {
    return send("sendMessage", {
      chat_id: chat,
      text: "👨‍💼 Admin panel.\nDacha qo'shish va boshqarish uchun pastdagi ⚙️ Admin panel tugmasini bosing.",
      reply_markup: adminKeyboard(l),
    });
  }
  await send("sendMessage", {
    chat_id: chat,
    text: TXT[l].welcome,
    reply_markup: { inline_keyboard: [[{ text: TXT[l].open, web_app: { url: miniUrl(l) } }]] },
  });
  return send("sendMessage", { chat_id: chat, text: TXT[l].orMenu, reply_markup: clientKeyboard(l) });
}

// ---------- Chatni toza saqlash ----------
// Bot oxirgi javobining xabar raqamlari bot_foydalanuvchilar.xabarlar ustunida saqlanadi.
// Foydalanuvchi keyingi qadamni bosganda: yangi javob chiqadi, keyin oldingi javob va
// foydalanuvchining o'z xabari (/start, tugma matni, kontakt) o'chiriladi. Chatda faqat oxirgi javob qoladi.
// Adminlarga boradigan bildirishnomalar bu ro'yxatga kirmaydi, ular o'chmaydi.
type Send = (method: string, body: Record<string, unknown>) => Promise<any>;
function tracker() {
  const ids: number[] = [];
  const send: Send = async (method, body) => {
    const r = await tg(method, body);
    if (r?.ok && r.result?.message_id) ids.push(r.result.message_id);
    return r;
  };
  return { ids, send };
}
async function getMsgs(id: number): Promise<number[]> {
  const { data } = await db.from("bot_foydalanuvchilar").select("xabarlar").eq("tg_id", id).maybeSingle();
  return (data?.xabarlar || []).map(Number).filter((x: number) => x > 0);
}
async function setMsgs(id: number, ids: number[]) {
  await db.from("bot_foydalanuvchilar").upsert({ tg_id: id, xabarlar: ids.slice(-50) });
}
// Oldingi javoblarni (va kerak bo'lsa foydalanuvchi xabarini) o'chirib, yangilarini eslab qoladi
async function tidy(chat: number, user: number, newIds: number[], userMsgs: number[] = []) {
  const old = await getMsgs(user).catch(() => [] as number[]);
  const del = [...new Set([...old, ...userMsgs])].filter((x) => !newIds.includes(x));
  if (del.length) await tg("deleteMessages", { chat_id: chat, message_ids: del.slice(-100) }).catch(() => {});
  await setMsgs(user, newIds).catch(() => {});
}
// Mini App'dan yuborilgan xabarlar: hozir o'chirmaymiz, faqat ro'yxatga qo'shamiz (keyingi qadamda o'chadi)
async function remember(user: number, ids: number[]) {
  if (!ids.length) return;
  const old = await getMsgs(user).catch(() => [] as number[]);
  await setMsgs(user, [...old, ...ids]).catch(() => {});
}

async function handle(u: any) {
  const cq = u.callback_query;
  const m = u.message;
  const chat = cq ? (cq.message?.chat.id ?? cq.from.id) : m?.chat.id;
  const from = cq ? cq.from.id : m?.from?.id;
  if (!chat || !from) return;
  const t = tracker();
  await reply(u, t.send);
  // Faqat shaxsiy chatda tozalaymiz (guruhlarga tegmaymiz)
  const priv = cq ? cq.message?.chat.type === "private" : m.chat.type === "private";
  if (!priv) return;
  const userMsgs = m?.message_id ? [m.message_id] : [];
  if (cq || t.ids.length) await tidy(chat, from, t.ids, userMsgs);
}

// ---------- Bot xabarlari ----------
async function reply(u: any, send: Send) {
  const cq = u.callback_query;
  if (cq) {
    const d = String(cq.data ?? "");
    if (d === "lang:uz" || d === "lang:ru") {
      const l = d.slice(5) as Lang;
      await setLang(cq.from.id, l);
      await tg("answerCallbackQuery", { callback_query_id: cq.id, text: l === "ru" ? "Русский ✅" : "O'zbekcha ✅" });
      if (cq.message) await tg("deleteMessage", { chat_id: cq.message.chat.id, message_id: cq.message.message_id }).catch(() => {});
      return welcome(cq.message?.chat.id ?? cq.from.id, cq.from.id, l, send);
    }
    if (d.startsWith("tv:") && isAdmin(cq.from.id)) return tvTugma(cq);
    if (d.startsWith("mc:") && isAdmin(cq.from.id)) return mcTugma(cq);
    return tg("answerCallbackQuery", { callback_query_id: cq.id });
  }

  const m = u.message;
  if (!m) return;
  const chat = m.chat.id;
  const from = m.from?.id;
  const text: string = m.text ?? "";
  const admin = isAdmin(from);

  if (text === "/id") {
    return send("sendMessage", { chat_id: chat, text: "Sizning Telegram ID: " + from });
  }
  if (admin && /^\/avto(_yoq|_toxtat)?$/.test(text)) {
    if (text === "/avto_yoq") await setSet("avtopost_yoqilgan", "1");
    if (text === "/avto_toxtat") await setSet("avtopost_yoqilgan", null);
    const off = await avtoToxta();
    return send("sendMessage", { chat_id: chat, text: off
      ? "⏸ Avtopostlar TO'XTATILGAN (Instagram, Facebook, Reels, YouTube, TikTok, Threads).\nYoqish uchun: /avto_yoq"
      : "▶️ Avtopostlar YOQILGAN — jadval bo'yicha chiqadi.\nTo'xtatish uchun: /avto_toxtat" });
  }
  if (text === "/video" && admin) return tvPanel(chat);
  if (text === "/mac" && admin) return mcPanel(chat);
  // Mac dasturi ochgan havola: /start mac_<kalit izi> — admin tasdiqlasa, o'sha Mac video yuklay oladi
  const mac = admin && text.match(/^\/start mac_([\w-]{43})$/);
  if (mac) {
    return tg("sendMessage", { chat_id: chat, text: "💻 Yangi Mac videolar yuklash uchun ulanmoqchi. Buni hozir o'zingiz boshlagan bo'lsangiz, tasdiqlang.",
      reply_markup: { inline_keyboard: [[{ text: "✅ Ha, bu mening Mac'im", callback_data: "tv:mac:" + mac[1] }]] } });
  }
  if (text === "/tiktok" && admin) {
    if (!TT_KEY || !TT_SECRET) return send("sendMessage", { chat_id: chat, text: "TikTok kalitlari (TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET) hali Supabase'ga qo'shilmagan." });
    return send("sendMessage", { chat_id: chat, text: "🎵 DachaLux TikTok akkauntini ulash (havola 1 soat ishlaydi):",
      reply_markup: { inline_keyboard: [[{ text: "TikTok'ni ulash", url: await ttAuthUrl() }]] } });
  }

  // Ulashilgan post orqali kelgan: /start e123 -> e'lonni Mini App'da ochish tugmasi
  const sp = text.match(/^\/start e(\d+)$/);
  if (sp) {
    let l0 = await getLang(from);
    if (!l0) { l0 = m.from?.language_code === "ru" ? "ru" : "uz"; await setLang(from, l0); }
    await tg("setChatMenuButton", { chat_id: chat, menu_button: { type: "web_app", text: TXT[l0].menuBtn, web_app: { url: miniUrl(l0) } } });
    return send("sendMessage", {
      chat_id: chat,
      text: l0 === "ru" ? "🏡 Нажмите кнопку ниже, чтобы открыть дачу 👇" : "🏡 Dachani ochish uchun pastdagi tugmani bosing 👇",
      reply_markup: { inline_keyboard: [[{ text: l0 === "ru" ? "🏡 Открыть дачу" : "🏡 Dachani ochish", web_app: { url: miniUrl(l0, "&e=" + sp[1]) } }]] },
    });
  }

  const saved = await getLang(from);
  if (!saved || isTxt(text, "lang") || text === "/lang") {
    return send("sendMessage", { chat_id: chat, text: "Tilni tanlang / Выберите язык 👇", reply_markup: langPicker });
  }
  const l: Lang = saved;
  const menu = admin ? adminKeyboard(l) : clientKeyboard(l);

  if (m.contact) {
    const phone = m.contact.phone_number;
    const name = [m.from.first_name, m.from.last_name].filter(Boolean).join(" ");
    if (m.contact.user_id === from) {
      await db.from("qiziqishlar").update({ mijoz_tel: phone }).eq("mijoz_tg_id", from).is("mijoz_tel", null);
    }
    await notifyAdmins(
      `📞 <b>Mijoz raqamini yubordi</b>${l === "ru" ? " 🇷🇺" : ""}\n👤 <a href="tg://user?id=${from}">${esc(name)}</a>${m.from.username ? " @" + esc(m.from.username) : ""}\n☎️ ${esc(phone)}`,
    );
    return send("sendMessage", { chat_id: chat, text: TXT[l].thanks, reply_markup: menu });
  }

  if (isTxt(text, "contact")) {
    return send("sendMessage", { chat_id: chat, text: TXT[l].askPhone, reply_markup: menu });
  }

  return welcome(chat, from, l, send);
}


// ---------- Facebook / Instagram ----------
const GRAPH = "https://graph.facebook.com/v25.0"; // v25: Instagram postini o'chirish (DELETE) ham ishlaydi
// Sahifalar va Instagram'lar pastdagi PAGES ro'yxatida (META_USER_TOKEN orqali).
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const later = (p: Promise<unknown>) => {
  const er = (globalThis as any).EdgeRuntime;
  if (er?.waitUntil) er.waitUntil(p.catch((e) => console.error(e))); else p.catch((e) => console.error(e));
};

async function graph(method: string, path: string, params: Record<string, unknown> = {}) {
  const u = new URL(GRAPH + path);
  const init: RequestInit = { method };
  if (method === "GET" || method === "DELETE") {
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  } else {
    const f = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) f.set(k, typeof v === "string" ? v : JSON.stringify(v));
    init.body = f;
  }
  const r = await fetch(u, init);
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(String(d.error?.error_user_msg || d.error?.message || "Meta xatosi " + r.status).replace(/EAA[A-Za-z0-9]+/g, "EAA…"));
  return d;
}

// ---------- Ikki juftlik: sahifa + unga ulangan Instagram ----------
// 1) "Dacha Lux Ijara" ↔ dacha_lux   2) "Dachalux" ↔ dacha.lux   (2026-12-09)
// plat — Mini App "Qayerga joylansin" tugmasi; bitta tugma = shu Instagram + shu Facebook sahifasi
const PAGES = [
  { plat: "dacha_lux", nom: "Dacha Lux Ijara", ig: "dacha_lux", page: "1542893275569684" },
  { plat: "dacha.lux", nom: "Dachalux", ig: "dacha.lux", page: "122388364188950" },
];
// Vaqt bo'yicha (jadval) avto-post YONIQ (foydalanuvchi so'rovi, 2026-12-11).
// Saqlangan e'lon navbatga tushadi; har bir vaqtda shu profilga navbatdagi 1 ta e'lon chiqadi
// (Instagram + unga ulangan Facebook sahifasi). Vaqtlar Toshkent bo'yicha.
// Hozircha kuniga 2 ta karusel (foydalanuvchi so'rovi, 2026-12-15). Ikki to'plam: A = 08:00, 18:00; B = 15:00, 21:00.
// 1-kun (2026-12-15) dacha.lux = A, dacha_lux = B; 2-kun aksincha va h.k. — har kuni almashadi.
const JADVAL_ON = true;
const JADVAL_A = ["08:00", "18:00"];
const JADVAL_B = ["15:00", "21:00"];
// YouTube Shorts (kuniga 3 ta) va TikTok (kuniga 2 ta): har hafta bir xil
const JADVAL_YT = [
  ["12:10", "17:20", "20:40"], ["11:45", "16:50", "21:15"], ["12:35", "17:40", "20:10"], ["12:00", "17:05", "21:00"],
  ["12:50", "18:00", "20:25"], ["11:30", "16:35", "21:30"], ["12:20", "17:30", "20:50"],
];
const JADVAL_TT = [
  ["11:05", "21:20"], ["12:25", "20:15"], ["11:20", "21:40"], ["12:40", "20:00"],
  ["11:35", "21:10"], ["12:15", "20:45"], ["11:50", "21:25"],
];
// Threads (dacha.lux): kuniga 2 ta, boshqa tarmoqlar vaqtiga to'g'ri kelmaydi (2026-12-14)
const JADVAL_TH = [
  ["10:10", "18:20"], ["10:20", "18:00"], ["10:30", "18:30"], ["10:35", "18:15"],
  ["10:50", "16:40"], ["09:30", "18:10"], ["09:20", "18:40"],
];
const JADVAL_BOSH = Date.UTC(2026, 11, 14); // 1-kun (Toshkent sanasi, dushanba)
const TASH = 5 * 3600 * 1000; // Toshkent = UTC+5
const SLOT_KECH = 60 * 60 * 1000; // vaqtidan 1 soatgacha kechiksa ham chiqadi, undan ko'p bo'lsa o'tkazib yuboriladi
const SLOT_KECH_GH = 2 * 60 * 60 * 1000; // YouTube/TikTok: GitHub Actions cron kechikishi mumkin — 2 soatgacha
const metaUserTok = () => (Deno.env.get("META_USER_TOKEN") ?? "").trim().split(/\s+/)[0] || null;
async function pageTokFor(page: string): Promise<string | null> {
  const key = "fb_page_token_" + page;
  const { data } = await db.from("bot_sozlamalar").select("qiymat").eq("kalit", key).maybeSingle();
  if (data?.qiymat) return data.qiymat;
  const ut = metaUserTok();
  if (!ut) return null;
  const d = await graph("GET", `/${page}`, { fields: "access_token", access_token: ut });
  if (!d.access_token) return null;
  await db.from("bot_sozlamalar").upsert({ kalit: key, qiymat: d.access_token });
  return d.access_token;
}
async function pageIg(page: string, tok: string): Promise<{ id: string; username: string } | null> {
  const d = await graph("GET", `/${page}`, { fields: "name,instagram_business_account{id,username}", access_token: tok });
  return d.instagram_business_account ? { id: d.instagram_business_account.id, username: d.instagram_business_account.username } : null;
}
// 20 rasmli karusel QORALAMASINI yaratadi, lekin JOYLAMAYDI (media_publish chaqirilmaydi; qoralama 24 soatda o'zi o'chadi)
async function igTest20(): Promise<any[]> {
  const { data } = await db.from(TABLE).select("rasmlar").not("rasmlar", "is", null).order("id", { ascending: false }).limit(50);
  const all: string[] = [];
  for (const r of data || []) for (const u of (r.rasmlar || [])) if (/\.jpe?g(\?|$)/i.test(u) && !all.includes(u)) all.push(u);
  if (!all.length) throw new Error("Bazada rasm topilmadi");
  const urls = Array.from({ length: 20 }, (_, i) => all[i % all.length]);
  const out: any[] = [];
  for (const p of PAGES) {
    const r: any = { sahifa: p.nom };
    try {
      const tok = await pageTokFor(p.page);
      if (!tok) throw new Error("Sahifa kaliti olinmadi (META_USER_TOKEN bu sahifaga ruxsat bermagan bo'lishi mumkin)");
      const ig = await pageIg(p.page, tok);
      if (!ig) throw new Error("Sahifaga Instagram ulanmagan");
      r.instagram = ig.username;
      const kids: string[] = await Promise.all(urls.map((u) =>
        graph("POST", `/${ig.id}/media`, { image_url: u, is_carousel_item: "true", access_token: tok }).then((d) => d.id)));
      await Promise.all(kids.map((k) => igWait(k, tok)));
      const c = await graph("POST", `/${ig.id}/media`, { media_type: "CAROUSEL", children: kids.join(","), caption: "test", access_token: tok });
      await igWait(c.id, tok);
      r.natija = `OK: ${kids.length} ta rasmli karusel qabul qilindi (joylanmadi)`;
      r.ok = true;
    } catch (e) {
      r.ok = false;
      r.natija = (e as Error).message.replace(/EAA[A-Za-z0-9]+/g, "EAA…");
    }
    out.push(r);
  }
  return out;
}

const BASE_TAGS = ["Gaz", "Svet", "Suv", "Kanalizatsiya"];
// Do'stga ulashish uchun qisqa post (Telegram rasm izohi 1024 belgigacha)
const OY_UZ = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const OY_RU = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const todayTash = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
const dueExpired = (e: any) => !!e.narx_muddati && String(e.narx_muddati) < todayTash();
const dueTxt = (e: any, ru = false) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(e.narx_muddati ?? ""));
  if (!m || dueExpired(e)) return "";
  const d = Number(m[3]), mo = Number(m[2]) - 1;
  return ru ? `до ${d} ${OY_RU[mo]}` : `${d}-${OY_UZ[mo]}gacha`;
};
// Har bir sharoit o'z emojisi bilan; saunalar bitta qatorda
const SH_EMOJI: Record<string, string> = {
  "Ochiq basseyn": "🏊", "Yopiq basseyn": "🏊‍♂️", "Mangal / Barbeku": "🔥", PlayStation: "🎮", WiFi: "📶", Karaoke: "🎤", Kinoteatr: "🎬",
  Mebel: "🛋", Parking: "🚗", Bilyard: "🎱", "Stol tennisi": "🏓", "Futbol uchun maydon": "⚽️", "Mini golf": "⛳️",
  Kompyuterlar: "💻", Tapchan: "🪑", Terassa: "🌿", "Qo'riqlash": "🛡", "Bolalar maydonchasi": "🛝", Manzara: "🏞", Lift: "🛗",
};
function shareCaption(e: any, l: Lang): string {
  const ru = l === "ru";
  const tr = (x: string) => (ru ? RU_W[x] ?? x : x);
  const L: string[] = [];
  L.push(`🏡 <b>${esc(e.nomi || (ru ? "Дача" : "Dacha"))}</b>`);
  if (e.hudud) L.push(`📍 ${esc(tr(e.hudud))}${e.manzil ? ", " + esc(e.manzil) : ""}`);
  if (dueExpired(e)) L.push(`💰 <b>${ru ? "Цена договорная" : "Narx kelishuv asosida"}</b>`);
  else {
    const due = dueTxt(e, ru);
    const ps = narxLines(e, ru);
    for (const p of ps) L.push(`💰 <b>${esc(p)}</b>`);
    if (due && ps.some((p) => !/kelishuv|договор|so'rov|запрос/.test(p))) L.push(`🗓 ${esc(due)}`);
  }
  L.push(`📸 <a href="https://t.me/${BOT_USERNAME}?startapp=e${e.id}">${ru ? "Все фото" : "Barcha rasmlar"}</a>`);
  L.push("");
  const row = (em: string, k: string, v: unknown) => { if (v !== null && v !== undefined && v !== "" && v !== 0) L.push(`${em} ${k}: ${esc(String(v))}`); };
  row("👥", ru ? "Вместимость" : "Sig'imi", e.sigim && `${e.sigim} ${ru ? "чел." : "kishi"}`);
  row("🛏", ru ? "Спальни" : "Yotoqxonalar", e.yotoqxona);
  row("🏠", ru ? "Залы" : "Zallar", e.mehmonxona);
  row("📐", ru ? "Площадь" : "Maydoni", e.maydon && `${e.maydon} ${e.maydon_birlik === "sotix" ? (ru ? "сот." : "sotix") : "m²"}`);
  const sh: string[] = e.sharoitlar || [];
  const kom = sh.filter((t) => BASE_TAGS.includes(t));
  const rest = sh.filter((t) => !BASE_TAGS.includes(t));
  if (kom.length) L.push("", "⚡️ " + esc(kom.map(tr).join(", ")));
  if (rest.length) {
    L.push("");
    const saunas = rest.filter((t) => t.startsWith("Sauna:")).map((t) => t.replace("Sauna:", "").trim());
    let saunaDone = false;
    for (const t of rest) {
      if (t.startsWith("Sauna:")) {
        if (!saunaDone) L.push(`🧖 ${ru ? "Сауна" : "Sauna"}: ` + esc(saunas.map((x) => (ru ? (x === "Turk" ? "хаммам" : x === "Fin" ? "финская" : x) : x)).join(", ")));
        saunaDone = true;
        continue;
      }
      const extra = t === "Ochiq basseyn" && e.basseyn_ochiq ? ` (${e.basseyn_ochiq})` : t === "Yopiq basseyn" && e.basseyn_yopiq ? ` (${e.basseyn_yopiq})` :
        t === "Kompyuterlar" && e.kompyuter ? ` (${e.kompyuter} ${ru ? "шт." : "ta"})` : "";
      L.push(`${SH_EMOJI[t] ?? "✅"} ${esc(tr(t) + extra)}`);
    }
  }
  L.push("", ru ? "🚫 <b>Без алкоголя</b>" : "🚫 <b>Alkogolsiz</b>");
  const MEH: Record<string, [string, string]> = { oila_ulfat: ["Oila va ulfatlar uchun", "Для семей и друзей"], oila: ["Faqat oilaviy mehmonlar uchun", "Только для семейных гостей"] };
  if (MEH[e.mehmon_turi]) L.push(`👨‍👩‍👧‍👦 <b>${MEH[e.mehmon_turi][ru ? 1 : 0]}</b>`);
  if (e.telefon) L.push("", `📞 ${esc(ph(e.telefon))}`);
  let out = L.join("\n");
  if (out.length > 1000) out = out.slice(0, 997) + "…";
  return out;
}
// Rasmni Telegram'ga bir marta yuklab, file_id saqlanadi — ulashilgan postda rasm to'liq chiqadi
async function photoFileId(url: string): Promise<string | null> {
  const k = "fid:" + url;
  const { data } = await db.from("bot_sozlamalar").select("qiymat").eq("kalit", k).maybeSingle();
  if (data?.qiymat) return data.qiymat;
  const chat = ADMIN_IDS[0];
  if (!chat) return null;
  const r = await tg("sendPhoto", { chat_id: chat, photo: url, disable_notification: true });
  if (!r?.ok) return null;
  const sizes = r.result.photo || [];
  const fid = sizes.length ? sizes[sizes.length - 1].file_id : null;
  await tg("deleteMessage", { chat_id: chat, message_id: r.result.message_id });
  if (fid) await db.from("bot_sozlamalar").upsert({ kalit: k, qiymat: fid });
  return fid;
}
// JPEG/PNG o'lchamini aniqlash (Telegram rasmni to'liq ko'rsatishi uchun)
async function imgSize(url: string): Promise<{ w: number; h: number } | null> {
  try {
    const r = await fetch(url, { headers: { Range: "bytes=0-131071" } });
    const b = new Uint8Array(await r.arrayBuffer());
    if (b[0] === 0x89 && b[1] === 0x50) { const v = new DataView(b.buffer); return { w: v.getUint32(16), h: v.getUint32(20) }; }
    if (b[0] !== 0xff || b[1] !== 0xd8) return null;
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) { i += m === 0xff ? 1 : 2; continue; }
      const len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
      i += 2 + len;
    }
  } catch (_) { /* o'lcham topilmasa ham post yuboriladi */ }
  return null;
}
// Ruscha tarjimalar (Mini App'dagi RU lug'atidan)
const RU_W: Record<string, string> = {
  Dacha: "Дача",
  "Bo'stonliq tumani": "Бостанлыкский район", "Xo'jakent": "Ходжикент", Humson: "Хумсан", Bochka: "Бочка", Chorvoq: "Чарвак", Beshtut: "Бештут",
  Qoronqul: "Каранкуль", "G'azalkent": "Газалкент", Yusufxona: "Юсуфхона", Sijjak: "Сиджак",
  Gaz: "Газ", Svet: "Свет", Suv: "Вода", Kanalizatsiya: "Канализация", Mebel: "Мебель", Parking: "Парковка", Lift: "Лифт",
  "Qo'riqlash": "Охрана", "Bolalar maydonchasi": "Детская площадка", Manzara: "Красивый вид", "Ochiq basseyn": "Открытый бассейн",
  "Yopiq basseyn": "Крытый бассейн", "Sauna: Turk": "Сауна: хаммам", "Sauna: Fin": "Сауна: финская", "Mangal / Barbeku": "Мангал / барбекю",
  Bilyard: "Бильярд", "Stol tennisi": "Настольный теннис", Karaoke: "Караоке", Kinoteatr: "Кинотеатр", "Futbol uchun maydon": "Футбольное поле", "Mini golf": "Мини-гольф", Kompyuterlar: "Компьютеры", Tapchan: "Топчан", Terassa: "Терраса",
  Maktab: "Школа", "Bog'cha": "Детский сад", Magazin: "Магазин", Kafe: "Кафе", Restoran: "Ресторан", Dorixona: "Аптека",
  "Aylanma yo'l": "Объездная дорога",
};
const ru = (x: unknown) => RU_W[String(x)] ?? String(x);

// Instagram / Facebook post matni: o'zbekcha + 🇷🇺 ruscha, oxirida aloqa va heshteglar (bir marta)
function socialCaption(e: any, net: "ig" | "fb" = "ig"): string {
  const sot = e.maydon_birlik === "sotix";
  const pool = (t: string, r = false) => (r ? ru(t) : t) + (t === "Ochiq basseyn" && e.basseyn_ochiq ? ` (${e.basseyn_ochiq})` : "") + (t === "Yopiq basseyn" && e.basseyn_yopiq ? ` (${e.basseyn_yopiq})` : "") +
    (t === "Kompyuterlar" && e.kompyuter ? ` (${e.kompyuter} ${r ? "шт." : "ta"})` : "");
  const sh: string[] = e.sharoitlar || [];
  const kom = sh.filter((t) => BASE_TAGS.includes(t));
  const rest = sh.filter((t) => !BASE_TAGS.includes(t));
  const block = (r: boolean) => {
    const L: string[] = [];
    const w = (x: unknown) => (r ? ru(x) : String(x));
    L.push(r
      ? `🇷🇺 ${e.nomi ? e.nomi + " — " : ""}дача в аренду${e.hudud ? ", " + ru(e.hudud) : ""}`
      : `🏡 ${e.nomi ? e.nomi + " — " : ""}dacha ijaraga${e.hudud ? ", " + e.hudud : ""}`);
    if (!r && e.telefon) L.push(`📞 ${ph(e.telefon)}`); // telefon — nomdan keyin (bir marta, o'zbekcha qismda)
    for (const p of narxLines(e, r)) L.push(`💰 ${p}`);
    L.push("");
    const row = (uz: string, rus: string, v: unknown) => { if (v !== null && v !== undefined && v !== "") L.push(`▫️ ${r ? rus : uz}: ${v}`); };
    row("Manzil", "Адрес", e.manzil);
    row("Mo'ljal", "Ориентир", e.moljal);
    row("Sig'imi", "Вместимость", e.sigim && `${e.sigim} ${r ? "чел." : "kishi"}`);
    row("Yotoqxonalar", "Спальни", e.yotoqxona);
    row("Zallar", "Залы", e.mehmonxona);
    row("Sanuzellar", "Санузлы", e.sanuzel);
    row("Maydoni", "Площадь", e.maydon && `${e.maydon} ${sot ? (r ? "сот." : "sotix") : "m²"}`);
    row("Yashash maydoni", "Жилая площадь", e.umumiy_maydon && `${e.umumiy_maydon} m²`);
    row("Qavatlar soni", "Этажность", e.qavatlar_soni);
    if (kom.length) L.push("", `⚡️ ${r ? "Коммуникации" : "Kommunikatsiya"}: ` + kom.map(w).join(", "));
    if (rest.length) L.push("", `✅ ${r ? "Удобства" : "Sharoitlari"}: ` + rest.map((t) => pool(t, r)).join(", "));
    if (e.atrofida?.length) L.push(`📍 ${r ? "Рядом" : "Atrofida"}: ` + e.atrofida.map(w).join(", "));
    return L.join("\n");
  };
  const tail: string[] = [];
  if (net === "ig") tail.push(`📲 Barcha dachalar / Все дачи: t.me/${BOT_USERNAME}`);
  else tail.push(`🔎 Batafsil va barcha rasmlar / Подробнее и все фото: t.me/${BOT_USERNAME}?startapp=e${e.id}`);
  const tag = (x: string) => "#" + String(x).toLowerCase().replace(/[^a-z0-9]/g, "");
  tail.push("", ["#dachalux", "#dacha", "#dachaijara", "#dachaijarasi", e.hudud ? tag(e.hudud) : "", "#bostonliq", "#toshkent", "#дача", "#арендадачи"].filter((x) => x.length > 1).join(" "));
  const uz = block(false), rus = block(true), end = tail.join("\n");
  // Tavsif (faqat o'zbekcha) — 2200 belgilik chegaraga sig'adigan qismi qo'shiladi
  const room = 2150 - (uz.length + rus.length + end.length + 4);
  const tav = e.tavsif ? String(e.tavsif).trim() : "";
  const tavFit = tav && room > 40 ? (tav.length > room ? tav.slice(0, room - 1) + "…" : tav) : "";
  return [uz + (tavFit ? "\n\n" + tavFit : ""), rus, end].join("\n\n").slice(0, 2150);
}

// Narxsiz (nomli) muqova narxli muqova yonida saqlanadi: muqova-XXX.jpg -> muqova-XXX-nomli.jpg
const nomliOf = (u: string) => u.replace(/\.jpg$/, "-nomli.jpg");
// Video uchun katta (2560 px) nusxa: rasm yonida "-k.jpg" nomi bilan saqlanadi (bo'lmasa video oddiy rasmni oladi)
const kattaOf = (u: string) => u.replace(/\.jpg$/, "-k.jpg");
// Narx muddatigacha 3 kundan kam qolgan (yoki o'tgan) bo'lsa muqovada narx yozilmaydi.
// Masalan "18-dekabrgacha": 15-dekabrgacha narxli muqova, 16-dekabrdan nomli muqova. Tavsifda narx doim turadi.
const narxsizMuqova = (e: any) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(e.narx_muddati ?? ""));
  if (!m) return false;
  const cut = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - 3 * 864e5).toISOString().slice(0, 10);
  return todayTash() > cut;
};
// Tarmoqlarga: 1-rasm o'rniga yozuvli muqova (bo'lsa). Narxli muqova kech bo'lsa — nomli muqova (bo'lmasa oddiy 1-rasm)
async function socialPhotos(e: any): Promise<string[]> {
  const r: string[] = e.rasmlar || [];
  if (!e.muqova || !r.length) return r;
  if (!narxsizMuqova(e)) return [e.muqova, ...r.slice(1)];
  const nomli = nomliOf(e.muqova);
  const ok = nomli !== e.muqova && await fetch(nomli, { method: "HEAD" }).then((x) => x.ok).catch(() => false);
  return ok ? [nomli, ...r.slice(1)] : r;
}
const FB_MAX = 20, IG_MAX = 20; // Instagram karuselida 20 tagacha (2026-12-09 ikkala akkauntda sinovda tasdiqlandi); xato bergan rasm qayta yaratiladi
// acc — PAGES dagi tartib raqami (0: Dacha Lux Ijara + dacha_lux, 1: Dachalux + dacha.lux)
async function fbPublish(e: any, tok: string, page: string) {
  const photos: string[] = (await socialPhotos(e)).slice(0, FB_MAX);
  const message = socialCaption(e, "fb");
  if (photos.length <= 1) {
    const d = await graph("POST", `/${page}/photos`, { url: photos[0], caption: message, access_token: tok });
    return { post_id: d.post_id || d.id };
  }
  // Rasmlar parallel yuklanadi (tartib saqlanadi) — server vaqt chegarasiga sig'ishi uchun
  // Har bir rasm xato bersa qayta yuklanadi (bir vaqtda 6 tadan) — rasm tushib qolmasligi uchun
  const until = Date.now() + IG_VAQT;
  const res = await poolMap(photos, 6, (url) => igRetry(async () =>
    (await graph("POST", `/${page}/photos`, { url, published: "false", access_token: tok })).id as string, until));
  const bad = res.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
  if (bad) throw bad.reason;
  const ids = res.map((r) => (r as PromiseFulfilledResult<string>).value);
  const d = await graph("POST", `/${page}/feed`, {
    message, attached_media: ids.map((id) => ({ media_fbid: id })), access_token: tok,
  });
  return { post_id: d.id };
}

async function igWait(id: string, tok: string, tries = 20) {
  for (let i = 0; i < tries; i++) {
    const d = await graph("GET", `/${id}`, { fields: "status_code", access_token: tok });
    if (d.status_code === "FINISHED" || d.status_code === "PUBLISHED") return d.status_code;
    if (d.status_code === "ERROR" || d.status_code === "EXPIRED") throw new Error("Instagram rasmni qabul qilmadi (" + d.status_code + ")");
    await sleep(1500);
  }
  throw new Error("Instagram javob bermadi");
}

// Instagram ba'zan bitta rasmda vaqtincha xato beradi ("Не удалось создать медиафайл, попробуйте повторить попытку",
// kod 2207032 — "qaytadan yarating"). Shuning uchun har bir rasm alohida, bir necha marta qayta yaratiladi;
// bir vaqtda ko'pi bilan IG_PAR ta rasm yuboriladi (18–20 tasini birdan yuborsak Instagram ulgurmay qoladi).
// Rasm soni va hajmi cheklanmaydi: hammasi chiqishi uchun urinadi. Faqat butun ish server vaqtiga (IG_VAQT) sig'ishi kerak.
const IG_PAR = 4, IG_URINISH = 5, IG_VAQT = 120 * 1000;
async function igRetry<T>(fn: (n: number) => Promise<T>, until: number, n = IG_URINISH): Promise<T> {
  let last: unknown;
  for (let i = 0; i < n; i++) {
    try { return await fn(i); } catch (err) {
      last = err;
      const pause = 2000 * (i + 1);
      if (i === n - 1 || Date.now() + pause > until) break;
      await sleep(pause);
    }
  }
  throw last;
}
// Bitta karusel bo'lagi: yaratish + tayyor bo'lishini kutish; xato bo'lsa butunlay qaytadan yaratiladi.
// 3-urinishdan boshlab manzilga ?r=N qo'shiladi — Instagram rasmni yangidan yuklab oladi (rasmning o'zi o'zgarmaydi).
function igChild(url: string, tok: string, igId: string, until: number): Promise<string> {
  return igRetry(async (n) => {
    const u = n >= 2 ? url + (url.includes("?") ? "&" : "?") + "r=" + n : url;
    const id = (await graph("POST", `/${igId}/media`, { image_url: u, is_carousel_item: "true", access_token: tok })).id;
    await igWait(id, tok, 15);
    return id as string;
  }, until);
}
async function poolMap<T, R>(items: T[], par: number, fn: (x: T, i: number) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(par, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      try { out[i] = { status: "fulfilled", value: await fn(items[i], i) }; } catch (reason) { out[i] = { status: "rejected", reason }; }
    }
  }));
  return out;
}

async function igPublish(e: any, tok: string, igId: string) {
  const until = Date.now() + IG_VAQT;
  const photos: string[] = (await socialPhotos(e)).slice(0, IG_MAX);
  const caption = socialCaption(e, "ig");
  let creation: string;
  let tushdi: number[] = [];
  if (photos.length === 1) {
    creation = await igRetry(async () => {
      const id = (await graph("POST", `/${igId}/media`, { image_url: photos[0], caption, access_token: tok })).id;
      await igWait(id, tok);
      return id as string;
    }, until);
  } else {
    // Bo'laklar navbat bilan (IG_PAR tadan) yaratiladi, tartib saqlanadi
    const res = await poolMap(photos, IG_PAR, (u) => igChild(u, tok, igId, until));
    // Qaytadan urinib ham o'tmagan rasm bo'lsa — yana bir marta (vaqt qolgan bo'lsa)
    for (let i = 0; i < res.length; i++) {
      if (res[i].status === "rejected" && Date.now() + 20000 < until) {
        try { res[i] = { status: "fulfilled", value: await igChild(photos[i], tok, igId, until) }; } catch (_) { /* */ }
      }
    }
    const kids = res.flatMap((r) => r.status === "fulfilled" ? [r.value] : []);
    tushdi = res.flatMap((r, i) => r.status === "rejected" ? [i + 1] : []);
    if (kids.length < 2) throw (res.find((r) => r.status === "rejected") as PromiseRejectedResult)?.reason ?? new Error("Instagram rasmlarni qabul qilmadi");
    creation = await igRetry(async () => {
      const id = (await graph("POST", `/${igId}/media`, { media_type: "CAROUSEL", children: kids.join(","), caption, access_token: tok })).id;
      await igWait(id, tok);
      return id as string;
    }, until, 3);
    if (tushdi.length) {
      const sabab = String(((res.find((r) => r.status === "rejected") as PromiseRejectedResult)?.reason as Error)?.message || "");
      await notifyAdmins(`⚠️ Dacha #${e.id}: Instagram ${photos.length} ta rasmdan ${tushdi.join(", ")}-rasm(lar)ni bir necha urinishda ham qabul qilmadi, qolgan ${kids.length} tasi bilan chiqdi.\nInstagram javobi: ${esc(sabab)}`).catch(() => {});
    }
  }
  // Joylash: xato bo'lsa qayta uriniladi, lekin avval tekshiriladi — chiqib bo'lgan bo'lsa ikkinchi marta chiqarilmaydi
  const pub = await igRetry(async (n) => {
    if (n > 0) {
      const st = await graph("GET", `/${creation}`, { fields: "status_code", access_token: tok }).catch(() => ({}));
      if (st.status_code === "PUBLISHED") {
        const last = await graph("GET", `/${igId}/media`, { fields: "id", limit: "1", access_token: tok });
        if (last.data?.[0]?.id) return { id: last.data[0].id };
      }
    }
    return await graph("POST", `/${igId}/media_publish`, { creation_id: creation, access_token: tok });
  }, Date.now() + 40000, 3);
  let permalink = "";
  try { permalink = (await graph("GET", `/${pub.id}`, { fields: "permalink", access_token: tok })).permalink || ""; } catch (_) { /* */ }
  return { media_id: pub.id, permalink };
}

// Juftlik ma'lumoti: sahifa kaliti + unga ulangan Instagram (ID bazada eslab qolinadi)
async function accInfo(acc: number): Promise<{ tok: string; page: string; ig: string | null; igName: string } | null> {
  const p = PAGES[acc];
  const tok = await pageTokFor(p.page).catch(() => null);
  if (!tok) return null;
  const ck = "ig_of_" + p.page;
  let raw = await getSet(ck);
  if (!raw) {
    const ig = await pageIg(p.page, tok).catch(() => null);
    if (ig) { raw = ig.id + "|" + ig.username; await setSet(ck, raw); }
  }
  const [ig, igName] = raw ? raw.split("|") : [null, ""];
  return { tok, page: p.page, ig, igName: igName || "" };
}

async function setJoy(id: number, j: Record<string, unknown>) {
  await db.from(TABLE).update({ joylangan: j }).eq("id", id);
}

// ---------- Ijtimoiy tarmoqlar: joylash / o'chirish ----------
// "Qayerga joylansin" belgilari: "dacha_lux" va "dacha.lux" — har biri o'z Instagram + Facebook sahifasiga chiqadi;
// "OLX", "Joymee" — faqat belgi (e'lonni DachaLux yordamchi orqali o'zingiz joylaysiz).
// joylangan = { ig?, fb? (dacha_lux juftligi), ig2?, fb2? (dacha.lux juftligi): post, tarix?: {ig?, fb?, ig2?, fb2?: vaqt}, lock?, xato?, oxirgi_xato? }
// "tarix" — qachondir chiqqanini eslab qoladi (post o'chirilsa ham), shunda avtomatik qayta chiqmaydi.
const NETS = ["Instagram", "Facebook"];
const KEY: Record<string, "ig" | "fb"> = { Instagram: "ig", Facebook: "fb" };
const kOf = (p: string, acc: number) => KEY[p] + (acc ? "2" : "");
const LABEL: Record<string, string> = { Instagram: "📸 Instagram", Facebook: "📘 Facebook" };
const labelOf = (p: string, acc: number) => `${LABEL[p]} (${p === "Instagram" ? PAGES[acc].ig : PAGES[acc].nom})`;
const accOfPlat = (pl: string) => PAGES.findIndex((x) => x.plat === pl);
const wasPosted = (j: any, p: string, acc: number) => !!(j?.tarix?.[kOf(p, acc)] || j?.[kOf(p, acc)]);
// Belgilangan akkauntda hali hech qachon chiqmagan tarmoqlar
const pending = (e: any, acc: number) =>
  (e.platformalar || []).includes(PAGES[acc].plat) ? NETS.filter((p) => !wasPosted(e.joylangan, p, acc)) : [];
const locked = (j: any) => !!(j?.lock && Date.now() - Date.parse(j.lock) < 10 * 60 * 1000);

// Bir e'lonning "joylangan" ustunini navbat bilan yangilash (parallel joylashlar bir-birini o'chirib yubormasligi uchun)
const joyChain = new Map<number, Promise<unknown>>();
function updJoy(id: number, fn: (j: any) => void): Promise<void> {
  const prev = joyChain.get(id) || Promise.resolve();
  const next = prev.catch(() => {}).then(async () => {
    const { data } = await db.from(TABLE).select("joylangan").eq("id", id).maybeSingle();
    const j: any = { ...(data?.joylangan || {}) };
    j.tarix = { ...(j.tarix || {}) };
    fn(j);
    await setJoy(id, j);
  });
  joyChain.set(id, next);
  return next;
}

// Bitta tarmoqqa (acc juftligi) joylash. Natija — hisobot qatori
async function publishOne(e: any, p: string, acc: number): Promise<string> {
  const k = kOf(p, acc);
  try {
    const a = await accInfo(acc);
    if (!a) throw new Error("Sahifa kaliti olinmadi (Meta kalitini yangilash kerak bo'lishi mumkin)");
    if (p === "Instagram" && !a.ig) throw new Error("Sahifaga Instagram ulanmagan");
    const post: any = p === "Instagram" ? await igPublish(e, a.tok, a.ig as string) : await fbPublish(e, a.tok, a.page);
    await updJoy(e.id, (j) => { j[k] = post; j.tarix[k] = new Date().toISOString(); delete j.xato; delete j.oxirgi_xato; });
    const link = p === "Instagram" ? post.permalink : `https://facebook.com/${post.post_id}`;
    return `${labelOf(p, acc)}'ga joylandi${link ? ": " + link : ""}`;
  } catch (err) {
    const msg = String((err as Error).message || err).replace(/EAA[A-Za-z0-9]+/g, "EAA…");
    await updJoy(e.id, (j) => { j.xato = (j.xato || 0) + 1; j.oxirgi_xato = `${labelOf(p, acc)}: ${msg}`.slice(0, 300); });
    return `⚠️ ${labelOf(p, acc)}: ${msg}`;
  }
}

// E'lon saqlanganda: belgilangan akkauntlarga darhol joylaydi (hammasi parallel).
// qayta — "Qaytadan qo'yaymi? → Ha" deyilgan akkauntlar (eski post ham qoladi)
async function postNow(id: number, qayta: string[] = [], only?: number[]) {
  if (await avtoToxta()) return;
  const { data: e } = await db.from(TABLE).select("*").eq("id", id).maybeSingle();
  if (!e || e.holat !== "faol" || locked(e.joylangan)) return;
  const jobs: [string, number][] = [];
  PAGES.forEach((pg, acc) => {
    if (!(e.platformalar || []).includes(pg.plat)) return;
    if (qayta.includes(pg.plat)) { for (const p of NETS) jobs.push([p, acc]); return; }
    if (JADVAL_ON && !(only && only.includes(acc))) return; // jadval: navbatda kutadi
    for (const p of pending(e, acc)) jobs.push([p, acc]);
  });
  if (!jobs.length) return;
  await updJoy(id, (j) => { j.lock = new Date().toISOString(); }); // ikki marta chiqib ketmasligi uchun
  let report: string[] = [];
  try {
    report = await Promise.all(jobs.map(([p, acc]) => publishOne(e, p, acc)));
  } finally {
    await updJoy(id, (j) => { delete j.lock; });
  }
  await notifyAdmins(`🌐 <b>Dacha #${id}${e.nomi ? " " + esc(e.nomi) : ""}</b>\n` + report.map(esc).join("\n")).catch(() => {});
}

// Post qaysi sahifaga tegishli: fb — post_id boshidagi sahifa raqamidan, ig — kalitdan
function accForPost(k: string, post: any): number {
  if (k.startsWith("fb")) {
    const pg = String(post?.post_id || "").split("_")[0];
    const i = PAGES.findIndex((x) => x.page === pg);
    if (i >= 0) return i;
  }
  return k.endsWith("2") ? 1 : 0;
}

// Postlarni akkauntlardan o'chirish ("tarix" saqlanadi). accs — PAGES tartib raqamlari.
// Natija: o'chgan va o'chmagan akkauntlar (plat nomlari: "dacha_lux", "dacha.lux")
// tozala=true — ataylab o'chirilgan: tarix ham o'chadi, qayta belgilansa savolsiz chiqadi
async function removeFrom(id: number, accs: number[], tozala = false) {
  const { data: e } = await db.from(TABLE).select("joylangan").eq("id", id).maybeSingle();
  const joy: any = { ...(e?.joylangan || {}) };
  const done: string[] = [], fail: string[] = [], errs: string[] = [];
  for (const acc of accs) {
    let any = false, bad = false;
    for (const p of NETS) {
      const k = kOf(p, acc), post = joy[k];
      if (!post) continue;
      any = true;
      const tok = await pageTokFor(PAGES[accForPost(k, post)].page).catch(() => null);
      if (!tok) { bad = true; continue; }
      try {
        await graph("DELETE", "/" + (k.startsWith("ig") ? post.media_id : post.post_id), { access_token: tok });
        delete joy[k];
        if (tozala && joy.tarix) delete joy.tarix[k];
      } catch (err) {
        // Post qo'lda o'chirilgan bo'lsa — baribir yo'q deb hisoblaymiz
        if (/does not exist|cannot be loaded/i.test((err as Error).message)) { delete joy[k]; if (tozala && joy.tarix) delete joy.tarix[k]; }
        else { bad = true; errs.push(`${labelOf(p, acc)}: ${(err as Error).message}`); }
      }
    }
    if (any) (bad ? fail : done).push(PAGES[acc].plat);
  }
  if (errs.length) await notifyAdmins(`⚠️ Dacha #${id}: o'chirib bo'lmadi\n${esc(errs.join("\n"))}`).catch(() => {});
  if (e) await updJoy(id, (j) => { for (const k of ["ig", "fb", "ig2", "fb2"]) { if (!joy[k]) delete j[k]; if (tozala && !joy.tarix?.[k]) delete j.tarix[k]; } });
  return { done, fail };
}
const ALL_ACCS = PAGES.map((_, i) => i);

// Hali chiqmagan e'lonlar (navbat). accs — qaysi akkauntlar uchun (standart: hammasi)
async function queueList(accs: number[] = ALL_ACCS) {
  const { data } = await db.from(TABLE).select("id,nomi,turi,platformalar,joylangan").eq("holat", "faol").order("id", { ascending: true });
  return (data || []).filter((e: any) => accs.some((a) => pending(e, a).length) && !locked(e.joylangan) && (e.joylangan?.xato || 0) < 3);
}

// ---------- Jadval: qaysi kun qaysi vaqtlar ----------
// kun = Toshkent kun raqami (2026-12-14 = 0). Toq kun (2026-12-15, 17, …): dacha.lux = A, dacha_lux = B; juft kun: aksincha
const haftaKuni = (kun: number) => (((new Date(JADVAL_BOSH + kun * 86400000).getUTCDay() + 6) % 7) + 7) % 7; // 0 = dushanba
function jadvalVaqtlar(acc: number, kun: number): string[] {
  const toq = ((kun % 2) + 2) % 2 === 1;
  const daLux = PAGES[acc].plat === "dacha.lux";
  return daLux === toq ? JADVAL_A : JADVAL_B;
}
// Jadval turi: 0..n = Instagram profili (PAGES), "yt" = YouTube, "tt" = TikTok
type JTur = number | "yt" | "tt" | "th";
const turVaqtlar = (tur: JTur, kun: number): string[] =>
  tur === "yt" ? JADVAL_YT[haftaKuni(kun)] : tur === "tt" ? JADVAL_TT[haftaKuni(kun)] : tur === "th" ? JADVAL_TH[haftaKuni(kun)] : jadvalVaqtlar(tur, kun);
// Shu kunning vaqtlari (UTC ms)
function kunSlotlari(tur: JTur, kun: number): number[] {
  const bosh = JADVAL_BOSH + kun * 86400000 - TASH; // Toshkent 00:00 (UTC)
  return turVaqtlar(tur, kun).map((v) => { const [h, m] = v.split(":").map(Number); return bosh + (h * 60 + m) * 60000; }).sort((a, b) => a - b);
}
const tashKun = (t: number) => Math.floor((t + TASH - JADVAL_BOSH) / 86400000);
// Oxirgi kelgan vaqt (t dan oldin yoki teng)
function oxirgiSlot(tur: JTur, t: number): number | null {
  const k = tashKun(t);
  const all = [...kunSlotlari(tur, k - 1), ...kunSlotlari(tur, k)].filter((x) => x <= t);
  return all.length ? Math.max(...all) : null;
}
function keyingiSlot(tur: JTur, t: number): number {
  const k = tashKun(t);
  return [...kunSlotlari(tur, k), ...kunSlotlari(tur, k + 1)].filter((x) => x > t).sort((a, b) => a - b)[0];
}
const tashVaqt = (t: number) => new Date(t + TASH).toISOString().slice(0, 16).replace("T", " ");

// ---------- Qo'lda belgilangan vaqt (admin panel "🗓 Jadval": vaqtini o'zgartirish / joyini almashtirish) ----------
// joylangan.reja = { "dacha_lux" | "dacha.lux" | "yt" | "tt" | "th": UTC ms } — shu e'lon shu tarmoqqa aynan shu vaqtda chiqadi.
// Qo'lda belgilangan vaqt jadval vaqtiga to'g'ri kelsa, o'sha vaqt "band": navbatdagi boshqa e'lon u vaqtda chiqmaydi.
// Vaqtidan juda kechiksa (bot ishlamay qolsa), belgi o'chadi va e'lon oddiy navbatga qaytadi.
const rejaKey = (tur: JTur) => typeof tur === "number" ? PAGES[tur].plat : tur;
const rejaOf = (e: any, tur: JTur) => Number(e?.joylangan?.reja?.[rejaKey(tur)] || 0);
const rejaOchir = (id: number, tur: JTur) =>
  updJoy(id, (j) => { if (j.reja) { delete j.reja[rejaKey(tur)]; if (!Object.keys(j.reja).length) delete j.reja; } });

// ?ping (har 5 daqiqa) chaqiradi: vaqti kelgan profilga navbatdagi 1 ta e'lon
async function jadvalIshla() {
  if (!JADVAL_ON || await avtoToxta()) return;
  const now = Date.now();
  for (const acc of ALL_ACCS) {
    const q = await queueList([acc]);
    const band = new Set(q.map((e: any) => rejaOf(e, acc)).filter(Boolean));
    for (const e of q) {
      const r = rejaOf(e, acc);
      if (!r || r > now) continue;
      await rejaOchir(e.id, acc); // avval o'chiramiz — ikki marta chiqmasligi uchun
      if (now - r <= SLOT_KECH) await postNow(e.id, [], [acc]);
    }
    const slot = oxirgiSlot(acc, now);
    if (slot == null || now - slot > SLOT_KECH) continue;
    const kalit = "jadval_oxirgi_" + PAGES[acc].plat;
    if (Number(await getSet(kalit) || 0) >= slot) continue;
    await setSet(kalit, String(slot)); // avval belgilaymiz — ikki marta chiqmasligi uchun
    if (band.has(slot)) continue;
    const e = q.find((x: any) => !rejaOf(x, acc));
    if (e) await postNow(e.id, [], [acc]);
  }
  await thJadval(now);
}
// ---------- Threads (dacha.lux) ----------
// "Qayerga joylansin" → "Threads" belgilansa, jadval bo'yicha (kuniga 2 ta) rasmlar (20 tagacha) + qisqa matn chiqadi.
// Kalit: Supabase secret THREADS_TOKEN (Meta ilova → Threads → User Token Generator, 60 kunlik).
// Bot uni o'zi yangilab turadi va yangisini bot_sozlamalar "threads_token" da saqlaydi (ekranga chiqmaydi).
// joylangan.th = { media_id, permalink }, tarix.th, th_qayta, th_xato.
const TH = "Threads";
const THG = "https://graph.threads.net/v1.0";
const TH_MAX = 20;
async function thGraph(method: string, path: string, params: Record<string, unknown> = {}) {
  const u = new URL(THG + path);
  const init: RequestInit = { method };
  if (method === "GET" || method === "DELETE") {
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  } else {
    const f = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) f.set(k, String(v));
    init.body = f;
  }
  const r = await fetch(u, init);
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(String(d.error?.error_user_msg || d.error?.message || "Threads xatosi " + r.status).replace(/TH[A-Za-z0-9_-]{20,}/g, "TH…"));
  return d;
}
// Amaldagi kalit: secret o'zgargan bo'lsa — yangi secret, aks holda bazadagi yangilangan kalit. 5 kunda bir yangilanadi.
async function thTok(): Promise<string | null> {
  const env = (Deno.env.get("THREADS_TOKEN") ?? "").trim().split(/\s+/)[0];
  if (!env) return null;
  const src = hex(await hmac(enc.encode("threads"), env)).slice(0, 16);
  let tok = env, vaqt = 0;
  const saved = await getSet("threads_token");
  if (saved) {
    const [s, t, v] = saved.split("|");
    if (s === src && t) { tok = t; vaqt = Number(v) || 0; }
  }
  if (!vaqt) { vaqt = Date.now() - 4 * 864e5; await setSet("threads_token", [src, tok, vaqt].join("|")); } // 1 kundan keyin yangilanadi
  if (Date.now() - vaqt > 5 * 864e5) {
    try {
      const u = new URL("https://graph.threads.net/refresh_access_token");
      u.searchParams.set("grant_type", "th_refresh_token");
      u.searchParams.set("access_token", tok);
      const d = await (await fetch(u)).json();
      if (d.access_token) { tok = d.access_token; await setSet("threads_token", [src, tok, Date.now()].join("|")); }
    } catch (_) { /* eski kalit bilan davom etadi */ }
  }
  return tok;
}
// Konteyner tayyor bo'lguncha kutish
async function thWait(id: string, tok: string) {
  for (let i = 0; i < 30; i++) {
    const s = await thGraph("GET", "/" + id, { fields: "status,error_message", access_token: tok }).catch(() => ({}));
    if (s.status === "FINISHED" || s.status === "PUBLISHED") return;
    if (s.status === "ERROR" || s.status === "EXPIRED") throw new Error("Threads: " + (s.error_message || s.status));
    await new Promise((r) => setTimeout(r, 3000));
  }
}
// Threads matni (foydalanuvchi namunasi, 2026-12-14): qisqa, o'zbekcha + ruscha, 500 belgigacha
function thText(e: any): string {
  const nom = String(e.nomi || "").replace(/^dacha\s*[-–—:]?\s*/i, "").trim();
  const tel = ph(e.telefon || "+998997770222");
  const link = `t.me/${BOT_USERNAME}`;
  const uz = [`🏡 Dacha${nom ? " - " + nom : ""}`, e.hudud && `📍 ${e.hudud}da joylashgan`, e.sigim && `👥 ${e.sigim} kishi uchun`, `📞 To'liq ma'lumot: ${tel}`, `🤖 ${link}`];
  const rus = [`🏡 Дача${nom ? " - " + nom : ""}`, e.hudud && `📍 Расположение: ${ru(e.hudud)}`, e.sigim && `👥 На ${e.sigim} человек`, `📞 Подробная информация: ${tel}`, `🤖 ${link}`];
  return (uz.filter(Boolean).join("\n") + "\n\n" + rus.filter(Boolean).join("\n")).slice(0, 500);
}
async function thPublish(e: any, tok: string) {
  const photos = (await socialPhotos(e)).slice(0, TH_MAX);
  const text = thText(e);
  let creation: string;
  if (photos.length === 1) {
    creation = (await thGraph("POST", "/me/threads", { media_type: "IMAGE", image_url: photos[0], text, access_token: tok })).id;
  } else {
    const kid = async (u: string) => {
      let err: unknown;
      for (let i = 0; i < 4; i++) {
        try { return (await thGraph("POST", "/me/threads", { media_type: "IMAGE", image_url: u, is_carousel_item: "true", access_token: tok })).id as string; }
        catch (x) { err = x; await new Promise((r) => setTimeout(r, 2000 * (i + 1))); }
      }
      throw err;
    };
    const res = await poolMap(photos, 4, (u) => kid(u));
    const kids = res.flatMap((r) => r.status === "fulfilled" ? [r.value] : []);
    if (kids.length < 2) throw (res.find((r) => r.status === "rejected") as PromiseRejectedResult)?.reason ?? new Error("Threads rasmlarni qabul qilmadi");
    for (const k of kids) await thWait(k, tok);
    creation = (await thGraph("POST", "/me/threads", { media_type: "CAROUSEL", children: kids.join(","), text, access_token: tok })).id;
  }
  await thWait(creation, tok);
  const pub = await thGraph("POST", "/me/threads_publish", { creation_id: creation, access_token: tok });
  let permalink = "";
  try { permalink = (await thGraph("GET", "/" + pub.id, { fields: "permalink", access_token: tok })).permalink || ""; } catch (_) { /* */ }
  return { media_id: String(pub.id), permalink };
}
const thPending = (e: any) => (e.platformalar || []).includes(TH) && (!(e.joylangan?.tarix?.th || e.joylangan?.th) || !!e.joylangan?.th_qayta) &&
  (e.rasmlar || []).length > 0 && (e.joylangan?.th_xato || 0) < 3 && !locked(e.joylangan);
async function thPost(id: number) {
  if (await avtoToxta()) return;
  const { data: e } = await db.from(TABLE).select("*").eq("id", id).maybeSingle();
  if (!e || e.holat !== "faol") return;
  const nom = `<b>Dacha #${id}${e.nomi ? " " + esc(e.nomi) : ""}</b>`;
  try {
    const tok = await thTok();
    if (!tok) throw new Error("THREADS_TOKEN kaliti qo'yilmagan");
    const post = await thPublish(e, tok);
    await updJoy(id, (j) => { j.th = post; j.tarix.th = new Date().toISOString(); delete j.th_qayta; delete j.th_xato; });
    await notifyAdmins(`🧵 ${nom}\nThreads'ga joylandi${post.permalink ? ": " + post.permalink : ""}`).catch(() => {});
  } catch (err) {
    const msg = String((err as Error).message || err).replace(/TH[A-Za-z0-9_-]{20,}/g, "TH…");
    await updJoy(id, (j) => { j.th_xato = (j.th_xato || 0) + 1; j.oxirgi_xato = ("Threads: " + msg).slice(0, 300); });
    await notifyAdmins(`⚠️ ${nom}\nThreads: ${esc(msg)}`).catch(() => {});
  }
}
// Threads postini o'chirish. Natija: "ok" | "yoq" (post yo'q edi) | "xato"
async function thRemove(id: number, tozala = false): Promise<"ok" | "yoq" | "xato"> {
  const { data: e } = await db.from(TABLE).select("joylangan").eq("id", id).maybeSingle();
  const post = e?.joylangan?.th;
  if (!post?.media_id) return "yoq";
  try {
    const tok = await thTok();
    if (!tok) return "xato";
    await thGraph("DELETE", "/" + post.media_id, { access_token: tok }).catch((err) => {
      if (!/does not exist|cannot be loaded|not found/i.test((err as Error).message)) throw err;
    });
  } catch (err) {
    await notifyAdmins(`⚠️ Dacha #${id}: Threads'dan o'chirib bo'lmadi\n${esc((err as Error).message)}`).catch(() => {});
    return "xato";
  }
  await updJoy(id, (j) => { delete j.th; if (tozala) delete j.tarix.th; });
  return "ok";
}
async function thJadval(now: number) {
  if (!Deno.env.get("THREADS_TOKEN")) return;
  const { data } = await db.from(TABLE).select("id,platformalar,joylangan,rasmlar").eq("holat", "faol").order("id", { ascending: true });
  const q = (data || []).filter(thPending);
  const band = new Set(q.map((e: any) => rejaOf(e, "th")).filter(Boolean));
  for (const e of q) {
    const r = rejaOf(e, "th");
    if (!r || r > now) continue;
    await rejaOchir(e.id, "th");
    if (now - r <= SLOT_KECH) await thPost(e.id);
  }
  const slot = oxirgiSlot("th", now);
  if (slot == null || now - slot > SLOT_KECH) return;
  if (Number(await getSet("jadval_oxirgi_th") || 0) >= slot) return;
  await setSet("jadval_oxirgi_th", String(slot)); // avval belgilaymiz — ikki marta chiqmasligi uchun
  if (band.has(slot)) return;
  const e = q.find((x: any) => !rejaOf(x, "th"));
  if (e) await thPost(e.id);
}

// ---------- YouTube Shorts ----------
// "Qayerga joylansin" → "YouTube" belgilansa, GitHub Actions (.github/workflows/youtube-shorts.yml) har 5 daqiqada
// ?ytnavbat dan navbatni oladi, rasmlardan tik video yasaydi, YouTube'ga yuklaydi va ?yttayyor ga natijani yuboradi.
// joylangan.yt = { video_id, url }, tarix.yt = vaqt, yt_qayta = qayta qo'yish so'ralgan, yt_xato = urinishlar soni.
const YT = "YouTube";
const ytPending = (e: any) => (e.platformalar || []).includes(YT) && (!(e.joylangan?.tarix?.yt || e.joylangan?.yt) || !!e.joylangan?.yt_qayta) &&
  (e.rasmlar || []).length > 0 && (e.joylangan?.yt_xato || 0) < 3;
// TikTok: xuddi shu video. joylangan.tt = { publish_id, url? }, tarix.tt, tt_qayta, tt_xato.
const TT = "TikTok";
const ttPending = (e: any) => (e.platformalar || []).includes(TT) && (!(e.joylangan?.tarix?.tt || e.joylangan?.tt) || !!e.joylangan?.tt_qayta) &&
  (e.rasmlar || []).length > 0 && (e.joylangan?.tt_xato || 0) < 3;
// Instagram Reels (dacha_lux): xuddi shu video, faqat Reels bo'limida (share_to_feed=false, umumiy setkada chiqmaydi).
// joylangan.rl = { media_id, permalink }, tarix.rl, rl_qayta, rl_xato. YouTube vaqtida birga yasaladi.
const RL = "Reels dacha_lux";
const rlPending = (e: any) => (e.platformalar || []).includes(RL) && (!(e.joylangan?.tarix?.rl || e.joylangan?.rl) || !!e.joylangan?.rl_qayta) &&
  (e.rasmlar || []).length > 0 && (e.joylangan?.rl_xato || 0) < 3;
// Facebook Reels ("Dacha Lux Ijara" sahifasi, dacha_lux juftligi): xuddi shu video, sahifaning Reels bo'limiga.
// joylangan.frl = { video_id, url }, tarix.frl, frl_qayta, frl_xato. YouTube vaqtida birga yasaladi.
const FRL = "FB Reels";
const frlPending = (e: any) => (e.platformalar || []).includes(FRL) && (!(e.joylangan?.tarix?.frl || e.joylangan?.frl) || !!e.joylangan?.frl_qayta) &&
  (e.rasmlar || []).length > 0 && (e.joylangan?.frl_xato || 0) < 3;
// ---------- Admin panel: "🗓 Jadval" (qaysi dacha qayerga soat nechida chiqadi) ----------
// Navbatdagi dachalar vaqtlarga tartib bilan taqsimlanadi (bot ham xuddi shu tartibda chiqaradi).
// Qo'lda belgilangan vaqtlar (joylangan.reja) alohida qator bo'lib chiqadi va o'sha jadval vaqtini band qiladi.
// O'tgan vaqtlar uchun joylangan.tarix dan haqiqatda chiqqan dacha topiladi.
const JADVAL_PLATS: Record<string, string[]> = { yt: [YT, RL, "FB Reels"], tt: [TT], th: [TH] };
async function jadvalKorish() {
  const now = Date.now();
  const k = tashKun(now);
  const { data } = await db.from(TABLE).select("id,nomi,turi,kichik,rasmlar,platformalar,joylangan,holat").eq("holat", "faol").order("id", { ascending: true });
  const list = data || [];
  const qisqa = (e: any) => e ? { id: e.id, nomi: e.nomi || e.turi || "", rasm: e.kichik || (e.rasmlar || [])[0] || "" } : null;
  const ttOn = !!(await getSet("tiktok"));
  const thOn = !!Deno.env.get("THREADS_TOKEN");
  type Tur = { tur: JTur; nom: string; kalit: string; keys: string[]; kech: number; q: any[]; badge: (e: any) => string[]; ulanmagan?: boolean };
  const turlar: Tur[] = [
    ...ALL_ACCS.map((acc) => ({
      tur: acc as JTur, nom: PAGES[acc].plat, kalit: "jadval_oxirgi_" + PAGES[acc].plat, keys: [kOf("Instagram", acc), kOf("Facebook", acc)], kech: SLOT_KECH,
      q: list.filter((e: any) => pending(e, acc).length && !locked(e.joylangan) && (e.joylangan?.xato || 0) < 3),
      badge: (e: any) => pending(e, acc).map((p) => p === "Instagram" ? "IG " + PAGES[acc].ig : "FB " + PAGES[acc].nom),
    })),
    {
      tur: "yt", nom: "YouTube", kalit: "jadval_oxirgi_yt", keys: ["yt", "rl", "frl"], kech: SLOT_KECH_GH,
      q: list.filter((e: any) => ytPending(e) || rlPending(e) || frlPending(e)),
      badge: (e: any) => [...(ytPending(e) ? ["YouTube"] : []), ...(rlPending(e) ? ["IG Reels"] : []), ...(frlPending(e) ? ["FB Reels"] : [])],
    },
    {
      tur: "tt", nom: "TikTok", kalit: "jadval_oxirgi_tt", keys: ["tt"], kech: SLOT_KECH_GH, ulanmagan: !ttOn,
      q: ttOn ? list.filter(ttPending) : [], badge: () => ["TikTok"],
    },
    {
      tur: "th", nom: "Threads", kalit: "jadval_oxirgi_th", keys: ["th"], kech: SLOT_KECH, ulanmagan: !thOn,
      q: thOn ? list.filter(thPending) : [], badge: () => ["Threads"],
    },
  ];
  const BADGE: Record<string, string> = { ig: "IG dacha_lux", fb: "FB Dacha Lux Ijara", ig2: "IG dacha.lux", fb2: "FB Dachalux", yt: "YouTube", rl: "IG Reels", frl: "FB Reels", tt: "TikTok", th: "Threads" };
  const nomi = (n: string) => PAGES.some((x) => x.plat === n) ? "IG " + n : n;
  const qatorlar: any[] = [];
  const navbat: any[] = [];
  for (const t of turlar) {
    navbat.push({ nom: t.nom, soni: t.q.length, ...(t.ulanmagan ? { ulanmagan: true } : {}) });
    const rk = rejaKey(t.tur);
    const yangi = (s: number, extra: any) => ({ vaqt: tashVaqt(s).slice(11), sana: tashVaqt(s).slice(0, 10), kun: tashKun(s) - k, tur: t.nom, rk, ts: s, ...extra });
    // Qo'lda belgilangan (hali kechikib ketmagan) vaqtlar
    const pin = (e: any) => { const r = rejaOf(e, t.tur); return r && now - r <= t.kech ? r : 0; };
    const qolda = t.ulanmagan ? [] : t.q.filter(pin);
    const band = new Set(qolda.map(pin));
    for (const e of qolda) {
      const r = pin(e);
      qatorlar.push(yangi(r, { holat: r <= now ? "chiqyapti" : "navbatda", qolda: true, dacha: qisqa(e), joy: t.badge(e) }));
    }
    const oddiy = t.q.filter((e: any) => !pin(e));
    const belgi = Number(await getSet(t.kalit) || 0);
    let i = 0;
    // Bugundan boshlab navbat tugaguncha (ko'pi bilan 120 kun); bo'sh vaqtlar ko'rsatilmaydi
    for (let kun = k; kun <= k + 120 && (kun <= k || i < oddiy.length); kun++) {
      for (const s of kunSlotlari(t.tur, kun)) {
        const otdi = s <= now && (belgi >= s || now - s > t.kech);
        if (otdi) {
          // Shu vaqtda haqiqatda chiqqan dacha (tarix vaqti slotdan keyin, oyna ichida)
          const oyna = s + t.kech + 30 * 60000;
          let top: any = null, keys: string[] = [];
          for (const e of list) {
            const ks = t.keys.filter((x) => { const v = Date.parse(e.joylangan?.tarix?.[x] || ""); return v >= s - 10 * 60000 && v <= oyna; });
            if (ks.length && (!top || e.id < top.id)) { top = e; keys = ks; }
          }
          if (!top || kun !== k) continue; // faqat bugun chiqqanlari
          const r: any = yangi(s, { holat: "chiqdi", joy: [nomi(t.nom)] });
          if (top) {
            r.dacha = qisqa(top);
            r.joy = keys.map((x) => BADGE[x]);
            const p = top.joylangan?.[keys[0]];
            r.link = p?.permalink || p?.url || (p?.post_id ? "https://facebook.com/" + p.post_id : "");
          }
          qatorlar.push(r);
        } else {
          if (band.has(s)) continue; // bu vaqtga qo'lda boshqa dacha qo'yilgan
          const e = t.ulanmagan ? null : oddiy[i++];
          if (!e) continue; // bo'sh vaqt ko'rsatilmaydi
          qatorlar.push(yangi(s, { holat: s <= now ? "chiqyapti" : "navbatda", dacha: qisqa(e), joy: t.badge(e) }));
        }
      }
    }
  }
  qatorlar.sort((a, b) => a.ts - b.ts);
  return { hozir: tashVaqt(now), hafta: haftaKuni(k), jadval: JADVAL_ON, toxtatilgan: await avtoToxta(), navbat, qatorlar };
}
// Admin panel: navbatni qo'lda o'zgartirish. amal: "vaqt" (yangi vaqt), "almash" (ikki e'lon joy almashadi), "olib" (shu tarmoqdan olib tashlash)
const RK_OK = (rk: string) => PAGES.some((x) => x.plat === rk) || rk in JADVAL_PLATS;
async function jadvalOzgar(b: any): Promise<string | null> {
  const rk = String(b.rk || ""), id = Number(b.id), now = Date.now();
  if (!RK_OK(rk) || !id) return "Noto'g'ri so'rov";
  const qoy = (eid: number, t: number) => updJoy(eid, (j) => { j.reja = { ...(j.reja || {}), [rk]: t }; });
  if (b.amal === "vaqt") {
    const t = Number(b.vaqt);
    if (!(t > now)) return "O'tgan vaqtni tanlab bo'lmaydi";
    if (t > now + 120 * 86400000) return "Juda uzoq sana";
    await qoy(id, t);
    return null;
  }
  if (b.amal === "almash") {
    const id2 = Number(b.id2), t1 = Number(b.ts), t2 = Number(b.ts2);
    if (!id2 || id2 === id || !(t1 > now) || !(t2 > now)) return "Bu postlarni almashtirib bo'lmaydi";
    await qoy(id, t2);
    await qoy(id2, t1);
    return null;
  }
  if (b.amal === "olib") {
    const olinadi = JADVAL_PLATS[rk] || [rk];
    const { data: e } = await db.from(TABLE).select("platformalar").eq("id", id).maybeSingle();
    if (!e) return "E'lon topilmadi";
    const { error } = await db.from(TABLE).update({ platformalar: (e.platformalar || []).filter((p: string) => !olinadi.includes(p)) }).eq("id", id);
    if (error) return error.message;
    await updJoy(id, (j) => { if (j.reja) { delete j.reja[rk]; if (!Object.keys(j.reja).length) delete j.reja; } });
    return null;
  }
  return "Noto'g'ri amal";
}
// Kirish: faqat shu repozitoriydagi GitHub Actions (OIDC token: GitHub imzolagan JWT). Umumiy maxfiy kalit kerak emas.
const GH_ISS = "https://token.actions.githubusercontent.com";
const GH_REPO = "luxdachalar-collab/dachalux-ijara";
// GitHub'ning o'z soati (cron) ishonchsiz — ko'p vaqtlar o'tkazib yuboriladi. Shuning uchun bot ?ping (har 5 daqiqa) da
// YouTube/TikTok vaqti kelganini tekshiradi va video workflow'ini o'zi ishga tushiradi (workflow_dispatch).
// Kalit: Supabase secret GH_DISPATCH_TOKEN (GitHub fine-grained token: faqat shu repo, Actions: Read and write). Ekranga chiqmaydi.
const GH_WF = "youtube-shorts.yml";
const ghHeaders = (tok: string) => ({ authorization: `Bearer ${tok}`, accept: "application/vnd.github+json", "user-agent": "dachalux-bot", "x-github-api-version": "2022-11-28" });
async function ghChaqir() {
  const tok = Deno.env.get("GH_DISPATCH_TOKEN");
  if (!tok || await avtoToxta()) return;
  if (Date.now() - Number(await getSet("gh_chaqiruv") || 0) < 9 * 60000) return; // bitta ishga tushirish ishlab turganda qayta chaqirmaymiz
  const items = await ytQueue(false); // faqat ko'rish (vaqt kelgan va navbatda dacha bormi)
  if (!items.length) return;
  await setSet("gh_chaqiruv", String(Date.now()));
  const r = await fetch(`https://api.github.com/repos/${GH_REPO}/actions/workflows/${GH_WF}/dispatches`,
    { method: "POST", headers: ghHeaders(tok), body: JSON.stringify({ ref: "main" }) });
  if (!r.ok) console.error("gh dispatch", r.status, (await r.text()).slice(0, 200));
}
let ghJwks: { t: number; keys: any[] } | null = null;
const b64u = (x: string) => Uint8Array.from(atob(x.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((x.length + 3) % 4)), (c) => c.charCodeAt(0));
async function ytKeyOk(req: Request): Promise<boolean> {
  try {
    const tok = req.headers.get("x-gh-oidc") || "";
    const [h, p, sig] = tok.split(".");
    if (!h || !p || !sig) return false;
    const hd = JSON.parse(new TextDecoder().decode(b64u(h)));
    const cl = JSON.parse(new TextDecoder().decode(b64u(p)));
    if (hd.alg !== "RS256" || cl.iss !== GH_ISS || cl.aud !== "dachalux-bot" || cl.repository !== GH_REPO) return false;
    const now = Date.now() / 1000;
    if (!(cl.exp > now && (cl.nbf ?? 0) <= now + 60)) return false;
    if (!ghJwks || Date.now() - ghJwks.t > 3600e3 || !ghJwks.keys.some((k) => k.kid === hd.kid)) {
      const j = await (await fetch(GH_ISS + "/.well-known/jwks")).json();
      ghJwks = { t: Date.now(), keys: j.keys || [] };
    }
    const jwk = ghJwks.keys.find((k) => k.kid === hd.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    return await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64u(sig), new TextEncoder().encode(h + "." + p));
  } catch (_) { return false; }
}
function ytTitle(e: any): string {
  const nom = String(e.nomi || "Dacha").replace(/^dacha\s*[-–—:]?\s*/i, "").trim().toUpperCase() || "DACHA";
  const t = `${nom} — dacha ijarasi${e.hudud ? ", " + e.hudud : ""}${e.sigim ? " | " + e.sigim + " kishi" : ""} #shorts`;
  return t.replace(/[<>]/g, "").slice(0, 100);
}
// Video fon musiqasi: Supabase Storage'dagi yopiq "musiqa" papkasi (Pixabay kuylari, admin o'zi yuklaydi).
// Fayllar ochiq emas: GitHub'ga faqat 1 soatlik vaqtinchalik havola beriladi.
async function ytMusiqa(): Promise<string[]> {
  try {
    const { data: b } = await db.storage.getBucket("musiqa");
    if (!b) await db.storage.createBucket("musiqa", { public: false });
    const { data } = await db.storage.from("musiqa").list("", { limit: 200, sortBy: { column: "name", order: "asc" } });
    const names = (data || []).map((f: any) => f.name).filter((n: string) => /\.(mp3|m4a|wav)$/i.test(n));
    if (!names.length) return [];
    const { data: su } = await db.storage.from("musiqa").createSignedUrls(names, 3600);
    return (su || []).map((x: any) => x.signedUrl).filter(Boolean);
  } catch (_) {
    return [];
  }
}

// Jadval: har bir YouTube/TikTok vaqtida navbatdagi 1 ta dacha chiqadi.
// ol = true — GitHub Actions videoni yasashga oladi (vaqt "band" deb belgilanadi); false — faqat ko'rish (workflow tekshiruvi).
// Vaqt kelganda navbat bo'sh bo'lsa, vaqt o'tib ketgan hisoblanadi (keyin saqlangan dacha keyingi vaqtni kutadi).
async function ytSlot(tur: "yt" | "tt", ol: boolean, bor: boolean, band: Set<number> = new Set()): Promise<boolean> {
  const now = Date.now();
  const slot = oxirgiSlot(tur, now);
  if (slot == null || now - slot > SLOT_KECH_GH) return false;
  const kalit = "jadval_oxirgi_" + tur;
  if (Number(await getSet(kalit) || 0) >= slot) return false;
  if (band.has(slot)) bor = false; // bu vaqtga qo'lda boshqa dacha qo'yilgan
  if (ol || !bor) await setSet(kalit, String(slot)); // avval belgilaymiz — ikki marta chiqmasligi uchun
  return bor;
}
async function ytQueue(ol = false) {
  if (await avtoToxta()) return [];
  const { data } = await db.from(TABLE).select("*").eq("holat", "faol").order("id", { ascending: true });
  // Admin "hozir chiqar" (bot_sozlamalar.yt_hozir = {"id":1,"kuy":"fayl.mp3"}): jadvalni kutmasdan bitta YouTube videosi
  const hz = await getSet("yt_hozir");
  if (hz) {
    let o: any = {};
    try { o = JSON.parse(hz); } catch (_) { o = { id: Number(hz) }; }
    const e = (data || []).find((x: any) => x.id === Number(o.id));
    if (ol) await setSet("yt_hozir", null);
    if (e) return [{ ...ytItem(e), yt: true, tt: false, rl: false, frl: false, kuy: o.kuy || null }];
  }
  const ttOn = !!(await getSet("tiktok")); // TikTok ulanmagan bo'lsa, faqat TikTok uchun video yasalmaydi
  const now = Date.now();
  const ytQ = (data || []).filter((e: any) => ytPending(e) || rlPending(e) || frlPending(e));
  const ttQ = ttOn ? (data || []).filter(ttPending) : [];
  // Qo'lda belgilangan vaqt (admin panel "🗓 Jadval"): vaqti kelgani jadvalni kutmasdan chiqadi
  const qolda = async (q: any[], tur: "yt" | "tt") => {
    let tanla: any = null;
    for (const e of q) {
      const r = rejaOf(e, tur);
      if (!r || r > now) continue;
      if (now - r > SLOT_KECH_GH) { if (ol) await rejaOchir(e.id, tur); continue; } // juda kech — oddiy navbatga qaytadi
      if (!tanla) { tanla = e; if (ol) await rejaOchir(e.id, tur); }
    }
    return tanla;
  };
  const ytPin = await qolda(ytQ, "yt");
  const ttPin = ttOn ? await qolda(ttQ, "tt") : null;
  const ytE = ytQ.find((e: any) => !rejaOf(e, "yt"));
  const ttE = ttQ.find((e: any) => !rejaOf(e, "tt"));
  const ytOk = ytPin ? false : await ytSlot("yt", ol, !!ytE, new Set(ytQ.map((e: any) => rejaOf(e, "yt")).filter(Boolean)));
  const ttOk = ttOn && !ttPin ? await ytSlot("tt", ol, !!ttE, new Set(ttQ.map((e: any) => rejaOf(e, "tt")).filter(Boolean))) : false;
  const ytT = ytPin || (ytOk ? ytE : null), ttT = ttPin || (ttOk ? ttE : null);
  const tanlov = new Map<number, { yt: boolean; tt: boolean; e: any }>();
  if (ytT) tanlov.set(ytT.id, { yt: ytPending(ytT), tt: false, e: ytT });
  if (ttT) { const x = tanlov.get(ttT.id); if (x) x.tt = true; else tanlov.set(ttT.id, { yt: false, tt: true, e: ttT }); }
  return [...tanlov.values()].map(({ yt, tt, e }) => ({ ...ytItem(e), yt, tt, rl: rlPending(e), frl: frlPending(e) }));
}
function ytItem(e: any) {
  return {
    id: e.id,
    nomi: String(e.nomi || "Dacha").replace(/^dacha\s*[-–—:]?\s*/i, "").trim().toUpperCase() || "DACHA",
    sigim: e.sigim || null,
    hudud: e.hudud || null,
    telefon: ph(e.telefon || "+998997770222").replace(/[()]/g, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim(),
    sharoitlar: (e.sharoitlar || []).filter((t: string) => !BASE_TAGS.includes(t)),
    rasmlar: (e.rasmlar || []).slice(0, 20), // Mini App'dagi tartibda, 20 tagacha, har biri 2 soniya
    title: ytTitle(e),
    description: socialCaption(e, "fb").replace(/[<>]/g, "").slice(0, 4900),
  };
}
async function ytDone(b: any) {
  const id = Number(b.id);
  const { data: e } = await db.from(TABLE).select("nomi").eq("id", id).maybeSingle();
  if (!e) return;
  if (b.platforma === "tt") return ttDone(id, e, b);
  if (b.platforma === "rl") return rlDone(id, e, b);
  if (b.platforma === "frl") return frlDone(id, e, b);
  if (b.video_id) {
    const url = "https://youtube.com/shorts/" + String(b.video_id).replace(/[^\w-]/g, "");
    await updJoy(id, (j) => { j.yt = { video_id: String(b.video_id), url }; j.tarix.yt = new Date().toISOString(); delete j.yt_qayta; delete j.yt_xato; });
    await notifyAdmins(`▶️ <b>Dacha #${id}${e.nomi ? " " + esc(e.nomi) : ""}</b>\nYouTube Shorts'ga yuklandi: ${url}` +
      (b.private ? "\n(Google tekshiruvi tugaguncha video yopiq turadi)" : "")).catch(() => {});
  } else {
    let n = 0;
    await updJoy(id, (j) => { j.yt_xato = n = (j.yt_xato || 0) + 1; j.oxirgi_xato = ("YouTube: " + String(b.xato || "xato")).slice(0, 300); });
    if (n >= 3) await notifyAdmins(`⚠️ Dacha #${id}: YouTube'ga yuklab bo'lmadi (3 marta)\n${esc(String(b.xato || "").slice(0, 300))}`).catch(() => {});
  }
}

async function rlDone(id: number, e: any, b: any) {
  if (b.media_id) {
    await updJoy(id, (j) => { j.rl = { media_id: String(b.media_id), permalink: b.permalink || "" }; j.tarix.rl = new Date().toISOString(); delete j.rl_qayta; delete j.rl_xato; });
    await notifyAdmins(`🎬 <b>Dacha #${id}${e.nomi ? " " + esc(e.nomi) : ""}</b>\nInstagram dacha_lux Reels'ga joylandi${b.permalink ? ": " + b.permalink : ""}`).catch(() => {});
  } else {
    let n = 0;
    await updJoy(id, (j) => { j.rl_xato = n = (j.rl_xato || 0) + 1; j.oxirgi_xato = ("Reels: " + String(b.xato || "xato")).slice(0, 300); });
    if (n >= 3) await notifyAdmins(`⚠️ Dacha #${id}: Instagram Reels'ga joylab bo'lmadi (3 marta)\n${esc(String(b.xato || "").slice(0, 300))}`).catch(() => {});
  }
}
async function frlDone(id: number, e: any, b: any) {
  if (b.video_id) {
    const url = String(b.url || "https://www.facebook.com/reel/" + String(b.video_id).replace(/\D/g, ""));
    await updJoy(id, (j) => { j.frl = { video_id: String(b.video_id), url }; j.tarix.frl = new Date().toISOString(); delete j.frl_qayta; delete j.frl_xato; });
    await notifyAdmins(`🎬 <b>Dacha #${id}${e.nomi ? " " + esc(e.nomi) : ""}</b>\nFacebook "Dacha Lux Ijara" Reels'ga joylandi: ${url}`).catch(() => {});
  } else {
    let n = 0;
    await updJoy(id, (j) => { j.frl_xato = n = (j.frl_xato || 0) + 1; j.oxirgi_xato = ("FB Reels: " + String(b.xato || "xato")).slice(0, 300); });
    if (n >= 3) await notifyAdmins(`⚠️ Dacha #${id}: Facebook Reels'ga joylab bo'lmadi (3 marta)\n${esc(String(b.xato || "").slice(0, 300))}`).catch(() => {});
  }
}
// Facebook Reels (sahifa): 1) start → video_id, 2) Facebook videoni ochiq havoladan o'zi oladi (rupload, file_url),
// 3) finish + PUBLISHED. Keyin ?frlholat holatni tekshiradi. Ruxsatlar: pages_show_list, pages_read_engagement, pages_manage_posts.
async function frlPost(id: number, path: string) {
  const { data: e } = await db.from(TABLE).select("*").eq("id", id).maybeSingle();
  if (!e) throw new Error("dacha topilmadi");
  return frlYubor(db.storage.from("videolar").getPublicUrl(path).data.publicUrl + "?v=" + Date.now(), socialCaption(e, "fb"));
}
async function frlYubor(file_url: string, description: string) {
  const a = await accInfo(accOfPlat("dacha_lux"));
  if (!a) throw new Error("Dacha Lux Ijara sahifasi kaliti yo'q");
  const st = await graph("POST", `/${a.page}/video_reels`, { upload_phase: "start", access_token: a.tok });
  if (!st.video_id) throw new Error("Facebook Reels: video_id kelmadi");
  const r = await fetch(`https://rupload.facebook.com/video-upload/v25.0/${st.video_id}`, {
    method: "POST", headers: { Authorization: "OAuth " + a.tok, file_url },
  });
  const u = await r.json().catch(() => ({}));
  if (!r.ok || !u.success) throw new Error("Facebook videoni ololmadi: " + String(u.debug_info?.message || u.error?.message || r.status).replace(/EAA[A-Za-z0-9]+/g, "EAA…").slice(0, 200));
  await graph("POST", `/${a.page}/video_reels`, {
    upload_phase: "finish", video_id: st.video_id, video_state: "PUBLISHED", description, access_token: a.tok,
  });
  return { video_id: String(st.video_id) };
}
async function frlHolat(video_id: string, plat = "dacha_lux") {
  const a = await accInfo(accOfPlat(plat));
  if (!a) throw new Error(`${PAGES[accOfPlat(plat)].nom} sahifasi kaliti yo'q`);
  const d = await graph("GET", `/${video_id}`, { fields: "status,permalink_url", access_token: a.tok });
  const s = d.status || {};
  for (const f of ["uploading_phase", "processing_phase", "publishing_phase"]) {
    if (s[f]?.status === "error") throw new Error("Facebook videoni qabul qilmadi: " + String(s[f]?.errors?.[0]?.message || s[f]?.error?.message || f).slice(0, 200));
  }
  if (s.video_status === "error") throw new Error("Facebook videoni qabul qilmadi");
  if (s.publishing_phase?.status !== "complete") return { done: false, holat: s.video_status || "" };
  const pl = String(d.permalink_url || "");
  return { done: true, video_id, url: pl ? (pl.startsWith("http") ? pl : "https://www.facebook.com" + pl) : "" };
}
// Video: GitHub Actions har yasagan videoni ochiq "videolar" papkasiga shorts/<id>.mp4 qilib yuklaydi (?rlurl).
// Keyin bot Instagram'ga beradi (?rlpost), Instagram qayta ishlab bo'lgach joylanadi (?rlholat). Fayl qoladi (kengaytma uchun),
// dacha o'chirilganda o'chadi.
async function rlUrl(id: number) {
  const { data: b } = await db.storage.getBucket("videolar");
  if (!b) await db.storage.createBucket("videolar", { public: true });
  // Har dachaning oxirgi videosi doim shu yerda turadi (ustiga yoziladi): Reels'lar va kengaytmadagi "FB Reels" bo'limi shuni oladi
  const path = `shorts/${id}.mp4`;
  const { data, error } = await db.storage.from("videolar").createSignedUploadUrl(path, { upsert: true });
  if (error || !data) throw new Error("yuklash havolasi: " + (error?.message || "xato"));
  return { url: data.signedUrl, path };
}
async function rlPost(id: number, path: string) {
  const { data: e } = await db.from(TABLE).select("*").eq("id", id).maybeSingle();
  if (!e) throw new Error("dacha topilmadi");
  const a = await accInfo(accOfPlat("dacha_lux"));
  if (!a?.ig) throw new Error("dacha_lux Instagram ulanmagan");
  const video_url = db.storage.from("videolar").getPublicUrl(path).data.publicUrl + "?v=" + Date.now();
  const c = await graph("POST", `/${a.ig}/media`, { media_type: "REELS", video_url, caption: socialCaption(e, "ig"), share_to_feed: "false", access_token: a.tok });
  return { creation: c.id };
}
async function rlHolat(id: number, creation: string, path: string, qoldir = false) {
  const a = await accInfo(accOfPlat("dacha_lux"));
  if (!a?.ig) throw new Error("dacha_lux Instagram ulanmagan");
  const st = await graph("GET", `/${creation}`, { fields: "status_code,status", access_token: a.tok });
  if (st.status_code === "ERROR" || st.status_code === "EXPIRED") throw new Error("Instagram videoni qabul qilmadi: " + (st.status || st.status_code));
  if (st.status_code !== "FINISHED") return { done: false, holat: st.status_code || "" };
  const pub = await graph("POST", `/${a.ig}/media_publish`, { creation_id: creation, access_token: a.tok });
  let permalink = "";
  try { permalink = (await graph("GET", `/${pub.id}`, { fields: "permalink", access_token: a.tok })).permalink || ""; } catch (_) { /* */ }
  if (!qoldir && path.startsWith("reels/")) await db.storage.from("videolar").remove([path]).catch(() => {}); // eski vaqtinchalik fayllar
  return { done: true, media_id: pub.id, permalink };
}

// ---------- Tayyor videolar (Mac'dagi REKLAMA papkasi) ----------
// Mac dasturi (mac/joylovchi.py) botdan keyingi ishni so'raydi (?tvish), videoni papkadan Instagram, Facebook,
// YouTube, TikTok'ka o'zi yuklaydi (hech qanday yozuv qo'shilmaydi): video na Supabase'da, na GitHub'da turadi. Yuklash 23 soat oldin bo'lishi mumkin, vaqtida
// chiqarish: Instagram — bot (?ping, tvChiqar), Facebook va YouTube — o'zlari (reja vaqti bilan), TikTok — qoralama va eslatma.
// Har qator = bitta video + bitta Instagram (hisob). dacha.lux: faqat probniy (trial) Reels. dacha_lux: faqat
// oddiy Reels, shu bilan birga Facebook, YouTube va TikTok (qoralama).
// Har akkauntning o'z navbati bor: ikkalasi ham 001 dan boshlab hamma videoni chiqaradi. Instagram takror demasligi uchun
// dacha.lux'ga (oldinda boradi) asl video, dacha_lux Instagram'iga sal o'zgartirilgan nusxasi (variant 1) ketadi.
// Facebook, YouTube va TikTok'ka doim asl video (mac/joylovchi.py).
// Eski avtopostlar tugmasidan (/avto) mustaqil: o'z tugmasi bor (/video). Dacha nomi faqat fayl nomidan olinadi,
// Mini App bazasi bilan solishtirilmaydi (bir xil nomli har xil dachalar bor).
const TV = "tayyor_videolar";
const TV_WF = "yt-kalit.yml";
const TV_OLDIN = 23 * 3600000; // shuncha oldin yuklab qo'yiladi (Instagram yuklangan videoni 24 soat saqlaydi)
const TV_HISOB = ["dacha_lux", "dacha.lux"];
const TV_TELEFON = "+998 99 777-02-22";
// Haftalik soatlar (Toshkent), dushanbadan yakshanbagacha.
// ig soatlarini egasi bergan (2026-12-27); yt va tt — Buffer tadqiqotlari asosida tanlangan.
const TV_VAQT: Record<string, string[]> = {
  "dacha.lux": ["08:30 13:35 18:00", "09:00 12:30 21:00", "08:00 12:00 18:30", "10:00 14:00 21:30", "07:30 13:00 23:59", "08:30 13:35 18:00", "09:00 12:30 21:00"],
  "dacha_lux": ["08:30 18:00", "09:00 21:00", "08:00 18:30", "10:00 21:30", "07:30 23:59", "08:30 18:00", "09:00 21:00"], // + Facebook
  yt: ["17:00 20:00", "19:00 21:00", "19:00 21:00", "19:00 21:00", "16:00 19:00", "11:00 19:00", "17:00 20:00"],
  tt: ["08:00 13:00", "13:00 22:00", "13:00 22:00", "13:00 22:00", "18:00 22:00", "15:00 17:00", "09:00 13:00"],
};
const tvKunVaqti = (jad: string, kun: number) => TV_VAQT[jad][haftaKuni(kun)].split(" ").map((x) => {
  const [h, m] = x.split(":").map(Number);
  return JADVAL_BOSH + kun * 86400000 - TASH + (h * 60 + m) * 60000;
});
// Egasi (2026-12-29): tayyor videolar Facebook'da faqat "Dachalux" sahifasiga (dacha.lux'ga ulangan) chiqadi. Soati va navbati dacha_lux'niki
const TV_FB = "dacha.lux";
const tvFb = async () => {
  const a = await accInfo(accOfPlat(TV_FB));
  if (!a) throw new Error(`${PAGES[accOfPlat(TV_FB)].nom} sahifasi kaliti yo'q`);
  return a;
};
const TV_NETS: Record<string, string> = { ig: "📸 Instagram", frl: "📘 Facebook Reels", yt: "▶️ YouTube", tt: "🎵 TikTok (qoralama)" };
const TV_ALIAS: Record<string, string> = { ostorv: "ostrov", carleone: "corleone", partofino: "portofino", cassagrande: "casagrande", liverpol: "liverpool", vocco: "voco", dabi: "dhabi", hils: "hills" };

// Fayl boshidagi navbat raqami: "012. CLIMBER 2.MP4" -> 12. Nuqta (yoki " - ") shart: "001 DACHA" va "100 KISHILIK" da raqam nomning o'zi.
const tvRaqam = (fayl: string): number | null => { const m = fayl.match(/^\s*(\d{1,4})(?:\.\s*|\s+-\s+)(?=\S)/); return m ? Number(m[1]) : null; };
// Fayl nomi -> dacha nomi: "CLIMBER_2.MP4" -> "Climber", "Villa 777" o'zicha. null — nomdan dacha nomi chiqmaydi.
function tvNom(fayl: string): string | null {
  let s = fayl.normalize("NFC").replace(/\.[a-z0-9]{2,4}$/i, "").replace(/^\s*\d{1,4}(?:\.\s*|\s+-\s+)(?=\S)/, "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
  if (/^(img|mov|dsc|vid|video|dji|mvi|gx|gopro|screen|untitled)[\s-]*\d*$/i.test(s)) return null;
  for (let old = ""; old !== s;) {
    old = s;
    s = s.replace(/\s*\(\d{1,2}\)$/, "")
      .replace(/\s*[—–-]?\s*(копия|copy)(\s*\d{1,2})?$/i, "")
      .replace(/(^|\s)(colou?r|storis|stories|story|reels|16x9|9x16|dron|final)(?=\s|$)/gi, " ")
      .replace(/([^\d\s-])[\s-]*\d{1,2}$/, "$1") // oxiridagi 1-2 xonali raqam — video raqami
      .replace(/^dacha(?=\s)|(\s)dacha$/i, "")
      .replace(/\s+/g, " ").replace(/^[\s—–-]+|[\s—–-]+$/g, "");
  }
  // egasining ismi — dacha nomi emas
  if (s.length < 2 || /^dacha$/i.test(s) || (/^\d+$/.test(s) && !/dacha/i.test(fayl))) return null; // "001 DACHA" — nom, "001" — yo'q
  if (/(^|\s)(aka|uyi|kottasi)(\s|$)/i.test(s)) return null;
  if (/^avenue$/i.test(s)) return "First Avenue"; // egasi aytgan: bitta dacha
  const katta = s === s.toUpperCase() || s === s.toLowerCase();
  return s.split(" ").map((w) => {
    const a = TV_ALIAS[w.toLowerCase()];
    if (a) return a[0].toUpperCase() + a.slice(1);
    return katta && !(s.length <= 3) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w[0].toUpperCase() + w.slice(1);
  }).join(" ");
}

// To'liq nomi: "Dacha Climber", lekin "001 Dacha", "50 Sotx Dacha", "Oilaviy Dacha"
const tvToliq = (nomi: string) => /^(\d|(oilaviy|family)$)/i.test(nomi) ? `${nomi} Dacha` : `Dacha ${nomi}`;

// Egasi (2026-12-29): hamma tarmoqda faqat nomi, telefon, domen va heshteglar; chaqiruv gapi va ruscha qator kerak emas
function tvMatn(v: any): string {
  const tag = ["#dacha #dachalux #dachaijarasi", "#dachalux #dacha #damolish", "#dachaijarasi #dacha #dachalux #hordiq", "#dacha #ijara #dachalux"];
  return [`🏡 ${tvToliq(String(v.nomi))}`, `📞 ${TV_TELEFON}`, "🌐 www.dachalux.uz", "", tag[(Number(v.id) || 0) % tag.length]].join("\n");
}

const tvQayerga = (v: any) => `${v.hisob} (${v.tur === "oddiy" ? "oddiy" : "probniy"} Reels)${v.hisob === "dacha_lux" ? " + Facebook Dachalux, YouTube" : ""}`;
// TikTok vaqtincha o'chiq: Mac'ning interneti uning yuklash serveriga ulanmayapti (2026-12-28, 18 urinishdan 0 tasi). Yoqish: tv_tiktok = "1"
const tvTiktok = async () => (await getSet("tv_tiktok")) === "1" && !!(await getSet("tiktok"));
async function tvKerak(v: any): Promise<string[]> {
  const nets = ["ig"];
  if (v.hisob === "dacha_lux") {
    nets.push("frl", "yt");
    if (await tvTiktok()) nets.push("tt");
  }
  // kod — yuklangan, vaqtini kutyapti; boshlandi — javobi kelmagan: ikkalasiga ham qayta yuklanmaydi (ikki marta chiqib ketmasin)
  return nets.filter((k) => !v.joylangan?.[k]?.ok && !v.joylangan?.[k]?.boshlandi && !v.joylangan?.[k]?.kod);
}
const tvTur = (hisob: string): string => hisob === "dacha.lux" ? "probniy" : "oddiy";
async function tvBelgi(id: number, net: string, q: Record<string, unknown>) {
  const { data } = await db.from(TV).select("joylangan").eq("id", id).maybeSingle();
  if (data) await db.from(TV).update({ joylangan: { ...(data.joylangan || {}), [net]: q } }).eq("id", id);
}
const tvOl = async (id: number) => {
  const { data } = await db.from(TV).select("*").eq("id", id).maybeSingle();
  if (!data) throw new Error("video topilmadi");
  return data;
};
const iso = (t: number) => new Date(t).toISOString();

// YouTube va TikTok'ning o'z jadvali bor: YouTube videoni keyingi bo'sh vaqtda o'zi ochadi, TikTok'ni bot eslatadi
async function tvKeyingiVaqt(net: "yt" | "tt", now: number): Promise<number> {
  const oxirgi = Number(await getSet("tv_oxirgi_" + net) || 0), k = tashKun(now);
  return Array.from({ length: 15 }, (_, i) => tvKunVaqti(net, k + i)).flat().find((x) => x > now + 30 * 60000 && x > oxirgi)!;
}
// TikTok qoralamasi: vaqti kelganda adminga matn bilan eslatma (?ping dan)
async function tvEslat() {
  const l = JSON.parse(await getSet("tv_tt_eslat") || "[]");
  const vaqti = l.filter((x: any) => x.vaqt <= Date.now());
  if (!vaqti.length) return;
  await setSet("tv_tt_eslat", JSON.stringify(l.filter((x: any) => x.vaqt > Date.now())));
  for (const x of vaqti) {
    await notifyAdmins(`🎵 <b>${esc(x.nom)}</b>: TikTok'ga joylash vaqti keldi. TikTok'ni oching, qoralamaga shu matnni qo'yib "Joylash"ni bosing:\n<code>${esc(x.matn)}</code>`).catch(() => {});
  }
}

// ----- Reja: Mac so'raganda keyingi ishni beradi -----
// Eng yaqin bo'sh slot: 2 soatgacha kechikkani ham (darrov chiqadi), 23 soat oldingisi ham (Instagram yuklangan videoni 24 soat saqlaydi)
async function tvBoshSlot(now: number): Promise<{ hisob: string; vaqt: number } | null> {
  const boshi = Math.max(now - SLOT_KECH_GH, Number(await getSet("tv_boshlandi") || 0)), k = tashKun(now);
  const { data } = await db.from(TV).select("hisob,vaqt").gte("vaqt", iso(now - 3 * 3600000));
  const band = new Set((data || []).map((x: any) => x.hisob + Date.parse(x.vaqt)));
  const l = TV_HISOB.flatMap((hisob) => [k - 1, k, k + 1].flatMap((d) => tvKunVaqti(hisob, d)).map((vaqt) => ({ hisob, vaqt })))
    .filter((x) => x.vaqt > boshi && x.vaqt <= now + TV_OLDIN && !band.has(x.hisob + x.vaqt));
  return l.sort((a, b) => a.vaqt - b.vaqt)[0] || null;
}
// Video tanlash: shu akkauntga hali chiqmagani (boshqa akkaunt navbatiga bog'liq emas).
// Fayl nomi raqamlangan bo'lsa ("012. ...") — shu tartibda; bo'lmasa shu akkauntda oxirgi 5 ta chiqqan dachadan boshqasi (bitta dacha ketma-ket chiqmasin).
// Admin paneldagi "🎬 Video" bo'limi ham xuddi shu tartib bilan oldindan hisoblaydi (videoKorish).
type TvFayl = { fayl: string; izi: string };
async function tvHammasi(): Promise<any[]> {
  const rows: any[] = [];
  for (let i = 0; ; i += 1000) {
    const { data } = await db.from(TV).select("*").order("id").range(i, i + 999);
    rows.push(...(data || []));
    if ((data || []).length < 1000) return rows;
  }
}
const tvIzlar = (rows: any[]) => {
  const m = new Map<string, any[]>();
  for (const x of rows) if (x.holat !== "nomsiz") m.set(x.izi, [...(m.get(x.izi) || []), x]);
  return m;
};
// Shu akkauntga shu vaqtda chiqishi mumkin bo'lgan videolar, navbat tartibida
function tvMos(fayllar: TvFayl[], izlar: Map<string, any[]>, hisob: string): any[] {
  const mos: any[] = [];
  for (const f of fayllar) {
    const r = izlar.get(f.izi) || [];
    if (r.some((x) => x.hisob === hisob || x.holat === "otkazildi")) continue;
    const nomi = tvNom(f.fayl);
    // Boshqa akkauntga qaysi nusxasi ketgan bo'lsa, bunisiga ikkinchisi
    if (nomi) mos.push({ ...f, nomi, variant: r[0] ? 1 - r[0].variant : hisob === "dacha_lux" ? 1 : 0 });
  }
  const n = new Map(mos.map((x) => [x.izi, tvRaqam(x.fayl) ?? 1e9]));
  // Avval egasi raqamlagan tartib, raqamsizlari keyin: aralash, lekin har safar bir xil
  return mos.sort((a, b) => n.get(a.izi)! - n.get(b.izi)! || (a.izi < b.izi ? -1 : 1));
}
// Admin tanlagan videolar: {"dacha.lux|<vaqt ms>": izi}
const tvQolda = async (): Promise<Record<string, string>> => JSON.parse(await getSet("tv_reja") || "{}");
function tvNavbatdagi(fayllar: TvFayl[], rows: any[], izlar: Map<string, any[]>, qolda: Record<string, string>, hisob: string, vaqt: number): any | null {
  const mos = tvMos(fayllar, izlar, hisob);
  const q = mos.find((x) => x.izi === qolda[hisob + "|" + vaqt]);
  if (q) return { ...q, qolda: true };
  const band = new Set(Object.entries(qolda).filter(([k]) => k.split("|")[0] === hisob && Number(k.split("|")[1]) > vaqt).map(([, izi]) => izi)); // keyinroqqa tanlab qo'yilgan
  const birinchi = mos.find((x) => !band.has(x.izi));
  if (birinchi && tvRaqam(birinchi.fayl) != null) return birinchi; // raqamlangan: aynan shu tartibda
  const past = rows.filter((x) => x.vaqt && x.hisob === hisob).sort((a, b) => Date.parse(b.vaqt) - Date.parse(a.vaqt)).slice(0, 5).map((x) => low(String(x.nomi || "")));
  for (let n = past.length; n >= 0; n--) {
    const v = mos.find((x) => !band.has(x.izi) && !past.slice(0, n).includes(low(x.nomi)));
    if (v) return v;
  }
  return null;
}
async function tvTanla(fayllar: TvFayl[], hisob: string, vaqt: number): Promise<any | null> {
  const rows = await tvHammasi();
  for (const f of fayllar) {
    if (tvNom(f.fayl) || rows.some((x) => x.izi === f.izi)) continue;
    await db.from(TV).insert({ fayl: f.fayl, izi: f.izi, holat: "nomsiz" });
    await tvXato(`✏️ <b>${esc(f.fayl)}</b>: fayl nomidan dacha nomini tushunmadim. Papkada nomini o'zgartiring, masalan <b>Climber 2.mp4</b>, keyin o'zi olinadi.`);
  }
  const v = tvNavbatdagi(fayllar, rows, tvIzlar(rows), await tvQolda(), hisob, vaqt);
  if (v) delete v.qolda;
  return v;
}
// Egasi (2026-12-29): kunlik videolar yuklanib bo'lgach bitta xabar, MacBook'ni qachon o'chirsa bo'lishini bilishi uchun.
// Mac'ga beradigan ish qolmaganda chaqiriladi. Bir yoqishda bir marta; Mac doim yoniq tursa kuniga bir marta.
async function tvKunTayyor(now: number, bor: Set<string>) {
  if (now - Number(await getSet("tv_tayyor_xabar") || 0) < 20 * 3600000) return;
  const { data } = await db.from(TV).select("*").in("holat", ["ishlanmoqda", "qayta", "tayyor", "tugadi"]).not("vaqt", "is", null).gte("vaqt", iso(now - 6 * 3600000));
  const rows = data || [];
  if (rows.some((x: any) => x.holat === "ishlanmoqda" || (x.holat === "qayta" && bor.has(x.izi)))) return; // hali yuklanadi yoki qayta uriniladi
  const band = new Set(rows.map((x: any) => x.hisob + Date.parse(x.vaqt))), k = tashKun(now);
  const keyingi = Math.min(...TV_HISOB.flatMap((h) => [k, k + 1, k + 2].flatMap((d) => tvKunVaqti(h, d)).filter((t) => t > now && !band.has(h + t))));
  if (keyingi <= now + TV_OLDIN) return; // shu kunga video yetmadi: u haqda alohida xabar bor
  const kunlik = rows.filter((x: any) => Date.parse(x.vaqt) > now);
  if (!kunlik.length) return;
  let chala = 0;
  for (const x of kunlik) if ((await tvKerak(x)).length || tvNoaniq(x).length) chala++;
  await setSet("tv_tayyor_xabar", String(now));
  const sana = (t: number) => `${Number(tashVaqt(t).slice(8, 10))}-${OY_UZ[Number(tashVaqt(t).slice(5, 7)) - 1]} soat ${tashVaqt(t).slice(11)}`;
  const oxirgi = Math.max(...kunlik.map((x: any) => Date.parse(x.vaqt)));
  await tvXato(`${chala ? `⚠️ <b>1 kunlik postdan ${chala} tasi to'liq yuklanmadi</b>\nSababi alohida xabarda. Qolganlari tayyor.` : "✅ <b>1 kunlik post tayyor</b>"}\n${
    kunlik.length} ta post navbatda, oxirgisi ${sana(oxirgi)} da chiqadi.\n\n💻 MacBook'ni o'chirsangiz bo'ladi. ${sana(keyingi - 3600000)} gacha yana yoqib qo'ying.`);
}
async function tvIsh(fayllar: { fayl: string; izi: string }[]): Promise<any | null> {
  const now = Date.now(), yoq = (await getSet("tv_yoqilgan")) === "1";
  // Mac uzoq o'chiq turib yana yoqildi: ish tugagach "1 kunlik post tayyor" xabari yana boradi
  if (now - Number(await getSet("tv_mac_korindi") || 0) > 3 * 3600000) await setSet("tv_tayyor_xabar", null);
  await setSet("tv_mac_korindi", String(now));
  const papka = JSON.stringify(fayllar); // admin panel rejani shu ro'yxatdan hisoblaydi
  if (fayllar.length && papka !== await getSet("tv_papka")) await setSet("tv_papka", papka);
  // Mac o'chib qolgan bo'lsa: 2 soatdan keyin shu ish qaytadan beriladi
  const { data: osilgan } = await db.from(TV).select("id").eq("holat", "ishlanmoqda").lt("olingan", iso(now - 2 * 3600000));
  for (const x of osilgan || []) await tvTugat(x.id, "Mac ishni oxiriga yetkazmadi");
  const bor = new Set(fayllar.map((f) => f.izi));
  let v: any = null, rejim = "post";
  // Tugmadan: {"rejim":"namuna"} yoki {"rejim":"post","id":5}; {"rejim":"post","hisob":"dacha.lux"} — yangi video darrov chiqadi. Ro'yxat ham bo'ladi.
  const hz = await getSet("tv_hozir");
  if (hz) {
    const [o, ...qoldi] = [JSON.parse(hz)].flat();
    await setSet("tv_hozir", qoldi.length ? JSON.stringify(qoldi) : null);
    rejim = o.rejim === "namuna" ? "namuna" : "post";
    if (o.id) v = (await db.from(TV).select("*").eq("id", Number(o.id)).in("holat", ["namuna", "qayta"]).maybeSingle()).data;
    else if (rejim === "post" && TV_HISOB.includes(o.hisob)) v = await tvQator(fayllar, o.hisob, now, null);
    else {
      const { data: o1 } = await db.from(TV).select("hisob").eq("holat", "namuna").order("id", { ascending: false }).limit(1);
      v = await tvQator(fayllar, o1?.[0]?.hisob === "dacha_lux" ? "dacha.lux" : "dacha_lux", now, null);
    }
    if (v && !bor.has(v.izi)) v = null;
  }
  if (!v && yoq) {
    rejim = "post";
    const { data } = await db.from(TV).select("*").eq("holat", "qayta").not("vaqt", "is", null).lt("olingan", iso(now - 20 * 60000)).order("id").limit(20);
    v = (data || []).find((x: any) => bor.has(x.izi)) || null;
    const slot = v ? null : await tvBoshSlot(now);
    if (slot) {
      // O'chirib-yoqilganda qolib ketgan video birinchi navbatda
      const { data: q } = await db.from(TV).select("*").eq("holat", "qayta").is("vaqt", null).eq("hisob", slot.hisob).order("id").limit(20);
      v = (q || []).find((x: any) => bor.has(x.izi)) || null;
      if (v) { v.vaqt = iso(slot.vaqt); await db.from(TV).update({ vaqt: v.vaqt }).eq("id", v.id); }
      else v = await tvQator(fayllar, slot.hisob, slot.vaqt, iso(slot.vaqt));
      if (!v && now - Number(await getSet("tv_bosh_xabar") || 0) > 86400000) {
        await setSet("tv_bosh_xabar", String(now));
        await tvXato(`📭 Tayyor videolar: ${slot.hisob} uchun papkada yangi video qolmadi. Papkaga yangi video qo'shing.`);
      }
    }
  }
  if (!v) {
    if (yoq) await tvKunTayyor(now, bor).catch((e) => console.error("tv tayyor", e));
    return null;
  }
  // Holat bitta so'rovda almashadi: bitta video ikki marta olinmaydi
  const { data: oldi } = await db.from(TV).update({ holat: "ishlanmoqda", olingan: iso(now), urinish: rejim === "post" ? v.urinish + 1 : 0 })
    .eq("id", v.id).eq("holat", v.holat).select("id");
  if (!oldi?.length) return null;
  return {
    id: v.id, fayl: v.fayl, izi: v.izi, rejim, variant: v.variant, nom: tvToliq(v.nomi),
    kerak: rejim === "namuna" ? [] : await tvKerak(v),
    title: `${tvToliq(v.nomi)} — dacha ijarasi #shorts`.replace(/[<>]/g, "").slice(0, 100), matn: tvMatn(v),
  };
}
async function tvQator(fayllar: { fayl: string; izi: string }[], hisob: string, now: number, vaqt: string | null): Promise<any | null> {
  const t = await tvTanla(fayllar, hisob, now);
  if (!t) return null;
  await db.from(TV).delete().eq("izi", t.izi).eq("holat", "nomsiz"); // nomi to'g'rilangan
  const { data, error } = await db.from(TV).insert({ ...t, hisob, tur: tvTur(hisob), vaqt, holat: "qayta" }).select("*").single();
  if (error) throw new Error(error.message);
  return data;
}

// ----- Admin panel: "🎬 Video" bo'limi (qaysi video qaysi akkauntga qachon chiqadi) -----
const TV_KUN = 7; // shuncha kun oldinga ko'rsatiladi
const tvPapka = async (): Promise<TvFayl[]> => JSON.parse(await getSet("tv_papka") || "[]");
async function videoKorish() {
  const now = Date.now(), k = tashKun(now);
  const yoqilgan = (await getSet("tv_yoqilgan")) === "1", tt = await tvTiktok();
  const fayllar = await tvPapka(), rows = await tvHammasi(), qolda = await tvQolda(), izlar = tvIzlar(rows);
  const korindi = Number(await getSet("tv_mac_korindi") || 0);
  const qator = (ts: number, x: any) => ({ ts, vaqt: tashVaqt(ts).slice(11), sana: tashVaqt(ts).slice(0, 10), kun: tashKun(ts) - k, ...x });
  const video = (v: any) => ({ hisob: v.hisob, tur: v.tur, izi: v.izi, fayl: v.fayl, nom: tvToliq(v.nomi) });
  const qatorlar: any[] = [];
  // 1) Haqiqiy qatorlar: chiqqan (oxirgi 7 kun), yuklangan, yuklanayotgan
  for (const v of rows) {
    if (!["tugadi", "tayyor", "qayta", "ishlanmoqda"].includes(v.holat) || !v.nomi) continue;
    const ts = Date.parse(v.vaqt || (v.holat === "ishlanmoqda" ? v.olingan : ""));
    if (!(ts >= now - TV_KUN * 86400000)) continue;
    const j = v.joylangan || {}, ig = j.ig || {};
    const holat = ig.ok ? "chiqdi" : v.holat === "ishlanmoqda" ? "yuklanyapti" : ig.kod ? "yuklangan" : ig.boshlandi ? "noaniq" : "xato";
    qatorlar.push(qator(ts, {
      ...video(v), holat,
      tarmoq: Object.keys(TV_NETS).filter((n) => j[n]).map((n) => ({
        n, holat: j[n].ok ? "ok" : j[n].kod ? "kutyapti" : j[n].boshlandi ? "noaniq" : "xato", url: j[n].url || "", xato: j[n].xato || "",
        vaqt: j[n].vaqt ? tashVaqt(j[n].vaqt) : "",
      })),
    }));
  }
  // 2) Reja: bo'sh vaqtlarga videolar tvIsh bilan bir xil tartibda taqsimlanadi
  const boshi = yoqilgan ? Math.max(now - SLOT_KECH_GH, Number(await getSet("tv_boshlandi") || 0)) : now;
  const band = new Set(rows.filter((x) => x.vaqt).map((x) => x.hisob + Date.parse(x.vaqt)));
  const slotlar = TV_HISOB.flatMap((hisob) => Array.from({ length: TV_KUN + 2 }, (_, i) => tvKunVaqti(hisob, k - 1 + i)).flat().map((ts) => ({ hisob, ts })))
    .filter((x) => x.ts > boshi && x.ts <= now + TV_KUN * 86400000 && !band.has(x.hisob + x.ts)).sort((a, b) => a.ts - b.ts);
  const bor = new Set(fayllar.map((f) => f.izi));
  const kutgan = rows.filter((x) => x.holat === "qayta" && !x.vaqt && bor.has(x.izi));
  const oxirgi: Record<string, number> = { yt: Number(await getSet("tv_oxirgi_yt") || 0), tt: Number(await getSet("tv_oxirgi_tt") || 0) };
  const sim = [...rows];
  const bosh: string[] = [];
  for (const { hisob, ts } of slotlar) {
    const i = kutgan.findIndex((x) => x.hisob === hisob);
    const v = i >= 0 ? kutgan.splice(i, 1)[0] : tvNavbatdagi(fayllar, sim, izlar, qolda, hisob, ts);
    if (!v) { if (!bosh.includes(hisob)) bosh.push(hisob); continue; }
    if (i < 0) v.tur = tvTur(hisob);
    const x = { ...v, hisob, holat: "tugadi", vaqt: iso(ts) };
    sim.push(x);
    izlar.set(v.izi, [...(izlar.get(v.izi) || []).filter((y) => y.id !== v.id || !v.id), x]);
    const tarmoq: any[] = [{ n: "ig", holat: "reja" }];
    if (hisob === "dacha_lux") {
      tarmoq.push({ n: "frl", holat: "reja" });
      // YouTube va TikTok'ning o'z soatlari bor (tvKeyingiVaqt): video chiqishidan 23 soat oldin yuklanadi deb hisoblanadi
      for (const n of tt ? ["yt", "tt"] : ["yt"]) {
        if (v.joylangan?.[n]) continue;
        const yuk = Math.max(now, ts - TV_OLDIN), kk = tashKun(yuk);
        const t = Array.from({ length: 15 }, (_, d) => tvKunVaqti(n, kk + d)).flat().find((y) => y > yuk + 30 * 60000 && y > oxirgi[n]);
        if (t) { oxirgi[n] = t; tarmoq.push({ n, holat: "reja", vaqt: tashVaqt(t) }); }
      }
    }
    qatorlar.push(qator(ts, { ...video(x), holat: "reja", tahrir: i < 0 && ts > now, qolda: !!v.qolda, tarmoq }));
  }
  const nomli = fayllar.filter((f) => tvNom(f.fayl)), asl = tvIzlar(rows);
  return {
    hozir: tashVaqt(now), hafta: haftaKuni(k), yoqilgan, mac: korindi ? tashVaqt(korindi) : "", papka: fayllar.length, bosh,
    qoldi: TV_HISOB.map((hisob) => ({ hisob, soni: nomli.filter((f) => !(asl.get(f.izi) || []).some((x) => x.hisob === hisob || x.holat === "otkazildi")).length })),
    nomsiz: fayllar.filter((f) => !tvNom(f.fayl)).map((f) => f.fayl),
    otkazilgan: rows.filter((x) => x.holat === "otkazildi").map((x) => ({ id: x.id, nom: x.nomi ? tvToliq(x.nomi) : x.fayl, fayl: x.fayl })),
    qatorlar: qatorlar.sort((a, b) => a.ts - b.ts),
  };
}
const tvSlotmi = (hisob: string, ts: number) => TV_HISOB.includes(hisob) && ts > Date.now() && tvKunVaqti(hisob, tashKun(ts)).includes(ts);
// "Boshqa video tanlash" ro'yxati
async function videoRoyxat(hisob: string, ts: number) {
  if (!tvSlotmi(hisob, ts)) return [];
  return tvMos(await tvPapka(), tvIzlar(await tvHammasi()), hisob).map((x) => ({ izi: x.izi, nom: tvToliq(x.nomi), fayl: x.fayl }))
    .sort((a, b) => a.fayl.localeCompare(b.fayl, "en", { numeric: true }));
}
// amal: "tanla" (shu vaqtga boshqa video), "olib" (video hech qachon chiqmaydi), "qaytar" (yana navbatga)
async function videoOzgar(b: any): Promise<string | null> {
  const hisob = String(b.hisob || ""), ts = Number(b.ts), izi = String(b.izi || "");
  if (b.amal === "qaytar") {
    const { data: v } = await db.from(TV).select("*").eq("id", Number(b.id)).eq("holat", "otkazildi").maybeSingle();
    if (!v) return "Video topilmadi";
    // Biror tarmoqqa chiqib bo'lgan bo'lsa, belgilar saqlanadi: ikkinchi marta chiqmasin
    if (Object.keys(v.joylangan || {}).length) await db.from(TV).update({ holat: "qayta", vaqt: null }).eq("id", v.id);
    else await db.from(TV).delete().eq("id", v.id);
    return null;
  }
  if (!tvSlotmi(hisob, ts)) return "Bu vaqt o'tib ketgan, ro'yxatni yangilang";
  const { data: yuk } = await db.from(TV).select("id").eq("hisob", hisob).eq("vaqt", iso(ts)).limit(1);
  if (yuk?.length) return "Bu video allaqachon yuklangan, endi o'zgartirib bo'lmaydi";
  const rows = await tvHammasi(), v = tvMos(await tvPapka(), tvIzlar(rows), hisob).find((x) => x.izi === izi);
  if (!v) return "Bu video bu vaqtga to'g'ri kelmaydi";
  const q = Object.fromEntries(Object.entries(await tvQolda()).filter(([key, x]) => (x !== izi || (b.amal === "tanla" && key.split("|")[0] !== hisob)) && Number(key.split("|")[1]) > Date.now()));
  if (b.amal === "tanla") q[hisob + "|" + ts] = izi;
  else if (b.amal === "olib") {
    const { error } = await db.from(TV).insert({ fayl: v.fayl, izi, nomi: v.nomi, hisob, holat: "otkazildi" });
    if (error) return error.message;
  } else return "Noto'g'ri so'rov";
  await setSet("tv_reja", JSON.stringify(q));
  return null;
}

// ----- Yuklash: Mac faylni tarmoqqa o'zi yuboradi (javobdagi manzil va kalit bilan), bulutda hech narsa turmaydi -----
const tvMuqovaYoli = (id: number) => `tv-muqova/${id}.jpg`; // Instagram olib bo'lgach (post chiqqanda) o'chadi
async function tvPost(id: number, net: string, davom = 0, eni = 9, boyi = 16, havola = "", muqova = 0, rasm = false) {
  const v = await tvOl(id);
  if (v.holat !== "ishlanmoqda" || !(await tvKerak(v)).includes(net)) throw new Error("bu tarmoqqa allaqachon yuklangan");
  if (net === "ig") {
    const a = await accInfo(accOfPlat(v.hisob));
    if (!a?.ig) throw new Error("Instagram ulanmagan");
    // Muqova: yozuvli rasm (Mac yasaydi). Birinchi urinish o'tmasa, rasmsiz: shu kadrning o'zi muqova bo'ladi
    const thumb = rasm && (v.urinish < 2 || /^havola/.test(v.joylangan?.ig?.xato || "")) ? { cover_url: db.storage.from(BUCKET).getPublicUrl(tvMuqovaYoli(id)).data.publicUrl + "?v=" + Date.now() }
      : muqova > 0 && muqova < 900000 ? { thumb_offset: String(Math.round(muqova)) } : {};
    // Instagram videoni Mac'dan havola orqali o'zi oladi. To'g'ridan-to'g'ri yuklash (resumable) katta faylga 400 beradi va
    // trial_params'ni indamay tashlab yuborib, probniyni oddiy Reels qiladi (2026-12-28 da ko'rildi).
    if (!havola) return { havola: true };
    if (!/^https:\/\/video\.dachalux\.uz\/[\w-]{43}\.mp4$/.test(havola)) throw new Error("havola noto'g'ri");
    // Probniy (trial_params): faqat obunachi bo'lmaganlarga ko'rinadi; MANUAL — o'zi hech qachon oddiy Reels'ga aylanmaydi
    const c = await graph("POST", `/${a.ig}/media`, {
      media_type: "REELS", video_url: havola, caption: tvMatn(v), ...thumb, access_token: a.tok,
      ...(v.tur === "oddiy" ? { share_to_feed: "false" } : { trial_params: { graduation_strategy: "MANUAL" } }),
    });
    return { kod: String(c.id) };
  }
  if (net === "frl") {
    const a = await tvFb();
    // Reels API faqat tik (9:16) va 90 soniyagacha videoni oladi (xato 1363128), boshqasi sahifaga oddiy video bo'lib chiqadi
    if (davom > 89.5 || eni / boyi > 0.6) {
      const r = tvReja(v);
      return {
        manzil: `https://graph-video.facebook.com/v25.0/${a.page}/videos`, tok: a.tok,
        maydon: { description: tvMatn(v), ...(r ? { published: "false", scheduled_publish_time: String(r) } : {}) },
      };
    }
    const st = await graph("POST", `/${a.page}/video_reels`, { upload_phase: "start", access_token: a.tok });
    if (!st.video_id) throw new Error("Facebook Reels: video_id kelmadi");
    return { kod: String(st.video_id), manzil: `https://rupload.facebook.com/video-upload/v25.0/${st.video_id}`, tok: a.tok };
  }
  // Tugmadan darrov chiqarilayotgan video (vaqt yo'q) YouTube'da ham kutmaydi: o'tgan publishAt bilan YouTube darrov ochadi
  const vaqt = v.vaqt ? await tvKeyingiVaqt(net as "yt" | "tt", Date.now()) : Date.now();
  if (net === "yt") return { vaqt };
  if (net === "tt") return { tok: await ttAccess(), vaqt };
  throw new Error("noma'lum tarmoq");
}
// Probniy: Instagram videoni havoladan olib bo'ldimi (Mac shunga qarab havolani yopadi)
async function tvHolat(id: number, kod: string) {
  const a = await accInfo(accOfPlat((await tvOl(id)).hisob));
  if (!a?.ig) throw new Error("Instagram ulanmagan");
  const st = await graph("GET", `/${kod.replace(/\D/g, "")}`, { fields: "status_code,status", access_token: a.tok });
  return { holat: st.status_code, izoh: st.status };
}
// Facebook uchun reja vaqti (soniya): kamida 10 daqiqa oldin bo'lishi shart; yaqin yoki o'tgan bo'lsa 0 — darrov chiqadi
function tvReja(v: any): number {
  const t = v.vaqt ? Date.parse(v.vaqt) : 0;
  return t - Date.now() > 12 * 60000 ? Math.floor(t / 1000) : 0;
}
// Mac: "shu tarmoqqa yukladim"
async function tvYuklandi(id: number, net: string, b: any) {
  const v = await tvOl(id), kod = String(b.kod || "").replace(/[^\w-]/g, "");
  if (net === "ig") return tvBelgi(id, "ig", { kod });
  if (net === "frl") {
    if (!b.uzun) {
      const a = await tvFb();
      const r = tvReja(v);
      await tvBelgi(id, "frl", { boshlandi: true });
      try {
        await graph("POST", `/${a.page}/video_reels`, {
          upload_phase: "finish", video_id: kod, description: tvMatn(v), access_token: a.tok,
          ...(r ? { video_state: "SCHEDULED", scheduled_publish_time: r } : { video_state: "PUBLISHED" }),
        });
      } catch (e) { await tvBelgi(id, "frl", { xato: String((e as Error).message).slice(0, 300) }); throw e; }
    }
    return tvBelgi(id, "frl", { kod });
  }
  const vaqt = Number(b.vaqt) || 0;
  if (vaqt) await setSet("tv_oxirgi_" + net, String(vaqt));
  if (vaqt && net === "tt") {
    const l = JSON.parse(await getSet("tv_tt_eslat") || "[]");
    await setSet("tv_tt_eslat", JSON.stringify([...l, { vaqt, nom: tvToliq(v.nomi), matn: tvMatn(v) }]));
  }
  return tvBelgi(id, net, { ok: true, url: String(b.url || ""), vaqt });
}
// Egasi (2026-12-29): botga faqat xato (hamma urinish tugagach) va "1 kunlik post tayyor" (tvKunTayyor) keladi. Chiqqanlari va jadval Admin paneldagi "🎬 Video" bo'limida.
const TV_OCHIR = { text: "✅ Tasdiqlash", callback_data: "tv:ochir" };
const tvXato = (text: string, tugmalar: any[] = []) => Promise.all(ADMIN_IDS.map((adm) => tg("sendMessage", {
  chat_id: adm, parse_mode: "HTML", disable_web_page_preview: true, text, reply_markup: { inline_keyboard: [[...tugmalar, TV_OCHIR]] },
}).catch(() => {})));
const tvNoaniq = (v: any) => Object.keys(TV_NETS).filter((k) => v.joylangan?.[k]?.boshlandi && !v.joylangan[k].ok && !v.joylangan[k].kod);
function tvXabar(v: any, nets: string[], xato = "", qayta = false) {
  const sabab = (k: string) => {
    const q = v.joylangan?.[k] || {};
    return esc(String(q.xato || xato || (q.boshlandi ? "javob kelmadi, chiqqan-chiqmaganini ko'ring" : "noma'lum xato")));
  };
  return tvXato(`⚠️ <b>${esc(tvToliq(v.nomi))}</b> chiqmadi\n${esc(v.fayl)} · ${esc(v.hisob)}${v.vaqt ? " · " + tashVaqt(Date.parse(v.vaqt)).slice(0, 16) : ""}\n\n${
    nets.map((k) => `${TV_NETS[k]}: ${sabab(k)}`).join("\n")}`, qayta ? [{ text: "🔁 Qayta urinish", callback_data: "tv:ok:" + v.id }] : []);
}

// Mac ishni tugatdi (yoki xato chiqdi)
async function tvTugat(id: number, xato = "") {
  const v = await tvOl(id);
  if (v.holat !== "ishlanmoqda") return;
  if (!v.urinish) { // namuna yasashda xato: hech narsa yuklanmagan, video keyin qayta tanlanadi
    await db.from(TV).delete().eq("id", id);
    await tvXato(`⚠️ ${esc(v.fayl)}: namuna yasalmadi. ${esc(xato)}`);
    return;
  }
  const qolgan = await tvKerak(v), igKut = !!v.joylangan?.ig?.kod;
  const on = (await getSet("tv_yoqilgan")) === "1";
  // Havola ochilmasa (internet yoki Cloudflare), Instagram'ga hali hech narsa bormagan: vaqtidan 6 soat o'tguncha indamay uriniladi
  const havolaXato = /^havola/.test(v.joylangan?.ig?.xato || "") && Date.now() < Date.parse(v.vaqt || "") + 6 * 3600000;
  if (havolaXato && on && v.urinish >= 2) {
    await db.from(TV).update({ holat: "qayta", urinish: 1 }).eq("id", id);
    return;
  }
  if (!qolgan.length || v.urinish >= 3) {
    await db.from(TV).update({ holat: igKut ? "tayyor" : "tugadi", vaqt: v.vaqt || iso(Date.now()) }).eq("id", id);
    if (!on && v.vaqt) await tvToxtat(); // yuklanayotganda o'chirilgan bo'lsa, vaqtida chiqib ketmasin
    const chiqmadi = [...qolgan, ...tvNoaniq(v)];
    if (chiqmadi.length) await tvXabar(v, chiqmadi, xato);
    return;
  }
  // Instagram yuklangan bo'lsa u vaqtida chiqaveradi, qolgan tarmoqlar keyin qayta uriniladi
  await db.from(TV).update({ holat: "qayta", vaqt: v.vaqt || iso(Date.now()) }).eq("id", id);
  if (!on && v.vaqt) await tvToxtat();
  if (!on) await tvXabar(v, qolgan, xato, true); // jadval yoqiq bo'lsa, 20 daqiqadan keyin o'zi indamay qayta urinadi
}

// ----- Vaqtida chiqarish: ?ping dan, har 5 daqiqada (Mac o'chiq bo'lsa ham) -----
async function tvChiqar() {
  const now = Date.now();
  // 4,5 daqiqa oldinroq qaraladi: 23:59 dagi post keyingi kunga o'tib ketmasin (qolgan vaqtlar 5 ga karrali, aynan vaqtida chiqadi)
  const { data } = await db.from(TV).select("*").in("holat", ["tayyor", "qayta"]).lte("vaqt", iso(now + 270000)).order("vaqt").limit(10);
  for (const v of data || []) {
    const kod = v.joylangan?.ig?.kod;
    if (!kod) continue;
    try {
      const a = await accInfo(accOfPlat(v.hisob));
      if (!a?.ig) throw new Error("Instagram ulanmagan");
      const st = await graph("GET", `/${kod}`, { fields: "status_code,status", access_token: a.tok });
      if (st.status_code === "IN_PROGRESS") continue; // keyingi safar
      if (st.status_code !== "FINISHED") throw Object.assign(new Error("Instagram videoni qabul qilmadi: " + (st.status || st.status_code)), { rad: true });
      // Avval belgilaymiz: ping ikki marta kelsa ham bitta post chiqadi
      const { data: oldi } = await db.from(TV).update({ joylangan: { ...v.joylangan, ig: { boshlandi: true } } }).eq("id", v.id).eq("joylangan->ig->>kod", kod).select("id");
      if (!oldi?.length) continue;
      const pub = await graph("POST", `/${a.ig}/media_publish`, { creation_id: kod, access_token: a.tok });
      let url = "";
      try { url = (await graph("GET", `/${pub.id}`, { fields: "permalink", access_token: a.tok })).permalink || ""; } catch (_) { /* probniy havolasi bo'lmasligi mumkin */ }
      await tvBelgi(v.id, "ig", { ok: true, url, media_id: pub.id });
      await db.storage.from(BUCKET).remove([tvMuqovaYoli(v.id)]).catch(() => {});
    } catch (e) {
      const xato = String((e as Error)?.message || e).slice(0, 300);
      if (!(e as any).rad) { // tarmoq xatosi yoki chiqarishda xato
        const h = await tvOl(v.id);
        if (h.joylangan?.ig?.kod && now - Date.parse(v.vaqt) < 3600000) continue; // hali chiqarilmagan: yana urinamiz
      }
      await tvBelgi(v.id, "ig", (e as any).rad ? { xato } : { boshlandi: true, xato });
      if ((e as any).rad && v.urinish < 3) await db.from(TV).update({ holat: "qayta" }).eq("id", v.id);
    }
    const h = await tvOl(v.id);
    if (h.holat === "tayyor") await db.from(TV).update({ holat: "tugadi" }).eq("id", v.id);
    if (h.joylangan?.ig?.xato && (h.holat === "tugadi" || h.joylangan.ig.boshlandi)) await tvXabar(h, ["ig"]); // yana urinadigan bo'lsa jim
  }
  // Mac uzoq o'chiq tursa zaxira tugaydi: kuniga bir marta eslatamiz
  const korindi = Number(await getSet("tv_mac_korindi") || 0);
  if (korindi && now - korindi > 26 * 3600000 && (await getSet("tv_yoqilgan")) === "1" && now - Number(await getSet("tv_mac_eslatma") || 0) > 86400000) {
    await setSet("tv_mac_eslatma", String(now));
    await tvXato("💻 Mac bir kundan beri yoqilmadi. Tayyor videolar chiqishi uchun uni yoqib, internetga ulab qo'ying.");
  }
  // Facebook o'z vaqtida o'zi chiqaradi, bu yerda faqat tekshiramiz
  const { data: fb } = await db.from(TV).select("*").eq("hisob", "dacha_lux").in("holat", ["tugadi", "qayta"]).lte("vaqt", iso(now - 5 * 60000)).gte("vaqt", iso(now - 6 * 3600000)).limit(10);
  for (const v of fb || []) {
    const kod = v.joylangan?.frl?.kod;
    if (!kod) continue;
    try {
      const h = await frlHolat(kod, TV_FB);
      if (h.done) await tvBelgi(v.id, "frl", { ok: true, url: h.url });
    } catch (e) {
      await tvBelgi(v.id, "frl", { boshlandi: true, xato: String((e as Error)?.message).slice(0, 300) });
      await tvXabar(await tvOl(v.id), ["frl"]);
    }
  }
}

// ----- Namuna: Mac yengil nusxani yuboradi, bot uni to'g'ri Telegram'ga uzatadi (saqlanmaydi) -----
async function tvNamuna(id: number, video: Blob) {
  const v = await tvOl(id), matn = tvMatn(v);
  await db.from(TV).update({ holat: "namuna" }).eq("id", id);
  for (const adm of ADMIN_IDS) {
    const f = new FormData();
    f.set("chat_id", adm);
    f.set("supports_streaming", "true");
    f.set("caption", `👀 Namuna (hali hech qayerga chiqmadi)\nFayl: ${v.fayl}\nChiqadi: ${tvQayerga(v)}\n\n${matn}`);
    f.set("reply_markup", JSON.stringify({ inline_keyboard: [[{ text: "✅ Joylash", callback_data: "tv:ok:" + id }, { text: "❌ Kerak emas", callback_data: "tv:yoq:" + id }]] }));
    f.set("video", video, "namuna.mp4");
    const r = await (await fetch(API + "/sendVideo", { method: "POST", body: f })).json().catch(() => null);
    if (!r?.ok) await tg("sendMessage", { chat_id: adm, text: `⚠️ Namuna yuborilmadi (${v.fayl}): ${r?.description || "xato"}` });
  }
}

// ----- YouTube kaliti: GitHub'da turadi. Kerak bo'lganda yt-kalit.yml bir soatlik kalit yasab beradi, Mac shuni oladi -----
async function tvYtKalit(): Promise<string | null> {
  const s = JSON.parse(await getSet("tv_yt_kalit") || "{}");
  if (s.tok && s.tugaydi > Date.now() + 10 * 60000) return s.tok;
  const gh = Deno.env.get("GH_DISPATCH_TOKEN");
  if (gh && Date.now() - Number(await getSet("tv_chaqiruv") || 0) > 4 * 60000) {
    await setSet("tv_chaqiruv", String(Date.now()));
    const r = await fetch(`https://api.github.com/repos/${GH_REPO}/actions/workflows/${TV_WF}/dispatches`,
      { method: "POST", headers: ghHeaders(gh), body: JSON.stringify({ ref: "main" }) });
    if (!r.ok) console.error("yt kalit", r.status, (await r.text()).slice(0, 200));
  }
  return null;
}

// ----- Boshqaruv: /video -----
async function tvPanel(chat: number, msg?: number) {
  const on = (await getSet("tv_yoqilgan")) === "1";
  const bugun = haftaKuni(tashKun(Date.now())), soat = (h: string) => TV_VAQT[h][bugun].replace(/ /g, ", ");
  const korindi = Number(await getSet("tv_mac_korindi") || 0);
  const { data } = await db.from(TV).select("holat,hisob");
  const son = (h: string[], hisob?: string) => (data || []).filter((x: any) => h.includes(x.holat) && (!hisob || x.hisob === hisob)).length;
  const L: string[] = [];
  for (const h of TV_HISOB) {
    let ob = "";
    try {
      const a = await accInfo(accOfPlat(h));
      if (a?.ig) ob = `, ${(await graph("GET", `/${a.ig}`, { fields: "followers_count", access_token: a.tok })).followers_count} obunachi`;
    } catch (_) { /* ko'rsatish shart emas */ }
    L.push(`📸 ${h}${ob}\n   ${h === "dacha_lux" ? "oddiy Reels + Facebook" : "faqat probniy"}\n   🕐 bugun ${soat(h)} · yuklangan, vaqtini kutyapti ${son(["tayyor"], h)} · chiqqan ${son(["tugadi"], h)}`);
  }
  const body = {
    chat_id: chat,
    text: `🎬 Tayyor videolar: ${on ? "▶️ YOQILGAN" : "⏸ O'CHIQ"}\n\n${L.join("\n\n")}\n\n▶️ YouTube: bugun ${soat("yt")}\n🎵 TikTok: ${await tvTiktok() ? "bugun " + soat("tt") : "vaqtincha o'chiq"}\n\n💻 Mac: ${(await getSet("tv_mac")) ? `ulangan${korindi ? ", oxirgi marta " + tashVaqt(korindi) : ""}` : "ulanmagan"}\n✏️ Nomi tushunarsiz: ${son(["nomsiz"])}`,
    reply_markup: { inline_keyboard: [
      [{ text: on ? "⏸ O'chirish" : "▶️ Yoqish", callback_data: on ? "tv:off" : "tv:on" }, { text: "👀 Namuna ko'rish", callback_data: "tv:namuna" }],
    ] },
  };
  if (msg) await tg("editMessageText", { ...body, message_id: msg });
  else await tg("sendMessage", body);
}
// O'chirilganda: yuklab qo'yilgan, hali chiqmagan postlar to'xtaydi; yoqilganda shu videolar birinchi navbatda qayta yuklanadi
async function tvToxtat() {
  await setSet("tv_tayyor_xabar", null); // yoqilganda videolar qayta yuklanadi, xabar ham yangidan
  const { data } = await db.from(TV).select("*").in("holat", ["tayyor", "qayta"]).gt("vaqt", iso(Date.now()));
  for (const v of data || []) {
    const j = { ...(v.joylangan || {}) };
    if (j.ig?.kod) delete j.ig; // Instagram'da yuklangani 24 soatda o'zi o'chadi
    if (j.frl?.kod) {
      const a = await tvFb().catch(() => null);
      const ok = a && await graph("DELETE", `/${j.frl.kod}`, { access_token: a.tok }).then(() => true).catch(() => false);
      if (ok) delete j.frl;
    }
    await db.from(TV).update({ holat: "qayta", vaqt: null, urinish: 0, joylangan: j }).eq("id", v.id);
  }
}
async function tvTugma(cq: any) {
  const [, amal, q] = String(cq.data).split(":");
  const chat = cq.message?.chat.id ?? cq.from.id, msg = cq.message?.message_id;
  const javob = (text = "", show_alert = false) => tg("answerCallbackQuery", { callback_query_id: cq.id, text, show_alert });
  const tugmasiz = () => tg("editMessageReplyMarkup", { chat_id: chat, message_id: msg, reply_markup: { inline_keyboard: [] } });
  if (amal === "mac" && /^[\w-]{43}$/.test(q || "")) {
    await setSet("tv_mac", q);
    await javob("Mac ulandi ✅");
    return tg("editMessageText", { chat_id: chat, message_id: msg, text: "💻 Mac ulandi ✅ Boshqarish: /video" });
  }
  if (amal === "ok" || amal === "yoq") {
    const v = await tvOl(Number(q)).catch(() => null);
    if (!v || !["namuna", "qayta"].includes(v.holat)) { await tugmasiz(); return javob("Bu video allaqachon hal qilingan"); }
    await tugmasiz();
    if (amal === "yoq") {
      await db.from(TV).update({ holat: "otkazildi" }).eq("id", v.id);
      return javob("O'tkazib yuborildi");
    }
    await setSet("tv_hozir", JSON.stringify({ id: v.id, rejim: "post" }));
    return javob("Mac yoqiq bo'lsa, 10-20 daqiqada chiqadi. Natijasi: Admin panel, 🎬 Video", true);
  }
  if (amal === "ochir") { // "Tasdiqlash": xato hal bo'ldi, xabar o'chadi (Telegram 48 soatdan eskisini o'chirtirmaydi)
    await javob();
    const r = await tg("deleteMessage", { chat_id: chat, message_id: msg }).catch(() => null);
    return r?.ok ? r : tg("editMessageText", { chat_id: chat, message_id: msg, text: "✅ Tasdiqlandi" });
  }
  if (amal === "namuna") {
    if (!(await getSet("tv_mac"))) return javob("Mac hali ulanmagan", true);
    await setSet("tv_hozir", JSON.stringify({ rejim: "namuna" }));
    return javob("Mac yoqiq bo'lsa, namuna 5-15 daqiqada shu yerga keladi", true);
  }
  if (amal === "on") {
    await setSet("tv_boshlandi", String(Date.now())); // o'tib ketgan vaqt darrov chiqib ketmasin
    await setSet("tv_yoqilgan", "1");
  }
  if (amal === "off") {
    await setSet("tv_yoqilgan", null);
    await tvToxtat();
    await javob("To'xtatildi. YouTube'ga oldindan yuklangan video bo'lsa, u o'z vaqtida ochiladi (YouTube Studio'da o'chirish mumkin).", true);
  } else await javob("Saqlandi ✅");
  return tvPanel(chat, msg);
}

// ----- MacBook'ni telefondan boshqarish: /mac (Mac'dagi "Uyg'oq" dasturi, mac/uygoq/) -----
// Uyg'oq har 30 soniyada holatini yuboradi (?machol) va navbatdagi buyruqni oladi. Bir vaqtda bitta buyruq bo'ladi.
// Buyruq 10 daqiqada eskiradi: uxlab yoki o'chib qolgan Mac keyin yonganda eski buyruqni bajarmasin.
const MC_ESKI = 10 * 60000, MC_ALOQA = 2 * 60000;
const MC_AMAL: Record<string, string> = {
  cheksiz: "uyg'oq tur, cheksiz", video: "videolar tayyor bo'lguncha", soat1: "uyg'oq tur, 1 soat", soat3: "uyg'oq tur, 3 soat",
  odatiy: "odatdagi rejim", uxlat: "uxlatish", ochir: "butunlay o'chirish",
};
const mcOl = async (k: string) => JSON.parse(await getSet(k) || "null");
// Yaqin 23 soatlik videolar yuklab bo'linganmi. Faqat o'qiydi, tvIsh beradigan ishlar bilan bir xil shart
async function mcVideoTayyor(now: number): Promise<boolean> {
  if ((await getSet("tv_yoqilgan")) !== "1") return true;
  const { data } = await db.from(TV).select("holat,izi,vaqt").in("holat", ["ishlanmoqda", "qayta"]);
  const bor = new Set((await tvPapka()).map((f) => f.izi));
  if ((data || []).some((x: any) => x.holat === "ishlanmoqda" || (x.vaqt && bor.has(x.izi)))) return false;
  return !(await tvBoshSlot(now));
}
async function mcPanel(chat: number, msg?: number, izoh = "", tasdiq = "") {
  const now = Date.now(), h = await mcOl("mac_holat"), b = await mcOl("mac_buyruq");
  const aloqa = h && now - h.at < MC_ALOQA;
  const rejim = !h ? "" : h.himoya ? (h.himoya === "issiq" ? "⏸ qizib ketgan, sovisa davom etadi" : "⏸ batareya kam, zaryad ulansa davom etadi")
    : h.rejim === "cheksiz" ? "🟢 uyg'oq, cheksiz" : h.rejim === "video" ? "🟢 uyg'oq, videolar tayyor bo'lguncha"
    : h.rejim === "gacha" ? `🟢 uyg'oq, soat ${tashVaqt(h.gacha).slice(11)} gacha` : "🌙 odatdagi rejim (o'zi uxlaydi)";
  const L = ["💻 <b>MacBook</b>"];
  if (!h) L.push("Hali ulanmagan. Mac'da \"Uyg'oq\" dasturi ochiq bo'lsin.");
  else {
    if (!aloqa) L.push("⚪️ Hozir aloqa yo'q: uxlagan, o'chiq yoki internetsiz. Oxirgi holati:");
    L.push(rejim, `🔋 ${h.foiz}%, ${h.tokda ? "zaryadga ulangan" : "batareyada"} · qopqoq ${h.qopqoq ? "yopiq" : "ochiq"}`, `🕐 Oxirgi aloqa: ${tashVaqt(h.at)}`);
  }
  if (b && now - b.at < MC_ESKI) L.push("", `⏳ Buyruq: ${MC_AMAL[b.amal]}. ${b.band ? "Video yuklanyapti, tugagach bajariladi." : "1 daqiqagacha bajariladi."}`);
  if (izoh) L.push("", izoh);
  const t = (text: string, d: string) => ({ text, callback_data: "mc:" + d });
  const yangila = [t("🔄 Yangilash", "panel")];
  const inline_keyboard = tasdiq ? [[t("✅ Ha", tasdiq + ":ha"), t("Bekor qilish", "panel")]] : !aloqa ? [yangila] : [
    [t("🟢 Uyg'oq tur: cheksiz", "cheksiz")], [t("🎬 Videolar tayyor bo'lguncha", "video")], [t("1 soat", "soat1"), t("3 soat", "soat3")],
    [t("🌙 Odatdagi rejim", "odatiy")], [t("😴 Uxlatish", "uxlat"), t("⏻ Butunlay o'chirish", "ochir")], yangila];
  const body = { chat_id: chat, parse_mode: "HTML", text: L.join("\n"), reply_markup: { inline_keyboard } };
  return msg ? tg("editMessageText", { ...body, message_id: msg }) : tg("sendMessage", body);
}
async function mcTugma(cq: any) {
  const [, amal, ha] = String(cq.data).split(":");
  const chat = cq.message?.chat.id ?? cq.from.id, msg = cq.message?.message_id;
  await tg("answerCallbackQuery", { callback_query_id: cq.id });
  if (!MC_AMAL[amal]) return mcPanel(chat, msg);
  const h = await mcOl("mac_holat");
  if (!h || Date.now() - h.at > MC_ALOQA) return mcPanel(chat, msg);
  if (amal === "uxlat" && !ha) return mcPanel(chat, msg, "😴 <b>Mac uxlasinmi?</b>\nUxlagach telefondan uyg'otib bo'lmaydi.", amal);
  if (amal === "ochir" && !ha) return mcPanel(chat, msg, "⏻ <b>Mac butunlay o'chsinmi?</b>\nSaqlanmagan ishlar yo'qoladi, telefondan qayta yoqib bo'lmaydi.", amal);
  await setSet("mac_buyruq", JSON.stringify({ id: crypto.randomUUID(), amal, at: Date.now(), chat, msg }));
  return mcPanel(chat, msg);
}
async function mcSorov(req: Request): Promise<Response> {
  if (req.method !== "POST" || !(await tvMacOk(req))) return new Response("forbidden", { status: 403 });
  const q = await req.json().catch(() => ({})), now = Date.now();
  const h = {
    at: now, rejim: ["cheksiz", "video", "gacha"].includes(q.rejim) ? q.rejim : "ochiq", gacha: Number(q.gacha) || 0, foiz: Number(q.foiz) || 0,
    tokda: q.tokda === true, qopqoq: q.qopqoq === true, himoya: ["issiq", "batareya"].includes(q.himoya) ? q.himoya : "",
  };
  await setSet("mac_holat", JSON.stringify(h));
  const videoTayyor = q.rejim === "video" ? await mcVideoTayyor(now) : false;
  const b = await mcOl("mac_buyruq");
  if (!b) return Response.json({ videoTayyor });
  if (b.id === q.bajarildi) {
    await setSet("mac_buyruq", null);
    // Mac bu uchtasini javobi yetib borgach bajaradi: panel eski rejimni ko'rsatib qolmasin
    if (["odatiy", "uxlat", "ochir"].includes(b.amal)) await setSet("mac_holat", JSON.stringify({ ...h, rejim: "ochiq", himoya: "" }));
    const izoh = b.amal === "uxlat" ? "😴 Mac uxlayapti." : b.amal === "ochir" ? "⏻ Mac o'chyapti." : "✅ Bajarildi.";
    if (b.msg) await mcPanel(b.chat, b.msg, izoh).catch(() => {});
    return Response.json({ videoTayyor });
  }
  if (now - b.at > MC_ESKI) {
    await setSet("mac_buyruq", null);
    return Response.json({ videoTayyor });
  }
  if (b.amal === "uxlat" || b.amal === "ochir") { // yuklash o'rtasida uzilmasin
    const { data } = await db.from(TV).select("id").eq("holat", "ishlanmoqda").limit(1);
    if (q.band === true || data?.length) {
      await setSet("mac_buyruq", JSON.stringify({ ...b, at: now, band: true }));
      if (!b.band && b.msg) await mcPanel(b.chat, b.msg).catch(() => {});
      return Response.json({ videoTayyor });
    }
  }
  return Response.json({ videoTayyor, buyruq: { id: b.id, amal: b.amal } });
}

// ----- Mac dasturi bilan aloqa -----
// Kalit Mac'ning o'zida yasaladi va u yerdan chiqmaydi (faqat shu so'rovlarda); bazada uning sha256 izi turadi.
async function tvMacOk(req: Request): Promise<boolean> {
  const k = req.headers.get("x-mac-key") || "", iz = await getSet("tv_mac");
  if (k.length < 32 || !iz) return false;
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(k)));
  return btoa(String.fromCharCode(...h)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") === iz;
}
async function tvSorov(req: Request, url: URL): Promise<Response> {
  const p = url.searchParams;
  if (req.method !== "POST") return new Response("forbidden", { status: 403 });
  if (p.has("tvytkalit")) { // GitHub (OIDC): bir soatlik YouTube kaliti
    if (!(await ytKeyOk(req))) return new Response("forbidden", { status: 403 });
    const b = await req.json().catch(() => ({}));
    if (b.tok) await setSet("tv_yt_kalit", JSON.stringify({ tok: String(b.tok), tugaydi: Date.now() + 55 * 60000 }));
    return Response.json({ ok: true });
  }
  if (!(await tvMacOk(req))) return new Response("forbidden", { status: 403 });
  try {
    if (p.has("tvnamuna")) {
      const f = await req.formData(), video = f.get("video");
      if (!(video instanceof Blob)) throw new Error("video yo'q");
      await tvNamuna(Number(f.get("id")), video);
      return Response.json({ ok: true });
    }
    const b = await req.json().catch(() => ({}));
    const id = Number(b.id), net = String(b.net || "");
    if (p.has("tvish")) {
      const l = (Array.isArray(b.fayllar) ? b.fayllar : []).slice(0, 2000)
        .map((x: any) => ({ fayl: String(x.fayl || "").normalize("NFC").slice(0, 200), izi: String(x.izi || "") }))
        .filter((x: any) => x.fayl && /^[0-9a-f]{64}$/.test(x.izi));
      return Response.json({ v: await tvIsh(l) });
    }
    if (p.has("tvmuqova")) {
      if ((await tvOl(id)).holat !== "ishlanmoqda") throw new Error("bu video hozir yuklanmayapti");
      const rasm = Uint8Array.from(atob(String(b.rasm || "").slice(0, 4_000_000)), (c) => c.charCodeAt(0));
      if (rasm[0] !== 0xff || rasm[1] !== 0xd8) throw new Error("muqova JPEG emas");
      const { error } = await db.storage.from(BUCKET).upload(tvMuqovaYoli(id), rasm, { contentType: "image/jpeg", upsert: true });
      if (error) throw new Error("muqova saqlanmadi: " + error.message);
      return Response.json({ ok: true });
    }
    if (p.has("tvyt")) return Response.json({ tok: await tvYtKalit() });
    if (p.has("tvpost")) return Response.json(await tvPost(id, net, Number(b.davom) || 0, Number(b.eni) || 9, Number(b.boyi) || 16, String(b.havola || ""), Number(b.muqova) || 0, b.rasm === true));
    if (p.has("tvholat")) return Response.json(await tvHolat(id, String(b.kod || "")));
    if (p.has("tvbelgi") && TV_NETS[net]) await tvBelgi(id, net, b.boshlandi ? { boshlandi: true } : { xato: String(b.xato || "xato").slice(0, 300) });
    if (p.has("tvyuklandi") && TV_NETS[net]) await tvYuklandi(id, net, b);
    if (p.has("tvtugat")) await tvTugat(id, String(b.xato || "").slice(0, 300));
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ xato: String((err as Error)?.message || err).slice(0, 300) });
  }
}

async function ttDone(id: number, e: any, b: any) {
  if (b.publish_id) {
    const url = b.post_id ? "https://www.tiktok.com/@" + String(b.username || "dachalux").replace(/[^\w.]/g, "") + "/video/" + String(b.post_id).replace(/\D/g, "") : null;
    await updJoy(id, (j) => { j.tt = { publish_id: String(b.publish_id), url }; j.tarix.tt = new Date().toISOString(); delete j.tt_qayta; delete j.tt_xato; });
    await notifyAdmins(b.qoralama
      ? `🎵 <b>Dacha #${id}${e.nomi ? " " + esc(e.nomi) : ""}</b>\nTikTok ilovangizga qoralama keldi. TikTok'ni oching (🔔 bildirishnoma yoki Profil → Qoralamalar), matnni qo'yib "Joylash"ni bosing.\n\nMatn:\n${esc(String(b.matn || "").slice(0, 1500))}`
      : `🎵 <b>Dacha #${id}${e.nomi ? " " + esc(e.nomi) : ""}</b>\nTikTok'ga yuklandi${url ? ": " + url : ""}` +
        (b.private ? "\n(Video faqat sizga ko'rinadi)" : "")).catch(() => {});
  } else {
    let n = 0;
    await updJoy(id, (j) => { j.tt_xato = n = (j.tt_xato || 0) + 1; j.oxirgi_xato = ("TikTok: " + String(b.xato || "xato")).slice(0, 300); });
    if (n >= 3) await notifyAdmins(`⚠️ Dacha #${id}: TikTok'ga yuklab bo'lmadi (3 marta)\n${esc(String(b.xato || "").slice(0, 300))}`).catch(() => {});
  }
}

// ---------- TikTok kirish (OAuth) ----------
// Admin botga /tiktok yozadi → 1 soatlik havola. TikTok ruxsatdan keyin tiktok.html (GitHub Pages) ga qaytaradi,
// u esa kod bilan ?ttcallback ga yuboradi. Kalit (refresh token) bot_sozlamalar "tiktok" da, faqat bot o'qiydi.
// GitHub Actions videoni yuklashdan oldin ?tttoken dan qisqa muddatli kirish kalitini oladi (OIDC bilan).
const TT_KEY = Deno.env.get("TIKTOK_CLIENT_KEY") ?? "";
const TT_SECRET = Deno.env.get("TIKTOK_CLIENT_SECRET") ?? "";
const TT_REDIRECT = MINI_URL.replace(/\/?$/, "/") + "tiktok.html";
async function ttState(ts: number) {
  return ts + "." + hex(await hmac(enc.encode("tiktok:" + TOKEN), String(ts))).slice(0, 32);
}
async function ttAuthUrl() {
  const q = new URLSearchParams({ client_key: TT_KEY, scope: "user.info.basic,video.publish,video.upload", response_type: "code",
    redirect_uri: TT_REDIRECT, state: await ttState(Math.floor(Date.now() / 1000)) });
  return "https://www.tiktok.com/v2/auth/authorize/?" + q;
}
async function ttTokenReq(params: Record<string, string>) {
  const r = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: TT_KEY, client_secret: TT_SECRET, ...params }),
  });
  const d = await r.json().catch(() => ({}));
  if (!d.access_token) throw new Error("TikTok: " + (d.error_description || d.error || r.status));
  const saqla = { refresh_token: d.refresh_token, open_id: d.open_id, access_token: d.access_token,
    tugaydi: Date.now() + (Number(d.expires_in || 0) - 600) * 1000 };
  await setSet("tiktok", JSON.stringify(saqla));
  return saqla;
}
async function ttCallback(code: string, state: string): Promise<string> {
  const [ts] = state.split(".");
  if (!code || !ts || Date.now() / 1000 - Number(ts) > 3600 || state !== await ttState(Number(ts))) return "Havola eskirgan. Botga /tiktok deb qayta yozing.";
  try {
    await ttTokenReq({ code, grant_type: "authorization_code", redirect_uri: TT_REDIRECT });
    await notifyAdmins("🎵 TikTok akkaunti ulandi. Endi \"TikTok\" belgilangan dachalar videosi TikTok'ga ham chiqadi.").catch(() => {});
    return "✅ TikTok ulandi. Bu oynani yopishingiz mumkin.";
  } catch (e) {
    return "Xato: " + String(e).slice(0, 200);
  }
}
async function ttAccess(): Promise<string | null> {
  const raw = await getSet("tiktok");
  if (!raw) return null;
  const t = JSON.parse(raw);
  if (t.access_token && Date.now() < t.tugaydi) return t.access_token;
  return (await ttTokenReq({ grant_type: "refresh_token", refresh_token: t.refresh_token })).access_token;
}

async function cronKey(): Promise<string | null> {
  const { data } = await db.from("bot_sozlamalar").select("qiymat").eq("kalit", "cron_key").maybeSingle();
  return data?.qiymat || null;
}

// ---------- Narxlar Google Sheets jadvalidan ----------
// Jadval ustunlari: № | Nomi | Hudud | Ish kuni narxi | Dam olish kuni narxi | Qaysi sanagacha
// Narx katakchasi: 2 000 000 yoki "kelishuv" (dam olish kuni) yoki "so'rov"/bo'sh. Nomi va Hudud faqat ko'rish uchun.
// Barcha avtopostlar uchun bitta tugma (IG, FB, FB Reels, IG Reels, YouTube, TikTok, Threads).
// bot_sozlamalar "avtopost_yoqilgan" = "1" bo'lsa ishlaydi; yo'q bo'lsa — to'xtatilgan (2026-12-16 dan vaqtincha).
// Admin botga /avto_yoq yoki /avto_toxtat yozadi, /avto — holatni ko'rsatadi.
const avtoToxta = async () => (await getSet("avtopost_yoqilgan")) !== "1";
async function getSet(k: string): Promise<string | null> {
  const { data } = await db.from("bot_sozlamalar").select("qiymat").eq("kalit", k).maybeSingle();
  return data?.qiymat ?? null;
}
async function setSet(k: string, v: string | null) {
  if (v == null) await db.from("bot_sozlamalar").delete().eq("kalit", k);
  else await db.from("bot_sozlamalar").upsert({ kalit: k, qiymat: v });
}
function csvUrl(u: string): string | null {
  if (!/^https:\/\/docs\.google\.com\/spreadsheets\//.test(u)) return null;
  if (/\/d\/e\//.test(u)) { // "Internetda chop etish" havolasi
    const x = new URL(u); x.pathname = x.pathname.replace(/\/pub(html)?$/, "/pub"); x.searchParams.set("output", "csv"); return x.toString();
  }
  const m = u.match(/\/d\/([\w-]+)/); if (!m) return null;
  const gid = u.match(/[#&?]gid=(\d+)/)?.[1] ?? "0";
  return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${gid}`;
}
function parseCsv(t: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const low = (v: string) => v.toLowerCase().replace(/[`'ʻʼ’‘]/g, "").trim();
const sheetPrice = (v: string) => { const d = v.trim().replace(/[.,]\d{1,2}$/, "").replace(/\D/g, ""); const n = Number(d); return d && n > 0 ? n : null; };
function sheetDate(v: string): string | null {
  const s = v.trim(); if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  let y: number, mo: number, d: number;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/))) {
    const a = +m[1], b = +m[2]; y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    // "." — kun.oy.yil; "/" — Google AQSh ko'rinishi oy/kun/yil (agar 12 dan katta bo'lsa — kun/oy)
    if (s.includes("/") && a <= 12) { mo = a; d = b; } else { d = a; mo = b; }
  } else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
let sheetBusy: Promise<any> | null = null;
let sheetLast = 0;
async function syncSheet(force = false): Promise<{ error?: string; saved?: number; rows?: number }> {
  if (!force && Date.now() - sheetLast < 60_000) return {};
  if (sheetBusy) return sheetBusy;
  sheetLast = Date.now();
  sheetBusy = (async () => {
    const url = await getSet("narx_sheet_url");
    if (!url) return {};
    const src = csvUrl(url);
    if (!src) return { error: "Havola noto'g'ri" };
    try {
      const r = await fetch(src + "&_=" + Date.now(), { redirect: "follow" });
      const text = await r.text();
      if (!r.ok || /^\s*<(!doctype|html)/i.test(text)) throw new Error("Jadval ochilmadi. Jadvalda: Kirish huquqi → \"Havolasi bor hamma\" (ko'rish) qiling");
      const rows = parseCsv(text);
      const head = (rows[0] || []).map(low);
      const col = (re: RegExp, def: number) => { const i = head.findIndex((h) => re.test(h)); return i >= 0 ? i : def; };
      const cId = col(/^(№|#|n$|no$|id$|raqam|kod)/, 0), cA = col(/ish kuni/, 3), cB = col(/dam olish/, 4), cD = col(/sana|muddat/, 5);
      const snap: Record<string, string> = JSON.parse((await getSet("narx_sheet_snap")) || "{}");
      const next: Record<string, string> = {};
      let saved = 0, count = 0;
      for (const row of rows.slice(1)) {
        const id = Number(String(row[cId] ?? "").replace(/\D/g, ""));
        if (!id) continue;
        count++;
        const av = String(row[cA] ?? ""), bv = String(row[cB] ?? "");
        const kel = /kelish|договор/.test(low(bv));
        const a = sheetPrice(av), b = kel ? null : sheetPrice(bv);
        const sorov = a == null && b == null && !kel;
        const upd = { narx_ish_kuni: a, narx_dam_olish: b, dam_kelishuv: kel, narx_muddati: sorov ? null : sheetDate(String(row[cD] ?? "")) };
        const key = JSON.stringify(upd);
        next[id] = key;
        if (snap[id] === key) continue; // jadvalda o'zgarmagan qator — formadagi tahrirni bosib ketmaymiz
        const { error } = await db.from(TABLE).update(upd).eq("id", id);
        if (!error) saved++;
      }
      if (saved) listCache = null; // narx o'zgardi — ro'yxat keshini yangilaymiz
      await setSet("narx_sheet_snap", JSON.stringify(next));
      await setSet("narx_sheet_vaqt", new Date().toISOString());
      await setSet("narx_sheet_xato", null);
      return { saved, rows: count };
    } catch (e) {
      const msg = (e as Error).message.slice(0, 300);
      await setSet("narx_sheet_xato", msg);
      return { error: msg };
    }
  })();
  try { return await sheetBusy; } finally { sheetBusy = null; }
}

// ---------- Mini App API ----------
const num = (v: unknown) => {
  if (v == null || v === "") return null;
  const n = Number(String(v).replace(/[^\d.]/g, ""));
  return isFinite(n) && n > 0 ? n : null;
};
const str = (v: unknown) => (v == null || String(v).trim() === "" ? null : String(v).trim().slice(0, 2000));
const arr = (v: unknown): string[] => {
  try {
    const a = JSON.parse(String(v ?? "[]"));
    return Array.isArray(a) ? a.map((x) => String(x).slice(0, 600)).slice(0, 40) : [];
  } catch (_) { return []; }
};

// Dollar kursi (O'zbekiston Markaziy banki, cbu.uz). Filtrda $ narxni so'mga aylantirish uchun.
// Xotirada 3 soat saqlanadi; cbu.uz javob bermasa — bazadagi oxirgi kurs ishlatiladi.
const KURS_TTL = 3 * 3600_000;
let kursMem: { rate: number; sana: string; at: number } | null = null;
async function usdKurs(): Promise<{ rate: number; sana: string } | null> {
  if (kursMem && Date.now() - kursMem.at < KURS_TTL) return kursMem;
  try {
    const r = await fetch("https://cbu.uz/uz/arkhiv-kursov-valyut/json/USD/", { signal: AbortSignal.timeout(4000) });
    const d = await r.json();
    const rate = Number(d?.[0]?.Rate);
    if (rate > 1000) {
      kursMem = { rate, sana: String(d[0].Date ?? ""), at: Date.now() };
      later(setSet("usd_kurs", JSON.stringify({ rate, sana: kursMem.sana })));
      return kursMem;
    }
  } catch (e) { console.error("kurs", e); }
  try {
    const v = JSON.parse((await getSet("usd_kurs")) ?? "null");
    if (v?.rate > 1000) { kursMem = { rate: Number(v.rate), sana: String(v.sana ?? ""), at: Date.now() - KURS_TTL + 600_000 }; return kursMem; }
  } catch (_) { /* */ }
  return kursMem;
}

// Ro'yxat keshi (xotirada, 15 soniya). Bir vaqtda kelgan so'rovlar bitta bazaga murojaatni kutadi.
const LIST_TTL = 15_000;
let listCache: { body: string; at: number } | null = null;
let listBusy: Promise<string> | null = null;
function listBody(fresh = false): Promise<string> {
  if (!fresh && listCache && Date.now() - listCache.at < LIST_TTL) return Promise.resolve(listCache.body);
  if (listBusy) return listBusy;
  listBusy = (async () => {
    try {
      const [{ data, error }, kurs] = await Promise.all([
        db.from(TABLE).select(PUBLIC_FIELDS).eq("holat", "faol").order("id", { ascending: false }).limit(500),
        usdKurs(),
      ]);
      if (error) throw new Error(error.message);
      const body = JSON.stringify({ items: data, kurs: kurs ? { usd: kurs.rate, sana: kurs.sana } : null });
      listCache = { body, at: Date.now() };
      return body;
    } finally { listBusy = null; }
  })();
  return listBusy;
}
const WRITES = ["status", "sheet_set", "sheet_sync", "create", "update", "delete", "kichik"];

async function api(req: Request, name: string) {
  if (name === "list") {
    // Jadvaldagi narxlar fonda yangilanadi (daqiqasiga ko'pi bilan 1 marta) — javobni kutdirmaydi
    later(syncSheet());
    try {
      return new Response(await listBody(), { headers: { ...CORS, "content-type": "application/json" } });
    } catch (e) {
      return json({ error: (e as Error).message }, 500);
    }
  }

  const ct = req.headers.get("content-type") ?? "";
  let body: any = {};
  let form: FormData | null = null;
  if (ct.includes("multipart/form-data")) {
    form = await req.formData();
    body.initData = form.get("initData");
  } else {
    body = await req.json().catch(() => ({}));
  }
  const user = await verifyInit(String(body.initData ?? ""));
  if (!user) return json({ error: "auth" }, 401);
  const admin = isAdmin(user.id);
  if (WRITES.includes(name)) listCache = null; // admin o'zgartirdi — keyingi ro'yxat yangidan o'qiladi

  if (name === "me") return json({ admin, first_name: user.first_name ?? "" });

  if (name === "interest") {
    if (body.quiet) return json({ ok: true }); // qo'ng'iroq tugmasi: xabar yubormaymiz
    const id = Number(body.id);
    const { data: e } = await db.from(TABLE).select("id,nomi,hudud,manzil,narx_ish_kuni,narx_dam_olish,dam_kelishuv,valyuta,telefon,egasi_tel").eq("id", id).maybeSingle();
    if (!e) return json({ error: "notfound" }, 404);
    const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ");
    await db.from("qiziqishlar").insert({ dacha_id: id, mijoz_tg_id: user.id, mijoz_ism: fullName });
    await notifyAdmins(
      (body.quiet ? `📞 <b>Mijoz raqamni bosdi (qo'ng'iroq qilmoqchi)</b>` : `🔔 <b>Yangi mijoz qiziqdi!</b>`) + `\n\n🏡 Dacha #${e.id}: ${esc(e.nomi || "")}${e.hudud ? ", " + esc(e.hudud) : ""}${e.manzil ? ", " + esc(e.manzil) : ""}\n` +
        `💰 ${esc(narxLines(e).join(" · "))}\n` + (e.egasi_tel ? `🔒 Egasi: ${esc(ph(e.egasi_tel))}\n` : "") +
        `\n👤 <a href="tg://user?id=${user.id}">${esc(fullName)}</a>${user.username ? " @" + esc(user.username) : ""}`,
    );
    if (!body.quiet) {
      const l: Lang = (await getLang(user.id)) ?? (body.lang === "ru" ? "ru" : "uz");
      const r = await tg("sendMessage", { chat_id: user.id, text: TXT[l].interest(e.id), reply_markup: contactKeyboard(l) });
      if (r?.ok) await remember(user.id, [r.result.message_id]);
    }
    return json({ ok: true });
  }

  if (name === "share") {
    // E'lonni do'stga POST ko'rinishida ulashish (rasm + izoh + tugma) — Telegram shareMessage
    const l: Lang = (await getLang(user.id)) ?? (body.lang === "ru" ? "ru" : "uz");
    const id = Number(body.id);
    const { data: e } = await db.from(TABLE).select("*").eq("id", id).eq("holat", "faol").maybeSingle();
    if (!e) return json({ error: "notfound" }, 404);
    const photo = (e.rasmlar || [])[0];
    const btn = { inline_keyboard: [[{ text: l === "ru" ? "🏡 Подробнее" : "🏡 Batafsil ko'rish", url: `https://t.me/${BOT_USERNAME}?startapp=e${e.id}` }]] };
    const caption = shareCaption(e, l);
    const fid = photo ? await photoFileId(photo).catch(() => null) : null;
    const sz = photo && !fid ? await imgSize(photo) : null;
    const result = fid
      ? { type: "photo", id: "e" + e.id + "_" + Date.now(), photo_file_id: fid, caption, parse_mode: "HTML", reply_markup: btn }
      : photo
      ? { type: "photo", id: "e" + e.id + "_" + Date.now(), photo_url: photo, thumbnail_url: photo, ...(sz ? { photo_width: sz.w, photo_height: sz.h } : {}), caption, parse_mode: "HTML", reply_markup: btn }
      : { type: "article", id: "e" + e.id + "_" + Date.now(), title: e.nomi || "Dacha", input_message_content: { message_text: caption, parse_mode: "HTML" }, reply_markup: btn };
    const r = await tg("savePreparedInlineMessage", { user_id: user.id, result, allow_user_chats: true, allow_bot_chats: true, allow_group_chats: true, allow_channel_chats: true });
    if (!r?.ok) return json({ error: r?.description || "share" }, 500);
    return json({ ok: true, id: r.result.id });
  }

  if (name === "call") {
    // Mini App ichida tel: ishlamaydi — raqamni chatga kontakt qilib yuboramiz
    const l: Lang = (await getLang(user.id)) ?? (body.lang === "ru" ? "ru" : "uz");
    let phone = String(body.phone ?? "");
    let label = "DachaLux";
    const id = Number(body.id);
    if (id) {
      const { data: e } = await db.from(TABLE).select("id,nomi,hudud,manzil,narx_ish_kuni,narx_dam_olish,dam_kelishuv,valyuta,telefon,egasi_tel").eq("id", id).maybeSingle();
      if (!e?.telefon) return json({ error: "notfound" }, 404);
      phone = e.telefon;
      label = "DachaLux #" + e.id;
      const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ");
      await db.from("qiziqishlar").insert({ dacha_id: id, mijoz_tg_id: user.id, mijoz_ism: fullName });
      await notifyAdmins(
        `📞 <b>Mijoz qo'ng'iroq tugmasini bosdi</b>\n\n🏡 Dacha #${e.id}: ${esc(e.nomi || "")}${e.hudud ? ", " + esc(e.hudud) : ""}${e.manzil ? ", " + esc(e.manzil) : ""}\n` +
          `💰 ${esc(narxLines(e).join(" · "))}\n` + (e.egasi_tel ? `🔒 Egasi: ${esc(ph(e.egasi_tel))}\n` : "") +
          `\n👤 <a href="tg://user?id=${user.id}">${esc(fullName)}</a>${user.username ? " @" + esc(user.username) : ""}`,
      );
    }
    phone = phone.replace(/[^\d+]/g, "");
    if (phone.length < 7) return json({ error: "phone" }, 400);
    const t = tracker();
    await t.send("sendMessage", {
      chat_id: user.id,
      text: l === "ru" ? "📞 Нажмите на контакт ниже и выберите «Позвонить»:" : "📞 Quyidagi kontaktni bosing va «Qo'ng'iroq qilish»ni tanlang:",
    });
    await t.send("sendContact", { chat_id: user.id, phone_number: phone, first_name: label });
    await remember(user.id, t.ids);
    return json({ ok: true });
  }

  if (!admin) return json({ error: "forbidden" }, 403);

  if (name === "admin_list") {
    const { data, error } = await db.from(TABLE).select("*").order("id", { ascending: false }).limit(500);
    if (error) return json({ error: error.message }, 500);
    return json({ items: data });
  }

  if (name === "jadval") return json(await jadvalKorish());
  if (name === "jadval_ozgar") {
    const xato = await jadvalOzgar(body);
    if (xato) return json({ error: xato }, 400);
    return json(await jadvalKorish());
  }

  if (name === "video") return json(await videoKorish());
  if (name === "video_royxat") return json({ items: await videoRoyxat(String(body.hisob), Number(body.ts)) });
  if (name === "video_ozgar") {
    const xato = await videoOzgar(body);
    if (xato) return json({ error: xato }, 400);
    return json(await videoKorish());
  }

  if (name === "status") {
    const holat = String(body.holat);
    if (!STATUSES.includes(holat)) return json({ error: "holat" }, 400);
    const { error } = await db.from(TABLE).update({ holat }).eq("id", Number(body.id));
    if (error) return json({ error: error.message }, 500);
    // Yashirildi — postlar tarmoqlardan olinadi; qayta faol bo'lsa avtomatik qayta chiqmaydi
    later(holat !== "faol" ? Promise.all([removeFrom(Number(body.id), ALL_ACCS), thRemove(Number(body.id))]) : postNow(Number(body.id)));
    return json({ ok: true });
  }

  if (name === "sheet_get") {
    // Narxlar jadvali: ulangan havola va jadvalga qo'yish uchun hozirgi narxlar
    const { data } = await db.from(TABLE).select("id,nomi,hudud,holat,narx_ish_kuni,narx_dam_olish,dam_kelishuv,narx_muddati").order("id", { ascending: true }).limit(500);
    return json({ url: await getSet("narx_sheet_url"), vaqt: await getSet("narx_sheet_vaqt"), xato: await getSet("narx_sheet_xato"), items: data || [] });
  }
  if (name === "sheet_set") {
    const raw = String(body.url ?? "").trim();
    if (raw && !csvUrl(raw)) return json({ error: "Bu Google Sheets havolasi emas" }, 400);
    await setSet("narx_sheet_url", raw || null);
    await setSet("narx_sheet_snap", null); // yangi jadval: birinchi o'qishda hamma qator qo'llanadi
    if (!raw) return json({ ok: true });
    const r = await syncSheet(true);
    return r.error ? json({ error: r.error }, 400) : json({ ok: true, ...r });
  }
  if (name === "sheet_sync") {
    const r = await syncSheet(true);
    return r.error ? json({ error: r.error }, 400) : json({ ok: true, ...r });
  }

  if ((name === "create" || name === "update") && form) {
    // Rasmlar tartibi: "r:<eski url>" yoki "n:<yangi fayl raqami>"
    const files = form.getAll("photos").filter((x) => x instanceof File) as File[];
    const order = arr(form.get("order"));
    const newUrls: string[] = [];
    for (const [i, file] of files.slice(0, 20).entries()) {
      // "-t" — Mini App tiniqlashtirgan rasm (tahrirda qayta tiniqlashib ketmasligi uchun belgi)
      const tq = /-t\.jpg$/i.test(file.name || "") ? "-t" : "";
      const path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}${tq}.jpg`;
      const { error } = await db.storage.from(BUCKET).upload(path, file, { contentType: file.type || "image/jpeg" });
      if (error) return json({ error: "Rasm yuklanmadi: " + error.message }, 500);
      newUrls.push(db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
      // Video uchun katta nusxa (asl rasm katta bo'lsagina Mini App yuboradi). Xato bo'lsa — video oddiy rasmdan yasaladi.
      const big = form.get(`katta_${i}`);
      if (big instanceof File && big.size) {
        const { error: ke } = await db.storage.from(BUCKET).upload(kattaOf(path), big, { contentType: "image/jpeg" });
        if (ke) console.warn("katta rasm", ke.message);
      }
    }
    const prefix = SUPABASE_URL + "/storage/v1/object/public/" + BUCKET + "/";
    let urls: string[] = order.length
      ? order.map((o) => (o.startsWith("n:") ? newUrls[Number(o.slice(2))] : o.startsWith("r:") ? o.slice(2) : ""))
        .filter((u) => u && u.startsWith(prefix))
      : newUrls;
    urls = urls.slice(0, 20);
    if (!urls.length) return json({ error: "Kamida bitta rasm kerak" }, 400);
    // Instagram/Facebook muqovasi (Mini App chizib yuboradi)
    let muqova: string | null = null;
    const cov = form.get("muqova");
    if (cov instanceof File && cov.size) {
      const path = `${new Date().toISOString().slice(0, 10)}/muqova-${crypto.randomUUID()}.jpg`;
      const { error } = await db.storage.from(BUCKET).upload(path, cov, { contentType: "image/jpeg" });
      if (!error) {
        muqova = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
        // Narxsiz (dacha nomi bilan) muqova — OLX, Facebook profil va narx muddati yaqinlashganda
        const nf = form.get("muqova_nomli");
        if (nf instanceof File && nf.size) await db.storage.from(BUCKET).upload(path.replace(/\.jpg$/, "-nomli.jpg"), nf, { contentType: "image/jpeg" });
      }
    }
    // Kartadagi kichik rasm (1-rasmning ~640px nusxasi; Mini App chizib yuboradi) — ro'yxat tez ochilishi uchun
    let kichik: string | null = null;
    const kf = form.get("kichik");
    if (kf instanceof File && kf.size) {
      const path = `${new Date().toISOString().slice(0, 10)}/kichik-${crypto.randomUUID()}.jpg`;
      const { error } = await db.storage.from(BUCKET).upload(path, kf, { contentType: "image/jpeg" });
      if (!error) kichik = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    }
    const row: Record<string, unknown> = {
      turi: "Dacha",
      dacha_kodi: str(form.get("dacha_kodi")),
      hudud: str(form.get("hudud")),
      manzil: str(form.get("manzil")),
      narx_ish_kuni: num(form.get("narx_ish_kuni")),
      narx_dam_olish: String(form.get("dam_kelishuv") ?? "") === "1" ? null : num(form.get("narx_dam_olish")),
      dam_kelishuv: String(form.get("dam_kelishuv") ?? "") === "1",
      // narx qaysi sanagacha amal qiladi (YYYY-MM-DD), bo'sh bo'lsa null
      narx_muddati: /^\d{4}-\d{2}-\d{2}$/.test(String(form.get("narx_muddati") ?? "")) ? String(form.get("narx_muddati")) : null,
      valyuta: str(form.get("valyuta")) === "USD" ? "USD" : "UZS",
      sigim: str(form.get("sigim")),
      maydon: num(form.get("maydon")),
      maydon_birlik: str(form.get("maydon_birlik")) === "m2" ? "m2" : "sotix",
      qavatlar_soni: num(form.get("qavatlar_soni")),
      moljal: str(form.get("moljal")),
      yotoqxona: num(form.get("yotoqxona")),
      mehmonxona: num(form.get("mehmonxona")),
      sanuzel: num(form.get("sanuzel")),
      umumiy_maydon: num(form.get("umumiy_maydon")),
      basseyn_ochiq: str(form.get("basseyn_ochiq")),
      basseyn_yopiq: str(form.get("basseyn_yopiq")),
      kompyuter: num(form.get("kompyuter")),
      tavsif: str(form.get("tavsif")),
      // bitta "Video havolasi" maydoni (YouTube, Instagram yoki boshqa) — video_instagram ustunida saqlanadi
      video_instagram: /^https?:\/\/\S+$/.test(String(form.get("video") ?? "").trim()) ? String(form.get("video")).trim() : null,
      video_youtube: null,
      mehmon_turi: ["oila_ulfat", "oila"].includes(String(form.get("mehmon_turi") ?? "")) ? String(form.get("mehmon_turi")) : null,
      telefon: str(form.get("telefon")),
      egasi_tel: str(form.get("egasi_tel")),
      izoh: str(form.get("izoh")),
      sharoitlar: arr(form.get("sharoitlar")),
      atrofida: arr(form.get("atrofida")),
      nomi: str(form.get("nomi")),
      platformalar: arr(form.get("platformalar")),
      rasmlar: urls,
      muqova,
      kichik,
    };
    if (name === "create") {
      row.holat = "faol";
      // Eng kichik bo'sh raqam beriladi (#1, #2 ... o'chirilganlar qayta ishlatiladi)
      const { data: ids } = await db.from(TABLE).select("id").order("id", { ascending: true });
      let free = 1;
      for (const r of ids || []) { if (r.id === free) free++; else if (r.id > free) break; }
      row.id = free;
      const { data, error } = await db.from(TABLE).insert(row).select("id").single();
      if (error) return json({ error: error.message }, 500);
      later(postNow(data.id)); // jadval yoniq bo'lsa navbatga tushadi (jadval bo'yicha chiqadi)
      return json({ ok: true, id: data.id });
    }
    const id = Number(form.get("id"));
    const { data: old } = await db.from(TABLE).select("rasmlar,muqova,kichik").eq("id", id).maybeSingle();
    if (!old) return json({ error: "Dacha topilmadi" }, 404);
    const { error } = await db.from(TABLE).update(row).eq("id", id);
    if (error) return json({ error: error.message }, 500);
    const removed = [...(old.rasmlar || []), ...(old.rasmlar || []).filter((u: string) => !urls.includes(u)).map(kattaOf), old.muqova, old.muqova && nomliOf(old.muqova), old.kichik].filter((u: string) => u && !urls.includes(u) && u !== muqova && u !== kichik && (!muqova || u !== nomliOf(muqova)) && u.startsWith(prefix));
    if (removed.length) await db.storage.from(BUCKET).remove(removed.map((u: string) => decodeURIComponent(u.slice(prefix.length))));
    // Yangi belgilangan akkauntlar navbatga tushadi (jadval); "Qaytadan qo'yaymi? → Ha" deyilganlari qayta chiqadi (eski post ham qoladi)
    const qaytaAll = arr(form.get("qayta"));
    const qayta = qaytaAll.filter((p) => accOfPlat(p) >= 0);
    if (qaytaAll.includes(YT)) await updJoy(id, (j) => { j.yt_qayta = true; delete j.yt_xato; });
    else if (row.platformalar.includes(YT)) await updJoy(id, (j) => { delete j.yt_xato; }); // qayta saqlansa — yana urinadi
    if (qaytaAll.includes(RL)) await updJoy(id, (j) => { j.rl_qayta = true; delete j.rl_xato; });
    else if (row.platformalar.includes(RL)) await updJoy(id, (j) => { delete j.rl_xato; });
    if (qaytaAll.includes(FRL)) await updJoy(id, (j) => { j.frl_qayta = true; delete j.frl_xato; });
    else if (row.platformalar.includes(FRL)) await updJoy(id, (j) => { delete j.frl_xato; });
    if (qaytaAll.includes(TT)) await updJoy(id, (j) => { j.tt_qayta = true; delete j.tt_xato; });
    else if (row.platformalar.includes(TT)) await updJoy(id, (j) => { delete j.tt_xato; });
    if (row.platformalar.includes(TH)) await updJoy(id, (j) => { delete j.th_xato; });
    if (qaytaAll.includes(TH)) later(thPost(id)); // "Ha" — darhol qayta chiqadi
    later(postNow(id, qayta));
    return json({ ok: true, id });
  }

  // Eski dachalar uchun kichik rasm: admin panel ochilganda Mini App yasab yuboradi
  if (name === "kichik" && form) {
    const id = Number(form.get("id"));
    const kf = form.get("kichik");
    if (!id || !(kf instanceof File) || !kf.size) return json({ error: "bad" }, 400);
    const { data: old } = await db.from(TABLE).select("kichik").eq("id", id).maybeSingle();
    if (!old) return json({ error: "Dacha topilmadi" }, 404);
    const path = `${new Date().toISOString().slice(0, 10)}/kichik-${crypto.randomUUID()}.jpg`;
    const { error: upErr } = await db.storage.from(BUCKET).upload(path, kf, { contentType: "image/jpeg" });
    if (upErr) return json({ error: upErr.message }, 500);
    const kichik = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    const { error } = await db.from(TABLE).update({ kichik }).eq("id", id);
    if (error) return json({ error: error.message }, 500);
    const prefix = SUPABASE_URL + "/storage/v1/object/public/" + BUCKET + "/";
    if (old.kichik && old.kichik.startsWith(prefix)) await db.storage.from(BUCKET).remove([decodeURIComponent(old.kichik.slice(prefix.length))]);
    return json({ ok: true, kichik });
  }

  if (name === "delete") {
    // joylar: ["dacha_lux"] | ["dacha.lux"] | ["bot"] | ["all"] (bo'sh bo'lsa "all")
    const id = Number(body.id);
    const joylar: string[] = Array.isArray(body.joylar) && body.joylar.length ? body.joylar.map(String) : ["all"];
    const all = joylar.includes("all");
    const { data: old } = await db.from(TABLE).select("rasmlar,platformalar,muqova,kichik").eq("id", id).maybeSingle();
    if (!old) return json({ error: "Dacha topilmadi" }, 404);
    const accs = all ? ALL_ACCS : ALL_ACCS.filter((a) => joylar.includes(PAGES[a].plat));
    const plats = accs.map((a) => PAGES[a].plat);
    const { done, fail } = accs.length ? await removeFrom(id, accs, true) : { done: [] as string[], fail: [] as string[] };
    if (all || joylar.includes(TH)) {
      const r = await thRemove(id, true);
      if (r === "ok") done.push(TH); else if (r === "xato") fail.push(TH);
      if (!all) plats.push(TH);
    }
    if (!all && !joylar.includes("bot")) {
      // Faqat tarmoqdan: "Qayerga joylansin"dagi shu belgi ham olib tashlanadi (muvaffaqiyatli o'chganlari)
      const left = (old.platformalar || []).filter((p: string) => !done.includes(p) && !(plats.includes(p) && !fail.includes(p)));
      await db.from(TABLE).update({ platformalar: left }).eq("id", id);
      if (done.length) await notifyAdmins(`🗑 Dacha #${id}: ${done.join(", ")}'dan o'chirildi`);
      return json({ ok: true, done, fail });
    }
    if (done.length) await notifyAdmins(`🗑 Dacha #${id}: ${done.join(", ")}'dan o'chirildi`);
    await db.from("qiziqishlar").delete().eq("dacha_id", id);
    const { error } = await db.from(TABLE).delete().eq("id", id);
    if (error) return json({ error: error.message }, 500);
    const prefix = SUPABASE_URL + "/storage/v1/object/public/" + BUCKET + "/";
    const paths = [...(old.rasmlar || []), ...(old.rasmlar || []).map(kattaOf), old.muqova, old.muqova && nomliOf(old.muqova), old.kichik].filter((u: string) => u && u.startsWith(prefix)).map((u: string) => decodeURIComponent(u.slice(prefix.length)));
    if (paths.length) await db.storage.from(BUCKET).remove(paths);
    await db.storage.from("videolar").remove([`shorts/${id}.mp4`]).catch(() => {}); // kengaytma uchun saqlangan video
    return json({ ok: true, done, fail });
  }

  return json({ error: "unknown" }, 404);
}

// ---------- Kirish nuqtasi ----------
Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

  // Funksiyani "issiq" saqlash: pg_cron har 5 daqiqada chaqiradi (yengil)
  if (url.searchParams.has("ping")) {
    later(syncSheet());
    later(listBody(true));
    later(jadvalIshla().catch((e) => console.error("jadval", e)));
    later(ghChaqir().catch((e) => console.error("gh", e)));
    later(tvEslat().catch((e) => console.error("tv eslat", e)));
    later(tvChiqar().catch((e) => console.error("tv", e)));
    return new Response("pong", { headers: CORS });
  }

  const apiName = url.searchParams.get("api");
  if (apiName) {
    try {
      const res = await api(req, apiName);
      if (WRITES.includes(apiName)) listCache = null; // yozuv tugagandan keyin ham
      return res;
    } catch (e) {
      console.error(e);
      return json({ error: String(e) }, 500);
    }
  }

  if (url.searchParams.has("autopost")) {
    const key = await cronKey();
    if (!key || req.headers.get("x-cron-key") !== key) return new Response("forbidden", { status: 403 });
    const only = Number(url.searchParams.get("id")) || undefined;
    // Aniq e'lon so'ralsa — jadvalni kutmasdan hamma belgilangan akkauntlarga joylanadi
    if (only) later(postNow(only, [], ALL_ACCS));
    return new Response("ok");
  }
  if ([...url.searchParams.keys()].some((k) => /^tv(ish|post|muqova|holat|belgi|yuklandi|tugat|namuna|yt|ytkalit)$/.test(k))) return tvSorov(req, url);
  if (url.searchParams.has("machol")) return mcSorov(req);
  if (url.searchParams.has("ytnavbat")) {
    if (!(await ytKeyOk(req))) return new Response("forbidden", { status: 403 });
    const items = await ytQueue(url.searchParams.has("ol"));
    return Response.json({ items, musiqa: items.length ? await ytMusiqa() : [] });
  }
  if (url.searchParams.has("yttayyor") && req.method === "POST") {
    if (!(await ytKeyOk(req))) return new Response("forbidden", { status: 403 });
    await ytDone(await req.json().catch(() => ({})));
    return Response.json({ ok: true });
  }
  if (["rlurl", "rlpost", "rlholat", "frlpost", "frlholat"].some((k) => url.searchParams.has(k)) && req.method === "POST") {
    if (!(await ytKeyOk(req))) return new Response("forbidden", { status: 403 });
    const b = await req.json().catch(() => ({}));
    try {
      if (url.searchParams.has("rlurl")) return Response.json(await rlUrl(Number(b.id)));
      if (url.searchParams.has("rlpost")) return Response.json(await rlPost(Number(b.id), String(b.path || "")));
      if (url.searchParams.has("frlpost")) return Response.json(await frlPost(Number(b.id), String(b.path || "")));
      if (url.searchParams.has("frlholat")) return Response.json(await frlHolat(String(b.video_id || "").replace(/\D/g, "")));
      return Response.json(await rlHolat(Number(b.id), String(b.creation || ""), String(b.path || ""), !!b.qoldir));
    } catch (err) {
      return Response.json({ xato: String((err as Error)?.message || err).slice(0, 300) });
    }
  }
  if (url.searchParams.has("tttoken")) {
    if (!(await ytKeyOk(req))) return new Response("forbidden", { status: 403 });
    try {
      return Response.json({ access_token: await ttAccess() });
    } catch (e) {
      return Response.json({ access_token: null, xato: String(e).slice(0, 200) });
    }
  }
  if (url.searchParams.has("ttcallback")) {
    const t = await ttCallback(url.searchParams.get("code") || "", url.searchParams.get("state") || "");
    return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font:18px sans-serif;padding:40px;text-align:center">${esc(t)}</body>`,
      { headers: { "content-type": "text/html; charset=utf-8" } });
  }
  if (url.searchParams.has("ghtest")) {
    // GitHub kaliti ishlayaptimi (hech narsa ishga tushirilmaydi, kalit ko'rsatilmaydi)
    const tok = Deno.env.get("GH_DISPATCH_TOKEN");
    if (!tok) return Response.json({ kalit: false });
    const r = await fetch(`https://api.github.com/repos/${GH_REPO}/actions/workflows/${GH_WF}`, { headers: ghHeaders(tok) });
    return Response.json({ kalit: true, github: r.status, oxirgi_chaqiruv: tashVaqt(Number(await getSet("gh_chaqiruv") || 0)) });
  }
  if (url.searchParams.has("navbat")) {
    // Navbat holatini ko'rish (faqat sonlar va vaqtlar, Toshkent)
    const now = Date.now();
    const profillar: any[] = [];
    for (const acc of ALL_ACCS) {
      const q = await queueList([acc]);
      const k = tashKun(now);
      profillar.push({
        profil: PAGES[acc].plat,
        navbatda: q.length,
        keyingi_elon: q[0] ? { id: q[0].id, nomi: q[0].nomi || q[0].turi } : null,
        keyingi_vaqt: JADVAL_ON ? tashVaqt(keyingiSlot(acc, now)) : null,
        bugun: jadvalVaqtlar(acc, k),
        ertaga: jadvalVaqtlar(acc, k + 1),
      });
    }
    const { data: hammasi } = await db.from(TABLE).select("id,nomi,platformalar,joylangan,rasmlar").eq("holat", "faol").order("id", { ascending: true });
    const ttOn = !!(await getSet("tiktok"));
    for (const [tur, nom, f] of [["yt", "YouTube", ytPending], ["tt", "TikTok", ttPending]] as const) {
      const q = (hammasi || []).filter(f);
      const k = tashKun(now);
      profillar.push({
        profil: nom,
        ...(tur === "tt" && !ttOn ? { ulanmagan: true } : {}),
        navbatda: q.length,
        keyingi_elon: q[0] ? { id: q[0].id, nomi: q[0].nomi } : null,
        keyingi_vaqt: tashVaqt(keyingiSlot(tur, now)),
        bugun: turVaqtlar(tur, k),
        ertaga: turVaqtlar(tur, k + 1),
      });
    }
    {
      const q = (hammasi || []).filter(thPending);
      const k = tashKun(now);
      profillar.push({
        profil: TH,
        ...(Deno.env.get("THREADS_TOKEN") ? {} : { ulanmagan: true }),
        navbatda: q.length,
        keyingi_elon: q[0] ? { id: q[0].id, nomi: q[0].nomi } : null,
        keyingi_vaqt: tashVaqt(keyingiSlot("th", now)),
        bugun: turVaqtlar("th", k),
        ertaga: turVaqtlar("th", k + 1),
      });
    }
    return Response.json({ jadval: JADVAL_ON, hozir: tashVaqt(now), profillar });
  }

  if (req.method === "GET") {
    if (url.searchParams.has("thtest")) {
      // Threads ulanganini tekshirish (hech narsa joylanmaydi): faqat akkaunt nomi
      try {
        const tok = await thTok();
        if (!tok) return Response.json({ ok: false, error: "THREADS_TOKEN qo'yilmagan" });
        const me = await thGraph("GET", "/me", { fields: "id,username", access_token: tok });
        return Response.json({ ok: true, username: me.username });
      } catch (e) { return Response.json({ ok: false, error: (e as Error).message }); }
    }
    if (url.searchParams.has("igtest")) {
      // 20 rasm testi (hech narsa joylanmaydi). 10 daqiqada 1 marta.
      const last = await getSet("igtest_vaqt");
      if (last && Date.now() - Number(last) < 10 * 60 * 1000) return Response.json({ ok: false, error: "10 daqiqada bir marta" });
      await setSet("igtest_vaqt", String(Date.now()));
      try { return Response.json({ ok: true, natija: await igTest20() }); }
      catch (e) { return Response.json({ ok: false, error: (e as Error).message }); }
    }
    if (url.searchParams.has("meta")) {
      // Facebook/Instagram ulanishini tekshirish (kalitlarni ko'rsatmaydi)
      try {
        const out: any[] = [];
        for (let i = 0; i < PAGES.length; i++) {
          try {
            const a = await accInfo(i);
            out.push(a ? { sahifa: PAGES[i].nom, instagram: a.igName || null } : { sahifa: PAGES[i].nom, error: "kalit yo'q" });
          } catch (e) { out.push({ sahifa: PAGES[i].nom, error: (e as Error).message.replace(/EAA[A-Za-z0-9]+/g, "EAA…") }); }
        }
        let perms: string[] = [];
        try {
          const p = await graph("GET", "/me/permissions", { access_token: metaUserTok() });
          perms = (p.data || []).filter((x: any) => x.status === "granted").map((x: any) => x.permission);
        } catch (_) { /* */ }
        return Response.json({ ok: true, jadval: JADVAL_ON, juftliklar: out, perms });
      } catch (e) {
        return Response.json({ ok: false, error: (e as Error).message.replace(/EAA[A-Za-z0-9]+/g, "EAA…") });
      }
    }
    if (url.searchParams.has("setup")) {
      const hook = SUPABASE_URL + "/functions/v1/dachalux-bot";
      const res = await tg("setWebhook", {
        url: hook,
        secret_token: await webhookSecret(),
        allowed_updates: ["message", "callback_query"],
      });
      const menu = await tg("setChatMenuButton", {
        menu_button: { type: "web_app", text: "🏡 Dachalar", web_app: { url: MINI_URL + "?v=" + MINI_VER } },
      });
      // Bo'sh chatdagi salomlashish — hamma uchun bitta matn, ikki tilda
      const desc = "🇺🇿 Ijaraga beriladigan dachalar: narxlar (ish kuni / dam olish kuni), rasmlar va qulayliklar.\n\n" +
        "🇷🇺 Дачи в аренду: цены (будни / выходные), фото и удобства.\n\n" +
        "👇 Boshlash uchun bosing / Нажмите, чтобы начать";
      const descOk = [
        await tg("setMyDescription", { description: desc }),
        await tg("setMyDescription", { description: "", language_code: "ru" }), // ruscha alohida matnni o'chirish
        await tg("setMyShortDescription", { short_description: "🏡 Dacha ijarasi / Аренда дач — DachaLux" }),
        await tg("setMyShortDescription", { short_description: "", language_code: "ru" }),
      ].map((r) => r?.ok);
      const me = await tg("getMe", {});
      return Response.json({ bot: me?.result?.username ?? null, admins: ADMIN_IDS.length, webhook: res, menu, desc: descOk });
    }
    return new Response("ok");
  }

  if (req.headers.get("x-telegram-bot-api-secret-token") !== (await webhookSecret())) {
    return new Response("forbidden", { status: 403 });
  }
  try {
    await handle(await req.json());
  } catch (e) {
    console.error(e);
  }
  return new Response("ok");
});
