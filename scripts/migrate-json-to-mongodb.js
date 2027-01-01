'use strict';
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const Store = require('../storage');
const Cloud = require('../cloudinary-store');
const ROOT = path.resolve(__dirname, '..');
const force = process.argv.includes('--force');
const files = ['products.json','orders.json','pending-orders.json','subscribers.json','complaints.json','custom-orders.json'];
async function readJson(name, fallback) {
  const file = path.join(ROOT, name);
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
async function main() {
  const database = await Store.db();
  for (const name of files) {
    let records = await readJson(name, []);
    if (!Array.isArray(records)) throw new Error(`${name} must contain a JSON array`);
    if (name === 'products.json') {
      records = records.map(product => {
        const imagePath = typeof product.image === 'string' && product.image.startsWith('/uploads/')
          ? path.join(ROOT, 'public', product.image.replace(/^\//, ''))
          : null;

        if (imagePath && !fs.existsSync(imagePath)) {
          console.warn(`Missing local image for ${product.name}: ${product.image}`);
        } else if (imagePath) {
          console.log(`Verified local image for ${product.name}: ${product.image}`);
        }

        return product;
      });
    }
    const collectionName = ({'products.json':'products','orders.json':'orders','pending-orders.json':'pending_orders','subscribers.json':'subscribers','complaints.json':'complaints','custom-orders.json':'custom_orders'})[name];
    const col = database.collection(collectionName);
    const count = await col.countDocuments();
    if (count && !force) {
      console.log(`Skipped ${name}: ${count} records already exist. Use --force to replace them.`);
      continue;
    }
    await Store.replaceList(name, records);
    console.log(`Imported ${records.length} records from ${name}`);
  }
  const settings = await readJson('settings.json', {});
  const current = await Store.settings({});
  if (Object.keys(current).length && !force) console.log('Skipped settings.json: MongoDB already has settings. Use --force to replace them.');
  else { await Store.saveSettings(settings); console.log('Imported store settings.'); }
  console.log('Migration complete. Verify the product catalogue and settings in MongoDB Atlas.');
}
main().catch(err => { console.error('Migration failed:', err.message); process.exitCode = 1; });
