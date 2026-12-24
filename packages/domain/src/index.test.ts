import assert from "node:assert/strict";
import test from "node:test";
import {
  acceptSiteImage,
  availabilityPct,
  canManageGroup,
  canonicalApiStyle,
  connectionNameFromConfigs,
  DEFAULT_SITE_DESCRIPTION,
  DEFAULT_SITE_TITLE,
  defaultApiStyle,
  inferApiStyle,
  monitoredModelName,
  isApiStyleFor,
  isPrivateAddress,
  legacyRequestQuery,
  normalizeBaseURL,
  normalizeRequestQuery,
  withRequestQuery,
  parseFooterLinks,
  parsePublicHttpUrl,
  parseSiteDescription,
  parseSiteMaintenanceMessage,
  parseSiteTitle,
  siteMaintenanceMessage,
  parseThemeColor,
  pollIntervalLabel,
  presentPoint,
  readFooterLinks,
  DEFAULT_SITE_MAINTENANCE_MESSAGE,
  SITE_DESCRIPTION_MAX,
  SITE_FOOTER_LINKS_MAX,
  SITE_IMAGE_MAX_BYTES,
  SITE_MAINTENANCE_MESSAGE_MAX,
  SITE_TITLE_MAX,
  sniffSiteImage,
  statisticsFromTimeline,
  summarizeProviders,
  themeForeground,
  typesMatch,
  type ApiStyle,
  type ProviderType,
} from "./index.ts";

test("statistics ignore error and round like the public API", () => {
  const stats = statisticsFromTimeline([
    { status: "operational", latencyMs: 100, pingLatencyMs: 1, checkedAt: "a", message: "" },
    { status: "degraded", latencyMs: 7000, pingLatencyMs: null, checkedAt: "b", message: "" },
    { status: "failed", latencyMs: null, pingLatencyMs: null, checkedAt: "c", message: "" },
    { status: "error", latencyMs: 10, pingLatencyMs: null, checkedAt: "d", message: "" },
    { status: "validation_failed", latencyMs: 50, pingLatencyMs: null, checkedAt: "e", message: "" },
  ]);
  assert.equal(stats.totalChecks, 5);
  assert.equal(stats.operationalCount, 1);
  assert.equal(stats.failedCount, 1);
  assert.equal(stats.validationFailedCount, 1);
  assert.equal(stats.successRate, 40);
  assert.equal(stats.avgLatencyMs, Math.round((100 + 7000 + 10 + 50) / 4));
});

test("summary skips providers without latest and does not bucket error", () => {
  const summary = summarizeProviders([
    { latest: null },
    { latest: { status: "error", latencyMs: 5, pingLatencyMs: null, checkedAt: "", message: "" } },
    { latest: { status: "maintenance", latencyMs: 20, pingLatencyMs: null, checkedAt: "", message: "" } },
  ]);
  assert.equal(summary.total, 3);
  assert.equal(summary.operational, 0);
  assert.equal(summary.maintenance, 1);
  assert.equal(summary.avgLatencyMs, Math.round((5 + 20) / 2));
});

test("maintenance overlay rewrites status only", () => {
  const point = presentPoint(
    { status: "operational", latencyMs: 12, pingLatencyMs: 3, checkedAt: "t", message: "ok" },
    true,
  );
  assert.equal(point.status, "maintenance");
  assert.equal(point.latencyMs, 12);
  assert.equal(point.checkedAt, "t");
});

test("availability matches the old rounding", () => {
  assert.equal(availabilityPct(1, 3), 33.33);
  assert.equal(availabilityPct(0, 0), null);
});

test("access and template type rules", () => {
  const admin = { id: "1", email: "a@b.c", role: "admin" as const, groupName: null };
  assert.equal(canManageGroup(admin, null), true);
  assert.equal(canManageGroup(admin, "alpha"), true);
  assert.equal(typesMatch("openai", "openai", "openai"), true);
  assert.equal(typesMatch("openai", "gemini"), false);
  assert.equal(pollIntervalLabel(270), "270 秒");
  assert.equal(pollIntervalLabel(300), "5 分钟");
});

test("api style defaults and allowed pairs", () => {
  assert.equal(defaultApiStyle("openai"), "openai-completions");
  assert.equal(defaultApiStyle("anthropic"), "native");
  assert.equal(defaultApiStyle("gemini"), "native");
  assert.equal(canonicalApiStyle("openai", "chat"), "openai-completions");
  assert.equal(canonicalApiStyle("openai", "responses"), "openai-responses");
  assert.equal(isApiStyleFor("openai", "openai-completions"), true);
  assert.equal(isApiStyleFor("openai", "openai-responses"), true);
  assert.equal(isApiStyleFor("openai", "chat"), true);
  assert.equal(isApiStyleFor("openai", "responses"), true);
  assert.equal(isApiStyleFor("openai", "native"), false);
  assert.equal(isApiStyleFor("anthropic", "native"), true);
  assert.equal(isApiStyleFor("anthropic", "chat"), false);
  assert.equal(isApiStyleFor("gemini", "native"), true);
  assert.equal(isApiStyleFor("gemini", "chat"), true);
  assert.equal(isApiStyleFor("gemini", "responses"), false);
});

test("legacy endpoints infer api style and normalize to a base URL", () => {
  const samples: Array<[ProviderType, string, ApiStyle, string]> = [
    ["openai", "https://api.openai.com/v1/chat/completions", "openai-completions", "https://api.openai.com/v1"],
    ["openai", "https://api.openai.com/v1/responses/", "openai-responses", "https://api.openai.com/v1"],
    [
      "openai",
      "https://example.openai.azure.com/openai/deployments/gpt-4o/chat/completions?api-version=2024-08-01",
      "openai-completions",
      "https://example.openai.azure.com/openai/deployments/gpt-4o?api-version=2024-08-01",
    ],
    ["anthropic", "https://api.anthropic.com/v1/messages", "native", "https://api.anthropic.com/v1"],
    [
      "gemini",
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
      "native",
      "https://generativelanguage.googleapis.com/v1beta",
    ],
    [
      "gemini",
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:streamGenerateContent/",
      "native",
      "https://generativelanguage.googleapis.com/v1beta",
    ],
    [
      "gemini",
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      "chat",
      "https://generativelanguage.googleapis.com/v1beta/openai",
    ],
  ];
  for (const [type, input, style, expected] of samples) {
    assert.equal(inferApiStyle(type, input), style);
    assert.equal(normalizeBaseURL(type, input, style), expected);
    assert.equal(normalizeBaseURL(type, expected, style), expected);
  }
});

test("empty paths get the default version and invalid URLs are rejected", () => {
  assert.equal(normalizeBaseURL("openai", "https://api.openai.com"), "https://api.openai.com/v1");
  assert.equal(normalizeBaseURL("anthropic", "https://api.anthropic.com/"), "https://api.anthropic.com/v1");
  assert.equal(normalizeBaseURL("gemini", "https://generativelanguage.googleapis.com"), "https://generativelanguage.googleapis.com/v1beta");
  assert.equal(
    normalizeBaseURL("gemini", "https://generativelanguage.googleapis.com", "chat"),
    "https://generativelanguage.googleapis.com/v1beta/openai",
  );
  assert.equal(normalizeBaseURL("openai", "  https://api.openai.com/v1/  "), "https://api.openai.com/v1");
  assert.equal(normalizeBaseURL("anthropic", "https://cf.api.fan/v1/messages?bate=true"), "https://cf.api.fan/v1");
  assert.equal(normalizeBaseURL("anthropic", "https://api-dmit.cubence.com/v1?beta=true"), "https://api-dmit.cubence.com/v1");
  assert.equal(
    normalizeBaseURL("openai", "https://example.openai.azure.com/openai/deployments/gpt-4o?api-version=2024-08-01&bate=true"),
    "https://example.openai.azure.com/openai/deployments/gpt-4o?api-version=2024-08-01",
  );
  assert.throws(() => normalizeBaseURL("openai", "   "), /不能为空/);
  assert.throws(() => normalizeBaseURL("openai", "not a url"), /格式无效/);
  assert.throws(() => normalizeBaseURL("openai", "ftp://files.example/v1"), /http 或 https/);
  assert.throws(() => normalizeBaseURL("anthropic", "https://api.anthropic.com/v1", "chat"), /不匹配/);
});

test("request query stays off the base URL and can be appended for checks", () => {
  assert.equal(legacyRequestQuery("https://cf.api.fan/v1/messages?bate=true"), "bate=true");
  assert.equal(legacyRequestQuery("https://api-dmit.cubence.com/v1?beta=true&api-version=1"), "beta=true");
  assert.equal(legacyRequestQuery("https://api.openai.com/v1"), null);
  assert.equal(normalizeRequestQuery(" ?bate=true "), "bate=true");
  assert.equal(normalizeRequestQuery(""), null);
  assert.equal(withRequestQuery("https://cf.api.fan/v1", "bate=true"), "https://cf.api.fan/v1?bate=true");
  assert.equal(
    withRequestQuery("https://example.openai.azure.com/openai/deployments/gpt-4o?api-version=2024-08-01", "bate=true"),
    "https://example.openai.azure.com/openai/deployments/gpt-4o?api-version=2024-08-01&bate=true",
  );
});

test("connection names drop a shared model suffix and board rows join connection plus model", () => {
  assert.equal(
    connectionNameFromConfigs([
      { name: "OpenAI / gpt-4o", model: "gpt-4o" },
      { name: "OpenAI / gpt-4o-mini", model: "gpt-4o-mini" },
    ]),
    "OpenAI",
  );
  assert.equal(
    connectionNameFromConfigs([
      { name: "备用线路 / gpt-4o", model: "gpt-4o" },
      { name: "主线路", model: "gpt-4o-mini" },
    ]),
    "备用线路",
  );
  assert.equal(connectionNameFromConfigs([{ name: "gpt-4o", model: "gpt-4o" }]), "gpt-4o");
  assert.equal(connectionNameFromConfigs([{ name: "  ", model: "gpt-4o" }]), "");
  assert.equal(connectionNameFromConfigs([]), "");
  assert.equal(monitoredModelName("OpenAI", "gpt-4o"), "OpenAI / gpt-4o");
  assert.equal(monitoredModelName("OpenAI / gpt-4o", "gpt-4o"), "OpenAI / gpt-4o");
  assert.equal(monitoredModelName("gpt-4o", "gpt-4o"), "gpt-4o");
  assert.equal(monitoredModelName("", "gpt-4o"), "gpt-4o");
  assert.equal(monitoredModelName("OpenAI", ""), "OpenAI");
});

test("site text limits and http links", () => {
  assert.equal(DEFAULT_SITE_TITLE, "Check CX");
  assert.equal(DEFAULT_SITE_DESCRIPTION, "AI 模型 API 健康监控");
  assert.equal(parseSiteTitle("  Check CX  "), "Check CX");
  assert.throws(() => parseSiteTitle("   "), /不能为空/);
  assert.throws(() => parseSiteTitle("a".repeat(SITE_TITLE_MAX + 1)), /不能超过/);
  assert.equal(parseSiteDescription(""), "");
  assert.throws(() => parseSiteDescription("a".repeat(SITE_DESCRIPTION_MAX + 1)), /不能超过/);
  assert.equal(parseSiteMaintenanceMessage("  今晚升级  "), "今晚升级");
  assert.equal(parseSiteMaintenanceMessage(""), "");
  assert.throws(() => parseSiteMaintenanceMessage("a".repeat(SITE_MAINTENANCE_MESSAGE_MAX + 1)), /不能超过/);
  assert.equal(siteMaintenanceMessage(""), DEFAULT_SITE_MAINTENANCE_MESSAGE);
  assert.equal(siteMaintenanceMessage("  今晚升级  "), "今晚升级");
  assert.equal(parsePublicHttpUrl("https://example.com/a?b=1", "链接"), "https://example.com/a?b=1");
  assert.equal(parsePublicHttpUrl("http://localhost:3000", "链接"), "http://localhost:3000/");
  assert.throws(() => parsePublicHttpUrl("javascript:alert(1)", "链接"), /http 或 https/);
  assert.throws(() => parsePublicHttpUrl("ftp://files.example", "链接"), /http 或 https/);
  assert.throws(() => parsePublicHttpUrl("not a url", "链接"), /格式无效/);
  assert.throws(() => parsePublicHttpUrl("", "链接"), /不能为空/);
  const links = parseFooterLinks([
    { text: "  ", url: "  " },
    { text: "备案", url: "https://beian.example/a" },
  ]);
  assert.deepEqual(links, [{ text: "备案", url: "https://beian.example/a", iconUrl: null }]);
  assert.equal(
    parseFooterLinks([{ text: "源码", url: "https://github.com/a", icon: "https://cdn.example/github.svg" }])[0]?.iconUrl,
    "https://cdn.example/github.svg",
  );
  assert.throws(() => parseFooterLinks([{ text: "源码", url: "https://github.com/a", icon: "javascript:alert(1)" }]), /页脚图标/);
  assert.throws(() => parseFooterLinks([{ text: "只有文字", url: "" }]), /同时填写/);
  assert.throws(
    () => parseFooterLinks(Array.from({ length: SITE_FOOTER_LINKS_MAX + 1 }, (_, index) => ({
      text: `链接${index}`,
      url: `https://example.com/${index}`,
    }))),
    /不能超过/,
  );
  assert.deepEqual(readFooterLinks([
    { text: "可用", url: "https://example.com" },
    { text: "坏协议", url: "javascript:alert(1)" },
    { text: "", url: "https://example.com" },
    null,
    { text: "带坏图标", url: "https://example.com/ok", iconUrl: "not a url" },
  ]), [
    { text: "可用", url: "https://example.com/", iconUrl: null },
    { text: "带坏图标", url: "https://example.com/ok", iconUrl: null },
  ]);
});

test("theme color normalizes and picks a readable foreground", () => {
  assert.equal(parseThemeColor(""), null);
  assert.equal(parseThemeColor("  #ABC "), "#aabbcc");
  assert.equal(parseThemeColor("#15201B"), "#15201b");
  assert.throws(() => parseThemeColor("#gg0000"), /十六进制/);
  assert.throws(() => parseThemeColor("#1234"), /十六进制/);
  assert.equal(themeForeground("#ffffff"), "#15201b");
  assert.equal(themeForeground("#fff"), "#15201b");
  assert.equal(themeForeground("#000000"), "#f2f4ef");
  assert.equal(themeForeground("#15201b"), "#f2f4ef");
  assert.equal(themeForeground("#f2f4ef"), "#15201b");
});

test("uploaded images are checked by magic bytes, not just the declared type", () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);
  const webp = new Uint8Array(12);
  webp.set([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
  const ico = Uint8Array.from([0x00, 0x00, 0x01, 0x00]);
  const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const scripted = new TextEncoder().encode('<svg><script>alert(1)</script></svg>');
  assert.equal(sniffSiteImage(png), "image/png");
  assert.equal(sniffSiteImage(jpeg), "image/jpeg");
  assert.equal(sniffSiteImage(webp), "image/webp");
  assert.equal(sniffSiteImage(ico), "image/x-icon");
  assert.equal(sniffSiteImage(svg), "image/svg+xml");
  assert.equal(sniffSiteImage(scripted), "image/svg+xml");
  assert.equal(sniffSiteImage(new TextEncoder().encode("<?xml version=\"1.0\"?><svg/>")), "image/svg+xml");
  assert.equal(sniffSiteImage(new TextEncoder().encode("<html></html>")), null);
  assert.equal(acceptSiteImage(png, "image/png"), "image/png");
  assert.equal(acceptSiteImage(jpeg, "image/jpg"), "image/jpeg");
  assert.equal(acceptSiteImage(png, ""), "image/png");
  assert.equal(acceptSiteImage(png, "application/octet-stream"), "image/png");
  assert.equal(acceptSiteImage(ico, "image/vnd.microsoft.icon"), "image/x-icon");
  assert.throws(() => acceptSiteImage(png, "image/jpeg"), /不一致/);
  assert.throws(() => acceptSiteImage(svg, "image/gif"), /不受支持/);
  assert.throws(() => acceptSiteImage(Uint8Array.from([1, 2, 3, 4]), "image/png"), /只支持/);
  assert.throws(() => acceptSiteImage(new Uint8Array(), "image/png"), /空的/);
  assert.throws(() => acceptSiteImage(new Uint8Array(SITE_IMAGE_MAX_BYTES + 1), "image/png"), /1MB/);
});

test("private addresses include special IPv4 ranges and their IPv6 representations", () => {
  for (const ip of [
    "0.255.255.255", "10.255.255.255", "127.0.0.1", "100.64.0.0", "100.127.255.255",
    "168.63.129.16", "169.254.169.254", "172.16.0.0", "172.31.255.255", "192.168.0.1",
    "192.0.0.1", "192.0.2.1", "198.51.100.1", "203.0.113.1",
    "224.0.0.0", "239.255.255.255", "240.0.0.0", "255.255.255.255",
    "::", "0:0:0:0:0:0:0:1", "fc00::", "FDFF::1", "fe80::1%eth0", "febf::1", "ff02::1",
    "::ffff:127.0.0.1", "0:0:0:0:0:FFFF:AC1F:FFFF", "[::ffff:a9fe:a9fe]", "::192.168.0.1",
    "64:ff9b::a00:1", "2001:db8::1",
  ]) assert.equal(isPrivateAddress(ip), true, ip);

  for (const ip of [
    "1.1.1.1", "100.63.255.255", "100.128.0.0", "172.15.255.255", "172.32.0.0", "192.0.0.9",
    "192.167.255.255", "192.169.0.0", "198.17.255.255", "198.18.0.0", "198.19.255.255", "198.20.0.0", "223.255.255.255",
    "2606:4700:4700::1111", "2001:4860:4860::8888", "::ffff:8.8.8.8", "::FFFF:ac20:0", "64:ff9b::808:808",
  ]) assert.equal(isPrivateAddress(ip), false, ip);
});

test("provider URLs reject local, private, link-local and metadata hosts", () => {
  for (const host of [
    "localhost:3000", "api.LocalHost.", "metadata.google.internal.", "metadata", "host.docker.internal",
    "0.0.0.0", "127.0.0.2", "127.1", "2130706433", "10.1.2.3", "172.16.0.1", "172.31.255.255",
    "192.168.10.10", "169.254.169.254", "100.100.100.200", "[::]", "[::1]", "[0:0:0:0:0:0:0:1]",
    "[fc00::1]", "[fdff::1]", "[fe80::1]", "[febf::1]", "[::ffff:127.0.0.1]", "[::ffff:a00:1]",
  ]) {
    assert.throws(() => normalizeBaseURL("openai", `http://${host}/v1`), /内网/, host);
  }
  for (const host of ["api.example.com", "172.15.1.1", "172.32.1.1", "8.8.8.8", "[2606:4700:4700::1111]"]) {
    assert.equal(normalizeBaseURL("openai", `https://${host}`), `https://${host}/v1`);
  }
});
