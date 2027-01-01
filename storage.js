'use strict';
const { MongoClient } = require('mongodb');
const COLLECTIONS = {
  'products.json': 'products', 'orders.json': 'orders', 'pending-orders.json': 'pending_orders',
  'subscribers.json': 'subscribers', 'complaints.json': 'complaints', 'custom-orders.json': 'custom_orders'
};
let clientPromise;
async function db() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not configured');
  if (!clientPromise) {
    const client = new MongoClient(process.env.MONGODB_URI, { maxPoolSize: 5, serverSelectionTimeoutMS: 10000 });
    clientPromise = client.connect().then(async c => {
      const database = c.db(process.env.MONGODB_DB || 'jsw_store');
      await Promise.all([
        database.collection('products').createIndex({ id: 1 }, { unique: true, sparse: true }),
        database.collection('orders').createIndex({ reference: 1 }, { unique: true, sparse: true }),
        database.collection('pending_orders').createIndex({ reference: 1 }, { unique: true, sparse: true }),
        database.collection('subscribers').createIndex({ email: 1 }, { unique: true, sparse: true }),
        database.collection('complaints').createIndex({ id: 1 }, { unique: true, sparse: true }),
        database.collection('custom_orders').createIndex({ id: 1 }, { unique: true, sparse: true }),
        database.collection('custom_files').createIndex({ id: 1 }, { unique: true })
      ]);
      return database;
    });
    clientPromise.catch(() => { clientPromise = null; });
  }
  return clientPromise;
}
async function list(file) {
  const database = await db();
  const name = COLLECTIONS[file];
  if (!name) throw new Error('Unknown collection for ' + file);
  return database.collection(name).find({}, { projection: { _id: 0 } }).toArray();
}
async function replaceList(file, items) {
  const database = await db();
  const name = COLLECTIONS[file];
  if (!name) throw new Error('Unknown collection for ' + file);
  const col = database.collection(name);
  await col.deleteMany({});
  if (items.length) await col.insertMany(items.map(x => ({ ...x })));
  return items;
}

async function appendRecord(file, record) {
  const database = await db(); const name = COLLECTIONS[file];
  if (!name) throw new Error('Unknown collection for ' + file);
  await database.collection(name).insertOne({ ...record }); return record;
}
async function updateRecord(file, filter, update) {
  const database = await db(); const name = COLLECTIONS[file];
  if (!name) throw new Error('Unknown collection for ' + file);
  const col = database.collection(name); await col.updateOne(filter, { $set: update });
  return col.findOne(filter, { projection: { _id: 0 } });
}
async function removeRecord(file, filter) {
  const database = await db(); const name = COLLECTIONS[file];
  if (!name) throw new Error('Unknown collection for ' + file);
  return database.collection(name).deleteOne(filter);
}

async function settings(defaults) {
  const database = await db();
  const doc = await database.collection('store_settings').findOne({ _id: 'main' });
  return { ...defaults, ...(doc?.value || {}) };
}
async function saveSettings(value) {
  const database = await db();
  await database.collection('store_settings').updateOne({ _id: 'main' }, { $set: { value, updatedAt: new Date() } }, { upsert: true });
  return value;
}
async function getFile(id) {
  const database = await db();
  return database.collection('custom_files').findOne({ id }, { projection: { _id: 0 } });
}
async function saveFile(doc) {
  const database = await db();
  await database.collection('custom_files').insertOne(doc);
  return doc;
}
module.exports = { db, list, replaceList, appendRecord, updateRecord, removeRecord, settings, saveSettings, getFile, saveFile };
