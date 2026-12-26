import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MessageCircle, Users, Phone, Settings } from 'lucide-react';
import type { CallRec, QuickReply, Space, Story } from '../lib/types';
import { get, post, put } from '../lib/api';
import ChatList from '../components/organisms/ChatList';
import ChatWindow from '../components/organisms/ChatWindow';
import SidebarInfo from '../components/organisms/SidebarInfo';
import StoryRing from '../components/molecules/StoryRing';
import Avatar from '../components/atoms/Avatar';
import Spinner from '../components/atoms/Spinner';
import { presence, timeAgo } from '../lib/format';

type Tab = 'chats' | 'contacts' | 'calls' | 'settings';

export default function ChatApp() {
  const { spaceId } = useParams();
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>('chats');
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('all');
  const [archived, setArchived] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [stories, setStories] = useState<Story[]>([]);
  const [story, setStory] = useState<Story | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [contacts, setContacts] = useState<{ id: number; username: string; display_name: string; avatar_url: string; bio: string; status: string; last_seen: string; is_business?: boolean }[]>([]);
  const [calls, setCalls] = useState<CallRec[]>([]);
  const [quick, setQuick] = useState<QuickReply[]>([]);
  const [liveCall, setLiveCall] = useState<CallRec | null>(null);
  const [storyCaption, setStoryCaption] = useState('');
  const [composeStory, setComposeStory] = useState(false);

  const active = useMemo(() => spaces.find((s) => String(s.id) === spaceId) || null, [spaces, spaceId]);

  const loadSpaces = async () => {
    try {
      setError('');
      const data = await get<Space[]>(`/api/spaces${archived ? '?archived=1' : ''}`);
      setSpaces(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load chats');
    } finally {
      setLoading(false);
    }
  };

  const loadStories = async () => {
    try { setStories(await get<Story[]>('/api/stories')); } catch { /* */ }
  };

  useEffect(() => { loadSpaces(); loadStories(); get<QuickReply[]>('/api/quickreplies').then(setQuick).catch(() => {}); }, [archived]);

  useEffect(() => {
    if (!spaceId) return;
    if (spaces.some((s) => String(s.id) === spaceId)) return;
    get<Space>(`/api/spaces?id=${spaceId}`).then((s) => {
      setSpaces((prev) => (prev.some((p) => p.id === s.id) ? prev : [s, ...prev]));
    }).catch(() => {});
  }, [spaceId, spaces]);

  useEffect(() => {
    if (tab === 'contacts') get<typeof contacts>('/api/contacts').then(setContacts).catch(() => {});
    if (tab === 'calls') get<CallRec[]>('/api/calls').then(setCalls).catch(() => {});
  }, [tab]);

  const openSpace = (s: Space | number) => {
    const id = typeof s === 'number' ? s : s.id;
    nav(`/c/${id}`);
    setInfoOpen(false);
    setTab('chats');
  };

  const startCall = async (kind: 'audio' | 'video') => {
    if (!active) return;
    const call = await post<CallRec>('/api/calls', { space_id: active.id, kind, title: `${kind} · ${active.title}` });
    setLiveCall(call);
  };

  const startDm = async (peerId: number) => {
    const space = await post<Space>('/api/spaces', { type: 'dm', peer_id: peerId });
    await loadSpaces();
    openSpace(space);
    setNewOpen(false);
  };

  return (
    <div className="h-[100dvh] flex flex-col bg-[var(--bg)] text-[var(--fg)]">
      <div className="flex-1 flex min-h-0">
        <aside className="hidden md:flex w-16 shrink-0 flex-col items-center py-3 gap-1 bg-[var(--panel)] border-r border-[var(--border)]">
          <div className="w-10 h-10 rounded-2xl bg-[var(--accent)] text-white grid place-items-center font-black mb-2">O</div>
          {([
            ['chats', MessageCircle, 'Chats'],
            ['contacts', Users, 'Contacts'],
            ['calls', Phone, 'Calls'],
            ['settings', Settings, 'Settings'],
          ] as const).map(([id, Icon, label]) => (
            <button key={id} type="button" title={label} onClick={() => { setTab(id); if (id === 'settings') nav('/settings'); }} className={`w-11 h-11 rounded-2xl grid place-items-center ${tab === id ? 'bg-[var(--hover)] text-[var(--accent)]' : 'text-[var(--muted)]'}`}>
              <Icon className="w-5 h-5" />
            </button>
          ))}
          <button type="button" title="Search" onClick={() => nav('/search')} className="mt-auto w-11 h-11 rounded-2xl grid place-items-center text-[var(--muted)]">⌕</button>
        </aside>
        <div className={`${spaceId ? 'hidden md:flex' : 'flex'} w-full md:w-[320px] shrink-0 flex-col`}>
          {tab === 'chats' && (
            <>
              <StoryRing stories={stories} onOpen={async (s) => {
                setStory(s);
                try { await put('/api/stories', { id: s.id, action: 'view' }); } catch { /* */ }
              }} onAdd={() => setComposeStory(true)} />
              {loading ? <Spinner /> : (
                <ChatList
                  spaces={spaces.filter((s) => s.type !== 'comment')}
                  activeId={active?.id}
                  query={query}
                  onQuery={setQuery}
                  onSelect={openSpace}
                  onNew={() => setNewOpen(true)}
                  folder={folder}
                  onFolder={setFolder}
                  showArchived={archived}
                  onToggleArchive={() => setArchived((v) => !v)}
                />
              )}
              {error && <p className="text-xs text-rose-400 px-3 py-2">{error}</p>}
            </>
          )}
          {tab === 'contacts' && (
            <div className="flex flex-col h-full bg-[var(--panel)] border-r border-[var(--border)]">
              <h2 className="px-4 py-4 font-semibold text-lg">Contacts</h2>
              <div className="flex-1 overflow-y-auto">
                {contacts.map((c) => (
                  <button key={c.id} type="button" onClick={() => startDm(c.id)} className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[var(--hover)] text-left">
                    <Avatar src={c.avatar_url} name={c.display_name} size={44} online={c.status === 'active'} />
                    <div className="min-w-0">
                      <div className="font-medium truncate">{c.display_name} {c.is_business && <span className="text-[10px] text-[var(--accent)]">BIZ</span>}</div>
                      <div className="text-xs text-[var(--muted)] truncate">@{c.username} · {presence(c.status, c.last_seen) || c.bio}</div>
                    </div>
                  </button>
                ))}
                {contacts.length === 0 && <p className="text-sm text-[var(--muted)] p-6 text-center">No contacts yet</p>}
              </div>
            </div>
          )}
          {tab === 'calls' && (
            <div className="flex flex-col h-full bg-[var(--panel)] border-r border-[var(--border)]">
              <h2 className="px-4 py-4 font-semibold text-lg">Calls</h2>
              <div className="flex-1 overflow-y-auto">
                {calls.map((c) => (
                  <div key={c.id} className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
                    <div>
                      <div className="font-medium">{c.title}</div>
                      <div className="text-xs text-[var(--muted)]">{c.kind} · {c.status} · {timeAgo(c.created_at)}</div>
                    </div>
                    {c.status !== 'ended' && (
                      <button type="button" className="oc-chip" onClick={async () => { await put('/api/calls', { id: c.id, action: 'join' }); setLiveCall(c); }}>Join</button>
                    )}
                  </div>
                ))}
                {calls.length === 0 && <p className="text-sm text-[var(--muted)] p-6 text-center">No recent calls</p>}
              </div>
            </div>
          )}
          {tab === 'settings' && <MiniSettings />}
        </div>

        <div className={`${spaceId ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 relative`}>
          {active ? (
            <ChatWindow
              space={active}
              onBack={() => nav('/')}
              onInfo={() => setInfoOpen((v) => !v)}
              onOpenSpace={(id) => nav(`/c/${id}`)}
              onCall={startCall}
              quickReplies={quick}
            />
          ) : (
            <div className="flex-1 hidden md:grid place-items-center bg-[var(--chat-bg)]">
              <div className="text-center max-w-sm px-6">
                <div className="w-16 h-16 rounded-3xl bg-[var(--accent)]/20 text-[var(--accent)] grid place-items-center text-3xl font-black mx-auto mb-4">O</div>
                <h2 className="text-xl font-semibold">Select a chat</h2>
                <p className="text-sm text-[var(--muted)] mt-2">OmniChat keeps groups, channels, and DMs in one stream. Your Saved Messages vault is always first.</p>
              </div>
            </div>
          )}
        </div>

        {infoOpen && active && (
          <div className="hidden lg:block">
            <SidebarInfo space={active} onClose={() => setInfoOpen(false)} onChanged={loadSpaces} />
          </div>
        )}
        {infoOpen && active && (
          <div className="lg:hidden fixed inset-0 z-30 bg-black/40" onClick={() => setInfoOpen(false)}>
            <div className="absolute right-0 top-0 h-full w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
              <SidebarInfo space={active} onClose={() => setInfoOpen(false)} onChanged={loadSpaces} />
            </div>
          </div>
        )}
      </div>

      <nav className="md:hidden h-14 border-t border-[var(--border)] bg-[var(--panel)] flex">
        {([
          ['chats', MessageCircle, 'Chats'],
          ['contacts', Users, 'Contacts'],
          ['calls', Phone, 'Calls'],
          ['settings', Settings, 'Settings'],
        ] as const).map(([id, Icon, label]) => (
          <button key={id} type="button" onClick={() => { setTab(id); if (id !== 'chats') nav('/'); }} className={`flex-1 flex flex-col items-center justify-center text-[10px] ${tab === id ? 'text-[var(--accent)]' : 'text-[var(--muted)]'}`}>
            <Icon className="w-5 h-5 mb-0.5" />{label}
          </button>
        ))}
      </nav>
      <nav className="hidden md:flex absolute left-0 top-0 h-full w-0" />

      {story && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col" onContextMenu={(e) => e.preventDefault()}>
          <div className="h-1 bg-white/20"><div className="h-full bg-white w-2/3" /></div>
          <div className="flex items-center gap-2 p-4 text-white">
            <Avatar src={story.author?.avatar_url} name={story.author?.display_name} size={36} />
            <div className="flex-1">
              <div className="font-medium">{story.author?.display_name}</div>
              <div className="text-xs text-white/60">{timeAgo(story.created_at)}</div>
            </div>
            <button type="button" onClick={() => setStory(null)} className="text-white/80">Close</button>
          </div>
          <div className="flex-1 grid place-items-center px-6" style={{ background: story.background || '#0b3d36' }}>
            {story.media_url && story.media_type === 'image' && <img src={story.media_url} alt="" className="max-h-[70vh] rounded-xl" />}
            <p className="text-white text-2xl font-medium text-center mt-4">{story.caption}</p>
          </div>
          <form className="p-4" onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const reply = String(fd.get('reply') || '');
            if (!reply) return;
            await put('/api/stories', { id: story.id, action: 'reply', reply });
            setStory(null);
          }}>
            <input name="reply" placeholder="Reply privately…" className="w-full rounded-full px-4 py-2 bg-white/10 text-white outline-none" />
          </form>
        </div>
      )}

      {composeStory && (
        <div className="fixed inset-0 z-40 bg-black/60 grid place-items-center p-4" onClick={() => setComposeStory(false)}>
          <form className="bg-[var(--panel)] rounded-2xl p-5 w-full max-w-sm space-y-3" onClick={(e) => e.stopPropagation()} onSubmit={async (e) => {
            e.preventDefault();
            await post('/api/stories', { caption: storyCaption, media_type: 'text', privacy: 'all', background: '#075e54' });
            setStoryCaption(''); setComposeStory(false); loadStories();
          }}>
            <h3 className="font-semibold">New story</h3>
            <textarea value={storyCaption} onChange={(e) => setStoryCaption(e.target.value)} className="oc-input min-h-[100px]" placeholder="What's happening" required />
            <button type="submit" className="oc-btn w-full">Share for 24h</button>
          </form>
        </div>
      )}

      {newOpen && (
        <NewChatModal contacts={contacts.length ? contacts : undefined} onClose={() => setNewOpen(false)} onCreated={async (s) => { await loadSpaces(); openSpace(s); setNewOpen(false); }} onDm={startDm} />
      )}

      {liveCall && (
        <div className="fixed inset-0 z-50 bg-[#0b1410] text-white flex flex-col items-center justify-center gap-6">
          <Avatar src={active?.avatar_url} name={liveCall.title} size={96} />
          <div className="text-center">
            <div className="text-xl font-semibold">{liveCall.title}</div>
            <div className="text-sm text-white/60">{liveCall.kind} · {liveCall.status}</div>
          </div>
          <div className="flex gap-4">
            <button type="button" className="w-14 h-14 rounded-full bg-white/10" onClick={async () => { await put('/api/calls', { id: liveCall.id, action: 'join' }); }}>Join</button>
            <button type="button" className="w-14 h-14 rounded-full bg-rose-500" onClick={async () => { await put('/api/calls', { id: liveCall.id, action: 'end' }); setLiveCall(null); }}>End</button>
          </div>
          <p className="text-xs text-white/40">WebRTC SFU · ICE/STUN · screen share ready</p>
        </div>
      )}
    </div>
  );
}

function MiniSettings() {
  const nav = useNavigate();
  return (
    <div className="h-full bg-[var(--panel)] border-r border-[var(--border)] p-4">
      <h2 className="font-semibold text-lg mb-4">Settings</h2>
      <button type="button" className="oc-btn w-full" onClick={() => nav('/settings')}>Open full settings</button>
    </div>
  );
}

function NewChatModal({
  onClose, onCreated, onDm, contacts,
}: {
  onClose: () => void;
  onCreated: (s: Space) => void;
  onDm: (id: number) => void;
  contacts?: { id: number; username: string; display_name: string; avatar_url: string }[];
}) {
  const [title, setTitle] = useState('');
  const [handle, setHandle] = useState('');
  const [type, setType] = useState<'group' | 'channel'>('group');
  const [isPublic, setIsPublic] = useState(true);
  const [err, setErr] = useState('');
  const [people, setPeople] = useState<{ id: number; username: string; display_name: string; avatar_url: string }[]>(contacts || []);

  useEffect(() => {
    if (!contacts) get<typeof people>('/api/contacts').then(setPeople).catch(() => {});
  }, [contacts]);

  return (
    <div className="fixed inset-0 z-40 bg-black/50 grid place-items-center p-4" onClick={onClose}>
      <div className="bg-[var(--panel)] rounded-2xl w-full max-w-md p-5 space-y-4 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-semibold text-lg">New conversation</h3>
        <div className="flex gap-2">
          <button type="button" className={`oc-chip ${type === 'group' ? 'active' : ''}`} onClick={() => setType('group')}>Group</button>
          <button type="button" className={`oc-chip ${type === 'channel' ? 'active' : ''}`} onClick={() => setType('channel')}>Channel</button>
        </div>
        <form className="space-y-2" onSubmit={async (e) => {
          e.preventDefault(); setErr('');
          try {
            const s = await post<Space>('/api/spaces', { type, title, handle, is_public: isPublic, description: `${type} created in OmniChat` });
            onCreated(s);
          } catch (er) { setErr(er instanceof Error ? er.message : 'Failed'); }
        }}>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="oc-input" />
          <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="Public handle" className="oc-input" />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} /> Public</label>
          {err && <p className="text-xs text-rose-400">{err}</p>}
          <button type="submit" className="oc-btn w-full">Create {type}</button>
        </form>
        <div>
          <p className="text-xs uppercase tracking-wide text-[var(--muted)] mb-2">Start a DM</p>
          {people.map((p) => (
            <button key={p.id} type="button" className="w-full flex items-center gap-2 py-2" onClick={() => onDm(p.id)}>
              <Avatar src={p.avatar_url} name={p.display_name} size={32} />
              <span className="text-sm">{p.display_name} <span className="text-[var(--muted)]">@{p.username}</span></span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
