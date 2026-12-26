import supabase from './db-client.js';
import { cors, requireProfile } from './auth-util.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const ctx = await requireProfile(req, res);
    if (!ctx) return;
    const pid = ctx.profile.id;

    if (req.method === 'GET') {
      const { data, error } = await supabase.from('transactions').select('*')
        .or(`payer_id.eq.${pid},payee_id.eq.${pid}`)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data || []);
    }

    if (req.method === 'POST') {
      const { payee_id, product_id, amount, currency, method, note } = req.body || {};
      if (!amount || amount <= 0) return res.status(400).json({ error: 'Invalid amount' });
      const { data, error } = await supabase.from('transactions').insert({
        payer_id: pid,
        payee_id: payee_id || 0,
        product_id: product_id || 0,
        amount: Number(amount),
        currency: currency || 'USD',
        method: method || 'stripe',
        status: 'completed',
        note: String(note || '').slice(0, 200),
        created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      if (product_id) {
        const { data: p } = await supabase.from('products').select('stock').eq('id', product_id).single();
        if (p && p.stock > 0) await supabase.from('products').update({ stock: p.stock - 1 }).eq('id', product_id);
      }
      return res.status(201).json(data);
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('transactions error:', err);
    res.status(500).json({ error: err.message });
  }
}
