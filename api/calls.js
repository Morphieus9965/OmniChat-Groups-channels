import supabase from './db-client.js';
import { cors, requireProfile } from './auth-util.js';

function token() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const ctx = await requireProfile(req, res);
    if (!ctx) return;
    const pid = ctx.profile.id;

    if (req.method === 'GET') {
      if (req.query.id) {
        const { data: call } = await supabase.from('calls').select('*').eq('id', Number(req.query.id)).single();
        const { data: parts } = await supabase.from('call_participants').select('*').eq('call_id', call.id);
        const uids = (parts || []).map((p) => p.user_id);
        const { data: people } = uids.length
          ? await supabase.from('profiles').select('id, username, display_name, avatar_url').in('id', uids)
          : { data: [] };
        const map = Object.fromEntries((people || []).map((p) => [p.id, p]));
        return res.status(200).json({
          ...call,
          participants: (parts || []).map((p) => ({ ...p, profile: map[p.user_id] || null })),
        });
      }
      const { data: mine } = await supabase.from('call_participants').select('call_id').eq('user_id', pid);
      const ids = [...new Set((mine || []).map((p) => p.call_id))];
      if (!ids.length) return res.status(200).json([]);
      const { data: calls, error } = await supabase.from('calls').select('*').in('id', ids).order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      return res.status(200).json(calls || []);
    }

    if (req.method === 'POST') {
      const { space_id, kind, title } = req.body || {};
      const { data: call, error } = await supabase.from('calls').insert({
        space_id: space_id || 0,
        host_id: pid,
        kind: kind || 'audio',
        title: title || (kind === 'video' ? 'Video call' : 'Voice call'),
        status: 'ringing',
        join_token: token(),
        started_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      await supabase.from('call_participants').insert({
        call_id: call.id, user_id: pid, role: 'host', is_speaking: false, is_viewer: false,
        joined_at: new Date().toISOString(),
      });
      if (space_id) {
        const { data: mems } = await supabase.from('space_members').select('user_id').eq('space_id', space_id).neq('user_id', pid).neq('role', 'banned').limit(30);
        if (mems?.length) {
          await supabase.from('call_participants').insert(mems.map((m) => ({
            call_id: call.id, user_id: m.user_id, role: 'invitee', is_speaking: false, is_viewer: false,
            joined_at: null,
          })));
        }
        await supabase.from('messages').insert({
          space_id, sender_id: pid, content: `${kind === 'video' ? 'Video' : 'Voice'} call started`,
          content_type: 'call', media_url: '', media_type: '', media_name: '', media_size: 0,
          waveform: '', reply_to_id: 0, quote_text: '', forwarded_from: '', strip_sender: false,
          is_silent: false, is_pinned: false, pin_order: 0, edit_history: [], deleted_for: '',
          view_count: 0, metadata: { call_id: call.id, kind }, created_at: new Date().toISOString(),
        });
      }
      return res.status(201).json(call);
    }

    if (req.method === 'PUT') {
      const { id, action } = req.body || {};
      const { data: call } = await supabase.from('calls').select('*').eq('id', id).single();
      if (!call) return res.status(404).json({ error: 'Not found' });
      if (action === 'join') {
        const { data: existing } = await supabase.from('call_participants').select('*').eq('call_id', id).eq('user_id', pid).maybeSingle();
        if (existing) {
          await supabase.from('call_participants').update({ joined_at: new Date().toISOString(), left_at: null, role: 'speaker' }).eq('id', existing.id);
        } else {
          await supabase.from('call_participants').insert({
            call_id: id, user_id: pid, role: 'speaker', is_speaking: false, is_viewer: false, joined_at: new Date().toISOString(),
          });
        }
        if (call.status === 'ringing') await supabase.from('calls').update({ status: 'live' }).eq('id', id);
        return res.status(200).json({ ok: true });
      }
      if (action === 'leave' || action === 'end') {
        await supabase.from('call_participants').update({ left_at: new Date().toISOString() }).eq('call_id', id).eq('user_id', pid);
        if (action === 'end' || call.host_id === pid) {
          await supabase.from('calls').update({ status: 'ended', ended_at: new Date().toISOString() }).eq('id', id);
        }
        return res.status(200).json({ ok: true });
      }
      if (action === 'speak' || action === 'view') {
        await supabase.from('call_participants').update({
          is_speaking: action === 'speak',
          is_viewer: action === 'view',
        }).eq('call_id', id).eq('user_id', pid);
        return res.status(200).json({ ok: true });
      }
      return res.status(400).json({ error: 'Unknown action' });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('calls error:', err);
    res.status(500).json({ error: err.message });
  }
}
