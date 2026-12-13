export function sanitize(message: string, secret?: string): string {
  let text = message.replace(/sk-[a-z0-9_-]+/gi, "sk-***").replace(/bearer\s+\S+/gi, "bearer ***");
  if (secret && secret.length >= 8) {
    text = text.split(secret).join("***");
    const encoded = encodeURIComponent(secret);
    if (encoded !== secret) text = text.split(encoded).join("***");
  }
  return text.slice(0, 500);
}
