import {
  getRuntimeSettings,
  listAdminUsers,
  listConnections,
  listGroups,
  listModels,
  listNotifications,
  listTemplates,
} from "@check-cx/db";
import type { Actor } from "@check-cx/domain";
import { AdminFeedback } from "@/components/admin/feedback";
import {
  ConnectionFields,
  GroupFields,
  ModelFields,
  NotificationFields,
  TemplateFields,
  UserFields,
} from "@/components/admin/fields";
import {
  AdminDenied,
  ConnectionList,
  GroupList,
  ModelList,
  NotificationList,
  SectionHeading,
  SettingsForm,
  TemplateList,
  UserList,
} from "@/components/admin/lists";
import { SiteForm } from "@/components/admin/site-form";
import { readSite } from "@/lib/site";
import { isAdminSection, maskKey, sectionMeta, type AdminSectionId } from "@/components/admin/meta";
import { AdminShell, type AdminNavItem } from "@/components/admin/shell";

export async function AdminScreen({
  actor,
  section,
  saved,
  error,
  keep = "",
}: {
  actor: Actor;
  section: string;
  saved?: string;
  error?: string;
  keep?: string;
}) {
  const current: AdminSectionId = isAdminSection(section) ? section : "configs";
  const meta = sectionMeta(current);
  const admin = actor.role === "admin";
  const [templates, models, connections, groups, notifications, users, settings, site] = await Promise.all([
    listTemplates(),
    listModels(),
    listConnections(),
    listGroups(),
    listNotifications(),
    admin ? listAdminUsers() : Promise.resolve([]),
    getRuntimeSettings(),
    readSite(),
  ]);
  const visibleConnections = connections.filter((connection) => admin || connection.groupName === actor.groupName);
  const connectionRows = visibleConnections.map((connection) => ({
    id: connection.id,
    name: connection.name,
    type: connection.type,
    endpoint: connection.endpoint,
    apiStyle: connection.apiStyle,
    maskedKey: maskKey(connection.apiKey),
    enabled: connection.enabled,
    isMaintenance: connection.isMaintenance,
    groupName: connection.groupName,
    models: connection.models.map((model) => ({ name: model.model, enabled: model.enabled })),
  }));
  const modelRefs = connections.flatMap((connection) => connection.models.map((model) => ({ modelId: model.modelId })));
  const groupRefs = connections.map((connection) => ({ groupName: connection.groupName }));
  const allowed = current === "configs" || admin;
  const templateChoices = templates.map((template) => ({ id: template.id, name: template.name }));
  const counts: Record<AdminSectionId, number | null> = {
    configs: visibleConnections.length,
    models: models.length,
    templates: templates.length,
    groups: groups.length,
    notifications: notifications.length,
    users: users.length,
    site: null,
    settings: null,
  };
  const items: AdminNavItem[] = (admin
    ? (["configs", "models", "templates", "groups", "notifications", "users", "site", "settings"] as const)
    : (["configs"] as const)
  ).map((id) => ({
    id,
    label: sectionMeta(id).label,
    count: counts[id],
  }));

  return (
    <>
      <AdminFeedback saved={saved} error={error} keep={keep} />
      <AdminShell
        email={actor.email}
        role={actor.role}
        groupName={actor.groupName}
        section={current}
        sectionLabel={meta.label}
        items={items}
        brand={site.brand}
        create={allowed && meta.create ? {
          title: meta.createTitle,
          description: meta.createDescription,
          op: meta.saveOp,
          trigger: meta.create,
          wide: current === "configs",
          fields: createFields(current, templateChoices, actor.groupName),
        } : null}
      >
        {allowed ? (
          <>
            <SectionHeading title={meta.label} description={meta.description} stats={statsLine(current, {
              connections: visibleConnections,
              models,
              templates,
              groups,
              notifications,
              users,
              settings,
              siteTitle: site.title,
            })} />
            {current === "configs" ? (
              <ConnectionList connections={connectionRows} fallbackGroup={actor.groupName} action={meta.create} />
            ) : null}
            {current === "models" ? (
              <ModelList models={models} templates={templateChoices} configs={modelRefs} action={meta.create} />
            ) : null}
            {current === "templates" ? <TemplateList templates={templates} action={meta.create} /> : null}
            {current === "groups" ? <GroupList groups={groups} configs={groupRefs} action={meta.create} /> : null}
            {current === "notifications" ? <NotificationList notices={notifications} action={meta.create} /> : null}
            {current === "users" ? <UserList users={users} action={meta.create} /> : null}
            {current === "site" ? (
              <SiteForm
                site={{
                  title: site.title,
                  description: site.description,
                  logoUrl: site.logoUrl,
                  hasLogo: site.hasLogo,
                  logoPreview: site.logoSrc,
                  faviconUrl: site.faviconUrl,
                  hasFavicon: site.hasFavicon,
                  faviconPreview: site.faviconPreview,
                  footerText: site.footerText,
                  footerLinks: site.footerLinks,
                  themeColor: site.themeColor,
                }}
              />
            ) : null}
            {current === "settings" ? <SettingsForm settings={settings} /> : null}
          </>
        ) : (
          <AdminDenied />
        )}
      </AdminShell>
    </>
  );
}

function createFields(
  section: AdminSectionId,
  templates: { id: string; name: string }[],
  groupName: string | null,
) {
  if (section === "configs") return <ConnectionFields idPrefix="connection-new" draft={null} fallbackGroup={groupName} />;
  if (section === "models") return <ModelFields idPrefix="model-new" draft={null} templates={templates} />;
  if (section === "templates") return <TemplateFields idPrefix="template-new" draft={null} />;
  if (section === "groups") return <GroupFields idPrefix="group-new" draft={null} />;
  if (section === "notifications") return <NotificationFields idPrefix="notice-new" draft={null} />;
  if (section === "users") return <UserFields idPrefix="user-new" draft={null} />;
  return null;
}

function statsLine(
  section: AdminSectionId,
  data: {
    connections: { enabled: boolean; isMaintenance: boolean; models: unknown[] }[];
    models: unknown[];
    templates: unknown[];
    groups: unknown[];
    notifications: { isActive: boolean }[];
    users: { isActive: boolean }[];
    settings: { pollIntervalSeconds: number };
    siteTitle: string;
  },
): string {
  if (section === "configs") {
    const enabled = data.connections.filter((connection) => connection.enabled).length;
    const maintenance = data.connections.filter((connection) => connection.isMaintenance).length;
    const models = data.connections.reduce((sum, connection) => sum + connection.models.length, 0);
    return `${data.connections.length} 条 · 启用 ${enabled} · 维护 ${maintenance} · 模型 ${models}`;
  }
  if (section === "models") return `${data.models.length} 条`;
  if (section === "templates") return `${data.templates.length} 条`;
  if (section === "groups") return `${data.groups.length} 个`;
  if (section === "notifications") {
    const active = data.notifications.filter((notice) => notice.isActive).length;
    return `${data.notifications.length} 条 · 显示 ${active}`;
  }
  if (section === "users") {
    const active = data.users.filter((user) => user.isActive).length;
    return `${data.users.length} 人 · 启用 ${active}`;
  }
  if (section === "site") return data.siteTitle;
  return `间隔 ${data.settings.pollIntervalSeconds} 秒`;
}
