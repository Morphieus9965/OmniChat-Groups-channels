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
      const spaceId = req.query.space_id ? Number(req.query.space_id) : null;
      let q = supabase.from('reports').select('*').order('created_at', { ascending: false });
      if (spaceId) q = q.eq('space_id', spaceId);
      const { data, error } = await q;
      if (error) throw error;
      const severity = { ChildAbuse: 6, Violence: 5, Copyright: 4, Impersonation: 3, Harass: 2, Spam: 1 };
      const rows = (data || []).slice().sort((a, b) => (severity[b.category] || 0) - (severity[a.category] || 0));
      return res.status(200).json(rows);
    }

    if (req.method === 'POST') {
      const { space_id, message_id, category, details, target_user_id } = req.body || {};
      const cats = ['Spam', 'Violence', 'ChildAbuse', 'Harass', 'Impersonation', 'Copyright'];
      if (!cats.includes(category)) return res.status(400).json({ error: 'Invalid category' });
      const { data, error } = await supabase.from('reports').insert({
        space_id: space_id || 0,
        message_id: message_id || 0,
        reporter_id: pid,
        target_user_id: target_user_id || 0,
        category,
        details: String(details || '').slice(0, 1000),
        status: 'open',
        created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }

    if (req.method === 'PUT') {
      const { id, status, action, space_id } = req.body || {};
      if (space_id) {
        const { data: mem } = await supabase.from('space_members').select('*').eq('space_id', space_id).eq('user_id', pid).maybeSingle();
        if (!mem || !isAdmin(mem.role)) return res.status(403).json({ error: 'Admin only' });
      }
      const next = action === 'dismiss' ? 'dismissed' : action === 'delete' ? 'actioned' : status;
      const { data: report } = await supabase.from('reports').select('*').eq('id', id).single();
      if (!report) return res.status(404).json({ error: 'Not found' });
      if (action === 'delete' && report.message_id) {
        await supabase.from('messages').update({
          deleted_at: new Date().toISOString(),
          content: '',
          media_url: '',
        }).eq('id', report.message_id);
      }
      const { data, error } = await supabase.from('reports').update({ status: next }).eq('id', id).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('reports error:', err);
    res.status(500).json({ error: err.message });
  }
}
