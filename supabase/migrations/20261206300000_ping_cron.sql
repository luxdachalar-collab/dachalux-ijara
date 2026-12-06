-- Bot funksiyasini "issiq" saqlash: har 5 daqiqada yengil ?ping so'rovi.
-- Ping narxlar jadvalini ham fonda sinxronlaydi. Oyiga ~8 700 so'rov (bepul limit 500 000).
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('dachalux-ping') where exists (select 1 from cron.job where jobname = 'dachalux-ping');
select cron.schedule(
  'dachalux-ping',
  '*/5 * * * *',
  $$ select net.http_get(url := 'https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot?ping=1', timeout_milliseconds := 10000); $$
);
