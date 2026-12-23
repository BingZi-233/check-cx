-- 连接可单独保存请求附加查询参数。Base URL 继续保持干净。
ALTER TABLE check_connections ADD COLUMN IF NOT EXISTS request_query text;

UPDATE check_connections
SET request_query = 'bate=true'
WHERE group_name = 'Packy'
  AND subgroup IN ('CC 分组', 'Claude Sale分组')
  AND request_query IS NULL;

UPDATE check_connections
SET request_query = 'beta=true'
WHERE request_query IS NULL
  AND (
    (group_name = 'Cubence' AND subgroup = 'Claude Code - Stable')
    OR (group_name = 'Tiger' AND subgroup IN ('Claude Code', 'Claude Code - x2'))
  );

UPDATE data_revision
SET bumped_at = now()
WHERE id = 1;
