-- OpenAI 连接的接口改成协议名。Gemini 的 chat 仍是 OpenAI 兼容，不动。

UPDATE check_connections
SET api_style = 'openai-completions'
WHERE type = 'openai' AND api_style = 'chat';

UPDATE check_connections
SET api_style = 'openai-responses'
WHERE type = 'openai' AND api_style = 'responses';
