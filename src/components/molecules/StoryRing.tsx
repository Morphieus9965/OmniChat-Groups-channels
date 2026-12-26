import Avatar from '../atoms/Avatar';
import type { Story } from '../../lib/types';

export default function StoryRing({
  stories, onOpen, onAdd,
}: {
  stories: Story[];
  onOpen: (s: Story) => void;
  onAdd: () => void;
}) {
  const groups = new Map<number, Story[]>();
  for (const s of stories) {
    const arr = groups.get(s.user_id) || [];
    arr.push(s);
    groups.set(s.user_id, arr);
  }
  return (
    <div className="flex gap-3 overflow-x-auto px-3 py-2 no-scrollbar">
      <button type="button" onClick={onAdd} className="flex flex-col items-center gap-1 shrink-0">
        <div className="w-14 h-14 rounded-full bg-[var(--hover)] grid place-items-center text-[var(--accent)] text-2xl font-light border border-dashed border-[var(--border)]">+</div>
        <span className="text-[10px] text-[var(--muted)]">Your story</span>
      </button>
      {[...groups.entries()].map(([uid, list]) => {
        const latest = list[0];
        const unseen = list.some((s) => !s.seen);
        return (
          <button key={uid} type="button" onClick={() => onOpen(latest)} className="flex flex-col items-center gap-1 shrink-0 w-16">
            <div className={`p-[2px] rounded-full ${unseen ? 'bg-gradient-to-br from-[#25d366] to-[#128c7e]' : 'bg-[var(--border)]'}`}>
              <Avatar src={latest.author?.avatar_url} name={latest.author?.display_name} size={52} />
            </div>
            <span className="text-[10px] truncate w-full text-center text-[var(--fg-dim)]">{latest.author?.display_name?.split(' ')[0]}</span>
          </button>
        );
      })}
    </div>
  );
}
