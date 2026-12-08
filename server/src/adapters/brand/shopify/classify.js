/**
 * Rules that turn a brand's free-form Shopify product data (title,
 * product_type, vendor, tags, options) into Drapely's clean attributes.
 * Every store names things differently, so the rules look for common words
 * and an Administrator can reclassify a product afterwards (FR-44).
 */

const words = (...parts) => parts.flat().filter(Boolean).join(' ').toLowerCase();

// ------------------------------------------------------------------ scope

const KIDS = /\b(kids?|girls?|boys?|junior|juniors|toddlers?|infants?|bab(y|ies)|newborn|btk|d-juniors|teens?)\b/;
const KIDS_SIZE = /^\s*\d+\s*(-\s*\d+\s*)?(y|yr|yrs|years?|m|months?)\s*$/i;

/** Children's clothing is outside Drapely's scope (SRS user classes are adults). */
export function isKids({ title, productType, vendor, tags, sizes = [] }) {
  if (KIDS.test(words(title, productType, vendor, tags))) return true;
  return sizes.length > 0 && sizes.every((size) => KIDS_SIZE.test(size));
}

const NON_APPAREL =
  /\b(bags?|handbags?|clutch(es)?|wallets?|belts?|braces|shoes?|sneakers?|sandals?|slippers?|khussas?|heels?|boots?|caps?|hats?|beanies?|gloves?|socks?|scarf|scarves|stoles?|mufflers?|jewel(le)?ry|earrings?|bracelets?|necklaces?|rings?|watch(es)?|sunglass(es)?|fragrances?|perfumes?|mists?|attar|cosmetics?|makeup|bed ?sheets?|cushions?|table runners?|curtains?|towels?|accessor(y|ies)|head ?wear|hijabs?|masks?|keychains?|umbrellas?|mugs?|ties|bow ?ties?|cufflinks?|pocket squares?|underwear|boxers?|briefs?|bras?|lingerie|innerwear|nightwear|candles?|gift ?cards?|socks?)\b/;
const APPAREL_WORD =
  /\b(shirts?|tops?|tees?|t-shirts?|trousers?|pants?|jeans|suits?|kurtas?|kurtis?|dress(es)?|kameez|shalwar|co-?ords?|jackets?|coats?|sweaters?|hoodies?|sweatshirts?|skirts?|shorts|kaftans?|blazers?|waistcoats?|sherwanis?|polos?|culottes?|dupattas?|pieces?|lawn|khaddar)\b/;

/** Bags, shoes, fragrances, home textiles and similar are not clothing. */
export function isNonApparel({ title, productType }) {
  const text = words(title, productType);
  if (/test(ing)? .*not for sale|not for sale/.test(text)) return true;
  return NON_APPAREL.test(text) && !APPAREL_WORD.test(words(title));
}

// ----------------------------------------------------------------- gender

const WOMEN = /\b(women|womens|women's|woman|ladies|lady|female|womenswear|her)\b/;
const MEN = /\b(men|mens|men's|man|male|gents|menswear|him)\b/;
// "dress shirt" and "dress pants" are menswear, so "dress" only counts on its own.
const WOMEN_GARMENTS = /\b(dupattas?|kurtis?|culottes?|blouses?|dress(es)?(?!\s*(shirts?|pants?|trousers?))|skirts?|kaftans?|frocks?|lehengas?|sarees?|ghararas?|shararas?|abayas?|tights|leggings)\b/;
const MEN_GARMENTS = /\b(sherwanis?|kurta pajama|prince coat)\b/;

function genderFrom(text) {
  const women = WOMEN.test(text);
  const men = MEN.test(text);
  if (women && !men) return 'women';
  if (men && !women) return 'men';
  return null;
}

/** Title first, then type and vendor, then tags, then garment words, then the brand's default. */
export function detectGender({ title, productType, vendor, tags }, defaultGender = null) {
  return (
    genderFrom(words(title)) ??
    genderFrom(words(productType, vendor)) ??
    genderFrom(words(tags)) ??
    (WOMEN_GARMENTS.test(words(title, productType)) ? 'women' : null) ??
    (MEN_GARMENTS.test(words(title, productType)) ? 'men' : null) ??
    defaultGender ??
    'unisex'
  );
}

// --------------------------------------------------------------- category

const SUIT_WORDS = /\bco-?ords?\b|\b\d\s?-?\s?(piece|pc|pcs)\b|\bsuits?\b|\bshirt[\s,&/+|-]+(trouser|shalwar|culotte|pant|dupatta)/;

/**
 * Ordered rules: the first that matches wins. Each returns a category name for
 * the gender, or null to let later rules try.
 */
const CATEGORY_RULES = [
  [/\bun-?\s?stitched\b|ready to stitch|\brts\b|\bfabrics?\b/, () => 'Unstitched'],
  [/sherwani|waist\s?coat|prince coat/, (g) => (g === 'women' ? 'Jackets & Coats' : 'Sherwanis & Waistcoats')],
  [/shalwar[\s-]kameez|kameez[\s-]shalwar|kameez\s*&\s*shalwar|kurta[\s-]pajama|kurta[\s-]shalwar/, (g) => (g === 'women' ? 'Suits & Co-ords' : 'Shalwar Kameez')],
  [/\bkurtas?\b|\bkurtis?\b|\bkaftans?\b|\btunics?\b/, (g) => (g === 'women' ? 'Kurtas & Kurtis' : 'Kurtas')],
  // Before the suit rule, so "Dresses & Jump Suits" is a dress, not a suit.
  [/\bdress(es)?\b(?!\s*(shirts?|pants?|trousers?))|jump\s?suits?|\bfrocks?\b|\bmaxi\b|\bgowns?\b/, (g) => (g === 'men' ? null : 'Dresses')],
  [SUIT_WORDS, (g, text) => (g === 'women' ? 'Suits & Co-ords' : /\bsuits?\b|suiting|tuxedo/.test(text) ? 'Suits & Blazers' : null)],
  [/blazer|suiting|tuxedo/, (g) => (g === 'women' ? 'Jackets & Coats' : 'Suits & Blazers')],
  [/jacket|\bcoats?\b|puffer|parka|gilet|outerwear|bomber|windbreaker|shacket/, () => 'Jackets & Coats'],
  [/sweater|cardigan|\bknit|jumper|pullover|turtle\s?neck/, () => 'Sweaters'],
  [/hoodie|sweat\s?shirt|zip-?up|zipper/, () => 'Sweatshirts & Hoodies'],
  [/\bjeans?\b|denim (trouser|pant|bottom)/, () => 'Jeans'],
  [/\bskirts?\b/, (g) => (g === 'men' ? null : 'Skirts')],
  [/\bshorts\b|bermuda/, () => 'Shorts'],
  [/trouser|\bpants?\b|culotte|shalwar|palazzo|jogger|chino|cargo|legging|tights|\bbottoms?\b|\blowers?\b|sweatpants|track\s?pant|capri/, () => 'Trousers'],
  [/\bpolos?\b/, (g) => (g === 'women' ? 'Tops & Tees' : 'Polos')],
  [/t-?shirts?|\btees?\b|\btanks?\b|henley|\bvests?\b/, (g) => (g === 'women' ? 'Tops & Tees' : 'T-Shirts')],
  [/\bshirts?\b|blouse/, (g, text) => {
    if (g !== 'women') return 'Shirts';
    // In Pakistan a women's "shirt" is usually an eastern kameez.
    return /west|blouse|button|denim|oxford|poplin|flannel|shacket/.test(text) ? 'Tops & Tees' : 'Kurtas & Kurtis';
  }],
  [/\btops?\b|\bupper\b|\bwoven\b|crop|camisole|bodysuit/, (g) => (g === 'women' ? 'Tops & Tees' : 'T-Shirts')],
  [/\bpret\b|\brtw\b|ready to wear|eastern|stitched|\blawn\b|khaddar|cambric|embroidered|printed|\b1 piece\b/, (g) => (g === 'women' ? 'Kurtas & Kurtis' : null)],
];

function categoryFrom(text, gender) {
  for (const [pattern, resolve] of CATEGORY_RULES) {
    if (pattern.test(text)) {
      const category = resolve(gender, text);
      if (category) return category;
    }
  }
  return null;
}

/** Title and product type first, then tags. Returns null when nothing fits. */
export function detectCategory({ title, productType, tags }, gender) {
  return categoryFrom(words(title, productType), gender) ?? categoryFrom(words(tags), gender);
}

// ----------------------------------------------------------------- sizes

const SIZE_ALIASES = new Map([
  ['XXSMALL', 'XXS'], ['XX-SMALL', 'XXS'],
  ['XSMALL', 'XS'], ['X-SMALL', 'XS'], ['EXTRA SMALL', 'XS'],
  ['SMALL', 'S'], ['SM', 'S'],
  ['MEDIUM', 'M'], ['MED', 'M'],
  ['LARGE', 'L'], ['LG', 'L'],
  ['XLARGE', 'XL'], ['X-LARGE', 'XL'], ['EXTRA LARGE', 'XL'],
  ['XXLARGE', 'XXL'], ['XX-LARGE', 'XXL'], ['2XL', 'XXL'],
  ['XXXL', '3XL'], ['XXX-LARGE', '3XL'],
  ['FREE SIZE', 'One Size'], ['FREESIZE', 'One Size'], ['ONE SIZE', 'One Size'], ['OS', 'One Size'], ['STANDARD', 'One Size'],
]);

/** Piece counts ("3PC") and fabric lengths ("4.5 METERS") are not clothing sizes. */
const NOT_A_SIZE = /\b\d\s?(PC|PCS|PIECES?)\b|METERS?|METRES?|\bMTRS?\b|YARDS?|^DEFAULT TITLE$/;

/** "Medium" -> "M", "x-large" -> "XL", "10" stays "10"; null for labels that are not sizes. */
export function normaliseSize(value) {
  const text = String(value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (!text || NOT_A_SIZE.test(text)) return null;
  const label = SIZE_ALIASES.get(text) ?? text;
  return label.length <= 10 ? label : null;
}

const SIZE_LIKE = /^(XXS|XS|S|M|L|XL|XXL|3XL|4XL|SMALL|MEDIUM|LARGE|X-?LARGE|XX-?LARGE|ONE SIZE|FREE SIZE|\d{1,2})$/i;

/**
 * Sizes of the variants that are in stock. Uses the option called "Size", or
 * a single option whose values all look like sizes (some stores call it "Title").
 */
export function detectSizes(product) {
  const options = product.options ?? [];
  let option = options.find((o) => /size/i.test(o.name));
  if (!option && options.length === 1 && options[0].values.every((v) => SIZE_LIKE.test(String(v).trim()))) {
    [option] = options;
  }
  if (!option) return [];
  const key = `option${option.position ?? options.indexOf(option) + 1}`;
  const labels = (product.variants ?? []).filter((v) => v.available).map((v) => normaliseSize(v[key]));
  return [...new Set(labels.filter(Boolean))];
}

// ---------------------------------------------------------------- colour

const COLOUR_FAMILIES = [
  ['Navy', /\bnavy\b/],
  ['Teal', /\b(teal|turquoise|aqua|ferozi|cyan)\b/],
  ['Olive', /\b(olive|army)\b/],
  ['Maroon', /\b(maroon|burgundy|wine|plum|oxblood)\b/],
  ['Beige', /\b(off[\s-]?white|ivory|cream|ecru|beige|nude|skin|sand|fawn|khaki|stone|oatmeal|champagne)\b/],
  ['White', /\bwhite\b/],
  ['Grey', /\b(grey|gray|charcoal|silver|ash|heather|slate)\b/],
  ['Black', /\b(black|jet)\b/],
  ['Orange', /\b(orange|rust|peach|coral|apricot|tangerine)\b/],
  ['Brown', /\b(brown|camel|coffee|chocolate|tan|mocha|copper|caramel|cinnamon|bronze)\b/],
  ['Yellow', /\b(yellow|mustard|lemon|gold|golden|ochre)\b/],
  ['Pink', /\b(pink|fuchsia|magenta|rose|blush|salmon)\b/],
  ['Purple', /\b(purple|lilac|lavender|mauve|violet|orchid|grape)\b/],
  ['Red', /\b(red|scarlet|crimson|cherry)\b/],
  ['Blue', /\b(blue|indigo|denim|sky|cobalt|powder|ice|steel|azure)\b/],
  ['Green', /\b(green|mint|sage|emerald|bottle|pista|lime|jade)\b/],
  ['Multi', /\b(multi|multicolou?r|assorted)\b/],
];

/** Maps a shade such as "Fuchsia Pink" or "khaki" to a filterable colour family. */
export function colourFamily(text) {
  const lower = String(text ?? '').toLowerCase();
  if (!lower) return null;
  const match = COLOUR_FAMILIES.find(([, pattern]) => pattern.test(lower));
  return match ? match[0] : null;
}

/** Colour option of the first in-stock variant, then "Colour_..." tags, then "Color: ..." text, then the title. */
export function detectColour(product, description = '') {
  const options = product.options ?? [];
  const option = options.find((o) => /colou?r/i.test(o.name));
  if (option) {
    const key = `option${option.position ?? options.indexOf(option) + 1}`;
    const variant = (product.variants ?? []).find((v) => v.available) ?? product.variants?.[0];
    const family = colourFamily(variant?.[key] ?? option.values?.[0]);
    if (family) return family;
  }
  const tag = (product.tags ?? []).map((t) => /^colou?r[_:\s-]+(.+)$/i.exec(t)?.[1]).find(Boolean);
  const fromTag = colourFamily(tag);
  if (fromTag) return fromTag;
  const fromText = colourFamily(/colou?r\s*:\s*([a-z][a-z\s-]{2,25})/i.exec(description)?.[1]);
  if (fromText) return fromText;
  return colourFamily(product.title);
}

// ------------------------------------------------------ season and occasion

const SEASONS = [
  ['winter', /\bwinter|\bwn[_-]?\d|\bw\d{2}\b|\d{2}-win\b|khaddar|velvet|\bwool|fleece|marina|karandi|puffer|sweater/],
  ['summer', /\bsummer|\bsu[_-]?\d|\bss-?\d|\blawn\b|\bvoile\b/],
  ['spring', /\bspring/],
  ['autumn', /\bfall\b|autumn|pre[\s-]?fall/],
  ['all-season', /all[\s-]?season/],
];

function seasonFrom(text) {
  const match = SEASONS.find(([, pattern]) => pattern.test(text));
  return match ? match[0] : null;
}

/** The collection (vendor) and product type name the season most reliably, then the title, then tags. */
export function detectSeason({ title, productType, vendor, tags }) {
  return seasonFrom(words(vendor)) ?? seasonFrom(words(productType)) ?? seasonFrom(words(title)) ?? seasonFrom(words(tags));
}

const OCCASIONS = [
  ['festive', /wedding|festive|\beid\b|luxury|formals? wear|sherwani|bridal|velvet|organza|jamawar|chiffon|\bnet\b/],
  ['party', /\bparty|evening|sequin/],
  ['formal', /\bformal|suiting|blazer|office|work\s?wear|tuxedo/],
  ['sports', /active|\bsports?\b|\bgym\b|training|running|yoga|jogger|track/],
];

/**
 * The title and product type decide first. Tags often name marketing
 * collections ("men-wedding" on everyday jackets), so from tags only the
 * formal, party and sports rules are trusted.
 */
export function detectOccasion({ title, productType, tags }) {
  const main = words(title, productType);
  const fromMain = OCCASIONS.find(([, pattern]) => pattern.test(main));
  if (fromMain) return fromMain[0];
  const tagText = words(tags);
  const fromTags = OCCASIONS.find(([name, pattern]) => name !== 'festive' && pattern.test(tagText));
  return fromTags ? fromTags[0] : 'casual';
}

// ------------------------------------------------------------ description

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', ndash: '-', mdash: '-', hellip: '...' };

/** Shopify descriptions are HTML: keep readable text only. */
export function htmlToText(html, maxLength = 1200) {
  const text = String(html ?? '')
    .replace(/<(br|\/p|\/li|\/div|\/h\d)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[\da-f]+|[a-z]+);/gi, (entity, code) => {
      if (code[0] === '#') {
        const number = code[1].toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10);
        return Number.isFinite(number) ? String.fromCodePoint(number) : ' ';
      }
      return ENTITIES[code.toLowerCase()] ?? ' ';
    })
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  return text.length > maxLength ? `${text.slice(0, maxLength - 3).trimEnd()}...` : text;
}

// ------------------------------------------------------------- size charts

/**
 * Some stores publish measurements as tags such as "t_size_chest:20-21-23-24.5".
 * Returns { unit, columns, rows } when the values line up with the sizes.
 */
export function sizeChartFromTags(product) {
  const sizeOption = (product.options ?? []).find((o) => /size/i.test(o.name));
  if (!sizeOption) return null;
  const sizes = sizeOption.values.map(normaliseSize);
  const columns = [];
  const valuesByColumn = [];
  for (const tag of product.tags ?? []) {
    const match = /^t_size_([^:]+):(.+)$/i.exec(tag);
    if (!match) continue;
    const values = match[2].split('-').map((v) => v.trim());
    if (values.length !== sizes.length) continue;
    columns.push(match[1].replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));
    valuesByColumn.push(values);
  }
  if (columns.length === 0 || sizes.some((s) => !s)) return null;
  return {
    unit: 'in',
    columns,
    rows: sizes.map((size, index) => ({ size, values: valuesByColumn.map((values) => values[index]) })),
  };
}
