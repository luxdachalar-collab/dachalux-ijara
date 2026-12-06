-- Dacha kimlar uchun: 'oila_ulfat' (Oila va ulfatlar uchun) yoki 'oila' (Faqat oilaviy mehmonlar uchun); bo'sh bo'lsa ko'rsatilmaydi
alter table public.dachalar add column if not exists mehmon_turi text;
