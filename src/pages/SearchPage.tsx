import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { get } from '../lib/api';
import type { Message, Space } from '../lib/types';
import Avatar from '../components/atoms/Avatar';

export default function SearchPage() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [res, setRes] = useState<{ messages: Message[]; spaces: Space[]; people: { id: number; username: string; display_name: string; avatar_url: string; bio: string }[] }>({ messages: [], spaces: [], people: [] });
  const [err, setErr] = useState('');

  const run = async (next = q, f = filter) => {
    setErr('');
    try {
      const data = await get<typeof res>(`/api/search?q=${encodeURIComponent(next)}&filter=${f}`);
      setRes(data);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Search failed'); }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      <header className="h-14 flex items-center gap-2 px-3 border-b border-[var(--border)] bg-[var(--panel)]">
        <button type="button" onClick={() => nav('/')}><ArrowLeft className="w-5 h-5" /></button>
        <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); run(e.target.value); }} placeholder="Search messages, people, spaces" className="flex-1 bg-transparent outline-none" />
      </header>
      <div className="flex gap-2 p-3 overflow-x-auto">
        {['all', 'media', 'files', 'links', 'polls'].map((f) => (
          <button key={f} type="button" className={`oc-chip ${filter === f ? 'active' : ''}`} onClick={() => { setFilter(f); run(q, f); }}>{f}</button>
        ))}
      </div>
      {err && <p className="px-4 text-sm text-rose-400">{err}</p>}
      <div className="max-w-2xl mx-auto px-4 space-y-4 pb-10">
        {res.people.length > 0 && <h3 className="text-xs uppercase text-[var(--muted)]">People</h3>}
        {res.people.map((p) => (
          <div key={p.id} className="flex items-center gap-3">
            <Avatar src={p.avatar_url} name={p.display_name} size={36} />
            <div><div className="font-medium">{p.display_name}</div><div className="text-xs text-[var(--muted)]">@{p.username}</div></div>
          </div>
        ))}
        {res.spaces.length > 0 && <h3 className="text-xs uppercase text-[var(--muted)]">Spaces</h3>}
        {res.spaces.map((s) => (
          <button key={s.id} type="button" className="flex items-center gap-3 w-full text-left" onClick={() => nav(`/c/${s.id}`)}>
            <Avatar src={s.avatar_url} name={s.title} size={36} />
            <div><div className="font-medium">{s.title}</div><div className="text-xs text-[var(--muted)]">@{s.handle}</div></div>
          </button>
        ))}
        {res.messages.length > 0 && <h3 className="text-xs uppercase text-[var(--muted)]">Messages</h3>}
        {res.messages.map((m) => (
          <button key={m.id} type="button" className="block w-full text-left p-3 rounded-xl bg-[var(--panel)]" onClick={() => nav(`/c/${m.space_id}`)}>
            <div className="text-sm" dangerouslySetInnerHTML={{ __html: highlight(m.content, q) }} />
            <div className="text-[11px] text-[var(--muted)] mt-1">{m.content_type} · {new Date(m.created_at).toLocaleString()}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

function highlight(text: string, q: string) {
  if (!q) return text.replace(/</g, '&lt;');
  const safe = text.replace(/</g, '&lt;');
  const re = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig');
  return safe.replace(re, '<mark>$1</mark>');
}
