import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { get, put } from '../lib/api';
import Avatar from '../components/atoms/Avatar';
import type { Space } from '../lib/types';

export default function Join() {
  const { token } = useParams();
  const nav = useNavigate();
  const [info, setInfo] = useState<{ space: Space; member_count: number; link: { require_approval: boolean } } | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    get<{ space: Space; member_count: number; link: { require_approval: boolean } }>(`/api/invites?token=${token}`)
      .then(setInfo)
      .catch((e) => setErr(e instanceof Error ? e.message : 'Invalid invite'));
  }, [token]);

  const join = async () => {
    setBusy(true); setErr('');
    try {
      const res = await put<{ space_id: number; pending?: boolean }>('/api/invites', { token, action: 'join' });
      nav(`/c/${res.space_id}`);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Join failed'); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen grid place-items-center bg-[var(--bg)] p-6">
      <div className="w-full max-w-sm text-center bg-[var(--panel)] rounded-2xl p-8 border border-[var(--border)]">
        {err && <p className="text-rose-400 text-sm mb-3">{err}</p>}
        {info && (
          <>
            <Avatar src={info.space.avatar_url} name={info.space.title} size={80} className="mx-auto" />
            <h1 className="mt-4 text-xl font-semibold">{info.space.title}</h1>
            <p className="text-sm text-[var(--muted)] mt-1">{info.space.description}</p>
            <p className="text-xs text-[var(--muted)] mt-2">{info.member_count} members · {info.space.type}</p>
            <button type="button" disabled={busy} onClick={join} className="oc-btn w-full mt-6">
              {info.link.require_approval ? 'Request to join' : 'Join space'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
