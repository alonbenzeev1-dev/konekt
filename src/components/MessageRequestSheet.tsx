import { useState } from 'react';
import { Clock, Loader2, MessageCircle, Send } from 'lucide-react';
import { Avatar } from './Avatar';
import { BottomSheet } from './BottomSheet';
import { toast } from '../lib/notify';
import { MESSAGE_REQUEST_MAX, findMessageRequest, messageRequestFailureText } from '../lib/requests';
import type { Inbox } from '../hooks/useInbox';

export interface RequestTarget {
  id: string;
  first_name: string;
  avatar_url: string | null;
  headline?: string | null;
  current_intent?: string | null;
}

/** Ask someone to talk: one opening message of up to 120 characters. Used where a person shows up outside the radar (circles). */
export function MessageRequestSheet({
  open,
  onClose,
  person,
  myId,
  inbox,
  onOpenChat,
}: {
  open: boolean;
  onClose: () => void;
  person: RequestTarget | null;
  myId: string;
  inbox: Inbox;
  onOpenChat: (chatId: string) => void;
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  if (!person) return <BottomSheet open={false} onClose={onClose}>{null}</BottomSheet>;

  const now = Date.now();
  const openChat = inbox.threads.find((t) => t.partnerId === person.id && new Date(t.chat.expires_at).getTime() > now);
  const asked = findMessageRequest(inbox.requests, myId, person.id, now);

  const send = async () => {
    const msg = text.trim();
    if (!msg || sending) return;
    setSending(true);
    const { error } = await inbox.sendMessageRequest(person.id, msg);
    setSending(false);
    if (error) return toast(messageRequestFailureText(error, person.first_name), 'error');
    setText('');
    toast(`הבקשה נשלחה ל${person.first_name}`, 'success');
  };

  return (
    <BottomSheet open={open} onClose={onClose}>
      <div className="flex flex-col items-center text-center">
        <Avatar url={person.avatar_url} name={person.first_name} size={80} ring />
        <h3 dir="auto" className="mt-3 text-xl font-extrabold text-ink">{person.first_name}</h3>
        {person.headline && <p dir="auto" className="mt-0.5 max-w-[300px] text-sm text-muted">{person.headline}</p>}
        {person.current_intent && (
          <p dir="auto" className="mt-2 max-w-[300px] rounded-xl bg-bg px-3 py-1.5 text-[13px] leading-snug text-ink/80">
            <span className="font-bold text-ink">כרגע: </span>
            {person.current_intent}
          </p>
        )}
      </div>

      <div className="mt-5">
        {openChat ? (
          <button onClick={() => { onClose(); onOpenChat(openChat.chat.id); }} className="btn-primary flex min-h-[44px] w-full items-center justify-center gap-2 py-3.5">
            <MessageCircle size={19} /> פתיחת השיחה
          </button>
        ) : asked ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-bg px-3 py-3.5 text-center text-sm font-bold text-muted">
            <Clock size={16} className="shrink-0" /> הבקשה נשלחה. {person.first_name} יראה/תראה אותה ויחליט/תחליט.
          </div>
        ) : (
          <div className="space-y-2">
            <textarea
              rows={2}
              maxLength={MESSAGE_REQUEST_MAX}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`הודעה ראשונה ל${person.first_name}…`}
              className="field resize-none"
            />
            <div className="flex items-center justify-between gap-3 text-[11px] text-muted">
              <span>הודעה אחת בלבד, עד שתאושר.</span>
              <span dir="ltr" className="tabular-nums">{text.length}/{MESSAGE_REQUEST_MAX}</span>
            </div>
            <button onClick={() => void send()} disabled={!text.trim() || sending} className="btn-primary flex min-h-[44px] w-full items-center justify-center gap-2 py-3">
              {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={17} />}
              שלח בקשת שיחה
            </button>
          </div>
        )}
      </div>
      <p className="mt-3 text-center text-[11px] text-muted">פרטי קשר אפשר לשתף רק בתוך שיחה שאושרה.</p>
    </BottomSheet>
  );
}
