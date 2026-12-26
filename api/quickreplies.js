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
      const { data, error } = await supabase.from('quick_replies').select('*').eq('user_id', pid).order('id');
      if (error) throw error;
      return res.status(200).json(data || []);
    }
    if (req.method === 'POST') {
      const { shortcut, body } = req.body || {};
      if (!shortcut || !body) return res.status(400).json({ error: 'shortcut and body required' });
      const { data, error } = await supabase.from('quick_replies').insert({
        user_id: pid, shortcut: String(shortcut).slice(0, 32), body: String(body).slice(0, 1000),
        created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }
    if (req.method === 'DELETE') {
      const { id } = req.body || {};
      await supabase.from('quick_replies').delete().eq('id', id).eq('user_id', pid);
      return res.status(200).json({ ok: true });
    }
    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('quickreplies error:', err);
    res.status(500).json({ error: err.message });
  }
}
