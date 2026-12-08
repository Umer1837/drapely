const formatters = new Map();

/** BR-08: prices are shown in the currency the brand supplied, never converted. */
export function formatPrice(amount, currency = 'PKR') {
  const code = (currency || 'PKR').toUpperCase();
  if (!formatters.has(code)) {
    try {
      formatters.set(code, new Intl.NumberFormat('en-PK', { style: 'currency', currency: code, maximumFractionDigits: 0 }));
    } catch {
      formatters.set(code, { format: (value) => `${code} ${Math.round(value).toLocaleString('en-PK')}` });
    }
  }
  return formatters.get(code).format(Number(amount) || 0);
}

/**
 * Brand photos come from the stores' Shopify CDN at full size (often 3000+ px).
 * The CDN resizes on request, so each view asks for the width it needs.
 */
export function sizedImage(url, width) {
  if (!url || !/^https?:\/\//.test(url)) return url;
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== 'cdn.shopify.com' && !parsed.pathname.includes('/cdn/shop/')) return url;
    parsed.searchParams.set('width', String(width));
    return parsed.toString();
  } catch {
    return url;
  }
}

export function titleCase(text) {
  if (!text) return '';
  return String(text)
    .split(/([\s-])/)
    .map((part) => (part.length > 1 ? part[0].toUpperCase() + part.slice(1) : part.toUpperCase()))
    .join('');
}

export function formatDateTime(value) {
  if (!value) return '';
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** Swatch colours for the colour filter; unknown names fall back to a neutral. */
export const COLOUR_SWATCHES = {
  black: '#232323',
  white: '#F4F2EC',
  navy: '#24304D',
  grey: '#8C8F94',
  gray: '#8C8F94',
  beige: '#D9C6A8',
  olive: '#6B7046',
  maroon: '#6E2635',
  'sky blue': '#8DB7D6',
  mustard: '#D2A23C',
  pink: '#E6A9B6',
  green: '#2F6A4F',
  denim: '#47668C',
  brown: '#7A5338',
  red: '#B3352F',
  lavender: '#B4A5D4',
  cream: '#EFE6D2',
  teal: '#2D7377',
  rust: '#B05A2E',
  blue: '#3A6EA5',
  yellow: '#E7C343',
};

export function swatchFor(colour) {
  return COLOUR_SWATCHES[String(colour).toLowerCase()] ?? '#C9C2B8';
}
