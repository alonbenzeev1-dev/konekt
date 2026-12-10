-- =====================================================================
--  KONEKT v2, step 5: "פתוח לפעילות" (2-hour activity pill) and a clean freeze.
--  Paste into: Supabase Dashboard → SQL Editor → Run. Safe to re-run.
--  Requires: v2_foundation.sql (freeze, proximity levels) and everything before it.
--
--  1. profiles.open_activity / open_activity_until + set_open_activity(): one quick pill, valid for 2 hours.
--  2. get_nearby_users also returns open_activity (only while it is still valid).
--  3. Freeze replaces the old "visible" switch: anyone who had hidden themselves becomes manually frozen,
--     and thawing (set_freeze 'off') also makes sure they are visible again.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. The activity pill
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists open_activity       text;
alter table public.profiles add column if not exists open_activity_until timestamptz;
alter table public.profiles drop constraint if exists profiles_open_activity_check;
alter table public.profiles add constraint profiles_open_activity_check
  check (open_activity is null or open_activity in ('coffee', 'study', 'run', 'lunch', 'partner'));

-- set_open_activity('coffee' | 'study' | 'run' | 'lunch' | 'partner' | NULL / 'off'): on for 2 hours, off at once. Not while frozen.
drop function if exists public.set_open_activity(text);
create function public.set_open_activity(p_activity text)
returns table (open_activity text, open_activity_until timestamptz)
language plpgsql volatile security definer set search_path = public
as $$
declare
  want boolean := p_activity in ('coffee', 'study', 'run', 'lunch', 'partner');
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_activity is not null and p_activity <> 'off' and not want then raise exception 'bad activity'; end if;
  if want and private.is_frozen(auth.uid()) then raise exception 'frozen'; end if;
  update public.profiles
     set open_activity       = case when want then p_activity end,
         open_activity_until = case when want then now() + interval '2 hours' end
   where id = auth.uid();
  if not found then raise exception 'no profile'; end if;
  return query select p.open_activity, p.open_activity_until from public.profiles p where p.id = auth.uid();
end;
$$;
revoke all on function public.set_open_activity(text) from public, anon;
grant execute on function public.set_open_activity(text) to authenticated;

-- ---------------------------------------------------------------------
-- 2. get_nearby_users: the same as before (3 proximity levels, 60 minutes, freeze) plus open_activity
-- ---------------------------------------------------------------------
drop function if exists public.get_nearby_users(double precision, double precision, double precision);
create function public.get_nearby_users(
  user_lat double precision,
  user_lng double precision,
  radius_meters double precision default 400
)
returns table (
  id             uuid,
  first_name     text,
  headline       text,
  avatar_url     text,
  tags           text[],
  current_intent text,
  has_linkedin   boolean,
  has_instagram  boolean,
  distance_m     int,
  active_minutes int,
  proximity      smallint,
  shared_circles text[],
  open_activity  text
)
language plpgsql stable security definer set search_path = public
as $$
declare
  me   public.profiles;
  r    double precision := least(coalesce(radius_meters, 400), 400);
  dlat double precision;
  dlng double precision;
begin
  select * into me from public.profiles p where p.id = auth.uid();
  if me.id is null or not me.is_visible or private.is_frozen(me.id) or me.lat is null
     or me.last_seen_at < now() - interval '60 minutes'
     or public.konekt_distance(me.lat, me.lng, user_lat, user_lng) > 150 then
    return;
  end if;

  dlat := r / 111320.0;
  dlng := r / (111320.0 * greatest(cos(radians(user_lat)), 0.01));

  return query
  select s.id, s.first_name, s.headline, s.avatar_url, s.tags, s.intent, s.li, s.ig,
         (case s.prox when 1 then 30 when 2 then 100 else 250 end)::int,
         s.mins, s.prox, s.circles, s.act
  from (
    select p.id, p.first_name, p.headline, p.avatar_url, p.tags,
           case when p.current_intent_at > now() - interval '8 hours' then p.current_intent end as intent,
           (p.linkedin_url is not null) as li, (p.instagram_handle is not null) as ig,
           greatest(floor(extract(epoch from (now() - p.last_seen_at)) / 60), 0)::int as mins,
           (case when d.m <= 60 then 1 when d.m <= 150 then 2 else 3 end)::smallint as prox,
           d.m,
           coalesce((select array_agg(c.name) from (
                       select g.name
                         from public.group_members a
                         join public.group_members b on b.group_id = a.group_id
                         join public.groups g on g.id = a.group_id
                        where a.user_id = me.id and b.user_id = p.id
                        order by g.name limit 3) c), '{}') as circles,
           case when p.open_activity_until > now() then p.open_activity end as act
    from public.profiles p
    cross join lateral (select public.konekt_distance(user_lat, user_lng, p.lat, p.lng) as m) d
    where p.is_visible
      and not (p.frozen_manual or (p.frozen_until is not null and p.frozen_until > now()))
      and p.id <> me.id
      and p.lat is not null
      and p.last_seen_at > now() - interval '60 minutes'
      and p.lat between user_lat - dlat and user_lat + dlat
      and p.lng between user_lng - dlng and user_lng + dlng
      and not private.is_blocked(me.id, p.id)
  ) s
  where s.m <= r
  order by (s.mins > 10), s.prox, s.mins, s.id
  limit 100;
end;
$$;
revoke all on function public.get_nearby_users(double precision, double precision, double precision) from public, anon;
grant execute on function public.get_nearby_users(double precision, double precision, double precision) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Freeze replaces "visible"
--    People who had switched themselves off become manually frozen (same effect, and a clear way back).
--    set_freeze('off') now also makes sure the profile is visible.
-- ---------------------------------------------------------------------
update public.profiles set frozen_manual = true, is_visible = true where is_visible = false and not frozen_manual;

drop function if exists public.set_freeze(text);
create function public.set_freeze(p_mode text)
returns table (frozen_until timestamptz, frozen_manual boolean)
language plpgsql volatile security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_mode not in ('off', 'timed', 'manual') then raise exception 'bad mode'; end if;
  update public.profiles
     set frozen_until  = case when p_mode = 'timed' then now() + interval '4 hours' end,
         frozen_manual = (p_mode = 'manual'),
         is_visible    = case when p_mode = 'off' then true else is_visible end,
         -- a frozen person is not "open for activity"
         open_activity       = case when p_mode = 'off' then open_activity else null end,
         open_activity_until = case when p_mode = 'off' then open_activity_until else null end
   where id = auth.uid();
  if not found then raise exception 'no profile'; end if;
  return query select p.frozen_until, p.frozen_manual from public.profiles p where p.id = auth.uid();
end;
$$;
revoke all on function public.set_freeze(text) from public, anon;
grant execute on function public.set_freeze(text) to authenticated;

notify pgrst, 'reload schema';
