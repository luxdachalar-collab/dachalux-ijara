-- Tayyor videolar navbati (Mac'dagi REKLAMA papkasidan yuklanadi, bot jadval bo'yicha joylaydi)
create table if not exists public.tayyor_videolar (
  id          bigint generated always as identity primary key,
  fayl        text not null,                         -- Mac'dagi fayl nomi
  nomi        text,                                  -- fayl nomidan olingan dacha nomi
  izi         text not null,                         -- fayl izi (sha256)
  hisob       text not null default '',              -- Instagram: dacha_lux | dacha.lux ('' = nomi tushunarsiz fayl)
  variant     int not null default 0,                -- 0 = birinchi montaj, 1 = ikkinchi akkaunt uchun boshqa montaj
  tur         text check (tur in ('probniy','oddiy')),
  path        text,                                  -- "videolar" papkasidagi vaqtinchalik fayl
  holat       text not null default 'yuklanmoqda'
              check (holat in ('yuklanmoqda','nomsiz','navbatda','ishlanmoqda','namuna','qayta','tugadi','otkazildi')),
  joylangan   jsonb not null default '{}'::jsonb,    -- {"ig"|"frl"|"yt"|"tt": {ok|xato|boshlandi, url}}
  urinish     int not null default 0,
  olingan     timestamptz,                           -- oxirgi marta qachon ishga olindi
  tugagan     timestamptz,
  yaratilgan  timestamptz not null default now(),
  unique (izi, hisob)                                -- bitta video bitta akkauntga bir marta
);
create index if not exists tayyor_videolar_holat on public.tayyor_videolar (holat, id);
alter table public.tayyor_videolar enable row level security; -- siyosat yo'q: faqat bot (service_role) ko'radi
grant all on public.tayyor_videolar to service_role;
