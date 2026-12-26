import supabase from './db-client.js';
import { cors, requireProfile } from './auth-util.js';

const ALLOWED = [
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'audio/mpeg', 'audio/ogg', 'audio/webm', 'audio/wav',
  'application/pdf', 'application/zip', 'application/vnd.rar',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream',
];

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const ctx = await requireProfile(req, res);
    if (!ctx) return;

    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const { fileName, fileBase64, contentType } = req.body || {};
    if (!fileName || !fileBase64) return res.status(400).json({ error: 'fileName and fileBase64 required' });
    const type = contentType || 'application/octet-stream';
    if (!ALLOWED.includes(type) && !type.startsWith('image/') && !type.startsWith('audio/') && !type.startsWith('video/')) {
      return res.status(400).json({ error: 'Unsupported type' });
    }
    const buffer = Buffer.from(fileBase64, 'base64');
    const premium = false;
    const limit = premium ? 4 * 1024 * 1024 * 1024 : 32 * 1024 * 1024;
    if (buffer.length > limit) return res.status(400).json({ error: 'File too large for this environment' });

    const safe = String(fileName).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const path = `${ctx.profile.id}/${Date.now()}-${safe}`;
    const { error } = await supabase.storage.from('omnichat-media').upload(path, buffer, { contentType: type, upsert: true });
    if (error) throw error;
    const { data: urlData } = supabase.storage.from('omnichat-media').getPublicUrl(path);
    return res.status(200).json({ url: urlData.publicUrl, size: buffer.length, name: safe, contentType: type });
  } catch (err) {
    console.error('upload error:', err);
    res.status(500).json({ error: err.message });
  }
}
