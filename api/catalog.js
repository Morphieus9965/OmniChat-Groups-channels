import supabase from './db-client.js';
import { cors, requireProfile } from './auth-util.js';

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method === 'GET') {
      const owner = req.query.owner_id ? Number(req.query.owner_id) : null;
      const productId = req.query.product_id ? Number(req.query.product_id) : null;
      if (productId) {
        const { data, error } = await supabase.from('products').select('*').eq('id', productId).single();
        if (error) throw error;
        return res.status(200).json(data);
      }
      let catQ = supabase.from('business_catalogs').select('*');
      if (owner) catQ = catQ.eq('owner_id', owner);
      const { data: catalogs, error } = await catQ;
      if (error) throw error;
      const ids = (catalogs || []).map((c) => c.id);
      const { data: products } = ids.length
        ? await supabase.from('products').select('*').in('catalog_id', ids)
        : { data: [] };
      return res.status(200).json((catalogs || []).map((c) => ({
        ...c,
        products: (products || []).filter((p) => p.catalog_id === c.id),
      })));
    }

    const ctx = await requireProfile(req, res);
    if (!ctx) return;
    const pid = ctx.profile.id;

    if (req.method === 'POST') {
      const { kind, name, description, currency, sku, price, images, stock, catalog_id } = req.body || {};
      if (kind === 'product') {
        let cid = catalog_id;
        if (!cid) {
          const { data: existing } = await supabase.from('business_catalogs').select('*').eq('owner_id', pid).maybeSingle();
          if (existing) cid = existing.id;
          else {
            const { data: cat } = await supabase.from('business_catalogs').insert({
              owner_id: pid, name: 'My Catalog', description: '', currency: 'USD', created_at: new Date().toISOString(),
            }).select().single();
            cid = cat.id;
          }
        }
        const { data, error } = await supabase.from('products').insert({
          catalog_id: cid,
          sku: sku || `SKU-${Date.now().toString(36).toUpperCase()}`,
          name: String(name || 'Untitled').slice(0, 80),
          description: String(description || '').slice(0, 500),
          price: Number(price) || 0,
          images: images || [],
          stock: Number(stock) || 0,
          created_at: new Date().toISOString(),
        }).select().single();
        if (error) throw error;
        return res.status(201).json(data);
      }
      const { data, error } = await supabase.from('business_catalogs').insert({
        owner_id: pid,
        name: name || 'Catalog',
        description: description || '',
        currency: currency || 'USD',
        created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }

    if (req.method === 'PUT') {
      const { id, kind, ...rest } = req.body || {};
      const table = kind === 'catalog' ? 'business_catalogs' : 'products';
      const allowed = kind === 'catalog'
        ? ['name', 'description', 'currency']
        : ['name', 'description', 'price', 'images', 'stock', 'sku'];
      const patch = {};
      for (const k of allowed) if (rest[k] !== undefined) patch[k] = rest[k];
      const { data, error } = await supabase.from(table).update(patch).eq('id', id).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }

    if (req.method === 'DELETE') {
      const { id, kind } = req.body || {};
      if (kind === 'catalog') await supabase.from('business_catalogs').delete().eq('id', id).eq('owner_id', pid);
      else await supabase.from('products').delete().eq('id', id);
      return res.status(200).json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('catalog error:', err);
    res.status(500).json({ error: err.message });
  }
}
