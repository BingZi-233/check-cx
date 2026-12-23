"use client";

import { useState, type ReactNode } from "react";
import {
  parseThemeColor,
  SITE_DESCRIPTION_MAX,
  SITE_FOOTER_LINKS_MAX,
  SITE_FOOTER_TEXT_MAX,
  SITE_LINK_TEXT_MAX,
  SITE_MAINTENANCE_MESSAGE_MAX,
  SITE_TITLE_MAX,
  SITE_URL_MAX,
  type SiteFooterLink,
} from "@check-cx/domain";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const ACCEPT = "image/png,image/jpeg,image/webp,image/svg+xml,image/x-icon,image/vnd.microsoft.icon";

export interface SiteFormValues {
  title: string;
  description: string;
  logoUrl: string | null;
  hasLogo: boolean;
  logoPreview: string | null;
  faviconUrl: string | null;
  hasFavicon: boolean;
  faviconPreview: string | null;
  footerText: string;
  footerLinks: SiteFooterLink[];
  themeColor: string | null;
  maintenanceEnabled: boolean;
  maintenanceMessage: string;
}

type Source = "keep" | "upload" | "url" | "clear";

function pickerHex(text: string): string {
  try {
    return parseThemeColor(text) ?? "#15201b";
  } catch {
    return "#15201b";
  }
}

function ThemeColorField({ value }: { value: string | null }) {
  const [text, setText] = useState(value ?? "");
  return (
    <Field>
      <FieldLabel htmlFor="site-theme">主题色</FieldLabel>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label="拾取主题色"
          value={pickerHex(text)}
          onChange={(event) => setText(event.target.value)}
          className="size-7 shrink-0 cursor-pointer rounded-md border border-input bg-transparent p-0.5"
        />
        <Input
          id="site-theme"
          name="themeColor"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="#15201b"
          spellCheck={false}
          className="font-mono"
        />
        <Button type="button" variant="outline" onClick={() => setText("")}>
          恢复默认
        </Button>
      </div>
      <FieldDescription>留空就用面板原来的主色。按钮和勾选框会改成这个颜色，文字按深浅自动配。</FieldDescription>
    </Field>
  );
}

function MarkField({
  prefix,
  label,
  preview,
  url,
  uploaded,
  emptyHint,
}: {
  prefix: "logo" | "favicon";
  label: string;
  preview: string | null;
  url: string | null;
  uploaded: boolean;
  emptyHint: string;
}) {
  const [source, setSource] = useState<Source>("keep");
  const hasCurrent = uploaded || Boolean(url);
  const shown = source === "clear" ? null : preview;
  const current = uploaded ? "当前是上传的图片。" : url ? "当前是外链。" : emptyHint;
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex items-center gap-3">
        {shown ? (
          // 预览可能是外链，主机不固定。
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shown}
            alt=""
            width={40}
            height={40}
            referrerPolicy="no-referrer"
            className="size-10 rounded-md border border-border bg-background object-contain"
          />
        ) : (
          <span className="flex size-10 items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">
            无
          </span>
        )}
        <p className="text-xs text-muted-foreground">
          {source === "clear" ? "保存后会去掉。" : current}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          type="single"
          value={source === "upload" || source === "url" ? source : ""}
          onValueChange={(value) => {
            if (value === "upload" || value === "url") setSource(value);
            else if (source !== "clear") setSource("keep");
          }}
          variant="outline"
          size="sm"
          spacing={0}
          aria-label={`${label}来源`}
        >
          <ToggleGroupItem value="upload">上传</ToggleGroupItem>
          <ToggleGroupItem value="url">链接</ToggleGroupItem>
        </ToggleGroup>
        {hasCurrent ? (
          <Button
            type="button"
            variant={source === "clear" ? "secondary" : "outline"}
            size="sm"
            onClick={() => setSource(source === "clear" ? "keep" : "clear")}
          >
            {source === "clear" ? "取消清除" : "清除"}
          </Button>
        ) : null}
      </div>
      {source === "upload" ? (
        <Input
          name={`${prefix}File`}
          type="file"
          accept={ACCEPT}
          required
          aria-label={`上传${label}`}
        />
      ) : null}
      {source === "url" ? (
        <Input
          name={`${prefix}Url`}
          type="url"
          required
          maxLength={SITE_URL_MAX}
          defaultValue={url ?? ""}
          placeholder="https://"
          aria-label={`${label}链接`}
          spellCheck={false}
        />
      ) : null}
      <input type="hidden" name={`${prefix}Source`} value={source} />
      <FieldDescription>上传和链接只留一种。不切换来源时，保存别的字段不会动它。</FieldDescription>
    </Field>
  );
}

function FooterLinksField({ links }: { links: SiteFooterLink[] }) {
  const [rows, setRows] = useState(() => links.map((link, index) => ({ ...link, key: `saved-${index}` })));
  const [nextKey, setNextKey] = useState(links.length);
  return (
    <FieldSet>
      <FieldLegend>页脚链接</FieldLegend>
      <FieldDescription>显示在页面底部，在新标签页打开。图标是图片地址，可以留空。</FieldDescription>
      <div className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <div key={row.key} className="flex flex-col gap-2 rounded-md border border-border p-2">
            <Input
              name="footerLinkText"
              defaultValue={row.text}
              maxLength={SITE_LINK_TEXT_MAX}
              placeholder="文字"
              aria-label={`第 ${index + 1} 条链接文字`}
            />
            <Input
              name="footerLinkUrl"
              type="url"
              defaultValue={row.url}
              maxLength={SITE_URL_MAX}
              placeholder="https://"
              aria-label={`第 ${index + 1} 条链接地址`}
              spellCheck={false}
            />
            <Input
              name="footerLinkIcon"
              type="url"
              defaultValue={row.iconUrl ?? ""}
              maxLength={SITE_URL_MAX}
              placeholder="图标链接，可空"
              aria-label={`第 ${index + 1} 条链接图标`}
              spellCheck={false}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}
            >
              删除
            </Button>
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={rows.length >= SITE_FOOTER_LINKS_MAX}
        onClick={() => {
          const key = `new-${nextKey}`;
          setNextKey((current) => current + 1);
          setRows((current) => [...current, { key, text: "", url: "", iconUrl: null }]);
        }}
      >
        添加链接
      </Button>
    </FieldSet>
  );
}

export function SiteForm({ site }: { site: SiteFormValues }) {
  return (
    <form id="admin-site" action="/api/admin" method="post" encType="multipart/form-data">
      <input type="hidden" name="op" value="save-site" />
      <div className="columns-1 gap-3 md:columns-2 xl:columns-3">
        <SettingCard>
          <Field>
            <FieldLabel htmlFor="site-title">站点标题</FieldLabel>
            <Input id="site-title" name="title" required maxLength={SITE_TITLE_MAX} defaultValue={site.title} />
            <FieldDescription>显示在页面头部，也用作浏览器标题。</FieldDescription>
          </Field>
        </SettingCard>
        <SettingCard>
          <Field>
            <FieldLabel htmlFor="site-description">站点描述</FieldLabel>
            <Textarea
              id="site-description"
              name="description"
              maxLength={SITE_DESCRIPTION_MAX}
              defaultValue={site.description}
              placeholder="首页副标题"
            />
            <FieldDescription>首页标题下面的一行，同时写入页面的 description。</FieldDescription>
          </Field>
        </SettingCard>
        <SettingCard>
          <MarkField
            prefix="logo"
            label="Logo"
            preview={site.logoPreview}
            url={site.logoUrl}
            uploaded={site.hasLogo}
            emptyHint="还没有 Logo，会继续用笔尖标记。"
          />
        </SettingCard>
        <SettingCard>
          <MarkField
            prefix="favicon"
            label="Favicon"
            preview={site.faviconPreview}
            url={site.faviconUrl}
            uploaded={site.hasFavicon}
            emptyHint="还没有 Favicon。未设置时沿用 Logo，都没有就用默认图标。"
          />
        </SettingCard>
        <SettingCard>
          <Field>
            <FieldLabel htmlFor="site-footer">页脚文字</FieldLabel>
            <Textarea
              id="site-footer"
              name="footerText"
              maxLength={SITE_FOOTER_TEXT_MAX}
              defaultValue={site.footerText}
              placeholder="版权或备案号"
            />
          </Field>
        </SettingCard>
        <SettingCard>
          <FooterLinksField links={site.footerLinks} />
        </SettingCard>
        <SettingCard>
          <ThemeColorField value={site.themeColor} />
        </SettingCard>
        <SettingCard>
          <div className="flex flex-col gap-4">
            <Field orientation="horizontal">
              <Switch id="site-maintenance" name="maintenanceEnabled" value="on" defaultChecked={site.maintenanceEnabled} />
              <div className="flex min-w-0 flex-col gap-1">
                <FieldLabel htmlFor="site-maintenance">全站维护</FieldLabel>
                <FieldDescription>开启后，公开页面换成维护界面。管理后台仍可进入。</FieldDescription>
              </div>
            </Field>
            <Field>
              <FieldLabel htmlFor="site-maintenance-message">维护说明</FieldLabel>
              <Textarea
                id="site-maintenance-message"
                name="maintenanceMessage"
                maxLength={SITE_MAINTENANCE_MESSAGE_MAX}
                defaultValue={site.maintenanceMessage}
                placeholder="网站正在维护，请稍后再来。"
              />
              <FieldDescription>留空时显示默认说明。</FieldDescription>
            </Field>
          </div>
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
