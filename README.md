# JSW — Just Simple Wears Store

This project contains the customer storefront and the private admin dashboard in one Express application. The storefront now positions JSW as an everyday fashion store with Clothing, Footwear and Accessories departments.

## Run locally
1. Install Node.js 18 or newer.
2. Open this folder in VS Code.
3. In Terminal, run `npm install`.
4. Copy `.env.example` to `.env`.
5. Set BOTH `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET` to private, unique values in a file named exactly `.env` (no `.txt` extension) in this same `shoestore` folder, beside `server.js`. Example:
   ```env
   ADMIN_PASSWORD=your-private-admin-password
   ADMIN_SESSION_SECRET=paste-a-long-random-secret-here
   ```
   Use a different, long random value for `ADMIN_SESSION_SECRET`; do not use the example values. If deploying to a hosting provider, add both names in its Environment Variables settings instead.
6. Save the file and restart the Node server (`Ctrl+C`, then `npm start`). If hosted, redeploy/restart the service after saving environment variables.
7. Open `http://localhost:3000` for the shop and `http://localhost:3000/admin` for JSW Studio.

**Admin login troubleshooting:** The server loads `.env` from the folder containing `server.js`, even if it is started from another working directory. Visit `/api/admin/config-status` to see which variable names are missing; this endpoint never exposes their values. Admin login remains disabled unless BOTH variables are present. A change to `.env` or hosting Environment Variables only takes effect after the server is restarted/redeployed.

## Included in this bundle
- Expanded customer storefront for clothing, footwear and accessories, with product details gallery (images and direct video URLs).
- Admin product editor with image upload and flexible size/option support (e.g. XS–XL, numeric shoe sizes, One Size).
- Admin delivery settings for Lagos area fees, state fees, free-delivery areas and an optional minimum order threshold.
- Admin order list and production-status controls for orders that have completed Paystack verification.
- Newsletter sign-up saved to a persistent JSON data file, visible in the admin dashboard and downloadable as CSV for import into a newsletter service.
- Customer returns/complaints form with admin review and status tracking.
- Floating JSW AI customer-support chatbot for brand/product/delivery questions, plus an in-chat complaint submission form connected to the existing admin complaints queue.
- Standalone footwear size guide and a storefront FAQ section. Clothing size guidance can be added as JSW finalizes its garment measurements.
- Admin-configurable promo code that grants free delivery when enabled; code validation and checkout pricing are checked on the server.
- Clickable email, phone, WhatsApp, Instagram and TikTok contact links in the footer.
- Configurable production lead-time setting.
- Optional WhatsApp Cloud API notification hook after a successfully verified order.
- Paystack checkout redirect integration with server-side transaction verification.

## Important implementation status
This is a development starter, not yet a launch-ready production commerce system. The promo code and free-delivery threshold are enforced in the checkout backend. Delivery fees are calculated server-side from the city/area the customer types, compared with the locations configured in the dashboard (see “City-based delivery pricing” below). The order creation flow depends on successful Paystack transaction verification. Paystack cannot process live payments until your merchant account is activated and you configure the appropriate Paystack secret key. Use a Paystack test secret key while testing. WhatsApp automatic notifications require a Meta/WhatsApp Business Platform setup, credentials and possibly an approved template depending on the messaging use case.

Do not enable live payments until checkout delivery calculations, payment verification, order creation, stock/production workflow, error handling and security have been tested end to end. The starter data contains sample products; replace them with JSW's actual items and prices.

## Paystack setup
1. Copy `.env.example` to `.env` if you have not already done so.
2. In your Paystack Dashboard, switch to Test Mode and copy your **Secret Key** (starts with `sk_test_`). Paste it into `PAYSTACK_SECRET_KEY` in `.env`.
3. Set `BASE_URL` to the public HTTPS address of your deployed website when deploying (for example, your actual JSW domain). Set your Paystack webhook URL to `${BASE_URL}/api/paystack/webhook`. Paystack redirects customers to `${BASE_URL}/paystack/verify` automatically through the callback URL.
4. Restart the server locally, or add `PAYSTACK_SECRET_KEY` and `BASE_URL` as hosting environment variables and redeploy.
5. Test successful, failed and pending payment outcomes using Paystack test mode before switching to your live secret key.

The integration uses Paystack hosted checkout. The secret key stays on the server. The browser is redirected to Paystack's hosted checkout page, and the server retrieves the charge status directly from Paystack before saving an order as paid. The server checks the transaction reference, NGN currency and exact expected amount. A signed Paystack webhook is also verified and then cross-checked against Paystack’s transaction lookup, so delayed bank-transfer confirmations can update an order. Never put the Paystack secret key in HTML or frontend JavaScript. Separately, the existing address-based delivery fee lookup still requires `GOOGLE_MAPS_API_KEY` (Geocoding API enabled) and delivery-area fees entered in the admin dashboard; adding a Paystack key does not replace that delivery configuration.

## Newsletter and complaints data
Subscriber records are stored in `subscribers.json`; complaints are stored in `complaints.json`; settings (including the promo code) are stored in `settings.json`. These JSON files are suitable for local development only. For production, use a managed database, backups, retention controls and a privacy notice/consent process. The subscriber export can be imported into a newsletter platform, but this bundle does not automatically send marketing campaigns.

## Admin delivery settings
In JSW Studio, enter one item per line using `Area|Fee` for Lagos areas and `State|Fee` for other states. Example amounts are not prefilled as verified courier prices; enter your actual fees. Free-delivery area names are entered one per line. State delivery is intended to remain chargeable even when a Lagos free-delivery promotion applies.

## WhatsApp environment settings
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_ADMIN_RECIPIENT` (recipient phone number in international format)

Keep `.env` private and never commit it to a public repository. In production use HTTPS, persistent storage, regular backups, secure hosting and appropriate access controls.


## AI chatbot setup
1. Copy `.env.example` to `.env` if you have not already done so.
2. Add your own Google Gemini API key to `GEMINI_API_KEY` and keep it private. Do not put it in any HTML or frontend JavaScript.
3. Optionally set `GEMINI_MODEL` (default: `gpt-4.1-mini`).
4. Restart the server with `npm start`. The floating **Chat with JSW** button appears on the storefront. The AI uses the current product catalogue and selected store settings for grounded answers. The **Make a complaint** option submits to the existing `/api/complaints` endpoint and stores it for admin review.
5. If no API key is configured, the chat will explain that AI support is not yet configured; the complaint form still works without the AI key.

Google Gemini API usage may incur separate charges. Before launch, add production-grade rate limiting, monitoring, a privacy notice for chat/complaint data, and test the assistant and complaint workflow on the deployed HTTPS site.

## Custom order studio
The dedicated **Footwear → Design your own pair** page lets customers type an idea, see a live illustrated preview, then edit style, material, colours, sole, straps, details and size before sending the request.
- `public/custom-designer.js` is the shared preview renderer and keyword parser (used by the storefront, the admin dashboard and the server's validation).
- `POST /api/custom/design` turns the typed idea into a design using Gemini (same `GEMINI_API_KEY` as the chatbot). Without a key, the storefront falls back to its built-in keyword parser, so the studio still works.
- `POST /api/custom/order` saves requests to `custom-orders.json` (development storage, like the other JSON files). They appear under **Custom design requests** in JSW Studio with status tracking, and trigger the optional WhatsApp admin notification.
- The preview is an illustration, not a photograph, and the customer is told the final price and lead time are confirmed by JSW.


## City-based delivery pricing

Delivery is priced from the **city or area the customer types** in the cart, compared with the locations you configure in JSW Studio → Delivery & production settings:

- **Cities / areas and delivery fee** — one per line as `City or area|Fee`, e.g. `Ikeja|2500`, `Lekki|3500`, `Victoria Island|3500`.
- **State fees** — one per line as `State|Fee`, e.g. `Oyo|6000`, `Abuja|7500`, for places outside your listed cities. A customer typing “Ibadan, Oyo” is matched to the Oyo fee.
- **Free-delivery areas**, the **free-delivery minimum order** and the **promo code** still apply on top.

How it works for the customer: they type a city/area (suggestions come from your configured list), the matching price appears immediately, and the **Pay** button then opens Paystack for the exact total. Typos get “Did you mean…?” suggestions; a city you have not configured cannot check out. The server re-calculates the price from your saved settings when the payment is created, so a customer cannot change the price from their browser.

No Google Maps key is needed for delivery pricing any more (`GOOGLE_MAPS_API_KEY` is only used by the older address-lookup route that the storefront no longer calls).

## Cart

The storefront and footwear studio share one cart (`public/cart.js`): it is saved on the device, synced between open tabs, remembers the customer's contact details and city for next time, shows progress towards free delivery, supports undo after removing an item, and removes items that JSW has since deleted or that no longer offer the chosen size.
