const express = require('express');
const { db, getAllSettings, hydrateProduct } = require('../db');
const { hashIp } = require('../auth');

const router = express.Router();

// Public site settings + categories + custom sections
router.get('/site', (req, res) => {
  const settings = getAllSettings();
  const categories = db
    .prepare(`
      SELECT c.id, c.name_ar, c.name_en, c.slug, c.description, c.sort_order,
        (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.active = 1) AS product_count
      FROM categories c
      ORDER BY c.sort_order ASC, c.id ASC
    `)
    .all();
  const sections = db
    .prepare('SELECT id, page, title, subtitle, content, image_url, cta_text, cta_link, sort_order FROM custom_sections WHERE active = 1 ORDER BY sort_order ASC, id ASC')
    .all();

  res.json({ settings, categories, custom_sections: sections });
});

// Track real page visits (excluding bots / admin)
router.post('/visit', (req, res) => {
  const pathVisited = String(req.body?.path || '/').slice(0, 120);
  if (pathVisited.startsWith('/admin')) return res.json({ ok: true });
  const ip = req.ip || req.socket?.remoteAddress || '';
  const ua = String(req.headers['user-agent'] || '').slice(0, 200);
  db.prepare('INSERT INTO site_visits (path, ip_hash, user_agent) VALUES (?, ?, ?)').run(
    pathVisited,
    hashIp(ip),
    ua
  );
  res.json({ ok: true });
});

// Products listing with search, category, color, origin, availability, featured & sorting
router.get('/products', (req, res) => {
  const { q, category, color, origin, availability, featured, sort } = req.query;
  const where = ['p.active = 1'];
  const params = [];

  if (q && String(q).trim()) {
    const like = `%${String(q).trim()}%`;
    where.push('(p.name LIKE ? OR p.description LIKE ? OR p.origin LIKE ? OR p.color LIKE ? OR p.uses LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (category && category !== 'all') {
    where.push('(c.slug = ? OR c.id = ?)');
    params.push(String(category), Number(category) || -1);
  }
  if (color && color !== 'all') {
    where.push('p.color LIKE ?');
    params.push(`%${String(color).trim()}%`);
  }
  if (origin && origin !== 'all') {
    where.push('p.origin LIKE ?');
    params.push(`%${String(origin).trim()}%`);
  }
  if (availability && availability !== 'all') {
    where.push('p.availability = ?');
    params.push(String(availability));
  }
  if (featured === '1' || featured === 'true') {
    where.push('p.featured = 1');
  }

  let orderBy = 'p.featured DESC, p.sort_order ASC, p.id DESC';
  if (sort === 'price_asc') orderBy = 'CASE WHEN p.hide_price = 1 OR p.price IS NULL THEN 1 ELSE 0 END, p.price ASC';
  if (sort === 'price_desc') orderBy = 'CASE WHEN p.hide_price = 1 OR p.price IS NULL THEN 1 ELSE 0 END, p.price DESC';
  if (sort === 'newest') orderBy = 'p.id DESC';
  if (sort === 'popular') orderBy = 'p.views DESC, p.id DESC';

  const rows = db
    .prepare(`
      SELECT p.*
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE ${where.join(' AND ')}
      ORDER BY ${orderBy}
    `)
    .all(...params);

  const settings = getAllSettings();
  const hideAllPrices = settings.show_prices_globally === '0';

  const products = rows.map((row) => {
    const p = hydrateProduct(row);
    if (hideAllPrices) {
      p.price = null;
      p.hide_price = true;
    }
    delete p.raw_price; // never leak hidden price to public API
    return p;
  });

  // Collect available filter facets from active products
  const facets = db
    .prepare('SELECT DISTINCT color, origin, availability FROM products WHERE active = 1')
    .all();

  const colors = [...new Set(facets.map((f) => f.color).filter(Boolean))];
  const origins = [...new Set(facets.map((f) => f.origin).filter(Boolean))];
  const availabilities = [...new Set(facets.map((f) => f.availability).filter(Boolean))];

  res.json({ products, facets: { colors, origins, availabilities } });
});

// Single product details + increment views
router.get('/products/:slug', (req, res) => {
  const { slug } = req.params;
  const row = db
    .prepare('SELECT * FROM products WHERE (slug = ? OR id = ?) AND active = 1')
    .get(slug, Number(slug) || -1);
  if (!row) {
    return res.status(404).json({ error: 'المنتج غير موجود' });
  }
  db.prepare('UPDATE products SET views = views + 1 WHERE id = ?').run(row.id);
  const p = hydrateProduct(row);
  const settings = getAllSettings();
  if (settings.show_prices_globally === '0') {
    p.price = null;
    p.hide_price = true;
  }
  delete p.raw_price;

  const relatedRows = db
    .prepare('SELECT * FROM products WHERE active = 1 AND id != ? ORDER BY (category_id = ?) DESC, featured DESC, id DESC LIMIT 4')
    .all(row.id, row.category_id);
  const related = relatedRows.map((r) => {
    const hp = hydrateProduct(r);
    if (settings.show_prices_globally === '0') {
      hp.price = null;
      hp.hide_price = true;
    }
    delete hp.raw_price;
    return hp;
  });

  res.json({ product: p, related });
});

// Gallery albums and images
router.get('/gallery', (req, res) => {
  const { album } = req.query;
  const albums = db
    .prepare(`
      SELECT a.id, a.name, a.slug, a.description, a.sort_order,
        (SELECT COUNT(*) FROM gallery_images g WHERE g.album_id = a.id) AS image_count
      FROM albums a
      ORDER BY a.sort_order ASC, a.id ASC
    `)
    .all();

  let images;
  if (album && album !== 'all') {
    images = db
      .prepare(`
        SELECT g.id, g.album_id, a.name AS album_name, a.slug AS album_slug, g.url, g.title, g.description, g.sort_order
        FROM gallery_images g
        LEFT JOIN albums a ON a.id = g.album_id
        WHERE a.slug = ? OR a.id = ?
        ORDER BY g.sort_order ASC, g.id DESC
      `)
      .all(String(album), Number(album) || -1);
  } else {
    images = db
      .prepare(`
        SELECT g.id, g.album_id, a.name AS album_name, a.slug AS album_slug, g.url, g.title, g.description, g.sort_order
        FROM gallery_images g
        LEFT JOIN albums a ON a.id = g.album_id
        ORDER BY g.sort_order ASC, g.id DESC
      `)
      .all();
  }

  res.json({ albums, images });
});

// Customer inquiry submission
router.post('/inquiries', (req, res) => {
  const customer_name = String(req.body?.customer_name || '').trim();
  const phone = String(req.body?.phone || '').trim();
  const email = String(req.body?.email || '').trim();
  const product_id = req.body?.product_id ? Number(req.body.product_id) : null;
  let product_name = String(req.body?.product_name || '').trim();
  const subject = String(req.body?.subject || '').trim();
  const message = String(req.body?.message || '').trim();

  if (customer_name.length < 2) {
    return res.status(400).json({ error: 'يرجى إدخال الاسم بشكل صحيح' });
  }
  if (!/^[0-9+\s-]{7,20}$/.test(phone)) {
    return res.status(400).json({ error: 'يرجى إدخال رقم هاتف صحيح' });
  }
  if (message.length < 5) {
    return res.status(400).json({ error: 'يرجى كتابة تفاصيل الاستفسار أو الطلب' });
  }

  let validProductId = null;
  if (product_id) {
    const prod = db.prepare('SELECT id, name FROM products WHERE id = ?').get(product_id);
    if (prod) {
      validProductId = prod.id;
      if (!product_name) product_name = prod.name;
    }
  }

  const info = db
    .prepare(`
      INSERT INTO inquiries (customer_name, phone, email, product_id, product_name, subject, message, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'جديد')
    `)
    .run(
      customer_name.slice(0, 120),
      phone.slice(0, 30),
      email.slice(0, 120),
      validProductId,
      product_name.slice(0, 160),
      subject.slice(0, 160),
      message.slice(0, 3000)
    );

  res.status(201).json({
    ok: true,
    id: Number(info.lastInsertRowid),
    message: 'تم إرسال استفسارك بنجاح. سيتواصل معك فريق مصنع برديس في أقرب وقت.',
  });
});

module.exports = router;
