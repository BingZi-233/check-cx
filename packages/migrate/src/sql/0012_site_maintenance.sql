-- 全站维护。开启后公开页面换成维护说明，管理后台仍可进入。

ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS maintenance_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS maintenance_message text NOT NULL DEFAULT '';
