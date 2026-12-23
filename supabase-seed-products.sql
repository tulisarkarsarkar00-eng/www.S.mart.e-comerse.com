-- Starter products for S.mart. Safe to run repeatedly: products are upserted by slug.
-- Review photos, prices and authenticity notes before making products visible.
insert into public.products
(slug, name, category, price, unit, image_url, description, auth, sort_order, is_active)
values
('booster', 'Booster Packs', 'Booster Packs', 40, '1 pack', 'assets/booster-packs.webp', 'Choose individual booster packs. Selling price: ৳40 per pack.', 'Authenticity details to be confirmed.', 1, true),
('anime-booster', 'Anime Booster Pack', 'Booster Packs', 40, '1 pack', 'assets/anime-booster-pack.webp', 'Anime booster pack. Selling price: ৳40 per pack.', 'Authenticity details to be confirmed.', 2, true),
('mini-pack', 'Mini Pack', 'Booster Packs', 30, '1 pack', 'assets/mini-pack.webp', 'Mini Pack. Selling price: ৳30 per pack.', 'Authenticity details to be confirmed.', 3, true),
('black', 'Black', 'Card Collection', 370, 'Fixed selling price', 'assets/black.webp', 'Black Pokémon card collection. Selling price: ৳370.', 'Authenticity details to be confirmed.', 4, true),
('golden', 'Golden', 'Card Collection', 360, 'Fixed selling price', 'assets/golden.webp', 'Golden Pokémon card collection. Selling price: ৳360.', 'Authenticity details to be confirmed.', 5, true),
('silver', 'Silver', 'Card Collection', 350, 'Fixed selling price', 'assets/silver.webp', 'Silver Pokémon card collection. Selling price: ৳350.', 'Authenticity details to be confirmed.', 6, true),
('venusaur', 'Venusaur Holo', 'Individual Cards', 17500, 'Fixed selling price', 'assets/venusaur-holo.webp', 'Venusaur holographic individual card shown in a protective case. Selling price: ৳17,500.', 'Authenticity details must be confirmed with the seller before purchase.', 7, true),
('mega-card', 'Mega Card', 'Individual Cards', 10, '1 piece', 'assets/mega-card.png', 'Mega Card. Selling price: ৳10 per piece.', 'Authenticity details to be confirmed.', 8, true),
('card-sleeves', 'Handmade Card Sleeves', 'Handmade Products', 40, '20 pieces', 'assets/sleeves.webp', 'Protective clear sleeves for Pokémon cards. Selling price: ৳40 for 20 pieces.', 'Handmade accessory; not an official Pokémon product.', 9, true),
('pokemon-bookmarks', 'Handmade Pokémon Bookmarks', 'Handmade Products', 10, '1 piece', 'assets/bookmarks.webp', 'Handmade Pokémon character bookmarks. Selling price: ৳10 each.', 'Handmade fan-made accessory; not an official Pokémon product.', 10, true),
('pokemon-card-holder', 'Pokémon Card Holder', 'Handmade Products', 65, 'Holds 20+ cards', 'assets/holder.webp', 'A handmade Pokémon-themed holder that can hold more than 20 cards. Selling price: ৳65.', 'Handmade accessory; not an official Pokémon product.', 11, true),
('pokemon-mini-notebook', 'Pokémon Card Size Mini Notebook', 'Handmade Products', 50, 'Plant / Water / Fire versions', 'assets/notebook.webp', 'Pocket-size handmade notebook inspired by Pokémon card dimensions. Available in Plant (Grass), Water, and Fire versions. Selling price: ৳50.', 'Handmade fan-made stationery; not an official Pokémon product.', 12, true),
('handmade-pokemon-binder', 'Handmade Pokémon Binder', 'Handmade Products', 0, 'Set price before publishing', 'assets/image-placeholder.svg', 'Draft listing. Add a selling price, final description and photo in Admin before making it visible.', 'Handmade fan-made accessory; not an official Pokémon product.', 13, false)
on conflict (slug) do update set
  name = excluded.name,
  category = excluded.category,
  price = excluded.price,
  unit = excluded.unit,
  image_url = excluded.image_url,
  description = excluded.description,
  auth = excluded.auth,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active,
  updated_at = now();
