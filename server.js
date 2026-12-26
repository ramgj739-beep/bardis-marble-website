require('dotenv').config();
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const { UPLOADS_DIR } = require('./src/db');
const { runSeed } = require('./src/seed');
const { renderView, buildProductMeta, buildSitemapXml } = require('./src/seo');
const publicRoutes = require('./src/routes/public');
const adminRoutes = require('./src/routes/admin');

// Ensure database is initialized and seeded idempotently on startup
runSeed();

const app = express();
const PORT = Number(process.env.PORT || 3000);

if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

const isProd = process.env.NODE_ENV === 'production';

// Security headers with CSP tuned for Google Fonts, Google Maps iframe, and inline JSON-LD
app.use(
  helmet({
    hsts: isProd,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        frameSrc: ["'self'", 'https://maps.google.com', 'https://www.google.com'],
        connectSrc: ["'self'"],
        upgradeInsecureRequests: isProd ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use(compression());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Static assets & permanent uploads
app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    maxAge: '7d',
    etag: true,
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  })
);
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1d' }));

// REST API routes
app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);

// Health check endpoint (used by Render/Railway/Docker)
app.get('/api/health', (req, res) => {
  res.json({ ok: true, status: 'healthy', timestamp: new Date().toISOString() });
});

// SEO endpoints
app.get('/sitemap.xml', (req, res) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.send(buildSitemapXml(req));
});

app.get('/robots.txt', (req, res) => {
  const host = req.get('host') || `localhost:${PORT}`;
  const proto = req.headers['x-forwarded-proto']?.split(',')[0]?.trim() || req.protocol || 'http';
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/admin/\nSitemap: ${proto}://${host}/sitemap.xml\n`);
});

// Public HTML routes with server-injected SEO metadata
app.get('/', (req, res) => {
  res.send(renderView('index.html', req));
});

app.get('/products', (req, res) => {
  res.send(
    renderView('products.html', req, {
      title: 'المنتجات | مصنع برديس للرخام والجرانيت',
      description: 'تصفح جميع أنواع الرخام والجرانيت المصري والمستورد، ألواح، درجات وسلالم، أحواض وديكورات وتفصيل حسب الطلب من مصنع برديس في سوهاج الجديدة.',
    })
  );
});

app.get('/product/:slug', (req, res) => {
  const meta = buildProductMeta(req.params.slug, req);
  if (!meta) {
    res.status(404);
    return res.send(renderView('product.html', req, { title: 'المنتج غير موجود | مصنع برديس للرخام والجرانيت' }));
  }
  res.send(renderView('product.html', req, meta));
});

app.get('/gallery', (req, res) => {
  res.send(
    renderView('gallery.html', req, {
      title: 'معرض الصور والأعمال | مصنع برديس للرخام والجرانيت',
      description: 'شاهد صور ألواح الرخام والجرانيت، المنتجات النهائية، وأعمال التركيب والتشطيبات من مصنع برديس للرخام والجرانيت.',
    })
  );
});

app.get('/about', (req, res) => {
  res.send(
    renderView('about.html', req, {
      title: 'من نحن | مصنع برديس للرخام والجرانيت',
      description: 'تعرّف على قصة وخبرة ومعايير الجودة والتصنيع في مصنع برديس للرخام والجرانيت بسوهاج الجديدة.',
    })
  );
});

app.get('/contact', (req, res) => {
  res.send(
    renderView('contact.html', req, {
      title: 'تواصل معنا | مصنع برديس للرخام والجرانيت',
      description: 'تواصل مع مصنع برديس للرخام والجرانيت في سوهاج الجديدة – منطقة المصانع عبر الهاتف أو الواتساب أو نموذج الاستفسار وخريطة الموقع.',
    })
  );
});

// Admin Dashboard route (never indexed by Google)
app.get('/admin', (req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'no-store');
  res.send(
    renderView('admin.html', req, {
      title: 'لوحة التحكم الإدارية | مصنع برديس',
      description: 'لوحة الإدارة الخاصة بمصنع برديس للرخام والجرانيت.',
    })
  );
});

// Upload & general error handling
app.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'حجم الصورة يتجاوز الحد الأقصى المسموح (12 ميجابايت)' });
  }
  if (err && err.message) {
    if (req.path.startsWith('/api/')) {
      return res.status(400).json({ error: err.message });
    }
  }
  console.error(err);
  if (req.path.startsWith('/api/')) {
    return res.status(500).json({ error: 'حدث خطأ في الخادم' });
  }
  res.status(500).send('حدث خطأ داخلي في الخادم');
});

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'المسار غير موجود' });
  }
  res.status(404).send(renderView('index.html', req));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🏛️  Bardis Marble & Granite server running at http://localhost:${PORT}`);
  console.log(`🔐  Admin dashboard: http://localhost:${PORT}/admin`);
});
