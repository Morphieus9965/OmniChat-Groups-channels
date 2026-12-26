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
      const spaceId = Number(req.query.space_id);
      if (!spaceId) return res.status(400).json({ error: 'space_id required' });
      const { data: space } = await supabase.from('spaces').select('*').eq('id', spaceId).single();
      if (!space) return res.status(404).json({ error: 'Space not found' });
      const { data: mem } = await supabase.from('space_members').select('*').eq('space_id', spaceId).eq('user_id', pid).maybeSingle();
      if (!mem && !space.is_public) return res.status(403).json({ error: 'Forbidden' });

      const limit = Math.min(Number(req.query.limit) || 30, 50);
      const before = req.query.before;
      const after = req.query.after;
      const pinned = req.query.pinned === '1';
      const scheduled = req.query.scheduled === '1';

      let q = supabase.from('messages').select('*').eq('space_id', spaceId);
      if (pinned) q = q.eq('is_pinned', true).order('pin_order', { ascending: true });
      else if (scheduled) q = q.eq('sender_id', pid).gt('scheduled_at', new Date().toISOString()).order('scheduled_at', { ascending: true });
      else {
        q = q.or(`scheduled_at.is.null,scheduled_at.lte.${new Date().toISOString()}`);
        if (before) q = q.lt('created_at', before);
        if (after) q = q.gt('created_at', after);
        q = q.order('created_at', { ascending: false }).limit(limit);
      }
      const { data, error } = await q;
      if (error) throw error;

      const rows = (data || []).filter((m) => {
        if (m.deleted_at && m.deleted_for !== 'self') return true;
        const hidden = String(m.deleted_for || '').split(',').filter(Boolean).map(Number);
        return !hidden.includes(pid);
      });
      rows.reverse();

      const senderIds = [...new Set(rows.map((m) => m.sender_id))];
      const { data: senders } = senderIds.length
        ? await supabase.from('profiles').select('id, username, display_name, avatar_url')
          .in('id', senderIds)
        : { data: [] };
      const smap = Object.fromEntries((senders || []).map((s) => [s.id, s]));

      const msgIds = rows.map((m) => m.id);
      let reactions = [];
      if (msgIds.length) {
        const { data: rx } = await supabase.from('reactions').select('*').in('message_id', msgIds);
        reactions = rx || [];
      }
      const rmap = {};
      for (const r of reactions) {
        if (!rmap[r.message_id]) rmap[r.message_id] = [];
        rmap[r.message_id].push(r);
      }

      const pollIds = rows.filter((m) => m.content_type === 'poll' && m.metadata?.poll_id).map((m) => m.metadata.poll_id);
      let polls = [];
      if (pollIds.length) {
        const { data: ps } = await supabase.from('polls').select('*').in('id', pollIds);
        polls = ps || [];
      }
      const { data: votes } = pollIds.length
        ? await supabase.from('votes').select('*').in('poll_id', pollIds)
        : { data: [] };

      const replyIds = rows.map((m) => m.reply_to_id).filter(Boolean);
      const { data: parents } = replyIds.length
        ? await supabase.from('messages').select('id, content, sender_id, content_type, deleted_at').in('id', replyIds)
        : { data: [] };
      const pmap = Object.fromEntries((parents || []).map((p) => [p.id, p]));

      const decorated = rows.map((m) => {
        const poll = polls.find((p) => p.id === m.metadata?.poll_id) || null;
        const pv = (votes || []).filter((v) => v.poll_id === poll?.id);
        return {
          ...m,
          sender: smap[m.sender_id] || null,
          reactions: rmap[m.id] || [],
          poll: poll ? { ...poll, votes: pv } : null,
          parent: pmap[m.reply_to_id] || null,
        };
      });

      if (mem) {
        await supabase.from('space_members').update({
          last_read_at: new Date().toISOString(),
          unread_count: 0,
          last_active: new Date().toISOString(),
        }).eq('id', mem.id);
      }

      if (space.type === 'channel') {
        await supabase.from('spaces').update({ view_count: (space.view_count || 0) + 1 }).eq('id', spaceId);
      }

      return res.status(200).json(decorated);
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const spaceId = Number(body.space_id);
      if (!spaceId) return res.status(400).json({ error: 'space_id required' });
      const { data: space } = await supabase.from('spaces').select('*').eq('id', spaceId).single();
      if (!space) return res.status(404).json({ error: 'Space not found' });
      const { data: mem } = await supabase.from('space_members').select('*').eq('space_id', spaceId).eq('user_id', pid).maybeSingle();
      if (!mem || mem.role === 'banned') return res.status(403).json({ error: 'Not a member' });

      if (space.type === 'channel' && !isAdmin(mem.role) && space.owner_id !== pid) {
        return res.status(403).json({ error: 'Only admins can post in channels' });
      }
      if (space.comments_locked && space.type === 'comment' && !isAdmin(mem.role)) {
        return res.status(403).json({ error: 'Thread is locked' });
      }

      const ctype = body.content_type || 'text';
      if (ctype === 'text' && !mem.perms_send_text && !isAdmin(mem.role)) return res.status(403).json({ error: 'Cannot send text' });
      if (['image', 'video', 'file', 'voice', 'audio'].includes(ctype) && !mem.perms_send_media && !isAdmin(mem.role)) {
        return res.status(403).json({ error: 'Cannot send media' });
      }
      if (ctype === 'poll' && !mem.perms_send_polls && !mem.perms_create_polls && !isAdmin(mem.role)) {
        return res.status(403).json({ error: 'Cannot send polls' });
      }

      if (mem.muted_until && new Date(mem.muted_until) > new Date()) {
        return res.status(403).json({ error: 'You are muted' });
      }

      if (space.slow_mode && !isAdmin(mem.role)) {
        const { data: lastMine } = await supabase.from('messages').select('created_at')
          .eq('space_id', spaceId).eq('sender_id', pid).order('created_at', { ascending: false }).limit(1);
        if (lastMine?.[0]) {
          const elapsed = (Date.now() - new Date(lastMine[0].created_at).getTime()) / 1000;
          if (elapsed < space.slow_mode) {
            return res.status(429).json({ error: `Slow mode: wait ${Math.ceil(space.slow_mode - elapsed)}s` });
          }
        }
      }

      if (space.type === 'comment' && body.reply_to_id) {
        let depth = 1;
        let cursor = body.reply_to_id;
        while (cursor && depth < 5) {
          const { data: p } = await supabase.from('messages').select('reply_to_id').eq('id', cursor).maybeSingle();
          if (!p?.reply_to_id) break;
          depth += 1;
          cursor = p.reply_to_id;
        }
        if (depth >= 3) return res.status(400).json({ error: 'Replies nested to 3 levels max' });
      }

      const row = {
        space_id: spaceId,
        sender_id: pid,
        content: String(body.content || '').slice(0, 8000),
        content_type: ctype,
        media_url: body.media_url || '',
        media_type: body.media_type || '',
        media_name: body.media_name || '',
        media_size: body.media_size || 0,
        waveform: body.waveform || '',
        reply_to_id: body.reply_to_id || 0,
        quote_text: body.quote_text || '',
        forwarded_from: body.forwarded_from || '',
        strip_sender: !!body.strip_sender,
        scheduled_at: body.scheduled_at || null,
        is_silent: !!body.is_silent,
        is_pinned: false,
        pin_order: 0,
        edit_history: [],
        deleted_for: '',
        view_count: 0,
        metadata: body.metadata || {},
        created_at: body.scheduled_at || new Date().toISOString(),
      };

      if (space.anonymous_posting && space.type === 'channel' && body.anonymous) {
        row.metadata = { ...(row.metadata || {}), anonymous: true, channel_name: space.title };
      }

      const { data: msg, error } = await supabase.from('messages').insert(row).select().single();
      if (error) throw error;

      if (ctype === 'poll' && body.poll) {
        const opts = (body.poll.options || []).slice(0, 12).map(String);
        if (opts.length < 2) return res.status(400).json({ error: 'Poll needs 2+ options' });
        const { data: poll, error: pe } = await supabase.from('polls').insert({
          message_id: msg.id,
          space_id: spaceId,
          question: body.poll.question || body.content,
          options: opts,
          is_multi: !!body.poll.is_multi,
          is_quiz: !!body.poll.is_quiz,
          is_anonymous: body.poll.is_anonymous !== false,
          closes_at: body.poll.closes_at || null,
          correct_option: body.poll.correct_option ?? null,
          created_at: new Date().toISOString(),
        }).select().single();
        if (pe) throw pe;
        await supabase.from('messages').update({ metadata: { ...(msg.metadata || {}), poll_id: poll.id } }).eq('id', msg.id);
        msg.metadata = { ...(msg.metadata || {}), poll_id: poll.id };
        msg.poll = { ...poll, votes: [] };
      }

      if (space.type === 'channel' && ctype !== 'system') {
        const { data: thread } = await supabase.from('spaces').insert({
          type: 'comment',
          title: `Comments · ${String(msg.content || 'Post').slice(0, 40)}`,
          handle: `cmt-${msg.id}`,
          description: 'Comment mini-space',
          avatar_url: space.avatar_url || '',
          owner_id: space.owner_id,
          is_public: space.is_public,
          slow_mode: 0,
          anonymous_posting: false,
          parent_space_id: space.id,
          parent_message_id: msg.id,
          subscriber_count: 0,
          view_count: 0,
          wallpaper: '',
          archived: false,
          comments_locked: false,
          created_at: new Date().toISOString(),
        }).select().single();
        if (thread) {
          const { data: admins } = await supabase.from('space_members').select('*').eq('space_id', spaceId).in('role', ['owner', 'coadmin']);
          if (admins?.length) {
            await supabase.from('space_members').insert(admins.map((a) => ({
              space_id: thread.id,
              user_id: a.user_id,
              auth_id: a.auth_id,
              role: a.role,
              perms_send_text: true, perms_send_media: true, perms_send_polls: true,
              perms_add_members: a.perms_add_members, perms_pin: a.perms_pin,
              perms_change_info: a.perms_change_info, perms_delete_messages: a.perms_delete_messages,
              perms_ban: a.perms_ban, perms_invite: a.perms_invite,
              perms_manage_topics: a.perms_manage_topics, perms_create_polls: true,
              joined_at: new Date().toISOString(), last_read_at: new Date().toISOString(),
              last_active: new Date().toISOString(), unread_count: 0, folder: '', archived: false,
              notify_sound: '', labels: '', nickname: '',
            })));
          }
          await supabase.from('messages').update({
            metadata: { ...(msg.metadata || {}), comment_space_id: thread.id },
          }).eq('id', msg.id);
          msg.metadata = { ...(msg.metadata || {}), comment_space_id: thread.id };
        }
      }

      const { data: others } = await supabase.from('space_members').select('id, unread_count').eq('space_id', spaceId).neq('user_id', pid);
      for (const o of others || []) {
        await supabase.from('space_members').update({ unread_count: (o.unread_count || 0) + 1 }).eq('id', o.id);
      }

      const { data: sender } = await supabase.from('profiles').select('id, username, display_name, avatar_url').eq('id', pid).single();
      return res.status(201).json({ ...msg, sender, reactions: [], parent: null });
    }

    if (req.method === 'PUT') {
      const { id, content, is_pinned, action, deleted_for } = req.body || {};
      if (!id) return res.status(400).json({ error: 'id required' });
      const { data: msg } = await supabase.from('messages').select('*').eq('id', id).single();
      if (!msg) return res.status(404).json({ error: 'Not found' });
      const { data: mem } = await supabase.from('space_members').select('*').eq('space_id', msg.space_id).eq('user_id', pid).maybeSingle();

      if (action === 'pin' || is_pinned !== undefined) {
        if (!mem || (!mem.perms_pin && !isAdmin(mem.role))) return res.status(403).json({ error: 'Cannot pin' });
        const pin = action === 'pin' ? true : action === 'unpin' ? false : !!is_pinned;
        if (pin) {
          const { data: existing } = await supabase.from('messages').select('id').eq('space_id', msg.space_id).eq('is_pinned', true);
          if ((existing || []).length >= 5 && !existing.some((e) => e.id === msg.id)) {
            return res.status(400).json({ error: 'Max 5 pins' });
          }
          await supabase.from('messages').update({ is_pinned: true, pin_order: (existing || []).length + 1 }).eq('id', id);
        } else {
          await supabase.from('messages').update({ is_pinned: false, pin_order: 0 }).eq('id', id);
        }
        const { data } = await supabase.from('messages').select('*').eq('id', id).single();
        return res.status(200).json(data);
      }

      if (action === 'view') {
        await supabase.from('messages').update({ view_count: (msg.view_count || 0) + 1 }).eq('id', id);
        return res.status(200).json({ ok: true });
      }

      if (action === 'hide') {
        const prev = String(msg.deleted_for || '').split(',').filter(Boolean);
        if (!prev.includes(String(pid))) prev.push(String(pid));
        await supabase.from('messages').update({ deleted_for: prev.join(',') }).eq('id', id);
        return res.status(200).json({ ok: true });
      }

      if (msg.sender_id !== pid && action !== 'delete_everyone') {
        return res.status(403).json({ error: 'Not your message' });
      }
      if (content !== undefined) {
        const { data: space } = await supabase.from('spaces').select('type').eq('id', msg.space_id).single();
        const windowMs = space?.type === 'dm' ? 48 * 3600 * 1000 : 48 * 3600 * 1000;
        if (Date.now() - new Date(msg.created_at).getTime() > windowMs) {
          return res.status(400).json({ error: 'Edit window closed (48h)' });
        }
        const hist = Array.isArray(msg.edit_history) ? msg.edit_history : [];
        hist.push({ content: msg.content, at: new Date().toISOString() });
        const { data, error } = await supabase.from('messages').update({
          content: String(content).slice(0, 8000),
          edited_at: new Date().toISOString(),
          edit_history: hist.slice(-5),
        }).eq('id', id).select().single();
        if (error) throw error;
        return res.status(200).json(data);
      }
      return res.status(400).json({ error: 'Nothing to update' });
    }

    if (req.method === 'DELETE') {
      const { id, scope } = req.body || {};
      if (!id) return res.status(400).json({ error: 'id required' });
      const { data: msg } = await supabase.from('messages').select('*').eq('id', id).single();
      if (!msg) return res.status(404).json({ error: 'Not found' });
      const { data: mem } = await supabase.from('space_members').select('*').eq('space_id', msg.space_id).eq('user_id', pid).maybeSingle();
      if (scope === 'everyone') {
        if (msg.sender_id !== pid && (!mem || (!mem.perms_delete_messages && !isAdmin(mem.role)))) {
          return res.status(403).json({ error: 'Cannot delete for everyone' });
        }
        await supabase.from('messages').update({
          deleted_at: new Date().toISOString(),
          content: '',
          media_url: '',
        }).eq('id', id);
        return res.status(200).json({ ok: true, tombstone: true });
      }
      const prev = String(msg.deleted_for || '').split(',').filter(Boolean);
      if (!prev.includes(String(pid))) prev.push(String(pid));
      await supabase.from('messages').update({ deleted_for: prev.join(',') }).eq('id', id);
      return res.status(200).json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('messages error:', err);
    res.status(500).json({ error: err.message });
  }
}
