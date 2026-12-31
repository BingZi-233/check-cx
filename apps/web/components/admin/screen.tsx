import { getRuntimeSettings, listAdminUsers, listApplications, listConnections, listGroups, listNotifications, listTemplates } from "@check-cx/db";
import { parseVisitPeriod, type Actor, type TransferModule } from "@check-cx/domain";
import { AdminFeedback } from "@/components/admin/feedback";
import { ConnectionFields, GroupFields, NotificationFields, TemplateFields, UserFields } from "@/components/admin/fields";
import { AdminDenied, ApplicationList, ConnectionList, GroupList, NotificationList, SectionHeading, SettingsForm, TemplateList, UserList } from "@/components/admin/lists";
import { SiteForm } from "@/components/admin/site-form";
import { SubmitButton } from "@/components/admin/submit-button";
import { VisitPanel } from "@/components/admin/visits";
import { loadVisitReport } from "@/lib/umami-analytics";
import { readSite } from "@/lib/site";
import { ADMIN_NAV_GROUPS, isAdminSection, maskKey, sectionMeta, type AdminSectionId } from "@/components/admin/meta";
import { AdminShell, type AdminNavItem } from "@/components/admin/shell";
import { ModuleHeaderActions } from "@/components/admin/module-transfer";
import { TemplateHeaderActions } from "@/components/admin/template-transfer";
export async function AdminScreen({ actor, image = null, section, saved, error, keep = "", visitPeriod }: {
  actor: Actor; image?: string | null; section: string; saved?: string; error?: string; keep?: string; visitPeriod?: string;
}) {
  const current: AdminSectionId = isAdminSection(section) ? section : "configs";
  const meta = sectionMeta(current);
  const admin = actor.role === "admin";
  const period = parseVisitPeriod(visitPeriod);
  const [templates, connections, groups, notifications, users, settings, site, visitReport, applications] = await Promise.all([
    listTemplates(), listConnections(), listGroups(), listNotifications(),
    admin ? listAdminUsers() : Promise.resolve([]), getRuntimeSettings(), readSite(),
    current === "visits" && admin ? loadVisitReport(period) : Promise.resolve(null),
    admin ? listApplications() : Promise.resolve([]),
  ]);
  const visibleConnections = admin ? connections : [];
  const connectionRows = visibleConnections.map((connection) => ({
    id: connection.id, type: connection.type, endpoint: connection.endpoint, requestQuery: connection.requestQuery, apiStyle: connection.apiStyle,
    maskedKey: maskKey(connection.apiKey), enabled: connection.enabled, isMaintenance: connection.isMaintenance,
    groupName: connection.groupName?.trim() || null, subgroup: connection.subgroup,
    models: connection.models.map((model) => ({ name: model.model, enabled: model.enabled, templateId: model.templateId })),
  }));
  const templateRefs = connections.flatMap((connection) => connection.models.map((model) => ({ templateId: model.templateId })));
  const groupRefs = connections.map((connection) => ({ groupName: connection.groupName }));
  const allowed = current === "configs" || admin;
  const templateChoices = templates.map((template) => ({ id: template.id, name: template.name, type: template.type }));
  const counts: Record<AdminSectionId, number | null> = {
    configs: visibleConnections.length, templates: templates.length, groups: groups.length, notifications: notifications.length,
    applications: applications.filter((application) => application.status === "pending").length,
    users: users.length, visits: null, site: null, settings: null,
  };
  const items: AdminNavItem[] = (admin ? ADMIN_NAV_GROUPS.flatMap((group) => group.sections) : []).map((id) => ({
    id, label: sectionMeta(id).label, count: counts[id],
  }));
  return (
    <>
      <AdminFeedback saved={saved} error={error} keep={keep} />
      <AdminShell email={actor.email} image={image} section={current} sectionLabel={meta.label} items={items} brand={site.brand}
        actions={!allowed || current === "applications" ? null : current === "templates" ? <TemplateHeaderActions /> : <ModuleHeaderActions module={transferModule(current)} visitPeriod={period} />}
        create={allowed && meta.create ? { title: meta.createTitle, description: meta.createDescription, op: meta.saveOp, trigger: meta.create, wide: current === "templates" ? "json" : current === "configs", fields: createFields(current, templateChoices, actor.groupName) } : null}>
        {allowed ? (
          <>
            <SectionHeading title={meta.label} description={meta.description} stats={current === "settings" ? <SubmitButton form="admin-settings">保存</SubmitButton> : current === "site" ? <SubmitButton form="admin-site">保存</SubmitButton> : current === "visits" ? (visitReport?.status === "ready" ? `${visitReport.start} – ${visitReport.end}` : "Umami") : statsLine(current, { connections: visibleConnections, templates, groups, notifications, users, settings, siteTitle: site.title, applications })} />
            {current === "configs" ? <ConnectionList connections={connectionRows} templates={templateChoices} fallbackGroup={actor.groupName} action={meta.create} /> : null}
            {current === "templates" ? <TemplateList templates={templates} refs={templateRefs} action={meta.create} /> : null}
            {current === "groups" ? <GroupList groups={groups} configs={groupRefs} action={meta.create} /> : null}
            {current === "notifications" ? <NotificationList notices={notifications} action={meta.create} /> : null}
            {current === "applications" ? <ApplicationList applications={applications.map((application) => ({
              id: application.id, githubEmail: application.githubEmail, githubName: application.githubName, status: application.status,
              groupName: application.groupName, subgroup: application.subgroup, websiteUrl: application.websiteUrl, type: application.type, endpoint: application.endpoint,
              model: application.model, maskedKey: maskKey(application.apiKey), probeStatus: application.probeStatus, probeMessage: application.probeMessage,
            }))} /> : null}
            {current === "users" ? <UserList users={users} action={meta.create} /> : null}
            {current === "visits" && visitReport ? <VisitPanel period={period} report={visitReport} /> : null}
            {current === "site" ? <SiteForm site={{ title: site.title, description: site.description, logoUrl: site.logoUrl, hasLogo: site.hasLogo, logoPreview: site.logoSrc, faviconUrl: site.faviconUrl, hasFavicon: site.hasFavicon, faviconPreview: site.faviconPreview, footerText: site.footerText, footerLinks: site.footerLinks, themeColor: site.themeColor, maintenanceEnabled: site.maintenanceEnabled, maintenanceMessage: site.maintenanceMessage }} /> : null}
            {current === "settings" ? <SettingsForm settings={{ pollIntervalSeconds: settings.pollIntervalSeconds, concurrency: settings.concurrency, retentionDays: settings.retentionDays, officialStatusIntervalSeconds: settings.officialStatusIntervalSeconds, umamiUrl: settings.url, umamiWebsiteId: settings.websiteId, umamiApiKeySet: settings.apiKey.length > 0, umamiApiKeyHint: settings.apiKey ? maskKey(settings.apiKey) : "", umamiTrackerEnabled: settings.trackerEnabled, umamiRecorderEnabled: settings.recorderEnabled }} /> : null}
          </>
        ) : <AdminDenied />}
      </AdminShell>
    </>
  );
}
function transferModule(section: Exclude<AdminSectionId, "templates" | "applications">): TransferModule {
  return section === "configs" ? "connections" : section;
}
function createFields(section: AdminSectionId, templates: { id: string; name: string; type: string }[], groupName: string | null) {
  if (section === "configs") return <ConnectionFields idPrefix="connection-new" draft={null} templates={templates} fallbackGroup={groupName} />;
  if (section === "templates") return <TemplateFields idPrefix="template-new" draft={null} />;
  if (section === "groups") return <GroupFields idPrefix="group-new" draft={null} />;
  if (section === "notifications") return <NotificationFields idPrefix="notice-new" draft={null} />;
  if (section === "users") return <UserFields idPrefix="user-new" draft={null} />;
  return null;
}
function statsLine(section: AdminSectionId, data: {
  connections: { enabled: boolean; isMaintenance: boolean; models: unknown[] }[];
  templates: unknown[]; groups: unknown[]; notifications: { isActive: boolean }[]; users: { isActive: boolean }[];
  settings: { pollIntervalSeconds: number }; siteTitle: string; applications: { status: string }[];
}): string {
  if (section === "configs") {
    const enabled = data.connections.filter((connection) => connection.enabled).length;
    const maintenance = data.connections.filter((connection) => connection.isMaintenance).length;
    const models = data.connections.reduce((sum, connection) => sum + connection.models.length, 0);
    return `${data.connections.length} 条 · 启用 ${enabled} · 维护 ${maintenance} · 模型 ${models}`;
  }
  if (section === "templates") return `${data.templates.length} 条`;
  if (section === "groups") return `${data.groups.length} 个`;
  if (section === "notifications") return `${data.notifications.length} 条 · 显示 ${data.notifications.filter((notice) => notice.isActive).length}`;
  if (section === "applications") return `${data.applications.length} 条 · 待审 ${data.applications.filter((application) => application.status === "pending").length}`;
  if (section === "users") return `${data.users.length} 人 · 启用 ${data.users.filter((user) => user.isActive).length}`;
  if (section === "site") return data.siteTitle;
  return `间隔 ${data.settings.pollIntervalSeconds} 秒`;
}
