-- =====================================================================
--  KONEKT v2, step 1: freeze mode, 3-level proximity (no meters), 60-minute presence,
--  contact vault + explicit sharing, and starter circles.
--  Paste into: Supabase Dashboard → SQL Editor → Run. Safe to re-run.
--  Requires: supabase_schema.sql, private_groups.sql, rooms_invites.sql, current_intent.sql, campus_tags.sql.
--
--  Compatible with the app that is live today: every function keeps its name and its existing columns;
--  new behaviour only adds columns / functions. Later steps switch the app over to them.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Freeze mode: hidden and blind, existing chats untouched
--    frozen = frozen_manual, or frozen_until in the future (auto-thaws by the clock, no job needed)
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists frozen_until  timestamptz;
alter table public.profiles add column if not exists frozen_manual boolean not null default false;

-- interests are optional, 0-4 (was 3)
alter table public.profiles drop constraint if exists profiles_tags_check;
alter table public.profiles add constraint profiles_tags_check
  check (cardinality(tags) <= 4 and octet_length(array_to_string(tags, '|')) <= 220);

create or replace function private.is_frozen(uid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select p.frozen_manual or (p.frozen_until is not null and p.frozen_until > now())
                     from public.profiles p where p.id = uid), false);
$$;
revoke all on function private.is_frozen(uuid) from public, anon;

-- set_freeze('off' | 'timed' | 'manual'): timed = 4 hours, thaws by itself; manual = until you switch it off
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
         frozen_manual = (p_mode = 'manual')
   where id = auth.uid();
  if not found then raise exception 'no profile'; end if;
  return query select p.frozen_until, p.frozen_manual from public.profiles p where p.id = auth.uid();
end;
$$;
revoke all on function public.set_freeze(text) from public, anon;
grant execute on function public.set_freeze(text) to authenticated;

-- ---------------------------------------------------------------------
-- 2. get_nearby_users: three proximity levels, never a distance
--    proximity 1 = right next to you (<=60 m), 2 = same building / area (<=150 m), 3 = on campus (<=400 m)
--    distance_m is kept for the current app, but it is now one fixed value per level (30 / 100 / 250):
--    nothing finer than the level ever leaves the server, and the order inside a level is by recency.
--    Presence memory is 60 minutes; the app reports a position when it opens or refreshes, so the viewer
--    only needs to have been seen inside that window (the 150 m check against my stored position stays).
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
  shared_circles text[]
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
         s.mins, s.prox, s.circles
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
                        order by g.name limit 3) c), '{}') as circles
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

-- "a bit further": 400 m - 2 km, a number only; same windows and freeze rules
create or replace function public.get_campus_count(user_lat double precision, user_lng double precision)
returns int
language plpgsql stable security definer set search_path = public
as $$
declare
  me   public.profiles;
  dlat double precision := 2000 / 111320.0;
  dlng double precision;
  n    int;
begin
  select * into me from public.profiles p where p.id = auth.uid();
  if me.id is null or not me.is_visible or private.is_frozen(me.id) or me.lat is null
     or me.last_seen_at < now() - interval '60 minutes'
     or public.konekt_distance(me.lat, me.lng, user_lat, user_lng) > 150 then
    return 0;
  end if;
  dlng := 2000 / (111320.0 * greatest(cos(radians(user_lat)), 0.01));

  select count(*) into n
  from public.profiles p
  where p.is_visible
    and not (p.frozen_manual or (p.frozen_until is not null and p.frozen_until > now()))
    and p.id <> me.id
    and p.lat is not null
    and p.last_seen_at > now() - interval '60 minutes'
    and p.lat between user_lat - dlat and user_lat + dlat
    and p.lng between user_lng - dlng and user_lng + dlng
    and public.konekt_distance(user_lat, user_lng, p.lat, p.lng) between 400 and 2000
    and not private.is_blocked(me.id, p.id);
  return n;
end;
$$;

-- coordinates are wiped 60 minutes after the last position report
create or replace function public.konekt_cleanup()
returns void
language sql security definer set search_path = public
as $$
  update public.connection_requests set status = 'expired'
   where status = 'pending' and expires_at <= now();
  delete from public.chats where expires_at <= now();
  update public.profiles set lat = null, lng = null
   where lat is not null and last_seen_at < now() - interval '60 minutes';
  delete from public.connection_requests
   where status <> 'pending' and created_at < now() - interval '7 days';
$$;

-- ---------------------------------------------------------------------
-- 3. Freeze rules in the places people reach each other
-- ---------------------------------------------------------------------
-- circles: a frozen person sees only themselves (no discovery) and is not listed for others
-- (dropped first: the return columns of an older copy differ, and Postgres refuses to change a return type in place)
drop function if exists public.get_group_members(uuid);
create function public.get_group_members(grp uuid)
returns table (
  member_id        uuid,
  first_name       text,
  headline         text,
  avatar_url       text,
  current_intent   text,
  share_socials    boolean,
  share_instagram  boolean,
  linkedin_url     text,
  instagram_handle text
)
language sql stable security definer set search_path = public
as $$
  select gm.user_id, p.first_name, p.headline, p.avatar_url,
         case when p.current_intent_at > now() - interval '8 hours' then p.current_intent end,
         gm.share_socials, gm.share_instagram,
         case when gm.share_socials   then p.linkedin_url end,
         case when gm.share_instagram then p.instagram_handle end
  from public.group_members gm
  join public.profiles p on p.id = gm.user_id
  where gm.group_id = grp
    and private.is_group_member(grp, auth.uid())
    and not private.is_blocked(auth.uid(), gm.user_id)
    and (gm.user_id = auth.uid()
         or (not private.is_frozen(auth.uid())
             and not (p.frozen_manual or (p.frozen_until is not null and p.frozen_until > now()))))
  order by gm.joined_at, p.first_name;
$$;
-- a dropped-and-recreated function starts with default privileges: close it to anon again, as before
revoke all on function public.get_group_members(uuid) from public, anon;
grant execute on function public.get_group_members(uuid) to authenticated;

-- requests: neither side may be frozen ('frozen' for me, the usual 'user unavailable' for them, so nothing leaks)
drop function if exists public.send_request(uuid, text, text);
create function public.send_request(target uuid, req_kind text, first_message text default null)
returns public.connection_requests
language plpgsql volatile security definer set search_path = public
as $$
declare
  t   public.profiles;
  req public.connection_requests;
  msg text := nullif(btrim(first_message), '');
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if target = auth.uid() then raise exception 'cannot request yourself'; end if;
  if req_kind not in ('linkedin', 'instagram', 'chat') then raise exception 'bad kind'; end if;
  if private.is_frozen(auth.uid()) then raise exception 'frozen'; end if;

  select * into t from public.profiles where id = target;
  -- Same error for "blocked", "frozen" and "gone" so none of them is visible to the sender.
  if t.id is null or not t.is_visible or private.is_frozen(target) or private.is_blocked(auth.uid(), target) then
    raise exception 'user unavailable';
  end if;

  if req_kind = 'linkedin'  and t.linkedin_url is null     then raise exception 'no linkedin'; end if;
  if req_kind = 'instagram' and t.instagram_handle is null then raise exception 'no instagram'; end if;
  if req_kind = 'chat' then
    if msg is null then raise exception 'first message required'; end if;
    msg := left(msg, 500);
    if exists (select 1 from public.chats c
               where c.user_a = least(auth.uid(), target) and c.user_b = greatest(auth.uid(), target)
                 and c.expires_at > now()) then
      raise exception 'chat already open';
    end if;
  else
    msg := null;
  end if;

  update public.connection_requests set status = 'expired'
   where sender_id = auth.uid() and receiver_id = target and kind = req_kind
     and status = 'pending' and expires_at <= now();

  insert into public.connection_requests (sender_id, receiver_id, kind, message)
  values (auth.uid(), target, req_kind, msg)
  on conflict (sender_id, receiver_id, kind) where status = 'pending' do nothing
  returning * into req;

  if req.id is null then
    select * into req from public.connection_requests
     where sender_id = auth.uid() and receiver_id = target and kind = req_kind and status = 'pending';
  end if;
  return req;
end;
$$;
revoke all on function public.send_request(uuid, text, text) from public, anon;
grant execute on function public.send_request(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Contact vault: LinkedIn, Instagram and phone, private to their owner
--    Nobody else can read a row. Another person gets a value only through get_shared_contacts, after the
--    owner pressed "share" inside an open chat with them (share_contacts).
-- ---------------------------------------------------------------------
create table if not exists public.contact_vault (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  linkedin_url     text check (linkedin_url is null or linkedin_url ~* '^https://www\.linkedin\.com/in/[^/?#]+$'),
  instagram_handle text check (instagram_handle is null or instagram_handle ~ '^[A-Za-z0-9._]{1,30}$'),
  phone            text check (phone is null or phone ~ '^\+?[0-9]{7,15}$'),
  updated_at       timestamptz not null default now()
);

alter table public.contact_vault enable row level security;
drop policy if exists "vault: select own" on public.contact_vault;
drop policy if exists "vault: insert own" on public.contact_vault;
drop policy if exists "vault: update own" on public.contact_vault;
drop policy if exists "vault: delete own" on public.contact_vault;
create policy "vault: select own" on public.contact_vault for select to authenticated using (user_id = auth.uid());
create policy "vault: insert own" on public.contact_vault for insert to authenticated with check (user_id = auth.uid());
create policy "vault: update own" on public.contact_vault for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "vault: delete own" on public.contact_vault for delete to authenticated using (user_id = auth.uid());
revoke all on public.contact_vault from anon, authenticated;
grant select, insert, update, delete on public.contact_vault to authenticated;

-- one-time copy of what people already saved on their profile
insert into public.contact_vault (user_id, linkedin_url, instagram_handle)
select p.id, p.linkedin_url, p.instagram_handle
  from public.profiles p
 where p.linkedin_url is not null or p.instagram_handle is not null
on conflict (user_id) do nothing;

-- Both directions stay in step while the live app still reads / writes the profile columns
-- (the `is distinct from` guards end the loop). Phone has no profile column.
create or replace function private.vault_from_profile()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.linkedin_url is not null or new.instagram_handle is not null
     or exists (select 1 from public.contact_vault v where v.user_id = new.id) then
    insert into public.contact_vault (user_id, linkedin_url, instagram_handle)
    values (new.id, new.linkedin_url, new.instagram_handle)
    on conflict (user_id) do update
      set linkedin_url = excluded.linkedin_url, instagram_handle = excluded.instagram_handle, updated_at = now()
      where public.contact_vault.linkedin_url is distinct from excluded.linkedin_url
         or public.contact_vault.instagram_handle is distinct from excluded.instagram_handle;
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_to_vault on public.profiles;
create trigger profiles_to_vault
  after insert or update of linkedin_url, instagram_handle on public.profiles
  for each row execute function private.vault_from_profile();

-- AFTER the vault row exists (a BEFORE trigger would let the profile trigger insert the same key first)
create or replace function private.profile_from_vault()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.profiles p
     set linkedin_url = new.linkedin_url, instagram_handle = new.instagram_handle
   where p.id = new.user_id
     and (p.linkedin_url is distinct from new.linkedin_url or p.instagram_handle is distinct from new.instagram_handle);
  return null;
end;
$$;
drop trigger if exists vault_to_profile on public.contact_vault;
create trigger vault_to_profile
  after insert or update of linkedin_url, instagram_handle on public.contact_vault
  for each row execute function private.profile_from_vault();

create or replace function private.touch_vault()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists vault_touch on public.contact_vault;
create trigger vault_touch
  before update on public.contact_vault
  for each row execute function private.touch_vault();

-- what one person chose to show another (names of fields only; values stay in the vault)
create table if not exists public.contact_shares (
  sharer    uuid not null references public.profiles (id) on delete cascade,
  recipient uuid not null references public.profiles (id) on delete cascade,
  fields    text[] not null,
  shared_at timestamptz not null default now(),
  primary key (sharer, recipient),
  check (sharer <> recipient),
  check (cardinality(fields) between 1 and 3 and fields <@ array['linkedin', 'instagram', 'phone'])
);
alter table public.contact_shares enable row level security;
revoke all on public.contact_shares from anon, authenticated; -- no policies: only the functions below touch it

drop function if exists public.share_contacts(uuid, text[]);
drop function if exists public.unshare_contacts(uuid);
drop function if exists public.get_shared_contacts(uuid);
drop function if exists public.contact_share_status(uuid);

-- share_contacts(other person, fields) — only inside an open chat with them; pressing it again changes the selection
create function public.share_contacts(p_other uuid, p_fields text[])
returns text[]
language plpgsql volatile security definer set search_path = public
as $$
declare
  f    text[];
  v    public.contact_vault;
  want text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_other is null or p_other = auth.uid() or private.is_blocked(auth.uid(), p_other) then
    raise exception 'user unavailable';
  end if;
  if not exists (select 1 from public.chats c
                  where c.user_a = least(auth.uid(), p_other) and c.user_b = greatest(auth.uid(), p_other)
                    and c.expires_at > now()) then
    raise exception 'no open chat';
  end if;

  select coalesce(array_agg(distinct x order by x), '{}') into f from unnest(coalesce(p_fields, '{}')) as t(x);
  if cardinality(f) = 0 or not (f <@ array['linkedin', 'instagram', 'phone']) then raise exception 'bad fields'; end if;

  select * into v from public.contact_vault where user_id = auth.uid();
  foreach want in array f loop
    if v.user_id is null
       or (want = 'linkedin'  and v.linkedin_url is null)
       or (want = 'instagram' and v.instagram_handle is null)
       or (want = 'phone'     and v.phone is null) then
      raise exception 'missing contact: %', want;
    end if;
  end loop;

  insert into public.contact_shares (sharer, recipient, fields)
  values (auth.uid(), p_other, f)
  on conflict (sharer, recipient) do update set fields = excluded.fields, shared_at = now();
  return f;
end;
$$;

-- stop sharing with that person
create function public.unshare_contacts(p_other uuid)
returns void
language plpgsql volatile security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from public.contact_shares where sharer = auth.uid() and recipient = p_other;
end;
$$;

-- what that person shared with me (nothing unless they did)
create function public.get_shared_contacts(p_other uuid)
returns table (linkedin_url text, instagram_handle text, phone text, shared_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select case when 'linkedin'  = any(s.fields) then v.linkedin_url end,
         case when 'instagram' = any(s.fields) then v.instagram_handle end,
         case when 'phone'     = any(s.fields) then v.phone end,
         s.shared_at
    from public.contact_shares s
    join public.contact_vault v on v.user_id = s.sharer
   where s.sharer = p_other and s.recipient = auth.uid()
     and not private.is_blocked(auth.uid(), p_other);
$$;

-- for the share button: which fields have I shared with them, and which have they shared with me
create function public.contact_share_status(p_other uuid)
returns table (mine text[], theirs text[])
language sql stable security definer set search_path = public
as $$
  select coalesce((select s.fields from public.contact_shares s where s.sharer = auth.uid() and s.recipient = p_other), '{}'),
         case when private.is_blocked(auth.uid(), p_other) then '{}'::text[]
              else coalesce((select s.fields from public.contact_shares s where s.sharer = p_other and s.recipient = auth.uid()), '{}') end;
$$;

revoke all on function public.share_contacts(uuid, text[])   from public, anon;
revoke all on function public.unshare_contacts(uuid)         from public, anon;
revoke all on function public.get_shared_contacts(uuid)      from public, anon;
revoke all on function public.contact_share_status(uuid)     from public, anon;
grant execute on function public.share_contacts(uuid, text[])  to authenticated;
grant execute on function public.unshare_contacts(uuid)        to authenticated;
grant execute on function public.get_shared_contacts(uuid)     to authenticated;
grant execute on function public.contact_share_status(uuid)    to authenticated;

-- ---------------------------------------------------------------------
-- 5. Circles: rooms grow a kind, an optional entry code for a place (?space=<code>) and open circles anyone can join
-- ---------------------------------------------------------------------
alter table public.groups add column if not exists kind        text    not null default 'room';
alter table public.groups add column if not exists space_code  text;
alter table public.groups add column if not exists is_open     boolean not null default false;
alter table public.groups add column if not exists max_members int     not null default 200;
alter table public.groups drop constraint if exists groups_kind_check;
alter table public.groups add constraint groups_kind_check check (kind in ('room', 'university', 'faculty', 'club', 'interest', 'event'));
alter table public.groups drop constraint if exists groups_space_code_check;
alter table public.groups add constraint groups_space_code_check check (space_code is null or space_code ~ '^[a-z0-9-]{2,40}$');
create unique index if not exists groups_space_code_key on public.groups (space_code) where space_code is not null;

-- Starter circles for Tel Aviv University. Edit the names in the table afterwards if you like: re-running leaves existing rows alone.
insert into public.groups (id, name, description, kind, is_open, space_code, max_members, created_by) values
  ('7ac00000-0000-4000-8000-000000000001', 'אוניברסיטת תל אביב',        'כל הסטודנטים והסטודנטיות של האוניברסיטה',      'university', true, 'tau', 20000, null),
  ('7ac00000-0000-4000-8000-000000000011', 'הנדסה',                     'פקולטה להנדסה',                                'faculty',    true, null,  5000, null),
  ('7ac00000-0000-4000-8000-000000000012', 'מדעים מדויקים ומדעי המחשב', 'מדעי המחשב, מתמטיקה, פיזיקה, כימיה וסטטיסטיקה', 'faculty',   true, null,  5000, null),
  ('7ac00000-0000-4000-8000-000000000013', 'מדעי החיים',                 'פקולטה למדעי החיים',                           'faculty',    true, null,  5000, null),
  ('7ac00000-0000-4000-8000-000000000014', 'רפואה ובריאות',             'רפואה, סיעוד ומקצועות הבריאות',                'faculty',    true, null,  5000, null),
  ('7ac00000-0000-4000-8000-000000000015', 'משפטים',                    'הפקולטה למשפטים',                              'faculty',    true, null,  5000, null),
  ('7ac00000-0000-4000-8000-000000000016', 'ניהול וכלכלה',              'ניהול, כלכלה ומנהל עסקים',                     'faculty',    true, null,  5000, null),
  ('7ac00000-0000-4000-8000-000000000017', 'מדעי החברה',                'פסיכולוגיה, סוציולוגיה, תקשורת ועוד',          'faculty',    true, null,  5000, null),
  ('7ac00000-0000-4000-8000-000000000018', 'מדעי הרוח',                 'הפקולטה למדעי הרוח',                           'faculty',    true, null,  5000, null),
  ('7ac00000-0000-4000-8000-000000000019', 'אמנויות',                   'אמנויות, קולנוע ותיאטרון',                     'faculty',    true, null,  5000, null),
  ('7ac00000-0000-4000-8000-000000000021', 'יזמות וסטארטאפים',          'רעיונות, שותפים ונטוורקינג',                   'club',       true, null,  5000, null),
  ('7ac00000-0000-4000-8000-000000000022', 'האקתונים ופיתוח',           'מי בונה מה, ומי מחפש צוות',                    'interest',   true, null,  5000, null),
  ('7ac00000-0000-4000-8000-000000000023', 'לומדים יחד',                'שותפים ללמידה, ספרייה וקפה בהפסקה',            'interest',   true, null,  5000, null),
  ('7ac00000-0000-4000-8000-000000000024', 'ריצה וספורט',               'ריצות ערב, משחקים ואימונים',                   'interest',   true, null,  5000, null)
on conflict (id) do nothing;

drop function if exists public.list_open_circles();
drop function if exists public.resolve_space(text);
drop function if exists public.join_circle(uuid);
drop function if exists public.join_space(text);

-- the circles anyone can join, with head-counts (a frozen person gets none: discovery is locked while frozen)
create function public.list_open_circles()
returns table (id uuid, name text, description text, kind text, space_code text, member_count integer, is_member boolean)
language sql stable security definer set search_path = public
as $$
  select g.id, g.name, g.description, g.kind, g.space_code,
         (select count(*)::int from public.group_members m where m.group_id = g.id),
         private.is_group_member(g.id, auth.uid())
    from public.groups g
   where g.is_open
     and auth.uid() is not null
     and not private.is_frozen(auth.uid())
   order by case g.kind when 'university' then 0 when 'faculty' then 1 when 'club' then 2 else 3 end, g.name;
$$;

-- what a place code (?space=<code>) leads to, before joining
create function public.resolve_space(p_code text)
returns table (id uuid, name text, description text, kind text, member_count integer, already_member boolean, locked boolean)
language sql stable security definer set search_path = public
as $$
  select g.id, g.name, g.description, g.kind,
         (select count(*)::int from public.group_members m where m.group_id = g.id),
         private.is_group_member(g.id, auth.uid()),
         g.invites_locked
    from public.groups g
   where auth.uid() is not null and g.space_code = lower(btrim(p_code));
$$;

-- join an open circle by id
create function public.join_circle(p_group uuid)
returns public.groups
language plpgsql volatile security definer set search_path = public
as $$
declare
  g   public.groups;
  cnt int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'no profile'; end if;
  if private.is_frozen(auth.uid()) then raise exception 'frozen'; end if;
  select * into g from public.groups where id = p_group and is_open for update;
  if g.id is null then raise exception 'circle not found'; end if;
  if not private.is_group_member(g.id, auth.uid()) then
    if g.invites_locked then raise exception 'invites locked'; end if;
    select count(*) into cnt from public.group_members where group_id = g.id;
    if cnt >= g.max_members then raise exception 'too many members'; end if;
    insert into public.group_members (group_id, user_id) values (g.id, auth.uid()) on conflict do nothing;
  end if;
  return g;
end;
$$;

-- join through a place code
create function public.join_space(p_code text)
returns public.groups
language plpgsql volatile security definer set search_path = public
as $$
declare
  g   public.groups;
  cnt int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'no profile'; end if;
  if private.is_frozen(auth.uid()) then raise exception 'frozen'; end if;
  select * into g from public.groups where space_code = lower(btrim(p_code)) for update;
  if g.id is null then raise exception 'space not found'; end if;
  if not private.is_group_member(g.id, auth.uid()) then
    if g.invites_locked then raise exception 'invites locked'; end if;
    select count(*) into cnt from public.group_members where group_id = g.id;
    if cnt >= g.max_members then raise exception 'too many members'; end if;
    insert into public.group_members (group_id, user_id) values (g.id, auth.uid()) on conflict do nothing;
  end if;
  return g;
end;
$$;

revoke all on function public.list_open_circles()    from public, anon;
revoke all on function public.resolve_space(text)    from public, anon;
revoke all on function public.join_circle(uuid)      from public, anon;
revoke all on function public.join_space(text)       from public, anon;
grant execute on function public.list_open_circles() to authenticated;
grant execute on function public.resolve_space(text) to authenticated;
grant execute on function public.join_circle(uuid)   to authenticated;
grant execute on function public.join_space(text)    to authenticated;

notify pgrst, 'reload schema';
