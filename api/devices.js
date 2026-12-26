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
      const { data, error } = await supabase.from('device_sessions').select('*').eq('user_id', pid).order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data || []);
    }

    if (req.method === 'POST') {
      const { data: existing } = await supabase.from('device_sessions').select('id').eq('user_id', pid).eq('revoked', false);
      if ((existing || []).length >= 4) return res.status(400).json({ error: 'Max 4 linked companions' });
      const { device_name, device_type } = req.body || {};
      const { data, error } = await supabase.from('device_sessions').insert({
        user_id: pid, auth_id: ctx.user.id,
        device_name: device_name || 'Companion',
        device_type: device_type || 'desktop',
        last_active: new Date().toISOString(),
        is_primary: false, revoked: false, created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {};
      await supabase.from('device_sessions').update({ revoked: true }).eq('id', id).eq('user_id', pid);
      return res.status(200).json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('devices error:', err);
    res.status(500).json({ error: err.message });
  }
}
