/* JSW custom designer: shared renderer + offline idea parser.
   Used by the storefront (index.html) and the admin dashboard (admin.html). */
(function (root) {
  'use strict';

  const STYLES = {
    'platform-slipper': 'Platform slipper',
    'slide': 'Men’s slide',
    'sandal': 'Sandal',
    'flat-slipper': 'Flat slipper',
    'closed-shoe': 'Closed shoe'
  };
  const MATERIALS = { leather: 'Leather', suede: 'Suede', patent: 'Patent leather', canvas: 'Canvas', raffia: 'Woven raffia' };
  const SOLES = { chunky: 'Chunky platform', standard: 'Standard', flat: 'Flat' };
  const STRAPS = { wide: 'Wide band', twin: 'Twin bands', cross: 'Cross straps' };
  const DETAILS = { stitch: 'Contrast stitching', studs: 'Gold studs', beads: 'Beads', braid: 'Braided weave', buckle: 'Buckle', bow: 'Bow' };
  const SIZES = ['36','37','38','39','40','41','42','43','44','45','46'];

  const SWATCHES = [
    ['#1c1c1c', 'Black'], ['#f4f1ea', 'White'], ['#b8a48d', 'Tan'], ['#7a4a2b', 'Brown'],
    ['#d9c7a3', 'Beige'], ['#8c1c2b', 'Burgundy'], ['#c0392b', 'Red'], ['#e67e22', 'Orange'],
    ['#e8c547', 'Yellow'], ['#59634b', 'Olive'], ['#2f6b4f', 'Green'], ['#2c4a7a', 'Navy'],
    ['#6aa3d8', 'Sky blue'], ['#e58fb0', 'Pink'], ['#7d5ba6', 'Purple'], ['#9a9a96', 'Grey']
  ];

  const COLOUR_WORDS = {
    black: '#1c1c1c', white: '#f4f1ea', cream: '#efe6d2', ivory: '#efe6d2', tan: '#b8a48d', camel: '#b98c5a',
    brown: '#7a4a2b', chocolate: '#4b2e1e', beige: '#d9c7a3', nude: '#e2c3a8', burgundy: '#8c1c2b', wine: '#8c1c2b',
    maroon: '#6d1a2a', red: '#c0392b', orange: '#e67e22', yellow: '#e8c547', mustard: '#c9a227', olive: '#59634b',
    green: '#2f6b4f', emerald: '#1f7a55', navy: '#2c4a7a', blue: '#2f6fb5', sky: '#6aa3d8', pink: '#e58fb0',
    purple: '#7d5ba6', lilac: '#b7a3d6', grey: '#9a9a96', gray: '#9a9a96', silver: '#c4c6c8', gold: '#c9a24a',
    teal: '#1f7a7a', turquoise: '#2bb3a9', lemon: '#f0e26b'
  };

  const DEFAULT_SPEC = {
    style: 'platform-slipper', material: 'leather', upper: '#b8a48d', sole: '#f4f1ea', accent: '#c9a24a',
    soleType: 'chunky', strap: 'wide', details: [], size: '40', idea: ''
  };

  const clampHex = (v, fb) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : fb);
  function normalise(raw) {
    const s = Object.assign({}, DEFAULT_SPEC, raw || {});
    return {
      style: STYLES[s.style] ? s.style : DEFAULT_SPEC.style,
      material: MATERIALS[s.material] ? s.material : DEFAULT_SPEC.material,
      upper: clampHex(s.upper, DEFAULT_SPEC.upper),
      sole: clampHex(s.sole, DEFAULT_SPEC.sole),
      accent: clampHex(s.accent, DEFAULT_SPEC.accent),
      soleType: SOLES[s.soleType] ? s.soleType : DEFAULT_SPEC.soleType,
      strap: STRAPS[s.strap] ? s.strap : DEFAULT_SPEC.strap,
      details: Array.isArray(s.details) ? [...new Set(s.details.filter(d => DETAILS[d]))].slice(0, 6) : [],
      size: SIZES.includes(String(s.size)) ? String(s.size) : DEFAULT_SPEC.size,
      idea: typeof s.idea === 'string' ? s.idea.slice(0, 1200) : ''
    };
  }

  /* ---------- colour helpers ---------- */
  function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbToHex(r, g, b) { return '#' + [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join(''); }
  function shade(hex, amt) { // amt -1..1 (negative darkens)
    const [r, g, b] = hexToRgb(hex);
    const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    return rgbToHex(r + (t - r) * p, g + (t - g) * p, b + (t - b) * p);
  }
  function luminance(hex) { const [r, g, b] = hexToRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
  function colourName(hex) {
    const [r, g, b] = hexToRgb(hex); let best = null, bd = 1e9;
    SWATCHES.concat([['#c9a24a', 'Gold'], ['#c4c6c8', 'Silver']]).forEach(([h, n]) => {
      const [r2, g2, b2] = hexToRgb(h); const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
      if (d < bd) { bd = d; best = n; }
    });
    return best;
  }

  /* ---------- geometry ---------- */
  // Side view, toe to the right, ground at y = 310.
  function geometry(spec) {
    const ground = 310;
    let t = { chunky: 52, standard: 26, flat: 13 }[spec.soleType];
    if (spec.style === 'slide' && spec.soleType === 'chunky') t = 44;
    const y0 = ground - t; // top of the sole
    const heelX = 96, toeX = 524;
    const sole = `M${heelX} ${y0 - 2} Q${heelX - 12} ${y0 + t * 0.55} ${heelX + 4} ${ground - 2} Q${heelX + 6} ${ground} ${heelX + 22} ${ground} L${toeX - 36} ${ground} Q${toeX + 14} ${ground} ${toeX + 18} ${y0 + t * 0.45} Q${toeX + 20} ${y0 - 6} ${toeX - 6} ${y0 - 8} L${heelX} ${y0 - 2}Z`;
    const footbedTop = y0 - 12;
    const footbed = `M${heelX + 2} ${y0 - 2} Q${heelX + 4} ${footbedTop + 2} ${heelX + 34} ${footbedTop} L${toeX - 14} ${footbedTop - 4} Q${toeX + 14} ${footbedTop - 4} ${toeX + 12} ${y0 - 8} L${heelX + 2} ${y0 - 2}Z`;
    return { ground, t, y0, heelX, toeX, sole, footbed, fbTop: footbedTop };
  }

  // Each style returns { upperPaths:[d...], track:d (centre line for studs/beads), anchor:{x,y,r}, extra:'svg', lace:bool }
  function upperFor(spec, g) {
    const y0 = g.y0, fb = g.fbTop;
    const style = spec.style, strap = spec.strap;
    const bands = (x1, x2, h, peak) => { // a vamp band over the instep between x1 and x2
      const top = fb - h;
      return `M${x1} ${fb + 2} Q${x1 + 6} ${top + 14} ${x1 + (x2 - x1) * 0.35} ${top + 2} Q${x1 + (x2 - x1) * 0.62} ${top - peak} ${x2 - 14} ${top + 14} Q${x2 + 6} ${fb - 16} ${x2 + 4} ${fb + 2}Z`;
    };
    const diag = (x1, y1, x2, y2, w) => { // a diagonal strap as a quad
      const dx = y2 - y1, dy = x1 - x2, len = Math.hypot(dx, dy) || 1, ox = (dx / len) * (w / 2), oy = (dy / len) * (w / 2);
      return `M${x1 - ox} ${y1 - oy} L${x2 - ox} ${y2 - oy} L${x2 + ox} ${y2 + oy} L${x1 + ox} ${y1 + oy}Z`;
    };

    if (style === 'closed-shoe') {
      const top = y0 - 118;
      const body = `M${g.heelX + 2} ${y0 - 4} L${g.heelX + 4} ${top + 26} Q${g.heelX + 8} ${top - 6} ${g.heelX + 46} ${top - 2} L${g.heelX + 112} ${top + 4} Q${g.heelX + 160} ${top - 14} ${g.heelX + 210} ${top + 8} Q${g.heelX + 262} ${top + 30} ${g.heelX + 330} ${y0 - 54} Q${g.toeX - g.heelX + 90} ${y0 - 52} ${g.toeX + 12} ${y0 - 24} Q${g.toeX + 18} ${y0 - 12} ${g.toeX + 8} ${y0 - 8} L${g.heelX + 2} ${y0 - 4}Z`;
      const tongue = `M${g.heelX + 128} ${top + 4} Q${g.heelX + 170} ${top - 30} ${g.heelX + 214} ${top - 10} Q${g.heelX + 252} ${top + 12} ${g.heelX + 292} ${top + 56} Q${g.heelX + 232} ${top + 36} ${g.heelX + 160} ${top + 22}Z`;
      const toecap = `M${g.heelX + 318} ${y0 - 58} Q${g.heelX + 380} ${y0 - 54} ${g.toeX + 12} ${y0 - 24} Q${g.toeX + 18} ${y0 - 12} ${g.toeX + 8} ${y0 - 8} L${g.heelX + 340} ${y0 - 8} Q${g.heelX + 326} ${y0 - 30} ${g.heelX + 318} ${y0 - 58}Z`;
      const lace = [0, 1, 2, 3].map(i => { const x = g.heelX + 166 + i * 34, y = top + 4 + i * 14; return `<path d="M${x - 11} ${y + 7} L${x + 13} ${y - 3}" stroke="#f4f1ea" stroke-width="3.6" stroke-linecap="round"/><circle cx="${x}" cy="${y + 2}" r="3.2" fill="#14140f" opacity=".6"/>`; }).join('');
      const eyelets = '', laces = lace;
      return {
        upperPaths: [body, tongue, toecap], mainIdx: 0,
        track: `M${g.heelX + 56} ${y0 - 46} Q${g.heelX + 190} ${y0 - 70} ${g.heelX + 306} ${y0 - 34}`,
        anchor: { x: g.heelX + 56, y: top + 52, r: 16 }, extraBelow: '', extraAbove: eyelets + laces, openBack: false
      };
    }

    if (style === 'sandal') {
      const ankleTop = y0 - 124;
      const heelStrap = `M${g.heelX + 6} ${fb + 2} Q${g.heelX - 2} ${ankleTop + 30} ${g.heelX + 26} ${ankleTop + 6} L${g.heelX + 112} ${ankleTop} L${g.heelX + 112} ${ankleTop + 20} L${g.heelX + 46} ${ankleTop + 26} Q${g.heelX + 28} ${ankleTop + 50} ${g.heelX + 32} ${fb + 2}Z`;
      const strapFront = `M${g.heelX + 112} ${ankleTop} Q${g.heelX + 164} ${ankleTop + 20} ${g.heelX + 192} ${fb - 6} L${g.heelX + 168} ${fb - 2} Q${g.heelX + 148} ${ankleTop + 40} ${g.heelX + 112} ${ankleTop + 20}Z`;
      const vamp = strap === 'twin'
        ? [bands(290, 370, 70, 8), bands(392, 470, 60, 6)]
        : strap === 'cross' ? [diag(292, fb + 10, 420, fb - 64, 22), diag(292, fb - 64, 420, fb + 10, 22), bands(446, 494, 42, 4)]
        : [bands(290, 478, 74, 10)];
      return {
        upperPaths: [heelStrap, strapFront].concat(vamp), mainIdx: 2,
        track: `M306 ${fb - 34} Q384 ${fb - 92} 464 ${fb - 38}`,
        anchor: { x: 384, y: fb - 56, r: 15 }, extraBelow: '', extraAbove: '', openBack: true
      };
    }

    // slippers & slides
    const wide = style === 'slide';
    const x1 = wide ? 246 : 284, x2 = wide ? 514 : 510, h = wide ? 96 : 84;
    let paths;
    if (strap === 'twin') paths = [bands(x1, x1 + (x2 - x1) * 0.46, h - 6, 8), bands(x1 + (x2 - x1) * 0.54, x2, h - 14, 6)];
    else if (strap === 'cross') paths = [diag(x1 + 6, fb + 14, x2 - 14, fb - h + 14, 30), diag(x1 + 6, fb - h + 14, x2 - 14, fb + 14, 30)];
    else paths = [bands(x1, x2, h, 12)];
    return {
      upperPaths: paths, mainIdx: 0,
      track: `M${x1 + 28} ${fb - h * 0.45} Q${(x1 + x2) / 2} ${fb - h - 6} ${x2 - 30} ${fb - h * 0.4}`,
      anchor: { x: (x1 + x2) / 2 - 8, y: fb - h * 0.62, r: wide ? 18 : 16 }, extraBelow: '', extraAbove: '', openBack: true
    };
  }

  /* ---------- SVG assembly ---------- */
  let uid = 0;
  function render(input, opts) {
    opts = opts || {};
    const spec = normalise(input);
    const id = 'jd' + (++uid);
    const g = geometry(spec);
    const u = upperFor(spec, g);
    const up = spec.upper, upD = shade(up, -0.28), upL = shade(up, 0.28);
    const so = spec.sole, soD = shade(so, -0.24), soL = shade(so, 0.2);
    const ac = spec.accent;
    const fbCol = luminance(so) > 0.55 ? shade(so, -0.06) : shade(so, 0.16);
    const outline = luminance(up) < 0.18 ? '#0e0e0c' : '#2b2c27';
    const scale = 0.92 + (SIZES.indexOf(spec.size)) * 0.016;
    const upperD = u.upperPaths.join(' ');
    const mainD = u.upperPaths[u.mainIdx];

    const defs = `
      <linearGradient id="${id}-ug" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${upL}"/><stop offset=".5" stop-color="${up}"/><stop offset="1" stop-color="${upD}"/></linearGradient>
      <linearGradient id="${id}-sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${soL}"/><stop offset=".55" stop-color="${so}"/><stop offset="1" stop-color="${soD}"/></linearGradient>
      <radialGradient id="${id}-gold" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="${ac}"/><stop offset="1" stop-color="${shade(ac, -0.45)}"/></radialGradient>
      <clipPath id="${id}-clip"><path d="${upperD}"/></clipPath>
      <clipPath id="${id}-above"><rect x="0" y="0" width="640" height="${g.y0 - 3}"/></clipPath>
      <filter id="${id}-noise" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 0"/></filter>
      <filter id="${id}-blur" x="-10%" y="-10%" width="120%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>
      <pattern id="${id}-weave" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 0H8M0 4H8" stroke="#000" stroke-opacity=".16" stroke-width="1.4"/><path d="M0 0V8M4 0V8" stroke="#fff" stroke-opacity=".2" stroke-width="1.4"/></pattern>
      <pattern id="${id}-raffia" width="14" height="10" patternUnits="userSpaceOnUse"><path d="M0 2.5Q3.5 0 7 2.5T14 2.5M0 7.5Q3.5 5 7 7.5T14 7.5" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="1.6"/><path d="M0 5Q3.5 2.5 7 5T14 5" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.2"/></pattern>
      <pattern id="${id}-braid" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-8)"><path d="M0 0L7 7L0 14M7 0L14 7L7 14" fill="none" stroke="${upD}" stroke-width="3.4"/><path d="M0 0L7 7L0 14M7 0L14 7L7 14" fill="none" stroke="${upL}" stroke-width="1.4"/></pattern>`;

    // material overlays (clipped to the upper)
    let material = '';
    if (spec.material === 'suede') {
      material = `<rect x="0" y="0" width="640" height="340" filter="url(#${id}-noise)" opacity=".5"/><rect x="0" y="0" width="640" height="340" fill="${up}" opacity=".18"/>`;
    } else if (spec.material === 'canvas') {
      material = `<rect x="0" y="0" width="640" height="340" fill="url(#${id}-weave)"/>`;
    } else if (spec.material === 'raffia') {
      material = `<rect x="0" y="0" width="640" height="340" fill="url(#${id}-raffia)"/>`;
    } else if (spec.material === 'patent') {
      material = `<path d="M0 ${g.fbTop - 110} L640 ${g.fbTop - 150} L640 ${g.fbTop - 96} L0 ${g.fbTop - 60}Z" fill="#fff" opacity=".42" filter="url(#${id}-blur)"/><path d="M300 ${g.fbTop - 30} L520 ${g.fbTop - 40}" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/>`;
    } else { // leather
      material = `<path d="M240 ${g.fbTop - 12} Q360 ${g.fbTop - 120} 520 ${g.fbTop - 34}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="12" stroke-linecap="round" filter="url(#${id}-blur)"/>`;
    }

    // detail overlays
    const has = d => spec.details.includes(d);
    let detail = '';
    const trackId = `${id}-track`;
    const trackPath = `<path id="${trackId}" d="${u.track}" fill="none" stroke="none"/>`;
    const points = (n) => { // sample a single quadratic curve "M x y Q cx cy x2 y2" with no DOM needed
      const m = u.track.match(/-?\d+(?:\.\d+)?/g).map(Number); if (m.length < 6) return [];
      const [x0, y0_, cx, cy, x1, y1] = m, out = [];
      for (let i = 0; i < n; i++) { const t = 0.06 + 0.88 * (n === 1 ? .5 : i / (n - 1)), a = (1 - t) ** 2, b = 2 * (1 - t) * t, c = t * t; out.push([a * x0 + b * cx + c * x1, a * y0_ + b * cy + c * y1]); }
      return out;
    };
    if (has('braid')) detail += `<path d="${mainD}" fill="url(#${id}-braid)"/>`;
    if (has('stitch')) detail += `<path d="${upperD}" fill="none" stroke="${luminance(up) > 0.5 ? '#3a3a34' : '#f4f1ea'}" stroke-opacity=".85" stroke-width="2" stroke-dasharray="5 6" stroke-linecap="round" transform="translate(${u.anchor.x} ${u.anchor.y}) scale(.93) translate(${-u.anchor.x} ${-u.anchor.y})"/>`;
    if (has('studs')) detail += points(spec.style === 'closed-shoe' ? 6 : 7).map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.2" fill="url(#${id}-gold)" stroke="${shade(ac, -0.5)}" stroke-width="1"/><circle cx="${(x - 1.6).toFixed(1)}" cy="${(y - 1.8).toFixed(1)}" r="1.4" fill="#fff" opacity=".8"/>`).join('');
    if (has('beads')) {
      const cols = [ac, '#f4f1ea', shade(ac, -0.35)];
      detail += points(9).map(([x, y], i) => `<circle cx="${x.toFixed(1)}" cy="${(y + (i % 2 ? 7 : -3)).toFixed(1)}" r="4.4" fill="${cols[i % 3]}" stroke="#2b2c27" stroke-opacity=".6" stroke-width="1"/><circle cx="${(x - 1.2).toFixed(1)}" cy="${(y + (i % 2 ? 5.8 : -4.2)).toFixed(1)}" r="1.2" fill="#fff" opacity=".7"/>`).join('');
    }
    if (has('buckle')) {
      const { x, y } = u.anchor;
      detail += `<g transform="translate(${x} ${y})"><rect x="-13" y="-11" width="26" height="22" rx="4" fill="none" stroke="url(#${id}-gold)" stroke-width="5"/><rect x="-1.6" y="-11" width="3.2" height="22" fill="url(#${id}-gold)"/><rect x="-13" y="-11" width="26" height="22" rx="4" fill="none" stroke="${shade(ac, -0.5)}" stroke-width=".8"/></g>`;
    }
    const bow = has('bow') ? (() => {
      const { x, y } = u.anchor, c = ac, d = shade(ac, -0.3);
      return `<g transform="translate(${x + (has('buckle') ? 0 : 0)} ${y - (has('buckle') ? 30 : 6)})"><path d="M0 0 C-14 -16 -34 -12 -32 2 C-31 14 -12 12 0 0Z" fill="${c}" stroke="${d}" stroke-width="1.6"/><path d="M0 0 C14 -16 34 -12 32 2 C31 14 12 12 0 0Z" fill="${c}" stroke="${d}" stroke-width="1.6"/><path d="M-22 -2Q-12 -5 -5 -1M22 -2Q12 -5 5 -1" stroke="${d}" stroke-width="1.2" fill="none" opacity=".7"/><rect x="-6" y="-6" width="12" height="12" rx="4" fill="${shade(c, 0.12)}" stroke="${d}" stroke-width="1.6"/></g>`;
    })() : '';

    // outline helper for upper (inside clip we draw soft inner shadow)
    const innerShadow = `<path d="${upperD}" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="10" transform="translate(0 4)"/>`;

    const topLace = u.extraAbove || '';

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" role="img" aria-label="${esc(describe(spec))}" class="jd-svg" data-id="${id}">
  <defs>${defs}</defs>
  <ellipse cx="320" cy="${g.ground + 14}" rx="${230 * scale}" ry="14" fill="#1b1c18" opacity=".16" filter="url(#${id}-blur)"/>
  <g transform="translate(320 ${g.ground}) scale(${scale}) translate(-320 ${-g.ground})" stroke-linejoin="round" stroke-linecap="round">
    <path d="${g.sole}" fill="url(#${id}-sg)" stroke="${outline}" stroke-width="3"/>
    <path d="M${g.heelX + 8} ${g.y0 + g.t * 0.5} Q320 ${g.y0 + g.t * 0.58} ${g.toeX + 6} ${g.y0 + g.t * 0.42}" fill="none" stroke="${soD}" stroke-opacity=".55" stroke-width="2"/>
    ${g.t > 30 ? `<path d="M${g.heelX + 20} ${g.ground - 9} L${g.toeX - 40} ${g.ground - 9}" stroke="#000" stroke-opacity=".12" stroke-width="2" stroke-dasharray="2 9"/>` : ''}
    <path d="${g.footbed}" fill="${fbCol}" stroke="${outline}" stroke-width="2.4"/>
    <g clip-path="url(#${id}-above)">
      <path d="${upperD}" fill="url(#${id}-ug)" stroke="${outline}" stroke-width="3"/>
      <g clip-path="url(#${id}-clip)">${material}${innerShadow}${detail}</g>
      <path d="${upperD}" fill="none" stroke="${outline}" stroke-width="3"/>
    </g>
    ${topLace}${bow}${trackPath}
  </g>
</svg>`;
    return svg;
  }

  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function describe(spec) {
    spec = normalise(spec);
    const bits = [colourName(spec.upper) + ' ' + MATERIALS[spec.material].toLowerCase() + ' ' + STYLES[spec.style].toLowerCase(), SOLES[spec.soleType].toLowerCase() + ' sole in ' + colourName(spec.sole).toLowerCase()];
    if (spec.details.length) bits.push('with ' + spec.details.map(d => DETAILS[d].toLowerCase()).join(', '));
    return bits.join(', ') + ', size EU ' + spec.size;
  }

  /* ---------- offline idea parser (fallback when AI is unavailable) ---------- */
  function parseIdea(text) {
    const t = ' ' + String(text || '').toLowerCase().replace(/[^a-z0-9#\s-]/g, ' ') + ' ';
    const spec = Object.assign({}, DEFAULT_SPEC, { details: [], idea: String(text || '').slice(0, 1200) });
    const has = (...w) => w.some(x => t.includes(' ' + x));
    if (has('slide')) spec.style = 'slide';
    else if (has('sandal', 'gladiator', 'ankle strap')) spec.style = 'sandal';
    else if (has('sneaker', 'shoe', 'loafer', 'trainer', 'lace', 'boot')) spec.style = 'closed-shoe';
    else if (has('flat slipper', 'flat slippers', 'palm', 'house slipper')) spec.style = 'flat-slipper';
    else spec.style = 'platform-slipper';

    if (has('suede')) spec.material = 'suede';
    else if (has('patent', 'glossy', 'shiny')) spec.material = 'patent';
    else if (has('canvas', 'fabric', 'ankara', 'cotton', 'denim')) spec.material = 'canvas';
    else if (has('raffia', 'woven', 'straw', 'rattan')) spec.material = 'raffia';
    else spec.material = 'leather';

    if (has('chunky', 'platform', 'thick', 'high sole', 'tall sole')) spec.soleType = 'chunky';
    else if (has('flat', 'thin sole', 'minimal sole')) spec.soleType = 'flat';
    else if (spec.style === 'platform-slipper') spec.soleType = 'chunky';
    else spec.soleType = 'standard';
    if (spec.style === 'flat-slipper') spec.soleType = 'flat';

    if (has('cross', 'x strap', 'criss')) spec.strap = 'cross';
    else if (has('two strap', 'twin', 'double strap', 'two band')) spec.strap = 'twin';

    const found = [];
    Object.keys(COLOUR_WORDS).forEach(w => { const m = t.indexOf(' ' + w); if (m > -1 && !(w === 'sky' && !has('sky blue'))) found.push([m, w]); });
    (String(text || '').match(/#[0-9a-fA-F]{6}\b/g) || []).forEach(h => found.push([t.indexOf(h.toLowerCase()), h]));
    found.sort((a, b) => a[0] - b[0]);
    const gold = found.find(f => f[1] === 'gold' || f[1] === 'silver');
    const main = found.filter(f => f !== gold);
    const solePhrase = /(sole|soles|bottom)/.test(t);
    if (main[0]) spec.upper = main[0][1][0] === '#' ? main[0][1] : COLOUR_WORDS[main[0][1]];
    if (main[1]) { const c = main[1][1][0] === '#' ? main[1][1] : COLOUR_WORDS[main[1][1]]; if (solePhrase) spec.sole = c; else spec.accent = c; }
    if (!main[1]) spec.sole = luminance(spec.upper) < 0.3 ? '#f4f1ea' : shade(spec.upper, 0.55);
    if (gold) spec.accent = COLOUR_WORDS[gold[1]];

    if (has('stud', 'gold detail', 'gold accent', 'gold ')) spec.details.push('studs');
    if (has('bead', 'pearl')) spec.details.push('beads');
    if (has('braid', 'plait', 'weave')) spec.details.push('braid');
    if (has('buckle')) spec.details.push('buckle');
    if (has('bow', 'ribbon')) spec.details.push('bow');
    if (has('stitch')) spec.details.push('stitch');

    const sz = t.match(/\b(?:size|eu|sz)\s*(3[6-9]|4[0-6])\b/);
    if (sz) spec.size = sz[1];
    return normalise(spec);
  }

  root.JSWDesigner = { STYLES, MATERIALS, SOLES, STRAPS, DETAILS, SIZES, SWATCHES, normalise, render, describe, parseIdea, colourName, DEFAULT_SPEC };
})(typeof window !== 'undefined' ? window : globalThis);
