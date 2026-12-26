import type { Poll } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';

export default function PollCard({ poll, onVote, onClose }: { poll: Poll; onVote: (i: number) => void; onClose?: () => void }) {
  const { profile } = useAuth();
  const votes = poll.votes || [];
  const total = votes.length || 1;
  const mine = votes.filter((v) => v.user_id === profile?.id).map((v) => v.option_index);
  const closed = !!(poll.closes_at && new Date(poll.closes_at) < new Date());
  const opts = Array.isArray(poll.options) ? poll.options : [];

  return (
    <div className="mt-1 min-w-[220px]">
      <p className="font-semibold text-sm mb-2">{poll.question}</p>
      <div className="flex flex-wrap gap-1 mb-2">
        {poll.is_quiz && <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">Quiz</span>}
        {poll.is_multi && <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">Multi</span>}
        {poll.is_anonymous && <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-white/10 text-[var(--muted)]">Anon</span>}
        {closed && <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">Closed</span>}
      </div>
      <div className="space-y-1.5">
        {opts.map((opt, i) => {
          const count = votes.filter((v) => v.option_index === i).length;
          const pct = Math.round((count / total) * 100);
          const selected = mine.includes(i);
          const correct = poll.is_quiz && poll.correct_option === i;
          return (
            <button
              key={i}
              type="button"
              disabled={closed}
              onClick={() => onVote(i)}
              className={`relative w-full text-left overflow-hidden rounded-lg border px-2.5 py-1.5 text-sm ${selected ? 'border-[var(--accent)]' : 'border-[var(--border)]'} ${correct ? 'ring-1 ring-emerald-400' : ''}`}
            >
              <span className="absolute inset-y-0 left-0 bg-[var(--accent)]/20" style={{ width: `${pct}%` }} />
              <span className="relative flex justify-between gap-2">
                <span>{opt}</span>
                <span className="text-[var(--muted)] text-xs">{count} · {pct}%</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between mt-1.5">
        <span className="text-[10px] text-[var(--muted)]">{votes.length} vote{votes.length === 1 ? '' : 's'}</span>
        {onClose && !closed && <button type="button" className="text-[10px] text-[var(--accent)]" onClick={onClose}>Close poll</button>}
      </div>
    </div>
  );
}
