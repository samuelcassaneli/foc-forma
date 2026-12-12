-- Optional information stays unknown until supplied. No backfill or data changes.
alter table public.students alter column frequency_per_week drop not null;
alter table public.students alter column frequency_per_week drop default;
