CREATE TABLE IF NOT EXISTS item_log (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  from_id INT UNSIGNED NOT NULL,
  to_id INT UNSIGNED NOT NULL,
  item VARCHAR(32) NOT NULL,
  amount INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_item_from (from_id),
  KEY idx_item_to (to_id),
  CONSTRAINT fk_itemlog_from FOREIGN KEY (from_id) REFERENCES characters (id),
  CONSTRAINT fk_itemlog_to FOREIGN KEY (to_id) REFERENCES characters (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;