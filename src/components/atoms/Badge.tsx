export default function Badge({ count, className = '' }: { count?: number; className?: string }) {
  if (!count) return null;
  return (
    <span className={`min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--accent)] text-white text-[10px] font-bold grid place-items-center ${className}`}>
      {count > 99 ? '99+' : count}
    </span>
  );
}
