-- Dam olish kuni narxi "Kelishuv asosida" belgisi.
-- true bo'lsa: dam olish kuni narxi yozilmaydi, Mini App, bot va postlarda "Kelishuv asosida" chiqadi.
-- "Narx so'rov asosida" uchun alohida ustun kerak emas: ikkala narx bo'sh bo'lsa shu yozuv chiqadi.
alter table public.dachalar add column if not exists dam_kelishuv boolean not null default false;
