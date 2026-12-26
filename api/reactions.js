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
      const messageId = Number(req.query.message_id);
      if (!messageId) return res.status(400).json({ error: 'message_id required' });
      const { data, error } = await supabase.from('reactions').select('*').eq('message_id', messageId);
      if (error) throw error;
      const uids = [...new Set((data || []).map((r) => r.user_id))];
      const { data: people } = uids.length
        ? await supabase.from('profiles').select('id, username, display_name, avatar_url').in('id', uids)
        : { data: [] };
      const map = Object.fromEntries((people || []).map((p) => [p.id, p]));
      return res.status(200).json((data || []).map((r) => ({ ...r, profile: map[r.user_id] || null })));
    }

    if (req.method === 'POST') {
      const { message_id, emoji } = req.body || {};
      if (!message_id || !emoji) return res.status(400).json({ error: 'message_id and emoji required' });
      const { data: existing } = await supabase.from('reactions').select('*')
        .eq('message_id', message_id).eq('user_id', pid).eq('emoji', emoji).maybeSingle();
      if (existing) {
        await supabase.from('reactions').delete().eq('id', existing.id);
        return res.status(200).json({ ok: true, removed: true });
      }
      const { data, error } = await supabase.from('reactions').insert({
        message_id, user_id: pid, emoji: String(emoji).slice(0, 16), created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }

    if (req.method === 'DELETE') {
      const { id, message_id, emoji } = req.body || {};
      if (id) await supabase.from('reactions').delete().eq('id', id).eq('user_id', pid);
      else await supabase.from('reactions').delete().eq('message_id', message_id).eq('user_id', pid).eq('emoji', emoji);
      return res.status(200).json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('reactions error:', err);
    res.status(500).json({ error: err.message });
  }
}
