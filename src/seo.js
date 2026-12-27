const fs = require('node:fs');
const path = require('node:path');
const { db, getAllSettings, hydrateProduct } = require('./db');

const VIEWS_DIR = path.join(__dirname, '..', 'public');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSiteUrl(req) {
  if (process.env.SITE_URL && !process.env.SITE_URL.includes('localhost')) {
    return process.env.SITE_URL.replace(/\/$/, '');
  }
  const host = req.get('host') || 'localhost:3000';
  const proto = req.headers['x-forwarded-proto']?.split(',')[0]?.trim() || req.protocol || 'http';
  return `${proto}://${host}`;
}

function renderView(viewName, req, meta = {}) {
  const filePath = path.join(VIEWS_DIR, viewName);
  let html = fs.readFileSync(filePath, 'utf8');
  const settings = getAllSettings();
  const baseUrl = getSiteUrl(req);
  const siteName = settings.factory_name_ar || 'مصنع برديس للرخام والجرانيت';
  const title = meta.title || `${siteName} | Bardis Marble & Granite`;
  const description =
    meta.description ||
    settings.seo_description ||
    'مصنع برديس للرخام والجرانيت في سوهاج الجديدة – منطقة المصانع. أجود أنواع الرخام والجرانيت المصري والمستورد، ألواح، درجات وسلالم، أحواض وديكورات وتفصيل حسب الطلب.';
  const image = meta.image
    ? meta.image.startsWith('http')
      ? meta.image
      : `${baseUrl}${meta.image}`
    : `${baseUrl}${settings.hero_image || '/uploads/hero-marble.jpg'}`;
  const canonicalUrl = `${baseUrl}${req.originalUrl.split('?')[0]}`;

  const jsonLd = meta.jsonLd || {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: siteName,
    alternateName: settings.factory_name_en || 'Bardis Marble & Granite Factory',
    description,
    url: baseUrl,
    image,
    telephone: `+2${(settings.phone_1 || '01223393404').replace(/^0/, '')}`,
    address: {
      '@type': 'PostalAddress',
      streetAddress: settings.address || 'سوهاج الجديدة – منطقة المصانع',
      addressLocality: 'سوهاج الجديدة',
      addressRegion: 'سوهاج',
      addressCountry: 'EG',
    },
    hasMap: settings.maps_url || 'https://maps.app.goo.gl/CZ5QnAP86nNfT9m17?g_st=ac',
  };

  html = html
    .replaceAll('{{SEO_TITLE}}', escapeHtml(title))
    .replaceAll('{{SEO_DESCRIPTION}}', escapeHtml(description))
    .replaceAll('{{SEO_IMAGE}}', escapeHtml(image))
    .replaceAll('{{SEO_URL}}', escapeHtml(canonicalUrl))
    .replaceAll('{{SITE_NAME}}', escapeHtml(siteName))
    .replaceAll('{{JSON_LD}}', JSON.stringify(jsonLd));

  return html;
}

function buildProductMeta(slug, req) {
  const row = db
    .prepare('SELECT * FROM products WHERE (slug = ? OR id = ?) AND active = 1')
    .get(slug, Number(slug) || -1);
  if (!row) return null;
  const p = hydrateProduct(row);
  const settings = getAllSettings();
  const baseUrl = getSiteUrl(req);
  const siteName = settings.factory_name_ar || 'مصنع برديس للرخام والجرانيت';
  const desc = p.description
    ? p.description.slice(0, 160)
    : `${p.name} - ${p.category_name} من ${siteName}. ${p.origin ? `المنشأ: ${p.origin}.` : ''}`;
  return {
    title: `${p.name} | ${siteName}`,
    description: desc,
    image: p.primary_image,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.name,
      description: desc,
      image: p.images.map((img) => `${baseUrl}${img.url}`),
      category: p.category_name,
      brand: { '@type': 'Brand', name: siteName },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'EGP',
        price: !p.hide_price && p.raw_price ? p.raw_price : undefined,
        availability:
          p.availability === 'متوفر'
            ? 'https://schema.org/InStock'
            : p.availability === 'متوفر بالطلب'
            ? 'https://schema.org/PreOrder'
            : 'https://schema.org/OutOfStock',
        url: `${baseUrl}/product/${encodeURIComponent(p.slug)}`,
      },
    },
  };
}

function buildSitemapXml(req) {
  const baseUrl = getSiteUrl(req);
  const staticPaths = ['/', '/products', '/gallery', '/about', '/contact'];
  const products = db.prepare('SELECT slug, updated_at FROM products WHERE active = 1 ORDER BY updated_at DESC').all();
  const urls = [];
  for (const sp of staticPaths) {
    urls.push(`<url><loc>${escapeHtml(baseUrl + sp)}</loc><changefreq>weekly</changefreq><priority>${sp === '/' ? '1.0' : '0.8'}</priority></url>`);
  }
  for (const p of products) {
    const lastmod = p.updated_at ? p.updated_at.slice(0, 10) : '';
    urls.push(`<url><loc>${escapeHtml(`${baseUrl}/product/${encodeURIComponent(p.slug)}`)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}<changefreq>weekly</changefreq><priority>0.7</priority></url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;
}

module.exports = { renderView, buildProductMeta, buildSitemapXml, escapeHtml };
