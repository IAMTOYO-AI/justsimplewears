# JSW Store — Vercel + MongoDB Atlas + Cloudinary

## Storage migration
- MongoDB Atlas stores products, orders, pending Paystack payments, settings, newsletter subscribers, complaints, custom orders and custom-file metadata.
- Cloudinary stores product uploads, customer inspiration photos and generated design previews.
- Vercel hosts the Express application and static storefront.

## Configure locally before deployment
1. Copy `.env.example` to `.env` and fill in the values privately.
2. In MongoDB Atlas, create a database user and database; allow connections from your deployment (for initial testing, Atlas Network Access may use `0.0.0.0/0` with a strong database password; restrict this when possible).
3. In Cloudinary, copy the Cloudinary URL from the dashboard.
4. Run `npm install`.
5. Run `npm run migrate:db` once to import the supplied JSON catalogue/settings and other local records. The migration skips collections that already contain data; pass `--force` only if you intend to replace the corresponding MongoDB collections with local JSON contents.
6. Run `npm start` and test the storefront, admin login, product upload, custom studio, newsletter, complaint form, delivery quotes and checkout using Paystack test keys.

## Deploy to Vercel
- Import the Git repository containing this folder.
- Set Root Directory to `shoestore` if the repository root contains the parent folder; otherwise use the project root.
- Framework Preset: Other.
- Add all required environment variables from `.env` in Vercel Project Settings → Environment Variables. Do not upload `.env` to Git.
- Deploy, then set `BASE_URL` to the deployed HTTPS URL and redeploy.
- Configure the Paystack webhook as `https://YOUR-DOMAIN/api/paystack/webhook`.
- Switch from Paystack test keys to live keys only after end-to-end testing and domain verification.

## Important checks
- The supplied ZIP does not contain the referenced `public/uploads` product image directory. The migration script reports missing local product images; re-upload those images in the admin dashboard after Cloudinary is configured.
- MongoDB list updates currently use read/replace operations designed for the current small store. Before high-volume sales, change order/subscriber creation to atomic insert operations and status changes to targeted updates, and add database indexes/backup policies.
- Never accept real payments until MongoDB, Cloudinary, Paystack callback and webhook tests pass.
