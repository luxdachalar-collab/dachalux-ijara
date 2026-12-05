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

## Narx
Har bir dachada ikki narx bor: **ish kuni** (`narx_ish_kuni`) va **dam olish kuni** (`narx_dam_olish`). Valyuta odatda so'm.

## Maxfiy maydonlar
`egasi_tel` (egasining raqami) va `izoh` faqat admin panelda ko'rinadi, mijozlarga chiqmaydi.

## Ishga tushirish uchun sozlamalar (Supabase → Edge Functions → Secrets)
- `BOT_TOKEN` — BotFather bergan token (hech qayerga yozilmaydi)
- `ADMIN_IDS` — admin Telegram ID'lari, vergul bilan
- `MINI_URL` (ixtiyoriy) — Mini App manzili
- `FB_PAGE_ID`, `IG_USER_ID`, `META_USER_TOKEN` — DachaLux'ning o'z Facebook/Instagram'i ulanganda (hozircha bo'sh, avto-post o'chiq)

Mini App'dagi `API` manzilida `DACHALUX_PROJECT_REF` Supabase proyekt manziliga almashtiriladi.
