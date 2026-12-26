import type { ReactNode } from 'react';

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function renderMarkdown(raw: string): ReactNode {
  if (!raw) return null;
  const lines = raw.split('\n');
  const out: ReactNode[] = [];
  lines.forEach((line, i) => {
    const key = `l${i}`;
    const quote = line.startsWith('> ');
    const list = /^[-*]\s+/.test(line);
    const body = quote ? line.slice(2) : list ? line.replace(/^[-*]\s+/, '') : line;
    const nodes = inline(body, `${key}-`);
    if (quote) out.push(<blockquote key={key} className="md-quote">{nodes}</blockquote>);
    else if (list) out.push(<div key={key} className="md-li"><span className="md-bullet">•</span>{nodes}</div>);
    else out.push(<div key={key}>{nodes}</div>);
  });
  return <>{out}</>;
}

function inline(text: string, pfx: string): ReactNode[] {
  const re = /(`[^`]+`)|(\|\|[^|]+\|\|)|(\*\*[^*]+\*\*)|(__[^_]+__)|(\*[^*]+\*)|(_[^_]+_)|(~[^~]+~)|(\[[^\]]+\]\(https?:\/\/[^)]+\))|(https?:\/\/[^\s]+)/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) nodes.push(<span key={`${pfx}${i++}`}>{text.slice(last, m.index)}</span>);
    const t = m[0];
    if (t.startsWith('`')) nodes.push(<code key={`${pfx}${i++}`} className="md-mono">{t.slice(1, -1)}</code>);
    else if (t.startsWith('||')) nodes.push(<Spoiler key={`${pfx}${i++}`} text={t.slice(2, -2)} />);
    else if (t.startsWith('**') || t.startsWith('__')) nodes.push(<strong key={`${pfx}${i++}`}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('*') || t.startsWith('_')) nodes.push(<em key={`${pfx}${i++}`}>{t.slice(1, -1)}</em>);
    else if (t.startsWith('~')) nodes.push(<s key={`${pfx}${i++}`}>{t.slice(1, -1)}</s>);
    else if (t.startsWith('[')) {
      const mm = t.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
      if (mm) nodes.push(<a key={`${pfx}${i++}`} href={mm[2]} target="_blank" rel="noreferrer" className="md-link">{mm[1]}</a>);
    } else {
      nodes.push(<a key={`${pfx}${i++}`} href={t} target="_blank" rel="noreferrer" className="md-link">{t}</a>);
    }
    last = m.index + t.length;
  }
  if (last < text.length) nodes.push(<span key={`${pfx}${i++}`}>{text.slice(last)}</span>);
  return nodes;
}

function Spoiler({ text }: { text: string }) {
  return (
    <span className="md-spoiler" onClick={(e) => (e.currentTarget as HTMLElement).classList.toggle('open')}>
      {text}
    </span>
  );
}

export function firstUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s]+/);
  return m ? m[0] : null;
}

export { escapeHtml };
