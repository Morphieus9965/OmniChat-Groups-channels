import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Paperclip, Send, Smile, Mic, MapPin, UserRound, BarChart3, Clock, BellOff, X } from 'lucide-react';
import IconButton from '../atoms/IconButton';
import type { Message, QuickReply } from '../../lib/types';
import { loadDraft, saveDraft, clearDraft } from '../../lib/drafts';
import { uploadFile } from '../../lib/api';

const EMOJI = ['😀', '😂', '🥰', '😍', '😎', '😭', '🔥', '👍', '🙏', '🎉', '❤️', '😮', '🤔', '💯'];

export default function Composer({
  spaceId, reply, editing, onCancelReply, onSend, disabled, placeholder, quickReplies,
}: {
  spaceId: number;
  reply: Message | null;
  editing: Message | null;
  onCancelReply: () => void;
  onSend: (payload: Record<string, unknown>) => Promise<void>;
  disabled?: boolean;
  placeholder?: string;
  quickReplies?: QuickReply[];
}) {
  const [text, setText] = useState('');
  const [emoji, setEmoji] = useState(false);
  const [more, setMore] = useState(false);
  const [silent, setSilent] = useState(false);
  const [schedule, setSchedule] = useState('');
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState(['', '']);
  const [pollMulti, setPollMulti] = useState(false);
  const [pollQuiz, setPollQuiz] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    loadDraft(spaceId).then((d) => { if (d) setText(d); });
    setErr('');
  }, [spaceId]);

  useEffect(() => {
    if (editing) setText(editing.content);
  }, [editing]);

  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { saveDraft(spaceId, text); }, 2000);
    return () => { if (timer.current) window.clearTimeout(timer.current); };
  }, [text, spaceId]);

  const submit = async () => {
    const value = text.trim();
    if (!value && !pollOpen) return;
    setBusy(true);
    setErr('');
    try {
      if (pollOpen) {
        const options = pollOpts.map((o) => o.trim()).filter(Boolean);
        if (options.length < 2) { setErr('Need 2 options'); setBusy(false); return; }
        await onSend({
          content: pollQ || value, content_type: 'poll',
          poll: { question: pollQ || value, options, is_multi: pollMulti, is_quiz: pollQuiz, is_anonymous: true },
          reply_to_id: reply?.id, is_silent: silent, scheduled_at: schedule || undefined,
        });
        setPollOpen(false); setPollQ(''); setPollOpts(['', '']);
      } else {
        await onSend({
          content: value, content_type: 'text',
          reply_to_id: reply?.id, quote_text: reply ? (reply.content || '').slice(0, 140) : '',
          is_silent: silent, scheduled_at: schedule || undefined,
          edit_id: editing?.id,
        });
      }
      setText('');
      setSilent(false);
      setSchedule('');
      await clearDraft(spaceId);
      onCancelReply();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Send failed');
    } finally {
      setBusy(false);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (e.altKey) setSilent(true);
      submit();
    }
  };

  const attach = async (file: File) => {
    setBusy(true); setErr('');
    try {
      const up = await uploadFile(file);
      const isImg = file.type.startsWith('image/');
      const isVid = file.type.startsWith('video/');
      const isAud = file.type.startsWith('audio/');
      await onSend({
        content: text.trim(), content_type: isImg ? 'image' : isVid ? 'video' : isAud ? 'voice' : 'file',
        media_url: up.url, media_type: up.contentType, media_name: up.name, media_size: up.size,
        reply_to_id: reply?.id, is_silent: silent,
      });
      setText('');
      onCancelReply();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Upload failed');
    } finally { setBusy(false); }
  };

  const shareLoc = async () => {
    setMore(false);
    if (!navigator.geolocation) { setErr('Geolocation unavailable'); return; }
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        await onSend({
          content: '📍 Location', content_type: 'location',
          metadata: { lat: pos.coords.latitude, lng: pos.coords.longitude, venue: 'Shared location' },
        });
      } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); }
    }, () => setErr('Location denied'));
  };

  return (
    <div className="border-t border-[var(--border)] bg-[var(--panel)] px-2 py-2">
      {(reply || editing) && (
        <div className="flex items-center gap-2 mx-2 mb-2 px-3 py-1.5 rounded-lg bg-[var(--hover)] text-sm">
          <div className="flex-1 truncate">
            <div className="text-[10px] uppercase text-[var(--accent)]">{editing ? 'Editing' : 'Replying'}</div>
            <div className="truncate text-[var(--fg-dim)]">{(editing || reply)?.content}</div>
          </div>
          <button type="button" onClick={onCancelReply}><X className="w-4 h-4" /></button>
        </div>
      )}
      {pollOpen && (
        <div className="mx-2 mb-2 p-3 rounded-xl bg-[var(--hover)] space-y-2">
          <input value={pollQ} onChange={(e) => setPollQ(e.target.value)} placeholder="Question" className="oc-input" />
          {pollOpts.map((o, i) => (
            <input key={i} value={o} onChange={(e) => setPollOpts((arr) => arr.map((x, j) => j === i ? e.target.value : x))} placeholder={`Option ${i + 1}`} className="oc-input" />
          ))}
          {pollOpts.length < 12 && <button type="button" className="text-xs text-[var(--accent)]" onClick={() => setPollOpts((a) => [...a, ''])}>+ option</button>}
          <div className="flex gap-3 text-xs">
            <label className="flex items-center gap-1"><input type="checkbox" checked={pollMulti} onChange={(e) => setPollMulti(e.target.checked)} /> Multi</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={pollQuiz} onChange={(e) => setPollQuiz(e.target.checked)} /> Quiz</label>
          </div>
        </div>
      )}
      {quickReplies && quickReplies.length > 0 && (
        <div className="flex gap-1 overflow-x-auto px-2 pb-1">
          {quickReplies.map((q) => (
            <button key={q.id} type="button" className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--hover)] shrink-0" onClick={() => setText(q.body)}>
              /{q.shortcut}
            </button>
          ))}
        </div>
      )}
      {err && <div className="text-xs text-rose-400 px-3 pb-1">{err}</div>}
      <div className="flex items-end gap-1">
        <IconButton label="Attach" onClick={() => fileRef.current?.click()}><Paperclip className="w-5 h-5" /></IconButton>
        <input ref={fileRef} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) attach(f); e.target.value = ''; }} />
        <div className="relative">
          <IconButton label="Emoji" onClick={() => setEmoji((v) => !v)}><Smile className="w-5 h-5" /></IconButton>
          {emoji && (
            <div className="absolute bottom-10 left-0 z-20 p-2 rounded-xl bg-[var(--elev)] border border-[var(--border)] grid grid-cols-7 gap-1">
              {EMOJI.map((e) => <button key={e} type="button" onClick={() => { setText((t) => t + e); setEmoji(false); }}>{e}</button>)}
            </div>
          )}
        </div>
        <textarea
          ref={ta}
          value={text}
          disabled={disabled || busy}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          rows={1}
          placeholder={placeholder || 'Message'}
          className="flex-1 resize-none max-h-32 min-h-[40px] bg-[var(--input)] rounded-2xl px-3 py-2 text-sm outline-none"
        />
        <IconButton label="More" onClick={() => setMore((v) => !v)}><Mic className="w-5 h-5" /></IconButton>
        <IconButton label={silent ? 'Silent send' : 'Send'} onClick={submit} disabled={busy}>
          {silent ? <BellOff className="w-5 h-5" /> : <Send className="w-5 h-5" />}
        </IconButton>
      </div>
      {more && (
        <div className="flex flex-wrap gap-2 mt-2 px-2 text-xs">
          <button type="button" className="oc-chip" onClick={() => { setPollOpen((v) => !v); setMore(false); }}><BarChart3 className="w-3.5 h-3.5" /> Poll</button>
          <button type="button" className="oc-chip" onClick={shareLoc}><MapPin className="w-3.5 h-3.5" /> Location</button>
          <button type="button" className="oc-chip" onClick={async () => {
            setMore(false);
            await onSend({ content: 'Contact card', content_type: 'contact', metadata: { name: 'Shared contact', phone: '+1 555 0100' } });
          }}><UserRound className="w-3.5 h-3.5" /> Contact</button>
          <button type="button" className={`oc-chip ${silent ? 'active' : ''}`} onClick={() => setSilent((v) => !v)}><BellOff className="w-3.5 h-3.5" /> Silent</button>
          <label className="oc-chip"><Clock className="w-3.5 h-3.5" />
            <input type="datetime-local" value={schedule} onChange={(e) => setSchedule(e.target.value ? new Date(e.target.value).toISOString() : '')} className="bg-transparent text-[11px]" />
          </label>
        </div>
      )}
    </div>
  );
}
