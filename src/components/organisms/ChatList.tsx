import { Link } from 'react-router-dom';
import { Archive, Search, SquarePen, Hash, Users, Bookmark, Megaphone } from 'lucide-react';
import Avatar from '../atoms/Avatar';
import Badge from '../atoms/Badge';
import type { Space } from '../../lib/types';
import { timeAgo } from '../../lib/format';

function icon(t: string) {
  if (t === 'channel') return <Megaphone className="w-3 h-3" />;
  if (t === 'group') return <Users className="w-3 h-3" />;
  if (t === 'saved') return <Bookmark className="w-3 h-3" />;
  if (t === 'comment') return <Hash className="w-3 h-3" />;
  return null;
}

export default function ChatList({
  spaces, activeId, query, onQuery, onSelect, onNew, folder, onFolder, showArchived, onToggleArchive,
}: {
  spaces: Space[];
  activeId?: number;
  query: string;
  onQuery: (q: string) => void;
  onSelect: (s: Space) => void;
  onNew: () => void;
  folder: string;
  onFolder: (f: string) => void;
  showArchived: boolean;
  onToggleArchive: () => void;
}) {
  const folders = ['all', ...new Set(spaces.map((s) => s.membership?.folder).filter(Boolean) as string[])];
  const filtered = spaces.filter((s) => {
    if (folder !== 'all' && s.membership?.folder !== folder) return false;
    if (!query) return true;
    const q = query.toLowerCase();
    return s.title.toLowerCase().includes(q) || (s.last_message?.content || '').toLowerCase().includes(q);
  });

  return (
    <div className="flex flex-col h-full bg-[var(--panel)] border-r border-[var(--border)]">
      <div className="px-3 pt-3 pb-2 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <input value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Search" className="w-full bg-[var(--input)] rounded-full pl-9 pr-3 py-2 text-sm outline-none" />
        </div>
        <Link to="/search" className="w-9 h-9 rounded-full grid place-items-center text-[var(--fg-dim)] hover:bg-[var(--hover)]" aria-label="Global search">
          <Search className="w-4 h-4" />
        </Link>
        <button type="button" onClick={onNew} className="w-9 h-9 rounded-full bg-[var(--accent)] text-white grid place-items-center" aria-label="New chat">
          <SquarePen className="w-4 h-4" />
        </button>
      </div>
      <div className="flex gap-1 px-3 pb-2 overflow-x-auto no-scrollbar">
        {folders.map((f) => (
          <button key={f} type="button" onClick={() => onFolder(f)} className={`text-[11px] px-2.5 py-1 rounded-full capitalize ${folder === f ? 'bg-[var(--accent)] text-white' : 'bg-[var(--hover)] text-[var(--fg-dim)]'}`}>
            {f}
          </button>
        ))}
        <button type="button" onClick={onToggleArchive} className={`text-[11px] px-2.5 py-1 rounded-full flex items-center gap-1 ${showArchived ? 'bg-[var(--accent)] text-white' : 'bg-[var(--hover)] text-[var(--fg-dim)]'}`}>
          <Archive className="w-3 h-3" /> Archive
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 && (
          <p className="text-center text-sm text-[var(--muted)] py-10">No conversations</p>
        )}
        {filtered.map((s) => {
          const last = s.last_message;
          const unread = s.membership?.unread_count || 0;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelect(s)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-[var(--hover)] ${activeId === s.id ? 'bg-[var(--hover)]' : ''}`}
            >
              <Avatar src={s.avatar_url} name={s.title} size={48} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[var(--muted)]">{icon(s.type)}</span>
                  <span className="font-semibold text-[15px] truncate flex-1">{s.title}</span>
                  <span className="text-[11px] text-[var(--muted)] shrink-0">{timeAgo(last?.created_at || s.created_at)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <p className="text-[13px] text-[var(--muted)] truncate flex-1">
                    {last?.deleted_at ? 'Message deleted' : (last?.content || last?.content_type || 'No messages yet')}
                  </p>
                  <Badge count={unread} />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
