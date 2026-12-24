export function redactSecret(text: string, secret?: string): string {
  if (!secret) return text;
  const masked = text.split(secret).join("***");
  const encoded = encodeURIComponent(secret);
  return encoded === secret ? masked : masked.split(encoded).join("***");
}

export function sanitize(message: string, secret?: string): string {
  return redactSecret(message, secret)
    .replace(/sk-[a-z0-9_-]+/gi, "sk-***")
    .replace(/bearer\s+\S+/gi, "bearer ***")
    .slice(0, 500);
}
