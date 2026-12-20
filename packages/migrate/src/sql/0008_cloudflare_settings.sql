-- 访问统计改存运行设置。空列表示还没从环境变量写入，迁移脚本只填这一次。

ALTER TABLE runtime_settings ADD COLUMN cloudflare_api_token text NOT NULL DEFAULT '';

ALTER TABLE runtime_settings ADD COLUMN cloudflare_account_id text NOT NULL DEFAULT '';

ALTER TABLE runtime_settings ADD COLUMN cloudflare_site_tag text NOT NULL DEFAULT '';

ALTER TABLE runtime_settings ADD COLUMN cloudflare_beacon_token text NOT NULL DEFAULT '';

ALTER TABLE runtime_settings ADD COLUMN cloudflare_host text NOT NULL DEFAULT '';

ALTER TABLE runtime_settings ADD COLUMN cloudflare_aliases text NOT NULL DEFAULT '';

ALTER TABLE runtime_settings ADD COLUMN cloudflare_seeded boolean NOT NULL DEFAULT false;
