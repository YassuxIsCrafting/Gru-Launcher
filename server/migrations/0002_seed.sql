-- Seed catalogue (edit freely, or use the admin API)
INSERT OR IGNORE INTO games
  (slug, title, tagline, description, long_description, price_mad, cover_url, hero_url, logo_url, accent_color, genres, developer, version, download_url, download_size, exe_path, featured, sort_order)
VALUES
  ('ile-eclair', 'Ile Éclair', 'BATTLE AGAINST OTHER PLAYERS',
   'Une bonne altérnative à fortnite si tu ne peux pas y jouer',
   'Saute du bus-ballon, pose le pied sur l''Île Éclair et affronte les autres joueurs jusqu''à ce qu''il n''en reste qu''un. Fouille les maisons colorées, récupère des armes et reste dans la zone !',
   5, '/images/ile-eclair-cover.webp', '/images/ile-eclair-hero.webp', '', '#f5a623',
   'Battle Royale,Action,Multijoueur', 'Gru Studio', '1.0.0', '', 0, 'IleEclair.exe', 1, 1),
  ('sky-forge', 'Sky Forge', 'ATELIER ET VOLE DE MONTAGNE',
   'Construisez votre avion pièce par pièce, puis faites-le voler au-dessus de la vallée.',
   'Dans l''atelier, assemble ailes, moteurs et trains d''atterrissage pour créer ton avion. Décolle ensuite et survole les montagnes enneigées de la vallée.',
   3, '/images/sky-forge-cover.webp', '/images/sky-forge-hero.webp', '', '#ffae33',
   'Simulation,Construction,Aviation', 'Gru Studio', '1.0.0', '', 0, 'SkyForge.exe', 1, 2);

INSERT INTO news (title, summary, body, image_url, game_id)
SELECT 'Bienvenue sur Gru Launcher',
       'Le launcher est en ligne : retrouve tes jeux, ta bibliothèque et l''abonnement Diamant.',
       'Gru Launcher est maintenant disponible. Achète tes jeux, installe-les en un clic et lance-les directement depuis ta bibliothèque. Les membres Diamant ont accès à tous les jeux du catalogue.',
       '/images/diamant.webp', NULL
WHERE NOT EXISTS (SELECT 1 FROM news);

INSERT INTO news (title, summary, body, image_url, game_id)
SELECT 'Ile Éclair : la saison 1 commence',
       'Nouveau passe de combat, nouveaux skins et une carte retravaillée.',
       'La saison 1 d''Ile Éclair démarre avec un passe de combat intégré pour les membres Diamant, de nouveaux skins et des quartiers redessinés.',
       '/images/ile-eclair-hero.webp', (SELECT id FROM games WHERE slug = 'ile-eclair')
WHERE (SELECT COUNT(*) FROM news) = 1;
