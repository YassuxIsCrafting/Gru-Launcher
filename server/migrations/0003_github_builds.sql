-- How the launcher installs a build: 'auto' (detect from the file name), 'zip', 'exe' (portable) or 'installer' (NSIS setup)
ALTER TABLE games ADD COLUMN install_kind TEXT NOT NULL DEFAULT 'auto';

UPDATE games SET
  download_url  = 'https://github.com/YassuxIsCrafting/Fortnit/releases/download/windows-latest/IleEclair.exe',
  download_size = 81210790,
  exe_path      = 'IleEclair.exe',
  install_kind  = 'exe'
WHERE slug = 'ile-eclair';

UPDATE games SET
  download_url  = 'https://github.com/YassuxIsCrafting/SkyForge/releases/download/v1.1.0/SkyForge-Setup-1.1.0.exe',
  download_size = 125330318,
  exe_path      = 'SkyForge.exe',
  version       = '1.1.0',
  install_kind  = 'installer'
WHERE slug = 'sky-forge';
