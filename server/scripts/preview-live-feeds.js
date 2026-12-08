/**
 * Dry run of the live brand feeds: fetches each store in database/brands.json
 * through ShopifyFeedAdapter and prints what would be imported, without
 * touching the database. Run with: npm run catalogue:preview
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { ShopifyFeedAdapter } from '../src/adapters/brand/ShopifyFeedAdapter.js';
import { loadConfig } from '../src/config.js';

const config = loadConfig();
const brands = JSON.parse(await fs.readFile(path.join(config.databaseDir, 'brands.json'), 'utf8'));
const only = process.argv[2]?.toLowerCase();

for (const brand of brands.filter((b) => !only || b.name.toLowerCase().includes(only))) {
  const adapter = new ShopifyFeedAdapter();
  try {
    const rows = await adapter.fetchProducts({
      storeUrl: brand.websiteUrl,
      defaultGender: brand.defaultGender,
      maxProducts: config.shopify.maxProducts,
      maxPages: config.shopify.maxPages,
    });
    const byCategory = {};
    for (const row of rows) byCategory[`${row.category} (${row.gender})`] = (byCategory[`${row.category} (${row.gender})`] ?? 0) + 1;
    const onSale = rows.filter((r) => Number(r.original_price) > Number(r.price)).length;
    console.log(`\n${brand.name}: ${JSON.stringify(adapter.summary)}, ${onSale} on sale`);
    console.log('  ', Object.entries(byCategory).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`).join(', '));
    for (const row of rows.slice(0, 3)) {
      console.log(`   - ${row.name} | ${row.category}/${row.gender} | ${row.colour ?? '-'} | ${row.season ?? '-'} | ${row.occasion} | sizes ${row.sizes.join(',') || '-'} | ${row.price} (was ${row.original_price ?? '-'})`);
    }
  } catch (error) {
    console.log(`\n${brand.name}: FAILED ${error.message}`);
  }
}
