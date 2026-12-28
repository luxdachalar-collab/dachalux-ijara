# DachaLux — dacha ijarasi

Telegram bot **@dachalux_uz_bot** va uning Mini App'i. Faqat dacha ijarasi: narx va ma'lumot ko'rsatiladi, depozit va "Bron qilish" yo'q.

Asos: Uy Taklif loyihasining dacha qismi (asl Uy Taklif'ga tegilmagan).

## Nima qayerda
| Fayl | Nima |
|---|---|
| `index.html` | Mini App (GitHub Pages'da turadi) |
| `call.html`, `privacy.html` | Qo'ng'iroq sahifasi va maxfiylik siyosati |
| `supabase/functions/dachalux-bot/index.ts` | Bot va Mini App API (Supabase Edge Function) |
| `supabase/migrations/…_dacha.sql` | Baza: `dachalar`, `qiziqishlar`, `bot_foydalanuvchilar`, `bot_sozlamalar`, rasmlar uchun `dacha-rasmlar` |
| `mac/`, `youtube/tayyor.py`, `.github/workflows/yt-kalit.yml` | Tayyor videolar: Mac papkasi → to'g'ridan-to'g'ri tarmoqlarga |

## Tayyor videolar
Mac dasturi (`mac/joylovchi.py`) videoni papkadan tarmoqlarga o'zi yuklaydi (23 soatgacha oldindan). Yozuv qo'shilmaydi: har akkaunt hamma videoni o'z navbati bilan, fayl raqami tartibida chiqaradi: `dacha.lux`ga asl video, `dacha_lux` Instagram'iga sal o'zgartirilgan nusxa (`youtube/tayyor.py`), Facebook va YouTube'ga asl video. Video Supabase yoki GitHub'dan o'tmaydi, asl faylga tegilmaydi. Vaqtida chiqarish: Instagram'ni bot, Facebook va YouTube'ni ularning o'zi. YouTube uchun bir soatlik kalitni `yt-kalit.yml` beradi. `dacha.lux`: probniy Reels. `dacha_lux`: oddiy Reels, YouTube, TikTok (qoralama) va Facebook "Dachalux" sahifasi (`dacha.lux`ga ulangan, `TV_FB`). Boshqarish: botda `/video`. Boshqa avtopostlar tugmasidan (`/avto`) mustaqil. Instagram videoni Mac'dan `video.dachalux.uz` (Cloudflare tunnel, faqat yuklash paytida ochiq, kaliti Mac'dagi `tunnel.json`) orqali o'zi oladi; `dachalux.uz`dagi Mini App redirect qoidasi bu nomga tegmasligi kerak. Kadrlari takrorlangan 60 kadrli video toza 30 kadr qilinadi. Botga faqat xato va kunlik videolar yuklanib bo'lgach "1 kunlik post tayyor" (Mac'ni o'chirsa bo'ladi) keladi, TikTok vaqtincha o'chiq (`tv_tiktok`=1 yoqadi).
Ishga tushirish: migratsiya (`…_tayyor_videolar.sql`) → bot → merge → Mac'da `mac/ornatish.command`.

## Narx
Har bir dachada ikki narx bor: **ish kuni** (`narx_ish_kuni`) va **dam olish kuni** (`narx_dam_olish`). Valyuta odatda so'm.

## Maxfiy maydonlar
`egasi_tel` (egasining raqami) va `izoh` faqat admin panelda ko'rinadi, mijozlarga chiqmaydi.

## Ishga tushirish uchun sozlamalar (Supabase → Edge Functions → Secrets)
- `BOT_TOKEN` — BotFather bergan token (hech qayerga yozilmaydi)
- `ADMIN_IDS` — admin Telegram ID'lari, vergul bilan
- `MINI_URL` (ixtiyoriy) — Mini App manzili
- `FB_PAGE_ID`, `IG_USER_ID`, `META_USER_TOKEN` — DachaLux'ning o'z Facebook/Instagram'i ulanganda (hozircha bo'sh, avto-post o'chiq)

Supabase proyekti: DachaLux (Frankfurt), manzili Mini App ichidagi `API` qatorida.
