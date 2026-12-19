CREATE TABLE IF NOT EXISTS inventory (
  character_id INT UNSIGNED NOT NULL,
  item VARCHAR(32) NOT NULL,
  amount INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (character_id, item),
  CONSTRAINT fk_inventory_character FOREIGN KEY (character_id) REFERENCES characters (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;