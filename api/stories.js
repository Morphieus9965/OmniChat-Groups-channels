import supabase from './db-client.js';
import { cors, requireProfile } from './auth-util.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const ctx = await requireProfile(req, res);
    if (!ctx) return;
    const pid = ctx.profile.id;
    const cutoff = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

    if (req.method === 'GET') {
      if (req.query.id) {
        const { data: story } = await supabase.from('stories').select('*').eq('id', Number(req.query.id)).single();
        if (!story) return res.status(404).json({ error: 'Not found' });
        const { data: views } = await supabase.from('story_views').select('*').eq('story_id', story.id);
        const { data: replies } = await supabase.from('messages').select('id, content, sender_id, created_at').eq('space_id', 0).contains('metadata', { story_id: story.id });
        return res.status(200).json({ ...story, views: views || [], replies: replies || [] });
      }
      const { data: stories, error } = await supabase
        .from('stories')
        .select('*')
        .gt('created_at', cutoff)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const uids = [...new Set((stories || []).map((s) => s.user_id))];
      const { data: people } = uids.length
        ? await supabase.from('profiles').select('id, username, display_name, avatar_url').in('id', uids)
        : { data: [] };
      const map = Object.fromEntries((people || []).map((p) => [p.id, p]));
      const { data: myViews } = await supabase.from('story_views').select('story_id').eq('viewer_id', pid);
      const seen = new Set((myViews || []).map((v) => v.story_id));
      return res.status(200).json((stories || []).map((s) => ({ ...s, author: map[s.user_id] || null, seen: seen.has(s.id) })));
    }

    if (req.method === 'POST') {
      const { media_url, media_type, caption, privacy, background } = req.body || {};
      if (!media_url && !caption) return res.status(400).json({ error: 'caption or media required' });
      const { data, error } = await supabase.from('stories').insert({
        user_id: pid,
        media_url: media_url || '',
        media_type: media_type || 'text',
        caption: String(caption || '').slice(0, 500),
        privacy: privacy || 'all',
        background: background || '#0b3d36',
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      }).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }

    if (req.method === 'PUT') {
      const { id, action, reply } = req.body || {};
      if (action === 'view') {
        const { data: existing } = await supabase.from('story_views').select('id').eq('story_id', id).eq('viewer_id', pid).maybeSingle();
        if (!existing) {
          await supabase.from('story_views').insert({
            story_id: id, viewer_id: pid, created_at: new Date().toISOString(),
          });
        }
        return res.status(200).json({ ok: true });
      }
      if (action === 'reply' && reply) {
        const { data: story } = await supabase.from('stories').select('*').eq('id', id).single();
        if (!story) return res.status(404).json({ error: 'Not found' });
        let dmId = null;
        const { data: spaces } = await supabase.from('spaces').select('*').eq('type', 'dm');
        for (const s of spaces || []) {
          const { data: mems } = await supabase.from('space_members').select('user_id').eq('space_id', s.id);
          const ids = (mems || []).map((m) => m.user_id);
          if (ids.includes(pid) && ids.includes(story.user_id) && ids.length === 2) { dmId = s.id; break; }
        }
        if (!dmId) {
          const { data: peer } = await supabase.from('profiles').select('*').eq('id', story.user_id).single();
          const { data: space } = await supabase.from('spaces').insert({
            type: 'dm', title: peer?.display_name || 'Story reply', handle: `dm-story-${pid}-${story.user_id}-${Date.now()}`,
            description: '', avatar_url: peer?.avatar_url || '', owner_id: pid, is_public: false,
            slow_mode: 0, anonymous_posting: false, subscriber_count: 2, view_count: 0,
            wallpaper: '', archived: false, comments_locked: false, created_at: new Date().toISOString(),
          }).select().single();
          dmId = space.id;
          await supabase.from('space_members').insert([
            { space_id: dmId, user_id: pid, auth_id: ctx.user.id, role: 'owner', perms_send_text: true, perms_send_media: true, perms_send_polls: true, perms_add_members: true, perms_pin: true, perms_change_info: true, perms_delete_messages: true, perms_ban: true, perms_invite: true, perms_manage_topics: true, perms_create_polls: true, joined_at: new Date().toISOString(), last_read_at: new Date().toISOString(), last_active: new Date().toISOString(), unread_count: 0, folder: '', archived: false, notify_sound: '', labels: '', nickname: '' },
            { space_id: dmId, user_id: story.user_id, auth_id: peer?.user_id || '', role: 'regular', perms_send_text: true, perms_send_media: true, perms_send_polls: true, perms_add_members: false, perms_pin: false, perms_change_info: false, perms_delete_messages: false, perms_ban: false, perms_invite: false, perms_manage_topics: false, perms_create_polls: true, joined_at: new Date().toISOString(), last_read_at: new Date().toISOString(), last_active: new Date().toISOString(), unread_count: 0, folder: '', archived: false, notify_sound: '', labels: '', nickname: '' },
          ]);
        }
        const { data: msg } = await supabase.from('messages').insert({
          space_id: dmId, sender_id: pid, content: String(reply).slice(0, 2000),
          content_type: 'text', media_url: story.media_url || '', media_type: 'story', media_name: '', media_size: 0,
          waveform: '', reply_to_id: 0, quote_text: story.caption || 'Story',
          forwarded_from: '', strip_sender: false, is_silent: false, is_pinned: false, pin_order: 0,
          edit_history: [], deleted_for: '', view_count: 0, metadata: { story_id: story.id },
          created_at: new Date().toISOString(),
        }).select().single();
        return res.status(201).json(msg);
      }
      return res.status(400).json({ error: 'Unknown action' });
    }

    if (req.method === 'DELETE') {
      const { id } = req.body || {};
      await supabase.from('stories').delete().eq('id', id).eq('user_id', pid);
      return res.status(200).json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('stories error:', err);
    res.status(500).json({ error: err.message });
  }
}
