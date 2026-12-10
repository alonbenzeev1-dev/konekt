import { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleHelp, Loader2, Snowflake } from 'lucide-react';
import { Wordmark } from './components/Logo';
import { CodeJoinSheet, type CodeTarget } from './components/CodeJoinSheet';
import { isFrozen } from './components/FreezeCard';
import { HowItWorksModal } from './components/HowItWorksModal';
import { JoinInvite } from './components/JoinInvite';
import { InstallPwaBanner } from './components/InstallPwaBanner';
import { NotificationBell } from './components/NotificationBell';
import { TabBar, type Tab } from './components/TabBar';
import { Toaster } from './components/Toaster';
import { Welcome } from './screens/Welcome';
import { CompleteProfile } from './screens/CompleteProfile';
import { Radar } from './screens/Radar';
import { ChatsScreen } from './screens/ChatsScreen';
import { CirclesScreen } from './screens/CirclesScreen';
import { Chat } from './screens/Chat';
import { GroupChat } from './screens/GroupChat';
import { Profile } from './screens/Profile';
import { SetupNeeded } from './screens/SetupNeeded';
import { usePresence } from './hooks/usePresence';
import { useNearby } from './hooks/useNearby';
import { useInbox } from './hooks/useInbox';
import { useGroups } from './hooks/useGroups';
import { useGroupCandidates } from './hooks/useGroupCandidates';
import { useGuide } from './hooks/useGuide';
import { useNow } from './hooks/useNow';
import { isConfigured, providerIdentity, supabase } from './lib/supabase';
import { fetchMyProfile } from './lib/profile';
import { activeActivity, type ActivityKey } from './lib/activity';
import { capturePendingSpace, clearPendingSpace, getActiveSpace, getPendingSpace, setActiveSpace } from './lib/space';
import { subscribeToPush, toast } from './lib/notify';
import { readPrivacyAck, writePrivacyAck } from './components/PrivacyNotice';
import { msLeft } from './lib/time';
import { capturePendingJoin, markJoinAuto } from './lib/invite';
import { activeIntent } from './lib/intent';
import type { MyProfile } from './lib/types';

type Boot =
  | { stage: 'loading' }
  | { stage: 'welcome' }
  | { stage: 'complete'; uid: string; name: string; picture: string | null; label: string | null }
  | { stage: 'ready' };

export default function App() {
  if (!isConfigured) return <SetupNeeded />;
  return <ConfiguredApp />;
}

function ConfiguredApp() {
  useState(capturePendingJoin); // ?join=<code>: remembered now, used after sign-in / onboarding
  useState(capturePendingSpace); // ?space=<code>: the same, for a place (a room, a lecture hall)
  const [boot, setBoot] = useState<Boot>({ stage: 'loading' });
  const [profile, setProfile] = useState<MyProfile | null>(null);

  const resolve = useCallback(async () => {
    const { data } = await supabase.auth.getSession(); // also finishes the LinkedIn redirect (PKCE)
    const user = data.session?.user;
    if (new URLSearchParams(location.search).has('code')) {
      const u = new URL(location.href);
      u.searchParams.delete('code');
      history.replaceState(null, '', u.pathname + u.search + u.hash);
    }
    if (!user) return setBoot({ stage: 'welcome' });
    try {
      const p = await fetchMyProfile(user.id);
      if (p) {
        setProfile(p);
        setBoot({ stage: 'ready' });
      } else {
        const id = providerIdentity(user);
        markJoinAuto(); // a brand-new member who came through an invite joins the room without another prompt
        setBoot({ stage: 'complete', uid: user.id, name: id.firstName, picture: id.picture, label: id.label });
      }
    } catch {
      toast('אין חיבור לשרת', 'error');
      setBoot({ stage: 'welcome' });
    }
  }, []);

  useEffect(() => {
    void resolve();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setProfile(null);
        setBoot({ stage: 'welcome' });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [resolve]);

  return (
    <div className="mx-auto flex min-h-full max-w-[480px] flex-col overflow-x-clip bg-bg sm:border-x sm:border-line">
      <Toaster />
      {boot.stage === 'loading' && (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="animate-spin text-primary" size={28} />
        </div>
      )}
      {boot.stage === 'welcome' && <Welcome />}
      {boot.stage === 'complete' && (
        <CompleteProfile
          uid={boot.uid}
          initialName={boot.name}
          providerPhoto={boot.picture}
          providerLabel={boot.label}
          onDone={(p) => {
            setProfile(p);
            setBoot({ stage: 'ready' });
          }}
        />
      )}
      {boot.stage === 'ready' && profile && (
        <Main profile={profile} onProfile={setProfile} onSignedOut={() => setBoot({ stage: 'welcome' })} />
      )}
    </div>
  );
}

/** Old links (?tab=requests / inbox) land on צ׳אטים, where requests live now. */
const tabFromParam = (t: string | null): Tab | null =>
  t === 'radar' || t === 'circles' || t === 'chats' || t === 'profile' ? t : t === 'requests' || t === 'inbox' ? 'chats' : null;

/** Where a notification link points: ?tab=circles|chats|profile and, for a message, &chat=<chat id>. */
function parseDeepLink(href: string): { tab: Tab | null; chat: string | null } {
  try {
    const q = new URL(href, location.origin).searchParams;
    const t = q.get('tab');
    const chat = q.get('chat');
    return { tab: tabFromParam(t), chat: chat && /^[0-9a-f-]{36}$/i.test(chat) ? chat : null };
  } catch {
    return { tab: null, chat: null };
  }
}

function initialTab(): Tab {
  const t = new URLSearchParams(location.search).get('tab');
  return tabFromParam(t) ?? 'radar';
}

function Main({ profile, onProfile, onSignedOut }: { profile: MyProfile; onProfile: (p: MyProfile) => void; onSignedOut: () => void }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [chatId, setChatId] = useState<string | null>(() => parseDeepLink(location.href).chat);
  const [groupId, setGroupId] = useState<string | null>(null);
  const guide = useGuide(profile, onProfile); // first time in the app, remembered on the profile
  const now = useNow(15_000);
  const frozen = isFrozen(profile, now); // hidden and blind (v2): the radar and circle discovery lock, chats stay
  const visible = profile.is_visible && !frozen;

  const [privacyAck, setPrivacyAck] = useState(readPrivacyAck);
  const live = visible && privacyAck; // no GPS and no discovery until the transparency notice was acknowledged
  const { coords, status: geo, retry: retryGeo, lastFixAt } = usePresence(profile.id, live);
  const { users, campusCount, scanned } = useNearby(coords, live);
  const inbox = useInbox(profile.id);
  const groups = useGroups(profile.id, groupId);
  const candidates = useGroupCandidates(profile.id, inbox, visible ? users : []);

  // the active space (a circle joined with a place code) and the code entry sheet
  const [activeSpaceId, setActiveSpaceId] = useState<string | null>(getActiveSpace);
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeInitial, setCodeInitial] = useState<CodeTarget | null>(null);

  useEffect(() => {
    void subscribeToPush(profile.id);
  }, [profile.id]);

  // the ?chat= of a tapped notification is used once: a reload should not reopen the chat
  useEffect(() => {
    const u = new URL(location.href);
    if (u.searchParams.has('chat')) {
      u.searchParams.delete('chat');
      history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    }
  }, []);

  // a notification was tapped while the app was open: the service worker sends the link instead of reloading
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { type?: string; url?: string } | null;
      if (d?.type !== 'konekt:navigate' || typeof d.url !== 'string') return;
      const { tab: t, chat } = parseDeepLink(d.url);
      setGroupId(null);
      if (t) setTab(t);
      setChatId(chat);
    };
    navigator.serviceWorker.addEventListener('message', onMsg);
    return () => navigator.serviceWorker.removeEventListener('message', onMsg);
  }, []);

  // a ?space= QR / link brought me here: offer to join that place (once)
  useEffect(() => {
    const code = getPendingSpace();
    if (!code) return;
    clearPendingSpace();
    setCodeInitial({ kind: 'space', code });
    setCodeOpen(true);
  }, []);

  const spaceGroup = activeSpaceId ? groups.groups.find((g) => g.id === activeSpaceId) : undefined;
  const activeSpace = spaceGroup ? { id: spaceGroup.id, name: spaceGroup.name } : null;
  const campusName = groups.groups.find((g) => g.kind === 'university')?.name ?? null;
  const clearSpace = () => {
    setActiveSpace(null);
    setActiveSpaceId(null);
  };

  /** "פתוח לפעילות": optimistic, rolled back if the server says no. */
  const setActivity = useCallback(
    async (key: ActivityKey | null) => {
      const prev = profile;
      onProfile({ ...profile, open_activity: key, open_activity_until: key ? new Date(Date.now() + 2 * 3600_000).toISOString() : null });
      try { navigator.vibrate?.(20); } catch { /* noop */ }
      const { data, error } = await supabase.rpc('set_open_activity', { p_activity: key ?? 'off' });
      if (error) {
        onProfile(prev);
        toast(error.message.includes('frozen') ? 'הפשירו את החשבון כדי לסמן פעילות' : 'לא הצלחנו לעדכן. נסו שוב.', 'error');
        return;
      }
      const row = (Array.isArray(data) ? data[0] : data) as { open_activity: string | null; open_activity_until: string | null } | undefined;
      onProfile({ ...profile, open_activity: row?.open_activity ?? null, open_activity_until: row?.open_activity_until ?? null });
    },
    [profile, onProfile],
  );

  /** Optimistic: the card updates at once, and is rolled back if the server says no. */
  const saveIntent = useCallback(
    async (value: string | null): Promise<boolean> => {
      const prev = profile;
      onProfile({ ...profile, current_intent: value, current_intent_at: value ? new Date().toISOString() : null });
      const { error } = await supabase.from('profiles').update({ current_intent: value }).eq('id', profile.id);
      if (error) {
        onProfile(prev);
        toast('לא הצלחנו לשמור את הסטטוס. נסו שוב.', 'error');
        return false;
      }
      return true;
    },
    [profile, onProfile],
  );

  const badges = useMemo<Partial<Record<Tab, number>>>(() => {
    // chats: people asking to talk to me + conversations with something unread; circles: rooms with something unread
    const pending = inbox.requests.filter(
      (r) => r.kind === 'chat' && r.receiver_id === profile.id && r.status === 'pending' && msLeft(r.expires_at, now) > 0,
    ).length;
    const unreadChats = inbox.threads.filter((t) => t.unread > 0 && msLeft(t.chat.expires_at, now) > 0).length;
    return { chats: pending + unreadChats, circles: Object.keys(groups.unread).length };
  }, [inbox.requests, inbox.threads, groups.unread, profile.id, now]);

  // people on my radar right now, for the "near you" mark inside circles
  const nearbyIds = useMemo<ReadonlySet<string>>(() => new Set(visible ? users.map((u) => u.id) : []), [users, visible]);

  // frozen = hidden and blind; thawing is one tap (set_freeze 'off')
  const thaw = useCallback(async () => {
    const { error } = await supabase.rpc('set_freeze', { p_mode: 'off' });
    if (error) return toast('לא הצלחנו להפשיר. נסו שוב.', 'error');
    onProfile({ ...profile, frozen_until: null, frozen_manual: false, is_visible: true });
    toast('החשבון הופשר', 'success');
  }, [profile, onProfile]);

  const titles: Record<Tab, string> = { radar: '', circles: 'מעגלים', chats: 'צ׳אטים', profile: 'הפרופיל שלי' };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-card/90 px-4 pb-3 backdrop-blur-xl safe-top">
        <div className="flex min-h-[44px] items-center justify-between">
          <Wordmark className="text-[15px]" />
          <div className="flex items-center gap-1">
            <NotificationBell userId={profile.id} />
            <button
              onClick={guide.show}
              aria-label="איך זה עובד?"
              className="-mx-1 flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors active:bg-bg"
            >
              <CircleHelp size={19} />
            </button>
            {frozen && (
              <button
                onClick={() => void thaw()}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cta/40 bg-primary-soft px-3 text-sm font-bold text-cta-press active:scale-[0.97]"
              >
                <Snowflake size={15} /> מוקפא · הפשרה
              </button>
            )}
          </div>
        </div>
        {titles[tab] && <h1 className="mt-1 text-xl leading-tight font-extrabold text-ink">{titles[tab]}</h1>}
      </header>

      <InstallPwaBanner />

      <main className="flex-1">
        {tab === 'radar' && (
          <Radar
            myId={profile.id}
            visible={visible}
            frozen={frozen}
            onThaw={() => void thaw()}
            myActivity={activeActivity(profile, now)}
            myActivityUntil={profile.open_activity_until ?? null}
            onSetActivity={setActivity}
            activeSpace={activeSpace}
            campusName={campusName}
            onClearSpace={clearSpace}
            onEnterCode={() => {
              setCodeInitial(null);
              setCodeOpen(true);
            }}
            lastFixAt={lastFixAt}
            geo={geo}
            users={users}
            scanned={scanned}
            campusCount={campusCount}
            inbox={inbox}
            groups={groups}
            onRetryGeo={retryGeo}
            privacyAck={privacyAck}
            onPrivacyAck={() => {
              writePrivacyAck();
              setPrivacyAck(true);
            }}
            myIntent={activeIntent(profile)}
            onSaveIntent={saveIntent}
            onOpenChat={setChatId}
          />
        )}
        {tab === 'circles' && <CirclesScreen myId={profile.id} groups={groups} candidates={candidates} onOpenGroup={setGroupId} frozen={frozen} onThaw={() => void thaw()} />}
        {tab === 'chats' && <ChatsScreen myId={profile.id} inbox={inbox} groups={groups} onOpenChat={setChatId} />}
        {tab === 'profile' && (
          <Profile profile={profile} onProfile={onProfile} onSignedOut={onSignedOut} />
        )}
      </main>

      <TabBar tab={tab} onTab={setTab} badges={badges} />

      <HowItWorksModal open={guide.open} onClose={guide.close} />
      <CodeJoinSheet
        open={codeOpen}
        onClose={() => setCodeOpen(false)}
        groups={groups}
        initial={codeInitial}
        onJoined={(id, name) => {
          setActiveSpace(id);
          setActiveSpaceId(id);
          setTab('radar');
          toast(`את/ה במרחב ${name}`, 'success');
        }}
      />
      <JoinInvite
        groups={groups}
        onJoined={(id) => {
          setTab('circles');
          setGroupId(id);
        }}
      />

      {chatId && <Chat myId={profile.id} chatId={chatId} inbox={inbox} onBack={() => setChatId(null)} />}
      {groupId && <GroupChat
          myId={profile.id}
          groupId={groupId}
          groups={groups}
          candidates={candidates}
          myLinks={{ linkedin: !!profile.linkedin_url, instagram: !!profile.instagram_handle }}
          inbox={inbox}
          nearbyIds={nearbyIds}
          onOpenChat={(id) => {
            setGroupId(null);
            setChatId(id);
          }}
          onBack={() => setGroupId(null)}
        />}
    </>
  );
}
