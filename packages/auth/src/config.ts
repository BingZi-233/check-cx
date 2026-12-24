export function authSecret(secret: string | undefined, environment: string | undefined) {
  const value = secret?.trim();
  if (environment === "production" && (
    !value || value.length < 32 || /^replace-with/i.test(value) ||
    value === "dev-only-change-me-please-32b" || value === "better-auth-secret-12345678901234567890"
  )) {
    throw new Error("生产环境必须设置 BETTER_AUTH_SECRET，至少 32 个字符，不能使用示例或默认值");
  }
  return secret;
}

export function authAllowedHosts(configured: string | undefined, environment: string | undefined): string[] {
  const hosts = new Set<string>(environment === "production" ? [] : ["localhost:*", "127.0.0.1:*", "192.168.*.*", "10.*.*.*"]);
  if (configured) {
    try {
      const url = new URL(configured);
      if (["http:", "https:"].includes(url.protocol) && !url.host.includes("*")) hosts.add(url.host);
    } catch {
      // 开发环境仍可用本地地址。
    }
  }
  if (!hosts.size) throw new Error("生产环境必须配置有效的 BETTER_AUTH_URL");
  return [...hosts];
}
