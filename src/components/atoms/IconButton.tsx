import type { ButtonHTMLAttributes, ReactNode } from 'react';

export default function IconButton({
  children, label, active, className = '', ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode; label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`w-9 h-9 rounded-full grid place-items-center transition hover:bg-[var(--hover)] text-[var(--fg-dim)] ${active ? 'text-[var(--accent)] bg-[var(--hover)]' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
