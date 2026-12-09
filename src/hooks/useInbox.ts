import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { alertIncoming } from '../lib/notify';
import { kindLabel } from '../lib/social';
import { isLater, loadReads, mergeReads, saveReads, type ReadMap } from '../lib/reads';
import { HISTORY_WINDOW_MS } from '../lib/requests';
import { directKey, toggledReaction, withReaction, type ReactionMap } from '../lib/reactions';
import type { Chat, ConnectionRequest, Message, PublicProfile, Reaction, RequestKind } from '../lib/types';

export interface ChatThread {
  chat: Chat;
  partnerId: string;
  last: Message | null;
  unread: number;
}

/** Local mirror of chat_reads: fallback while offline / before the read_state migration is applied. */
const READ_KEY = 'konekt-read';

type Result = { error: string | null };

/**
 * Single source of truth for requests, chats and messages, with Realtime.
 * Mounted once at the app root so alerts fire on every tab.
 */
export function useInbox(userId: string | null) {
  const [requests, setRequests] = useState<ConnectionRequest[]>([]);
  const [chats, setChats] = useState<Chat[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [reactions, setReactions] = useState<ReactionMap>({});
  const reactionsRef = useRef(reactions);
  reactionsRef.current = reactions;
  const [people, setPeople] = useState<Record<string, PublicProfile>>({});
  const [readAt, setReadAt] = useState<ReadMap>(() => loadReads(READ_KEY));
  const readAtRef = useRef(readAt);
  readAtRef.current = readAt;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  useEffect(() => {
    saveReads(READ_KEY, readAt);
  }, [readAt]);
  const peopleRef = useRef(people);
  peopleRef.current = people;

  const partnerOf = useCallback((c: Chat) => (c.user_a === userId ? c.user_b : c.user_a), [userId]);

  const loadPeople = useCallback(async (ids: string[]) => {
    const missing = [...new Set(ids)].filter((id) => !peopleRef.current[id]);
    if (!missing.length) return;
    const { data } = await supabase.rpc('get_public_profiles', { ids: missing });
    if (data?.length) {
      setPeople((prev) => {
        const next = { ...prev };
        for (const p of data as PublicProfile[]) next[p.id] = p;
        return next;
      });
    }
  }, []);

  const load = useCallback(async (): Promise<Chat[]> => {
    if (!userId) return [];
    const since = new Date(Date.now() - HISTORY_WINDOW_MS).toISOString(); // the server deletes handled requests after 7 days
    const [r, c, m, cr, rx] = await Promise.all([
      supabase.from('connection_requests').select('*').gte('created_at', since).order('created_at', { ascending: false }),
      supabase.from('chats').select('*'),
      supabase.from('messages').select('*').order('created_at', { ascending: true }).limit(2000),
      supabase.from('chat_reads').select('chat_id,last_read_at'), // my own rows only (RLS)
      supabase.from('message_reactions').select('*').not('message_id', 'is', null).not('emoji', 'is', null), // reactions I am allowed to see
    ]);
    const reqs = (r.data ?? []) as ConnectionRequest[];
    const chs = (c.data ?? []) as Chat[];
    setRequests(reqs);
    setChats(chs);
    setMessages((m.data ?? []) as Message[]);
    if (!rx.error && rx.data) {
      let map: ReactionMap = {};
      for (const x of rx.data as Reaction[]) if (x.message_id) map = withReaction(map, directKey(x.message_id), x.user_id, x.emoji);
      setReactions(map);
    }
    if (!cr.error && cr.data) {
      const entries = (cr.data as { chat_id: string; last_read_at: string }[]).map((x): [string, string] => [x.chat_id, x.last_read_at]);
      setReadAt((prev) => mergeReads(prev, entries)); // server wins when later; never moves a chat back to unread
    }
    void loadPeople([
      ...reqs.map((x) => (x.sender_id === userId ? x.receiver_id : x.sender_id)),
      ...chs.map((x) => (x.user_a === userId ? x.user_b : x.user_a)),
    ]);
    return chs;
  }, [userId, loadPeople]);

  useEffect(() => {
    void load();
  }, [load]);

  // Realtime may drop while the phone sleeps → reload on foreground.
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [load]);

  useEffect(() => {
    if (!userId) return;
    const nameOf = async (id: string) => {
      await loadPeople([id]);
      return peopleRef.current[id]?.first_name ?? 'מישהו';
    };

    const onReaction = (row: Reaction) => {
      if (!row.message_id) return; // room reactions are handled by useGroups
      setReactions((prev) => withReaction(prev, directKey(row.message_id as string), row.user_id, row.emoji));
    };

    const channel = supabase
      .channel(`inbox:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${userId}` },
        async (payload) => {
          const msg = payload.new as Message;
          setMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [...prev, msg]));
          const name = await nameOf(msg.sender_id);
          void alertIncoming(`הודעה מ${name}`, msg.content.slice(0, 80), `msg-${msg.chat_id}`);
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'connection_requests', filter: `receiver_id=eq.${userId}` },
        async (payload) => {
          const req = payload.new as ConnectionRequest;
          setRequests((prev) => [req, ...prev.filter((x) => x.id !== req.id)]);
          if (req.status !== 'pending') {
            void loadPeople([req.sender_id]); // already approved on arrival (mutual approval): no "new request" alert
            return;
          }
          const name = await nameOf(req.sender_id);
          const body = req.kind === 'chat' ? `${name} רוצה להתחיל צ׳אט` : `${name} מבקש/ת את ה-${kindLabel[req.kind]} שלך`;
          void alertIncoming('בקשה חדשה', body, `req-${req.id}`);
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'connection_requests', filter: `sender_id=eq.${userId}` },
        async (payload) => {
          const req = payload.new as ConnectionRequest;
          setRequests((prev) => prev.map((x) => (x.id === req.id ? req : x)));
          if (req.status === 'accepted') {
            if (req.kind === 'chat') void load(); // a chat was opened for us
            const name = await nameOf(req.receiver_id);
            const body = req.kind === 'chat' ? `${name} אישר/ה — הצ׳אט פתוח ל-24 שעות` : `${name} אישר/ה את בקשת ה-${kindLabel[req.kind]}`;
            void alertIncoming('הבקשה אושרה!', body, `acc-${req.id}`);
          }
        },
      )
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reactions' }, (p) => onReaction(p.new as Reaction))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'message_reactions' }, (p) => onReaction(p.new as Reaction))
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, loadPeople, load]);

  /** Start a conversation: one request with an opening message of up to 120 characters (the server checks you can reach them). */
  const sendMessageRequest = useCallback(
    async (to: string, message: string): Promise<Result> => {
      const { data, error } = await supabase.rpc('send_message_request', { p_target: to, p_message: message.trim().slice(0, 120) });
      if (error) return { error: error.message };
      const req = data as ConnectionRequest;
      setRequests((prev) => [req, ...prev.filter((x) => x.id !== req.id)]);
      void loadPeople([to]);
      return { error: null };
    },
    [loadPeople],
  );

  /** "התעלם": silent, the sender is not told. */
  const ignoreRequest = useCallback(async (requestId: string): Promise<Result> => {
    const { error } = await supabase.rpc('ignore_request', { p_request: requestId });
    if (error) return { error: error.message };
    setRequests((prev) => prev.filter((x) => x.id !== requestId));
    return { error: null };
  }, []);

  const sendRequest = useCallback(
    async (to: string, kind: RequestKind, firstMessage?: string): Promise<Result> => {
      const { data, error } = await supabase.rpc('send_request', {
        target: to,
        req_kind: kind,
        first_message: kind === 'chat' ? firstMessage ?? '' : null,
      });
      if (error) return { error: error.message };
      const req = data as ConnectionRequest;
      setRequests((prev) => [req, ...prev.filter((x) => x.id !== req.id)]);
      void loadPeople([to]);
      return { error: null };
    },
    [loadPeople],
  );

  /**
   * Approve ("אשר"). With `shareBack` (links only) the requester's link is handed back too, so both can open each
   * other's profile; `mutual` tells whether that actually happened. For a chat request, returns the chat id.
   */
  const respond = useCallback(
    async (requestId: string, shareBack = false): Promise<Result & { chatId?: string; mutual?: boolean; exchangeUnavailable?: boolean }> => {
      // Plain approvals send no share_back at all, so they work against both the old and the new SQL function.
      let res = shareBack
        ? await supabase.rpc('respond_request', { request_id: requestId, accept: true, share_back: true })
        : await supabase.rpc('respond_request', { request_id: requestId, accept: true });
      let exchangeUnavailable = false;
      if (res.error && shareBack && (res.error.code === 'PGRST202' || /could not find the function/i.test(res.error.message))) {
        // the mutual_approval migration has not been applied yet: still approve, one-way
        exchangeUnavailable = true;
        res = await supabase.rpc('respond_request', { request_id: requestId, accept: true });
      }
      const { data, error } = res;
      if (error) return { error: error.message };
      const req = data as ConnectionRequest;
      setRequests((prev) => prev.map((x) => (x.id === req.id ? req : x)));
      if (req.kind === 'chat') {
        const chs = await load();
        const chat = chs.find((c) => c.user_a === req.sender_id || c.user_b === req.sender_id);
        return { error: null, chatId: chat?.id };
      }
      if (!shareBack || exchangeUnavailable) return { error: null, exchangeUnavailable };
      // the reciprocal approved request is created server-side (only if they have that link): pull it in
      await load();
      const { data: back } = await supabase
        .from('connection_requests')
        .select('id')
        .eq('sender_id', req.receiver_id)
        .eq('receiver_id', req.sender_id)
        .eq('kind', req.kind)
        .eq('status', 'accepted')
        .gte('created_at', new Date(Date.now() - 48 * 3600_000).toISOString())
        .limit(1);
      return { error: null, mutual: !!back?.length };
    },
    [load],
  );

  /** "התעלם / חסום" — mutual, permanent, silent. */
  const block = useCallback(
    async (otherId: string): Promise<Result> => {
      const { error } = await supabase.rpc('block_user', { target: otherId });
      if (error) return { error: error.message };
      setRequests((prev) => prev.filter((x) => x.sender_id !== otherId && x.receiver_id !== otherId));
      setChats((prev) => prev.filter((c) => partnerOf(c) !== otherId));
      setMessages((prev) => prev.filter((m) => m.sender_id !== otherId && m.receiver_id !== otherId));
      return { error: null };
    },
    [partnerOf],
  );

  /** React to a direct message with one of the quick emojis (same emoji again removes it). Optimistic, rolled back on error. */
  const react = useCallback(
    async (messageId: string, emoji: string): Promise<Result> => {
      if (!userId) return { error: 'not signed in' };
      const key = directKey(messageId);
      const before = reactionsRef.current[key]?.[userId] ?? null;
      setReactions((prev) => withReaction(prev, key, userId, toggledReaction(prev, key, userId, emoji)));
      const { data, error } = await supabase.rpc('react_to_message', { p_message: messageId, p_emoji: emoji });
      if (error) {
        setReactions((prev) => withReaction(prev, key, userId, before));
        return { error: error.message };
      }
      setReactions((prev) => withReaction(prev, key, userId, typeof data === 'string' ? data : null)); // the server's answer wins
      return { error: null };
    },
    [userId],
  );

  const sendMessage = useCallback(async (chatId: string, content: string): Promise<Result> => {
    const text = content.trim().slice(0, 1000);
    if (!text) return { error: 'empty' };
    const { data, error } = await supabase.rpc('send_message', { chat: chatId, body: text });
    if (error) return { error: error.message };
    setMessages((prev) => [...prev, data as Message]);
    return { error: null };
  }, []);

  /**
   * Mark a chat read: now, and in Supabase (chat_reads) so it survives reloads and the installed app.
   * No-op when there is nothing newer than what was already seen.
   */
  const markRead = useCallback(
    (chatId: string) => {
      const incoming = messagesRef.current.filter((m) => m.chat_id === chatId && m.sender_id !== userId);
      const newest = incoming[incoming.length - 1]?.created_at;
      if (!newest || !isLater(newest, readAtRef.current[chatId])) return;
      // Optimistic, using the message's own (server) timestamp rather than the phone clock…
      setReadAt((prev) => mergeReads(prev, [[chatId, newest]]));
      // …then the server's "now".
      void supabase.rpc('mark_chat_read', { chat: chatId }).then(({ data, error }) => {
        if (error) console.warn('mark_chat_read failed', error.message);
        else if (typeof data === 'string') setReadAt((prev) => mergeReads(prev, [[chatId, data]]));
      });
    },
    [userId],
  );

  const threads = useMemo<ChatThread[]>(() => {
    if (!userId) return [];
    return chats
      .map((chat) => {
        const msgs = messages.filter((m) => m.chat_id === chat.id);
        const last = msgs[msgs.length - 1] ?? null;
        const seen = readAt[chat.id];
        const unread = msgs.filter((m) => m.sender_id !== userId && isLater(m.created_at, seen)).length;
        return { chat, partnerId: partnerOf(chat), last, unread };
      })
      .sort((a, b) => (b.last?.created_at ?? b.chat.created_at).localeCompare(a.last?.created_at ?? a.chat.created_at));
  }, [chats, messages, readAt, userId, partnerOf]);

  return { requests, chats, messages, threads, people, reactions, react, sendRequest, sendMessageRequest, ignoreRequest, respond, block, sendMessage, markRead, reload: load };
}

export type Inbox = ReturnType<typeof useInbox>;
