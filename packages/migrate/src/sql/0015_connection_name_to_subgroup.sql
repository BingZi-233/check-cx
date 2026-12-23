-- 把连接名称迁到分组，然后删除名称列。
UPDATE check_connections
SET subgroup = btrim(name)
WHERE btrim(name) <> '';

UPDATE check_snapshots AS s
SET
  subgroup = c.subgroup,
  name = CASE
    WHEN nullif(btrim(coalesce(c.subgroup, '')), '') IS NULL THEN s.model
    WHEN btrim(c.subgroup) = s.model THEN btrim(c.subgroup)
    WHEN right(btrim(c.subgroup), length(s.model) + 3) = ' / ' || s.model THEN btrim(c.subgroup)
    ELSE btrim(c.subgroup) || ' / ' || s.model
  END
FROM check_configs AS cfg
JOIN check_connections AS c ON c.id = cfg.connection_id
WHERE s.config_id = cfg.id;

ALTER TABLE check_connections DROP COLUMN IF EXISTS name;

UPDATE data_revision
SET bumped_at = now()
WHERE id = 1;
