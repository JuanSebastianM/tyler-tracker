-- Month-birthday and birthday notifications. PROPOSED: the orchestrator reviews and applies it.
-- See supabase/functions/push/README.md ("What gets sent") and docs/ARCHITECTURE.md (Birthdays).
--
--  - push_subscriptions.birthdays_enabled: the third per-phone switch in Ajustes → Notificaciones
--    ("Cumplemeses y cumpleaños"). Default true, so phones that already have notifications on get
--    them without doing anything.
--  - push_sends.kind: the ledger learns 'birthday' (ids `bday:<date>`).
--
-- Safe to deploy in any order with the `push` function: before this migration the function reads
-- the subscriptions without the column (treating it as enabled) and records birthday sends with
-- kind 'due'; the app treats a missing value as enabled too.
--
-- The anniversaries themselves are computed (src/lib/anniversary.js), never stored. A photo or note
-- added to one is a normal `milestones` row whose id is reserved for that anniversary (see
-- src/features/birthdays/logic.js, anniversaryMilestoneId): no schema change is needed for that.

alter table public.push_subscriptions
  add column if not exists birthdays_enabled boolean not null default true;

-- 0007 created the kind check inline, so Postgres named it push_sends_kind_check.
alter table public.push_sends drop constraint if exists push_sends_kind_check;
alter table public.push_sends
  add constraint push_sends_kind_check check (kind in ('meals', 'due', 'birthday', 'test'));
