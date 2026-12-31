import { RUNTIME_LIMITS, applicationStatusLabel, type ApplicationStatus } from "@check-cx/domain";
import type { ReactNode } from "react";
import Link from "next/link";
import { Notification01Icon, SourceCodeIcon, SquareLock01Icon, UserGroupIcon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { ConnectionWorkbench, type ConnectionRow } from "@/components/admin/connections";
import { CreateTrigger, RecordSheet } from "@/components/admin/record-sheet";
import { GroupFields, NotificationFields, TemplateFields, UnitField, UserFields, type TemplateChoice } from "@/components/admin/fields";
import { jsonText, noticeLabel, siteLabel, splitTags } from "@/components/admin/meta";
import { SubmitButton } from "@/components/admin/submit-button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { listAdminUsers, listGroups, listNotifications, listTemplates } from "@check-cx/db";
type TemplateRow = Awaited<ReturnType<typeof listTemplates>>[number];
type GroupRow = Awaited<ReturnType<typeof listGroups>>[number];
type NoticeRow = Awaited<ReturnType<typeof listNotifications>>[number];
type UserRow = Awaited<ReturnType<typeof listAdminUsers>>[number];
const headClass = "h-8 px-3 font-mono text-[0.6875rem] font-normal tracking-[0.08em] text-muted-foreground uppercase";
const cellClass = "px-3 py-2 text-[0.8125rem]";
const monoClass = "px-3 py-2 font-mono text-[0.75rem]";
const nameClass = "px-3 py-2 text-[0.8125rem] font-medium";
function RecordTable({ columns, children, actionClass = "w-16" }: { columns: [string, string?][]; children: ReactNode; actionClass?: string }) {
  return (
    <Card className="gap-0 py-0">
      <Table className="min-w-72 table-fixed md:min-w-[34rem]">
        <TableHeader>
          <TableRow>
            {columns.map(([label, style]) => <TableHead key={label} className={cn(headClass, style)}>{label}</TableHead>)}
            <TableHead className={cn(headClass, "text-right", actionClass)}>操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </Card>
  );
}
function PenMark({ tone, children }: { tone: "operational" | "degraded" | "failed" | "maintenance" | "muted"; children: string }) {
  const toneClass = { operational: "bg-status-operational", degraded: "bg-status-degraded", failed: "bg-status-failed", maintenance: "bg-status-maintenance", muted: "bg-muted-foreground/45" }[tone];
  return <span className="inline-flex items-center gap-2 whitespace-nowrap"><span className={cn("size-2 shrink-0", toneClass)} aria-hidden />{children}</span>;
}
function keyCount(value: object | null | undefined): number {
  return !value || Array.isArray(value) ? 0 : Object.keys(value).length;
}
export function SectionHeading({ title, description, stats }: { title: string; description: string; stats?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex max-w-2xl flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {typeof stats === "string" ? <p className="shrink-0 font-mono text-xs text-muted-foreground">{stats}</p> : stats}
    </div>
  );
}
export function AdminDenied() {
  return (
    <Empty className="min-h-64 border border-dashed border-border bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon"><HugeiconsIcon icon={SquareLock01Icon} strokeWidth={2} /></EmptyMedia>
        <EmptyTitle>需要管理员权限</EmptyTitle>
        <EmptyDescription>登录后的账号需要在管理员名单里。</EmptyDescription>
      </EmptyHeader>
      <EmptyContent><Button asChild><Link href="/admin/configs">返回连接</Link></Button></EmptyContent>
    </Empty>
  );
}
function EmptyRecords({ icon, title, description, action }: { icon: typeof SourceCodeIcon; title: string; description: string; action?: string }) {
  return (
    <Empty className="min-h-64 border border-dashed border-border bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon"><HugeiconsIcon icon={icon} strokeWidth={2} /></EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {action ? <EmptyContent><CreateTrigger>{action}</CreateTrigger></EmptyContent> : null}
    </Empty>
  );
}
function EditCell({ kind, title, deleteName = title, wide, ...props }: {
  kind: "template" | "group" | "notification" | "user"; title: string; recordId: string; description: string;
  deleteName?: string; deleteDescription: string; wide?: boolean | "json"; children: ReactNode;
}) {
  return (
    <TableCell className={cn(cellClass, "text-right")}>
      <RecordSheet {...props} trigger={<Button type="button" variant="ghost" size="sm">编辑</Button>} title={title} op={`save-${kind}`} deleteOp={`delete-${kind}`} deleteTitle={`删除「${deleteName}」？`} wide={wide} />
    </TableCell>
  );
}
export function ConnectionList({ connections, templates, fallbackGroup, action }: {
  connections: ConnectionRow[]; templates: TemplateChoice[]; fallbackGroup: string | null; action: string;
}) {
  return <ConnectionWorkbench rows={connections} templates={templates} fallbackGroup={fallbackGroup} action={action} />;
}
export function TemplateList({ templates, refs, action }: { templates: TemplateRow[]; refs: { templateId: string | null }[]; action: string }) {
  const useCount = new Map<string, number>();
  for (const ref of refs) if (ref.templateId) useCount.set(ref.templateId, (useCount.get(ref.templateId) ?? 0) + 1);
  if (templates.length === 0) return <EmptyRecords icon={SourceCodeIcon} title="还没有模板" description="新建之后可以挂到连接里已勾选的同类型模型上，也可以从右上角导入。" action={action} />;
  return (
    <RecordTable columns={[["名称"], ["类型", "w-28"], ["请求头", "hidden w-24 md:table-cell"], ["元数据", "hidden w-24 sm:table-cell"], ["引用", "hidden w-16 sm:table-cell"]]}>
      {templates.map((template) => (
        <TableRow key={template.id}>
          <TableCell className={cn(nameClass, "truncate")} title={template.name}>{template.name}</TableCell>
          <TableCell className={monoClass}>{template.type}</TableCell>
          <TableCell className={cn(monoClass, "hidden md:table-cell")}>{keyCount(template.requestHeader)}</TableCell>
          <TableCell className={cn(monoClass, "hidden sm:table-cell")}>{keyCount(template.metadata)}</TableCell>
          <TableCell className={cn(monoClass, "hidden sm:table-cell")}>{useCount.get(template.id) ?? 0}</TableCell>
          <EditCell kind="template" title={template.name} description="保存后，引用它的连接模型在下一轮检查使用新的请求头和 metadata。" recordId={template.id} deleteDescription="引用它的连接模型将不再使用模板。" wide="json">
            <TemplateFields idPrefix={`template-${template.id}`} draft={{ name: template.name, type: template.type, requestHeader: jsonText(template.requestHeader), metadata: jsonText(template.metadata) }} />
          </EditCell>
        </TableRow>
      ))}
    </RecordTable>
  );
}
export function GroupList({ groups, configs, action }: { groups: GroupRow[]; configs: { groupName: string | null }[]; action: string }) {
  if (groups.length === 0) return <EmptyRecords icon={UserGroupIcon} title="还没有分组" description="新建之后，公开面板会按这个名字归类。" action={action} />;
  return (
    <RecordTable columns={[["分组名"], ["网站", "hidden md:table-cell"], ["标签", "hidden lg:table-cell"], ["连接", "hidden w-24 sm:table-cell"]]}>
      {groups.map((group) => {
        const tags = splitTags(group.tags);
        const site = siteLabel(group.websiteUrl);
        return (
          <TableRow key={group.id}>
            <TableCell className={cn(nameClass, "truncate")} title={group.groupName}>{group.groupName}</TableCell>
            <TableCell className={cn(monoClass, "hidden truncate md:table-cell")} title={group.websiteUrl ?? site}>{site}</TableCell>
            <TableCell className={cn(cellClass, "hidden lg:table-cell")}>{tags.length === 0 ? "—" : <span className="flex flex-wrap gap-1">{tags.map((tag) => <Badge key={tag} variant="outline">{tag}</Badge>)}</span>}</TableCell>
            <TableCell className={cn(monoClass, "hidden sm:table-cell")}>{configs.filter((config) => config.groupName === group.groupName).length}</TableCell>
            <EditCell kind="group" title={group.groupName} description="分组名改了之后，连接上的分组不会自动跟着改。" recordId={group.id} deleteDescription="删除后，这个分组不再出现在面板上。连接上的分组名会留着。">
              <GroupFields idPrefix={`group-${group.id}`} draft={{ groupName: group.groupName, websiteUrl: group.websiteUrl ?? "", tags: group.tags }} />
            </EditCell>
          </TableRow>
        );
      })}
    </RecordTable>
  );
}
export function NotificationList({ notices, action }: { notices: NoticeRow[]; action: string }) {
  if (notices.length === 0) return <EmptyRecords icon={Notification01Icon} title="还没有通知" description="新建一条之后，可以选择是否显示在面板上。" action={action} />;
  return (
    <RecordTable columns={[["级别", "w-24"], ["内容"], ["显示", "hidden w-24 sm:table-cell"]]}>
      {notices.map((notice) => {
        const text = notice.message.replace(/\s+/g, " ").trim();
        return (
          <TableRow key={notice.id}>
            <TableCell className={cellClass}><PenMark tone={notice.level === "error" ? "failed" : notice.level === "warning" ? "degraded" : "operational"}>{noticeLabel(notice.level)}</PenMark></TableCell>
            <TableCell className={cn(nameClass, "truncate")} title={notice.message}>{text || "—"}</TableCell>
            <TableCell className={cn(cellClass, "hidden sm:table-cell")}><PenMark tone={notice.isActive ? "operational" : "muted"}>{notice.isActive ? "显示" : "隐藏"}</PenMark></TableCell>
            <EditCell kind="notification" title={noticeLabel(notice.level)} description="内容按 Markdown 显示在面板上。" recordId={notice.id} deleteName={text.slice(0, 24) || "通知"} deleteDescription="删除后，这条通知不再出现在面板上。">
              <NotificationFields idPrefix={`notice-${notice.id}`} draft={{ message: notice.message, level: notice.level, isActive: notice.isActive }} />
            </EditCell>
          </TableRow>
        );
      })}
    </RecordTable>
  );
}
export function ApplicationList({ applications }: { applications: Array<{
  id: string; githubEmail: string; githubName: string; status: ApplicationStatus; groupName: string; subgroup: string | null; websiteUrl: string | null;
  type: string; endpoint: string; model: string; maskedKey: string; probeStatus: string | null; probeMessage: string | null;
}> }) {
  if (applications.length === 0) return <EmptyRecords icon={UserGroupIcon} title="还没有申请" description="首页提交并通过探测的申请会出现在这里。" />;
  return (
    <RecordTable actionClass="w-36" columns={[["申请人"], ["名称"], ["分组", "hidden w-28 sm:table-cell"], ["状态", "w-24"], ["探测", "hidden md:table-cell"]]}>
      {applications.map((application) => (
        <TableRow key={application.id}>
          <TableCell className={cellClass}>
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-medium" title={application.githubName}>{application.githubName}</span>
              <span className={cn(monoClass, "truncate px-0")} title={application.githubEmail}>{application.githubEmail}</span>
            </span>
          </TableCell>
          <TableCell className={cellClass}>
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-medium" title={application.groupName}>{application.groupName}</span>
              <span className={cn(monoClass, "truncate px-0")} title={`${application.type} ${application.endpoint} ${application.model}`}>{application.model} {application.maskedKey}</span>
            </span>
          </TableCell>
          <TableCell className={cn(cellClass, "hidden truncate sm:table-cell")} title={application.subgroup ?? ""}>{application.subgroup || "—"}</TableCell>
          <TableCell className={cellClass}><PenMark tone={application.status === "approved" ? "operational" : application.status === "rejected" ? "failed" : "degraded"}>{applicationStatusLabel(application.status)}</PenMark></TableCell>
          <TableCell className={cn(cellClass, "hidden md:table-cell")} title={application.probeMessage ?? ""}>{application.probeStatus ?? "—"}</TableCell>
          <TableCell className="px-3 py-2 text-right whitespace-normal">
            {application.status === "pending" ? (
              <span className="inline-flex flex-wrap justify-end gap-2">
                <form action="/api/admin" method="post"><input type="hidden" name="op" value="approve-application" /><input type="hidden" name="id" value={application.id} /><SubmitButton size="sm">通过</SubmitButton></form>
                <form action="/api/admin" method="post"><input type="hidden" name="op" value="reject-application" /><input type="hidden" name="id" value={application.id} /><SubmitButton size="sm" variant="outline">拒绝</SubmitButton></form>
              </span>
            ) : "—"}
          </TableCell>
        </TableRow>
      ))}
    </RecordTable>
  );
}
export function UserList({ users, action }: { users: UserRow[]; action: string }) {
  if (users.length === 0) return <EmptyRecords icon={UserMultipleIcon} title="还没有管理员" description="邀请管理员之后，这个邮箱才能登录管理后台。" action={action} />;
  return (
    <RecordTable columns={[["邮箱"], ["状态", "hidden w-24 sm:table-cell"]]}>
      {users.map((user) => (
        <TableRow key={user.id}>
          <TableCell className={cellClass}>
            <span className="flex min-w-0 items-center gap-2">
              <Avatar size="sm"><AvatarFallback className="font-mono">{user.email.trim().charAt(0).toUpperCase() || "?"}</AvatarFallback></Avatar>
              <span className="truncate font-medium" title={user.email}>{user.email}</span>
            </span>
          </TableCell>
          <TableCell className={cn(cellClass, "hidden sm:table-cell")}><PenMark tone={user.isActive ? "operational" : "muted"}>{user.isActive ? "启用" : "停用"}</PenMark></TableCell>
          <EditCell kind="user" title={user.email} description="被邀请的是管理员。邮箱需要和 GitHub 账号的主邮箱一致。" recordId={user.id} deleteDescription="删除后，这个邮箱不能再进入管理后台。">
            <UserFields idPrefix={`user-${user.id}`} draft={{ email: user.email, isActive: user.isActive }} />
          </EditCell>
        </TableRow>
      ))}
    </RecordTable>
  );
}
const numericSettings = [
  { id: "settings-poll", name: "pollIntervalSeconds", label: "检测间隔", unit: "秒", ...RUNTIME_LIMITS.pollIntervalSeconds, hint: "两次探测之间的等待" },
  { id: "settings-concurrency", name: "concurrency", label: "并发", unit: "个", ...RUNTIME_LIMITS.concurrency, hint: "同时进行的检查数" },
  { id: "settings-retention", name: "retentionDays", label: "保留", unit: "天", ...RUNTIME_LIMITS.retentionDays, hint: "检查记录保留多久" },
  { id: "settings-official", name: "officialStatusIntervalSeconds", label: "官方状态间隔", unit: "秒", ...RUNTIME_LIMITS.officialStatusIntervalSeconds, hint: "拉取官方状态的间隔" },
] as const;
function SettingCard({ children }: { children: ReactNode }) {
  return <Card className="mb-3 break-inside-avoid"><CardContent>{children}</CardContent></Card>;
}
export function SettingsForm({ settings }: {
  settings: { pollIntervalSeconds: number; concurrency: number; retentionDays: number; officialStatusIntervalSeconds: number; umamiUrl: string; umamiWebsiteId: string; umamiApiKeySet: boolean; umamiApiKeyHint: string; umamiTrackerEnabled: boolean; umamiRecorderEnabled: boolean };
}) {
  return (
    <form id="admin-settings" action="/api/admin" method="post">
      <input type="hidden" name="op" value="save-settings" />
      <div className="columns-1 gap-3 md:columns-2 xl:columns-3">
        {numericSettings.map(({ hint, ...field }) => (
          <SettingCard key={field.name}><UnitField {...field} defaultValue={settings[field.name]} description={`${hint}，允许 ${field.min}–${field.max} ${field.unit}。`} /></SettingCard>
        ))}
        {[{ id: "settings-umami-url", name: "umamiUrl", label: "Umami 地址", value: settings.umamiUrl, hint: "自托管 Umami 的地址。公开页面从这里加载跟踪代码和记录器代码。" }, { id: "settings-umami-website", name: "umamiWebsiteId", label: "网站 ID", value: settings.umamiWebsiteId, hint: "Umami 网站设置里的 Website ID。跟踪代码和记录器代码共用这一项。" }].map(({ id, name, label, value, hint }) => (
          <SettingCard key={name}><Field><FieldLabel htmlFor={id}>{label}</FieldLabel><Input id={id} name={name} defaultValue={value} className="font-mono" autoComplete="off" /><FieldDescription>{hint}</FieldDescription></Field></SettingCard>
        ))}
        <SettingCard>
          <Field>
            <FieldLabel htmlFor="settings-umami-key">API 密钥</FieldLabel>
            <Input id="settings-umami-key" name="umamiApiKey" type="password" autoComplete="new-password" placeholder={settings.umamiApiKeySet ? "留空则不修改" : ""} className="font-mono" />
            <FieldDescription>{settings.umamiApiKeySet ? `已保存 ${settings.umamiApiKeyHint}。在 Umami 的 API keys 里创建。` : "还没有 API 密钥。在 Umami 的 API keys 里创建。"}</FieldDescription>
            {settings.umamiApiKeySet ? <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" name="clearUmamiApiKey" value="on" />清除 API 密钥</label> : null}
          </Field>
        </SettingCard>
        <SettingCard>
          <Field orientation="horizontal">
            <Switch id="settings-umami-tracker" name="umamiTrackerEnabled" value="on" defaultChecked={settings.umamiTrackerEnabled} />
            <div className="flex min-w-0 flex-col gap-1"><FieldLabel htmlFor="settings-umami-tracker">跟踪代码</FieldLabel><FieldDescription>开启后，公开页面加载 Umami 的 script.js。管理后台不加载。</FieldDescription></div>
          </Field>
        </SettingCard>
        <SettingCard>
          <Field orientation="horizontal">
            <Switch id="settings-umami-recorder" name="umamiRecorderEnabled" value="on" defaultChecked={settings.umamiRecorderEnabled} />
            <div className="flex min-w-0 flex-col gap-1"><FieldLabel htmlFor="settings-umami-recorder">记录器代码</FieldLabel><FieldDescription>开启后，公开页面加载 Umami 的 recorder.js。需要同时开启跟踪代码。</FieldDescription></div>
          </Field>
        </SettingCard>
      </div>
    </form>
  );
}
