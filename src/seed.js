require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { db, UPLOADS_DIR, setSetting, uniqueSlug } = require('./db');
const { hashPassword } = require('./auth');

const SEED_ASSETS_DIR = path.join(__dirname, '..', 'public', 'assets', 'seed-defaults');

function ensureDefaultImagesCopied() {
  if (!fs.existsSync(SEED_ASSETS_DIR)) return;
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  for (const file of fs.readdirSync(SEED_ASSETS_DIR)) {
    const src = path.join(SEED_ASSETS_DIR, file);
    const dst = path.join(UPLOADS_DIR, file);
    if (fs.statSync(src).isFile() && !fs.existsSync(dst)) {
      fs.copyFileSync(src, dst);
    }
  }
}

function seedAdmin() {
  const existingCount = db.prepare('SELECT COUNT(*) AS c FROM admins').get().c;
  

  const username = (process.env.ADMIN_USERNAME || '').trim();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!username || !password) {
    console.warn('⚠️  لم يتم تعيين ADMIN_USERNAME أو ADMIN_PASSWORD في ملف .env. يرجى إعدادهما لإنشاء حساب المدير الأولي.');
    return false;
  }

  const hash = hashPassword(password);
  if (existingCount > 0) { db.prepare('UPDATE admins SET username=?, password_hash=?').run(username, hash); return true; }
  db.prepare(
    'INSERT INTO admins (username, password_hash, display_name, role) VALUES (?, ?, ?, ?)'
  ).run(username, hash, 'إدارة مصنع برديس', 'admin');
  console.log(`✅ تم إنشاء حساب المدير الأولي (${username}) بتشفير آمن scrypt.`);
  return true;
}

function seedSettings() {
  const defaults = {
    factory_name_ar: 'مصنع برديس للرخام والجرانيت',
    factory_name_en: 'Bardis Marble & Granite Factory',
    tagline: 'الفخامة تبدأ من هنا.. جودة تليق باختيارك',
    hero_subtitle: 'نصنع الفخامة من قلب الحجر الطبيعي — أجود أنواع الرخام والجرانيت المصري والمستورد بأحدث خطوط القطع والتلميع في سوهاج الجديدة.',
    hero_image: '/uploads/hero-marble.jpg',
    about_short: 'يُعد مصنع برديس للرخام والجرانيت في المنطقة الصناعية بسوهاج الجديدة صرحًا متخصصًا في قص وتلميع وتوريد أجود أنواع الرخام والجرانيت المصري والمستورد للقصور، الفيلات، المشروعات التجارية والسكنية، بدقة تنفيذ وجودة تدوم لعقود.',
    about_full: 'انطلق مصنع برديس للرخام والجرانيت برؤية واضحة تجمع بين عراقة الحجر الطبيعي ودقة التصنيع الحديث. نعمل داخل مقرنا في المنطقة الصناعية بسوهاج الجديدة على توريد وتشغيل أرقى خامات الرخام والجرانيت المصرية والعالمية، بدءًا من اختيار الكتل الصخرية الفاخرة وحتى مراحل القص والتلميع والتشطيب النهائي والتفصيل حسب الطلب.',
    about_vision: 'أن نكون الخيار الأول للعملاء والمهندسين وشركات المقاولات في صعيد مصر وجميع المحافظات لكل ما يخص الرخام والجرانيت الفاخر.',
    about_quality: 'نفحص كل لوح قبل التوريد لضمان خلوّه من العيوب وتطابق العروق والسمك ولمعة السطح وفق أعلى معايير التشطيب المعماري.',
    address: 'سوهاج الجديدة – منطقة المصانع',
    phone_1: '01223393404',
    phone_2: '01128115830',
    whatsapp_1: '201223393404',
    whatsapp_2: '201128115830',
    maps_url: 'https://maps.app.goo.gl/CZ5QnAP86nNfT9m17?g_st=ac',
    maps_embed_query: 'New Sohag Industrial Zone, Sohag, Egypt',
    working_hours: 'السبت – الخميس: 9:00 صباحًا – 6:00 مساءً',
    seo_description: 'مصنع برديس للرخام والجرانيت في سوهاج الجديدة – منطقة المصانع. أجود أنواع الرخام والجرانيت المصري والمستورد، ألواح، درجات وسلالم، أحواض وديكورات وتفصيل حسب الطلب.',
    footer_note: 'جميع الحقوق محفوظة لمصنع برديس للرخام والجرانيت.',
    show_prices_globally: '1',
    logo_url: '/assets/logo.svg',
  };

  const count = db.prepare('SELECT COUNT(*) AS c FROM site_settings').get().c;
  if (count === 0) {
    for (const [k, v] of Object.entries(defaults)) {
      setSetting(k, v);
    }
  } else {
    for (const [k, v] of Object.entries(defaults)) {
      const exists = db.prepare('SELECT key FROM site_settings WHERE key = ?').get(k);
      if (!exists) setSetting(k, v);
    }
  }
}

function seedCategories() {
  const categories = [
    { name_ar: 'رخام مصري', name_en: 'Egyptian Marble', slug: 'egyptian-marble', description: 'أجود خامات الرخام المستخرج من المحاجر المصرية الأصيلة.', sort_order: 1 },
    { name_ar: 'رخام مستورد', name_en: 'Imported Marble', slug: 'imported-marble', description: 'تشكيلة مختارة من الرخام الإيطالي والإسباني والتركي الفاخر.', sort_order: 2 },
    { name_ar: 'جرانيت مصري', name_en: 'Egyptian Granite', slug: 'egyptian-granite', description: 'جرانيت أسوان والغردقة عالي الصلابة والمتانة.', sort_order: 3 },
    { name_ar: 'جرانيت مستورد', name_en: 'Imported Granite', slug: 'imported-granite', description: 'جرانيت عالمي بألوان نادرة ومقاومة فائقة للخدش والحرارة.', sort_order: 4 },
    { name_ar: 'ألواح رخام', name_en: 'Marble Slabs', slug: 'marble-slabs', description: 'ألواح (طاولات) رخام ملمعة وجاهزة للقص والمشروعات الكبرى.', sort_order: 5 },
    { name_ar: 'درجات وسلالم', name_en: 'Stairs & Steps', slug: 'stairs-steps', description: 'تنفيذ درجات وقوائم السلالم الداخلية والخارجية بدقة عالية.', sort_order: 6 },
    { name_ar: 'أحواض وديكورات', name_en: 'Basins & Decor', slug: 'basins-decor', description: 'أحواض رخامية منحوتة وديكورات جدارية وتجاليد فخمة.', sort_order: 7 },
    { name_ar: 'تفصيل حسب الطلب', name_en: 'Custom Fabrication', slug: 'custom-cut', description: 'قص وتشطيب وتوريد جميع المقاسات والتصاميم الخاصة بمشروعك.', sort_order: 8 },
  ];

  const insert = db.prepare(`
    INSERT OR IGNORE INTO categories (name_ar, name_en, slug, description, sort_order)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const c of categories) {
    insert.run(c.name_ar, c.name_en, c.slug, c.description, c.sort_order);
  }
}

function getCategoryId(slug) {
  const row = db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug);
  return row ? row.id : null;
}

function seedProducts() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
  if (count > 0) return;

  // Starter real-stone catalog entries. Prices default to "السعر عند الاستفسار" until owner sets exact live prices in /admin.
  const starterProducts = [
    {
      name: 'رخام جلالة إكسترا',
      slug: 'galala-extra-marble',
      category_slug: 'egyptian-marble',
      price: null,
      hide_price: 1,
      price_unit: 'ج.م / م²',
      color: 'بيج كريمي دافئ',
      origin: 'مصر – جبل الجلالة',
      sizes: 'ألواح كبيرة، ترابيع 60×60 و 60×30، سمك 2 أو 3 سم، ومقاسات حسب الطلب',
      uses: 'الأرضيات الداخلية، الحوائط، مداخل العمارات والفيلات، السلالم',
      description: 'رخام مصري طبيعي فاخر بلونه البيج الكريمي المتجانس وعروقه الذهبية الرقيقة. يمنح المساحات إشراقًا واتساعًا، ويتمتع بقدرة ممتازة على التلميع والصلابة، ما يجعله الاختيار الأكثر طلبًا في الفيلات والمشروعات الراقية في مصر.',
      availability: 'متوفر',
      featured: 1,
      sort_order: 1,
      specs: {
        'التشطيب': 'لامع (Polished) / مطفي / هوند',
        'السمك المتاح': '2 سم – 3 سم – 4 سم للدرج',
        'امتصاص المياه': 'منخفض',
        'مقاومة الاحتكاك': 'عالية ومناسبة للاستخدام اليومي',
      },
      images: [
        { url: '/uploads/marble-galala.jpg', filename: 'marble-galala.jpg', alt_text: 'لوح رخام جلالة إكسترا ملمع' },
        { url: '/uploads/galala-detail.jpg', filename: 'galala-detail.jpg', alt_text: 'تفاصيل عروق رخام جلالة إكسترا' },
      ],
    },
    {
      name: 'رخام كالاكاتا جولد',
      slug: 'calacatta-gold-marble',
      category_slug: 'imported-marble',
      price: null,
      hide_price: 1,
      price_unit: 'ج.م / م²',
      color: 'أبيض ناصع بعروق رمادية وذهبية',
      origin: 'إيطاليا (مستورد)',
      sizes: 'طاولات ألواح كبيرة (Bookmatch)، قص وتفصيل حسب التصميم',
      uses: 'خلفيات التلفزيون، جزر المطابخ، المداخل الفاخرة، الحمامات الماستر',
      description: 'أيقونة الفخامة الأوروبية؛ رخام كالاكاتا جولد يتميز بأرضيته البيضاء النقية التي تتخللها عروق درامية رمادية وذهبية دافئة. مثالي للتطبيق بنظام البوك ماتش (المرايا المتقابلة) في الواجهات الداخلية والقصور.',
      availability: 'متوفر بالطلب',
      featured: 1,
      sort_order: 2,
      specs: {
        'التشطيب': 'لامع فاخر (High Gloss)',
        'السمك المتاح': '2 سم – 3 سم',
        'التركيب': 'يدعم نظام Bookmatch المتقابل',
        'الملاءمة': 'ديكورات داخلية وجدران فخمة',
      },
      images: [
        { url: '/uploads/marble-calacatta.jpg', filename: 'marble-calacatta.jpg', alt_text: 'لوح رخام كالاكاتا جولد مستورد' },
        { url: '/uploads/calacatta-bookmatch.jpg', filename: 'calacatta-bookmatch.jpg', alt_text: 'تطبيق بوك ماتش لرخام كالاكاتا جولد' },
      ],
    },
    {
      name: 'رخام صحارى نوير (أسود ذهبي)',
      slug: 'sahara-noir-black-gold',
      category_slug: 'marble-slabs',
      price: null,
      hide_price: 1,
      price_unit: 'ج.م / م²',
      color: 'أسود فحمي بعروق ذهبية وبيضاء',
      origin: 'مستورد',
      sizes: 'ألواح كبيرة ملمعة ومقاسات تفصيل خاصة',
      uses: 'تجاليد الجدران، كاونترات الاستقبال، الفيلات والمكاتب التنفيذية',
      description: 'قطعة فنية طبيعية بلون أسود فحمي عميق تتقاطع معه عروق ذهبية وبيضاء حادة تشبه اللوحات المعمارية. يمنح المداخل وصالات الاستقبال حضورًا ملوكيًا لافتًا، خصوصًا مع الإضاءة المعمارية الدافئة.',
      availability: 'متوفر',
      featured: 1,
      sort_order: 3,
      specs: {
        'التشطيب': 'لامع مرآة',
        'السمك المتاح': '2 سم – 3 سم',
        'الاستخدام المثالي': 'تجاليد حوائط ومطابخ وديكورات',
        'التنسيق': 'متوافق مع الإكسسوارات الذهبية والنحاسية',
      },
      images: [
        { url: '/uploads/marble-nero.jpg', filename: 'marble-nero.jpg', alt_text: 'لوح رخام أسود ذهبي صحارى نوير' },
        { url: '/uploads/nero-bookmatch.jpg', filename: 'nero-bookmatch.jpg', alt_text: 'تصميم بوك ماتش رخام أسود ذهبي' },
        { url: '/uploads/showroom-wall.jpg', filename: 'showroom-wall.jpg', alt_text: 'جدارية رخام أسود ذهبي منفذة' },
      ],
    },
    {
      name: 'جرانيت أسوان أحمر',
      slug: 'red-aswan-granite',
      category_slug: 'egyptian-granite',
      price: null,
      hide_price: 1,
      price_unit: 'ج.م / م²',
      color: 'أحمر وردي ببقع سوداء وكوارتز',
      origin: 'مصر – أسوان',
      sizes: 'ألواح، أرضيات، درجات سلالم، واجهات خارجية',
      uses: 'الواجهات الخارجية، المداخل، السلالم، المطابخ، الأرضيات الثقيلة',
      description: 'رمز المتانة المصرية الأصيلة منذ آلاف السنين. يتميز جرانيت أسوان الأحمر بصلابة استثنائية ومقاومة عالية جدًا للعوامل الجوية والحرارة والخدش، ما يجعله الاختيار الأول للواجهات والمداخل والمطابخ.',
      availability: 'متوفر',
      featured: 1,
      sort_order: 4,
      specs: {
        'التشطيب': 'لامع / فلام (خشن للخارجي)',
        'الصلابة': 'فائقة (حجر ناري طبيعي)',
        'مقاومة الحرارة': 'ممتازة',
        'الاستخدام': 'داخلي وخارجي',
      },
      images: [
        { url: '/uploads/granite-red-aswan.jpg', filename: 'granite-red-aswan.jpg', alt_text: 'لوح جرانيت أسوان أحمر ملمع' },
      ],
    },
    {
      name: 'جرانيت أسوان أسود',
      slug: 'black-aswan-granite',
      category_slug: 'egyptian-granite',
      price: null,
      hide_price: 1,
      price_unit: 'ج.م / م²',
      color: 'أسود داكن بنقاط رمادية دقيقة',
      origin: 'مصر – أسوان',
      sizes: 'ألواح مطابخ، درجات سلالم، ترابيع وأعمدة',
      uses: 'أسطح المطابخ (الكاونتر)، الأحواض، السلالم، الواجهات العصرية',
      description: 'جرانيت أسواني أسود فاخر بلمعة زجاجية عميقة ومقاومة فائقة للبقع والأحماض ودرجات الحرارة العالية. يمنح المطابخ والسلالم مظهرًا عصريًا أنيقًا يدوم لعشرات السنين دون تغيير.',
      availability: 'متوفر',
      featured: 1,
      sort_order: 5,
      specs: {
        'التشطيب': 'لامع / مطفي / جلد (Leather)',
        'السمك المتاح': '2 سم – 3 سم – 4 سم',
        'مقاومة البقع': 'عالية جدًا',
        'التطبيق': 'مطابخ وسلالم وواجهات',
      },
      images: [
        { url: '/uploads/granite-black-aswan.jpg', filename: 'granite-black-aswan.jpg', alt_text: 'لوح جرانيت أسوان أسود ملمع' },
      ],
    },
    {
      name: 'تفصيل درجات سلالم وتجاليد فاخرة',
      slug: 'custom-marble-stairs-cladding',
      category_slug: 'stairs-steps',
      price: null,
      hide_price: 1,
      price_unit: 'متر طولي / حسب المقاس',
      color: 'متعدد حسب اختيار العميل',
      origin: 'تصنيع مصنع برديس – سوهاج الجديدة',
      sizes: 'تفصيل كامل حسب مقاسات الموقع (قائم + نائم + وزرة + شطف)',
      uses: 'سلالم الفيلات، القصور، العمارات، الفنادق والمباني الإدارية',
      description: 'خدمة متكاملة لتفصيل وتجهيز درجات وقوائم السلالم بدقة هندسية مع إمكانية عمل شطف 45 درجة، مجاري الإضاءة المخفية (LED)، ومعالجة حواف الدرج لمنع الانزلاق بمختلف أنواع الرخام والجرانيت.',
      availability: 'متوفر',
      featured: 1,
      sort_order: 6,
      specs: {
        'دقة القص': 'قص آلي بمقاسات الموقع',
        'التشطيبات': 'شطف نصف دائري / 45 درجة / فرزات مانعة للانزلاق',
        'الخامات المتاحة': 'جميع أنواع الرخام والجرانيت المصري والمستورد',
        'مدة التنفيذ': 'حسب المساحة والكمية',
      },
      images: [
        { url: '/uploads/showroom-lounge.jpg', filename: 'showroom-lounge.jpg', alt_text: 'تنفيذ رخام وسلالم داخلية فاخرة' },
        { url: '/uploads/marble-galala.jpg', filename: 'marble-galala.jpg', alt_text: 'خامة رخام جلالة للسلالم' },
      ],
    },
  ];

  const insertProduct = db.prepare(`
    INSERT INTO products (
      name, slug, category_id, price, price_unit, hide_price,
      specs_json, color, origin, sizes, uses, description,
      availability, featured, active, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const insertImg = db.prepare(`
    INSERT INTO product_images (product_id, url, filename, alt_text, is_primary, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const p of starterProducts) {
    const slug = uniqueSlug('products', p.slug);
    const catId = getCategoryId(p.category_slug);
    const info = insertProduct.run(
      p.name,
      slug,
      catId,
      p.price,
      p.price_unit,
      p.hide_price,
      JSON.stringify(p.specs),
      p.color,
      p.origin,
      p.sizes,
      p.uses,
      p.description,
      p.availability,
      p.featured,
      p.sort_order
    );
    const productId = Number(info.lastInsertRowid);
    p.images.forEach((img, i) => {
      insertImg.run(productId, img.url, img.filename, img.alt_text, i === 0 ? 1 : 0, i);
    });
  }
}

function seedGallery() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM albums').get().c;
  if (count > 0) return;

  const albums = [
    { name: 'الرخام والجرانيت', slug: 'stones', description: 'مختارات عالية الجودة من ألواح الرخام والجرانيت المصري والمستورد.', sort_order: 1 },
    { name: 'المنتجات النهائية', slug: 'finished', description: 'ألواح ملمعة وتطبيقات بوك ماتش جاهزة للتركيب والتشطيب.', sort_order: 2 },
    { name: 'أعمال التركيب والتشطيبات', slug: 'installations', description: 'نماذج للتكسيات الجدارية والفراغات المعمارية المنفذة بالرخام الفاخر.', sort_order: 3 },
  ];

  const insertAlbum = db.prepare('INSERT INTO albums (name, slug, description, sort_order) VALUES (?, ?, ?, ?)');
  const albumMap = {};
  for (const a of albums) {
    const info = insertAlbum.run(a.name, a.slug, a.description, a.sort_order);
    albumMap[a.slug] = Number(info.lastInsertRowid);
  }

  const gallery = [
    { album: 'installations', url: '/uploads/hero-marble.jpg', filename: 'hero-marble.jpg', title: 'جدارية رخام بوك ماتش مع إضاءة مخفية', description: 'تنسيق معماري فاخر يبرز فخامة الرخام الأسود المعرق بالذهبي.' },
    { album: 'installations', url: '/uploads/showroom-wall.jpg', filename: 'showroom-wall.jpg', title: 'تفصيل عروق الجدارية الرئيسية', description: 'تطابق هندسي دقيق للألواح المتقابلة (Bookmatch).' },
    { album: 'installations', url: '/uploads/showroom-lounge.jpg', filename: 'showroom-lounge.jpg', title: 'أرضيات وتشطيبات صالات الاستقبال', description: 'رخام داكن لامع متكامل مع الأثاث والإضاءة المعمارية.' },
    { album: 'stones', url: '/uploads/marble-galala.jpg', filename: 'marble-galala.jpg', title: 'رخام جلالة إكسترا مصري', description: 'لون بيج كريمي دافئ يناسب الأرضيات والمداخل الفخمة.' },
    { album: 'stones', url: '/uploads/marble-calacatta.jpg', filename: 'marble-calacatta.jpg', title: 'رخام كالاكاتا جولد مستورد', description: 'أبيض إيطالي ناصع بعروق رمادية وذهبية انسيابية.' },
    { album: 'stones', url: '/uploads/marble-nero.jpg', filename: 'marble-nero.jpg', title: 'رخام أسود ذهبي فاخر', description: 'أسود عميق مع عروق ذهبية وفضية طبيعية.' },
    { album: 'stones', url: '/uploads/granite-red-aswan.jpg', filename: 'granite-red-aswan.jpg', title: 'جرانيت أسوان أحمر', description: 'صلابة طبيعية استثنائية للواجهات والسلالم والمطابخ.' },
    { album: 'stones', url: '/uploads/granite-black-aswan.jpg', filename: 'granite-black-aswan.jpg', title: 'جرانيت أسوان أسود', description: 'لمسة عصرية فخمة ومقاومة عالية للحرارة والخدش.' },
    { album: 'finished', url: '/uploads/calacatta-bookmatch.jpg', filename: 'calacatta-bookmatch.jpg', title: 'لوحين كالاكاتا بنظام Bookmatch', description: 'تنسيق مرايا متقابلة يضفي فخامة على الحوائط الرئيسية.' },
    { album: 'finished', url: '/uploads/nero-bookmatch.jpg', filename: 'nero-bookmatch.jpg', title: 'لوحين أسود ذهبي متقابلين', description: 'تكوين طبيعي هندسي مثالي للمداخل والقصور.' },
    { album: 'finished', url: '/uploads/galala-detail.jpg', filename: 'galala-detail.jpg', title: 'لمعة وتشطيب سطح رخام جلالة', description: 'تلميع متجانس ودقيق يُظهر تفاصيل الحجر الطبيعي.' },
  ];

  const insertImg = db.prepare(
    'INSERT INTO gallery_images (album_id, url, filename, title, description, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
  );
  gallery.forEach((g, idx) => {
    insertImg.run(albumMap[g.album], g.url, g.filename, g.title, g.description, idx + 1);
  });
}

function runSeed() {
  ensureDefaultImagesCopied();
  seedAdmin();
  seedSettings();
  seedCategories();
  seedProducts();
  seedGallery();
}

if (require.main === module) {
  runSeed();
  console.log('✅ اكتمل إعداد وتهيئة قاعدة بيانات مصنع برديس للرخام والجرانيت.');
}

module.exports = { runSeed };
