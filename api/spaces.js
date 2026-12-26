import supabase from './db-client.js';
import { cors, requireProfile, defaultPerms } from './auth-util.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const ctx = await requireProfile(req, res);
    if (!ctx) return;
    const pid = ctx.profile.id;

    if (req.method === 'GET') {
      const { id, handle, archived } = req.query;
      if (id || handle) {
        let q = supabase.from('spaces').select('*');
        if (id) q = q.eq('id', Number(id));
        else q = q.eq('handle', handle);
        const { data: space, error } = await q.maybeSingle();
        if (error) throw error;
        if (!space) return res.status(404).json({ error: 'Space not found' });
        let { data: membership } = await supabase.from('space_members')
          .select('*').eq('space_id', space.id).eq('user_id', pid).maybeSingle();
        if (!membership && !space.is_public) return res.status(403).json({ error: 'Forbidden' });
        if (!membership && space.is_public) {
          const { data: joined } = await supabase.from('space_members').insert({
            space_id: space.id, user_id: pid, auth_id: ctx.user.id, role: 'regular',
            ...defaultPerms('regular'), joined_at: new Date().toISOString(),
            last_read_at: new Date().toISOString(), last_active: new Date().toISOString(),
            unread_count: 0, folder: '', archived: false, notify_sound: '', labels: '', nickname: '',
          }).select().single();
          membership = joined;
        }
        const { count } = await supabase.from('space_members').select('*', { count: 'exact', head: true }).eq('space_id', space.id).neq('role', 'banned');
        const { data: pins } = await supabase.from('messages').select('*').eq('space_id', space.id).eq('is_pinned', true).order('pin_order', { ascending: true }).limit(5);
        return res.status(200).json({ ...space, membership, member_count: count || 0, pins: pins || [] });
      }

      const { data: memberships, error: mErr } = await supabase
        .from('space_members')
        .select('*')
        .eq('user_id', pid)
        .neq('role', 'banned');
      if (mErr) throw mErr;
      const ids = (memberships || []).map((m) => m.space_id);
      if (!ids.length) return res.status(200).json([]);

      const { data: spaces, error } = await supabase.from('spaces').select('*').in('id', ids);
      if (error) throw error;

      const showArchived = archived === '1';
      const result = [];
      for (const space of spaces || []) {
        const mem = memberships.find((m) => m.space_id === space.id);
        if (!mem) continue;
        if (!!space.archived !== showArchived && !!mem.archived !== showArchived) {
          if (!showArchived && (space.archived || mem.archived)) continue;
          if (showArchived && !(space.archived || mem.archived)) continue;
        }
        const { data: last } = await supabase
          .from('messages')
          .select('id, content, content_type, sender_id, created_at, deleted_at')
          .eq('space_id', space.id)
          .is('deleted_at', null)
          .or('scheduled_at.is.null,scheduled_at.lte.' + new Date().toISOString())
          .order('created_at', { ascending: false })
          .limit(1);
        const { count } = await supabase.from('space_members').select('*', { count: 'exact', head: true }).eq('space_id', space.id).neq('role', 'banned');
        result.push({
          ...space,
          membership: mem,
          last_message: last?.[0] || null,
          member_count: count || 0,
        });
      }
      result.sort((a, b) => {
        const ta = a.last_message?.created_at || a.created_at || '';
        const tb = b.last_message?.created_at || b.created_at || '';
        return tb.localeCompare(ta);
      });
      return res.status(200).json(result);
    }

    if (req.method === 'POST') {
      const { type, title, handle, description, is_public, avatar_url, peer_id } = req.body || {};
      const kind = type || 'group';
      if (kind === 'dm' && peer_id) {
        const { data: existing } = await supabase.from('spaces').select('*').eq('type', 'dm');
        for (const s of existing || []) {
          const { data: mems } = await supabase.from('space_members').select('user_id').eq('space_id', s.id);
          const ids = (mems || []).map((m) => m.user_id).sort();
          if (ids.length === 2 && ids.includes(pid) && ids.includes(Number(peer_id))) {
            return res.status(200).json(s);
          }
        }
        const { data: peer } = await supabase.from('profiles').select('*').eq('id', Number(peer_id)).single();
        const { data: space, error } = await supabase.from('spaces').insert({
          type: 'dm',
          title: peer?.display_name || 'Direct',
          handle: `dm-${pid}-${peer_id}-${Date.now()}`,
          description: '',
          avatar_url: peer?.avatar_url || '',
          owner_id: pid,
          is_public: false,
          slow_mode: 0,
          anonymous_posting: false,
          subscriber_count: 2,
          view_count: 0,
          wallpaper: '',
          archived: false,
          comments_locked: false,
          created_at: new Date().toISOString(),
        }).select().single();
        if (error) throw error;
        await supabase.from('space_members').insert([
          { space_id: space.id, user_id: pid, auth_id: ctx.user.id, role: 'owner', ...defaultPerms('owner'), joined_at: new Date().toISOString(), last_read_at: new Date().toISOString(), last_active: new Date().toISOString(), unread_count: 0, folder: '', archived: false, notify_sound: '', labels: '', nickname: '' },
          { space_id: space.id, user_id: Number(peer_id), auth_id: peer?.user_id || '', role: 'regular', ...defaultPerms('regular'), joined_at: new Date().toISOString(), last_read_at: new Date().toISOString(), last_active: new Date().toISOString(), unread_count: 0, folder: '', archived: false, notify_sound: '', labels: '', nickname: '' },
        ]);
        return res.status(201).json(space);
      }

      if (!title || !String(title).trim()) return res.status(400).json({ error: 'Title required' });
      let h = (handle || title).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
      if (h) {
        const { data: taken } = await supabase.from('spaces').select('id').eq('handle', h).maybeSingle();
        if (taken) h = `${h}${Date.now().toString(36).slice(-4)}`;
      }
      const { data: space, error } = await supabase.from('spaces').insert({
        type: kind,
        title: String(title).slice(0, 80),
        handle: h,
        description: String(description || '').slice(0, 500),
        avatar_url: avatar_url || '',
        owner_id: pid,
        is_public: !!is_public,
        slow_mode: 0,
        anonymous_posting: false,
        subscriber_count: 1,
        view_count: 0,
        wallpaper: '',
        archived: false,
        comments_locked: false,
        created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      await supabase.from('space_members').insert({
        space_id: space.id, user_id: pid, auth_id: ctx.user.id, role: 'owner',
        ...defaultPerms('owner'), joined_at: new Date().toISOString(),
        last_read_at: new Date().toISOString(), last_active: new Date().toISOString(),
        unread_count: 0, folder: '', archived: false, notify_sound: '', labels: '', nickname: '',
      });
      if (kind === 'channel' || kind === 'group') {
        await supabase.from('invite_links').insert({
          space_id: space.id,
          token: Math.random().toString(36).slice(2) + Date.now().toString(36),
          created_by: pid,
          max_uses: 0,
          use_count: 0,
          require_approval: false,
          revoked: false,
          created_at: new Date().toISOString(),
        });
      }
      return res.status(201).json(space);
    }

    if (req.method === 'PUT') {
      const { id, ...rest } = req.body || {};
      if (!id) return res.status(400).json({ error: 'id required' });
      const { data: mem } = await supabase.from('space_members').select('*').eq('space_id', id).eq('user_id', pid).maybeSingle();
      if (!mem || (!mem.perms_change_info && mem.role !== 'owner' && mem.role !== 'coadmin')) {
        if (rest.archived !== undefined || rest.folder !== undefined || rest.notify_sound !== undefined || rest.wallpaper !== undefined) {
          if (rest.archived !== undefined || rest.folder !== undefined || rest.notify_sound !== undefined) {
            const memPatch = {};
            if (rest.archived !== undefined) memPatch.archived = rest.archived;
            if (rest.folder !== undefined) memPatch.folder = rest.folder;
            if (rest.notify_sound !== undefined) memPatch.notify_sound = rest.notify_sound;
            await supabase.from('space_members').update(memPatch).eq('id', mem.id);
          }
          if (rest.wallpaper !== undefined && mem) {
            await supabase.from('spaces').update({ wallpaper: rest.wallpaper }).eq('id', id);
          }
          const { data: space } = await supabase.from('spaces').select('*').eq('id', id).single();
          return res.status(200).json(space);
        }
        return res.status(403).json({ error: 'No permission' });
      }
      const allowed = ['title', 'description', 'avatar_url', 'is_public', 'slow_mode', 'anonymous_posting', 'wallpaper', 'archived', 'comments_locked', 'handle'];
      const patch = {};
      for (const k of allowed) if (rest[k] !== undefined) patch[k] = rest[k];
      const { data, error } = await supabase.from('spaces').update(patch).eq('id', id).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {};
      if (!id) return res.status(400).json({ error: 'id required' });
      const { data: space } = await supabase.from('spaces').select('*').eq('id', id).single();
      if (!space) return res.status(404).json({ error: 'Not found' });
      if (space.owner_id !== pid) {
        await supabase.from('space_members').delete().eq('space_id', id).eq('user_id', pid);
        return res.status(200).json({ ok: true, left: true });
      }
      await supabase.from('space_members').delete().eq('space_id', id);
      await supabase.from('messages').delete().eq('space_id', id);
      await supabase.from('spaces').delete().eq('id', id);
      return res.status(200).json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('spaces error:', err);
    res.status(500).json({ error: err.message });
  }
}
