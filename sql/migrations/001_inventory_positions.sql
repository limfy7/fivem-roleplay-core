-- Только для баз, созданных до версии 0.6 (в новых установках колонки уже есть).
ALTER TABLE inventory
  ADD COLUMN pos_x TINYINT UNSIGNED NULL,
  ADD COLUMN pos_y TINYINT UNSIGNED NULL;