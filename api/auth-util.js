import supabase from './db-client.js';

export function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export async function requireUser(req, res) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    res.status(401).json({ error: 'Unauthorized' });
    return null;
  }
  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) {
    res.status(401).json({ error: 'Invalid token' });
    return null;
  }
  return user;
}

export async function requireProfile(req, res) {
  const user = await requireUser(req, res);
  if (!user) return null;
  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) {
    res.status(400).json({ error: 'Profile not initialized' });
    return null;
  }
  return { user, profile };
}

export function defaultPerms(role) {
  const keys = [
    'perms_send_text', 'perms_send_media', 'perms_send_polls', 'perms_add_members',
    'perms_pin', 'perms_change_info', 'perms_delete_messages', 'perms_ban',
    'perms_invite', 'perms_manage_topics', 'perms_create_polls',
  ];
  const allTrue = Object.fromEntries(keys.map((k) => [k, true]));
  const allFalse = Object.fromEntries(keys.map((k) => [k, false]));
  if (role === 'owner' || role === 'coadmin') return allTrue;
  if (role === 'banned') return allFalse;
  if (role === 'restricted') return { ...allFalse, perms_send_text: true };
  return {
    ...allFalse,
    perms_send_text: true,
    perms_send_media: true,
    perms_send_polls: true,
    perms_create_polls: true,
    perms_invite: true,
  };
}

export function isAdmin(role) {
  return role === 'owner' || role === 'coadmin';
}
