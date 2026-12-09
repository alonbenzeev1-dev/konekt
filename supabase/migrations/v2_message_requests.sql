-- =====================================================================
--  KONEKT v2, step 3: message requests (one kind, 120 characters), with where you know each other from,
--  and a silent "ignore".
--  Paste into: Supabase Dashboard → SQL Editor → Run. Safe to re-run.
--  Requires: v2_foundation.sql (freeze, circles) and everything before it.
--
--  Old functions stay (send_request / respond_request), so the app that is live today keeps working.
--  The new app sends message requests with send_message_request, approves with the existing
--  respond_request (it opens the chat and posts the opening message) and ignores with ignore_request.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Where the request comes from, and a status for "ignored"
-- ---------------------------------------------------------------------
alter table public.connection_requests add column if not exists source text;
alter table public.connection_requests add column if not exists source_group_id uuid references public.groups (id) on delete set null;
alter table public.connection_requests drop constraint if exists connection_requests_source_check;
alter table public.connection_requests add constraint connection_requests_source_check check (source is null or source in ('nearby', 'circle'));
alter table public.connection_requests drop constraint if exists connection_requests_status_check;
alter table public.connection_requests add constraint connection_requests_status_check check (status in ('pending', 'accepted', 'expired', 'ignored'));

create index if not exists cr_sender_target_idx on public.connection_requests (sender_id, receiver_id, kind, created_at desc);

-- A sender never sees that they were ignored: their copy of the row disappears (the app shows "send" again,
-- and sending again changes nothing). Everything else is as before.
drop policy if exists "cr: participants read" on public.connection_requests;
create policy "cr: participants read" on public.connection_requests
  for select using (
    (receiver_id = auth.uid() and not private.is_blocked(sender_id, receiver_id))
    -- a blocked sender keeps seeing their own request "pending" until it
    -- times out naturally, so a block is indistinguishable from no answer
    or (sender_id = auth.uid() and status <> 'ignored'
        and (status = 'pending' or not private.is_blocked(sender_id, receiver_id))));

-- ---------------------------------------------------------------------
-- 2. send_message_request(target, message): the only way to start a conversation
--    - 1 to 120 characters, one pending request per person (a second one just returns the first)
--    - you must reach them from somewhere real: within 400 m of each other right now (both seen in the last
--      60 minutes, both visible), or a circle you share. That also sets the label the receiver sees
--      ("לידך עכשיו" / "ממעגל X"), so it cannot be claimed falsely from the app.
--    - not while either of you is frozen; blocked / frozen / gone all look the same: 'user unavailable'
--    - after an ignore, asking the same person again within 7 days is a quiet no-op (it looks sent)
-- ---------------------------------------------------------------------
drop function if exists public.send_message_request(uuid, text);
create function public.send_message_request(p_target uuid, p_message text)
returns public.connection_requests
language plpgsql volatile security definer set search_path = public
as $$
declare
  me   public.profiles;
  t    public.profiles;
  msg  text := btrim(coalesce(p_message, ''));
  src  text;
  grp  uuid;
  req  public.connection_requests;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_target is null or p_target = auth.uid() then raise exception 'cannot request yourself'; end if;
  if char_length(msg) not between 1 and 120 then raise exception 'bad message'; end if;
  if private.is_frozen(auth.uid()) then raise exception 'frozen'; end if;

  select * into me from public.profiles where id = auth.uid();
  select * into t  from public.profiles where id = p_target;
  if me.id is null or t.id is null or private.is_frozen(p_target) or private.is_blocked(auth.uid(), p_target) then
    raise exception 'user unavailable';
  end if;

  if exists (select 1 from public.chats c
              where c.user_a = least(auth.uid(), p_target) and c.user_b = greatest(auth.uid(), p_target)
                and c.expires_at > now()) then
    raise exception 'chat already open';
  end if;

  -- how do we know each other?
  if me.is_visible and t.is_visible
     and me.lat is not null and t.lat is not null
     and me.last_seen_at > now() - interval '60 minutes' and t.last_seen_at > now() - interval '60 minutes'
     and public.konekt_distance(me.lat, me.lng, t.lat, t.lng) <= 400 then
    src := 'nearby';
  end if;
  select a.group_id into grp
    from public.group_members a
    join public.group_members b on b.group_id = a.group_id
   where a.user_id = auth.uid() and b.user_id = p_target
   order by a.joined_at limit 1;
  if src is null and grp is not null then src := 'circle'; end if;
  if src is null then raise exception 'not reachable'; end if;

  -- ignored in the last 7 days: pretend it went through
  select * into req from public.connection_requests
   where sender_id = auth.uid() and receiver_id = p_target and kind = 'chat'
     and status = 'ignored' and created_at > now() - interval '7 days'
   order by created_at desc limit 1;
  if req.id is not null then
    req.status := 'pending';
    req.expires_at := now() + interval '2 hours';
    return req;
  end if;

  update public.connection_requests set status = 'expired'
   where sender_id = auth.uid() and receiver_id = p_target and kind = 'chat'
     and status = 'pending' and expires_at <= now();

  insert into public.connection_requests (sender_id, receiver_id, kind, message, source, source_group_id)
  values (auth.uid(), p_target, 'chat', msg, src, grp)
  on conflict (sender_id, receiver_id, kind) where status = 'pending' do nothing
  returning * into req;

  if req.id is null then
    select * into req from public.connection_requests
     where sender_id = auth.uid() and receiver_id = p_target and kind = 'chat' and status = 'pending';
  end if;
  return req;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. ignore_request(id): "התעלם". Silent: the sender gets no notice and no status change they can read.
-- ---------------------------------------------------------------------
drop function if exists public.ignore_request(uuid);
create function public.ignore_request(p_request uuid)
returns void
language plpgsql volatile security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  update public.connection_requests set status = 'ignored'
   where id = p_request and receiver_id = auth.uid() and status = 'pending';
  if not found then raise exception 'request not found or already handled'; end if;
end;
$$;

revoke all on function public.send_message_request(uuid, text) from public, anon;
revoke all on function public.ignore_request(uuid)             from public, anon;
grant execute on function public.send_message_request(uuid, text) to authenticated;
grant execute on function public.ignore_request(uuid)             to authenticated;

notify pgrst, 'reload schema';
