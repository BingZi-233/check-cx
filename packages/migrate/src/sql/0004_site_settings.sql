-- 站点外观。id = 1 保证只有一行。上传的图片和外链二选一。

CREATE TABLE IF NOT EXISTS site_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  title text NOT NULL DEFAULT 'Check CX',
  description text NOT NULL DEFAULT 'AI 模型 API 健康监控',
  logo_url text,
  logo_data bytea,
  logo_mime text,
  favicon_url text,
  favicon_data bytea,
  favicon_mime text,
  footer_text text NOT NULL DEFAULT '',
  footer_links jsonb NOT NULL DEFAULT '[]'::jsonb,
  theme_color text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_settings_logo_pair CHECK ((logo_data IS NULL) = (logo_mime IS NULL)),
  CONSTRAINT site_settings_favicon_pair CHECK ((favicon_data IS NULL) = (favicon_mime IS NULL)),
  CONSTRAINT site_settings_logo_one CHECK (logo_url IS NULL OR logo_data IS NULL),
  CONSTRAINT site_settings_favicon_one CHECK (favicon_url IS NULL OR favicon_data IS NULL),
  CONSTRAINT site_settings_theme_color CHECK (theme_color IS NULL OR theme_color ~ '^#[0-9a-f]{6}$')
);

INSERT INTO site_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;
