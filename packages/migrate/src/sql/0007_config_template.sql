-- 请求模板改挂在连接的每个模型上。回填后去掉模型表上的模板，只留一处来源。

ALTER TABLE check_configs ADD COLUMN template_id uuid;

ALTER TABLE check_configs
  ADD CONSTRAINT check_configs_template_id_fkey
    FOREIGN KEY (template_id) REFERENCES check_request_templates (id) ON DELETE SET NULL;

UPDATE check_configs AS c
SET template_id = m.template_id
FROM check_models AS m
WHERE m.id = c.model_id
  AND m.template_id IS NOT NULL;

ALTER TABLE check_models DROP COLUMN template_id;
