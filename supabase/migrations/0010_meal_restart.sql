-- Back to dry food after the gastrointestinal diet: replaces the rest of the 0009 plan (data, plus one
-- one-shot pg_cron job).
--
--   from the 2026-12-29 dinner   55 + 55 + 55 = 165 g a day
--   2026-12-31                   60 + 60 + 60 = 180 g
--
-- The job runs at 05:00 UTC, midnight in America/Bogota, only if the grams are still 55 each, so
-- editing any amount in the app stops it. It removes itself after running. No step after 180 g: the
-- next increase waits for the vet.

begin;

select cron.unschedule(jobname) from cron.job where jobname in ('meal-step-200g', 'meal-step-225g', 'meal-step-180g');

update public.settings s set
    meal_slots = (select jsonb_agg(e || jsonb_build_object('grams', 55) order by i) from jsonb_array_elements(s.meal_slots) with ordinality x(e, i)),
    meal_amount_note = '165 g al día de Agility Gold Grandes Cachorros desde la cena del 29 dic (55 g × 3). Si el popó sale firme: 180 g el 31 dic.'
  where s.id = 1 and (select jsonb_agg(e -> 'grams' order by i) from jsonb_array_elements(s.meal_slots) with ordinality x(e, i)) = '[65, 65, 70]'::jsonb;

select cron.schedule('meal-step-180g', '0 5 31 12 *', $job$
  update public.settings s set
    meal_slots = (select jsonb_agg(e || jsonb_build_object('grams', 60) order by i) from jsonb_array_elements(s.meal_slots) with ordinality x(e, i)),
    meal_amount_note = '180 g al día de Agility Gold Grandes Cachorros desde el 31 dic (60 g × 3). Si el popó se ablanda, volver a 165 g. Preguntarle a la veterinaria antes de subir más.'
  where s.id = 1 and (select jsonb_agg(e -> 'grams' order by i) from jsonb_array_elements(s.meal_slots) with ordinality x(e, i)) = '[55, 55, 55]'::jsonb;
  select cron.unschedule('meal-step-180g');
$job$);

commit;

-- Check: the new amounts and the jobs.
select s.meal_slots::text || ' | ' || s.meal_amount_note || ' | ' ||
  (select string_agg(jobname || ' ' || schedule || ' active=' || active, '; ') from cron.job) as r
from public.settings s where s.id = 1;
