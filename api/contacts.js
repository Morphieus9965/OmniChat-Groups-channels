import supabase from './db-client.js';
import { cors, requireProfile } from './auth-util.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const ctx = await requireProfile(req, res);
    if (!ctx) return;
    const pid = ctx.profile.id;

    if (req.method === 'GET') {
      if (req.query.username) {
        const { data } = await supabase.from('profiles')
          .select('id, username, display_name, avatar_url, bio, status, last_seen, is_business, privacy_online')
          .eq('username', req.query.username).maybeSingle();
        if (!data) return res.status(404).json({ error: 'Not found' });
        if (!data.privacy_online) data.status = 'hidden';
        return res.status(200).json(data);
      }
      const { data: memberships } = await supabase.from('space_members').select('space_id').eq('user_id', pid);
      const spaceIds = (memberships || []).map((m) => m.space_id);
      if (!spaceIds.length) {
        const { data: all } = await supabase.from('profiles')
          .select('id, username, display_name, avatar_url, bio, status, last_seen, is_business')
          .neq('id', pid).limit(40);
        return res.status(200).json(all || []);
      }
      const { data: others } = await supabase.from('space_members').select('user_id').in('space_id', spaceIds).neq('user_id', pid);
      const ids = [...new Set((others || []).map((o) => o.user_id))];
      if (!ids.length) return res.status(200).json([]);
      const { data: people } = await supabase.from('profiles')
        .select('id, username, display_name, avatar_url, bio, status, last_seen, is_business, privacy_online')
        .in('id', ids);
      const rows = (people || []).map((p) => (!p.privacy_online ? { ...p, status: 'hidden', last_seen: null } : p));
      rows.sort((a, b) => (a.display_name || '').localeCompare(b.display_name || ''));
      return res.status(200).json(rows);
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('contacts error:', err);
    res.status(500).json({ error: err.message });
  }
}
