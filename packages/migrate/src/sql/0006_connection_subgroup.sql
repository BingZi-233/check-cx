ALTER TABLE check_connections ADD COLUMN IF NOT EXISTS subgroup text;
ALTER TABLE check_snapshots ADD COLUMN IF NOT EXISTS subgroup text;
