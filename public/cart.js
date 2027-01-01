/*
 * JSW shared cart + checkout (used by index.html and footwear-studio.html).
 *
 *  - Cart is saved in localStorage and kept in sync between open tabs.
 *  - Delivery price is looked up from the selected state and (for Lagos) area, compared on the
 *    server with the prices configured in JSW Studio (admin). Nothing is trusted from the
 *    browser: /api/checkout recalculates the price again before Paystack is opened.
 *  - Customer details (name, phone, email, address, city and state) are remembered for next time.
 */
(function () {
  'use strict';

  var CART_KEY = 'jsw-cart';
  var CUSTOMER_KEY = 'jsw-customer';
  var MAX_QTY = 10;

  var money = function (n) { return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n); };
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };

  var opts = { getProducts: function () { return []; }, toast: function () {} };
  var cart = [];
  var ready = false;
  var freeThreshold = 0;
  var locations = [];            // [{name, fee, type}]
  var states = [];
  var appliedPromo = '';
  var promoFeedback = '';
  var quote = null;              // last good quote (with .key)
  var quoteError = '';
  var quoteSuggestions = [];
  var quoteBusy = false;
  var attemptedKey = '';
  var quoteTimer = null;
  var quoteSeq = 0;
  var paying = false;
  var lastRemoved = null;
  var toastTimer = null;
  var noteText = '';

  /* ---------- storage ---------- */
  function parseCart(raw) {
    try {
      var x = JSON.parse(raw || '[]');
      if (!Array.isArray(x)) return [];
      var out = [];
      x.forEach(function (i) {
        if (!i || typeof i.id !== 'string') return;
        var size = String(i.size == null ? '' : i.size).trim();
        var color = String(i.color == null ? '' : i.color).trim();
        var qty = Number(i.qty);
        if (!size || !Number.isInteger(qty) || qty < 1) return;
        qty = Math.min(qty, MAX_QTY);
        var found = out.find(function (o) { return o.id === i.id && o.size === size && o.color === color; });
        if (found) found.qty = Math.min(MAX_QTY, found.qty + qty); else out.push({ id: i.id, size: size, color: color, qty: qty });
      });
      return out;
    } catch (e) { return []; }
  }
  function loadCart() { try { cart = parseCart(localStorage.getItem(CART_KEY)); } catch (e) { cart = []; } }
  function saveCart() { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {} }
  function readCustomer() { try { var c = JSON.parse(localStorage.getItem(CUSTOMER_KEY) || '{}'); return c && typeof c === 'object' ? c : {}; } catch (e) { return {}; } }
  function saveCustomer() {
    var c = { name: val('customerName'), phone: val('customerPhone'), email: val('customerEmail'), address: val('customerAddress'), city: val('customerCity'), state: val('customerState') };
    try { localStorage.setItem(CUSTOMER_KEY, JSON.stringify(c)); } catch (e) {}
  }
  function val(id) { var el = $(id); return el ? el.value.trim() : ''; }

  /* ---------- derived values ---------- */
  function rows() {
    var products = opts.getProducts() || [];
    return cart.map(function (l, index) { return { id: l.id, size: l.size, color: l.color || '', qty: l.qty, index: index, p: products.find(function (p) { return p.id === l.id; }) }; }).filter(function (l) { return l.p; });
  }
  function unitPrice(l) { var value=l&&l.p&&l.p.sizePrices&&Number(l.p.sizePrices[String(l.size)]);return Number.isFinite(value)&&value>0?value:Number(l&&l.p&&l.p.price)||0; }
  function subtotalOf(r) { return r.reduce(function (n, l) { return n + unitPrice(l) * l.qty; }, 0); }
  function currentKey() { return [val('customerState').toLowerCase(), val('customerCity').toLowerCase(), subtotalOf(rows()), appliedPromo].join('|'); }
  function quoteValid() { return !!(quote && quote.key === currentKey()); }
  function imageUrl(p) { return p.image || 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80'; }

  /* ---------- markup ---------- */
  var TEMPLATE =
    '<div class="drawer-head"><h2>Your Cart <span id="CartHeadingCount" class="cart-count-label"></span></h2><button class="close-btn" id="closeCart" type="button" aria-label="Close shopping cart">×</button></div>' +
    '<div class="drawer-body" id="cartBody">' +
      '<div class="cart-note" id="cartNote" hidden></div>' +
      '<div class="undo-bar" id="undoBar" hidden></div>' +
      '<div class="freeship" id="freeShip" hidden></div>' +
      '<div id="cartLines"></div>' +
      '<form id="checkoutForm" class="checkout-fields" novalidate hidden>' +
        '<section class="co-step">' +
          '<h3 class="co-title"><span>1</span>Delivery</h3>' +
          '<label for="customerState">State' + '<select id="customerState" name="state" required><option value="">Choose your state</option></select></label>' +
          '<label for="customerCity" id="customerCityLabel" hidden>Lagos area' + '<span class="city-row"><select id="customerCity" name="city"><option value="">Choose your Lagos area</option></select><button type="button" class="btn light" id="checkDelivery">Check</button></span></label>' +
          '<div class="chips" id="cityChips"></div>' +
          '<p id="deliveryMessage" class="delivery-result" role="status" aria-live="polite"></p>' +
          '<label for="customerAddress">Street address<textarea id="customerAddress" name="address" autocomplete="street-address" required maxlength="500" rows="2" placeholder="House number, street, landmark"></textarea></label>' +
        '</section>' +
        '<section class="co-step">' +
          '<h3 class="co-title"><span>2</span>Your details</h3>' +
          '<div class="field-pair"><label for="customerName">Full name<input id="customerName" name="name" autocomplete="name" required maxlength="100" placeholder="Your full name"></label>' +
          '<label for="customerPhone">Phone number<input id="customerPhone" name="phone" autocomplete="tel" type="tel" required maxlength="25" placeholder="080…"></label></div>' +
          '<label for="customerEmail">Email address<input id="customerEmail" name="email" autocomplete="email" type="email" required maxlength="254" placeholder="you@example.com"></label>' +
        '</section>' +
        '<section class="co-step">' +
          '<h3 class="co-title"><span>3</span>Promo code <em>(optional)</em></h3>' +
          '<div class="promo-row"><label for="promoCode">Code<input id="promoCode" name="promoCode" maxlength="40" placeholder="Enter promo code" autocomplete="off"></label><button type="button" class="btn light" id="applyPromo">Apply</button></div>' +
          '<p id="promoMessage" class="fine-print" role="status"></p>' +
        '</section>' +
        '<div class="error" id="checkoutError" role="alert"></div>' +
      '</form>' +
    '</div>' +
    '<div class="drawer-foot" id="cartFooter" hidden></div>';

  var CSS =
    '#cartDrawer [hidden]{display:none!important}' +
    '#cartDrawer .drawer-body{display:block;padding:6px 22px 26px;overscroll-behavior:contain}' +
    '#cartDrawer .cart-count-label{font:12px var(--sans,Arial);color:var(--muted,#706f67)}' +
    '#cartDrawer .cart-note{margin:14px 0 0;padding:10px 12px;background:#f4ead8;font-size:11px;line-height:1.5;display:flex;justify-content:space-between;gap:12px;align-items:flex-start}' +
    '#cartDrawer .cart-note button{border:0;background:none;text-decoration:underline;font-size:11px;padding:0;cursor:pointer;color:inherit;flex:none}' +
    '#cartDrawer .freeship{margin:14px 0 0;font-size:11px;line-height:1.4}' +
    '#cartDrawer .freeship .bar{height:4px;background:var(--line,#ddd6c9);margin-top:7px;border-radius:99px;overflow:hidden}' +
    '#cartDrawer .freeship .bar i{display:block;height:100%;background:var(--olive,#33432e);transition:width .3s}' +
    '#cartDrawer .freeship.done{color:var(--olive,#33432e);font-weight:600}' +
    '#cartDrawer .cart-line h3{line-height:1.35}' +
    '#cartDrawer .size-tag{display:inline-block;border:1px solid var(--line,#ddd6c9);padding:1px 7px;font-size:10px;margin-right:4px;background:#fff}' +
    '#cartDrawer .quantity button{cursor:pointer}' +
    '#cartDrawer .quantity button:disabled{opacity:.35;cursor:not-allowed}' +
    '#cartDrawer .quantity span{min-width:16px;text-align:center;font-size:12px}' +
    '#cartDrawer .co-step{display:grid;gap:10px;margin-top:22px;padding-top:18px;border-top:1px solid var(--line,#ddd6c9)}' +
    '#cartDrawer .checkout-fields{margin-top:6px}' +
    '#cartDrawer .co-title{display:flex;align-items:center;gap:9px;margin:0;font:700 11px var(--sans,Arial);letter-spacing:.09em;text-transform:uppercase}' +
    '#cartDrawer .co-title span{width:20px;height:20px;border-radius:50%;background:var(--olive,#33432e);color:#fff;display:grid;place-items:center;font-size:10px;letter-spacing:0}' +
    '#cartDrawer .co-title em{font-weight:400;text-transform:none;letter-spacing:0;color:var(--muted,#706f67)}' +
    '#cartDrawer .city-row{display:grid;grid-template-columns:1fr auto;gap:8px}' +
    '#cartDrawer .city-row .btn{padding:0 18px}' +
    '#cartDrawer .chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}' +
    '#cartDrawer .chips .chips-label{font-size:10px;color:var(--muted,#706f67);margin-right:2px}' +
    '#cartDrawer .chips button{border:1px solid var(--line,#ddd6c9);background:#fff;padding:6px 11px;font-size:11px;border-radius:99px;cursor:pointer;color:var(--ink,#20251d)}' +
    '#cartDrawer .chips button:hover{border-color:var(--ink,#20251d)}' +
    '#cartDrawer .delivery-result{font-size:12px;line-height:1.5;margin:0;color:var(--muted,#706f67)}' +
    '#cartDrawer .delivery-result.ok{color:#2b552a;background:#e6efe1;padding:10px 12px}' +
    '#cartDrawer .delivery-result.bad{color:#8c2d24;background:#f6e6e3;padding:10px 12px}' +
    '#cartDrawer .delivery-result strong{font-weight:700}' +
    '#cartDrawer .drawer-foot{box-shadow:0 -8px 20px #0000000d}' +
    '#cartDrawer .totals{margin-bottom:12px}' +
    '#cartDrawer .total-row small{color:var(--muted,#706f67);font-size:10px;margin-left:4px}' +
    '#cartDrawer #payButton[disabled]{opacity:.55;cursor:not-allowed}' +
    'body.locked #jsw-chat-launch{display:none!important}' +
    '@media(max-width:480px){#cartDrawer .drawer-foot .fine-print{display:none}#cartDrawer .drawer-foot{padding:14px 18px 16px}#cartDrawer .totals{margin-bottom:10px;gap:6px}}' +
    '#cartDrawer .undo-bar{margin:14px 0 0;padding:10px 12px;background:#20251d;color:#fff;font-size:12px;display:flex;justify-content:space-between;align-items:center;gap:12px}' +
    '#cartDrawer .undo-bar button{background:none;border:0;color:#fff;text-decoration:underline;font:inherit;font-weight:600;cursor:pointer;padding:0}' +
    '@media(max-width:700px){#cartDrawer input,#cartDrawer select,#cartDrawer textarea{font-size:16px!important;min-height:44px}#cartDrawer textarea{min-height:88px}#cartDrawer .city-row .btn{min-height:44px}}';

  /* ---------- render ---------- */
  function render() { renderBadge(); renderLines(); renderUndo(); renderFreeShip(); renderNote(); renderFormVisibility(); renderDelivery(); renderFooter(); autoQuote(); }

  function renderBadge() {
    var r = rows();
    var count = ready ? r.reduce(function (n, l) { return n + l.qty; }, 0) : cart.reduce(function (n, l) { return n + l.qty; }, 0);
    var badge = $('cartCount'); if (badge) badge.textContent = count;
    var heading = $('CartHeadingCount'); if (heading) heading.textContent = count ? '(' + count + ')' : '';
  }

  function renderLines() {
    var el = $('cartLines'); if (!el) return;
    var r = rows();
    if (!cart.length) {
      el.innerHTML = '<div class="cart-empty"><div class="empty-icon">◇</div><h3>Your cart is taking a break.</h3><p>Find something that feels like you.</p><button class="btn" id="continueShopping" type="button">Explore the collection</button></div>';
      return;
    }
    if (!ready) { el.innerHTML = '<div class="cart-empty"><p>Loading your cart…</p></div>'; return; }
    el.innerHTML = r.map(function (l) {
      return '<div class="cart-line"><img class="cart-thumb" src="' + esc(imageUrl(l.p)) + '" alt="' + esc(l.p.name) + '">' +
        '<div><h3>' + esc(l.p.name) + '</h3><p><span class="size-tag">Size ' + esc(l.size) + '</span>' + (l.color ? '<span class="size-tag">' + esc(l.color) + '</span>' : '') + money(unitPrice(l)) + '</p>' +
        '<div class="quantity"><button type="button" data-qty="' + l.index + '" data-delta="-1" aria-label="Decrease ' + esc(l.p.name) + ' quantity">−</button><span>' + l.qty + '</span>' +
        '<button type="button" data-qty="' + l.index + '" data-delta="1" aria-label="Increase ' + esc(l.p.name) + ' quantity"' + (l.qty >= MAX_QTY ? ' disabled' : '') + '>+</button></div>' +
        '<button type="button" class="remove-line" data-remove="' + l.index + '">Remove</button></div>' +
        '<span class="line-price">' + money(unitPrice(l) * l.qty) + '</span></div>';
    }).join('');
  }

  function renderUndo() {
    var el = $('undoBar'); if (!el) return;
    if (!lastRemoved) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = '<span>' + esc(lastRemoved.name) + ' removed</span><button type="button" id="undoRemove">Undo</button>';
  }

  function renderFreeShip() {
    var el = $('freeShip'); if (!el) return;
    var r = rows(); var sub = subtotalOf(r);
    if (!ready || !r.length || !(freeThreshold > 0)) { el.hidden = true; return; }
    el.hidden = false;
    if (appliedPromo) { el.className = 'freeship done'; el.innerHTML = '✓ Free delivery applied with your promo code'; return; }
    if (sub >= freeThreshold) { el.className = 'freeship done'; el.innerHTML = '✓ You’ve unlocked free delivery'; return; }
    var pct = Math.max(4, Math.min(100, Math.round(sub / freeThreshold * 100)));
    el.className = 'freeship';
    el.innerHTML = 'Add <strong>' + money(freeThreshold - sub) + '</strong> more for free delivery<div class="bar"><i style="width:' + pct + '%"></i></div>';
  }

  function renderNote() {
    var el = $('cartNote'); if (!el) return;
    if (!noteText) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = '<span>' + esc(noteText) + '</span><button type="button" id="dismissNote">Dismiss</button>';
  }

  function renderFormVisibility() {
    var has = ready && rows().length > 0;
    var form = $('checkoutForm'); if (form) form.hidden = !has;
    var foot = $('cartFooter'); if (foot) foot.hidden = !has;
  }

  function locationChips(list, label) {
    if (!list.length) return '';
    return '<span class="chips-label">' + esc(label) + '</span>' + list.map(function (n) { return '<button type="button" data-city="' + esc(n) + '">' + esc(n) + '</button>'; }).join('');
  }

  function setChips(el, html) { if (el.innerHTML !== html) el.innerHTML = html; }

  function renderDelivery() {
    var msg = $('deliveryMessage'), chips0 = $('cityChips'); if (!msg || !chips0) return;
    var chips = { set innerHTML(h) { setChips(chips0, h); } };
    var state = val('customerState'); var city = val('customerCity');
    var cityLabel = $('customerCityLabel'); if (cityLabel) cityLabel.hidden = state !== 'Lagos';
    var btn = $('checkDelivery'); if (btn) { btn.disabled = quoteBusy; btn.textContent = quoteBusy ? 'Checking…' : 'Check'; }
    msg.className = 'delivery-result';
    if (!state || (state === 'Lagos' && !city)) {
      msg.textContent = state === 'Lagos' ? 'Choose your Lagos area to see the delivery price.' : 'Choose your state to see the delivery price.';
      chips.innerHTML = state === 'Lagos' ? locationChips(locations.map(function (x) { return x.name; }), 'Lagos areas:') : '';
      return;
    }
    if (quoteValid()) {
      var q = quote; var where = q.area + (q.state && q.state !== q.area ? ', ' + q.state : '');
      msg.className = 'delivery-result ok';
      msg.innerHTML = '✓ Delivery to <strong>' + esc(where) + '</strong>: <strong>' + (q.deliveryFee === 0 ? 'Free' : money(q.deliveryFee)) + '</strong>' + (q.deliveryFee === 0 && q.baseDeliveryFee > 0 ? ' <span>(normally ' + money(q.baseDeliveryFee) + ')</span>' : '');
      chips.innerHTML = '';
      return;
    }
    if (quoteError && attemptedKey === currentKey()) {
      msg.className = 'delivery-result bad';
      msg.textContent = quoteError;
      var names = quoteSuggestions.length ? quoteSuggestions : locations.slice(0, 10).map(function (x) { return x.name; });
      chips.innerHTML = locationChips(names, quoteSuggestions.length ? 'Did you mean:' : 'We deliver to:');
      return;
    }
    msg.textContent = 'Checking delivery price…';
  }

  function renderFooter() {
    var foot = $('cartFooter'); if (!foot || foot.hidden) return;
    var r = rows(); var sub = subtotalOf(r); var ok = quoteValid();
    var deliveryText = ok ? (quote.deliveryFee === 0 ? 'Free' : money(quote.deliveryFee)) : (quoteBusy ? 'Checking…' : 'Choose your state');
    var totalText = ok ? money(quote.total) : money(sub) + ' <small>+ delivery</small>';
    var label = paying ? 'Connecting securely…' : (ok ? 'Pay ' + money(quote.total) + ' securely <span>↗</span>' : (quoteBusy ? 'Checking delivery…' : 'Choose your state to continue'));
    foot.innerHTML =
      '<div class="totals"><div class="total-row"><span>Subtotal</span><span>' + money(sub) + '</span></div>' +
      '<div class="total-row"><span>Delivery' + (ok ? '<small>' + esc(quote.area) + '</small>' : '') + '</span><span>' + deliveryText + '</span></div>' +
      '<div class="total-row grand"><span>Total</span><span>' + totalText + '</span></div></div>' +
      '<button class="btn full" type="submit" form="checkoutForm" id="payButton"' + ((ok && !paying) ? '' : ' disabled') + '>' + label + '</button>' +
      '<p class="fine-print">Delivery price is matched to JSW’s configured locations. Payment is processed securely by Paystack.</p>';
  }

  /* ---------- delivery price lookup ---------- */
  function autoQuote() {
    var state = val('customerState'); var city = val('customerCity');
    if (!ready || !rows().length || !state || (state === 'Lagos' && !city) || quoteBusy || quoteValid()) return;
    if (attemptedKey === currentKey()) return;
    scheduleQuote(200);
  }
  function scheduleQuote(delay) { clearTimeout(quoteTimer); quoteTimer = setTimeout(requestQuote, delay); }

  async function requestQuote() {
    clearTimeout(quoteTimer);
    var r = rows(); var state = val('customerState'); var city = val('customerCity');
    if (!r.length || !state || (state === 'Lagos' && !city)) { quote = null; quoteError = ''; quoteSuggestions = []; quoteBusy = false; attemptedKey = ''; renderDelivery(); renderFooter(); return; }
    var key = currentKey(); var seq = ++quoteSeq;
    attemptedKey = key; quoteBusy = true; quoteError = ''; quoteSuggestions = [];
    renderDelivery(); renderFooter();
    try {
      var response = await fetch('/api/delivery/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state: state, city: city, promoCode: appliedPromo, items: r.map(function (l) { return { id: l.id, size: l.size, color: l.color, qty: l.qty }; }) }) });
      var data = await response.json().catch(function () { return {}; });
      if (seq !== quoteSeq) return;
      if (!response.ok) { quote = null; quoteError = data.error || 'We could not work out delivery for that location. Please try again.'; quoteSuggestions = Array.isArray(data.suggestions) ? data.suggestions : []; }
      else { quote = Object.assign({}, data, { key: key }); quoteError = ''; }
    } catch (e) {
      if (seq !== quoteSeq) return;
      quote = null; quoteError = 'Could not reach the store. Check your connection and tap Check again.';
    } finally {
      if (seq === quoteSeq) { quoteBusy = false; renderDelivery(); renderFooter(); }
    }
  }

  /* ---------- cart actions ---------- */
  function changed() { saveCart(); render(); }

  function add(p, size, color) {
    if (!p || !size) return;
    color = String(color || '').trim();
    if (Array.isArray(p.colorOptions) && p.colorOptions.length && p.colorOptions.indexOf(color) === -1) { opts.toast('Choose an available colour.'); return; }
    var found = cart.find(function (x) { return x.id === p.id && x.size === size && (x.color || '') === (color || ''); });
    if (found) { if (found.qty >= MAX_QTY) { opts.toast('Maximum ' + MAX_QTY + ' per style and size.'); open(); return; } found.qty++; }
    else cart.push({ id: p.id, size: String(size), color: color, qty: 1 });
    changed(); open();
  }

  function removeAt(i) {
    var item = cart[i]; if (!item) return;
    var p = (opts.getProducts() || []).find(function (x) { return x.id === item.id; });
    cart.splice(i, 1); lastRemoved = { item: item, index: i, name: p ? p.name : 'Item' };
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { lastRemoved = null; renderUndo(); }, 8000);
    changed();
  }

  function undoRemove() {
    if (!lastRemoved) return;
    var lr = lastRemoved; lastRemoved = null; clearTimeout(toastTimer);
    var existing = cart.find(function (x) { return x.id === lr.item.id && x.size === lr.item.size && (x.color || '') === (lr.item.color || ''); });
    if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + lr.item.qty); else cart.splice(Math.min(lr.index, cart.length), 0, lr.item);
    changed();
  }

  function reconcile() {
    if (!ready) return;
    var products = opts.getProducts() || []; var before = cart.length;
    cart = cart.filter(function (l) {
      var p = products.find(function (x) { return x.id === l.id; });
      return p && Array.isArray(p.sizes) && p.sizes.map(String).indexOf(l.size) !== -1 && (!Array.isArray(p.colorOptions) || !p.colorOptions.length || p.colorOptions.indexOf(l.color) !== -1);
    });
    var removed = before - cart.length;
    if (removed > 0) {
      saveCart();
      noteText = removed === 1 ? 'One item in your cart is no longer available and was removed.' : removed + ' items in your cart are no longer available and were removed.';
    }
  }

  /* ---------- open / close ---------- */
  function open() {
    $('overlay') && $('overlay').classList.add('show');
    var d = $('cartDrawer'); d.classList.add('open'); d.setAttribute('aria-hidden', 'false');
    document.body.classList.add('locked');
    var c = $('closeCart'); if (c) c.focus();
  }
  function close() {
    $('overlay') && $('overlay').classList.remove('show');
    var d = $('cartDrawer'); d.classList.remove('open'); d.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('locked');
    var o = $('openCart'); if (o) o.focus();
  }

  /* ---------- checkout ---------- */
  async function checkout(event) {
    event.preventDefault();
    var form = $('checkoutForm'), err = $('checkoutError');
    err.textContent = '';
    if (paying) return;
    if (!form.reportValidity()) return;
    if (!quoteValid()) {
      err.textContent = 'Confirming your delivery price first…';
      await requestQuote();
      if (!quoteValid()) { err.textContent = 'We need a valid delivery location before payment. Choose one from the list above.'; return; }
      err.textContent = '';
    }
    paying = true; renderFooter();
    try {
      var payload = { name: val('customerName'), phone: val('customerPhone'), email: val('customerEmail'), address: val('customerAddress'), state: val('customerState'), city: val('customerCity'), promoCode: appliedPromo, items: cart.map(function (l) { return { id: l.id, size: l.size, color: l.color, qty: l.qty }; }) };
      var response = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      var data = await response.json().catch(function () { return {}; });
      if (!response.ok) {
        if (response.status === 422) { quote = null; quoteError = data.error || ''; quoteSuggestions = data.suggestions || []; attemptedKey = currentKey(); }
        throw new Error(data.error || 'Payment could not start. Please try again.');
      }
      if (!data.url || !/^https:\/\/checkout\.paystack\.com\//.test(data.url)) throw new Error('We could not confirm a secure Paystack payment link. Please try again.');
      saveCustomer();
      window.location.assign(data.url);
    } catch (e) {
      err.textContent = e.message || 'Check your connection and try again.';
      paying = false; renderDelivery(); renderFooter();
    }
  }

  async function applyPromo() {
    var input = $('promoCode'), msgEl = $('promoMessage'), btn = $('applyPromo');
    var code = input.value.trim().toUpperCase();
    if (!code) { promoFeedback = 'Enter a promo code first.'; msgEl.textContent = promoFeedback; return; }
    btn.disabled = true;
    try {
      var r = await fetch('/api/promo/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code }) });
      var d = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(d.error || 'Promo code could not be applied.');
      appliedPromo = code; promoFeedback = d.message || 'Promo code applied.';
    } catch (e) { appliedPromo = ''; promoFeedback = e.message; }
    finally { btn.disabled = false; }
    msgEl.textContent = promoFeedback;
    renderFreeShip(); renderFooter(); if (val('customerState')) requestQuote();
  }

  /* ---------- events ---------- */
  function bind() {
    var openBtn = $('openCart'); if (openBtn) openBtn.addEventListener('click', open);
    $('closeCart').addEventListener('click', close);
    var ov = $('overlay'); if (ov) ov.addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('cartDrawer').classList.contains('open')) close(); });

    $('cartBody').addEventListener('click', function (e) {
      var t = e.target;
      if (t.id === 'continueShopping') { close(); var c = $('collection'); if (c) c.scrollIntoView({ behavior: 'smooth' }); return; }
      if (t.id === 'undoRemove') { undoRemove(); return; }
      if (t.id === 'dismissNote') { noteText = ''; renderNote(); return; }
      if (t.id === 'checkDelivery') { attemptedKey = ''; requestQuote(); return; }
      if (t.id === 'applyPromo') { applyPromo(); return; }
      var chip = t.closest('[data-city]');
      if (chip) { var ci = $('customerCity'); ci.value = chip.dataset.city; saveCustomer(); attemptedKey = ''; requestQuote(); return; }
      var rm = t.closest('[data-remove]'); if (rm) { removeAt(Number(rm.dataset.remove)); return; }
      var q = t.closest('[data-qty]');
      if (q) {
        var i = Number(q.dataset.qty); var item = cart[i]; if (!item) return;
        var next = item.qty + Number(q.dataset.delta);
        if (next < 1) { removeAt(i); return; }
        if (next > MAX_QTY) { opts.toast('Maximum ' + MAX_QTY + ' per style and size.'); return; }
        item.qty = next; changed();
      }
    });

    var form = $('checkoutForm');
    $('cityChips').addEventListener('mousedown', function (e) { if (e.target.closest('[data-city]')) e.preventDefault(); });
    form.addEventListener('submit', checkout);
    form.addEventListener('input', function (e) {
      var id = e.target.id;
      if (id === 'customerCity' || id === 'customerState') { saveCustomer(); quote = null; attemptedKey = ''; if (id === 'customerState' && e.target.value !== 'Lagos') $('customerCity').value = ''; renderDelivery(); renderFooter(); scheduleQuote(450); }
      else if (id === 'promoCode') {
        if (appliedPromo && e.target.value.trim().toUpperCase() !== appliedPromo) { appliedPromo = ''; promoFeedback = ''; var pm = $('promoMessage'); if (pm) pm.textContent = ''; renderFreeShip(); renderDelivery(); renderFooter(); scheduleQuote(300); }
      } else if (id) saveCustomer();
    });
    form.addEventListener('change', function (e) { if (e.target.id === 'customerCity' || e.target.id === 'customerState') { attemptedKey = ''; requestQuote(); } });

    // Keep several open tabs in step with each other.
    window.addEventListener('storage', function (e) { if (e.key === CART_KEY) { loadCart(); render(); } });
  }

  /* ---------- public API ---------- */
  function init(options) {
    opts = Object.assign(opts, options || {});
    var style = document.createElement('style'); style.id = 'jsw-cart-css'; style.textContent = CSS; document.head.appendChild(style);
    $('cartDrawer').innerHTML = TEMPLATE;
    loadCart();
    var c = readCustomer();
    ['Name', 'Phone', 'Email', 'Address', 'City', 'State'].forEach(function (k) { var el = $('customer' + k); if (el && typeof c[k.toLowerCase()] === 'string') el.value = c[k.toLowerCase()]; });
    bind();
    render();
  }

  async function loadLocations() {
    try {
      var r = await fetch('/api/delivery/locations', { cache: 'no-store' });
      if (!r.ok) return;
      var d = await r.json();
      locations = (d.areas || []).map(function (x) { return { name: x.name, fee: x.fee, type: 'area' }; });
      states = (d.states || []).map(function (x) { return { name: x.name, fee: x.fee, type: 'state' }; });
      var stateSelect = $('customerState'); if (stateSelect) stateSelect.innerHTML = '<option value="">Choose your state</option>' + states.map(function (x) { return '<option value="' + esc(x.name) + '">' + esc(x.name) + '</option>'; }).join('');
      var citySelect = $('customerCity'); if (citySelect) citySelect.innerHTML = '<option value="">Choose your Lagos area</option>' + locations.map(function (x) { return '<option value="' + esc(x.name) + '">' + esc(x.name) + ' — ' + esc(money(x.fee)) + '</option>'; }).join('');
      var saved = readCustomer(); if (stateSelect && saved.state && states.some(function(x){return x.name===saved.state;})) stateSelect.value=saved.state; if(citySelect && saved.city && locations.some(function(x){return x.name===saved.city;})) citySelect.value=saved.city;
      renderDelivery(); renderFooter(); autoQuote();
    } catch (e) {}
  }

  function markReady(config) {
    var t = Number(config && config.freeShippingThreshold);
    freeThreshold = Number.isFinite(t) && t > 0 ? t : 0;
    ready = true;
    lastSig = JSON.stringify((opts.getProducts() || []).map(function (p) { return [p.id, p.price, p.name, p.image, p.sizes, p.colorOptions, p.sizePrices]; }));
    reconcile();
    render();
    loadLocations();
  }

  var lastSig = '';
  function refresh() {
    if (!ready) return;
    var sig = JSON.stringify((opts.getProducts() || []).map(function (p) { return [p.id, p.price, p.name, p.image, p.sizes, p.sizePrices]; }));
    if (sig === lastSig) return;
    lastSig = sig; reconcile(); render();
  }
  function clear() { cart = []; saveCart(); quote = null; quoteError = ''; attemptedKey = ''; render(); }

  window.JSWCart = { init: init, ready: markReady, refresh: refresh, add: add, clear: clear, open: open, close: close };
})();
