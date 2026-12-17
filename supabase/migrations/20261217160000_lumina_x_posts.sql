-- Lumina Project X posts (@LuminaVProject) + a log of X posts sent to Discord.
-- Kept apart from mild_r.x_posts: that table is public and its incremental search
-- uses the newest stored post, so mixing Lumina posts in would leak them onto the
-- site and could make Mild-R posts get skipped.

create table if not exists mild_r.lumina_x_posts (
  tweet_id text primary key,
  author_name text,
  author_username text,
  author_avatar text,
  text text,
  media_urls text[] not null default '{}',
  posted_at timestamp with time zone,
  original_url text,
  -- Live schedule post: dashed line + "#Lumina #LuminaProject #Lumina<Group>" + media
  is_live_schedule boolean not null default false,
  -- Group tag after #Lumina, e.g. WorldEnd, FirstMyth (free text: new gens need no migration)
  schedule_group text,
  -- Mentions Mild-R / World End or a World End member (shown on the site's Lumina tab)
  is_related boolean not null default false,
  is_event boolean not null default false,
  is_lumina_news boolean not null default false,
  -- Manual hide from the site tab (the sync never sends it, so an upsert keeps it)
  site_hidden boolean not null default false,
  raw jsonb,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists lumina_x_posts_posted_at_idx
  on mild_r.lumina_x_posts (posted_at desc nulls last);

alter table mild_r.lumina_x_posts enable row level security;

-- Site tab: only related, not hidden rows, and only the columns below (no raw).
drop policy if exists "Public read related lumina_x_posts" on mild_r.lumina_x_posts;
create policy "Public read related lumina_x_posts"
  on mild_r.lumina_x_posts
  for select
  to anon, authenticated
  using (is_related and not site_hidden);

grant usage on schema mild_r to anon, authenticated, service_role;
revoke all on mild_r.lumina_x_posts from anon, authenticated;
grant select (
  tweet_id, author_name, author_username, author_avatar, text, media_urls,
  posted_at, original_url, is_live_schedule, schedule_group, is_related,
  is_event, is_lumina_news, site_hidden
) on mild_r.lumina_x_posts to anon, authenticated;
grant all on mild_r.lumina_x_posts to service_role;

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
  is_lumina_news
from mild_r.lumina_x_posts
where is_related and not site_hidden;

grant select on public.mild_r_lumina_feed to anon, authenticated;
grant all on public.mild_r_lumina_feed to service_role;

-- One row per (post, Discord room): stops repeat alerts. Internal only.
--   sent      delivered
--   failed    retried on later runs until attempts = 3
--   dry_run   trial mode: matched but not sent (never sent later)
--   seeded    existed before alerts started (never sent)
--   no_room   room's webhook secret not set at that time (never sent later)
create table if not exists mild_r.discord_post_alerts (
  source text not null check (source in ('mildr', 'lumina')),
  tweet_id text not null,
  destination text not null,
  status text not null check (status in ('sent', 'failed', 'dry_run', 'seeded', 'no_room')),
  attempts integer not null default 0,
  detail text,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now()),
  primary key (source, tweet_id, destination)
);

create index if not exists discord_post_alerts_destination_idx
  on mild_r.discord_post_alerts (destination, status);

alter table mild_r.discord_post_alerts enable row level security;
revoke all on mild_r.discord_post_alerts from anon, authenticated;
grant all on mild_r.discord_post_alerts to service_role;

drop view if exists public.mild_r_discord_post_alerts;
create view public.mild_r_discord_post_alerts
with (security_invoker = true)
as
select
  source,
  tweet_id,
  destination,
  status,
  attempts,
  detail,
  created_at,
  updated_at
from mild_r.discord_post_alerts;

revoke all on public.mild_r_discord_post_alerts from anon, authenticated;
grant all on public.mild_r_discord_post_alerts to service_role;

notify pgrst, 'reload schema';
