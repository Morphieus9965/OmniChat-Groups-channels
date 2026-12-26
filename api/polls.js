import supabase from './db-client.js';
import { cors, requireProfile, isAdmin } from './auth-util.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const ctx = await requireProfile(req, res);
    if (!ctx) return;
    const pid = ctx.profile.id;

    if (req.method === 'GET') {
      const id = Number(req.query.id);
      if (!id) return res.status(400).json({ error: 'id required' });
      const { data: poll, error } = await supabase.from('polls').select('*').eq('id', id).single();
      if (error) throw error;
      const { data: votes } = await supabase.from('votes').select('*').eq('poll_id', id);
      return res.status(200).json({ ...poll, votes: votes || [] });
    }

    if (req.method === 'POST') {
      const { poll_id, option_index } = req.body || {};
      if (!poll_id || option_index === undefined) return res.status(400).json({ error: 'poll_id and option_index required' });
      const { data: poll } = await supabase.from('polls').select('*').eq('id', poll_id).single();
      if (!poll) return res.status(404).json({ error: 'Poll not found' });
      if (poll.closes_at && new Date(poll.closes_at) < new Date()) {
        return res.status(400).json({ error: 'Poll closed' });
      }
      const opts = poll.options || [];
      if (option_index < 0 || option_index >= opts.length) return res.status(400).json({ error: 'Invalid option' });

      const { data: mine } = await supabase.from('votes').select('*').eq('poll_id', poll_id).eq('user_id', pid);
      if (!poll.is_multi && mine?.length) {
        await supabase.from('votes').delete().eq('poll_id', poll_id).eq('user_id', pid);
      } else if (poll.is_multi) {
        const already = (mine || []).find((v) => v.option_index === option_index);
        if (already) {
          await supabase.from('votes').delete().eq('id', already.id);
          const { data: votes } = await supabase.from('votes').select('*').eq('poll_id', poll_id);
          return res.status(200).json({ ...poll, votes: votes || [], removed: true });
        }
      }
      const { error } = await supabase.from('votes').insert({
        poll_id, user_id: pid, option_index, created_at: new Date().toISOString(),
      });
      if (error) throw error;
      const { data: votes } = await supabase.from('votes').select('*').eq('poll_id', poll_id);
      return res.status(201).json({ ...poll, votes: votes || [] });
    }

    if (req.method === 'PUT') {
      const { id, action } = req.body || {};
      const { data: poll } = await supabase.from('polls').select('*').eq('id', id).single();
      if (!poll) return res.status(404).json({ error: 'Not found' });
      const { data: mem } = await supabase.from('space_members').select('*').eq('space_id', poll.space_id).eq('user_id', pid).maybeSingle();
      if (!mem || !isAdmin(mem.role)) return res.status(403).json({ error: 'Admin only' });
      if (action === 'close') {
        const { data } = await supabase.from('polls').update({ closes_at: new Date().toISOString() }).eq('id', id).select().single();
        return res.status(200).json(data);
      }
      return res.status(400).json({ error: 'Unknown action' });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('polls error:', err);
    res.status(500).json({ error: err.message });
  }
}
