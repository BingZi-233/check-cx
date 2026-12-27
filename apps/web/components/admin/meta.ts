import { API_STYLES, isProviderType, type ProviderType } from "@check-cx/domain";
export const ADMIN_SECTIONS = [
  { id: "configs", label: "连接", description: "一条连接是一个地址和密钥。勾选的每个模型单独检测，也可以各自选择请求模板。可以整包导入导出。", create: "新建连接", createTitle: "新建连接", createDescription: "拉取模型并勾选要检测的模型。取消勾选会删除该模型的历史。", saveOp: "save-connection" },
  { id: "templates", label: "模板", description: "请求头和 metadata 会合并进选用了该模板的检查。在连接里按模型选用。可以整包导入导出，也可以导入 Codex 模型目录或 Claude 模板。", create: "新建模板", createTitle: "新建模板", createDescription: "请求头和 metadata 都是 JSON 对象。", saveOp: "save-template" },
  { id: "groups", label: "分组", description: "公开面板按分组展示。可以整包导入导出。", create: "新建分组", createTitle: "新建分组", createDescription: "分组名要和连接上的分组一致。", saveOp: "save-group" },
  { id: "notifications", label: "通知", description: "显示中的通知会出现在状态面板顶部。可以整包导入导出。", create: "新建通知", createTitle: "新建通知", createDescription: "内容按 Markdown 显示在面板上。", saveOp: "save-notification" },
  { id: "applications", label: "申请", description: "首页提交的收录申请。通过后会写入分组和连接，并开始检测。", create: "", createTitle: "", createDescription: "", saveOp: "" },
  { id: "visits", label: "访问", description: "公开页面的浏览量、来源、地区和设备，数据来自 Umami。可以导出当前统计。", create: "", createTitle: "", createDescription: "", saveOp: "" },
  { id: "users", label: "管理员", description: "能被邀请的都是管理员。邮箱需要和 GitHub 账号的主邮箱一致。可以整包导入导出。", create: "邀请管理员", createTitle: "邀请管理员", createDescription: "保存后，这个邮箱可以用 GitHub 登录管理后台。", saveOp: "save-user" },
  { id: "site", label: "网站", description: "标题、说明、标志、页脚、主题色和全站维护。公开面板和管理后台一起用。可以整包导入导出。", create: "", createTitle: "", createDescription: "", saveOp: "save-site" },
  { id: "settings", label: "运行设置", description: "检查间隔、并发、保留时间，以及 Umami 跟踪代码和记录器代码。保存后以这里的值为准。可以整包导入导出。", create: "", createTitle: "", createDescription: "", saveOp: "save-settings" },
] as const;
export type AdminSectionId = (typeof ADMIN_SECTIONS)[number]["id"];
export const ADMIN_NAV_GROUPS = [
  { id: "checks", label: "检测", sections: ["configs", "templates", "groups"] },
  { id: "board", label: "面板", sections: ["notifications", "applications", "visits"] },
  { id: "system", label: "系统", sections: ["users", "site", "settings"] },
] as const satisfies readonly { readonly id: string; readonly label: string; readonly sections: readonly AdminSectionId[] }[];
type FlattenNavSections<Groups extends readonly { readonly sections: readonly AdminSectionId[] }[]> =
  Groups extends readonly [infer Head extends { readonly sections: readonly AdminSectionId[] }, ...infer Tail extends readonly { readonly sections: readonly AdminSectionId[] }[]]
    ? readonly [...Head["sections"], ...FlattenNavSections<Tail>]
    : readonly [];
type AdminNavSectionIds = FlattenNavSections<typeof ADMIN_NAV_GROUPS>;
type AdminNavGroupsCoverSections = [Exclude<AdminSectionId, AdminNavSectionIds[number]>] extends [never]
  ? AdminNavSectionIds["length"] extends (typeof ADMIN_SECTIONS)["length"] ? true : never
  : never;
const adminNavGroupsCoverSections: AdminNavGroupsCoverSections = true;
void adminNavGroupsCoverSections;
export function isAdminSection(value: string): value is AdminSectionId { return ADMIN_SECTIONS.some((item) => item.id === value); }
export function sectionMeta(value: string) { return ADMIN_SECTIONS.find((item) => item.id === value) ?? ADMIN_SECTIONS[0]; }
const STYLE_LABEL: Record<string, string> = {
  "openai:openai-completions": "openai-completions",
  "openai:openai-responses": "openai-responses",
  "anthropic:native": "messages",
  "gemini:native": "原生",
  "gemini:chat": "openai-completions",
};
export function apiStyleLabel(type: string, style: string): string { return STYLE_LABEL[`${type}:${style}`] ?? style; }
export function apiStyleOptions(type: string): readonly (readonly [string, string])[] {
  const provider: ProviderType = isProviderType(type) ? type : "openai";
  return API_STYLES[provider].map((style) => [style, apiStyleLabel(provider, style)] as const);
}
export const PROVIDERS = [["openai", "openai"], ["anthropic", "anthropic"], ["gemini", "gemini"]] as const;
export const LEVELS = [["info", "提示"], ["warning", "注意"], ["error", "故障"]] as const;
export function maskKey(value: string): string { return value.length <= 4 ? "••••" : `••••${value.slice(-4)}`; }
export function siteLabel(value: string | null): string {
  if (!value) return "—";
  try { return new URL(value).host; } catch { return value; }
}
export function splitTags(value: string): string[] { return value.split(/[,，]/).map((item) => item.trim()).filter(Boolean); }
export function jsonText(value: object | null | undefined): string { return JSON.stringify(value ?? {}, null, 2); }
export function noticeLabel(level: string): string { return level === "error" ? "故障" : level === "warning" ? "注意" : "提示"; }
export function readNotice(search: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (key === "saved" || key === "error" || value == null) continue;
    for (const item of Array.isArray(value) ? value : [value]) params.append(key, item);
  }
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  return { saved: first(search.saved), error: first(search.error), keep: params.toString() };
}
