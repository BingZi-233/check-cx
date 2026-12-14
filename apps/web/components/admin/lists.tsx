import type { ReactNode } from "react";
import Link from "next/link";
import {
  Notification01Icon,
  SourceCodeIcon,
  SquareLock01Icon,
  UserGroupIcon,
  UserMultipleIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { ConnectionWorkbench, type ConnectionRow } from "@/components/admin/connections";
import { CreateTrigger, RecordSheet } from "@/components/admin/record-sheet";
import {
  GroupFields,
  NotificationFields,
  TemplateFields,
  UnitField,
  UserFields,
  type TemplateChoice,
} from "@/components/admin/fields";
import { jsonText, noticeLabel, roleLabel, siteLabel, splitTags } from "@/components/admin/meta";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/admin/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type {
  listAdminUsers,
  listGroups,
  listNotifications,
  listTemplates,
} from "@check-cx/db";

type TemplateRow = Awaited<ReturnType<typeof listTemplates>>[number];
type GroupRow = Awaited<ReturnType<typeof listGroups>>[number];
type NoticeRow = Awaited<ReturnType<typeof listNotifications>>[number];
type UserRow = Awaited<ReturnType<typeof listAdminUsers>>[number];

const headClass = "h-8 px-3 font-mono text-[0.6875rem] font-normal tracking-[0.08em] text-muted-foreground uppercase";
const cellClass = "px-3 py-2 text-[0.8125rem]";
const monoClass = "px-3 py-2 font-mono text-[0.75rem]";
const nameClass = "px-3 py-2 text-[0.8125rem] font-medium";

function Panel({ children }: { children: ReactNode }) {
  return <Card className="gap-0 py-0">{children}</Card>;
}

function PenMark({
  tone,
  children,
}: {
  tone: "operational" | "degraded" | "failed" | "maintenance" | "muted";
  children: string;
}) {
  const toneClass = {
    operational: "bg-status-operational",
    degraded: "bg-status-degraded",
    failed: "bg-status-failed",
    maintenance: "bg-status-maintenance",
    muted: "bg-muted-foreground/45",
  }[tone];
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className={cn("size-2 shrink-0", toneClass)} aria-hidden />
      {children}
    </span>
  );
}

function noticeTone(level: string): "operational" | "degraded" | "failed" {
  if (level === "error") return "failed";
  if (level === "warning") return "degraded";
  return "operational";
}

function keyCount(value: object | null | undefined): number {
  if (!value || Array.isArray(value)) return 0;
  return Object.keys(value).length;
}

function summary(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function SectionHeading({
  title,
  description,
  stats,
}: {
  title: string;
  description: string;
  stats?: ReactNode;
}) {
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
        <EmptyMedia variant="icon">
          <HugeiconsIcon icon={SquareLock01Icon} strokeWidth={2} />
        </EmptyMedia>
        <EmptyTitle>需要管理员权限</EmptyTitle>
        <EmptyDescription>成员只能管理自己分组里的连接。</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild>
          <Link href="/admin/configs">返回连接</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}

function EmptyRecords({
  icon,
  title,
  description,
  action,
}: {
  icon: typeof SourceCodeIcon;
  title: string;
  description: string;
  action: string;
}) {
  return (
    <Empty className="min-h-64 border border-dashed border-border bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <HugeiconsIcon icon={icon} strokeWidth={2} />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <CreateTrigger>{action}</CreateTrigger>
      </EmptyContent>
    </Empty>
  );
}

function EditButton() {
  return (
    <Button type="button" variant="ghost" size="sm">编辑</Button>
  );
}

export function ConnectionList({
  connections,
  templates,
  fallbackGroup,
  action,
}: {
  connections: ConnectionRow[];
  templates: TemplateChoice[];
  fallbackGroup: string | null;
  action: string;
}) {
  return <ConnectionWorkbench rows={connections} templates={templates} fallbackGroup={fallbackGroup} action={action} />;
}

function TemplateImportForm({
  id,
  op,
  title,
  description,
  hint,
}: {
  id: string;
  op: string;
  title: string;
  description: string;
  hint: string;
}) {
  return (
    <form action="/api/admin" method="post" encType="multipart/form-data" className="flex min-w-0 flex-col gap-3">
      <input type="hidden" name="op" value={op} />
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <Field>
        <FieldLabel htmlFor={id} className="sr-only">JSON 文件</FieldLabel>
        <div className="flex gap-2">
          <Input id={id} name="file" type="file" accept="application/json,.json" required className="min-w-0 flex-1" />
          <SubmitButton variant="outline" className="shrink-0">导入</SubmitButton>
        </div>
        <FieldDescription className="text-xs">{hint}</FieldDescription>
      </Field>
    </form>
  );
}

function TemplateTransfer() {
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>导入导出</CardTitle>
        <CardDescription>JSON 文件，单文件最大 8MB。</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm" asChild>
            <a href="/api/admin/templates">导出全部模板</a>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2 lg:gap-0 lg:divide-x">
        <div className="lg:pr-6">
          <TemplateImportForm
            id="template-bundle"
            op="import-template-bundle"
            title="整包导入"
            description="按 id、模型名，或名称加类型匹配，覆盖请求头和 metadata。会挂到连接里已勾选、且还没选用其他模板的同名模型。文件里没有的模板会保留。"
            hint="先导出，改完 JSON 再导入。"
          />
        </div>
        <div className="border-t pt-6 lg:border-t-0 lg:pt-0 lg:pl-6">
          <TemplateImportForm
            id="template-import"
            op="import-templates"
            title="导入模型目录"
            description="Codex 导出的 JSON。可调用的模型写成模板，并挂到连接里已勾选的同名模型；推理档位写进 metadata。隐藏和不可调用的模型会跳过。"
            hint="带推理档位的模型，连接接口请设为 Responses。"
          />
        </div>
      </CardContent>
    </Card>
  );
}

export function TemplateList({
  templates,
  refs,
  action,
}: {
  templates: TemplateRow[];
  refs: { templateId: string | null }[];
  action: string;
}) {
  const useCount = new Map<string, number>();
  for (const ref of refs) {
    if (!ref.templateId) continue;
    useCount.set(ref.templateId, (useCount.get(ref.templateId) ?? 0) + 1);
  }
  return (
    <div className="flex flex-col gap-6">
      {templates.length === 0 ? (
        <EmptyRecords icon={SourceCodeIcon} title="还没有模板" description="新建之后可以挂到连接里已勾选的同类型模型上，也可以从下方导入。" action={action} />
      ) : (
        <Panel>
          <Table className="min-w-72 table-fixed md:min-w-[34rem]">
            <TableHeader>
              <TableRow>
                <TableHead className={headClass}>名称</TableHead>
                <TableHead className={cn(headClass, "w-28")}>类型</TableHead>
                <TableHead className={cn(headClass, "hidden w-24 md:table-cell")}>请求头</TableHead>
                <TableHead className={cn(headClass, "hidden w-24 sm:table-cell")}>元数据</TableHead>
                <TableHead className={cn(headClass, "hidden w-16 sm:table-cell")}>引用</TableHead>
                <TableHead className={cn(headClass, "w-16 text-right")}>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {templates.map((template) => (
                <TableRow key={template.id}>
                  <TableCell className={cn(nameClass, "truncate")} title={template.name}>{template.name}</TableCell>
                  <TableCell className={monoClass}>{template.type}</TableCell>
                  <TableCell className={cn(monoClass, "hidden md:table-cell")}>{keyCount(template.requestHeader)}</TableCell>
                  <TableCell className={cn(monoClass, "hidden sm:table-cell")}>{keyCount(template.metadata)}</TableCell>
                  <TableCell className={cn(monoClass, "hidden sm:table-cell")}>{useCount.get(template.id) ?? 0}</TableCell>
                  <TableCell className={cn(cellClass, "text-right")}>
                    <RecordSheet
                      trigger={<EditButton />}
                      title={template.name}
                      description="保存后，引用它的连接模型在下一轮检查使用新的请求头和 metadata。"
                      op="save-template"
                      recordId={template.id}
                      deleteOp="delete-template"
                      deleteTitle={`删除「${template.name}」？`}
                      deleteDescription="引用它的连接模型将不再使用模板。"
                    >
                      <TemplateFields
                        idPrefix={`template-${template.id}`}
                        draft={{
                          name: template.name,
                          type: template.type,
                          requestHeader: jsonText(template.requestHeader),
                          metadata: jsonText(template.metadata),
                        }}
                      />
                    </RecordSheet>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      )}
      <TemplateTransfer />
    </div>
  );
}

export function GroupList({
  groups,
  configs,
  action,
}: {
  groups: GroupRow[];
  configs: { groupName: string | null }[];
  action: string;
}) {
  if (groups.length === 0) {
    return (
      <EmptyRecords icon={UserGroupIcon} title="还没有分组" description="新建之后，公开面板会按这个名字归类。" action={action} />
    );
  }
  return (
    <Panel>
      <Table className="min-w-72 table-fixed md:min-w-[34rem]">
        <TableHeader>
          <TableRow>
            <TableHead className={headClass}>分组名</TableHead>
            <TableHead className={cn(headClass, "hidden md:table-cell")}>网站</TableHead>
            <TableHead className={cn(headClass, "hidden lg:table-cell")}>标签</TableHead>
            <TableHead className={cn(headClass, "hidden w-24 sm:table-cell")}>连接</TableHead>
            <TableHead className={cn(headClass, "w-16 text-right")}>操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group) => {
            const tags = splitTags(group.tags);
            const site = siteLabel(group.websiteUrl);
            const count = configs.filter((config) => config.groupName === group.groupName).length;
            return (
              <TableRow key={group.id}>
                <TableCell className={cn(nameClass, "truncate")} title={group.groupName}>{group.groupName}</TableCell>
                <TableCell className={cn(monoClass, "hidden truncate md:table-cell")} title={group.websiteUrl ?? site}>
                  {site}
                </TableCell>
                <TableCell className={cn(cellClass, "hidden lg:table-cell")}>
                  {tags.length === 0 ? "—" : (
                    <span className="flex flex-wrap gap-1">
                      {tags.map((tag) => (
                        <Badge key={tag} variant="outline">{tag}</Badge>
                      ))}
                    </span>
                  )}
                </TableCell>
                <TableCell className={cn(monoClass, "hidden sm:table-cell")}>{count}</TableCell>
                <TableCell className={cn(cellClass, "text-right")}>
                  <RecordSheet
                    trigger={<EditButton />}
                    title={group.groupName}
                    description="分组名改了之后，连接和成员账号不会自动跟着改。"
                    op="save-group"
                    recordId={group.id}
                    deleteOp="delete-group"
                    deleteTitle={`删除「${group.groupName}」？`}
                    deleteDescription="删除后，这个分组不再出现在面板上。连接上的分组名会留着。"
                  >
                    <GroupFields
                      idPrefix={`group-${group.id}`}
                      draft={{
                        groupName: group.groupName,
                        websiteUrl: group.websiteUrl ?? "",
                        tags: group.tags,
                      }}
                    />
                  </RecordSheet>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Panel>
  );
}

export function NotificationList({ notices, action }: { notices: NoticeRow[]; action: string }) {
  if (notices.length === 0) {
    return (
      <EmptyRecords icon={Notification01Icon} title="还没有通知" description="新建一条之后，可以选择是否显示在面板上。" action={action} />
    );
  }
  return (
    <Panel>
      <Table className="min-w-72 table-fixed md:min-w-[34rem]">
        <TableHeader>
          <TableRow>
            <TableHead className={cn(headClass, "w-24")}>级别</TableHead>
            <TableHead className={headClass}>内容</TableHead>
            <TableHead className={cn(headClass, "hidden w-24 sm:table-cell")}>显示</TableHead>
            <TableHead className={cn(headClass, "w-16 text-right")}>操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {notices.map((notice) => {
            const text = summary(notice.message);
            return (
              <TableRow key={notice.id}>
                <TableCell className={cellClass}>
                  <PenMark tone={noticeTone(notice.level)}>{noticeLabel(notice.level)}</PenMark>
                </TableCell>
                <TableCell className={cn(nameClass, "truncate")} title={notice.message}>{text || "—"}</TableCell>
                <TableCell className={cn(cellClass, "hidden sm:table-cell")}>
                  <PenMark tone={notice.isActive ? "operational" : "muted"}>{notice.isActive ? "显示" : "隐藏"}</PenMark>
                </TableCell>
                <TableCell className={cn(cellClass, "text-right")}>
                  <RecordSheet
                    trigger={<EditButton />}
                    title={noticeLabel(notice.level)}
                    description="内容按 Markdown 显示在面板上。"
                    op="save-notification"
                    recordId={notice.id}
                    deleteOp="delete-notification"
                    deleteTitle={`删除「${text.slice(0, 24) || "通知"}」？`}
                    deleteDescription="删除后，这条通知不再出现在面板上。"
                  >
                    <NotificationFields
                      idPrefix={`notice-${notice.id}`}
                      draft={{ message: notice.message, level: notice.level, isActive: notice.isActive }}
                    />
                  </RecordSheet>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Panel>
  );
}

export function UserList({ users, action }: { users: UserRow[]; action: string }) {
  if (users.length === 0) {
    return (
      <EmptyRecords icon={UserMultipleIcon} title="还没有用户" description="邀请邮箱之后才能登录管理后台。" action={action} />
    );
  }
  return (
    <Panel>
      <Table className="min-w-72 table-fixed md:min-w-[34rem]">
        <TableHeader>
          <TableRow>
            <TableHead className={headClass}>邮箱</TableHead>
            <TableHead className={cn(headClass, "hidden w-24 sm:table-cell")}>角色</TableHead>
            <TableHead className={cn(headClass, "hidden md:table-cell")}>分组</TableHead>
            <TableHead className={cn(headClass, "hidden w-24 sm:table-cell")}>状态</TableHead>
            <TableHead className={cn(headClass, "w-16 text-right")}>操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => {
            const initial = user.email.trim().charAt(0).toUpperCase() || "?";
            return (
              <TableRow key={user.id}>
                <TableCell className={cellClass}>
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar size="sm">
                      <AvatarFallback className="font-mono">{initial}</AvatarFallback>
                    </Avatar>
                    <span className="truncate font-medium" title={user.email}>{user.email}</span>
                  </span>
                </TableCell>
                <TableCell className={cn(cellClass, "hidden sm:table-cell")}>
                  <Badge variant="outline">{roleLabel(user.role)}</Badge>
                </TableCell>
                <TableCell className={cn(monoClass, "hidden truncate md:table-cell")} title={user.groupName ?? ""}>
                  {user.groupName ?? "—"}
                </TableCell>
                <TableCell className={cn(cellClass, "hidden sm:table-cell")}>
                  <PenMark tone={user.isActive ? "operational" : "muted"}>{user.isActive ? "启用" : "停用"}</PenMark>
                </TableCell>
                <TableCell className={cn(cellClass, "text-right")}>
                  <RecordSheet
                    trigger={<EditButton />}
                    title={user.email}
                    description="邮箱需要和 GitHub 账号的主邮箱一致。"
                    op="save-user"
                    recordId={user.id}
                    deleteOp="delete-user"
                    deleteTitle={`删除「${user.email}」？`}
                    deleteDescription="删除后，这个邮箱不能再进入管理后台。"
                  >
                    <UserFields
                      idPrefix={`user-${user.id}`}
                      draft={{
                        email: user.email,
                        role: user.role,
                        groupName: user.groupName,
                        isActive: user.isActive,
                      }}
                    />
                  </RecordSheet>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Panel>
  );
}

export function SettingsForm({ settings }: {
  settings: {
    pollIntervalSeconds: number;
    concurrency: number;
    retentionDays: number;
    officialStatusIntervalSeconds: number;
    accountId: string;
    siteTag: string;
    beaconToken: string;
    host: string;
    aliases: string;
    apiTokenSet: boolean;
    apiTokenHint: string;
  };
}) {
  return (
    <form id="admin-settings" action="/api/admin" method="post">
      <input type="hidden" name="op" value="save-settings" />
      <div className="columns-1 gap-3 md:columns-2 xl:columns-3">
        <SettingCard>
          <UnitField
            id="settings-poll"
            name="pollIntervalSeconds"
            label="检测间隔"
            unit="秒"
            min={15}
            max={600}
            defaultValue={settings.pollIntervalSeconds}
            description="两次探测之间的等待，允许 15–600 秒。"
          />
        </SettingCard>
        <SettingCard>
          <UnitField
            id="settings-concurrency"
            name="concurrency"
            label="并发"
            unit="个"
            min={1}
            max={50}
            defaultValue={settings.concurrency}
            description="同时进行的检查数，允许 1–50 个。"
          />
        </SettingCard>
        <SettingCard>
          <UnitField
            id="settings-retention"
            name="retentionDays"
            label="保留"
            unit="天"
            min={7}
            max={365}
            defaultValue={settings.retentionDays}
            description="检查记录保留多久，允许 7–365 天。"
          />
        </SettingCard>
        <SettingCard>
          <UnitField
            id="settings-official"
            name="officialStatusIntervalSeconds"
            label="官方状态间隔"
            unit="秒"
            min={60}
            max={3600}
            defaultValue={settings.officialStatusIntervalSeconds}
            description="拉取官方状态的间隔，允许 60–3600 秒。"
          />
        </SettingCard>
        <SettingCard>
          <Field>
            <FieldLabel htmlFor="settings-analytics-host">主机名</FieldLabel>
            <Input id="settings-analytics-host" name="cloudflareHost" defaultValue={settings.host} className="font-mono" autoComplete="off" />
            <FieldDescription>公开页面用这个主机名的信标。子域名一并计入。</FieldDescription>
          </Field>
        </SettingCard>
        <SettingCard>
          <Field>
            <FieldLabel htmlFor="settings-analytics-account">账号 ID</FieldLabel>
            <Input id="settings-analytics-account" name="cloudflareAccountId" defaultValue={settings.accountId} className="font-mono" autoComplete="off" />
          </Field>
        </SettingCard>
        <SettingCard>
          <Field>
            <FieldLabel htmlFor="settings-analytics-site">站点编号</FieldLabel>
            <Input id="settings-analytics-site" name="cloudflareSiteTag" defaultValue={settings.siteTag} className="font-mono" autoComplete="off" />
            <FieldDescription>Web Analytics 地址里的站点编号，不是信标 token。</FieldDescription>
          </Field>
        </SettingCard>
        <SettingCard>
          <Field>
            <FieldLabel htmlFor="settings-analytics-beacon">信标 token</FieldLabel>
            <Input id="settings-analytics-beacon" name="cloudflareBeaconToken" defaultValue={settings.beaconToken} className="font-mono" autoComplete="off" />
          </Field>
        </SettingCard>
        <SettingCard>
          <Field>
            <FieldLabel htmlFor="settings-analytics-aliases">其他域名</FieldLabel>
            <Textarea id="settings-analytics-aliases" name="cloudflareAliases" defaultValue={settings.aliases} className="font-mono" autoComplete="off" />
            <FieldDescription>每条是 主机名|站点编号|信标 token，多条用分号隔开。保存之后以这里的值为准。</FieldDescription>
          </Field>
        </SettingCard>
        <SettingCard>
          <Field>
            <FieldLabel htmlFor="settings-analytics-token">只读令牌</FieldLabel>
            <Input id="settings-analytics-token" name="cloudflareApiToken" type="password" autoComplete="new-password" placeholder={settings.apiTokenSet ? "留空则不修改" : ""} className="font-mono" />
            <FieldDescription>
              {settings.apiTokenSet ? `已保存 ${settings.apiTokenHint}。权限只需 Account Analytics Read。` : "还没有只读令牌。权限只需 Account Analytics Read。"}
            </FieldDescription>
            {settings.apiTokenSet ? (
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" name="clearCloudflareApiToken" value="on" />
                清除只读令牌
              </label>
            ) : null}
          </Field>
        </SettingCard>
      </div>
    </form>
  );
}

function SettingCard({ children }: { children: ReactNode }) {
  return (
    <Card className="mb-3 break-inside-avoid">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
