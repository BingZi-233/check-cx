-- 访问统计改走 Umami。Cloudflare 列不再使用。

ALTER TABLE runtime_settings
  ADD COLUMN IF NOT EXISTS umami_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS umami_website_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS umami_api_key text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS umami_seeded boolean NOT NULL DEFAULT false;

ALTER TABLE runtime_settings
  DROP COLUMN IF EXISTS cloudflare_api_token,
  DROP COLUMN IF EXISTS cloudflare_account_id,
  DROP COLUMN IF EXISTS cloudflare_site_tag,
  DROP COLUMN IF EXISTS cloudflare_beacon_token,
  DROP COLUMN IF EXISTS cloudflare_host,
  DROP COLUMN IF EXISTS cloudflare_aliases,
  DROP COLUMN IF EXISTS cloudflare_seeded;
