-- Lumina posts: goods category + which posts show on the site's Lumina tab (Mos, 17 Dec 2026):
--   World End schedules only (not other gens), every event and Lumina News, goods only when about
--   Mild-R / World End, announcements except auditions and news only about another gen's talent.
-- The Edge Function decides site_visible; run "scripts/run-lumina-feed.ts reclassify" after this
-- migration to fill it for posts stored before.

alter table mild_r.lumina_x_posts
  add column if not exists is_goods boolean not null default false,
  add column if not exists site_visible boolean not null default false;

grant select (is_goods, site_visible) on mild_r.lumina_x_posts to anon, authenticated;

drop policy if exists "Public read related lumina_x_posts" on mild_r.lumina_x_posts;
drop policy if exists "Public read visible lumina_x_posts" on mild_r.lumina_x_posts;
create policy "Public read visible lumina_x_posts"
  on mild_r.lumina_x_posts
  for select
  to anon, authenticated
  using (site_visible and not site_hidden);

-- Full row, for the Edge Function (service role only).
drop view if exists public.mild_r_lumina_x_posts;
create view public.mild_r_lumina_x_posts
with (security_invoker = true)
as
select
  tweet_id,
  author_name,
  author_username,
  author_avatar,
  text,
  media_urls,
  posted_at,
  original_url,
  is_live_schedule,
  schedule_group,
  is_related,
  is_event,
  is_lumina_news,
  is_goods,
  site_visible,
  site_hidden,
  raw,
  created_at,
  updated_at
from mild_r.lumina_x_posts;

revoke all on public.mild_r_lumina_x_posts from anon, authenticated;
grant all on public.mild_r_lumina_x_posts to service_role;

-- Public feed for the site's Lumina tab.
drop view if exists public.mild_r_lumina_feed;
create view public.mild_r_lumina_feed
with (security_invoker = true)
as
select
  tweet_id,
  author_name,
  author_username,
  author_avatar,
  text,
  media_urls,
  posted_at,
  original_url,
  is_live_schedule,
  schedule_group,
  is_event,
  is_lumina_news,
  is_goods
from mild_r.lumina_x_posts
where site_visible and not site_hidden;

grant select on public.mild_r_lumina_feed to anon, authenticated;
grant all on public.mild_r_lumina_feed to service_role;

notify pgrst, 'reload schema';
