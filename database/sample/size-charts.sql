-- Size charts for the offline demonstration brands (run after the sample
-- catalogue import has created the categories). Dresses, skirts and kurtas
-- have no chart, to show the "Size chart not available" state.

-- Men's tops
INSERT INTO size_charts (brand_id, category_id, chart_data)
SELECT b.id, c.id, '{
  "unit": "cm",
  "columns": ["Chest", "Shoulder", "Length"],
  "rows": [
    {"size": "XS",  "values": ["84-89",   "42", "66"]},
    {"size": "S",   "values": ["89-94",   "44", "68"]},
    {"size": "M",   "values": ["94-99",   "46", "70"]},
    {"size": "L",   "values": ["99-104",  "48", "72"]},
    {"size": "XL",  "values": ["104-109", "50", "74"]},
    {"size": "XXL", "values": ["109-114", "52", "76"]}
  ]
}'::jsonb
FROM brands b
JOIN categories c ON c.gender = 'men' AND c.name IN ('T-Shirts', 'Shirts', 'Polos', 'Hoodies', 'Jackets')
WHERE b.name IN ('Northline', 'Seamwell', 'Lumen Basics');

-- Women's tops
INSERT INTO size_charts (brand_id, category_id, chart_data)
SELECT b.id, c.id, '{
  "unit": "cm",
  "columns": ["Bust", "Waist", "Length"],
  "rows": [
    {"size": "XS",  "values": ["78-82",   "60-64", "58"]},
    {"size": "S",   "values": ["82-86",   "64-68", "60"]},
    {"size": "M",   "values": ["86-90",   "68-72", "62"]},
    {"size": "L",   "values": ["90-96",   "72-78", "64"]},
    {"size": "XL",  "values": ["96-102",  "78-84", "66"]},
    {"size": "XXL", "values": ["102-108", "84-90", "68"]}
  ]
}'::jsonb
FROM brands b
JOIN categories c ON c.gender = 'women' AND c.name IN ('Tops', 'Shirts', 'Hoodies', 'Jackets')
WHERE b.name IN ('Kora Studio', 'Seamwell', 'Lumen Basics', 'Saffron Lane');

-- Unisex tops
INSERT INTO size_charts (brand_id, category_id, chart_data)
SELECT b.id, c.id, '{
  "unit": "cm",
  "columns": ["Chest", "Length"],
  "rows": [
    {"size": "XS",  "values": ["86-91",   "65"]},
    {"size": "S",   "values": ["91-96",   "67"]},
    {"size": "M",   "values": ["96-101",  "70"]},
    {"size": "L",   "values": ["101-106", "72"]},
    {"size": "XL",  "values": ["106-112", "74"]},
    {"size": "XXL", "values": ["112-118", "76"]}
  ]
}'::jsonb
FROM brands b
JOIN categories c ON c.gender = 'unisex'
WHERE b.name = 'Lumen Basics';

-- Bottoms (waist sizes)
INSERT INTO size_charts (brand_id, category_id, chart_data)
SELECT b.id, c.id, '{
  "unit": "cm",
  "columns": ["Waist", "Hip", "Inseam"],
  "rows": [
    {"size": "28", "values": ["71", "89",  "76"]},
    {"size": "30", "values": ["76", "94",  "78"]},
    {"size": "32", "values": ["81", "99",  "80"]},
    {"size": "34", "values": ["86", "104", "81"]},
    {"size": "36", "values": ["91", "109", "82"]}
  ]
}'::jsonb
FROM brands b
JOIN categories c ON c.name IN ('Jeans', 'Trousers', 'Shorts')
WHERE b.name IN ('Northline', 'Seamwell', 'Indigo & Oak');
