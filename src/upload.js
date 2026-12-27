const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const multer = require('multer');
const { UPLOADS_DIR } = require('./db');

const ALLOWED_MIMES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/jpg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
  ['image/avif', '.avif'],
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = ALLOWED_MIMES.get(file.mimetype) || '.jpg';
    const stamp = Date.now();
    const rand = crypto.randomBytes(6).toString('hex');
    cb(null, `bardis-${stamp}-${rand}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 12 * 1024 * 1024, // 12MB per image (great for high-res phone cameras)
    files: 20,
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      return cb(new Error('صيغة الملف غير مدعومة. المسموح: JPG, PNG, WEBP, GIF, AVIF'));
    }
    cb(null, true);
  },
});

function deleteUploadedFileIfUnused(filename, db) {
  if (!filename) return;
  const safeName = path.basename(filename);
  // Protect seed default images from accidental unlink unless truly removed everywhere
  const inProducts = db.prepare('SELECT COUNT(*) AS c FROM product_images WHERE filename = ?').get(safeName).c;
  const inGallery = db.prepare('SELECT COUNT(*) AS c FROM gallery_images WHERE filename = ?').get(safeName).c;
  const inSettings = db.prepare("SELECT COUNT(*) AS c FROM site_settings WHERE value LIKE ?").get(`%/uploads/${safeName}%`).c;
  const inSections = db.prepare("SELECT COUNT(*) AS c FROM custom_sections WHERE image_url LIKE ?").get(`%/uploads/${safeName}%`).c;
  if (inProducts === 0 && inGallery === 0 && inSettings === 0 && inSections === 0) {
    const target = path.join(UPLOADS_DIR, safeName);
    if (target.startsWith(UPLOADS_DIR) && fs.existsSync(target)) {
      try {
        fs.unlinkSync(target);
      } catch {
        // Ignore cleanup failure
      }
    }
  }
}

module.exports = { upload, deleteUploadedFileIfUnused };
