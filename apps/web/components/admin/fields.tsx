"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "cn";
import { pullProviderModels } from "@/components/admin/pull-models";
import { MetadataEditor } from "@/components/admin/metadata-editor";
import { canonicalApiStyle, defaultApiStyle, isApiStyleFor, isProviderType, legacyRequestQuery, type ApiStyle, type ProviderType } from "@check-cx/domain";
import { apiStyleOptions, LEVELS, PROVIDERS } from "@/components/admin/meta";

function withCurrent(
  options: readonly (readonly [string, string])[],
  current?: string | null,
): readonly (readonly [string, string])[] {
  if (!current || options.some(([value]) => value === current)) return options;
  return [...options, [current, current]];
}

type QueryPair = { key: string; value: string };

function pairsFromQuery(query: string): QueryPair[] {
  const trimmed = query.trim().replace(/^\?+/, "");
  if (!trimmed) return [{ key: "", value: "" }];
  const pairs = [...new URLSearchParams(trimmed).entries()].map(([key, value]) => ({ key, value }));
  return pairs.length > 0 ? pairs : [{ key: "", value: "" }];
}

function queryFromPairs(pairs: QueryPair[]): string {
  const params = new URLSearchParams();
  for (const pair of pairs) {
    const key = pair.key.trim();
    if (!key) continue;
    params.append(key, pair.value);
  }
  return params.toString();
}

function mergeQueryPairs(pairs: QueryPair[], query: string): QueryPair[] {
  const next = pairs.filter((pair) => pair.key.trim() || pair.value.trim());
  for (const item of pairsFromQuery(query)) {
    if (!item.key) continue;
    const index = next.findIndex((pair) => pair.key === item.key);
    if (index >= 0) next[index] = item;
    else next.push(item);
  }
  return next.length > 0 ? next : [{ key: "", value: "" }];
}

export function RequestQueryFields({
  idPrefix,
  pairs,
  onChange,
  disabled = false,
}: {
  idPrefix: string;
  pairs: QueryPair[];
  onChange: (pairs: QueryPair[]) => void;
  disabled?: boolean;
}) {
  const query = queryFromPairs(pairs);

  function update(index: number, patch: Partial<QueryPair>) {
    onChange(pairs.map((pair, currentIndex) => (currentIndex === index ? { ...pair, ...patch } : pair)));
  }

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name="requestQuery" value={query} disabled={disabled} />
      {pairs.map((pair, index) => (
        <div key={index} className="flex items-center gap-2">
          <Input
            id={index === 0 ? `${idPrefix}-request-query` : undefined}
            aria-label={`参数名 ${index + 1}`}
            value={pair.key}
            disabled={disabled}
            className="font-mono"
            placeholder="参数名，如 bate"
            onChange={(event) => update(index, { key: event.target.value })}
          />
          <span className="text-muted-foreground">=</span>
          <Input
            aria-label={`参数值 ${index + 1}`}
            value={pair.value}
            disabled={disabled}
            className="font-mono"
            placeholder="参数值，如 true"
            onChange={(event) => update(index, { value: event.target.value })}
          />
          <Button
            type="button"
            variant="outline"
            disabled={disabled || (pairs.length === 1 && !pair.key && !pair.value)}
            onClick={() => {
              const next = pairs.filter((_, currentIndex) => currentIndex !== index);
              onChange(next.length > 0 ? next : [{ key: "", value: "" }]);
            }}
          >
            删除
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" disabled={disabled} onClick={() => onChange([...pairs, { key: "", value: "" }])}>
        添加参数
      </Button>
    </div>
  );
}

function stripLegacyQuery(value: string): string {
  try {
    const url = new URL(value.trim());
    for (const key of [...url.searchParams.keys()]) {
      const name = key.toLowerCase();
      if (name === "bate" || name === "beta") url.searchParams.delete(key);
    }
    return `${url.origin}${url.pathname}${url.search}`;
  } catch {
    return value;
  }
}

function Cluster({ title, children }: { title: string; children: ReactNode }) {
  return (
    <FieldSet>
      <FieldLegend className="font-mono text-[0.6875rem] font-normal tracking-[0.08em] text-muted-foreground uppercase">
        {title}
      </FieldLegend>
      <FieldGroup>{children}</FieldGroup>
    </FieldSet>
  );
}

type FieldProps = { id: string; name: string; label: string; description?: string };
type TextProps = FieldProps & { defaultValue?: string; mono?: boolean };

function FieldFrame({ id, label, description, children }: Omit<FieldProps, "name"> & { children: ReactNode }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
      {description ? <FieldDescription>{description}</FieldDescription> : null}
    </Field>
  );
}

function TextField({ label, description, mono, type = "text", defaultValue = "", ...input }: TextProps & {
  type?: string;
  required?: boolean;
  autoComplete?: string;
}) {
  return (
    <FieldFrame id={input.id} label={label} description={description}>
      <Input {...input} type={type} defaultValue={defaultValue} className={mono ? "font-mono" : undefined} />
    </FieldFrame>
  );
}

function ChoiceField({ label, description, options, ...select }: FieldProps & {
  defaultValue?: string;
  options: readonly (readonly [string, string])[];
}) {
  return (
    <FieldFrame id={select.id} label={label} description={description}>
      <NativeSelect {...select} className="w-full">
        {options.map(([value, text]) => (
          <NativeSelectOption key={value || "empty"} value={value}>{text}</NativeSelectOption>
        ))}
      </NativeSelect>
    </FieldFrame>
  );
}

function AreaField({ label, description, mono, tall, defaultValue = "", ...area }: TextProps & { tall?: boolean }) {
  return (
    <FieldFrame id={area.id} label={label} description={description}>
      <Textarea {...area} defaultValue={defaultValue} spellCheck={mono ? false : undefined}
        className={cn(mono ? "font-mono" : undefined, tall ? "min-h-64" : "min-h-32")} />
    </FieldFrame>
  );
}

function SwitchField({ id, name, label, description, defaultChecked = false }: FieldProps & { defaultChecked?: boolean }) {
  return (
    <Field orientation="horizontal">
      <Switch id={id} name={name} value="on" defaultChecked={defaultChecked} />
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {description ? <FieldDescription>{description}</FieldDescription> : null}
      </FieldContent>
    </Field>
  );
}

export function UnitField({ label, unit, description, ...input }: FieldProps & {
  unit: string;
  defaultValue: number;
  min: number;
  max: number;
  description: string;
}) {
  return (
    <FieldFrame id={input.id} label={label} description={description}>
      <InputGroup>
        <InputGroupInput {...input} type="number" inputMode="numeric" required className="font-mono" />
        <InputGroupAddon align="inline-end">
          <InputGroupText className="font-mono">{unit}</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
    </FieldFrame>
  );
}

export type TemplateChoice = { id: string; name: string; type: string };

function providerOf(value: string | undefined): ProviderType {
  return value && isProviderType(value) ? value : "openai";
}

function styleOf(type: ProviderType, value: string | undefined): ApiStyle {
  if (!value) return defaultApiStyle(type);
  return canonicalApiStyle(type, value) ?? defaultApiStyle(type);
}

export type ConnectionDraft = {
  type: string;
  endpoint: string;
  requestQuery?: string | null;
  apiStyle?: string;
  maskedKey: string;
  enabled: boolean;
  isMaintenance: boolean;
  groupName: string | null;
  subgroup: string | null;
  models: { name: string; enabled: boolean; templateId: string | null }[];
};

function sortNames(names: Iterable<string>): string[] {
  return [...names].sort((left, right) => left.localeCompare(right));
}

export function ConnectionFields({
  idPrefix,
  draft,
  templates,
  fallbackGroup,
  connectionId,
}: {
  idPrefix: string;
  draft: ConnectionDraft | null;
  templates: TemplateChoice[];
  fallbackGroup: string | null;
  connectionId?: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const bypass = useRef(false);
  const initialNames = useMemo(() => new Set(draft?.models.map((model) => model.name) ?? []), [draft]);
  const initialType = draft && isProviderType(draft.type) ? draft.type : null;
  const [type, setType] = useState<ProviderType>(providerOf(draft?.type));
  const [apiStyle, setApiStyle] = useState<ApiStyle>(styleOf(providerOf(draft?.type), draft?.apiStyle));
  const [endpoint, setEndpoint] = useState(draft?.endpoint ?? "");
  const [queryPairs, setQueryPairs] = useState<QueryPair[]>(() => pairsFromQuery(draft?.requestQuery ?? ""));
  const requestQuery = queryFromPairs(queryPairs);
  const [apiKey, setApiKey] = useState("");
  const [fetched, setFetched] = useState<string[]>([]);
  const [extra, setExtra] = useState<string[]>([]);
  const [checked, setChecked] = useState<Set<string>>(() => new Set(initialNames));
  const [enabled, setEnabled] = useState<Map<string, boolean>>(
    () => new Map(draft?.models.map((model) => [model.name, model.enabled]) ?? []),
  );
  const [templatesByModel, setTemplatesByModel] = useState<Map<string, string>>(
    () => new Map(draft?.models.flatMap((model) => (model.templateId ? [[model.name, model.templateId] as const] : [])) ?? []),
  );
  const [query, setQuery] = useState("");
  const [manual, setManual] = useState("");
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [warnings, setWarnings] = useState<string[] | null>(null);
  const options = useMemo(
    () => sortNames(new Set([...initialNames, ...extra, ...fetched])),
    [extra, fetched, initialNames],
  );
  const needle = query.trim().toLowerCase();
  const checkedNames = sortNames(checked);
  const templateOptions = templates.filter((template) => template.type === type);
  const allowedTemplates = new Set(templateOptions.map((template) => template.id));
  const visibleUnchecked = options.filter((name) => !checked.has(name) && (!needle || name.toLowerCase().includes(needle)));
  const visible = [...checkedNames, ...visibleUnchecked];
  const stateRef = useRef({ checked, initialNames, type, initialType });

  useEffect(() => {
    stateRef.current = { checked, initialNames, type, initialType };
  }, [checked, initialNames, type, initialType]);

  useEffect(() => {
    const form = rootRef.current?.closest("form");
    if (!form) return;
    const onSubmit = (event: SubmitEvent) => {
      if (bypass.current) return;
      const current = stateRef.current;
      const next: string[] = [];
      if (current.initialType && current.type !== current.initialType) {
        next.push("更改类型会按新类型重建模型，这条连接上已有的检测历史会被删除。");
      }
      const removed = [...current.initialNames].filter((name) => !current.checked.has(name));
      if (removed.length > 0) next.push(`取消勾选会删除这些模型的历史记录：${removed.join("、")}。`);
      if (next.length === 0) return;
      event.preventDefault();
      setWarnings(next);
    };
    form.addEventListener("submit", onSubmit);
    return () => form.removeEventListener("submit", onSubmit);
  }, []);

  function changeType(value: string) {
    if (!isProviderType(value)) return;
    setType(value);
    setApiStyle((current) => canonicalApiStyle(value, current) ?? defaultApiStyle(value));
    setFetched([]);
    setFetchError("");
  }

  function toggle(name: string, on: boolean) {
    setChecked((current) => {
      const next = new Set(current);
      if (on) next.add(name);
      else next.delete(name);
      return next;
    });
    if (on) {
      setEnabled((current) => (current.has(name) ? current : new Map(current).set(name, true)));
    }
  }

  function selectVisible(mode: "all" | "invert") {
    setChecked((current) => {
      const next = new Set(current);
      for (const name of visible) {
        const on = mode === "all" ? true : !next.has(name);
        if (on) next.add(name);
        else next.delete(name);
      }
      return next;
    });
    if (mode === "all") {
      setEnabled((current) => {
        const next = new Map(current);
        for (const name of visible) if (!next.has(name)) next.set(name, true);
        return next;
      });
    }
  }

  function addManual() {
    const name = manual.trim();
    if (!name) return;
    setExtra((current) => (current.includes(name) ? current : [...current, name]));
    toggle(name, true);
    setManual("");
  }

  async function pull() {
    setFetching(true);
    setFetchError("");
    try {
      const names = await pullProviderModels({
        type,
        apiStyle,
        baseURL: endpoint,
        requestQuery: requestQuery || legacyRequestQuery(endpoint) || "",
        apiKey,
        connectionId: apiKey ? undefined : connectionId,
      });
      if (names.length === 0) {
        setFetchError("未获取到模型，请检查连接配置或手动添加。");
        return;
      }
      setFetched((current) => sortNames(new Set([...current, ...names])));
    } catch (error) {
      setFetchError(error instanceof Error ? error.message : "拉取模型失败");
    } finally {
      setFetching(false);
    }
  }

  function chosenTemplate(name: string): string {
    const id = templatesByModel.get(name) ?? "";
    return allowedTemplates.has(id) ? id : "";
  }

  function setTemplate(name: string, templateId: string) {
    setTemplatesByModel((current) => {
      const next = new Map(current);
      if (templateId) next.set(name, templateId);
      else next.delete(name);
      return next;
    });
  }

  function confirmSave() {
    const form = rootRef.current?.closest("form");
    bypass.current = true;
    setWarnings(null);
    form?.requestSubmit();
    bypass.current = false;
  }

  return (
    <div ref={rootRef} className="flex flex-col gap-6">
      {checkedNames.map((name) => (
        <span hidden key={name}>
          <input type="hidden" name="models" value={name} />
          <input type="hidden" name="modelEnabled" value={enabled.get(name) === false ? "off" : "on"} />
          <input type="hidden" name="modelTemplate" value={chosenTemplate(name)} />
        </span>
      ))}
      <Cluster title="基本信息">
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-type`}>类型</FieldLabel>
          <NativeSelect id={`${idPrefix}-type`} name="type" value={type} className="w-full" onChange={(event) => changeType(event.target.value)}>
            {withCurrent(PROVIDERS, type).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <TextField
          id={`${idPrefix}-group`}
          name="groupName"
          label="供应商"
          defaultValue={draft?.groupName ?? fallbackGroup ?? ""}
          required
          mono
        />
        <TextField
          id={`${idPrefix}-subgroup`}
          name="subgroup"
          label="分组"
          defaultValue={draft?.subgroup ?? ""}
          description="跟着这个 key，例如 官方、中转"
        />
      </Cluster>
      <Cluster title="连接">
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-style`}>接口</FieldLabel>
          <NativeSelect
            id={`${idPrefix}-style`}
            name="apiStyle"
            value={apiStyle}
            className="w-full"
            onChange={(event) => {
              if (!isApiStyleFor(type, event.target.value)) return;
              setApiStyle(event.target.value);
              setFetched([]);
              setFetchError("");
            }}
          >
            {apiStyleOptions(type).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-endpoint`}>Base URL</FieldLabel>
          <Input
            id={`${idPrefix}-endpoint`}
            name="endpoint"
            aria-describedby={`${idPrefix}-endpoint-help`}
            value={endpoint}
            required
            className="font-mono"
            onChange={(event) => {
              const next = event.target.value;
              setEndpoint(next);
              const extracted = legacyRequestQuery(next);
              if (extracted) setQueryPairs((current) => mergeQueryPairs(current, extracted));
            }}
            onBlur={() => {
              const extracted = legacyRequestQuery(endpoint);
              if (!extracted) return;
              setQueryPairs((current) => mergeQueryPairs(current, extracted));
              setEndpoint(stripLegacyQuery(endpoint));
            }}
          />
          <FieldDescription id={`${idPrefix}-endpoint-help`}>填到版本路径，如 https://api.openai.com/v1，无需 /chat/completions。如果粘贴了 ?bate=true，会自动挪到下面。</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-request-query`}>附加查询参数</FieldLabel>
          <RequestQueryFields idPrefix={idPrefix} pairs={queryPairs} onChange={setQueryPairs} />
          <FieldDescription id={`${idPrefix}-request-query-help`}>分别填写参数名和参数值。多个参数会自动用 & 连接，不用手写。</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-key`}>API key</FieldLabel>
          <Input
            id={`${idPrefix}-key`}
            name="apiKey"
            aria-describedby={`${idPrefix}-key-help`}
            type="password"
            value={apiKey}
            autoComplete="new-password"
            required={draft == null}
            className="font-mono"
            onChange={(event) => setApiKey(event.target.value)}
          />
          <FieldDescription id={`${idPrefix}-key-help`}>
            {draft ? `当前 ${draft.maskedKey}，留空则不修改。编辑时可以不填 key 直接拉取模型。` : "新建时必填，只保存在服务器。"}
          </FieldDescription>
        </Field>
      </Cluster>
      <Cluster title="要检测的模型">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => void pull()} disabled={fetching} aria-busy={fetching}>
            {fetching ? <Spinner data-icon="inline-start" /> : null}
            {fetching ? "正在拉取…" : "拉取模型"}
          </Button>
          <Button type="button" variant="outline" disabled={!visible.length || fetching} onClick={() => selectVisible("all")}>全选</Button>
          <Button type="button" variant="outline" disabled={!visible.length || fetching} onClick={() => selectVisible("invert")}>反选</Button>
        </div>
        {fetchError ? (
          <Alert variant="destructive">
            <AlertDescription>{fetchError}</AlertDescription>
          </Alert>
        ) : null}
        <Input aria-label="搜索未选模型" value={query} placeholder="搜索未选模型" onChange={(event) => setQuery(event.target.value)} />
        <div className="flex gap-2">
          <Input
            aria-label="手动输入模型名"
            value={manual}
            placeholder="手动输入模型名"
            className="font-mono"
            onChange={(event) => setManual(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addManual();
              }
            }}
          />
          <Button type="button" variant="outline" disabled={!manual.trim()} onClick={addManual}>添加</Button>
        </div>
        <p role="status" className="text-xs text-muted-foreground">已选 {checkedNames.length} 个，当前显示 {visible.length} 个。全选和反选仅作用于当前列表。</p>
        <div className="max-h-72 overflow-y-auto rounded-md border">
          {visible.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              {options.length === 0 ? "拉取模型，或手动输入模型名。" : "没有匹配的模型。"}
            </p>
          ) : visible.map((name) => {
            const on = checked.has(name);
            return (
              <div key={name} className="flex items-center gap-2 border-b px-3 py-2 last:border-b-0 focus-within:bg-muted hover:bg-muted">
                <Checkbox id={`${idPrefix}-model-${encodeURIComponent(name)}`} checked={on} onCheckedChange={(value) => toggle(name, value === true)} aria-label={name} />
                <label htmlFor={`${idPrefix}-model-${encodeURIComponent(name)}`} className="min-w-0 flex-1 cursor-pointer font-mono text-xs wrap-anywhere">{name}</label>
                {on ? (
                  <>
                    <NativeSelect
                      aria-label={`${name} 模板`}
                      value={chosenTemplate(name)}
                      size="sm"
                      className="w-36 shrink-0"
                      onChange={(event) => setTemplate(name, event.target.value)}
                    >
                      <NativeSelectOption value="">不使用模板</NativeSelectOption>
                      {templateOptions.map((template) => (
                        <NativeSelectOption key={template.id} value={template.id}>{template.name}</NativeSelectOption>
                      ))}
                    </NativeSelect>
                    <Switch
                      checked={enabled.get(name) !== false}
                      onCheckedChange={(value) => setEnabled((current) => new Map(current).set(name, value))}
                      aria-label={`${name} 启用`}
                    />
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
        <FieldDescription>
          已选模型始终显示，旁边可以选择同类型的请求模板。仅需暂停检测时，请关闭右侧开关。取消勾选并保存将删除模型及其检测历史。
        </FieldDescription>
      </Cluster>
      <Cluster title="状态">
        <SwitchField
          id={`${idPrefix}-enabled`}
          name="enabled"
          label="启用"
          defaultChecked={draft?.enabled ?? true}
          description="停用后，这条连接下的模型都不再检测。"
        />
        <SwitchField
          id={`${idPrefix}-maintenance`}
          name="isMaintenance"
          label="维护"
          defaultChecked={draft?.isMaintenance ?? false}
          description="面板显示为暂停探测。"
        />
      </Cluster>
      <AlertDialog open={warnings !== null} onOpenChange={(open) => { if (!open) setWarnings(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>保存会删除检测历史</AlertDialogTitle>
            <AlertDialogDescription className="max-h-[45svh] overflow-y-auto" tabIndex={0}>{warnings?.join("")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>返回修改</AlertDialogCancel>
            <Button type="button" variant="destructive" onClick={confirmSave}>确认删除并保存</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function parseHeaderRows(text: string): { key: string; value: string }[] | null {
  try {
    const value = JSON.parse(text || "{}") as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    return Object.entries(value as Record<string, unknown>).map(([key, item]) => ({
      key,
      value: typeof item === "string" ? item : JSON.stringify(item),
    }));
  } catch {
    return null;
  }
}

function headerJson(rows: { key: string; value: string }[]): string {
  const headers: Record<string, string> = {};
  for (const row of rows) {
    const key = row.key.trim();
    if (!key) continue;
    headers[key] = row.value;
  }
  return JSON.stringify(headers, null, 2);
}

export function TemplateFields({
  idPrefix,
  draft,
}: {
  idPrefix: string;
  draft: { name: string; type: string; requestHeader: string; metadata: string } | null;
}) {
  const initialHeaders = parseHeaderRows(draft?.requestHeader ?? "{}");
  const [headerRows, setHeaderRows] = useState(initialHeaders ?? []);
  const structuredHeaders = initialHeaders !== null;

  return (
    <FieldGroup>
      <TextField id={`${idPrefix}-name`} name="name" label="名称" defaultValue={draft?.name ?? ""} required />
      <ChoiceField
        id={`${idPrefix}-type`}
        name="type"
        label="类型"
        defaultValue={draft?.type ?? "openai"}
        options={withCurrent(PROVIDERS, draft?.type)}
      />
      {structuredHeaders ? (
        <Field>
          <FieldLabel>请求头</FieldLabel>
          <FieldDescription>按名称和值编辑。保存时写成 JSON 对象。</FieldDescription>
          <input type="hidden" name="requestHeader" value={headerJson(headerRows)} />
          <div className="flex flex-col gap-2">
            {headerRows.map((row, index) => (
              <div key={`${idPrefix}-header-${index}`} className="flex gap-2">
                <Input
                  aria-label={`请求头名称 ${index + 1}`}
                  value={row.key}
                  className="w-40 shrink-0 font-mono"
                  onChange={(event) => {
                    const next = headerRows.slice();
                    next[index] = { ...row, key: event.target.value };
                    setHeaderRows(next);
                  }}
                />
                <Input
                  aria-label={`请求头值 ${index + 1}`}
                  value={row.value}
                  className="min-w-0 flex-1 font-mono"
                  onChange={(event) => {
                    const next = headerRows.slice();
                    next[index] = { ...row, value: event.target.value };
                    setHeaderRows(next);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setHeaderRows(headerRows.filter((_, rowIndex) => rowIndex !== index))}
                >
                  删除
                </Button>
              </div>
            ))}
            <div>
              <Button type="button" variant="outline" onClick={() => setHeaderRows([...headerRows, { key: "", value: "" }])}>
                添加请求头
              </Button>
            </div>
          </div>
        </Field>
      ) : (
        <AreaField
          id={`${idPrefix}-header`}
          name="requestHeader"
          label="请求头 JSON"
          defaultValue={draft?.requestHeader ?? "{}"}
          mono
          description="对象的键是头名称，值是字符串。"
        />
      )}
      <MetadataEditor
        id={`${idPrefix}-metadata`}
        name="metadata"
        defaultValue={draft?.metadata ?? "{}"}
      />
    </FieldGroup>
  );
}

export function GroupFields({
  idPrefix,
  draft,
}: {
  idPrefix: string;
  draft: { groupName: string; websiteUrl: string; tags: string } | null;
}) {
  return (
    <FieldGroup>
      <TextField id={`${idPrefix}-name`} name="groupName" label="分组名" defaultValue={draft?.groupName ?? ""} mono required />
      <TextField id={`${idPrefix}-site`} name="websiteUrl" label="网站" defaultValue={draft?.websiteUrl ?? ""} />
      <TextField id={`${idPrefix}-tags`} name="tags" label="标签" defaultValue={draft?.tags ?? ""} description="用逗号分隔。" />
    </FieldGroup>
  );
}

export function NotificationFields({
  idPrefix,
  draft,
}: {
  idPrefix: string;
  draft: { message: string; level: string; isActive: boolean } | null;
}) {
  return (
    <FieldGroup>
      <AreaField id={`${idPrefix}-message`} name="message" label="内容" defaultValue={draft?.message ?? ""} />
      <ChoiceField
        id={`${idPrefix}-level`}
        name="level"
        label="级别"
        defaultValue={draft?.level ?? "info"}
        options={withCurrent(LEVELS, draft?.level)}
      />
      <SwitchField
        id={`${idPrefix}-active`}
        name="isActive"
        label="显示"
        defaultChecked={draft?.isActive ?? true}
        description="关闭后面板不再展示这条通知。"
      />
    </FieldGroup>
  );
}

export function UserFields({
  idPrefix,
  draft,
}: {
  idPrefix: string;
  draft: { email: string; isActive: boolean } | null;
}) {
  return (
    <FieldGroup>
      <TextField
        id={`${idPrefix}-email`}
        name="email"
        label="邮箱"
        type="email"
        defaultValue={draft?.email ?? ""}
        required
        autoComplete="off"
      />
      <SwitchField
        id={`${idPrefix}-active`}
        name="isActive"
        label="启用"
        defaultChecked={draft?.isActive ?? true}
        description="停用后这个邮箱不能登录。"
      />
    </FieldGroup>
  );
}
