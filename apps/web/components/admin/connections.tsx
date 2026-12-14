"use client";

import { useRef, useState } from "react";
import { Activity01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { ConnectionFields, type ConnectionDraft, type TemplateChoice } from "@/components/admin/fields";
import { apiStyleLabel } from "@/components/admin/meta";
import { CreateTrigger, RecordSheet } from "@/components/admin/record-sheet";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { SubmitButton } from "@/components/admin/submit-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type ConnectionRow = {
  id: string;
  name: string;
  type: string;
  endpoint: string;
  apiStyle: string;
  maskedKey: string;
  enabled: boolean;
  isMaintenance: boolean;
  groupName: string | null;
  subgroup: string | null;
  models: { name: string; enabled: boolean; templateId: string | null }[];
};

const headClass = "h-8 px-3 font-mono text-[0.6875rem] font-normal tracking-[0.08em] text-muted-foreground uppercase";
const cellClass = "px-3 py-2 text-[0.8125rem]";
const monoClass = "px-3 py-2 font-mono text-[0.75rem]";
const nameClass = "px-3 py-2 text-[0.8125rem] font-medium";

export function ConnectionWorkbench({
  rows: connections,
  templates,
  fallbackGroup,
  action,
}: {
  rows: ConnectionRow[];
  templates: TemplateChoice[];
  fallbackGroup: string | null;
  action: string;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("");
  const groups = [...new Set(connections.map((row) => row.groupName || ""))];
  const active = groups.some((name) => `group:${name}` === filter) ? filter : "";
  const rows = active ? connections.filter((row) => `group:${row.groupName || ""}` === active) : connections;
  const [editOpen, setEditOpen] = useState(false);
  const [editKey, setEditKey] = useState(0);
  const ids = rows.filter((row) => selected.has(row.id)).map((row) => row.id);
  const allSelected = rows.length > 0 && ids.length === rows.length;

  function toggleAll(checked: boolean) {
    setSelected(checked ? new Set(rows.map((row) => row.id)) : new Set());
  }

  function toggleOne(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 ? (
        <Empty className="min-h-64 border border-dashed border-border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HugeiconsIcon icon={Activity01Icon} strokeWidth={2} />
            </EmptyMedia>
            <EmptyTitle>还没有连接</EmptyTitle>
            <EmptyDescription>新建一条连接，拉取模型后勾选要检测的模型。</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <CreateTrigger>{action}</CreateTrigger>
          </EmptyContent>
        </Empty>
      ) : (
        <Card className="gap-0 py-0">
          <div className="border-b px-3 py-2">
            <NativeSelect aria-label="筛选供应商" className="max-w-[60vw]" value={active} onChange={(event) => {
              setFilter(event.target.value);
              setSelected(new Set());
            }}>
              <NativeSelectOption value="">全部供应商</NativeSelectOption>
              {groups.map((name) => (
                <NativeSelectOption key={name} value={`group:${name}`}>{name || "未分组"}</NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          {ids.length > 0 ? (
            <div role="group" aria-label="批量操作" className="flex flex-wrap items-center gap-2 border-b bg-muted/50 px-3 py-2">
              <span role="status" className="mr-auto text-xs tabular-nums">已选 {ids.length} 条</span>
              <Button type="button" variant="outline" size="sm" onClick={() => { setEditKey((key) => key + 1); setEditOpen(true); }}>编辑</Button>
              <form action="/api/admin" method="post">
                <input type="hidden" name="op" value="batch-set-enabled" />
                <input type="hidden" name="enabled" value="on" />
                <HiddenIds ids={ids} />
                <SubmitButton variant="outline" size="sm">启用</SubmitButton>
              </form>
              <form action="/api/admin" method="post">
                <input type="hidden" name="op" value="batch-set-enabled" />
                <input type="hidden" name="enabled" value="off" />
                <HiddenIds ids={ids} />
                <SubmitButton variant="outline" size="sm">停用</SubmitButton>
              </form>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="destructive" size="sm">删除</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>删除选中的 {ids.length} 条连接？</AlertDialogTitle>
                    <AlertDialogDescription>删除后，这些连接下的模型和检查记录都将被永久删除。</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>取消</AlertDialogCancel>
                    <form action="/api/admin" method="post">
                      <input type="hidden" name="op" value="batch-delete-connections" />
                      <HiddenIds ids={ids} />
                      <SubmitButton variant="destructive">删除</SubmitButton>
                    </form>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          ) : null}
          <Table className="min-w-72 table-fixed sm:min-w-[30rem] md:min-w-[44rem] lg:min-w-[54rem]">
            <TableHeader>
              <TableRow>
                <TableHead className="h-8 w-10 px-3">
                  <Checkbox
                    checked={allSelected ? true : ids.length > 0 ? "indeterminate" : false}
                    onCheckedChange={(checked) => toggleAll(checked === true)}
                    aria-label="全选"
                  />
                </TableHead>
                <TableHead className={headClass}>名称</TableHead>
                <TableHead className={cn(headClass, "hidden w-28 md:table-cell")}>类型</TableHead>
                <TableHead className={cn(headClass, "hidden lg:table-cell")}>Base URL</TableHead>
                <TableHead className={cn(headClass, "hidden w-28 md:table-cell")}>供应商</TableHead>
                <TableHead className={cn(headClass, "hidden w-28 md:table-cell")}>分组</TableHead>
                <TableHead className={cn(headClass, "hidden w-28 sm:table-cell")}>模型</TableHead>
                <TableHead className={cn(headClass, "w-16")}>启用</TableHead>
                <TableHead className={cn(headClass, "w-16 text-right")}>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const enabledCount = row.models.filter((model) => model.enabled).length;
                const templateCount = row.models.filter((model) => model.templateId).length;
                const style = apiStyleLabel(row.type, row.apiStyle);
                const draft: ConnectionDraft = {
                  name: row.name,
                  type: row.type,
                  endpoint: row.endpoint,
                  apiStyle: row.apiStyle,
                  maskedKey: row.maskedKey,
                  enabled: row.enabled,
                  isMaintenance: row.isMaintenance,
                  groupName: row.groupName,
                  subgroup: row.subgroup,
                  models: row.models,
                };
                return (
                  <TableRow key={row.id}>
                    <TableCell className="px-3 py-2">
                      <Checkbox
                        checked={selected.has(row.id)}
                        onCheckedChange={(checked) => toggleOne(row.id, checked === true)}
                        aria-label={`选择 ${row.name}`}
                      />
                    </TableCell>
                    <TableCell className={nameClass}>
                      <span className="block truncate" title={row.name}>{row.name}</span>
                      <span className="block whitespace-normal break-all text-xs text-muted-foreground md:hidden">{row.groupName || "未分组"}{row.subgroup && ` · ${row.subgroup}`}</span>
                      <span className="font-mono text-xs text-muted-foreground sm:hidden">已选 {row.models.length} · 启用 {enabledCount}</span>
                      {row.isMaintenance ? <span className="text-muted-foreground">维护</span> : null}
                    </TableCell>
                    <TableCell className={cn(monoClass, "hidden md:table-cell")}>
                      <span className="block truncate">{row.type}</span>
                      <span className="text-muted-foreground">{style}</span>
                    </TableCell>
                    <TableCell className={cn(monoClass, "hidden truncate lg:table-cell")} title={row.endpoint}>{row.endpoint}</TableCell>
                    <TableCell className={cn(cellClass, "hidden truncate md:table-cell")} title={row.groupName ?? ""}>
                      {row.groupName ?? "—"}
                    </TableCell>
                    <TableCell className={cn(cellClass, "hidden truncate md:table-cell")} title={row.subgroup ?? ""}>
                      {row.subgroup ?? "—"}
                    </TableCell>
                    <TableCell className={cn(monoClass, "hidden sm:table-cell")} title={`已选 ${row.models.length}，启用 ${enabledCount}，模板 ${templateCount}`}>
                      {row.models.length} · {enabledCount}
                    </TableCell>
                    <TableCell className={cellClass}>
                      <EnabledSwitch id={row.id} enabled={row.enabled} label={`${row.name} 启用`} />
                    </TableCell>
                    <TableCell className={cn(cellClass, "text-right")}>
                      <RecordSheet
                        trigger={<Button aria-label={`编辑连接 ${row.name}`} type="button" variant="ghost" size="sm">编辑</Button>}
                        title={row.name}
                        description="勾选要检测的模型。取消勾选会删除该模型的历史。"
                        op="save-connection"
                        recordId={row.id}
                        wide
                        deleteOp="delete-connection"
                        deleteTitle={`删除「${row.name}」？`}
                        deleteDescription="删除后，这条连接下的模型和检查记录都将被永久删除。"
                      >
                        <ConnectionFields
                          idPrefix={`connection-${row.id}`}
                          draft={draft}
                          templates={templates}
                          fallbackGroup={fallbackGroup}
                          connectionId={row.id}
                        />
                      </RecordSheet>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
      <BatchEditSheet key={editKey} open={editOpen} onOpenChange={setEditOpen} ids={ids} />
    </div>
  );
}

function HiddenIds({ ids }: { ids: string[] }) {
  return ids.map((id) => <input key={id} type="hidden" name="ids" value={id} />);
}

function EnabledSwitch({ id, enabled, label }: { id: string; enabled: boolean; label: string }) {
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action="/api/admin" method="post">
      <input type="hidden" name="op" value="batch-set-enabled" />
      <input type="hidden" name="enabled" value={enabled ? "off" : "on"} />
      <input type="hidden" name="ids" value={id} />
      <Switch checked={enabled} onCheckedChange={() => ref.current?.requestSubmit()} aria-label={label} />
    </form>
  );
}

function BatchEditSheet({
  open,
  onOpenChange,
  ids,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ids: string[];
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 overflow-hidden p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <form action="/api/admin" method="post" className="flex min-h-0 flex-1 flex-col">
          <input type="hidden" name="op" value="batch-update-connections" />
          <HiddenIds ids={ids} />
          <SheetHeader className="shrink-0 border-b">
            <SheetTitle>批量编辑</SheetTitle>
            <SheetDescription>留空的字段保持不变。将更新选中的 {ids.length} 条连接。</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FieldGroup className="px-6 py-4">
              <Field>
                <FieldLabel htmlFor="batch-edit-endpoint">Base URL</FieldLabel>
                <Input id="batch-edit-endpoint" name="endpoint" className="font-mono" placeholder="不修改" />
                <FieldDescription>会按每条连接的类型和接口规范化。</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="batch-edit-style">接口</FieldLabel>
                <NativeSelect id="batch-edit-style" name="apiStyle" defaultValue="" className="w-full">
                  <NativeSelectOption value="">不修改</NativeSelectOption>
                  <NativeSelectOption value="openai-completions">openai-completions</NativeSelectOption>
                  <NativeSelectOption value="openai-responses">openai-responses</NativeSelectOption>
                  <NativeSelectOption value="chat">openai-completions（Gemini）</NativeSelectOption>
                  <NativeSelectOption value="native">原生（Anthropic、Gemini）</NativeSelectOption>
                </NativeSelect>
                <FieldDescription>要和每条连接的类型匹配，否则整批不会保存。</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="batch-edit-key">API key</FieldLabel>
                <Input id="batch-edit-key" name="apiKey" type="password" autoComplete="new-password" className="font-mono" placeholder="不修改" />
              </Field>
              <Field>
                <FieldLabel htmlFor="batch-edit-group">供应商</FieldLabel>
                <Input id="batch-edit-group" name="groupName" className="font-mono" placeholder="不修改" />
              </Field>
              <Field>
                <FieldLabel htmlFor="batch-edit-subgroup">分组</FieldLabel>
                <Input id="batch-edit-subgroup" name="subgroup" placeholder="不修改" />
              </Field>
            </FieldGroup>
          </div>
          <SheetFooter className="mt-0 shrink-0 border-t bg-popover px-6 py-3 sm:flex-row sm:justify-end">
            <SheetClose asChild>
              <Button type="button" variant="outline">取消</Button>
            </SheetClose>
            <SubmitButton disabled={ids.length === 0}>保存</SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
