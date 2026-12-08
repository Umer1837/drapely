-- =====================================================================
-- Drapely reference data.
--
-- `npm run db:reset` loads this file, creates the administrator and demo
-- customer from server/.env, then loads the catalogue:
--   CATALOGUE_SOURCE=live   (default) brands from database/brands.json,
--                           synced from each brand's online store
--   CATALOGUE_SOURCE=sample offline demonstration data in database/sample/
-- Categories and extra sizes are created by the import as products arrive.
-- =====================================================================

-- Common letter sizes, so they exist before any import.
INSERT INTO sizes (label) VALUES
  ('XXS'), ('XS'), ('S'), ('M'), ('L'), ('XL'), ('XXL'), ('3XL'), ('One Size');
