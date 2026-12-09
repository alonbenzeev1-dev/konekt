-- =====================================================================
--  KONEKT v2, step 4: circles at campus scale.
--  Paste into: Supabase Dashboard → SQL Editor → Run. Safe to re-run.
--  Requires: v2_foundation.sql (kinds, open circles, freeze) and everything before it.
--
--  1. get_group_members no longer returns a whole university: an OPEN circle lists the most recent 300 joiners
--     (plus you); a private room still lists everyone (up to 1000). The freeze rules are unchanged.
--  2. my_circle_counts(): the real head-count of every circle I am in, since the member list may be capped.
-- =====================================================================

-- dropped first: a function's return type cannot change in place, and a recreated function loses its grants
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
  join public.groups g   on g.id = gm.group_id
  where gm.group_id = grp
    and private.is_group_member(grp, auth.uid())
    and not private.is_blocked(auth.uid(), gm.user_id)
    -- frozen: a frozen person sees only themselves, and is not listed for others
    and (gm.user_id = auth.uid()
         or (not private.is_frozen(auth.uid())
             and not (p.frozen_manual or (p.frozen_until is not null and p.frozen_until > now()))))
    -- open circles are big: only the 300 most recent joiners are listed (and always me)
    and (not g.is_open
         or gm.user_id = auth.uid()
         or gm.user_id in (select m.user_id from public.group_members m where m.group_id = grp order by m.joined_at desc limit 300))
  order by (gm.user_id = auth.uid()) desc,
           case when g.is_open then null else gm.joined_at end asc,
           case when g.is_open then gm.joined_at end desc,
           p.first_name
  limit 1000;
$$;
revoke all on function public.get_group_members(uuid) from public, anon;
grant execute on function public.get_group_members(uuid) to authenticated;

drop function if exists public.my_circle_counts();
create function public.my_circle_counts()
returns table (group_id uuid, member_count integer)
language sql stable security definer set search_path = public
as $$
  select gm.group_id, (select count(*)::int from public.group_members x where x.group_id = gm.group_id)
    from public.group_members gm
   where gm.user_id = auth.uid();
$$;
revoke all on function public.my_circle_counts() from public, anon;
grant execute on function public.my_circle_counts() to authenticated;

notify pgrst, 'reload schema';
