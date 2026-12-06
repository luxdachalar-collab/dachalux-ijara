-- Chatni toza saqlash: botning oxirgi javobi xabar raqamlari (keyingi qadamda o'chiriladi)
alter table public.bot_foydalanuvchilar add column if not exists xabarlar bigint[] not null default '{}';
