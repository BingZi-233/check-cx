"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  Activity01Icon,
  Add01Icon,
  Analytics01Icon,
  DashboardBrowsingIcon,
  Logout01Icon,
  Notification01Icon,
  Globe02Icon,
  SlidersHorizontalIcon,
  SourceCodeIcon,
  UserGroupIcon,
  UserMultipleIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { SiteFooter } from "@/components/status/site-footer";
import { Wordmark } from "@/components/status/wordmark";
import type { SiteBrand } from "@/lib/brand";
import { RecordSheet } from "@/components/admin/record-sheet";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";

const ICONS = {
  configs: Activity01Icon,
  templates: SourceCodeIcon,
  groups: UserGroupIcon,
  notifications: Notification01Icon,
  visits: Analytics01Icon,
  users: UserMultipleIcon,
  site: Globe02Icon,
  settings: SlidersHorizontalIcon,
} as const;

const reduceMotion = `
@media (prefers-reduced-motion: reduce) {
  [data-slot="sheet-content"],
  [data-slot="sheet-overlay"],
  [data-slot="alert-dialog-content"],
  [data-slot="alert-dialog-overlay"],
  [data-slot="dropdown-menu-content"],
  [data-slot="sidebar-wrapper"],
  [data-slot="sidebar-container"],
  [data-slot="sidebar-gap"] {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
`;

export type AdminNavItem = {
  id: keyof typeof ICONS;
  label: string;
  count: number | null;
};

export function AdminShell({
  email,
  role,
  groupName,
  section,
  sectionLabel,
  items,
  brand,
  create,
  children,
}: {
  email: string;
  role: "admin" | "member";
  groupName: string | null;
  section: string;
  sectionLabel: string;
  items: AdminNavItem[];
  brand: SiteBrand;
  create: {
    title: string;
    description: string;
    op: string;
    trigger: string;
    wide?: boolean;
    fields: ReactNode;
  } | null;
  children: ReactNode;
}) {
  const initial = email.trim().charAt(0).toUpperCase() || "?";
  return (
    <>
      <style>{reduceMotion}</style>
      <SidebarProvider>
        <Sidebar collapsible="icon">
          <SidebarHeader className="border-b border-sidebar-border">
            <div className="flex h-12 items-center gap-2 overflow-hidden px-3 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
              <div className="min-w-0 group-data-[collapsible=icon]:w-5 group-data-[collapsible=icon]:overflow-hidden">
                <Wordmark title={brand.title} logoSrc={brand.logoSrc} />
              </div>
              <span className="font-mono text-[0.6875rem] tracking-[0.08em] text-muted-foreground uppercase group-data-[collapsible=icon]:hidden">
                管理
              </span>
            </div>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel className="font-mono text-[0.6875rem] font-normal tracking-[0.08em] uppercase">
                分区
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {items.map((item) => (
                    <SidebarMenuItem key={item.id}>
                      <SidebarMenuButton
                        asChild
                        isActive={item.id === section}
                        tooltip={item.count == null ? item.label : `${item.label} ${item.count}`}
                        className={item.count == null ? undefined : "pr-10"}
                      >
                        <Link href={`/admin/${item.id}`}>
                          <HugeiconsIcon icon={ICONS[item.id]} strokeWidth={2} />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                      {item.count == null ? null : (
                        <SidebarMenuBadge className="font-mono text-[0.6875rem] text-muted-foreground">
                          {item.count}
                        </SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter className="border-t border-sidebar-border">
            <SidebarMenu>
              <SidebarMenuItem>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <SidebarMenuButton size="lg" className="h-auto min-h-12 items-center py-2" tooltip={email} aria-label="账号菜单">
                      <Avatar size="sm" className="shrink-0">
                        <AvatarFallback className="font-mono">{initial}</AvatarFallback>
                      </Avatar>
                      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] items-center text-left leading-tight group-data-[collapsible=icon]:hidden">
                        <span className="truncate" title={email}>{email}</span>
                        <span className="mt-1 flex min-w-0 items-center gap-1">
                          <Badge variant="outline">{role === "admin" ? "管理员" : "成员"}</Badge>
                          {groupName ? (
                            <span className="truncate font-mono text-[0.625rem] text-muted-foreground" title={groupName}>
                              {groupName}
                            </span>
                          ) : null}
                        </span>
                      </div>
                    </SidebarMenuButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent side="top" align="start" className="w-56">
                    <DropdownMenuGroup>
                      <DropdownMenuItem asChild>
                        <Link href="/">
                          <HugeiconsIcon icon={DashboardBrowsingIcon} strokeWidth={2} />
                          查看状态面板
                        </Link>
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <form action="/admin/sign-out" method="post">
                      <DropdownMenuItem asChild>
                        <button type="submit">
                          <HugeiconsIcon icon={Logout01Icon} strokeWidth={2} />
                          退出
                        </button>
                      </DropdownMenuItem>
                    </form>
                  </DropdownMenuContent>
                </DropdownMenu>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
          <SidebarRail />
        </Sidebar>
        <SidebarInset className="min-w-0 bg-transparent">
          <header className="sticky top-0 z-20 flex min-h-12 items-center gap-2 border-b bg-background px-3">
            <SidebarTrigger />
            <Separator orientation="vertical" className="h-4 data-vertical:self-center" />
            <div className="flex min-w-0 md:hidden">
              <Wordmark title={brand.title} logoSrc={brand.logoSrc} href="/admin/configs" />
            </div>
            <Breadcrumb aria-label="管理导航" className="hidden min-w-0 md:block">
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link href="/admin/configs">管理</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage className="truncate">{sectionLabel}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            {create ? (
              <div className="ml-auto shrink-0">
                <RecordSheet
                  sheetId="create"
                  title={create.title}
                  description={create.description}
                  op={create.op}
                  wide={create.wide}
                  trigger={
                    <Button type="button">
                      <HugeiconsIcon icon={Add01Icon} strokeWidth={2} data-icon="inline-start" />
                      {create.trigger}
                    </Button>
                  }
                >
                  {create.fields}
                </RecordSheet>
              </div>
            ) : null}
          </header>
          <div className="flex min-w-0 flex-1 flex-col gap-6 px-4 py-6 md:px-6">{children}</div>
          <SiteFooter text={brand.footerText} links={brand.footerLinks} className="md:px-6" />
        </SidebarInset>
      </SidebarProvider>
    </>
  );
}
