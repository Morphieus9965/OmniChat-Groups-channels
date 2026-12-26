import supabase from './db-client.js';
import { cors, requireProfile } from './auth-util.js';

const HELP = [
  { command: '/help', description: 'List available commands' },
  { command: '/ping', description: 'Latency check' },
  { command: '/about', description: 'About OmniChat' },
  { command: '/stats', description: 'Your space stats' },
];

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method === 'GET') {
      const { data: bots } = await supabase.from('bots').select('*');
      const ids = (bots || []).map((b) => b.id);
      const { data: cmds } = ids.length
        ? await supabase.from('bot_commands').select('*').in('bot_id', ids)
        : { data: [] };
      return res.status(200).json((bots || []).map((b) => ({
        ...b,
        commands: (cmds || []).filter((c) => c.bot_id === b.id),
      })));
    }

    const ctx = await requireProfile(req, res);
    if (!ctx) return;

    if (req.method === 'POST') {
      const { space_id, command, text } = req.body || {};
      const cmd = String(command || text || '').trim();
      if (!cmd.startsWith('/')) return res.status(400).json({ error: 'Not a command' });
      const name = cmd.split(/\s+/)[0].toLowerCase();
      const { data: bot } = await supabase.from('profiles').select('*').eq('username', 'omnibot').maybeSingle();
      let reply = 'Unknown command. Try /help';
      if (name === '/help') reply = HELP.map((c) => `**${c.command}** — ${c.description}`).join('\n');
      if (name === '/ping') reply = `Pong · ${new Date().toISOString()}`;
      if (name === '/about') reply = '**OmniChat** hybridizes Telegram groups/channels and WhatsApp chats. Real-time spaces, stories, catalogs, and calls.';
      if (name === '/stats') {
        const { count } = await supabase.from('space_members').select('*', { count: 'exact', head: true }).eq('user_id', ctx.profile.id);
        reply = `You belong to **${count || 0}** spaces.`;
      }
      if (space_id && bot) {
        const { data: msg } = await supabase.from('messages').insert({
          space_id, sender_id: bot.id, content: reply, content_type: 'text',
          media_url: '', media_type: '', media_name: '', media_size: 0, waveform: '',
          reply_to_id: 0, quote_text: '', forwarded_from: '', strip_sender: false,
          is_silent: false, is_pinned: false, pin_order: 0, edit_history: [], deleted_for: '',
          view_count: 0, metadata: { bot: true, command: name }, created_at: new Date().toISOString(),
        }).select().single();
        return res.status(201).json(msg);
      }
      return res.status(200).json({ reply, commands: HELP });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('bots error:', err);
    res.status(500).json({ error: err.message });
  }
}
