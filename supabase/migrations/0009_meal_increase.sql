-- Gradual food increase from 160 to 225 g a day, by date (data, plus two one-shot pg_cron jobs).
--
--   from the 2026-12-25 dinner   60 + 60 + 60 = 180 g a day
--   2026-12-29                   65 + 65 + 70 = 200 g
--   2027-01-01                   75 + 75 + 75 = 225 g
--
-- The jobs run at 05:00 UTC, which is midnight in America/Bogota. Each step applies only if the grams
-- are still those of the previous step, so editing any amount in the app (soft stool, vet's advice)
-- stops the rest of the plan. Meal times are kept. Each job removes itself after running.

begin;

select cron.unschedule(jobname) from cron.job where jobname in ('meal-step-200g', 'meal-step-225g');

update public.settings s set
    meal_slots = (select jsonb_agg(e || jsonb_build_object('grams', ('[60, 60, 60]'::jsonb) -> (i::int - 1)) order by i) from jsonb_array_elements(s.meal_slots) with ordinality x(e, i)),
    meal_amount_note = '180 g al día de Agility Gold Grandes Cachorros desde el 26 dic (60 g × 3). Si el popó sigue firme: 200 g el 29 dic y 225 g el 1 ene.'
  where s.id = 1 and (select jsonb_agg(e -> 'grams' order by i) from jsonb_array_elements(s.meal_slots) with ordinality x(e, i)) = '[55, 55, 50]'::jsonb;

select cron.schedule('meal-step-200g', '0 5 29 12 *', $job$
  update public.settings s set
    meal_slots = (select jsonb_agg(e || jsonb_build_object('grams', ('[65, 65, 70]'::jsonb) -> (i::int - 1)) order by i) from jsonb_array_elements(s.meal_slots) with ordinality x(e, i)),
    meal_amount_note = '200 g al día de Agility Gold Grandes Cachorros desde el 29 dic (65 + 65 + 70 g). Si el popó sigue firme: 225 g el 1 ene.'
  where s.id = 1 and (select jsonb_agg(e -> 'grams' order by i) from jsonb_array_elements(s.meal_slots) with ordinality x(e, i)) = '[60, 60, 60]'::jsonb;
  select cron.unschedule('meal-step-200g');
$job$);

select cron.schedule('meal-step-225g', '0 5 1 1 *', $job$
  update public.settings s set
    meal_slots = (select jsonb_agg(e || jsonb_build_object('grams', ('[75, 75, 75]'::jsonb) -> (i::int - 1)) order by i) from jsonb_array_elements(s.meal_slots) with ordinality x(e, i)),
    meal_amount_note = '225 g al día de Agility Gold Grandes Cachorros desde el 1 ene (75 g × 3). Si el popó se ablanda, volver a 200 g.'
  where s.id = 1 and (select jsonb_agg(e -> 'grams' order by i) from jsonb_array_elements(s.meal_slots) with ordinality x(e, i)) = '[65, 65, 70]'::jsonb;
  select cron.unschedule('meal-step-225g');
$job$);

commit;

-- Check: the new amounts and both jobs.
select s.meal_slots::text || ' | ' || s.meal_amount_note || ' | ' ||
  (select string_agg(jobname || ' ' || schedule || ' active=' || active, '; ') from cron.job) as r
from public.settings s where s.id = 1;
