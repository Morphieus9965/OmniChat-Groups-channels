import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Info, Phone, Video, Pin, ChevronDown } from 'lucide-react';
import type { Message, Space, QuickReply } from '../../lib/types';
import { dayLabel } from '../../lib/format';
import Avatar from '../atoms/Avatar';
import IconButton from '../atoms/IconButton';
import Spinner from '../atoms/Spinner';
import MessageBubble from '../molecules/MessageBubble';
import Composer from '../molecules/Composer';
import { get, post, put, del } from '../../lib/api';
import supabase from '../../lib/supabase';

export default function ChatWindow({
  space, onBack, onInfo, onOpenSpace, onCall, quickReplies,
}: {
  space: Space;
  onBack: () => void;
  onInfo: () => void;
  onOpenSpace: (id: number) => void;
  onCall: (kind: 'audio' | 'video') => void;
  quickReplies: QuickReply[];
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reply, setReply] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [fwdOpen, setFwdOpen] = useState<Message | null>(null);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);

  const load = async (before?: string) => {
    try {
      if (!before) setLoading(true);
      setError('');
      const q = `/api/messages?space_id=${space.id}&limit=30${before ? `&before=${encodeURIComponent(before)}` : ''}`;
      const data = await get<Message[]>(q);
      if (before) {
        setMessages((prev) => {
          const ids = new Set(prev.map((m) => m.id));
          return [...data.filter((m) => !ids.has(m.id)), ...prev];
        });
      } else {
        setMessages(data);
        setTimeout(() => bottom.current?.scrollIntoView(), 30);
      }
      setHasMore(data.length >= 30);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    setReply(null); setEditing(null);
    const channel = supabase
      .channel(`msgs-${space.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `space_id=eq.${space.id}` }, () => {
        load();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [space.id]);

  const send = async (payload: Record<string, unknown>) => {
    if (payload.edit_id) {
      await put('/api/messages', { id: payload.edit_id, content: payload.content });
    } else {
      await post('/api/messages', { space_id: space.id, ...payload });
    }
    await load();
    setTimeout(() => bottom.current?.scrollIntoView({ behavior: 'smooth' }), 40);
  };

  const react = async (m: Message, emoji: string) => {
    await post('/api/reactions', { message_id: m.id, emoji });
    await load();
  };
  const vote = async (pollId: number, i: number) => {
    await post('/api/polls', { poll_id: pollId, option_index: i });
    await load();
  };
  const pin = async (m: Message) => {
    await put('/api/messages', { id: m.id, action: m.is_pinned ? 'unpin' : 'pin' });
    await load();
  };
  const remove = async (m: Message, scope: 'me' | 'everyone') => {
    await del('/api/messages', { id: m.id, scope: scope === 'everyone' ? 'everyone' : 'me' });
    await load();
  };
  const forward = async (targetId: number) => {
    if (!fwdOpen) return;
    await post('/api/messages', {
      space_id: targetId,
      content: fwdOpen.content,
      content_type: fwdOpen.content_type,
      media_url: fwdOpen.media_url,
      media_type: fwdOpen.media_type,
      media_name: fwdOpen.media_name,
      media_size: fwdOpen.media_size,
      forwarded_from: fwdOpen.sender?.display_name || 'Unknown',
      strip_sender: false,
    });
    setFwdOpen(null);
  };

  const openFwd = async (m: Message) => {
    setFwdOpen(m);
    try { setSpaces(await get<Space[]>('/api/spaces')); } catch { /* ignore */ }
  };

  const pins = messages.filter((m) => m.is_pinned).slice(0, 5);
  let lastDay = '';

  return (
    <div className="flex flex-col h-full bg-[var(--chat-bg)]">
      <header className="h-14 shrink-0 flex items-center gap-2 px-2 bg-[var(--panel)] border-b border-[var(--border)]">
        <button type="button" className="md:hidden p-2" onClick={onBack} aria-label="Back"><ArrowLeft className="w-5 h-5" /></button>
        <button type="button" onClick={onInfo} className="flex items-center gap-2 flex-1 min-w-0 text-left">
          <Avatar src={space.avatar_url} name={space.title} size={40} />
          <div className="min-w-0">
            <div className="font-semibold truncate leading-tight">{space.title}</div>
            <div className="text-[11px] text-[var(--muted)] truncate">
              {space.type === 'channel' ? `${space.subscriber_count || space.member_count || 0} subscribers` : `${space.member_count || 0} members`}
              {space.handle ? ` · @${space.handle}` : ''}
            </div>
          </div>
        </button>
        <IconButton label="Voice call" onClick={() => onCall('audio')}><Phone className="w-5 h-5" /></IconButton>
        <IconButton label="Video call" onClick={() => onCall('video')}><Video className="w-5 h-5" /></IconButton>
        <IconButton label="Info" onClick={onInfo}><Info className="w-5 h-5" /></IconButton>
      </header>

      {pins.length > 0 && (
        <div className="bg-[var(--panel)]/90 border-b border-[var(--border)] px-3 py-1.5 flex gap-2 overflow-x-auto text-xs">
          {pins.map((p) => (
            <button key={p.id} type="button" onClick={() => document.getElementById(`m-${p.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })} className="flex items-center gap-1 px-2 py-1 rounded-full bg-[var(--hover)] shrink-0">
              <Pin className="w-3 h-3 text-[var(--accent)]" /> <span className="max-w-[160px] truncate">{p.content || p.content_type}</span>
            </button>
          ))}
        </div>
      )}

      <div ref={scroller} className="flex-1 overflow-y-auto py-3">
        {hasMore && !loading && (
          <div className="flex justify-center mb-3">
            <button type="button" className="text-xs px-3 py-1 rounded-full bg-[var(--panel)] border border-[var(--border)]" onClick={() => messages[0] && load(messages[0].created_at)}>
              Load earlier
            </button>
          </div>
        )}
        {loading && <Spinner label="Loading messages" />}
        {error && <div className="text-center text-sm text-rose-400 py-4">{error}</div>}
        {!loading && messages.length === 0 && <p className="text-center text-sm text-[var(--muted)] py-10">No messages yet. Say hello.</p>}
        {messages.map((m, i) => {
          const day = dayLabel(m.created_at);
          const showDay = day !== lastDay;
          lastDay = day;
          const prev = messages[i - 1];
          const grouped = !!prev && prev.sender_id === m.sender_id && !showDay && (new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 120000);
          return (
            <div key={m.id}>
              {showDay && <div className="flex justify-center my-3"><span className="text-[11px] px-3 py-0.5 rounded-full bg-[var(--panel)] text-[var(--muted)] shadow">{day}</span></div>}
              <MessageBubble
                msg={m}
                grouped={grouped}
                onReply={setReply}
                onReact={react}
                onVote={vote}
                onPin={pin}
                onEdit={setEditing}
                onDelete={remove}
                onForward={openFwd}
                onOpenComments={onOpenSpace}
                onJump={(id) => document.getElementById(`m-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              />
            </div>
          );
        })}
        <div ref={bottom} />
      </div>

      <button type="button" className="absolute bottom-24 right-6 w-9 h-9 rounded-full bg-[var(--panel)] shadow grid place-items-center hidden" onClick={() => bottom.current?.scrollIntoView({ behavior: 'smooth' })}>
        <ChevronDown className="w-4 h-4" />
      </button>

      <Composer
        spaceId={space.id}
        reply={reply}
        editing={editing}
        onCancelReply={() => { setReply(null); setEditing(null); }}
        onSend={send}
        quickReplies={quickReplies}
        placeholder={space.type === 'channel' ? 'Broadcast a post…' : 'Message'}
      />

      {fwdOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 grid place-items-center p-4" onClick={() => setFwdOpen(null)}>
          <div className="bg-[var(--panel)] rounded-2xl w-full max-w-sm max-h-[70vh] overflow-y-auto p-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold mb-3">Forward to…</h3>
            {spaces.map((s) => (
              <button key={s.id} type="button" className="w-full flex items-center gap-2 py-2 hover:bg-[var(--hover)] rounded-lg px-2" onClick={() => forward(s.id)}>
                <Avatar src={s.avatar_url} name={s.title} size={36} />
                <span>{s.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
