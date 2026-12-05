-- DachaLux ijara: faqat dacha ijarasi uchun baza
-- Uy Taklif'ning "elonlar" jadvalidan olingan, faqat dachaga kerakli maydonlar qoldirilgan.
-- Depozit va bron yo'q: e'londa faqat narx va ma'lumot.

create table if not exists public.dachalar (
  id               integer primary key,
  turi             text not null default 'Dacha' check (turi = 'Dacha'),
  nomi             text,                       -- masalan: RESTO
  dacha_kodi       text unique,                -- qisqa kod (zaxiradan: dacha_code)
  hudud            text,                       -- Humson, Chorvoq, ...
  manzil           text,
  moljal           text,
  -- Narx: ish kuni va dam olish kuni alohida (zaxiradan: price_weekday / price_weekend)
  narx_ish_kuni    numeric check (narx_ish_kuni is null or narx_ish_kuni > 0),
  narx_dam_olish   numeric check (narx_dam_olish is null or narx_dam_olish > 0),
  valyuta          text not null default 'UZS' check (valyuta in ('UZS', 'USD')),
  sigim            text,                       -- necha kishilik, masalan "20-25"
  yotoqxona        integer,
  mehmonxona       integer,                    -- zallar soni
  sanuzel          integer,
  maydon           numeric,
  maydon_birlik    text not null default 'sotix' check (maydon_birlik in ('sotix', 'm2')),
  umumiy_maydon    numeric,
  qavatlar_soni    integer,
  sharoitlar       text[] not null default '{}',
  basseyn_ochiq    text,
  basseyn_yopiq    text,
  kompyuter        integer,
  atrofida         text[] not null default '{}',
  tavsif           text,
  telefon          text,                       -- DachaLux umumiy raqami (hammaga ko'rinadi)
  egasi_tel        text,                       -- egasining shaxsiy raqami (faqat admin ko'radi)
  izoh             text,                       -- admin uchun ichki izoh
  rasmlar          text[] not null default '{}',
  muqova           text,
  platformalar     text[] not null default '{}',
  joylangan        jsonb,
  holat            text not null default 'faol' check (holat in ('faol', 'yashirin')),
  yaratilgan       timestamptz not null default now(),
  yangilangan      timestamptz not null default now()
);
create index if not exists dachalar_holat_idx on public.dachalar (holat, id desc);

create or replace function public.dachalar_yangilandi() returns trigger
language plpgsql set search_path = '' as $$
begin new.yangilangan := now(); return new; end $$;
drop trigger if exists dachalar_yangilandi on public.dachalar;
create trigger dachalar_yangilandi before update on public.dachalar
  for each row execute function public.dachalar_yangilandi();

-- Mijoz qiziqishlari (qo'ng'iroq / "Qiziqaman")
create table if not exists public.qiziqishlar (
  id          bigint generated always as identity primary key,
  dacha_id    integer references public.dachalar (id) on delete cascade,
  mijoz_tg_id bigint,
  mijoz_ism   text,
  mijoz_tel   text,
  yaratilgan  timestamptz not null default now()
);
create index if not exists qiziqishlar_dacha_idx on public.qiziqishlar (dacha_id);
create index if not exists qiziqishlar_mijoz_idx on public.qiziqishlar (mijoz_tg_id);

-- Bot foydalanuvchilari (til tanlovi)
create table if not exists public.bot_foydalanuvchilar (
  tg_id      bigint primary key,
  til        text check (til in ('uz', 'ru')),
  yaratilgan timestamptz not null default now()
);

-- Bot sozlamalari (Meta sahifa kaliti, cron kaliti va h.k.)
create table if not exists public.bot_sozlamalar (
  kalit  text primary key,
  qiymat text
);

-- Xavfsizlik: jadvallarni faqat bot (service role) o'qiydi va yozadi.
-- RLS yoqilgan, siyosat yo'q = tashqaridan (anon kalit bilan) hech kim kira olmaydi.
alter table public.dachalar             enable row level security;
alter table public.qiziqishlar          enable row level security;
alter table public.bot_foydalanuvchilar enable row level security;
alter table public.bot_sozlamalar       enable row level security;

-- Rasmlar uchun ochiq bucket (rasmlar e'londa hammaga ko'rinadi, yuklashni faqat bot qiladi)
insert into storage.buckets (id, name, public)
values ('dacha-rasmlar', 'dacha-rasmlar', true)
on conflict (id) do nothing;

-- Yangi Supabase proyektlarida server roli jadvallarga avtomatik ruxsat olmaydi
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
