import { useEffect, useState } from 'react';
import { X, Link2, Ban, VolumeX, UserPlus, Shield, FileDown, QrCode } from 'lucide-react';
import type { InviteLink, Membership, Report, Space } from '../../lib/types';
import Avatar from '../atoms/Avatar';
import { get, post, put, del } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { presence, timeAgo } from '../../lib/format';

const PERM_KEYS: { key: keyof Membership; label: string }[] = [
  { key: 'perms_send_text', label: 'Send text' },
  { key: 'perms_send_media', label: 'Send media' },
  { key: 'perms_send_polls', label: 'Send polls' },
  { key: 'perms_create_polls', label: 'Create polls' },
  { key: 'perms_add_members', label: 'Add members' },
  { key: 'perms_invite', label: 'Invite' },
  { key: 'perms_pin', label: 'Pin' },
  { key: 'perms_change_info', label: 'Change info' },
  { key: 'perms_delete_messages', label: 'Delete messages' },
  { key: 'perms_ban', label: 'Ban' },
  { key: 'perms_manage_topics', label: 'Manage topics' },
];

export default function SidebarInfo({ space, onClose, onChanged }: { space: Space; onClose: () => void; onChanged: () => void }) {
  const { profile } = useAuth();
  const [tab, setTab] = useState<'info' | 'members' | 'invites' | 'reports'>('info');
  const [members, setMembers] = useState<Membership[]>([]);
  const [invites, setInvites] = useState<InviteLink[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [sort, setSort] = useState('joined_at');
  const [q, setQ] = useState('');
  const [addName, setAddName] = useState('');
  const [err, setErr] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const mem = space.membership;
  const admin = mem?.role === 'owner' || mem?.role === 'coadmin';

  const loadMembers = async () => {
    try {
      const data = await get<Membership[]>(`/api/members?space_id=${space.id}&sort=${sort}&q=${encodeURIComponent(q)}`);
      setMembers(data);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); }
  };
  const loadInvites = async () => {
    try { setInvites(await get<InviteLink[]>(`/api/invites?space_id=${space.id}`)); } catch { /* */ }
  };
  const loadReports = async () => {
    try { setReports(await get<Report[]>(`/api/reports?space_id=${space.id}`)); } catch { /* */ }
  };

  useEffect(() => { loadMembers(); }, [space.id, sort, q]);
  useEffect(() => { if (tab === 'invites') loadInvites(); if (tab === 'reports') loadReports(); }, [tab, space.id]);

  const act = async (action: string, ids?: number[]) => {
    setErr('');
    try {
      await put('/api/members', { space_id: space.id, action, user_ids: ids || selected });
      setSelected([]);
      await loadMembers();
    } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); }
  };

  const exportCsv = () => {
    const header = 'username,display,role,joined,last_active\n';
    const rows = members.map((m) => [m.profile?.username, m.profile?.display_name, m.role, m.joined_at, m.last_active].join(',')).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${space.handle || 'members'}.csv`;
    a.click();
  };

  const createInvite = async () => {
    await post('/api/invites', { space_id: space.id, max_uses: 50 });
    await loadInvites();
  };

  const joinUrl = (token: string) => `${window.location.origin}/join/${token}`;

  return (
    <aside className="w-full md:w-[340px] h-full bg-[var(--panel)] border-l border-[var(--border)] flex flex-col">
      <div className="h-14 flex items-center justify-between px-3 border-b border-[var(--border)]">
        <span className="font-semibold">Details</span>
        <button type="button" onClick={onClose} aria-label="Close"><X className="w-5 h-5" /></button>
      </div>
      <div className="flex text-xs border-b border-[var(--border)]">
        {(['info', 'members', 'invites', 'reports'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`flex-1 py-2 capitalize ${tab === t ? 'text-[var(--accent)] border-b-2 border-[var(--accent)]' : 'text-[var(--muted)]'}`}>{t}</button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {err && <p className="text-xs text-rose-400">{err}</p>}
        {tab === 'info' && (
          <>
            <div className="flex flex-col items-center text-center">
              <Avatar src={space.avatar_url} name={space.title} size={88} />
              <h2 className="mt-3 text-lg font-semibold">{space.title}</h2>
              {space.handle && <p className="text-sm text-[var(--accent)]">@{space.handle}</p>}
              <p className="text-sm text-[var(--muted)] mt-1">{space.description}</p>
              <p className="text-xs text-[var(--muted)] mt-2">{space.member_count} members · {space.type} · {space.is_public ? 'public' : 'private'}</p>
            </div>
            {admin && (
              <div className="space-y-2">
                <label className="text-xs text-[var(--muted)]">Slow mode
                  <select className="oc-input mt-1" defaultValue={space.slow_mode} onChange={async (e) => { await put('/api/spaces', { id: space.id, slow_mode: Number(e.target.value) }); onChanged(); }}>
                    {[0, 5, 30, 60, 300].map((s) => <option key={s} value={s}>{s === 0 ? 'Off' : s < 60 ? `${s}s` : `${s / 60}m`}</option>)}
                  </select>
                </label>
                {space.type === 'channel' && (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" defaultChecked={space.anonymous_posting} onChange={async (e) => { await put('/api/spaces', { id: space.id, anonymous_posting: e.target.checked }); onChanged(); }} />
                    Anonymous posting
                  </label>
                )}
                {space.type === 'comment' && (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" defaultChecked={space.comments_locked} onChange={async (e) => { await put('/api/spaces', { id: space.id, comments_locked: e.target.checked }); onChanged(); }} />
                    Lock thread
                  </label>
                )}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 text-sm">
              <button type="button" className="oc-chip justify-center" onClick={async () => { await put('/api/spaces', { id: space.id, archived: true }); onChanged(); }}><VolumeX className="w-4 h-4" /> Archive</button>
              <button type="button" className="oc-chip justify-center text-rose-400" onClick={async () => { await del('/api/spaces', { id: space.id }); onChanged(); }}><Ban className="w-4 h-4" /> Leave</button>
            </div>
          </>
        )}

        {tab === 'members' && (
          <>
            <div className="flex gap-2">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members" className="oc-input flex-1" />
              <select value={sort} onChange={(e) => setSort(e.target.value)} className="oc-input w-28">
                <option value="joined_at">Joined</option>
                <option value="last_active">Active</option>
                <option value="alpha">A–Z</option>
              </select>
            </div>
            {admin && (
              <div className="flex gap-1 flex-wrap">
                <button type="button" className="oc-chip" onClick={() => act('mute', selected)}><VolumeX className="w-3 h-3" /> Mute</button>
                <button type="button" className="oc-chip" onClick={() => act('ban', selected)}><Ban className="w-3 h-3" /> Ban</button>
                <button type="button" className="oc-chip" onClick={() => act('promote', selected)}><Shield className="w-3 h-3" /> Promote</button>
                <button type="button" className="oc-chip" onClick={exportCsv}><FileDown className="w-3 h-3" /> CSV</button>
              </div>
            )}
            {admin && (
              <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); await post('/api/members', { space_id: space.id, username: addName }); setAddName(''); loadMembers(); }}>
                <input value={addName} onChange={(e) => setAddName(e.target.value)} placeholder="Add @username" className="oc-input flex-1" />
                <button type="submit" className="oc-chip"><UserPlus className="w-4 h-4" /></button>
              </form>
            )}
            <ul className="space-y-1">
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-2 py-1.5">
                  {admin && <input type="checkbox" checked={selected.includes(m.id)} onChange={(e) => setSelected((s) => e.target.checked ? [...s, m.id] : s.filter((x) => x !== m.id))} />}
                  <Avatar src={m.profile?.avatar_url} name={m.profile?.display_name} size={36} online={m.profile?.status === 'active'} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{m.profile?.display_name} {m.user_id === profile?.id && <span className="text-[var(--muted)]">(you)</span>}</div>
                    <div className="text-[11px] text-[var(--muted)]">@{m.profile?.username} · {m.role} · {presence(m.profile?.status, m.profile?.last_seen, m.profile?.privacy_online !== false) || timeAgo(m.last_active)}</div>
                  </div>
                </li>
              ))}
            </ul>
            {admin && members[0] && mem?.role === 'owner' && (
              <div className="pt-2 border-t border-[var(--border)]">
                <p className="text-xs text-[var(--muted)] mb-2">Default regular permissions (applied on promote/demote)</p>
                <div className="grid grid-cols-2 gap-1 text-[11px]">
                  {PERM_KEYS.map((p) => <span key={p.key} className="px-2 py-1 rounded bg-[var(--hover)]">{p.label}</span>)}
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'invites' && (
          <>
            <button type="button" className="oc-btn w-full" onClick={createInvite}><Link2 className="w-4 h-4" /> New invite link</button>
            {invites.map((inv) => (
              <div key={inv.id} className={`p-3 rounded-xl border border-[var(--border)] ${inv.revoked ? 'opacity-50' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <code className="text-xs break-all">{joinUrl(inv.token)}</code>
                  <QrCode className="w-8 h-8 shrink-0 text-[var(--muted)]" />
                </div>
                <p className="text-[11px] text-[var(--muted)] mt-1">
                  {inv.use_count}/{inv.max_uses || '∞'} uses · {inv.expires_at ? `exp ${new Date(inv.expires_at).toLocaleDateString()}` : 'no expiry'} · {inv.require_approval ? 'approval' : 'instant'}
                </p>
                <div className="flex gap-2 mt-2">
                  <button type="button" className="text-xs text-[var(--accent)]" onClick={() => navigator.clipboard.writeText(joinUrl(inv.token))}>Copy</button>
                  {!inv.revoked && <button type="button" className="text-xs text-rose-400" onClick={async () => { await del('/api/invites', { id: inv.id }); loadInvites(); }}>Revoke</button>}
                </div>
              </div>
            ))}
          </>
        )}

        {tab === 'reports' && (
          <>
            {reports.length === 0 && <p className="text-sm text-[var(--muted)]">No reports</p>}
            {reports.map((r) => (
              <div key={r.id} className="p-3 rounded-xl border border-[var(--border)]">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{r.category}</span>
                  <span className="text-[var(--muted)] text-xs">{r.status}</span>
                </div>
                <p className="text-xs mt-1">{r.details}</p>
                {admin && r.status === 'open' && (
                  <div className="flex gap-2 mt-2">
                    <button type="button" className="text-xs text-rose-400" onClick={async () => { await put('/api/reports', { id: r.id, action: 'delete', space_id: space.id }); loadReports(); }}>Delete msg</button>
                    <button type="button" className="text-xs" onClick={async () => { await put('/api/reports', { id: r.id, action: 'dismiss', space_id: space.id }); loadReports(); }}>Dismiss</button>
                  </div>
                )}
              </div>
            ))}
            <form className="space-y-2 pt-2 border-t border-[var(--border)]" onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              await post('/api/reports', { space_id: space.id, category: fd.get('cat'), details: fd.get('details') });
              e.currentTarget.reset();
              loadReports();
            }}>
              <select name="cat" className="oc-input" defaultValue="Spam">
                {['Spam', 'Violence', 'ChildAbuse', 'Harass', 'Impersonation', 'Copyright'].map((c) => <option key={c}>{c}</option>)}
              </select>
              <input name="details" className="oc-input" placeholder="Optional details" />
              <button type="submit" className="oc-btn w-full">File report</button>
            </form>
          </>
        )}
      </div>
    </aside>
  );
}
