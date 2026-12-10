# Konekt

Proximity networking PWA (Hebrew, RTL): see who is within 400 m (active in the last 60 min), then request a chat, LinkedIn or Instagram.

## Stack
React 19 + TypeScript (strict) + Vite 6 + Tailwind 4, lucide-react icons, Supabase (Postgres/RLS, Realtime, Storage, Edge Functions). Deployed on Vercel from `main`.
Commands: `npm run dev`, `npm run build` (`tsc -b && vite build`; must be clean before pushing).

## Layout
- `src/App.tsx` boot/auth flow and tab shell
- `src/screens/` Radar (nearby + person sheet), CirclesScreen (my rooms / circles), ChatsScreen (message requests + 1-on-1 chats), Chat (with the share-contacts bar), GroupChat, Profile, CompleteProfile, Welcome. Tabs: סביבי, מעגלים, צ׳אטים, פרופיל.
- `src/hooks/` useInbox (requests/chats/messages + Realtime), useNearby, usePresence, useConnectionLink
- `src/lib/` supabase client, types, social helpers, profile helpers
- `supabase_schema.sql` full schema, RLS and RPCs (paste into SQL Editor; safe to re-run)
- `supabase/migrations/private_groups.sql` private groups (groups, group_members, group_messages + RPCs); apply after the main schema
- `supabase/migrations/read_state.sql` server-side read state: group_members.last_read_at, chat_reads, mark_chat_read / mark_group_read
- `supabase/migrations/mutual_approval.sql` respond_request(request_id, accept, share_back)
- `supabase/migrations/rooms_invites.sql` groups become rooms: description + place, invite_code (QR / ?join=<code>), 200 members, LinkedIn cards (share_linkedin_in_group), separate share_instagram
- `supabase/migrations/chat_engagement.sql` message_reactions (direct + room, one per person), quick polls (group_polls / options / votes), groups.pinned_message_id, realtime publication; all writes via RPCs (react_to_message, create_group_poll, vote_group_poll, pin_group_message)
- `supabase/migrations/wave1_radar_invites.sql` get_nearby_users (400 m, 45 min, active_minutes), get_campus_count (400 m-2 km), konekt_cleanup (wipes coordinates after 45 min), groups.invites_locked + reset_group_invite / set_group_invites_locked, preview/join respect the lock
- `supabase/migrations/wave2_chat_indexes.sql` indexes on the RLS / filter columns (chats, messages, rooms, reactions, votes, radar) + realtime publication re-assert
- `supabase/migrations/delete_account.sql` delete_own_account() (deletes auth.users; everything cascades). The app removes the photo files through the Storage API first.
- `supabase/migrations/v2_foundation.sql` v2 step 1: freeze mode (set_freeze, profiles.frozen_until / frozen_manual, hidden + blind, chats stay), get_nearby_users with proximity 1-3 + shared_circles (never meters, 60 min window), contact_vault + share_contacts / get_shared_contacts (a value leaves the vault only after the owner shares it inside an open chat), circles (groups.kind / space_code / is_open, starter TAU circles, list_open_circles / join_circle / join_space / resolve_space)
- `supabase/migrations/v2_message_requests.sql` v2 step 3: send_message_request (1-120 chars, server decides "nearby" vs "circle" source, must be within 400 m or share a circle), ignore_request (silent: the sender's row disappears), connection_requests.source / source_group_id / status 'ignored'
- `supabase/migrations/v2_circles.sql` v2 step 4: get_group_members caps an OPEN circle at its 300 most recent joiners (+ me), my_circle_counts() gives the real head-counts
- `supabase/migrations/v2_activity.sql` v2 step 5: profiles.open_activity (+ _until) and set_open_activity (one pill from a fixed list, 2 hours, not while frozen), get_nearby_users returns open_activity, set_freeze('off') also sets is_visible, people who had hidden themselves become manually frozen
- `supabase/migrations/current_intent.sql` profiles.current_intent (+ current_intent_at set by a trigger); get_nearby_users / get_group_members / get_public_profiles return it while fresh (8 h)
- `supabase/migrations/campus_tags.sql` profiles.tags (max 3) + get_nearby_users returning tags
- `supabase/functions/` import-avatar, send-push (Web Push; replaces the old `push`)
- `supabase/migrations/push_subscriptions.sql` push_subscriptions (RLS own rows) + save_push_subscription RPC

## סביבי and freeze (v2)
- Location is read ONCE per open / return to the foreground / refresh (button or pull down): usePresence has no watchPosition and no heartbeat; the server remembers the position 60 minutes. Header (SpaceHeader): the active space (the campus, or a room joined with a code), "updated N minutes ago", refresh, code entry (CodeJoinSheet: place code, invite code, or a pasted link). `?space=<code>` (lib/space.ts) joins a place (resolve_space / join_space) and makes it the active space; the radar then has a "בחדר" filter.
- "פתוח לפעילות" (ActivityPills): one pill from lib/activity.ts (keys stored by the server), 2 hours, shown on cards and counted like a live status in ranking.
- Freeze (FreezeCard in Profile) replaced the old visible switch: "פעיל" / "מוקפא" for 4 hours (thaws by the clock) or until thawed by hand. Frozen = hidden from others and locked for me (radar lock card, circle discovery lock, no new requests; chats stay). `visible` in App = is_visible && !frozen.

## Circles (v2)
- מעגלים tab: my circles as a horizontal row of cards, then open circles to join (list_open_circles / join_circle: the university, faculties, clubs, interests seeded by v2_foundation.sql). A frozen person sees a lock card with a one-tap thaw (set_freeze 'off').
- Inside a circle (GroupChat): two tabs, פורום (the existing message stream, polls, reactions, pins) and חברי המעגל (CircleMembers: people near me first with a "לידך עכשיו" mark from the radar list, a "בקשת שיחה" button on everyone, QR / add / leave). Tapping a sender's avatar in the forum opens the same 120-character request (MessageRequestSheet). The forum is not threaded yet: it is a stream.
- Big open circles list only the latest 300 members; the real count comes from my_circle_counts(). Messages of a big circle all reach every member (no paging yet).

## Message requests (v2) and contact sharing
- One kind of request: a message of up to 120 characters (the only way to start a conversation). The receiver sees who, where from ("לידך עכשיו" / "ממעגל X", computed by the server) and the message, and answers "אשר ופתח שיחה" (respond_request, opens a 24 h chat) or "התעלם" (ignore_request: silent; the sender's request vanishes on their side, asking again within 7 days is a no-op).
- LinkedIn / Instagram / phone are shared only with the "שתף פרטי קשר" bar inside an open chat (ContactsBar, share_contacts / get_shared_contacts), field by field, revocable. The old linkedin / instagram request kinds and the Requests screen are gone from the app (the SQL functions remain for old clients).

## Request logic (legacy, one-way, 48h)
- Other users' profile rows are never readable (RLS: own row only). Everything goes through SECURITY DEFINER RPCs.
- `send_request(target, kind)` creates a request (pending for 2 h). The receiver approves with `respond_request`.
- Approval is ONE-WAY by default: only the sender can fetch the receiver's link, via `get_connection_link(request_id)`.
- "אשר ושתף גם את שלי" = `respond_request(..., share_back := true)`: also records an already-approved request from the approver to the requester (if they have that link), so both can open each other's link. Requesters are told this on the send sheet.
- To get the other person's link back, the receiver must send their own request ("בקש גם ... חזרה" on the Inbox link card).
- The client loads only the last 48 h of requests, so approved links older than that disappear from the UI.
- Blocks are mutual, permanent and silent.

## Radar
- Main list: 400 m, last seen within 60 min (v2_foundation.sql; the server sends a 3-level proximity, never a distance). "קצת יותר רחוק" = 400 m to 2 km (a count only). Cards show a label, never meters: <=60 m "ממש לידך", <=150 m "בבניין / באזור", else "בקמפוס"; plus "פעיל עכשיו" (<=10 min) or "לפני X דק׳". Constants: RADIUS_M / CAMPUS_RADIUS_M in useNearby.ts; the 400 and 60 live in v2_foundation.sql.

- Ranking (src/lib/ranking.ts, client-side): status +20 (+10 if it shares a keyword with mine), shared room +15, proximity 30 (flat to 60 m, 20 at 150, 5 at 400), freshness 20 (flat to 10 min, 0 at 60). Radar tiers: "במוקד עכשיו" (top 5 with a status or shared room, rich cards), filter pills, compact rows for the rest.

## Privacy and consent
- Onboarding (CompleteProfile) is a first name + ONE photo, nothing else; tags (0-4) and contact details (LinkedIn / Instagram / phone) are optional and live in Profile. Photo options: the signing-in account (Google or LinkedIn, via the import-avatar function), gallery, camera (capture="user"). Sign-in: LinkedIn or Google (signInWithLinkedIn / signInWithGoogle, providerIdentity() reads either); Google does not work inside in-app browsers. Location and discovery do not start until the transparency notice was acknowledged on the device (privacyAck in App.tsx; the onboarding button counts). Copy lives in PrivacyNotice.tsx (VISIBLE_NOTICE / LOCATION_NOTICE / ROOM_NOTICE + the PrivacySheet policy): change the 400 m / 60 min there too.
- Account deletion: DeleteAccountSheet (Profile) -> storage cleanup -> delete_own_account -> sign out.

- Phone numbers go to contact_vault only (normalizePhone, lib/vault.ts); nothing shows them to anyone yet.

## Live status ("מה הקטע שלך כרגע?")
- Max 60 chars, shown on nearby cards, in room member lists and as a one-tap opener (fills the message box, never sends). It expires 8 h after it was set: the 8 h lives in current_intent.sql and in INTENT_TTL_MS (src/lib/intent.ts). Edit it with <TypewriterInput> (typewriter placeholder; respects reduced motion).

## Chat engagement
- Realtime: every table a chat listens to must be in the supabase_realtime publication. Never subscribe to DELETE on tables with RLS (Realtime does not filter DELETE): removing a reaction is an UPDATE to NULL, votes can only change.
- Scrolling: useStickToBottom keeps you at the bottom only if you were already near it (or you sent the message); otherwise a "new messages" button appears.
- Typing indicator: Realtime Broadcast (useTyping, channel typing:chat:<id> / typing:room:<id>), ephemeral, no DB. Anyone who knows the id could listen; the payload is only a user id.
- Message actions (tap / long-press a bubble): six quick reactions, plus "pin" for the room creator.

## Rooms and invites
- Invite URL is `https://konekt-nu.vercel.app/?join=<code>` (fixed origin). `capturePendingJoin()` (src/lib/invite.ts) stores the code in localStorage on first load and strips it from the URL, so it survives the LinkedIn redirect and onboarding. A brand-new member who arrived through an invite auto-joins; anyone else gets a one-tap "join this room?" card (`JoinInvite`).
- Members always see each other's name, photo and headline (get_group_members does not look at is_visible); LinkedIn / Instagram only where that member shared them in that room.

## Requests screen windows
- Pending: 2 h. Active (links open): 48 h from the request. History: expired requests and links older than 48 h, loaded for 7 days (src/lib/requests.ts has the one definition of each window).

## Conventions
- Profile links are stored canonical: `https://www.linkedin.com/in/<slug>` and a bare Instagram handle (DB check constraints enforce it). Always go through `normalizeLinkedIn` / `normalizeInstagram` on input and `safeProfileUrl` before putting a server value in an `<a href>` (src/lib/social.ts).
- Source files use CRLF line endings.
- `.env.local` holds Supabase keys and must never be committed (`.env.example` is the template).
