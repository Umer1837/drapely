-- Offline demonstration brands (CATALOGUE_SOURCE=sample, and the test suite).
-- These brands are fictional; their products are in catalogue.json.
INSERT INTO brands (name, logo_url, website_url, feed_type, default_gender, is_active) VALUES
  ('Northline',    NULL, 'https://northline.example',    'sample', 'men',   TRUE),
  ('Kora Studio',  NULL, 'https://korastudio.example',   'sample', 'women', TRUE),
  ('Seamwell',     NULL, 'https://seamwell.example',     'sample', NULL,    TRUE),
  ('Indigo & Oak', NULL, 'https://indigoandoak.example', 'sample', NULL,    TRUE),
  ('Lumen Basics', NULL, 'https://lumenbasics.example',  'sample', NULL,    TRUE),
  ('Saffron Lane', NULL, 'https://saffronlane.example',  'sample', 'women', TRUE);
