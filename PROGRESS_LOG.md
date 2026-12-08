# Progress log

One entry per week (NFR-18). Record what was done, by whom, and what is next.

---

## Week of 23 Nov 2026

**Done**

- Assignment 3 submitted: SRS v1.0, SDS v1.0, diagrams and low-fidelity prototype (`docs/`).
- First full implementation of Drapely v1.0 following the SDS:
  - Database: `schema.sql` (11 tables, constraints, indexes), `seed.sql`, sample catalogue (91 products, 6 fictional brands) and two demo feeds.
  - Server: four layers; domain classes; the five inheritance hierarchies (User, BrandAdapter, TryOnProvider, RecommendationStrategy, AppError); REST API for all 46 FRs; hourly photo clean-up.
  - Client: all ten screens (UI-01 to UI-10), responsive from 360 px.
  - Tests: 83 server tests (unit and API), all passing; ESLint clean on server and client.

- Replaced the illustrated demo catalogue with **live product data**: `ShopifyFeedAdapter` syncs ~2,000 in-stock products from 10 Pakistani brands (real photos, prices, discounts, sizes, colours, purchase links). Added discounts (`original_price`), an "On sale" filter, a "Biggest discount" sort and an admin **Sync now** button.
- Virtual try-on now uses free open-source models on Hugging Face with automatic fallback: FASHN VTON 1.5, then Leffa, IDM-VTON and OOTDiffusion (`FallbackTryOnProvider` over `GradioSpaceProvider` subclasses). Leffa (33 s) and IDM-VTON (56 s, with a real catalogue product) were verified live; the FASHN Space's public queue was full.
- 100 server tests passing.

**Who**

- _Fill in: which member owns which module, branch and PR._

**Next**

- Push to GitHub on feature branches, so each member's commits appear under their own account (C-05).
- Resolve OI-02: duplicate the FASHN VTON 1.5 Space to our own Hugging Face account (or get a FASHN API key) so try-on works reliably in the demo; decide the daily limit.
- Update SRS C-03 / OI-01 to record that the brands' public Shopify product feeds are the permitted brand feeds.
- Resolve OI-03: decide where the final demo is hosted.
- Assignment 4: map each FR to a test case in the test table (NFR-17).

---

## Template

```
## Week of DD Mon YYYY

**Done**
-

**Who**
-

**Next**
-
```
