/**
 * Generates the OFFLINE demonstration catalogue (CATALOGUE_SOURCE=sample and
 * the test suite). The normal catalogue is synced live from brand stores.
 *   - database/sample/catalogue.json   products for the six fictional brands
 *   - server/public/catalogue/*.png     flat garment illustrations (front/back)
 *   - database/sample-feeds/*.csv|json  feeds with valid and invalid rows for
 *                                       demonstrating the admin import (UC-09)
 *
 * Output is deterministic (seeded random numbers), so re-running it gives the
 * same files. Run with: npm run catalogue:generate
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(here, '..');
const REPO_ROOT = path.resolve(SERVER_ROOT, '..');
const IMAGE_DIR = path.join(SERVER_ROOT, 'public', 'catalogue');
const DATABASE_DIR = path.join(REPO_ROOT, 'database');
const FEED_DIR = path.join(DATABASE_DIR, 'sample-feeds');

// ------------------------------------------------------------------ random

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = mulberry32(20261125);
const pick = (items) => items[Math.floor(random() * items.length)];
const between = (min, max) => min + Math.floor(random() * (max - min + 1));

// ------------------------------------------------------------------ colour

const COLOURS = {
  Black: '#232323',
  White: '#F4F2EC',
  Navy: '#24304D',
  Grey: '#8C8F94',
  Beige: '#D9C6A8',
  Olive: '#6B7046',
  Maroon: '#6E2635',
  'Sky Blue': '#8DB7D6',
  Mustard: '#D2A23C',
  Pink: '#E6A9B6',
  Green: '#2F6A4F',
  Denim: '#47668C',
  Brown: '#7A5338',
  Red: '#B3352F',
  Lavender: '#B4A5D4',
  Cream: '#EFE6D2',
  Teal: '#2D7377',
  Rust: '#B05A2E',
};

function shade(hex, amount) {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (value) => {
    const target = amount < 0 ? 0 : 255;
    return Math.round(value + (target - value) * Math.abs(amount));
  };
  const r = channel((n >> 16) & 255);
  const g = channel((n >> 8) & 255);
  const b = channel(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

// --------------------------------------------------------------- garments
// Each garment returns its outline path and front/back detail layers in a
// 600 x 750 canvas. Details use the darker "line" colour.

const SHAPES = {
  tee: () => ({
    body: 'M 228 118 Q 300 172 372 118 L 470 168 L 522 268 L 452 302 L 420 262 L 420 640 L 180 640 L 180 262 L 148 302 L 78 268 L 130 168 Z',
    front: (c) => `
      <path d="M 228 118 Q 300 172 372 118" fill="none" stroke="${c.line}" stroke-width="10" stroke-linecap="round"/>
      <path d="M 92 254 L 160 286 M 508 254 L 440 286 M 180 622 L 420 622" stroke="${c.line}" stroke-width="3" fill="none"/>`,
    back: (c) => `
      <path d="M 228 118 Q 300 140 372 118" fill="none" stroke="${c.line}" stroke-width="9" stroke-linecap="round"/>
      <path d="M 92 254 L 160 286 M 508 254 L 440 286 M 180 622 L 420 622" stroke="${c.line}" stroke-width="3" fill="none"/>`,
  }),
  pocketTee: () => {
    const tee = SHAPES.tee();
    return { ...tee, front: (c) => `${tee.front(c)}<rect x="326" y="212" width="54" height="60" rx="4" fill="none" stroke="${c.line}" stroke-width="3"/>` };
  },
  shirt: () => ({
    body: 'M 232 112 L 268 104 L 300 128 L 332 104 L 368 112 L 470 160 L 530 520 L 478 534 L 418 290 L 418 650 L 182 650 L 182 290 L 122 534 L 70 520 L 130 160 Z',
    front: (c) => `
      <path d="M 300 128 L 300 650" stroke="${c.line}" stroke-width="3"/>
      ${[185, 245, 305, 365, 425, 485, 545, 605].map((y) => `<circle cx="300" cy="${y}" r="5" fill="${c.line}"/>`).join('')}
      <path d="M 268 104 L 300 128 L 284 170 L 250 124 Z M 332 104 L 300 128 L 316 170 L 350 124 Z" fill="${c.light}" stroke="${c.line}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M 78 500 L 128 512 M 522 500 L 472 512" stroke="${c.line}" stroke-width="3"/>
      <rect x="322" y="205" width="52" height="58" rx="3" fill="none" stroke="${c.line}" stroke-width="3"/>`,
    back: (c) => `
      <path d="M 182 205 Q 300 225 418 205" fill="none" stroke="${c.line}" stroke-width="3"/>
      <path d="M 268 104 Q 300 118 332 104" fill="none" stroke="${c.line}" stroke-width="6"/>
      <path d="M 78 500 L 128 512 M 522 500 L 472 512" stroke="${c.line}" stroke-width="3"/>`,
  }),
  polo: () => {
    const tee = SHAPES.tee();
    return {
      body: tee.body,
      front: (c) => `
        <path d="M 236 116 L 300 142 L 274 176 L 222 130 Z M 364 116 L 300 142 L 326 176 L 378 130 Z" fill="${c.light}" stroke="${c.line}" stroke-width="3" stroke-linejoin="round"/>
        <rect x="289" y="142" width="22" height="96" fill="none" stroke="${c.line}" stroke-width="3"/>
        ${[168, 196, 224].map((y) => `<circle cx="300" cy="${y}" r="4.5" fill="${c.line}"/>`).join('')}
        <path d="M 92 254 L 160 286 M 508 254 L 440 286 M 180 622 L 420 622" stroke="${c.line}" stroke-width="3" fill="none"/>`,
      back: tee.back,
    };
  },
  hoodie: () => ({
    under: 'M 232 150 C 214 46, 386 46, 368 150 Z',
    body: 'M 225 132 Q 300 168 375 132 L 466 166 L 526 526 L 470 541 L 415 300 L 415 642 L 185 642 L 185 300 L 130 541 L 74 526 L 134 166 Z',
    front: (c) => `
      <path d="M 248 134 Q 300 186 352 134" fill="none" stroke="${c.line}" stroke-width="6"/>
      <path d="M 282 160 L 276 238 M 318 160 L 324 238" stroke="${c.light}" stroke-width="5" stroke-linecap="round"/>
      <path d="M 222 462 L 378 462 L 408 568 L 192 568 Z" fill="none" stroke="${c.line}" stroke-width="3" stroke-linejoin="round"/>
      <rect x="185" y="614" width="230" height="28" fill="${c.dark}"/>`,
    back: (c) => `<rect x="185" y="614" width="230" height="28" fill="${c.dark}"/>`,
  }),
  sweatshirt: () => ({
    body: 'M 228 124 Q 300 168 372 124 L 466 164 L 526 526 L 470 541 L 415 300 L 415 642 L 185 642 L 185 300 L 130 541 L 74 526 L 134 164 Z',
    front: (c) => `
      <path d="M 228 124 Q 300 168 372 124" fill="none" stroke="${c.dark}" stroke-width="14" stroke-linecap="round"/>
      <rect x="185" y="614" width="230" height="28" fill="${c.dark}"/>
      <path d="M 266 300 h 68 M 276 318 h 48" stroke="${c.light}" stroke-width="6" stroke-linecap="round"/>`,
    back: (c) => `
      <path d="M 228 124 Q 300 146 372 124" fill="none" stroke="${c.dark}" stroke-width="12" stroke-linecap="round"/>
      <rect x="185" y="614" width="230" height="28" fill="${c.dark}"/>`,
  }),
  jacket: () => ({
    body: 'M 230 110 L 300 136 L 370 110 L 476 160 L 532 532 L 478 546 L 420 296 L 420 652 L 180 652 L 180 296 L 122 546 L 68 532 L 124 160 Z',
    front: (c) => `
      <path d="M 230 110 L 300 136 L 262 196 L 220 140 Z M 370 110 L 300 136 L 338 196 L 380 140 Z" fill="${c.dark}" stroke="${c.line}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M 300 136 L 300 652" stroke="${c.line}" stroke-width="4"/>
      <rect x="206" y="424" width="66" height="14" rx="3" fill="${c.dark}"/>
      <rect x="328" y="424" width="66" height="14" rx="3" fill="${c.dark}"/>
      <rect x="180" y="628" width="240" height="24" fill="${c.dark}"/>`,
    back: (c) => `
      <path d="M 230 110 Q 300 150 370 110" fill="none" stroke="${c.dark}" stroke-width="12"/>
      <rect x="180" y="628" width="240" height="24" fill="${c.dark}"/>`,
  }),
  jeans: () => ({
    body: 'M 200 108 L 400 108 L 426 662 L 318 662 L 302 300 L 298 300 L 282 662 L 174 662 Z',
    front: (c) => `
      <rect x="200" y="108" width="200" height="28" fill="${c.dark}"/>
      <path d="M 300 136 L 300 252 Q 296 270 280 276" fill="none" stroke="${c.line}" stroke-width="3"/>
      <path d="M 206 142 Q 246 160 262 136 M 394 142 Q 354 160 338 136" fill="none" stroke="${c.stitch}" stroke-width="3" stroke-dasharray="7 5"/>
      ${[222, 288, 378].map((x) => `<rect x="${x}" y="104" width="9" height="36" rx="2" fill="${c.line}"/>`).join('')}
      <path d="M 186 640 L 284 640 M 316 640 L 414 640" stroke="${c.stitch}" stroke-width="3" stroke-dasharray="7 5"/>`,
    back: (c) => `
      <rect x="200" y="108" width="200" height="28" fill="${c.dark}"/>
      <path d="M 220 176 h 64 v 70 l -32 14 l -32 -14 Z M 316 176 h 64 v 70 l -32 14 l -32 -14 Z" fill="none" stroke="${c.stitch}" stroke-width="3" stroke-dasharray="7 5"/>`,
  }),
  trousers: () => {
    const jeans = SHAPES.jeans();
    return {
      body: jeans.body,
      front: (c) => `
        <rect x="200" y="108" width="200" height="28" fill="${c.dark}"/>
        <path d="M 300 136 L 300 252" stroke="${c.line}" stroke-width="3"/>
        <path d="M 208 140 L 236 200 M 392 140 L 364 200" stroke="${c.line}" stroke-width="3"/>
        <path d="M 242 160 L 232 652 M 358 160 L 368 652" stroke="${c.light}" stroke-width="2"/>`,
      back: (c) => `
        <rect x="200" y="108" width="200" height="28" fill="${c.dark}"/>
        <path d="M 226 186 h 50 M 324 186 h 50" stroke="${c.line}" stroke-width="3"/>`,
    };
  },
  shorts: () => ({
    body: 'M 200 180 L 400 180 L 432 452 L 318 464 L 302 330 L 298 330 L 282 464 L 168 452 Z',
    front: (c) => `
      <rect x="200" y="180" width="200" height="26" fill="${c.dark}"/>
      <path d="M 300 206 L 300 300" stroke="${c.line}" stroke-width="3"/>
      <path d="M 208 212 Q 244 228 258 206 M 392 212 Q 356 228 342 206" fill="none" stroke="${c.line}" stroke-width="3"/>
      <path d="M 172 434 L 282 446 M 318 446 L 428 434" stroke="${c.line}" stroke-width="3"/>`,
    back: (c) => `
      <rect x="200" y="180" width="200" height="26" fill="${c.dark}"/>
      <path d="M 172 434 L 282 446 M 318 446 L 428 434" stroke="${c.line}" stroke-width="3"/>`,
  }),
  kurta: () => ({
    body: 'M 236 104 Q 300 140 364 104 L 456 150 L 506 474 L 460 484 L 410 272 L 410 640 L 432 704 L 168 704 L 190 640 L 190 272 L 140 484 L 94 474 L 144 150 Z',
    front: (c) => `
      <path d="M 236 104 Q 300 140 364 104" fill="none" stroke="${c.line}" stroke-width="5"/>
      <path d="M 300 124 L 300 236" stroke="${c.line}" stroke-width="3"/>
      ${[150, 180, 210].map((y) => `<circle cx="300" cy="${y}" r="4" fill="${c.stitch}"/>`).join('')}
      <path d="M 252 118 Q 300 164 348 118" fill="none" stroke="${c.stitch}" stroke-width="4" stroke-dasharray="3 6"/>
      <path d="M 174 684 L 426 684" stroke="${c.stitch}" stroke-width="5" stroke-dasharray="10 6"/>
      <path d="M 192 600 L 184 704 M 408 600 L 416 704" stroke="${c.line}" stroke-width="3"/>
      <path d="M 100 458 L 150 446 M 500 458 L 450 446" stroke="${c.stitch}" stroke-width="4" stroke-dasharray="3 6"/>`,
    back: (c) => `
      <path d="M 236 104 Q 300 122 364 104" fill="none" stroke="${c.line}" stroke-width="5"/>
      <path d="M 192 600 L 184 704 M 408 600 L 416 704" stroke="${c.line}" stroke-width="3"/>`,
  }),
  top: () => ({
    body: 'M 238 128 Q 300 172 362 128 L 430 150 L 472 222 L 426 248 L 404 216 L 398 330 Q 410 470 420 560 L 180 560 Q 190 470 202 330 L 196 216 L 174 248 L 128 222 L 170 150 Z',
    front: (c) => `
      <path d="M 238 128 Q 300 172 362 128" fill="none" stroke="${c.line}" stroke-width="6"/>
      <path d="M 202 330 Q 300 346 398 330" fill="none" stroke="${c.line}" stroke-width="3"/>
      <path d="M 140 214 L 186 238 M 460 214 L 414 238" stroke="${c.line}" stroke-width="3"/>`,
    back: (c) => `
      <path d="M 238 128 Q 300 148 362 128" fill="none" stroke="${c.line}" stroke-width="6"/>
      <path d="M 140 214 L 186 238 M 460 214 L 414 238" stroke="${c.line}" stroke-width="3"/>`,
  }),
  dress: () => ({
    body: 'M 246 110 Q 300 150 354 110 L 386 126 L 420 168 L 392 196 L 378 186 L 376 300 Q 466 560 494 682 L 106 682 Q 134 560 224 300 L 222 186 L 208 196 L 180 168 L 214 126 Z',
    front: (c) => `
      <path d="M 246 110 Q 300 150 354 110" fill="none" stroke="${c.line}" stroke-width="5"/>
      <path d="M 224 300 Q 300 318 376 300" fill="none" stroke="${c.dark}" stroke-width="10"/>
      <path d="M 262 318 L 214 682 M 338 318 L 386 682 M 300 320 L 300 682" stroke="${c.light}" stroke-width="2" opacity="0.8"/>`,
    back: (c) => `
      <path d="M 246 110 Q 300 132 354 110" fill="none" stroke="${c.line}" stroke-width="5"/>
      <path d="M 224 300 Q 300 318 376 300" fill="none" stroke="${c.dark}" stroke-width="10"/>
      <path d="M 300 116 L 300 296" stroke="${c.line}" stroke-width="3"/>`,
  }),
  skirt: () => ({
    body: 'M 216 196 L 384 196 L 472 604 Q 300 628 128 604 Z',
    front: (c) => `
      <rect x="212" y="168" width="176" height="30" rx="4" fill="${c.dark}"/>
      ${[1, 2, 3, 4, 5, 6].map((i) => `<path d="M ${216 + i * 24} 198 L ${128 + i * 49} 608" stroke="${c.line}" stroke-width="2" opacity="0.7"/>`).join('')}`,
    back: (c) => `
      <rect x="212" y="168" width="176" height="30" rx="4" fill="${c.dark}"/>
      <path d="M 300 198 L 300 300" stroke="${c.line}" stroke-width="3"/>`,
  }),
};

function garmentSvg(shapeName, colourHex, view) {
  const shape = SHAPES[shapeName]();
  const colours = {
    fill: colourHex,
    line: shade(colourHex, -0.38),
    dark: shade(colourHex, -0.18),
    light: shade(colourHex, 0.22),
    stitch: '#D3A64A',
  };
  const details = view === 'front' ? shape.front(colours) : shape.back(colours);
  const under = shape.under ? `<path d="${shape.under}" fill="${colours.dark}" stroke="${colours.line}" stroke-width="3"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750" viewBox="0 0 600 750">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#F6F2EC"/><stop offset="1" stop-color="#ECE5DB"/>
    </linearGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.16"/>
      <stop offset="0.55" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0.12"/>
    </linearGradient>
  </defs>
  <rect width="600" height="750" fill="url(#bg)"/>
  <ellipse cx="300" cy="712" rx="200" ry="16" fill="#000000" opacity="0.06"/>
  ${under}
  <path d="${shape.body}" fill="${colours.fill}" stroke="${colours.line}" stroke-width="3" stroke-linejoin="round"/>
  <path d="${shape.body}" fill="url(#sheen)"/>
  ${details}
</svg>`;
}

// ---------------------------------------------------------- product types

const TYPES = {
  tee: { shape: 'tee', names: ['Classic Crew Tee', 'Slub Cotton Tee', 'Organic Cotton Tee', 'Boxy Fit Tee', 'Supima V-Neck Tee', 'Graphic Logo Tee'], price: [1490, 3490], blurb: 'A soft, breathable everyday T-shirt with a ribbed neckline.' },
  pocketTee: { shape: 'pocketTee', names: ['Heavyweight Pocket Tee', 'Relaxed Pocket Tee'], price: [1990, 3790], blurb: 'Heavyweight jersey with a patch chest pocket and a relaxed fit.' },
  shirt: { shape: 'shirt', names: ['Oxford Button-Down Shirt', 'Relaxed Linen Shirt', 'Poplin Formal Shirt', 'Flannel Check Shirt', 'Chambray Work Shirt', 'Cotton Voile Shirt', 'Satin Collared Shirt', 'Denim Western Shirt'], price: [2990, 6990], blurb: 'A collared shirt with a full button placket and chest pocket.' },
  polo: { shape: 'polo', names: ['Pique Polo', 'Knitted Polo', 'Performance Polo'], price: [2490, 4490], blurb: 'A classic polo with a ribbed collar and three-button placket.' },
  hoodie: { shape: 'hoodie', names: ['Pullover Hoodie', 'Fleece Hoodie', 'Cropped Hoodie', 'Heavyweight Hoodie'], price: [3990, 7990], blurb: 'A brushed-back hoodie with a kangaroo pocket and drawstring hood.' },
  sweatshirt: { shape: 'sweatshirt', names: ['Crewneck Sweatshirt', 'Loopback Sweatshirt', 'Oversized Sweatshirt', 'Embroidered Sweatshirt'], price: [3490, 6490], blurb: 'A crew-neck sweatshirt with ribbed cuffs and hem.' },
  jacket: { shape: 'jacket', names: ['Bomber Jacket', 'Denim Trucker Jacket', 'Quilted Puffer Jacket', 'Utility Field Jacket', 'Tailored Blazer', 'Cropped Denim Jacket', 'Velvet Evening Jacket', 'Wool Blend Overcoat'], price: [6990, 18990], blurb: 'A structured outer layer with a full-length front fastening and pockets.' },
  jeans: { shape: 'jeans', names: ['Slim Fit Jeans', 'Straight Leg Jeans', 'Relaxed Taper Jeans', 'High-Rise Skinny Jeans', 'Wide Leg Jeans', 'Mom Fit Jeans', 'Bootcut Jeans', 'Selvedge Jeans'], price: [3990, 8990], blurb: 'Five-pocket denim with contrast stitching and a button fly.' },
  trousers: { shape: 'trousers', names: ['Stretch Chino Trousers', 'Tailored Wool Trousers', 'Cargo Trousers', 'Linen Drawstring Trousers', 'Cotton Shalwar'], price: [2990, 6990], blurb: 'Tailored trousers with a pressed crease and slanted side pockets.' },
  shorts: { shape: 'shorts', names: ['Chino Shorts', 'Training Shorts', 'Linen Shorts', 'Denim Shorts'], price: [1990, 3990], blurb: 'Above-the-knee shorts with side pockets.' },
  kurta: { shape: 'kurta', names: ['Embroidered Lawn Kurta', 'Cotton Straight Kurta', 'Khaddar Winter Kurta', 'Chikankari Kurta', 'Silk Festive Kurta', 'Printed A-Line Kurta', 'Jacquard Kurta', 'Block Print Kurta'], price: [2990, 12990], blurb: 'A long kurta with side slits and a decorated neckline and hem.' },
  top: { shape: 'top', names: ['Ribbed Knit Top', 'Puff Sleeve Blouse', 'Wrap Front Top', 'Peplum Top', 'Square Neck Top', 'Linen Camisole'], price: [1990, 4990], blurb: 'A fitted top with short sleeves and a softly shaped hem.' },
  dress: { shape: 'dress', names: ['Wrap Midi Dress', 'Tiered Maxi Dress', 'Shirt Dress', 'Slip Dress', 'Sequin Party Dress', 'Smocked Sundress'], price: [4990, 14990], blurb: 'A flowing dress with a defined waist and full skirt.' },
  skirt: { shape: 'skirt', names: ['Pleated A-Line Skirt', 'Denim Mini Skirt', 'Satin Midi Skirt', 'Tiered Maxi Skirt'], price: [2990, 6990], blurb: 'A pleated skirt with a structured waistband.' },
};

const CATEGORY_BY_TYPE = {
  tee: 'T-Shirts', pocketTee: 'T-Shirts', shirt: 'Shirts', polo: 'Polos', hoodie: 'Hoodies', sweatshirt: 'Sweatshirts',
  jacket: 'Jackets', jeans: 'Jeans', trousers: 'Trousers', shorts: 'Shorts', kurta: 'Kurtas', top: 'Tops', dress: 'Dresses', skirt: 'Skirts',
};

const SIZE_SETS = {
  menTop: ['S', 'M', 'L', 'XL', 'XXL'],
  womenTop: ['XS', 'S', 'M', 'L', 'XL'],
  unisexTop: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  bottoms: ['28', '30', '32', '34', '36'],
};

function sizesFor(type, gender) {
  let set;
  if (['jeans', 'trousers', 'shorts'].includes(type)) set = SIZE_SETS.bottoms;
  else if (gender === 'men') set = SIZE_SETS.menTop;
  else if (gender === 'women') set = SIZE_SETS.womenTop;
  else set = SIZE_SETS.unisexTop;
  // Drop a size at either end sometimes, so the size filter has something to do.
  const start = random() < 0.3 ? 1 : 0;
  const end = random() < 0.3 ? set.length - 1 : set.length;
  return set.slice(start, end);
}

function seasonFor(name) {
  if (/Linen|Lawn|Voile|Sundress|Shorts|Camisole|Tee|Polo/.test(name)) return pick(['summer', 'summer', 'spring']);
  if (/Puffer|Wool|Khaddar|Fleece|Overcoat|Velvet|Flannel|Hoodie|Sweatshirt/.test(name)) return 'winter';
  return pick(['spring', 'autumn', 'all-season', 'summer']);
}

function occasionFor(name) {
  if (/Formal|Tailored|Blazer|Poplin|Oxford|Wool Trousers/.test(name)) return pick(['work', 'formal']);
  if (/Sequin|Velvet|Satin|Slip Dress/.test(name)) return 'party';
  if (/Silk|Festive|Jacquard|Chikankari|Embroidered Lawn/.test(name)) return 'festive';
  if (/Training|Performance/.test(name)) return 'sports';
  return 'casual';
}

function slugify(text) {
  return text.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function priceIn([min, max]) {
  // Prices end in 90 like most Pakistani retail prices, e.g. Rs 3,490.
  return Math.round(between(min, max) / 100) * 100 - 10;
}

// ------------------------------------------------------------------ brands

const BRANDS = [
  {
    name: 'Northline',
    site: 'https://northline.example',
    palette: ['Navy', 'White', 'Grey', 'Olive', 'Black', 'Sky Blue', 'Beige'],
    plan: [['tee', 'men', 2], ['pocketTee', 'men', 1], ['shirt', 'men', 3], ['polo', 'men', 2], ['trousers', 'men', 2], ['shorts', 'men', 2], ['jacket', 'men', 2], ['hoodie', 'men', 2]],
  },
  {
    name: 'Kora Studio',
    site: 'https://korastudio.example',
    palette: ['Cream', 'Pink', 'Lavender', 'Black', 'Rust', 'Sky Blue', 'Green'],
    plan: [['top', 'women', 4], ['dress', 'women', 4], ['skirt', 'women', 3], ['shirt', 'women', 2], ['jacket', 'women', 2]],
  },
  {
    name: 'Seamwell',
    site: 'https://seamwell.example',
    palette: ['Denim', 'Navy', 'Black', 'Sky Blue', 'Grey'],
    plan: [['jeans', 'men', 4], ['jeans', 'women', 4], ['jacket', 'men', 2], ['jacket', 'women', 2], ['shirt', 'men', 2], ['shorts', 'men', 2]],
  },
  {
    name: 'Indigo & Oak',
    site: 'https://indigoandoak.example',
    palette: ['White', 'Cream', 'Maroon', 'Teal', 'Mustard', 'Navy', 'Beige', 'Green'],
    plan: [['kurta', 'men', 6], ['kurta', 'women', 6], ['trousers', 'men', 2]],
  },
  {
    name: 'Lumen Basics',
    site: 'https://lumenbasics.example',
    palette: ['Black', 'White', 'Grey', 'Olive', 'Beige', 'Navy', 'Brown'],
    plan: [['tee', 'unisex', 4], ['pocketTee', 'unisex', 1], ['sweatshirt', 'unisex', 4], ['hoodie', 'men', 2], ['hoodie', 'women', 2], ['top', 'women', 2]],
  },
  {
    name: 'Saffron Lane',
    site: 'https://saffronlane.example',
    palette: ['Maroon', 'Mustard', 'Pink', 'Teal', 'Red', 'Cream', 'Lavender', 'Black'],
    plan: [['dress', 'women', 4], ['kurta', 'women', 4], ['skirt', 'women', 2], ['top', 'women', 3], ['jacket', 'women', 2]],
  },
];

async function writeImages(baseName, shape, colourHex) {
  const urls = [];
  for (const view of ['front', 'back']) {
    // JPEG keeps the soft gradients smooth (palette PNGs band) and stays small.
    const fileName = `${baseName}-${view}.jpg`;
    await sharp(Buffer.from(garmentSvg(shape, colourHex, view)))
      .jpeg({ quality: 88, mozjpeg: true })
      .toFile(path.join(IMAGE_DIR, fileName));
    urls.push(`/static/catalogue/${fileName}`);
  }
  return urls;
}

function makeProduct(brand, typeKey, gender, nameIndex, colourName) {
  const type = TYPES[typeKey];
  const name = type.names[nameIndex % type.names.length];
  const genderLabel = gender === 'unisex' ? 'everyone' : gender;
  return {
    brand: brand.name,
    name,
    description: `${type.blurb} ${brand.name}'s ${name.toLowerCase()} in ${colourName.toLowerCase()}, made for ${genderLabel}.`,
    price: priceIn(type.price),
    currency: 'PKR',
    category: CATEGORY_BY_TYPE[typeKey],
    gender,
    colour: colourName,
    season: seasonFor(name),
    occasion: occasionFor(name),
    sizes: sizesFor(typeKey, gender),
    product_url: `${brand.site}/products/${slugify(`${name}-${gender}-${colourName}`)}`,
  };
}

async function main() {
  await fs.rm(IMAGE_DIR, { recursive: true, force: true });
  await fs.mkdir(IMAGE_DIR, { recursive: true });
  await fs.mkdir(FEED_DIR, { recursive: true });

  const catalogue = [];
  for (const brand of BRANDS) {
    const nameCursor = {};
    for (const [typeKey, gender, count] of brand.plan) {
      for (let i = 0; i < count; i += 1) {
        const cursorKey = typeKey;
        nameCursor[cursorKey] = (nameCursor[cursorKey] ?? between(0, 3)) + 1;
        const colourName = pick(brand.palette);
        const product = makeProduct(brand, typeKey, gender, nameCursor[cursorKey], colourName);
        const baseName = `${slugify(brand.name)}-${String(catalogue.length + 1).padStart(3, '0')}`;
        product.image_urls = await writeImages(baseName, TYPES[typeKey].shape, COLOURS[colourName]);
        catalogue.push(product);
      }
    }
  }
  await fs.writeFile(path.join(DATABASE_DIR, 'sample', 'catalogue.json'), `${JSON.stringify(catalogue, null, 2)}\n`);

  // ---- demo feeds for UC-09 (valid, updated and rejected rows) ----
  const northline = BRANDS[0];
  const newTee = makeProduct(northline, 'tee', 'men', 5, 'Rust');
  newTee.image_urls = await writeImages('feed-northline-001', 'tee', COLOURS.Rust);
  const newJacket = makeProduct(northline, 'jacket', 'men', 3, 'Olive');
  newJacket.image_urls = await writeImages('feed-northline-002', 'jacket', COLOURS.Olive);
  const existing = catalogue.find((p) => p.brand === 'Northline');
  const csvRows = [
    { ...newTee },
    { ...newJacket },
    { ...existing, price: existing.price - 500, description: `${existing.description} Now on sale.` },
    { ...newTee, name: '', product_url: `${northline.site}/products/untitled-tee` },
    { ...newJacket, name: 'Lightweight Rain Jacket', price: -500, product_url: `${northline.site}/products/rain-jacket` },
    { ...newTee, name: 'Mystery Tee', product_url: '' },
  ];
  const columns = ['name', 'description', 'price', 'currency', 'category', 'gender', 'colour', 'season', 'occasion', 'sizes', 'image_urls', 'product_url'];
  const csvCell = (value) => {
    const text = Array.isArray(value) ? value.join('|') : String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = [columns.join(','), ...csvRows.map((row) => columns.map((c) => csvCell(row[c])).join(','))].join('\n');
  await fs.writeFile(path.join(FEED_DIR, 'northline-new-arrivals.csv'), `${csv}\n`);

  const kora = BRANDS[1];
  const newDress = makeProduct(kora, 'dress', 'women', 2, 'Teal');
  newDress.image_urls = await writeImages('feed-kora-001', 'dress', COLOURS.Teal);
  const newTop = makeProduct(kora, 'top', 'women', 4, 'Mustard');
  newTop.image_urls = await writeImages('feed-kora-002', 'top', COLOURS.Mustard);
  const strip = ({ brand: _brand, ...row }) => row;
  const jsonFeed = {
    products: [
      strip(newDress),
      strip(newTop),
      strip({ ...newTop, name: 'Silk Scarf Top', currency: 'RUPEES', product_url: `${kora.site}/products/silk-scarf-top` }),
      strip({ ...newDress, name: 'Linen Day Dress', image_urls: [], product_url: `${kora.site}/products/linen-day-dress` }),
    ],
  };
  await fs.writeFile(path.join(FEED_DIR, 'kora-studio-summer.json'), `${JSON.stringify(jsonFeed, null, 2)}\n`);

  console.log(`Generated ${catalogue.length} sample products, ${catalogue.length * 2 + 8} images and 2 demo feeds.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
