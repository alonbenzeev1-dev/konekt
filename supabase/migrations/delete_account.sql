-- =====================================================================
--  KONEKT — self-service account deletion: delete_own_account().
--  Paste into: Supabase Dashboard → SQL Editor → Run. Safe to re-run.
--  Requires: supabase_schema.sql. Works with or without the rooms / reactions migrations.
--
--  Deleting the auth.users row cascades (every foreign key already says ON DELETE CASCADE) to:
--    profiles (name, photo link, headline, status, tags, LinkedIn / Instagram, last position),
--    connection_requests, blocks, chats and their messages (the other person loses that chat too),
--    chat_reads, push_subscriptions, group_members, group_messages sent by this person,
--    message_reactions, group_poll_votes.
--  Kept on purpose: rooms this person created while others are still in them (the creator link is
--  cleared, the room goes on) and polls they created (creator link cleared).
--  Not done here: the photo FILE in Storage (Supabase blocks direct SQL deletes on storage.objects),
--  so the app removes <uid>/* through the Storage API right before calling this function.
-- =====================================================================

drop function if exists public.delete_own_account();
create function public.delete_own_account()
returns void
language plpgsql volatile security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not authenticated'; end if;

  -- free-text feedback may contain personal details: delete it instead of leaving it anonymised
  if to_regclass('public.feedback') is not null then
    delete from public.feedback where user_id = uid;
  end if;

  -- rooms only this person is in: they go with them
  if to_regclass('public.groups') is not null and to_regclass('public.group_members') is not null then
    delete from public.groups g
     where exists     (select 1 from public.group_members m where m.group_id = g.id and m.user_id = uid)
       and not exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id <> uid);
  end if;

  -- the account itself; everything listed above cascades from here
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

notify pgrst, 'reload schema';
