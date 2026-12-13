-- endpoint 改为 baseURL，并记录 api_style。
-- 推断与去后缀规则与 packages/domain 的 inferApiStyle、normalizeBaseURL 一致。

ALTER TABLE check_configs ADD COLUMN api_style text NOT NULL DEFAULT 'chat';

UPDATE check_configs
SET api_style = CASE
  WHEN type = 'openai' AND regexp_replace(split_part(split_part(btrim(endpoint), '?', 1), '#', 1), '/+$', '') ~ '/responses$' THEN 'responses'
  WHEN type = 'anthropic' THEN 'native'
  WHEN type = 'gemini' AND regexp_replace(split_part(split_part(btrim(endpoint), '?', 1), '#', 1), '/+$', '') ~ '/models/[^/:]+:(generateContent|streamGenerateContent)$' THEN 'native'
  WHEN type = 'gemini' THEN 'chat'
  ELSE 'chat'
END;

UPDATE check_configs AS c
SET endpoint = ready.next_endpoint
FROM (
  SELECT
    id,
    CASE
      WHEN core !~ '^https?://' THEN original
      WHEN core ~ '^https?://[^/?#]+$' THEN core || version_path || query
      ELSE core || query
    END AS next_endpoint
  FROM (
    SELECT
      id,
      original,
      query,
      version_path,
      regexp_replace(
        regexp_replace(path_only, '/(chat/completions|responses|messages|models/[^/:]+:(generateContent|streamGenerateContent))$', ''),
        '/+$',
        ''
      ) AS core
    FROM (
      SELECT
        id,
        btrim(endpoint) AS original,
        regexp_replace(split_part(split_part(btrim(endpoint), '?', 1), '#', 1), '/+$', '') AS path_only,
        CASE
          WHEN position('?' IN btrim(endpoint)) > 0
            AND length(substring(btrim(endpoint) FROM position('?' IN btrim(endpoint)))) > 1
          THEN substring(btrim(endpoint) FROM position('?' IN btrim(endpoint)))
          ELSE ''
        END AS query,
        CASE
          WHEN type = 'gemini' AND api_style = 'chat' THEN '/v1beta/openai'
          WHEN type = 'gemini' THEN '/v1beta'
          ELSE '/v1'
        END AS version_path
      FROM check_configs
    ) AS base
  ) AS stripped
) AS ready
WHERE c.id = ready.id;

ALTER TABLE check_configs ALTER COLUMN api_style DROP DEFAULT;

ALTER TABLE check_configs
  ADD CONSTRAINT check_configs_api_style_valid CHECK (
    (type = 'openai' AND api_style IN ('chat', 'responses'))
    OR (type = 'anthropic' AND api_style = 'native')
    OR (type = 'gemini' AND api_style IN ('native', 'chat'))
  );

UPDATE check_snapshots AS s
SET endpoint = ready.next_endpoint
FROM (
  SELECT
    config_id,
    CASE
      WHEN core !~ '^https?://' THEN original
      WHEN core ~ '^https?://[^/?#]+$' THEN core || version_path || query
      ELSE core || query
    END AS next_endpoint
  FROM (
    SELECT
      config_id,
      original,
      query,
      version_path,
      regexp_replace(
        regexp_replace(path_only, '/(chat/completions|responses|messages|models/[^/:]+:(generateContent|streamGenerateContent))$', ''),
        '/+$',
        ''
      ) AS core
    FROM (
      SELECT
        config_id,
        btrim(endpoint) AS original,
        regexp_replace(split_part(split_part(btrim(endpoint), '?', 1), '#', 1), '/+$', '') AS path_only,
        CASE
          WHEN position('?' IN btrim(endpoint)) > 0
            AND length(substring(btrim(endpoint) FROM position('?' IN btrim(endpoint)))) > 1
          THEN substring(btrim(endpoint) FROM position('?' IN btrim(endpoint)))
          ELSE ''
        END AS query,
        CASE
          WHEN type = 'gemini' AND (
            regexp_replace(split_part(split_part(btrim(endpoint), '?', 1), '#', 1), '/+$', '')
              !~ '/models/[^/:]+:(generateContent|streamGenerateContent)$'
          ) THEN '/v1beta/openai'
          WHEN type = 'gemini' THEN '/v1beta'
          ELSE '/v1'
        END AS version_path
      FROM check_snapshots
    ) AS base
  ) AS stripped
) AS ready
WHERE s.config_id = ready.config_id;
