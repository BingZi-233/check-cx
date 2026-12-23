-- 去掉旧完整请求地址留下的 bate / beta 查询参数。
UPDATE check_connections
SET endpoint = regexp_replace(
  regexp_replace(
    regexp_replace(endpoint, '([?&])(?:bate|beta)=true', '\1', 'gi'),
    '\?&',
    '?'
  ),
  '[?&]$',
  ''
)
WHERE endpoint ~* '[?&](?:bate|beta)=true';

UPDATE check_snapshots
SET endpoint = regexp_replace(
  regexp_replace(
    regexp_replace(endpoint, '([?&])(?:bate|beta)=true', '\1', 'gi'),
    '\?&',
    '?'
  ),
  '[?&]$',
  ''
)
WHERE endpoint ~* '[?&](?:bate|beta)=true';

UPDATE data_revision
SET bumped_at = now()
WHERE id = 1;
