-- 把同一 type + api_style + endpoint + api_key + group_name 的配置合并为一条连接。
-- 连接名：去掉「 / 模型名」后若全组相同则用该前缀，否则用最早一条去掉后缀后的名称。
-- 与 packages/domain 的 connectionNameFromConfigs、monitoredModelName 一致。
-- enabled = 组内任一启用。is_maintenance = 组内全部都在维护。
-- 个别配置的维护不会保留，避免把同连接里仍在检测的模型整组暂停。
-- 同一连接下重复的 model_id：保留最早的配置，历史和挑战改挂过去（行数不变），其余配置及其快照删除。

CREATE TABLE IF NOT EXISTS check_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('openai', 'gemini', 'anthropic')),
  api_style text NOT NULL,
  endpoint text NOT NULL,
  api_key text NOT NULL,
  group_name text,
  subgroup text,
  enabled boolean NOT NULL DEFAULT true,
  is_maintenance boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT check_connections_api_style_valid CHECK (
    (type = 'openai' AND api_style IN ('chat', 'responses'))
    OR (type = 'anthropic' AND api_style = 'native')
    OR (type = 'gemini' AND api_style IN ('native', 'chat'))
  )
);

INSERT INTO check_connections (
  name, type, api_style, endpoint, api_key, group_name, enabled, is_maintenance, created_at, updated_at
)
SELECT
  COALESCE(
    NULLIF(
      CASE
        WHEN count(DISTINCT stripped_name) = 1 THEN min(stripped_name)
        ELSE (array_agg(stripped_name ORDER BY created_at ASC, id ASC))[1]
      END,
      ''
    ),
    (array_agg(raw_name ORDER BY created_at ASC, id ASC))[1]
  ),
  type,
  api_style,
  endpoint,
  api_key,
  group_name,
  bool_or(enabled),
  bool_and(is_maintenance),
  min(created_at),
  max(updated_at)
FROM (
  SELECT
    c.id,
    c.created_at,
    c.updated_at,
    c.type,
    c.api_style,
    c.endpoint,
    c.api_key,
    c.group_name,
    c.enabled,
    c.is_maintenance,
    btrim(c.name) AS raw_name,
    CASE
      WHEN right(btrim(c.name), char_length(' / ' || m.model)) = ' / ' || m.model
        THEN COALESCE(
          NULLIF(btrim(left(btrim(c.name), char_length(btrim(c.name)) - char_length(' / ' || m.model))), ''),
          btrim(c.name)
        )
      ELSE btrim(c.name)
    END AS stripped_name
  FROM check_configs AS c
  JOIN check_models AS m ON m.id = c.model_id
) AS labeled
GROUP BY type, api_style, endpoint, api_key, group_name;

ALTER TABLE check_configs ADD COLUMN connection_id uuid;

UPDATE check_configs AS c
SET connection_id = conn.id
FROM check_connections AS conn
WHERE c.type = conn.type
  AND c.api_style = conn.api_style
  AND c.endpoint = conn.endpoint
  AND c.api_key = conn.api_key
  AND c.group_name IS NOT DISTINCT FROM conn.group_name;

UPDATE check_history AS h
SET config_id = ranked.keep_id
FROM (
  SELECT
    id AS config_id,
    first_value(id) OVER (
      PARTITION BY connection_id, model_id
      ORDER BY created_at ASC, id ASC
    ) AS keep_id
  FROM check_configs
) AS ranked
WHERE h.config_id = ranked.config_id
  AND ranked.config_id <> ranked.keep_id;

UPDATE check_challenges AS h
SET config_id = ranked.keep_id
FROM (
  SELECT
    id AS config_id,
    first_value(id) OVER (
      PARTITION BY connection_id, model_id
      ORDER BY created_at ASC, id ASC
    ) AS keep_id
  FROM check_configs
) AS ranked
WHERE h.config_id = ranked.config_id
  AND ranked.config_id <> ranked.keep_id;

DELETE FROM check_configs AS c
USING (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY connection_id, model_id
      ORDER BY created_at ASC, id ASC
    ) AS rn
  FROM check_configs
) AS ranked
WHERE c.id = ranked.id
  AND ranked.rn > 1;

ALTER TABLE check_configs
  DROP CONSTRAINT IF EXISTS check_configs_api_style_valid,
  DROP COLUMN name,
  DROP COLUMN type,
  DROP COLUMN endpoint,
  DROP COLUMN api_key,
  DROP COLUMN api_style,
  DROP COLUMN group_name,
  DROP COLUMN is_maintenance,
  ALTER COLUMN connection_id SET NOT NULL,
  ADD CONSTRAINT check_configs_connection_id_fkey
    FOREIGN KEY (connection_id) REFERENCES check_connections (id) ON DELETE CASCADE,
  ADD CONSTRAINT check_configs_connection_model_key UNIQUE (connection_id, model_id);

UPDATE check_snapshots AS s
SET
  name = CASE
    WHEN conn.name = m.model
      OR right(conn.name, char_length(' / ' || m.model)) = ' / ' || m.model
      THEN conn.name
    ELSE conn.name || ' / ' || m.model
  END,
  type = conn.type,
  model = m.model,
  group_name = conn.group_name,
  endpoint = conn.endpoint,
  enabled = (conn.enabled AND cfg.enabled),
  is_maintenance = conn.is_maintenance
FROM check_configs AS cfg
JOIN check_connections AS conn ON conn.id = cfg.connection_id
JOIN check_models AS m ON m.id = cfg.model_id
WHERE s.config_id = cfg.id;
