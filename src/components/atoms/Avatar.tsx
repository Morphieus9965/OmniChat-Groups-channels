import { initials, hueFrom } from '../../lib/format';

export default function Avatar({
  src, name, size = 40, online, ring, className = '',
}: {
  src?: string | null;
  name?: string;
  size?: number;
  online?: boolean;
  ring?: boolean;
  className?: string;
}) {
  const label = initials(name);
  return (
    <div className={`relative shrink-0 ${className}`} style={{ width: size, height: size }}>
      <div
        className={`overflow-hidden rounded-full w-full h-full grid place-items-center text-white font-semibold ${ring ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--panel)]' : ''}`}
        style={{ background: src ? 'transparent' : hueFrom(name || '?'), fontSize: size * 0.36 }}
      >
        {src ? <img src={src} alt={name || ''} className="w-full h-full object-cover" /> : label}
      </div>
      {online && (
        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#25d366] ring-2 ring-[var(--panel)]" />
      )}
    </div>
  );
}
