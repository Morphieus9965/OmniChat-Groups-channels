const EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🔥', '👏', '🎉', '🙏', '💯', '👎', '🤔', '😍', '🤯', '👀'];

export default function ReactionPicker({ onPick }: { onPick: (e: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1 p-2 rounded-2xl bg-[var(--elev)] shadow-xl border border-[var(--border)] max-w-[260px]">
      {EMOJI.map((e) => (
        <button key={e} type="button" className="w-8 h-8 rounded-lg hover:bg-[var(--hover)] text-lg" onClick={() => onPick(e)}>{e}</button>
      ))}
    </div>
  );
}
