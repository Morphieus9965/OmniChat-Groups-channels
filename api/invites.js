import supabase from './db-client.js';
import { cors, requireProfile, defaultPerms, isAdmin } from './auth-util.js';

function token() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method === 'GET') {
      const t = req.query.token;
      if (t) {
        const { data: link } = await supabase.from('invite_links').select('*').eq('token', t).maybeSingle();
        if (!link || link.revoked) return res.status(404).json({ error: 'Invalid invite' });
        if (link.expires_at && new Date(link.expires_at) < new Date()) return res.status(410).json({ error: 'Invite expired' });
        if (link.max_uses && link.use_count >= link.max_uses) return res.status(410).json({ error: 'Invite exhausted' });
        const { data: space } = await supabase.from('spaces').select('*').eq('id', link.space_id).single();
        const { count } = await supabase.from('space_members').select('*', { count: 'exact', head: true }).eq('space_id', link.space_id).neq('role', 'banned');
        return res.status(200).json({ link, space, member_count: count || 0 });
      }
      const ctx = await requireProfile(req, res);
      if (!ctx) return;
      const spaceId = Number(req.query.space_id);
      if (!spaceId) return res.status(400).json({ error: 'space_id required' });
      const { data, error } = await supabase.from('invite_links').select('*').eq('space_id', spaceId).order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data || []);
    }

    const ctx = await requireProfile(req, res);
    if (!ctx) return;
    const pid = ctx.profile.id;

    if (req.method === 'POST') {
      const { space_id, max_uses, expires_at, require_approval } = req.body || {};
      if (!space_id) return res.status(400).json({ error: 'space_id required' });
      const { data: mem } = await supabase.from('space_members').select('*').eq('space_id', space_id).eq('user_id', pid).maybeSingle();
      if (!mem || (!mem.perms_invite && !isAdmin(mem.role))) return res.status(403).json({ error: 'Cannot invite' });
      const { data, error } = await supabase.from('invite_links').insert({
        space_id,
        token: token(),
        created_by: pid,
        max_uses: max_uses || 0,
        use_count: 0,
        expires_at: expires_at || null,
        require_approval: !!require_approval,
        revoked: false,
        created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }

    if (req.method === 'PUT') {
      const { token: t, action, id, revoked } = req.body || {};
      if (action === 'join' || t) {
        const tok = t;
        const { data: link } = await supabase.from('invite_links').select('*').eq('token', tok).maybeSingle();
        if (!link || link.revoked) return res.status(404).json({ error: 'Invalid invite' });
        if (link.expires_at && new Date(link.expires_at) < new Date()) return res.status(410).json({ error: 'Invite expired' });
        if (link.max_uses && link.use_count >= link.max_uses) return res.status(410).json({ error: 'Invite exhausted' });
        const { data: existing } = await supabase.from('space_members').select('*').eq('space_id', link.space_id).eq('user_id', pid).maybeSingle();
        if (existing && existing.role !== 'banned') return res.status(200).json({ ok: true, already: true, space_id: link.space_id });
        const role = link.require_approval ? 'restricted' : 'regular';
        if (existing) {
          await supabase.from('space_members').update({ role, ...defaultPerms(role), joined_at: new Date().toISOString() }).eq('id', existing.id);
        } else {
          await supabase.from('space_members').insert({
            space_id: link.space_id, user_id: pid, auth_id: ctx.user.id, role,
            ...defaultPerms(role), joined_at: new Date().toISOString(),
            last_read_at: new Date().toISOString(), last_active: new Date().toISOString(),
            unread_count: 0, folder: '', archived: false, notify_sound: '', labels: '', nickname: '',
          });
        }
        await supabase.from('invite_links').update({ use_count: (link.use_count || 0) + 1 }).eq('id', link.id);
        return res.status(200).json({ ok: true, space_id: link.space_id, pending: link.require_approval });
      }
      if (id) {
        const patch = {};
        if (revoked !== undefined) patch.revoked = revoked;
        if (action === 'revoke') patch.revoked = true;
        const { data, error } = await supabase.from('invite_links').update(patch).eq('id', id).select().single();
        if (error) throw error;
        return res.status(200).json(data);
      }
      return res.status(400).json({ error: 'token or id required' });
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {};
      await supabase.from('invite_links').update({ revoked: true }).eq('id', id);
      return res.status(200).json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('invites error:', err);
    res.status(500).json({ error: err.message });
  }
}
