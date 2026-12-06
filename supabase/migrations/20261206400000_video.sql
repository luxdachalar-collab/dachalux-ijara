-- Dacha videolari: Instagram va YouTube havolalari (Mini App'da "Videoni ko'rish" tugmasi)
alter table public.dachalar add column if not exists video_instagram text;
alter table public.dachalar add column if not exists video_youtube text;
