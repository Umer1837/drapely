import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ShopifyFeedAdapter } from '../../src/adapters/brand/ShopifyFeedAdapter.js';
import {
  colourFamily,
  detectCategory,
  detectGender,
  detectOccasion,
  detectSeason,
  detectSizes,
  htmlToText,
  isKids,
  isNonApparel,
  normaliseSize,
  sizeChartFromTags,
} from '../../src/adapters/brand/shopify/classify.js';
import { sortSizes } from '../../src/domain/sizeOrder.js';
import { ExternalServiceError } from '../../src/errors/index.js';

/** A Shopify product in the shape /products.json returns (made-up data). */
function shopifyProduct(overrides = {}) {
  return {
    id: 1,
    title: 'Embroidered Khaddar Shirt',
    handle: 'embroidered-khaddar-shirt',
    body_html: '<p>Relaxed fit.<br>Color: Rust &amp; gold</p>',
    published_at: '2026-11-20T10:00:00+05:00',
    vendor: 'Winter 2026',
    product_type: 'Woman Pret Embroidered',
    tags: ['New-Arrivals'],
    options: [
      { name: 'Size', position: 1, values: ['Small', 'Medium', 'Large'] },
      { name: 'Color', position: 2, values: ['Rust'] },
    ],
    variants: [
      { option1: 'Small', option2: 'Rust', price: '6993.00', compare_at_price: '9990.00', available: true },
      { option1: 'Medium', option2: 'Rust', price: '6993.00', compare_at_price: '9990.00', available: false },
      { option1: 'Large', option2: 'Rust', price: '6993.00', compare_at_price: '9990.00', available: true },
    ],
    images: [{ src: 'https://cdn.shopify.com/s/files/1/a.jpg' }, { src: 'https://cdn.shopify.com/s/files/1/b.jpg' }],
    ...overrides,
  };
}

describe('Shopify classification rules', () => {
  it('leaves out kids clothing and non-clothing', () => {
    assert.ok(isKids({ title: 'Girls Sporty Sweatshirt', tags: [] }));
    assert.ok(isKids({ title: 'Printed Tee', productType: 'BTK-WEST', tags: [] }));
    assert.ok(isKids({ title: 'Tee', tags: [], sizes: ['1-2Y', '3-4Y'] }));
    assert.ok(!isKids({ title: 'Boyfriend Fit Jeans', tags: [] }));
    assert.ok(isNonApparel({ title: 'Paisley Handbag', productType: 'Bags' }));
    assert.ok(isNonApparel({ title: 'Printed Bedsheet', productType: 'BEDSHEET' }));
    assert.ok(!isNonApparel({ title: 'Shirt, Trouser & Shawl', productType: '' }));
  });

  it('works out gender from title, type, tags, garment or brand default', () => {
    assert.equal(detectGender({ title: 'Women Sweater', tags: [] }), 'women');
    assert.equal(detectGender({ title: 'Cable Knit Sweater', vendor: 'Men (Pre Fall)', tags: [] }), 'men');
    assert.equal(detectGender({ title: 'Printed Lawn Suit', tags: ['Sale Women'] }), 'women');
    assert.equal(detectGender({ title: 'Silk Dupatta Set', tags: [] }), 'women');
    assert.equal(detectGender({ title: 'Classic Dress Shirt', tags: [] }, 'men'), 'men');
    assert.equal(detectGender({ title: 'Plain Tee', tags: [] }), 'unisex');
  });

  it('maps free-form product names to Drapely categories', () => {
    const c = (title, gender, productType = '') => detectCategory({ title, productType, tags: [] }, gender);
    assert.equal(c('2 Piece Lawn Suit (Unstitched)', 'women'), 'Unstitched');
    assert.equal(c('RTS | SHIRT, TROUSER & DUPATTA', 'women'), 'Unstitched');
    assert.equal(c('Teal Wash & Wear Shalwar Kameez', 'men'), 'Shalwar Kameez');
    assert.equal(c('Embroidered Khaddar Co-Ord Set', 'women'), 'Suits & Co-ords');
    assert.equal(c('T-Shirt Dress', 'women', 'DRESSES & JUMP SUITS'), 'Dresses');
    assert.equal(c('Gray Herringbone Men Blazer', 'men'), 'Suits & Blazers');
    assert.equal(c('Slim Cropped Jeans', 'men'), 'Jeans');
    assert.equal(c('Pleated Wide Leg Pant', 'women'), 'Trousers');
    assert.equal(c('Embroidered Viscose Shirt', 'women'), 'Kurtas & Kurtis');
    assert.equal(c('Oxford Shirt', 'men'), 'Shirts');
    assert.equal(c('Classic Dress Shirt', 'men'), 'Shirts');
    assert.equal(c('Mystery Item', 'men'), null);
  });

  it('normalises sizes and ignores piece counts and fabric lengths', () => {
    assert.equal(normaliseSize('Medium'), 'M');
    assert.equal(normaliseSize('x-large'), 'XL');
    assert.equal(normaliseSize('10'), '10');
    assert.equal(normaliseSize('3PC'), null);
    assert.equal(normaliseSize('4.5 METERS'), null);
    assert.equal(normaliseSize('Default Title'), null);
    assert.deepEqual(sortSizes(['L', '10', 'XS', '8', 'M', 'One Size']), ['XS', 'M', 'L', 'One Size', '8', '10']);
  });

  it('only lists sizes that are in stock', () => {
    assert.deepEqual(detectSizes(shopifyProduct()), ['S', 'L']);
    const titleSizes = shopifyProduct({
      options: [{ name: 'Title', position: 1, values: ['S', 'M'] }],
      variants: [{ option1: 'S', available: true, price: '1' }, { option1: 'M', available: true, price: '1' }],
    });
    assert.deepEqual(detectSizes(titleSizes), ['S', 'M']);
  });

  it('maps shades to colour families', () => {
    assert.equal(colourFamily('Fuchsia Pink'), 'Pink');
    assert.equal(colourFamily('khaki'), 'Beige');
    assert.equal(colourFamily('Off White'), 'Beige');
    assert.equal(colourFamily('Dark Green'), 'Green');
    assert.equal(colourFamily('Embroidered'), null);
  });

  it('reads season and occasion, trusting titles over marketing tags', () => {
    assert.equal(detectSeason({ title: 'Printed Lawn Suit', vendor: 'Summer', tags: [] }), 'summer');
    assert.equal(detectSeason({ title: 'Suit', vendor: 'WN_26', tags: [] }), 'winter');
    assert.equal(detectOccasion({ title: 'Embroidered Velvet Suit', tags: [] }), 'festive');
    assert.equal(detectOccasion({ title: 'Zip-Up Harrington Jacket', productType: 'Coats & Jackets', tags: ['men-wedding'] }), 'casual');
    assert.equal(detectOccasion({ title: 'Training Jogger', tags: [] }), 'sports');
  });

  it('turns HTML descriptions into text and reads size-chart tags', () => {
    assert.equal(htmlToText('<p>Fit: Relaxed<br/>Fabric: Lawn &amp; silk</p>'), 'Fit: Relaxed\nFabric: Lawn & silk');
    const chart = sizeChartFromTags(
      shopifyProduct({ tags: ['t_size_chest:20-21-23', 't_size_length:40-41-42', 't_size_bad:1-2'] }),
    );
    assert.deepEqual(chart.columns, ['Chest', 'Length']);
    assert.deepEqual(chart.rows[1], { size: 'M', values: ['21', '41'] });
  });
});

describe('ShopifyFeedAdapter (live brand feed)', () => {
  const origin = 'https://store.example';

  it('maps an in-stock product to a feed row with discount, sizes and link', () => {
    const { row } = new ShopifyFeedAdapter().toFeedRow(shopifyProduct(), { origin, currency: 'PKR' });
    assert.equal(row.category, 'Kurtas & Kurtis');
    assert.equal(row.gender, 'women');
    assert.equal(row.price, '6993.00');
    assert.equal(row.original_price, '9990.00');
    assert.deepEqual(row.sizes, ['S', 'L']);
    assert.equal(row.colour, 'Orange');
    assert.equal(row.product_url, 'https://store.example/products/embroidered-khaddar-shirt');
    assert.equal(row.image_urls.length, 2);

    const adapter = new ShopifyFeedAdapter();
    assert.deepEqual(adapter.validateRow(row), { valid: true });
    const product = adapter.toProduct(row);
    assert.equal(product.originalPrice, 9990);
    assert.equal(product.publishedAt.toISOString(), '2026-11-20T05:00:00.000Z');
  });

  it('says why a product is skipped', () => {
    const adapter = new ShopifyFeedAdapter();
    const soldOut = shopifyProduct({ variants: [{ option1: 'Small', available: false, price: '1' }] });
    assert.equal(adapter.toFeedRow(soldOut, { origin }).skip, 'soldOut');
    assert.equal(adapter.toFeedRow(shopifyProduct({ title: 'Girls Printed Shirt' }), { origin }).skip, 'kids');
    assert.equal(adapter.toFeedRow(shopifyProduct({ title: 'Leather Wallet', product_type: 'Wallets' }), { origin }).skip, 'nonClothing');
  });

  it('reads pages from /products.json and reports what it left out', async () => {
    const calls = [];
    const page1 = [shopifyProduct(), shopifyProduct({ id: 2, handle: 'bag', title: 'Paisley Handbag', product_type: 'Bags' })];
    const fetchImpl = async (url) => {
      calls.push(url);
      if (url.endsWith('/meta.json')) return { ok: true, status: 200, json: async () => ({ currency: 'PKR' }) };
      if (url.includes('page=1')) return { ok: true, status: 200, json: async () => ({ products: page1 }) };
      return { ok: true, status: 200, json: async () => ({ products: [] }) };
    };
    const adapter = new ShopifyFeedAdapter({ fetchImpl, delayScale: 0 });
    const rows = await adapter.fetchProducts({ storeUrl: `${origin}/collections/all`, maxPages: 3 });
    assert.equal(rows.length, 1);
    assert.equal(calls[1], `${origin}/products.json?limit=250&page=1`);
    assert.equal(calls.length, 2, 'a short page is the last page');
    assert.deepEqual(adapter.summary, { fetched: 2, kept: 1, kids: 0, nonClothing: 1, soldOut: 0, unclassified: 0 });
  });

  it('retries when rate limited and fails clearly when the store refuses', async () => {
    let attempts = 0;
    const limited = async (url) => {
      if (url.endsWith('/meta.json')) return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({}) };
      attempts += 1;
      return attempts < 3
        ? { ok: false, status: 429, headers: { get: () => '1' }, json: async () => ({}) }
        : { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ products: [shopifyProduct()] }) };
    };
    const rows = await new ShopifyFeedAdapter({ fetchImpl: limited, delayScale: 0 }).fetchProducts({ storeUrl: origin });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].currency, 'PKR', 'falls back to PKR without meta.json');

    const refused = async () => ({ ok: false, status: 403, headers: { get: () => null }, json: async () => ({}) });
    await assert.rejects(new ShopifyFeedAdapter({ fetchImpl: refused, delayScale: 0 }).fetchProducts({ storeUrl: origin }), ExternalServiceError);
  });
});
