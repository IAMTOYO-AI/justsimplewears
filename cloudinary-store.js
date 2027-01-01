'use strict';
const cloudinary = require('cloudinary').v2;
function configured() { return Boolean(process.env.CLOUDINARY_URL || (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET)); }
if (!process.env.CLOUDINARY_URL && process.env.CLOUDINARY_CLOUD_NAME) {
  cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET, secure: true });
}
function uploadBuffer(buffer, folder, resourceType = 'image') {
  if (!configured()) return Promise.reject(new Error('Cloudinary is not configured'));
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({ folder: `jsw/${folder}`, resource_type: resourceType, unique_filename: true, overwrite: false }, (err, result) => err ? reject(err) : resolve(result));
    stream.end(buffer);
  });
}
module.exports = { cloudinary, configured, uploadBuffer };
