-- 0010 已把 OpenAI 接口名改成协议名，约束也要跟上。

ALTER TABLE check_connections
  DROP CONSTRAINT IF EXISTS check_connections_api_style_valid;

ALTER TABLE check_connections
  ADD CONSTRAINT check_connections_api_style_valid CHECK (
    (type = 'openai' AND api_style IN ('openai-completions', 'openai-responses', 'chat', 'responses'))
    OR (type = 'anthropic' AND api_style = 'native')
    OR (type = 'gemini' AND api_style IN ('native', 'chat'))
  );
