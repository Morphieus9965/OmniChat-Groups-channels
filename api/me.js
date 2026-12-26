import supabase from './db-client.js';
import { cors, requireUser, requireProfile, defaultPerms } from './auth-util.js';

async function uniqueUsername(base) {
  let name = (base || 'user').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 18) || 'user';
  for (let i = 0; i < 20; i++) {
    const candidate = i === 0 ? name : `${name}${i + 1}`;
    const { data } = await supabase.from('profiles').select('id').eq('username', candidate).maybeSingle();
    if (!data) return candidate;
  }
  return `${name}${Date.now().toString(36).slice(-4)}`;
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method === 'GET') {
      const ctx = await requireProfile(req, res);
      if (!ctx) return;
      await supabase.from('profiles').update({
        last_seen: new Date().toISOString(),
        status: 'active',
      }).eq('id', ctx.profile.id);
      return res.status(200).json(ctx.profile);
    }

    if (req.method === 'POST') {
      const user = await requireUser(req, res);
      if (!user) return;

      let { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      const isNew = !profile;
      if (!profile) {
        const emailName = (user.email || 'user').split('@')[0];
        const username = await uniqueUsername(emailName);
        const display = user.user_metadata?.full_name || user.user_metadata?.name || emailName;
        const { data: created, error } = await supabase.from('profiles').insert({
          user_id: user.id,
          username,
          display_name: String(display).slice(0, 50),
          bio: 'Hey there! I am using OmniChat.',
          avatar_url: user.user_metadata?.avatar_url || '',
          status: 'active',
          last_seen: new Date().toISOString(),
          privacy_read_receipts: true,
          privacy_online: true,
          is_business: false,
          greeting: '',
          away_message: '',
          theme: 'system',
          phone: '',
          created_at: new Date().toISOString(),
        }).select().single();
        if (error) throw error;
        profile = created;

        const { data: saved } = await supabase.from('spaces').insert({
          type: 'saved',
          title: 'Saved Messages',
          handle: `saved-${profile.id}`,
          description: 'Your personal cloud notes',
          avatar_url: '',
          owner_id: profile.id,
          is_public: false,
          slow_mode: 0,
          anonymous_posting: false,
          subscriber_count: 1,
          view_count: 0,
          wallpaper: '',
          archived: false,
          comments_locked: false,
          created_at: new Date().toISOString(),
        }).select().single();

        if (saved) {
          await supabase.from('space_members').insert({
            space_id: saved.id,
            user_id: profile.id,
            auth_id: user.id,
            role: 'owner',
            ...defaultPerms('owner'),
            joined_at: new Date().toISOString(),
            last_read_at: new Date().toISOString(),
            last_active: new Date().toISOString(),
            unread_count: 0,
            folder: '',
            archived: false,
            notify_sound: '',
            labels: '',
            nickname: '',
          });
        }

        const { data: publics } = await supabase
          .from('spaces')
          .select('id, type')
          .eq('is_public', true)
          .in('type', ['group', 'channel']);

        if (publics?.length) {
          const rows = publics.map((s) => ({
            space_id: s.id,
            user_id: profile.id,
            auth_id: user.id,
            role: 'regular',
            ...defaultPerms('regular'),
            joined_at: new Date().toISOString(),
            last_read_at: new Date(Date.now() - 86400000).toISOString(),
            last_active: new Date().toISOString(),
            unread_count: s.type === 'channel' ? 3 : 8,
            folder: '',
            archived: false,
            notify_sound: '',
            labels: '',
            nickname: '',
          }));
          await supabase.from('space_members').insert(rows);
          for (const s of publics) {
            const { data: sp } = await supabase.from('spaces').select('subscriber_count').eq('id', s.id).single();
            await supabase.from('spaces').update({
              subscriber_count: (sp?.subscriber_count || 0) + 1,
            }).eq('id', s.id);
          }
        }

        const { data: bot } = await supabase.from('profiles').select('id').eq('username', 'omnibot').maybeSingle();
        if (bot) {
          const { data: dm } = await supabase.from('spaces').insert({
            type: 'dm',
            title: 'OmniBot',
            handle: `dm-${profile.id}-${bot.id}`,
            description: 'Official assistant',
            avatar_url: '/images/avatars/bot.png',
            owner_id: profile.id,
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
          if (dm) {
            await supabase.from('space_members').insert([
              {
                space_id: dm.id, user_id: profile.id, auth_id: user.id, role: 'owner',
                ...defaultPerms('owner'), joined_at: new Date().toISOString(),
                last_read_at: new Date().toISOString(), last_active: new Date().toISOString(),
                unread_count: 1, folder: '', archived: false, notify_sound: '', labels: '', nickname: '',
              },
              {
                space_id: dm.id, user_id: bot.id, auth_id: 'seed-omnibot', role: 'regular',
                ...defaultPerms('regular'), joined_at: new Date().toISOString(),
                last_read_at: new Date().toISOString(), last_active: new Date().toISOString(),
                unread_count: 0, folder: '', archived: false, notify_sound: '', labels: '', nickname: '',
              },
            ]);
            await supabase.from('messages').insert({
              space_id: dm.id,
              sender_id: bot.id,
              content: 'Welcome to **OmniChat**. I am OmniBot.\n\nTry /help for commands, pin a message, start a poll, or open a channel comment thread. Your Saved Messages vault is ready.',
              content_type: 'text',
              media_url: '', media_type: '', media_name: '', media_size: 0, waveform: '',
              reply_to_id: 0, quote_text: '', forwarded_from: '', strip_sender: false,
              is_silent: false, is_pinned: false, pin_order: 0,
              edit_history: [], deleted_for: '', view_count: 1, metadata: {},
              created_at: new Date().toISOString(),
            });
          }
        }
      }

      const ua = String(req.headers['user-agent'] || 'Unknown device').slice(0, 80);
      await supabase.from('device_sessions').insert({
        user_id: profile.id,
        auth_id: user.id,
        device_name: ua,
        device_type: /Mobile|Android|iPhone/i.test(ua) ? 'mobile' : 'desktop',
        last_active: new Date().toISOString(),
        is_primary: isNew,
        revoked: false,
        created_at: new Date().toISOString(),
      });

      return res.status(isNew ? 201 : 200).json({ profile, bootstrapped: isNew });
    }

    if (req.method === 'PUT') {
      const ctx = await requireProfile(req, res);
      if (!ctx) return;
      const allowed = [
        'display_name', 'bio', 'avatar_url', 'privacy_read_receipts', 'privacy_online',
        'is_business', 'greeting', 'away_message', 'theme', 'phone', 'username',
      ];
      const patch = {};
      for (const k of allowed) {
        if (req.body[k] !== undefined) patch[k] = req.body[k];
      }
      if (patch.display_name) patch.display_name = String(patch.display_name).slice(0, 50);
      if (patch.bio) patch.bio = String(patch.bio).slice(0, 140);
      if (patch.username) {
        const uname = String(patch.username).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
        if (!uname) return res.status(400).json({ error: 'Invalid username' });
        const { data: taken } = await supabase.from('profiles').select('id').eq('username', uname).neq('id', ctx.profile.id).maybeSingle();
        if (taken) return res.status(409).json({ error: 'Username taken' });
        patch.username = uname;
      }
      const { data, error } = await supabase.from('profiles').update(patch).eq('id', ctx.profile.id).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('me error:', err);
    res.status(500).json({ error: err.message });
  }
}
