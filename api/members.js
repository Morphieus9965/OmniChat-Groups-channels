import supabase from './db-client.js';
import { cors, requireProfile, defaultPerms, isAdmin } from './auth-util.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const ctx = await requireProfile(req, res);
    if (!ctx) return;
    const pid = ctx.profile.id;

    if (req.method === 'GET') {
      const spaceId = Number(req.query.space_id);
      if (!spaceId) return res.status(400).json({ error: 'space_id required' });
      const sort = req.query.sort || 'joined_at';
      const q = String(req.query.q || '').toLowerCase();
      const { data: members, error } = await supabase
        .from('space_members')
        .select('*')
        .eq('space_id', spaceId)
        .order(sort === 'alpha' ? 'nickname' : sort === 'last_active' ? 'last_active' : 'joined_at', { ascending: sort === 'alpha' });
      if (error) throw error;
      const ids = (members || []).map((m) => m.user_id);
      const { data: profiles } = ids.length
        ? await supabase.from('profiles').select('id, username, display_name, avatar_url, status, last_seen, bio, is_business')
          .in('id', ids)
        : { data: [] };
      const map = Object.fromEntries((profiles || []).map((p) => [p.id, p]));
      let rows = (members || []).map((m) => ({ ...m, profile: map[m.user_id] || null }));
      if (q) {
        rows = rows.filter((m) => {
          const p = m.profile;
          return (p?.display_name || '').toLowerCase().includes(q)
            || (p?.username || '').toLowerCase().includes(q)
            || (m.nickname || '').toLowerCase().includes(q);
        });
      }
      if (sort === 'alpha') {
        rows.sort((a, b) => (a.profile?.display_name || '').localeCompare(b.profile?.display_name || ''));
      }
      return res.status(200).json(rows);
    }

    if (req.method === 'POST') {
      const { space_id, user_id, username } = req.body || {};
      if (!space_id) return res.status(400).json({ error: 'space_id required' });
      const { data: actor } = await supabase.from('space_members').select('*').eq('space_id', space_id).eq('user_id', pid).maybeSingle();
      if (!actor || (!actor.perms_add_members && !isAdmin(actor.role))) {
        return res.status(403).json({ error: 'Cannot add members' });
      }
      let targetId = user_id;
      if (!targetId && username) {
        const { data: p } = await supabase.from('profiles').select('id, user_id').eq('username', username).maybeSingle();
        if (!p) return res.status(404).json({ error: 'User not found' });
        targetId = p.id;
      }
      if (!targetId) return res.status(400).json({ error: 'user_id or username required' });
      const { data: existing } = await supabase.from('space_members').select('id, role').eq('space_id', space_id).eq('user_id', targetId).maybeSingle();
      if (existing && existing.role !== 'banned') return res.status(409).json({ error: 'Already a member' });
      if (existing) {
        const { data } = await supabase.from('space_members').update({
          role: 'regular', ...defaultPerms('regular'), joined_at: new Date().toISOString(),
        }).eq('id', existing.id).select().single();
        return res.status(200).json(data);
      }
      const { data: target } = await supabase.from('profiles').select('user_id').eq('id', targetId).single();
      const { data, error } = await supabase.from('space_members').insert({
        space_id, user_id: targetId, auth_id: target?.user_id || '', role: 'regular',
        ...defaultPerms('regular'), joined_at: new Date().toISOString(),
        last_read_at: new Date().toISOString(), last_active: new Date().toISOString(),
        unread_count: 0, folder: '', archived: false, notify_sound: '', labels: '', nickname: '',
      }).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }

    if (req.method === 'PUT') {
      const { id, space_id, action, user_ids, role, muted_until, perms, nickname, labels } = req.body || {};
      const { data: actor } = await supabase.from('space_members').select('*').eq('space_id', space_id).eq('user_id', pid).maybeSingle();
      if (!actor) return res.status(403).json({ error: 'Not a member' });

      if (action === 'self_nick' && id) {
        const { data } = await supabase.from('space_members').update({ nickname: nickname || '' }).eq('id', id).eq('user_id', pid).select().single();
        return res.status(200).json(data);
      }

      const ids = user_ids || (id ? [id] : []);
      if (!ids.length) return res.status(400).json({ error: 'id(s) required' });

      if (action === 'mute') {
        if (!isAdmin(actor.role) && !actor.perms_ban) return res.status(403).json({ error: 'Cannot mute' });
        const until = muted_until || null;
        for (const mid of ids) await supabase.from('space_members').update({ muted_until: until }).eq('id', mid).eq('space_id', space_id);
        return res.status(200).json({ ok: true });
      }
      if (action === 'ban') {
        if (!isAdmin(actor.role) && !actor.perms_ban) return res.status(403).json({ error: 'Cannot ban' });
        for (const mid of ids) await supabase.from('space_members').update({ role: 'banned', ...defaultPerms('banned') }).eq('id', mid).eq('space_id', space_id);
        return res.status(200).json({ ok: true });
      }
      if (action === 'unban' || action === 'promote' || action === 'demote' || action === 'restrict') {
        if (actor.role !== 'owner' && !(action === 'restrict' && isAdmin(actor.role))) {
          if (action !== 'restrict' && actor.role !== 'owner') return res.status(403).json({ error: 'Owner only' });
        }
        const nextRole = action === 'promote' ? 'coadmin' : action === 'demote' || action === 'unban' ? 'regular' : 'restricted';
        for (const mid of ids) {
          await supabase.from('space_members').update({ role: nextRole, ...defaultPerms(nextRole) }).eq('id', mid).eq('space_id', space_id);
        }
        return res.status(200).json({ ok: true, role: nextRole });
      }
      if (action === 'perms') {
        if (actor.role !== 'owner') return res.status(403).json({ error: 'Owner only' });
        const patch = {};
        if (perms) Object.assign(patch, perms);
        if (role) {
          patch.role = role;
          Object.assign(patch, defaultPerms(role));
          if (perms) Object.assign(patch, perms);
        }
        const { data, error } = await supabase.from('space_members').update(patch).eq('id', id).select().single();
        if (error) throw error;
        return res.status(200).json(data);
      }
      if (labels !== undefined) {
        const { data } = await supabase.from('space_members').update({ labels }).eq('id', id).select().single();
        return res.status(200).json(data);
      }
      return res.status(400).json({ error: 'Unknown action' });
    }

    if (req.method === 'DELETE') {
      const { id, space_id } = req.body || {};
      const { data: actor } = await supabase.from('space_members').select('*').eq('space_id', space_id).eq('user_id', pid).maybeSingle();
      const { data: target } = await supabase.from('space_members').select('*').eq('id', id).maybeSingle();
      if (!target) return res.status(404).json({ error: 'Not found' });
      if (target.user_id !== pid && (!actor || (!isAdmin(actor.role) && !actor.perms_ban))) {
        return res.status(403).json({ error: 'Cannot remove' });
      }
      await supabase.from('space_members').delete().eq('id', id);
      return res.status(200).json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('members error:', err);
    res.status(500).json({ error: err.message });
  }
}
