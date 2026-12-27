-- Tayyor videolar navbati (videoning o'zi Mac'da turadi, bu yerda faqat reja va natija)
create table if not exists public.tayyor_videolar (
  id          bigint generated always as identity primary key,
  fayl        text not null,                         -- Mac'dagi fayl nomi
  nomi        text,                                  -- fayl nomidan olingan dacha nomi
  izi         text not null,                         -- fayl izi (sha256)
  hisob       text not null default '',              -- Instagram: dacha_lux | dacha.lux ('' = nomi tushunarsiz fayl)
  variant     int not null default 0,                -- 0 = asl video, 1 = ikkinchi akkaunt uchun sal o'zgartirilgan nusxa
  tur         text check (tur in ('probniy','oddiy')),
  vaqt        timestamptz,                           -- Instagram'da chiqish vaqti
  holat       text not null default 'qayta'
              check (holat in ('nomsiz','qayta','ishlanmoqda','namuna','tayyor','tugadi','otkazildi')),
  joylangan   jsonb not null default '{}'::jsonb,    -- {"ig"|"frl"|"yt"|"tt": {ok|kod|xato|boshlandi, url, vaqt}}
  urinish     int not null default 0,
  olingan     timestamptz,                           -- oxirgi marta qachon ishga olindi
  yaratilgan  timestamptz not null default now(),
  unique (izi, hisob)                                -- bitta video bitta akkauntga bir marta
);
create index if not exists tayyor_videolar_holat on public.tayyor_videolar (holat, id);
alter table public.tayyor_videolar enable row level security; -- siyosat yo'q: faqat bot (service_role) ko'radi
grant all on public.tayyor_videolar to service_role;
