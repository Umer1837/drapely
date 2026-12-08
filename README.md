# Drapely

Multi-brand fashion discovery platform. Browse real clothes from ten Pakistani brands in one place (Limelight, Beechtree, Generation, Alkaram Studio, Breakout, Outfitters, Bonanza Satrangi, Edenrobe, Charcoal, Diners), with their real photos, current prices and discounts, sizes in stock and links to buy. Search and filter by size, price, colour, season and occasion; compare up to four products; keep a wishlist; get recommendations from your saved preferences; and preview an item on your own photo with AI virtual try-on.

SEL-311 Software Construction, Fall 2026, Bahria University Islamabad Campus.
Muhammad Umer Abid (09-131242-069), Hasan Shakeel (09-131242-029). Instructor: Engr. Saad Mazhar Khan.

The requirements and design are in [docs/SRS.pdf](docs/SRS.pdf) and [docs/SDS.pdf](docs/SDS.pdf). This code implements them: 46 functional requirements, the 4-layer architecture, five inheritance hierarchies and the 11-table database.

---

## Quick start

You need **Node.js 20 or later**. PostgreSQL is optional for development (see [Database](#database)).

```powershell
npm install
Copy-Item server/.env.example server/.env   # then set JWT_SECRET
npm run db:reset                            # creates the tables and syncs ~2,000 live products (1-2 minutes, needs internet)
npm run dev                                 # API on http://localhost:4000, web app on http://localhost:5173
```

Open <http://localhost:5173>. Without internet, `db:reset` falls back to the offline sample catalogue; you can also force it with `CATALOGUE_SOURCE=sample`.

`npm run db:reset` creates two accounts from the values in `server/.env` (`ADMIN_EMAIL`/`ADMIN_PASSWORD` and `DEMO_CUSTOMER_EMAIL`/`DEMO_CUSTOMER_PASSWORD`). Change them before you demo. The demo customer already has preferences, so "Recommended for you" shows straight away.

| Script | What it does |
| --- | --- |
| `npm run dev` | Starts the API (auto-restarts on change) and the Vite dev server together |
| `npm run db:reset` | Drops and recreates all tables, then loads the seed data and the live catalogue |
| `npm run catalogue:sync -w server` | Refreshes every live-store brand (prices, stock, new arrivals) without touching accounts |
| `npm run catalogue:preview -w server` | Dry run: shows what each store's feed would import, without a database |
| `npm test` | Runs the 107 server tests (unit and API) against an in-memory PostgreSQL, offline |
| `npm run tryon:check -w server` | One real try-on through the free models, to check they answer |
| `npm run lint` | ESLint for server and client (NFR-15: zero errors) |
| `npm run build` | Builds the React app into `client/dist` |
| `npm start` | Production mode: the API also serves `client/dist` on port 4000 |
| `npm run catalogue:generate` | Re-creates the offline sample catalogue, its images and the demo feeds |

### Live product data

Each brand in [database/brands.json](database/brands.json) runs its online store on Shopify. Every Shopify store publishes a public product feed at `/products.json` with each product's title, description, photos, price, compare-at price (the price before a discount), size and colour options, stock, and handle (the purchase link). [ShopifyFeedAdapter](server/src/adapters/brand/ShopifyFeedAdapter.js) is one more `BrandAdapter` subclass. It reads that feed, so the rest of the import path stays the same as for CSV/JSON files (DD-10).

Store data is messy, so [classify.js](server/src/adapters/brand/shopify/classify.js) cleans it:

- It leaves out children's items, bags, shoes, fragrances and home textiles, and sold-out products.
- It maps free-form types such as "PRET", "SHIRT, TROUSER & DUPATTA" or "Men Co-Ord Set" to clean categories.
- It works out gender, colour family, season and occasion.
- It normalises sizes ("Medium" becomes "M"; "3PC" is not a size).
- It reads size charts where a store publishes them in tags (Beechtree).

An administrator can reclassify any product afterwards (FR-44).

There are three ways to refresh the data: the **Sync now** button on Admin > Brands, `npm run catalogue:sync`, or `db:reset`. A sync updates prices and discounts, adds new arrivals, and marks products that left the store as inactive (SDS 4.6). To add another Shopify store, use Admin > Brands > Add brand with the source "Live online store".

Please keep syncs occasional (manual or nightly), as the adapter does. It waits between requests and backs off when a store rate-limits it. Check each brand's terms of use before showing their catalogue publicly; for a course demo, Drapely links every product back to the brand's own page (BR-01). Note that SRS C-03 only allows "permitted" feeds, so record in Assignment 4 that this public storefront feed is the brand feed being used.

### Database

The repositories run plain parameterised SQL through one small `Database` interface ([server/src/repositories/db.js](server/src/repositories/db.js)). It has two implementations:

- **PostgreSQL (the target in the SRS):** set `DATABASE_URL=postgres://user:password@localhost:5432/drapely` in `server/.env`, create the empty database, then run `npm run db:reset`.
- **Embedded PostgreSQL (PGlite):** used when `DATABASE_URL` is empty. It is real PostgreSQL compiled to WebAssembly, stored in `server/.data/`, and needs no install. The tests also use it, in memory.

Both run the same `database/schema.sql`, including `pg_trgm`, the CHECK constraints and the indexes.

### Virtual try-on

`TRYON_PROVIDER` chooses the try-on provider (DD-11):

| Provider | Cost | Notes |
| --- | --- | --- |
| [FallbackTryOnProvider](server/src/adapters/tryon/FallbackTryOnProvider.js) (default without a FASHN key) | Free | Tries free open-source models on Hugging Face Spaces in order (`HF_TRYON_MODELS`). It moves to the next model when one is busy, doesn't support the garment, or fails part-way. |
| [FashnTryOnProvider](server/src/adapters/tryon/FashnTryOnProvider.js) | Paid credits | FASHN AI API (`POST /v1/run`, model `tryon-max`, poll `GET /v1/status/{id}`). Used automatically when `FASHN_API_KEY` is set. |
| [MockTryOnProvider](server/src/adapters/tryon/MockTryOnProvider.js) | Free, offline | No AI. It runs the whole flow and returns a labelled preview (D-01, NFR-13). `MOCK_TRYON_OUTCOME=fail` or `hang` demonstrates the failure and timeout paths (FR-37). |

The free models each subclass [GradioSpaceProvider](server/src/adapters/tryon/GradioSpaceProvider.js). That base class does the shared Gradio work (upload, `/call/<api>`, read the result stream, download the image); each subclass only says which endpoint to call and how to arrange the inputs:

| Model | Space | Garments | Checked live |
| --- | --- | --- | --- |
| `fashn-vton` | [fashn-ai/fashn-vton-1.5](https://huggingface.co/spaces/fashn-ai/fashn-vton-1.5) | tops, bottoms, outfits | queue was full every time |
| `leffa` | [franciszzj/Leffa](https://huggingface.co/spaces/franciszzj/Leffa) | tops, bottoms, dresses | yes, 33 s |
| `idm-vton` | [yisol/IDM-VTON](https://huggingface.co/spaces/yisol/IDM-VTON) | tops only | yes, 56 s |
| `ootdiffusion` | [levihsu/OOTDiffusion](https://huggingface.co/spaces/levihsu/OOTDiffusion) | tops, bottoms, dresses | unit-tested only |

**Free GPU time:** without a token, Hugging Face gives about 2 minutes of GPU a day per internet connection (a few try-ons). A free "Read" token in `HF_TOKEN` raises that to about 5 minutes; PRO gives 40. You can also duplicate the FASHN Space into your own account and set `HF_SPACE_URL`. Run `npm run tryon:check -w server` to test the whole chain, or `npm run tryon:check -w server -- leffa` to test one model; each run uses a little of the day's GPU time.

Your photo goes to the provider as an upload, and brand photos are passed by URL, resized by Shopify's CDN. `TRYON_DAILY_LIMIT` caps sessions per customer (BR-05). `TRYON_TIMEOUT_SECONDS` defaults to 60 as in FR-37; `.env.example` uses 120 because the shared server can queue jobs.

---

## Architecture

Four layers, each calling only the layer below it (SDS section 2, DD-09). SQL appears only in `repositories/` (NFR-14).

```
client/                  1. Presentation  React 18 + Tailwind CSS (Vite)
  src/api/client.js        single API client: adds the JWT, turns error JSON into messages
  src/pages/ components/   UI-01 ... UI-10
server/src/
  routes/ middleware/      2. API         Express routes, authenticate, authorize, validate, upload, errorHandler
  controllers/                            HTTP in/out only
  services/ domain/        3. Business    all rules, domain classes, recommendation engine
  adapters/brand|tryon/                   polymorphic adapters to the outside world
  repositories/            4. Data access node-postgres / PGlite, parameterised SQL only
  errors/                  AppError hierarchy (cross-cutting)
database/                  schema.sql (11 tables), seed.sql, brands.json (live stores), sample/ (offline), sample-feeds/
docs/                      SRS, SDS, proposal, diagrams (.mmd + .png), prototype
```

[server/src/container.js](server/src/container.js) wires the layers together (dependency injection), so tests can swap the database or the try-on provider.

### Object-oriented design (SDS section 3)

| Hierarchy | Abstract base | Subclasses | Polymorphic methods | Used by |
| --- | --- | --- | --- | --- |
| Users | [User](server/src/domain/User.js) | [Customer](server/src/domain/Customer.js), [Administrator](server/src/domain/Administrator.js) | `getDashboardRoute()`, `getPermissions()` | AuthService, authorize |
| Brand feeds | [BrandAdapter](server/src/adapters/brand/BrandAdapter.js) | Shopify (live store), Json, Csv, Sample feed adapters | `fetchProducts(source)` | BrandImportService |
| Try-on | [TryOnProvider](server/src/adapters/tryon/TryOnProvider.js) | GradioSpaceProvider (→ FashnVton, Leffa, IdmVton, Ootd), FallbackTryOnProvider (composite), FashnTryOnProvider, MockTryOnProvider | `submit()`, `getStatus()`, `supports()` | TryOnService |
| Recommendations | [RecommendationStrategy](server/src/services/recommendation/RecommendationStrategy.js) | PreferenceBasedStrategy, NewestProductsStrategy | `recommend()` | RecommendationEngine |
| Errors | [AppError](server/src/errors/AppError.js) | 7 error types ([errors/index.js](server/src/errors/index.js)) | `statusCode`, `toResponse()` | errorHandler |

- **Encapsulation:** domain fields are private (`#field`) and change only through methods that enforce rules, e.g. `ComparisonList.add()` and `TryOnSession.markFailed()`.
- **Collections:** a `Set` for wishlist IDs (BR-10), an `Array` capped at 4 for comparison (BR-04), and a `Map` keyed by size in `SizeChart.getMeasurements()`.
- **Loops:** `for...of` over feed rows, `map`/`sort` for recommendation scoring.

### Error handling (SDS section 8)

Services throw typed errors. `asyncHandler` forwards them, and the single `errorHandler` answers with one JSON shape:

```json
{ "error": "VALIDATION_FAILED", "message": "Minimum price cannot exceed maximum price.", "fields": ["minPrice", "maxPrice"] }
```

Unknown errors become a generic 500 and are logged on the server, so stack traces and SQL errors never reach the browser (NFR-11, NFR-12). PostgreSQL error 23505 becomes `ConflictError` and 23503 becomes `NotFoundError` in [BaseRepository](server/src/repositories/BaseRepository.js).

---

## Requirements traceability

| SRS module | FRs | Main code | Tests |
| --- | --- | --- | --- |
| Authentication | FR-01 to FR-10 | AuthService, PasswordPolicy, User hierarchy, authenticate/authorize, AuthPage | `tests/api/auth.test.js`, `tests/unit/domain.test.js` |
| Catalogue | FR-11 to FR-15 | CatalogueService, ProductRepository, CataloguePage, ProductDetailPage | `tests/api/catalogue.test.js` |
| Search and filtering | FR-16 to FR-22 | SearchService, `ProductRepository.search`, FilterSidebar | `tests/api/catalogue.test.js` |
| Comparison | FR-23 to FR-26 | ComparisonList, ComparisonService, CompareContext, ComparePage | `catalogue.test.js`, `domain.test.js` |
| Wishlist | FR-27 to FR-29 | Wishlist, WishlistService, WishlistPage | `tests/api/customer.test.js` |
| Recommendations | FR-30 to FR-32 | UserPreference, RecommendationEngine + strategies, ProfilePage, HomePage | `customer.test.js`, `adapters.test.js` |
| Virtual try-on | FR-33 to FR-39 | TryOnSession, TryOnService, providers, PhotoStorage, upload middleware, TryOnPage | `tests/api/tryon.test.js` |
| Redirection | FR-40, FR-41 | BuyOnBrandButton, `POST /api/products/:id/redirect` | `catalogue.test.js` |
| Administration | FR-42 to FR-46 | AdminService, BrandImportService, admin pages | `tests/api/admin.test.js` |

The non-functional requirements are covered as follows:

- **NFR-04:** bcrypt with cost ≥ 10.
- **NFR-05:** 401 for a missing or expired JWT.
- **NFR-06:** parameterised SQL only.
- **NFR-07:** every input is validated on the server.
- **NFR-08:** settings come from `.env`, which `.gitignore` excludes.
- **NFR-09:** photos are owner-only and deleted by the hourly clean-up.
- **NFR-10:** the layout was checked at 360 px with no horizontal scroll.
- **NFR-13:** a busy or unreachable try-on service only fails that try-on; with `TRYON_PROVIDER=mock` the app works fully offline.
- **NFR-15:** ESLint reports zero errors.

## API

All endpoints are under `/api`, use JSON, and take `Authorization: Bearer <token>` where needed.

| Method and path | Access | Purpose |
| --- | --- | --- |
| `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` | public / user | Accounts |
| `GET /products?q&brand&category&gender&size&minPrice&maxPrice&colour&season&occasion&sale&sort&page` | public | Search and filter, 24 per page (`sort`: newest, price_asc, price_desc, discount) |
| `GET /products/filters`, `GET /products/:id`, `POST /products/:id/redirect` | public | Filter options, detail with size chart, redirect count |
| `GET /brands`, `GET /compare?ids=1,2,3`, `GET /recommendations` | public | Brand strip, comparison, recommendations |
| `GET/POST /wishlist`, `DELETE /wishlist/:productId` | customer | Wishlist |
| `GET/PUT /profile` | customer | Name and preferences |
| `GET /tryon/usage`, `GET /tryon`, `POST /tryon` (multipart `photo`, `productId`) | customer | Try-on sessions |
| `GET /tryon/:id`, `GET /tryon/:id/photo`, `GET /tryon/:id/result`, `DELETE /tryon/:id` | owner | Status polling, private images, delete |
| `/admin/dashboard`, `/admin/brands`, `POST /admin/brands/:id/sync`, `POST /admin/brands/:id/import`, `/admin/products`, `/admin/categories`, `/admin/size-charts`, `/admin/administrators` | admin | Administration, live sync, feed import |

---

## Offline sample data

[database/sample/](database/sample/) holds an offline catalogue: 91 products from six fictional brands with generated illustrations. The automated tests use it so they never need the network, and `db:reset` falls back to it when the stores can't be reached.

`database/sample-feeds/` holds a CSV feed and a JSON feed for demonstrating file import (UC-09). Each contains new products, an update to an existing product, and rows that the import rejects with a reason.

## Differences from the SDS

These are implementation choices made while building. They may be worth noting in Assignment 4.

1. **Embedded PostgreSQL fallback (PGlite)** lets the project run and be tested without a PostgreSQL install. Setting `DATABASE_URL` uses a real server through node-postgres, as designed.
2. **Seeding:** `seed.sql` holds the reference data (sizes). Brands come from `database/brands.json` and their products are synced live. The admin and demo accounts come from environment variables, so no password hash is committed.
3. **Comparison list** is kept in the browser, so Guests can compare (UC-04). `GET /api/compare` re-checks the 4-product limit on the server (BR-04).
4. **"Deactivate products missing from the feed"** (SDS 4.6) is a checkbox on the import form. Without it, a partial feed such as "new arrivals" would hide the rest of the brand's catalogue.
5. **Try-on results are copied to private storage** when they complete, so they are owner-only and deleted after 24 hours like the photos (NFR-09). They are not left on the provider's CDN.
6. **Live store feeds:** a fourth adapter (`ShopifyFeedAdapter`) and feed type `shopify`. The schema gains `brands.default_gender` (used when a product doesn't say who it's for) and `products.original_price` (discounts). Search gains an "On sale" filter and a "Biggest discount" sort. These cover the proposal's "current prices and discounts".
7. **Try-on providers:** free open-source models on Hugging Face, with automatic fallback (`FallbackTryOnProvider` over four `GradioSpaceProvider` subclasses), are the default instead of the mock (SDS 8.5). The mock is still available with `TRYON_PROVIDER=mock`.
8. **Product grid on phones** shows 2 columns instead of 1 (SDS 7.4), because real fashion photos are tall and two columns is what shoppers expect.

## Version control (NFR-18)

Use feature branches, reviewed pull requests and descriptive commit messages, and add a weekly entry to [PROGRESS_LOG.md](PROGRESS_LOG.md). Never commit `server/.env`, `server/.data/` or `server/uploads/`; `.gitignore` already excludes them.
