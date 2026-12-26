import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import supabase from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { get, post, put, del, uploadFile } from '../lib/api';
import type { Catalog, DeviceSession, Product, QuickReply } from '../lib/types';
import Avatar from '../components/atoms/Avatar';

export default function Settings() {
  const nav = useNavigate();
  const { profile, refreshProfile } = useAuth();
  const { theme, setTheme } = useTheme();
  const [tab, setTab] = useState('profile');
  const [form, setForm] = useState({
    display_name: profile?.display_name || '',
    username: profile?.username || '',
    bio: profile?.bio || '',
    privacy_read_receipts: profile?.privacy_read_receipts ?? true,
    privacy_online: profile?.privacy_online ?? true,
    is_business: profile?.is_business ?? false,
    greeting: profile?.greeting || '',
    away_message: profile?.away_message || '',
  });
  const [devices, setDevices] = useState<DeviceSession[]>([]);
  const [catalogs, setCatalogs] = useState<Catalog[]>([]);
  const [tx, setTx] = useState<{ id: number; amount: number; currency: string; method: string; status: string; created_at: string; note: string }[]>([]);
  const [quick, setQuick] = useState<QuickReply[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [product, setProduct] = useState({ name: '', price: '', stock: '', sku: '' });
  const [shortcut, setShortcut] = useState({ shortcut: '', body: '' });

  useEffect(() => {
    if (profile) setForm((f) => ({ ...f, display_name: profile.display_name, username: profile.username, bio: profile.bio, privacy_read_receipts: profile.privacy_read_receipts, privacy_online: profile.privacy_online, is_business: profile.is_business, greeting: profile.greeting, away_message: profile.away_message }));
  }, [profile]);

  useEffect(() => {
    get<DeviceSession[]>('/api/devices').then(setDevices).catch(() => {});
    get<Catalog[]>('/api/catalog').then(setCatalogs).catch(() => {});
    get<typeof tx>('/api/transactions').then(setTx).catch(() => {});
    get<QuickReply[]>('/api/quickreplies').then(setQuick).catch(() => {});
  }, []);

  const save = async () => {
    setErr(''); setMsg('');
    try {
      await put('/api/me', form);
      await refreshProfile();
      setMsg('Saved');
    } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); }
  };

  const exportTheme = () => {
    const blob = new Blob([JSON.stringify({ theme, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'omnichat-theme.json'; a.click();
  };

  const importTheme = async (file: File) => {
    const json = JSON.parse(await file.text());
    if (json.theme) setTheme(json.theme);
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      <header className="h-14 flex items-center gap-2 px-3 border-b border-[var(--border)] bg-[var(--panel)] sticky top-0">
        <button type="button" onClick={() => nav('/')} aria-label="Back"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="font-semibold">Settings</h1>
      </header>
      <div className="max-w-3xl mx-auto p-4 grid md:grid-cols-[200px_1fr] gap-6">
        <nav className="space-y-1 text-sm">
          {['profile', 'privacy', 'devices', 'business', 'catalog', 'payments', 'theme', 'architecture'].map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)} className={`w-full text-left px-3 py-2 rounded-lg capitalize ${tab === t ? 'bg-[var(--hover)] text-[var(--accent)]' : ''}`}>{t}</button>
          ))}
          <button type="button" className="w-full text-left px-3 py-2 rounded-lg text-rose-400" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </nav>
        <section className="space-y-4">
          {msg && <p className="text-sm text-emerald-400">{msg}</p>}
          {err && <p className="text-sm text-rose-400">{err}</p>}

          {tab === 'profile' && (
            <>
              <div className="flex items-center gap-4">
                <Avatar src={profile?.avatar_url} name={profile?.display_name} size={72} />
                <label className="oc-chip cursor-pointer">Change photo
                  <input type="file" accept="image/*" hidden onChange={async (e) => {
                    const f = e.target.files?.[0]; if (!f) return;
                    const up = await uploadFile(f);
                    await put('/api/me', { avatar_url: up.url });
                    await refreshProfile();
                  }} />
                </label>
              </div>
              <input className="oc-input" value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} placeholder="Display name" maxLength={50} />
              <input className="oc-input" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="Username" />
              <textarea className="oc-input" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="Bio" maxLength={140} />
              <button type="button" className="oc-btn" onClick={save}>Save profile</button>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.privacy_read_receipts} onChange={(e) => setForm({ ...form, privacy_read_receipts: e.target.checked })} /> Read receipts</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.privacy_online} onChange={(e) => setForm({ ...form, privacy_online: e.target.checked })} /> Show online status</label>
              <p className="text-xs text-[var(--muted)]">Last seen visibility: Everyone / Contacts / Nobody (mapped to the online toggle plus exceptions in secret chats).</p>
              <button type="button" className="oc-btn" onClick={save}>Save privacy</button>
            </>
          )}

          {tab === 'devices' && (
            <>
              <p className="text-sm text-[var(--muted)]">Up to 4 linked companions. Pairing uses QR + ECDH.</p>
              {devices.map((d) => (
                <div key={d.id} className="flex items-center justify-between p-3 rounded-xl border border-[var(--border)]">
                  <div>
                    <div className="font-medium text-sm">{d.device_name} {d.is_primary && '· primary'}</div>
                    <div className="text-xs text-[var(--muted)]">{d.device_type} · {d.revoked ? 'revoked' : 'active'}</div>
                  </div>
                  {!d.revoked && <button type="button" className="text-xs text-rose-400" onClick={async () => { await del('/api/devices', { id: d.id }); setDevices(await get('/api/devices')); }}>Revoke</button>}
                </div>
              ))}
              <button type="button" className="oc-btn" onClick={async () => { await post('/api/devices', { device_name: 'Companion desktop', device_type: 'desktop' }); setDevices(await get('/api/devices')); }}>Link companion</button>
            </>
          )}

          {tab === 'business' && (
            <>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_business} onChange={(e) => setForm({ ...form, is_business: e.target.checked })} /> Business profile</label>
              <input className="oc-input" value={form.greeting} onChange={(e) => setForm({ ...form, greeting: e.target.value })} placeholder="Greeting" />
              <input className="oc-input" value={form.away_message} onChange={(e) => setForm({ ...form, away_message: e.target.value })} placeholder="Away message" />
              <button type="button" className="oc-btn" onClick={save}>Save business</button>
              <h3 className="font-medium pt-4">Quick replies</h3>
              {quick.map((q) => (
                <div key={q.id} className="flex justify-between text-sm py-1">
                  <span>/{q.shortcut} — {q.body}</span>
                  <button type="button" className="text-rose-400" onClick={async () => { await del('/api/quickreplies', { id: q.id }); setQuick(await get('/api/quickreplies')); }}>×</button>
                </div>
              ))}
              <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); await post('/api/quickreplies', shortcut); setShortcut({ shortcut: '', body: '' }); setQuick(await get('/api/quickreplies')); }}>
                <input className="oc-input w-28" placeholder="hi" value={shortcut.shortcut} onChange={(e) => setShortcut({ ...shortcut, shortcut: e.target.value })} />
                <input className="oc-input flex-1" placeholder="Hello, how can I help?" value={shortcut.body} onChange={(e) => setShortcut({ ...shortcut, body: e.target.value })} />
                <button className="oc-btn" type="submit">Add</button>
              </form>
            </>
          )}

          {tab === 'catalog' && (
            <>
              {catalogs.map((c) => (
                <div key={c.id}>
                  <h3 className="font-medium">{c.name} · {c.currency}</h3>
                  <div className="grid sm:grid-cols-2 gap-3 mt-2">
                    {(c.products || []).map((p: Product) => (
                      <div key={p.id} className="p-3 rounded-xl border border-[var(--border)]">
                        <div className="font-medium">{p.name}</div>
                        <div className="text-sm text-[var(--muted)]">{p.sku} · ${p.price} · stock {p.stock}</div>
                        <button type="button" className="text-xs text-[var(--accent)] mt-2" onClick={async () => {
                          if (!profile) return;
                          await post('/api/transactions', { payee_id: c.owner_id, product_id: p.id, amount: p.price, currency: c.currency, method: 'stripe', note: p.name });
                          setTx(await get('/api/transactions'));
                          setMsg('Payment recorded');
                        }}>Buy</button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              <form className="grid grid-cols-2 gap-2 pt-4" onSubmit={async (e) => {
                e.preventDefault();
                await post('/api/catalog', { kind: 'product', name: product.name, price: Number(product.price), stock: Number(product.stock), sku: product.sku });
                setProduct({ name: '', price: '', stock: '', sku: '' });
                setCatalogs(await get('/api/catalog'));
              }}>
                <input className="oc-input col-span-2" placeholder="Product name" value={product.name} onChange={(e) => setProduct({ ...product, name: e.target.value })} required />
                <input className="oc-input" placeholder="Price" value={product.price} onChange={(e) => setProduct({ ...product, price: e.target.value })} />
                <input className="oc-input" placeholder="Stock" value={product.stock} onChange={(e) => setProduct({ ...product, stock: e.target.value })} />
                <input className="oc-input col-span-2" placeholder="SKU" value={product.sku} onChange={(e) => setProduct({ ...product, sku: e.target.value })} />
                <button className="oc-btn col-span-2" type="submit">Add product</button>
              </form>
            </>
          )}

          {tab === 'payments' && (
            <ul className="space-y-2">
              {tx.map((t) => (
                <li key={t.id} className="flex justify-between p-3 rounded-xl border border-[var(--border)] text-sm">
                  <span>{t.note || t.method} · {t.status}</span>
                  <span>{t.currency} {t.amount}</span>
                </li>
              ))}
              {tx.length === 0 && <p className="text-sm text-[var(--muted)]">No transactions</p>}
            </ul>
          )}

          {tab === 'theme' && (
            <>
              <div className="flex gap-2">
                {(['light', 'dark', 'system'] as const).map((m) => (
                  <button key={m} type="button" className={`oc-chip ${theme === m ? 'active' : ''}`} onClick={() => setTheme(m)}>{m}</button>
                ))}
              </div>
              <div className="flex gap-2">
                <button type="button" className="oc-btn" onClick={exportTheme}>Export JSON</button>
                <label className="oc-chip cursor-pointer">Import
                  <input type="file" accept="application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importTheme(f); }} />
                </label>
              </div>
            </>
          )}

          {tab === 'architecture' && <Architecture />}
        </section>
      </div>
    </div>
  );
}

function Architecture() {
  return (
    <div className="prose-invert text-sm space-y-4">
      <h2 className="text-lg font-semibold">ASCII ERD · 20 entities</h2>
      <pre className="text-[10px] leading-tight overflow-auto p-3 rounded-xl bg-[var(--elev)] border border-[var(--border)]">{`profiles 1──* space_members *──1 spaces
spaces 1──* messages 1──* reactions
messages 1──0..1 polls 1──* votes
spaces 1──* invite_links
spaces 1──* reports
profiles 1──* stories 1──* story_views
spaces 1──* calls 1──* call_participants
profiles 1──* bots 1──* bot_commands
profiles 1──* business_catalogs 1──* products
profiles 1──* transactions
profiles 1──* device_sessions
profiles 1──* quick_replies
spaces (comment) ── parent_message_id → messages`}</pre>
      <h3 className="font-semibold">REST /api</h3>
      <ul className="list-disc pl-5 text-[var(--muted)]">
        <li>GET/POST/PUT /api/me · spaces · members · messages · reactions · polls</li>
        <li>invites · reports · stories · calls · catalog · transactions · search</li>
        <li>bots · contacts · devices · upload · quickreplies</li>
      </ul>
      <h3 className="font-semibold">Realtime events</h3>
      <p className="text-[var(--muted)]">postgres_changes on messages (INSERT/UPDATE/DELETE) scoped by space_id. Typing indicators debounce 500ms. Heartbeat via last_seen on /api/me.</p>
      <h3 className="font-semibold">Security</h3>
      <p className="text-[var(--muted)]">JWT access via Supabase, Authorization bearer on every mutation, DOM-safe markdown renderer, parameterized Supabase query builder, ACL on space_id + role perms, storage allowlist, invite tokens revocable.</p>
      <h3 className="font-semibold">Scale notes</h3>
      <p className="text-[var(--muted)]">Horizontal WS via Redis Pub/Sub (Supabase Realtime), shard key space_id hash, read replicas, CDN for media, async transcription worker, pgbouncer for 10k concurrent.</p>
    </div>
  );
}
