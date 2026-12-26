-- World End combined schedule as a provisional source (Mos, 26 Dec 2026).
-- source = 'mildr'      Mild-R's own Live Schedule poster (default; the X sync never sends this column)
-- source = 'world_end'  Lumina's World End poster; only Mild-R's row is read, and it fills the week
--                       until her own poster or a real YouTube live replaces it.

alter table mild_r.x_live_schedules
  add column if not exists source text not null default 'mildr';

alter table mild_r.x_live_schedules
  drop constraint if exists x_live_schedules_source_check;
alter table mild_r.x_live_schedules
  add constraint x_live_schedules_source_check check (source in ('mildr', 'world_end'));

drop view if exists public.mild_r_x_live_schedules;
create view public.mild_r_x_live_schedules
with (security_invoker = true)
as
select
  id,
  tweet_id,
  image_url,
  image_source_url,
  posted_at,
  schedule_week_start,
  added_at,
  agent_processed_at,
  status,
  parsed_json,
  error_message,
  attempt_count,
  last_attempt_at,
  next_retry_at,
  created_at,
  updated_at,
  source
from mild_r.x_live_schedules;

grant select on public.mild_r_x_live_schedules to anon, authenticated;
grant all on public.mild_r_x_live_schedules to service_role;

notify pgrst, 'reload schema';
