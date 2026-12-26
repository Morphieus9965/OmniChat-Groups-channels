import supabase from './db-client.js';
import { cors, requireProfile } from './auth-util.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const ctx = await requireProfile(req, res);
    if (!ctx) return;
    const q = String(req.query.q || '').trim();
    const filter = req.query.filter || 'all';
    const spaceId = req.query.space_id ? Number(req.query.space_id) : null;
    if (!q && filter === 'all') return res.status(200).json({ messages: [], spaces: [], people: [] });

    const { data: memberships } = await supabase.from('space_members').select('space_id').eq('user_id', ctx.profile.id);
    const spaceIds = (memberships || []).map((m) => m.space_id);
    const scope = spaceId ? [spaceId] : spaceIds;
    if (!scope.length) return res.status(200).json({ messages: [], spaces: [], people: [] });

    let mq = supabase.from('messages').select('*').in('space_id', scope).is('deleted_at', null).limit(40);
    if (q) mq = mq.ilike('content', `%${q}%`);
    if (filter === 'media') mq = mq.in('content_type', ['image', 'video', 'gif']);
    if (filter === 'files') mq = mq.eq('content_type', 'file');
    if (filter === 'links') mq = mq.ilike('content', '%http%');
    if (filter === 'polls') mq = mq.eq('content_type', 'poll');
    if (req.query.from) mq = mq.gte('created_at', req.query.from);
    if (req.query.to) mq = mq.lte('created_at', req.query.to);
    const { data: messages } = await mq.order('created_at', { ascending: false });

    let spaces = [];
    let people = [];
    if (q && !spaceId) {
      const { data: sp } = await supabase.from('spaces').select('*').or(`title.ilike.%${q}%,handle.ilike.%${q}%`).limit(12);
      spaces = sp || [];
      const { data: pe } = await supabase.from('profiles').select('id, username, display_name, avatar_url, bio, status')
        .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`).limit(12);
      people = pe || [];
    }
    return res.status(200).json({ messages: messages || [], spaces, people });
  } catch (err) {
    console.error('search error:', err);
    res.status(500).json({ error: err.message });
  }
}
