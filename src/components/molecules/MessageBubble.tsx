import { useState } from 'react';
import type { Message } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';
import { clock } from '../../lib/format';
import { renderMarkdown } from '../../lib/markdown';
import Avatar from '../atoms/Avatar';
import PollCard from './PollCard';
import VoicePlayer from './VoicePlayer';
import ReactionPicker from './ReactionPicker';
import { Check, CheckCheck, Pin, CornerUpLeft, MoreHorizontal, SmilePlus } from 'lucide-react';

export default function MessageBubble({
  msg, grouped, onReply, onReact, onVote, onPin, onEdit, onDelete, onForward, onOpenComments, onJump,
}: {
  msg: Message;
  grouped?: boolean;
  onReply: (m: Message) => void;
  onReact: (m: Message, emoji: string) => void;
  onVote: (pollId: number, i: number) => void;
  onPin: (m: Message) => void;
  onEdit: (m: Message) => void;
  onDelete: (m: Message, scope: 'me' | 'everyone') => void;
  onForward: (m: Message) => void;
  onOpenComments?: (spaceId: number) => void;
  onJump?: (id: number) => void;
}) {
  const { profile } = useAuth();
  const mine = msg.sender_id === profile?.id;
  const [menu, setMenu] = useState(false);
  const [picker, setPicker] = useState(false);
  const anon = !!(msg.metadata as { anonymous?: boolean })?.anonymous;
  const name = anon ? ((msg.metadata as { channel_name?: string })?.channel_name || 'Channel') : (msg.sender?.display_name || 'Unknown');
  const commentId = (msg.metadata as { comment_space_id?: number })?.comment_space_id;
  const rx = msg.reactions || [];
  const tallies: Record<string, number> = {};
  for (const r of rx) tallies[r.emoji] = (tallies[r.emoji] || 0) + 1;

  if (msg.deleted_at) {
    return (
      <div className={`flex ${mine ? 'justify-end' : 'justify-start'} px-3`}>
        <div className="italic text-xs text-[var(--muted)] px-3 py-1.5 rounded-2xl bg-[var(--bubble-other)]">Message deleted</div>
      </div>
    );
  }

  return (
    <div id={`m-${msg.id}`} className={`group flex gap-2 px-3 ${mine ? 'justify-end' : 'justify-start'} ${grouped ? 'mt-0.5' : 'mt-3'}`}>
      {!mine && !grouped && <Avatar src={anon ? undefined : msg.sender?.avatar_url} name={name} size={36} />}
      {!mine && grouped && <div className="w-9" />}
      <div className={`relative max-w-[78%] sm:max-w-[62%] ${mine ? 'items-end' : 'items-start'}`}>
        {!mine && !grouped && <div className="text-[11px] font-medium text-[var(--accent)] mb-0.5 ml-1">{name}</div>}
        <div className={`relative rounded-2xl px-3 py-1.5 shadow-sm ${mine ? 'bg-[var(--bubble-me)] text-[var(--bubble-me-fg)] rounded-br-md' : 'bg-[var(--bubble-other)] text-[var(--fg)] rounded-bl-md'}`}>
          {msg.forwarded_from && (
            <div className="text-[10px] uppercase tracking-wide opacity-70 mb-1">Forwarded{msg.strip_sender ? '' : ` · ${msg.forwarded_from}`}</div>
          )}
          {(msg.parent || msg.quote_text) && (
            <button type="button" onClick={() => msg.reply_to_id && onJump?.(msg.reply_to_id)} className="block w-full text-left border-l-2 border-[var(--accent)] pl-2 mb-1 text-xs opacity-80 truncate">
              {msg.quote_text || msg.parent?.content || 'Reply'}
            </button>
          )}
          {msg.content_type === 'image' && msg.media_url && (
            <img src={msg.media_url} alt="" className="rounded-lg max-h-72 mb-1 object-cover" />
          )}
          {msg.content_type === 'video' && msg.media_url && (
            <video src={msg.media_url} controls className="rounded-lg max-h-72 mb-1" />
          )}
          {msg.content_type === 'voice' && msg.media_url && (
            <VoicePlayer src={msg.media_url} waveform={msg.waveform} />
          )}
          {msg.content_type === 'file' && (
            <a href={msg.media_url} target="_blank" rel="noreferrer" className="flex items-center gap-2 py-1 text-sm underline">
              📎 {msg.media_name || 'File'} {msg.media_size ? `· ${(msg.media_size / 1024).toFixed(0)} KB` : ''}
            </a>
          )}
          {msg.content_type === 'location' && (
            <div className="text-sm">
              <div className="font-medium">{(msg.metadata as { venue?: string })?.venue || 'Location'}</div>
              <div className="text-xs opacity-70">{(msg.metadata as { lat?: number })?.lat}, {(msg.metadata as { lng?: number })?.lng}</div>
            </div>
          )}
          {msg.content_type === 'contact' && (
            <div className="text-sm">
              <div className="font-medium">{(msg.metadata as { name?: string })?.name || 'Contact'}</div>
              <div className="text-xs opacity-70">{(msg.metadata as { phone?: string })?.phone}</div>
            </div>
          )}
          {msg.content_type === 'call' && (
            <div className="text-sm italic opacity-80">{msg.content}</div>
          )}
          {msg.content && msg.content_type !== 'poll' && (
            <div className="text-[14.5px] leading-snug break-words">{renderMarkdown(msg.content)}</div>
          )}
          {msg.poll && (
            <PollCard poll={msg.poll} onVote={(i) => onVote(msg.poll!.id, i)} />
          )}
          <div className="flex items-center justify-end gap-1 mt-0.5 text-[10px] opacity-70">
            {msg.is_silent && <span>🔕</span>}
            {msg.is_pinned && <Pin className="w-3 h-3" />}
            {msg.edited_at && <span>edited</span>}
            <span>{clock(msg.created_at)}</span>
            {mine && (msg.view_count > 0
              ? <CheckCheck className="w-3.5 h-3.5 text-sky-300" />
              : <Check className="w-3.5 h-3.5" />)}
          </div>
        </div>
        {Object.keys(tallies).length > 0 && (
          <div className={`flex flex-wrap gap-1 mt-1 ${mine ? 'justify-end' : ''}`}>
            {Object.entries(tallies).map(([e, c]) => (
              <button key={e} type="button" onClick={() => onReact(msg, e)} className="text-xs px-1.5 py-0.5 rounded-full bg-[var(--elev)] border border-[var(--border)]">
                {e} {c}
              </button>
            ))}
          </div>
        )}
        {commentId && onOpenComments && (
          <button type="button" onClick={() => onOpenComments(Number(commentId))} className="mt-1 text-[11px] text-[var(--accent)]">
            Open comments
          </button>
        )}
        <div className={`absolute -top-3 ${mine ? 'left-0' : 'right-0'} hidden group-hover:flex items-center gap-0.5 bg-[var(--elev)] border border-[var(--border)] rounded-full px-1 shadow`}>
          <button type="button" className="p-1" onClick={() => setPicker((v) => !v)} aria-label="React"><SmilePlus className="w-3.5 h-3.5" /></button>
          <button type="button" className="p-1" onClick={() => onReply(msg)} aria-label="Reply"><CornerUpLeft className="w-3.5 h-3.5" /></button>
          <button type="button" className="p-1" onClick={() => setMenu((v) => !v)} aria-label="More"><MoreHorizontal className="w-3.5 h-3.5" /></button>
        </div>
        {picker && (
          <div className="absolute z-20 bottom-full mb-1">
            <ReactionPicker onPick={(e) => { onReact(msg, e); setPicker(false); }} />
          </div>
        )}
        {menu && (
          <div className="absolute z-20 top-8 right-0 w-40 rounded-xl bg-[var(--elev)] border border-[var(--border)] shadow-xl py-1 text-sm">
            <button className="w-full text-left px-3 py-1.5 hover:bg-[var(--hover)]" onClick={() => { onReply(msg); setMenu(false); }}>Reply / quote</button>
            <button className="w-full text-left px-3 py-1.5 hover:bg-[var(--hover)]" onClick={() => { onForward(msg); setMenu(false); }}>Forward</button>
            <button className="w-full text-left px-3 py-1.5 hover:bg-[var(--hover)]" onClick={() => { onPin(msg); setMenu(false); }}>{msg.is_pinned ? 'Unpin' : 'Pin'}</button>
            {mine && <button className="w-full text-left px-3 py-1.5 hover:bg-[var(--hover)]" onClick={() => { onEdit(msg); setMenu(false); }}>Edit</button>}
            <button className="w-full text-left px-3 py-1.5 hover:bg-[var(--hover)]" onClick={() => { onDelete(msg, 'me'); setMenu(false); }}>Delete for me</button>
            <button className="w-full text-left px-3 py-1.5 hover:bg-[var(--hover)] text-rose-400" onClick={() => { onDelete(msg, 'everyone'); setMenu(false); }}>Delete for everyone</button>
          </div>
        )}
      </div>
    </div>
  );
}
