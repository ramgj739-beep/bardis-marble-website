const express = require('express');
const path = require('node:path');
const { db, getAllSettings, setSetting, uniqueSlug, hydrateProduct } = require('../db');
const {
  hashPassword,
  verifyPassword,
  checkLoginRateLimit,
  recordFailedLogin,
  clearLoginAttempts,
  createSession,
  setSessionCookie,
  clearSessionCookie,
  getSessionFromRequest,
  destroySession,
  requireAdmin,
} = require('../auth');
const { upload, deleteUploadedFileIfUnused } = require('../upload');

const router = express.Router();

// ---------- AUTH ----------
router.post('/auth/login', (req, res) => {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const rate = checkLoginRateLimit(ip);
  if (!rate.allowed) {
    return res.status(429).json({
      error: `تم تجاوز عدد المحاولات المسموح بها. حاول مرة أخرى بعد ${Math.ceil(rate.retryAfterSec / 60)} دقيقة.`,
    });
  }

  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  if (!username || !password) {
    return res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور' });
  }

  const admin = db
    .prepare('SELECT id, username, display_name, password_hash, role FROM admins WHERE username = ?')
    .get(username);

  if (!admin || !verifyPassword(password, admin.password_hash)) {
    recordFailedLogin(ip);
    return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
  }

  clearLoginAttempts(ip);
  const { rawToken } = createSession(admin.id, req);
  setSessionCookie(req, res, rawToken);
  res.json({
    ok: true,
    admin: {
      id: admin.id,
      username: admin.username,
      display_name: admin.display_name,
      role: admin.role,
    },
  });
});

router.post('/auth/logout', (req, res) => {
  destroySession(req);
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/auth/me', (req, res) => {
  const session = getSessionFromRequest(req);
  if (!session) return res.json({ authenticated: false });
  res.json({
    authenticated: true,
    admin: {
      id: session.admin_id,
      username: session.username,
      display_name: session.display_name,
      role: session.role,
      last_login_at: session.last_login_at,
    },
  });
});

// All routes below require authenticated admin session
router.use(requireAdmin);

router.post('/auth/change-password', (req, res) => {
  const currentPassword = String(req.body?.current_password || '');
  const newPassword = String(req.body?.new_password || '');
  const newUsername = String(req.body?.new_username || '').trim();

  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل' });
  }

  const admin = db.prepare('SELECT * FROM admins WHERE id = ?').get(req.admin.admin_id);
  if (!admin || !verifyPassword(currentPassword, admin.password_hash)) {
    return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة' });
  }

  const hash = hashPassword(newPassword);
  const targetUser = newUsername || admin.username;
  if (newUsername && newUsername.toLowerCase() !== admin.username.toLowerCase()) {
    const taken = db.prepare('SELECT id FROM admins WHERE username = ? AND id != ?').get(newUsername, admin.id);
    if (taken) return res.status(400).json({ error: 'اسم المستخدم مستخدم بالفعل' });
  }

  db.prepare("UPDATE admins SET username = ?, password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(
    targetUser,
    hash,
    admin.id
  );
  // Invalidate other sessions for security
  db.prepare('DELETE FROM sessions WHERE admin_id = ? AND id != ?').run(admin.id, req.admin.session_id);
  res.json({ ok: true, message: 'تم تحديث بيانات الدخول بنجاح', username: targetUser });
});

// ---------- STATS ----------
router.get('/stats', (req, res) => {
  const productsCount = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
  const activeProductsCount = db.prepare('SELECT COUNT(*) AS c FROM products WHERE active = 1').get().c;
  const inquiriesCount = db.prepare('SELECT COUNT(*) AS c FROM inquiries').get().c;
  const newInquiriesCount = db.prepare("SELECT COUNT(*) AS c FROM inquiries WHERE status = 'جديد'").get().c;
  const galleryImagesCount = db.prepare('SELECT COUNT(*) AS c FROM gallery_images').get().c;
  const productImagesCount = db.prepare('SELECT COUNT(*) AS c FROM product_images').get().c;
  const albumsCount = db.prepare('SELECT COUNT(*) AS c FROM albums').get().c;
  const totalVisits = db.prepare('SELECT COUNT(*) AS c FROM site_visits').get().c;
  const todayVisits = db
    .prepare("SELECT COUNT(*) AS c FROM site_visits WHERE date(created_at) = date('now')")
    .get().c;
  const productViews = db.prepare('SELECT COALESCE(SUM(views), 0) AS c FROM products').get().c;

  const recentInquiries = db
    .prepare('SELECT id, customer_name, phone, product_name, status, created_at FROM inquiries ORDER BY id DESC LIMIT 5')
    .all();

  const topProducts = db
    .prepare('SELECT id, name, views, availability, price, hide_price FROM products ORDER BY views DESC, id DESC LIMIT 5')
    .all();

  res.json({
    products: productsCount,
    active_products: activeProductsCount,
    inquiries: inquiriesCount,
    new_inquiries: newInquiriesCount,
    images: galleryImagesCount + productImagesCount,
    gallery_images: galleryImagesCount,
    product_images: productImagesCount,
    albums: albumsCount,
    visits_total: totalVisits,
    visits_today: todayVisits,
    product_views: productViews,
    recent_inquiries: recentInquiries,
    top_products: topProducts,
  });
});

// ---------- CATEGORIES ----------
router.get('/categories', (req, res) => {
  const categories = db
    .prepare(`
      SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
      FROM categories c
      ORDER BY c.sort_order ASC, c.id ASC
    `)
    .all();
  res.json({ categories });
});

router.post('/categories', (req, res) => {
  const name_ar = String(req.body?.name_ar || '').trim();
  const name_en = String(req.body?.name_en || '').trim();
  const description = String(req.body?.description || '').trim();
  const sort_order = Number(req.body?.sort_order || 0);
  if (!name_ar) return res.status(400).json({ error: 'يرجى إدخال اسم التصنيف' });
  const slug = uniqueSlug('categories', req.body?.slug || name_en || name_ar);
  const info = db
    .prepare('INSERT INTO categories (name_ar, name_en, slug, description, sort_order) VALUES (?, ?, ?, ?, ?)')
    .run(name_ar, name_en, slug, description, sort_order);
  res.status(201).json({ category: db.prepare('SELECT * FROM categories WHERE id = ?').get(info.lastInsertRowid) });
});

router.put('/categories/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'التصنيف غير موجود' });
  const name_ar = String(req.body?.name_ar ?? existing.name_ar).trim();
  const name_en = String(req.body?.name_en ?? existing.name_en).trim();
  const description = String(req.body?.description ?? existing.description).trim();
  const sort_order = Number(req.body?.sort_order ?? existing.sort_order);
  db.prepare('UPDATE categories SET name_ar = ?, name_en = ?, description = ?, sort_order = ? WHERE id = ?').run(
    name_ar,
    name_en,
    description,
    sort_order,
    id
  );
  res.json({ category: db.prepare('SELECT * FROM categories WHERE id = ?').get(id) });
});

router.delete('/categories/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ---------- PRODUCTS ----------
router.get('/products', (req, res) => {
  const rows = db.prepare('SELECT * FROM products ORDER BY sort_order ASC, id DESC').all();
  res.json({ products: rows.map(hydrateProduct) });
});

router.get('/products/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'المنتج غير موجود' });
  res.json({ product: hydrateProduct(row) });
});

function parseSpecsInput(rawSpecs) {
  if (!rawSpecs) return '{}';
  if (typeof rawSpecs === 'object' && !Array.isArray(rawSpecs)) {
    return JSON.stringify(rawSpecs);
  }
  if (typeof rawSpecs === 'string') {
    const trimmed = rawSpecs.trim();
    if (!trimmed) return '{}';
    if (trimmed.startsWith('{')) {
      try {
        return JSON.stringify(JSON.parse(trimmed));
      } catch {
        return '{}';
      }
    }
    const obj = {};
    for (const line of trimmed.split('\n')) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (k && v) obj[k] = v;
      }
    }
    return JSON.stringify(obj);
  }
  return '{}';
}

router.post('/products', (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  if (!name) return res.status(400).json({ error: 'يرجى إدخال اسم المنتج' });

  const slug = uniqueSlug('products', b.slug || name);
  const category_id = b.category_id ? Number(b.category_id) : null;
  const price = b.price !== '' && b.price !== null && b.price !== undefined ? Number(b.price) : null;
  const validPrice = Number.isFinite(price) && price >= 0 ? price : null;
  const price_unit = String(b.price_unit || 'ج.م / م²').trim();
  const hide_price = b.hide_price ? 1 : 0;
  const specs_json = parseSpecsInput(b.specs);
  const color = String(b.color || '').trim();
  const origin = String(b.origin || '').trim();
  const sizes = String(b.sizes || '').trim();
  const uses = String(b.uses || '').trim();
  const description = String(b.description || '').trim();
  const availability = String(b.availability || 'متوفر').trim();
  const featured = b.featured ? 1 : 0;
  const active = b.active === false || b.active === 0 || b.active === '0' ? 0 : 1;
  const sort_order = Number(b.sort_order || 0);

  const info = db
    .prepare(`
      INSERT INTO products (
        name, slug, category_id, price, price_unit, hide_price,
        specs_json, color, origin, sizes, uses, description,
        availability, featured, active, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      name,
      slug,
      category_id,
      validPrice,
      price_unit,
      hide_price,
      specs_json,
      color,
      origin,
      sizes,
      uses,
      description,
      availability,
      featured,
      active,
      sort_order
    );

  const product = hydrateProduct(db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid));
  res.status(201).json({ product });
});

router.put('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'المنتج غير موجود' });

  const b = req.body || {};
  const name = b.name !== undefined ? String(b.name).trim() : existing.name;
  if (!name) return res.status(400).json({ error: 'يرجى إدخال اسم المنتج' });

  const slug = b.slug ? uniqueSlug('products', b.slug, id) : existing.slug;
  const category_id = b.category_id !== undefined ? (b.category_id ? Number(b.category_id) : null) : existing.category_id;

  let price = existing.price;
  if (b.price !== undefined) {
    if (b.price === '' || b.price === null) price = null;
    else {
      const parsed = Number(b.price);
      price = Number.isFinite(parsed) && parsed >= 0 ? parsed : existing.price;
    }
  }

  const price_unit = b.price_unit !== undefined ? String(b.price_unit).trim() : existing.price_unit;
  const hide_price = b.hide_price !== undefined ? (b.hide_price ? 1 : 0) : existing.hide_price;
  const specs_json = b.specs !== undefined ? parseSpecsInput(b.specs) : existing.specs_json;
  const color = b.color !== undefined ? String(b.color).trim() : existing.color;
  const origin = b.origin !== undefined ? String(b.origin).trim() : existing.origin;
  const sizes = b.sizes !== undefined ? String(b.sizes).trim() : existing.sizes;
  const uses = b.uses !== undefined ? String(b.uses).trim() : existing.uses;
  const description = b.description !== undefined ? String(b.description).trim() : existing.description;
  const availability = b.availability !== undefined ? String(b.availability).trim() : existing.availability;
  const featured = b.featured !== undefined ? (b.featured ? 1 : 0) : existing.featured;
  const active = b.active !== undefined ? (b.active ? 1 : 0) : existing.active;
  const sort_order = b.sort_order !== undefined ? Number(b.sort_order || 0) : existing.sort_order;

  db.prepare(`
    UPDATE products SET
      name = ?, slug = ?, category_id = ?, price = ?, price_unit = ?, hide_price = ?,
      specs_json = ?, color = ?, origin = ?, sizes = ?, uses = ?, description = ?,
      availability = ?, featured = ?, active = ?, sort_order = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name,
    slug,
    category_id,
    price,
    price_unit,
    hide_price,
    specs_json,
    color,
    origin,
    sizes,
    uses,
    description,
    availability,
    featured,
    active,
    sort_order,
    id
  );

  const product = hydrateProduct(db.prepare('SELECT * FROM products WHERE id = ?').get(id));
  res.json({ product });
});

router.delete('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const imgs = db.prepare('SELECT filename FROM product_images WHERE product_id = ?').all(id);
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  for (const img of imgs) {
    deleteUploadedFileIfUnused(img.filename, db);
  }
  res.json({ ok: true });
});

// Upload multiple images for a product
router.post('/products/:id/images', upload.array('images', 15), (req, res) => {
  const productId = Number(req.params.id);
  const product = db.prepare('SELECT id, name FROM products WHERE id = ?').get(productId);
  if (!product) return res.status(404).json({ error: 'المنتج غير موجود' });

  const files = req.files || [];
  if (files.length === 0) return res.status(400).json({ error: 'لم يتم اختيار أي صور' });

  const existingCount = db.prepare('SELECT COUNT(*) AS c FROM product_images WHERE product_id = ?').get(productId).c;
  const insertImg = db.prepare(
    'INSERT INTO product_images (product_id, url, filename, alt_text, is_primary, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
  );

  const created = [];
  files.forEach((f, idx) => {
    const filename = path.basename(f.filename);
    const url = `/uploads/${filename}`;
    const isPrimary = existingCount === 0 && idx === 0 ? 1 : 0;
    const info = insertImg.run(productId, url, filename, product.name, isPrimary, existingCount + idx);
    created.push({ id: Number(info.lastInsertRowid), url, filename, alt_text: product.name, is_primary: isPrimary });
  });

  res.status(201).json({ images: created });
});

router.put('/products/:productId/images/:imageId/primary', (req, res) => {
  const productId = Number(req.params.productId);
  const imageId = Number(req.params.imageId);
  db.prepare('UPDATE product_images SET is_primary = 0 WHERE product_id = ?').run(productId);
  db.prepare('UPDATE product_images SET is_primary = 1 WHERE id = ? AND product_id = ?').run(imageId, productId);
  res.json({ ok: true });
});

router.delete('/products/:productId/images/:imageId', (req, res) => {
  const productId = Number(req.params.productId);
  const imageId = Number(req.params.imageId);
  const img = db.prepare('SELECT * FROM product_images WHERE id = ? AND product_id = ?').get(imageId, productId);
  if (!img) return res.status(404).json({ error: 'الصورة غير موجودة' });
  db.prepare('DELETE FROM product_images WHERE id = ?').run(imageId);
  if (img.is_primary) {
    const next = db.prepare('SELECT id FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC LIMIT 1').get(productId);
    if (next) db.prepare('UPDATE product_images SET is_primary = 1 WHERE id = ?').run(next.id);
  }
  deleteUploadedFileIfUnused(img.filename, db);
  res.json({ ok: true });
});

// Replace a product image
router.post('/products/:productId/images/:imageId/replace', upload.single('image'), (req, res) => {
  const productId = Number(req.params.productId);
  const imageId = Number(req.params.imageId);
  const img = db.prepare('SELECT * FROM product_images WHERE id = ? AND product_id = ?').get(imageId, productId);
  if (!img) return res.status(404).json({ error: 'الصورة غير موجودة' });
  if (!req.file) return res.status(400).json({ error: 'يرجى اختيار الصورة البديلة' });

  const oldFilename = img.filename;
  const newFilename = path.basename(req.file.filename);
  const newUrl = `/uploads/${newFilename}`;
  db.prepare('UPDATE product_images SET url = ?, filename = ? WHERE id = ?').run(newUrl, newFilename, imageId);
  deleteUploadedFileIfUnused(oldFilename, db);
  res.json({ ok: true, image: { id: imageId, url: newUrl, filename: newFilename } });
});

// Bulk price update
router.put('/prices/bulk', (req, res) => {
  const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
  if (updates.length === 0) return res.status(400).json({ error: 'لا توجد تعديلات' });

  const stmt = db.prepare(`
    UPDATE products
    SET price = ?, price_unit = ?, hide_price = ?, updated_at = datetime('now')
    WHERE id = ?
  `);

  for (const item of updates) {
    const id = Number(item.id);
    if (!id) continue;
    const price = item.price !== '' && item.price !== null && item.price !== undefined ? Number(item.price) : null;
    const validPrice = Number.isFinite(price) && price >= 0 ? price : null;
    const unit = String(item.price_unit || 'ج.م / م²').trim();
    const hide = item.hide_price ? 1 : 0;
    stmt.run(validPrice, unit, hide, id);
  }
  res.json({ ok: true, updated: updates.length });
});

// ---------- ALBUMS & GALLERY ----------
router.get('/albums', (req, res) => {
  const albums = db
    .prepare(`
      SELECT a.*, (SELECT COUNT(*) FROM gallery_images g WHERE g.album_id = a.id) AS image_count
      FROM albums a
      ORDER BY a.sort_order ASC, a.id ASC
    `)
    .all();
  res.json({ albums });
});

router.post('/albums', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const description = String(req.body?.description || '').trim();
  const sort_order = Number(req.body?.sort_order || 0);
  if (!name) return res.status(400).json({ error: 'يرجى إدخال اسم الألبوم' });
  const slug = uniqueSlug('albums', req.body?.slug || name);
  const info = db
    .prepare('INSERT INTO albums (name, slug, description, sort_order) VALUES (?, ?, ?, ?)')
    .run(name, slug, description, sort_order);
  res.status(201).json({ album: db.prepare('SELECT * FROM albums WHERE id = ?').get(info.lastInsertRowid) });
});

router.put('/albums/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM albums WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'الألبوم غير موجود' });
  const name = String(req.body?.name ?? existing.name).trim();
  const description = String(req.body?.description ?? existing.description).trim();
  const sort_order = Number(req.body?.sort_order ?? existing.sort_order);
  db.prepare('UPDATE albums SET name = ?, description = ?, sort_order = ? WHERE id = ?').run(name, description, sort_order, id);
  res.json({ album: db.prepare('SELECT * FROM albums WHERE id = ?').get(id) });
});

router.delete('/albums/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM albums WHERE id = ?').run(id);
  res.json({ ok: true });
});

router.get('/gallery', (req, res) => {
  const images = db
    .prepare(`
      SELECT g.*, a.name AS album_name
      FROM gallery_images g
      LEFT JOIN albums a ON a.id = g.album_id
      ORDER BY g.sort_order ASC, g.id DESC
    `)
    .all();
  res.json({ images });
});

router.post('/gallery', upload.array('images', 20), (req, res) => {
  const files = req.files || [];
  if (files.length === 0) return res.status(400).json({ error: 'لم يتم اختيار أي صور' });

  const album_id = req.body?.album_id ? Number(req.body.album_id) : null;
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();

  const insert = db.prepare(
    'INSERT INTO gallery_images (album_id, url, filename, title, description, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const created = [];
  files.forEach((f, idx) => {
    const filename = path.basename(f.filename);
    const url = `/uploads/${filename}`;
    const info = insert.run(album_id, url, filename, title || path.parse(f.originalname).name, description, idx);
    created.push({ id: Number(info.lastInsertRowid), url, filename, album_id, title });
  });
  res.status(201).json({ images: created });
});

router.put('/gallery/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM gallery_images WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'الصورة غير موجودة' });

  const album_id = req.body?.album_id !== undefined ? (req.body.album_id ? Number(req.body.album_id) : null) : existing.album_id;
  const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
  const description = req.body?.description !== undefined ? String(req.body.description).trim() : existing.description;
  const sort_order = req.body?.sort_order !== undefined ? Number(req.body.sort_order || 0) : existing.sort_order;
  db.prepare('UPDATE gallery_images SET album_id = ?, title = ?, description = ?, sort_order = ? WHERE id = ?').run(
    album_id,
    title,
    description,
    sort_order,
    id
  );
  res.json({ image: db.prepare('SELECT * FROM gallery_images WHERE id = ?').get(id) });
});

router.post('/gallery/:id/replace', upload.single('image'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM gallery_images WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'الصورة غير موجودة' });
  if (!req.file) return res.status(400).json({ error: 'يرجى اختيار الصورة البديلة' });

  const oldFilename = existing.filename;
  const newFilename = path.basename(req.file.filename);
  const newUrl = `/uploads/${newFilename}`;
  db.prepare('UPDATE gallery_images SET url = ?, filename = ? WHERE id = ?').run(newUrl, newFilename, id);
  deleteUploadedFileIfUnused(oldFilename, db);
  res.json({ ok: true, image: { ...existing, url: newUrl, filename: newFilename } });
});

router.delete('/gallery/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM gallery_images WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'الصورة غير موجودة' });
  db.prepare('DELETE FROM gallery_images WHERE id = ?').run(id);
  deleteUploadedFileIfUnused(existing.filename, db);
  res.json({ ok: true });
});

// Generic single image upload (e.g. hero banner, custom section image, logo)
router.post('/upload', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'لم يتم رفع أي ملف' });
  const filename = path.basename(req.file.filename);
  res.status(201).json({ url: `/uploads/${filename}`, filename });
});

// ---------- SITE SETTINGS ----------
router.get('/settings', (req, res) => {
  res.json({ settings: getAllSettings() });
});

router.put('/settings', (req, res) => {
  const body = req.body || {};
  const allowedKeys = [
    'factory_name_ar',
    'factory_name_en',
    'tagline',
    'hero_subtitle',
    'hero_image',
    'about_short',
    'about_full',
    'about_vision',
    'about_quality',
    'address',
    'phone_1',
    'phone_2',
    'whatsapp_1',
    'whatsapp_2',
    'maps_url',
    'maps_embed_query',
    'working_hours',
    'seo_description',
    'footer_note',
    'show_prices_globally',
    'logo_url',
  ];
  for (const key of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      setSetting(key, String(body[key] ?? '').trim());
    }
  }
  res.json({ ok: true, settings: getAllSettings() });
});

// ---------- CUSTOM SECTIONS ----------
router.get('/sections', (req, res) => {
  const sections = db.prepare('SELECT * FROM custom_sections ORDER BY sort_order ASC, id ASC').all();
  res.json({ sections });
});

router.post('/sections', (req, res) => {
  const b = req.body || {};
  const title = String(b.title || '').trim();
  if (!title) return res.status(400).json({ error: 'يرجى إدخال عنوان القسم' });
  const info = db
    .prepare(`
      INSERT INTO custom_sections (page, title, subtitle, content, image_url, cta_text, cta_link, active, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      String(b.page || 'home'),
      title,
      String(b.subtitle || '').trim(),
      String(b.content || '').trim(),
      String(b.image_url || '').trim(),
      String(b.cta_text || '').trim(),
      String(b.cta_link || '').trim(),
      b.active === false || b.active === 0 ? 0 : 1,
      Number(b.sort_order || 0)
    );
  res.status(201).json({ section: db.prepare('SELECT * FROM custom_sections WHERE id = ?').get(info.lastInsertRowid) });
});

router.put('/sections/:id', (req, res) => {
  const id = Number(req.params.id);
  const ex = db.prepare('SELECT * FROM custom_sections WHERE id = ?').get(id);
  if (!ex) return res.status(404).json({ error: 'القسم غير موجود' });
  const b = req.body || {};
  db.prepare(`
    UPDATE custom_sections SET
      page = ?, title = ?, subtitle = ?, content = ?, image_url = ?,
      cta_text = ?, cta_link = ?, active = ?, sort_order = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    String(b.page ?? ex.page),
    String(b.title ?? ex.title).trim(),
    String(b.subtitle ?? ex.subtitle).trim(),
    String(b.content ?? ex.content).trim(),
    String(b.image_url ?? ex.image_url).trim(),
    String(b.cta_text ?? ex.cta_text).trim(),
    String(b.cta_link ?? ex.cta_link).trim(),
    b.active !== undefined ? (b.active ? 1 : 0) : ex.active,
    Number(b.sort_order ?? ex.sort_order),
    id
  );
  res.json({ section: db.prepare('SELECT * FROM custom_sections WHERE id = ?').get(id) });
});

router.delete('/sections/:id', (req, res) => {
  db.prepare('DELETE FROM custom_sections WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ---------- INQUIRIES ----------
router.get('/inquiries', (req, res) => {
  const status = req.query.status;
  const rows =
    status && status !== 'all'
      ? db.prepare('SELECT * FROM inquiries WHERE status = ? ORDER BY id DESC').all(String(status))
      : db.prepare('SELECT * FROM inquiries ORDER BY id DESC').all();
  res.json({ inquiries: rows });
});

router.put('/inquiries/:id', (req, res) => {
  const id = Number(req.params.id);
  const ex = db.prepare('SELECT * FROM inquiries WHERE id = ?').get(id);
  if (!ex) return res.status(404).json({ error: 'الاستفسار غير موجود' });
  const status = String(req.body?.status ?? ex.status);
  const admin_notes = String(req.body?.admin_notes ?? ex.admin_notes);
  db.prepare("UPDATE inquiries SET status = ?, admin_notes = ?, updated_at = datetime('now') WHERE id = ?").run(
    status,
    admin_notes,
    id
  );
  res.json({ inquiry: db.prepare('SELECT * FROM inquiries WHERE id = ?').get(id) });
});

router.delete('/inquiries/:id', (req, res) => {
  db.prepare('DELETE FROM inquiries WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

module.exports = router;
