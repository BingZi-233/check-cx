"use client";

import { useMemo, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "cn";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Path = Array<string | number>;
type Mode = "tree" | "raw";

const LONG_TEXT = 160;

function parseObject(text: string): Record<string, Json> | null {
  try {
    const value = JSON.parse(text || "{}") as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    return value as Record<string, Json>;
  } catch {
    return null;
  }
}

function pretty(value: Json): string {
  return JSON.stringify(value, null, 2);
}

function pathKey(path: Path): string {
  return JSON.stringify(path);
}

function getAt(root: Json, path: Path): Json {
  let current: Json = root;
  for (const part of path) {
    if (current == null || typeof current !== "object") return null;
    current = Array.isArray(current) ? current[part as number] ?? null : current[part as string] ?? null;
  }
  return current;
}

function setAt(root: Json, path: Path, value: Json): Json {
  if (path.length === 0) return value;
  const [head, ...rest] = path;
  if (Array.isArray(root)) {
    const next = root.slice();
    next[head as number] = setAt(next[head as number] ?? null, rest, value);
    return next;
  }
  const record = root && typeof root === "object" ? { ...root } : {};
  record[head as string] = setAt(record[head as string] ?? null, rest, value);
  return record;
}

function deleteAt(root: Json, path: Path): Json {
  if (path.length === 0) return root;
  const parentPath = path.slice(0, -1);
  const last = path[path.length - 1];
  const parent = getAt(root, parentPath);
  if (Array.isArray(parent) && typeof last === "number") {
    return setAt(root, parentPath, parent.filter((_, index) => index !== last));
  }
  if (parent && typeof parent === "object" && !Array.isArray(parent) && typeof last === "string") {
    const next = { ...parent };
    delete next[last];
    return setAt(root, parentPath, next);
  }
  return root;
}

function sizeLabel(value: Json): string {
  const chars = JSON.stringify(value).length;
  if (chars < 1000) return `${chars} 字`;
  return `${(chars / 1000).toFixed(chars >= 10000 ? 0 : 1)} KB`;
}

function clip(text: string, max = 72): string {
  const compact = text.replace(/\s+/g, " ").trim();
  return compact.length > max ? `${compact.slice(0, max)}…` : compact;
}

function firstText(value: Json): string {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return "";
  if (Array.isArray(value)) {
    for (const item of value) {
      const text = firstText(item);
      if (text) return text;
    }
    return "";
  }
  if (typeof value.text === "string") return value.text;
  if (typeof value.content === "string") return value.content;
  if (Array.isArray(value.content)) return firstText(value.content);
  if (typeof value.description === "string") return value.description;
  return "";
}

function nodeLabel(value: Json, path: Path): string {
  const last = path[path.length - 1];
  if (typeof last === "string") return last;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    if (typeof value.name === "string" && value.name) return value.name;
    if (typeof value.role === "string" && value.role) return value.role;
    if (typeof value.type === "string" && value.type) return value.type;
  }
  return String(last ?? "");
}

function preview(value: Json): string {
  if (typeof value === "string") return value ? clip(value) : "空字符串";
  if (typeof value === "number" || typeof value === "boolean" || value == null) return String(value);
  if (Array.isArray(value)) {
    const names = value
      .map((item) => (item && typeof item === "object" && !Array.isArray(item) && typeof item.name === "string" ? item.name : ""))
      .filter(Boolean);
    const named = names.length > 0 ? `，${names.slice(0, 4).join("、")}${names.length > 4 ? "…" : ""}` : "";
    return `数组 ${value.length} 项，${sizeLabel(value)}${named}`;
  }
  const text = firstText(value);
  const head = `对象 ${Object.keys(value).length} 个键，${sizeLabel(value)}`;
  if (text) return `${clip(text, 56)}，${head}`;
  if (typeof value.type === "string" && value.type) return `${value.type}，${head}`;
  return head;
}

function summary(record: Record<string, Json>): string {
  const parts = [
    typeof record.model === "string" ? record.model : "",
    `${Object.keys(record).length} 个键`,
    Array.isArray(record.input) ? `input ${record.input.length} 项` : "",
    Array.isArray(record.tools) ? `tools ${record.tools.length} 项` : "",
    Array.isArray(record.system) ? `system ${record.system.length} 段` : "",
  ].filter(Boolean);
  return parts.join("，");
}

function isBranch(value: Json): boolean {
  return value != null && typeof value === "object";
}

function MetadataNode({
  value,
  path,
  open,
  editing,
  draft,
  draftError,
  onToggle,
  onEdit,
  onDraft,
  onApply,
  onCancel,
  onDelete,
  onAddKey,
  onAddItem,
  adding,
  newKey,
  onNewKey,
  onConfirmKey,
  onCancelKey,
}: {
  value: Json;
  path: Path;
  open: Set<string>;
  editing: string | null;
  draft: string;
  draftError: string;
  adding: Path | null;
  newKey: string;
  onToggle: (path: Path) => void;
  onEdit: (path: Path, value: Json) => void;
  onDraft: (text: string) => void;
  onApply: () => void;
  onCancel: () => void;
  onDelete: (path: Path) => void;
  onAddKey: (path: Path) => void;
  onAddItem: (path: Path) => void;
  onNewKey: (text: string) => void;
  onConfirmKey: () => void;
  onCancelKey: () => void;
}) {
  const key = pathKey(path);
  const expanded = open.has(key);
  const isEditing = editing === key;
  const branch = isBranch(value);
  const longText = typeof value === "string" && value.length > LONG_TEXT;
  const label = path.length === 0 ? "元数据" : nodeLabel(value, path);

  return (
    <div className={cn("min-w-0", path.length > 0 && "border-t")}>
      <div className="flex min-w-0 items-start gap-2 py-2">
        {branch || longText ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={expanded}
            onClick={() => onToggle(path)}
          >
            {expanded ? "收起" : "展开"}
          </Button>
        ) : (
          <span className="inline-flex h-6 w-10 shrink-0" />
        )}
        <div className="flex min-w-0 flex-1 items-baseline gap-3">
          <span className="shrink-0 font-mono text-xs text-muted-foreground">{label}</span>
          <span className="min-w-0 flex-1 font-mono text-xs break-words">{preview(value)}</span>
        </div>
        {path.length > 0 ? (
          <div className="flex shrink-0 gap-1">
            <Button type="button" variant="outline" size="sm" onClick={() => onEdit(path, value)}>编辑</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => onDelete(path)}>删除</Button>
          </div>
        ) : null}
      </div>
      {isEditing ? (
        <div className="mb-2 flex min-w-0 flex-col gap-2">
          {typeof value === "boolean" ? (
            <NativeSelect
              aria-label={`${label} 的值`}
              value={draft}
              className="w-full"
              onChange={(event) => onDraft(event.target.value)}
            >
              <NativeSelectOption value="true">true</NativeSelectOption>
              <NativeSelectOption value="false">false</NativeSelectOption>
            </NativeSelect>
          ) : typeof value === "string" || typeof value === "number" || value == null ? (
            typeof value === "string" && value.length > LONG_TEXT ? (
              <Textarea
                aria-label={`${label} 的值`}
                value={draft}
                spellCheck={false}
                className="min-h-40 font-mono"
                onChange={(event) => onDraft(event.target.value)}
              />
            ) : (
              <Input
                aria-label={`${label} 的值`}
                value={draft}
                className="font-mono"
                onChange={(event) => onDraft(event.target.value)}
              />
            )
          ) : (
            <Textarea
              aria-label={`${label} JSON`}
              value={draft}
              spellCheck={false}
              className="min-h-40 font-mono"
              onChange={(event) => onDraft(event.target.value)}
            />
          )}
          {draftError ? (
            <Alert variant="destructive">
              <AlertDescription>{draftError}</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={onApply}>应用</Button>
            <Button type="button" size="sm" variant="outline" onClick={onCancel}>取消</Button>
          </div>
        </div>
      ) : null}
      {!isEditing && expanded && typeof value === "string" ? (
        <pre className="mb-2 max-h-56 w-full min-w-0 overflow-x-hidden overflow-y-auto whitespace-pre-wrap break-words font-mono text-xs">{value}</pre>
      ) : null}
      {!isEditing && expanded && Array.isArray(value) ? (
        <div className="mb-1 min-w-0 border-l pl-2">
          {value.map((item, index) => (
            <MetadataNode
              key={`${key}-${index}`}
              value={item}
              path={[...path, index]}
              open={open}
              editing={editing}
              draft={draft}
              draftError={draftError}
              onToggle={onToggle}
              onEdit={onEdit}
              onDraft={onDraft}
              onApply={onApply}
              onCancel={onCancel}
              onDelete={onDelete}
              onAddKey={onAddKey}
              onAddItem={onAddItem}
              adding={adding}
              newKey={newKey}
              onNewKey={onNewKey}
              onConfirmKey={onConfirmKey}
              onCancelKey={onCancelKey}
            />
          ))}
          <div className="py-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onAddItem(path)}>添加项</Button>
          </div>
        </div>
      ) : null}
      {!isEditing && expanded && value && typeof value === "object" && !Array.isArray(value) ? (
        <div className="mb-1 min-w-0 border-l pl-2">
          {Object.entries(value).map(([childKey, child]) => (
            <MetadataNode
              key={`${key}-${childKey}`}
              value={child}
              path={[...path, childKey]}
              open={open}
              editing={editing}
              draft={draft}
              draftError={draftError}
              onToggle={onToggle}
              onEdit={onEdit}
              onDraft={onDraft}
              onApply={onApply}
              onCancel={onCancel}
              onDelete={onDelete}
              onAddKey={onAddKey}
              onAddItem={onAddItem}
              adding={adding}
              newKey={newKey}
              onNewKey={onNewKey}
              onConfirmKey={onConfirmKey}
              onCancelKey={onCancelKey}
            />
          ))}
          <div className="py-2">
            {adding && pathKey(adding) === key ? (
              <div className="flex gap-2">
                <Input
                  aria-label="新键名"
                  value={newKey}
                  className="font-mono"
                  placeholder="键名"
                  onChange={(event) => onNewKey(event.target.value)}
                />
                <Button type="button" size="sm" disabled={!newKey.trim()} onClick={onConfirmKey}>添加</Button>
                <Button type="button" size="sm" variant="outline" onClick={onCancelKey}>取消</Button>
              </div>
            ) : (
              <Button type="button" variant="outline" size="sm" onClick={() => onAddKey(path)}>添加键</Button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function MetadataEditor({
  id,
  name,
  defaultValue,
}: {
  id: string;
  name: string;
  defaultValue: string;
}) {
  const initial = parseObject(defaultValue);
  const [mode, setMode] = useState<Mode>(initial ? "tree" : "raw");
  const [tree, setTree] = useState<Record<string, Json>>(initial ?? {});
  const [raw, setRaw] = useState(() => (initial ? pretty(initial) : defaultValue || "{}"));
  const [rawError, setRawError] = useState("");
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const [adding, setAdding] = useState<Path | null>(null);
  const [newKey, setNewKey] = useState("");
  const submitted = mode === "tree" ? pretty(tree) : raw;
  const parsedRaw = useMemo(() => parseObject(raw), [raw]);

  function toggle(path: Path) {
    const key = pathKey(path);
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function startEdit(path: Path, value: Json) {
    setEditing(pathKey(path));
    setDraftError("");
    if (typeof value === "string") setDraft(value);
    else if (typeof value === "number" || typeof value === "boolean" || value == null) setDraft(String(value));
    else setDraft(pretty(value));
  }

  function applyEdit() {
    if (!editing) return;
    const path = JSON.parse(editing) as Path;
    const current = getAt(tree, path);
    try {
      let next: Json;
      if (typeof current === "string") next = draft;
      else if (typeof current === "boolean") next = draft === "true";
      else if (typeof current === "number") {
        const parsed = Number(draft);
        if (!Number.isFinite(parsed)) throw new Error("请输入数字");
        next = parsed;
      } else if (current == null) {
        next = draft === "null" ? null : draft;
      } else {
        next = JSON.parse(draft) as Json;
      }
      setTree(setAt(tree, path, next) as Record<string, Json>);
      setEditing(null);
      setDraftError("");
    } catch (error) {
      setDraftError(error instanceof Error ? error.message : "这一段无法解析");
    }
  }

  function confirmKey() {
    if (!adding) return;
    const key = newKey.trim();
    if (!key) return;
    if (adding.length === 0) {
      if (key in tree) return;
      setTree({ ...tree, [key]: "" });
    } else {
      const parent = getAt(tree, adding);
      if (!parent || typeof parent !== "object" || Array.isArray(parent) || key in parent) return;
      setTree(setAt(tree, adding, { ...parent, [key]: "" }) as Record<string, Json>);
      setOpen((keys) => new Set(keys).add(pathKey(adding)));
    }
    setAdding(null);
    setNewKey("");
  }

  function switchMode(next: string) {
    if (next !== "tree" && next !== "raw") return;
    if (next === "raw") {
      setRaw(pretty(tree));
      setRawError("");
      setMode("raw");
      return;
    }
    const parsed = parseObject(raw);
    if (!parsed) {
      setRawError("完整 JSON 必须是对象，改好后再回到结构视图。");
      return;
    }
    setTree(parsed);
    setRawError("");
    setMode("tree");
  }

  return (
    <Field>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FieldLabel htmlFor={id}>元数据</FieldLabel>
        <ToggleGroup type="single" value={mode} variant="outline" size="sm" spacing={0} aria-label="元数据显示方式" onValueChange={switchMode}>
          <ToggleGroupItem value="tree">结构</ToggleGroupItem>
          <ToggleGroupItem value="raw">完整 JSON</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <FieldDescription>
        {mode === "tree" ? `${summary(tree)}。大段内容默认收起，展开后按段阅读。` : "完整 JSON 只在需要整段粘贴时使用。"}
      </FieldDescription>
      <input type="hidden" name={name} value={submitted} />
      {mode === "raw" ? (
        <>
          {rawError || !parsedRaw ? (
            <Alert variant="destructive">
              <AlertDescription>{rawError || "JSON 无法解析，或不是对象。"}</AlertDescription>
            </Alert>
          ) : null}
          <Textarea
            id={id}
            value={raw}
            spellCheck={false}
            className="max-h-[min(32rem,60svh)] min-h-40 overflow-y-auto font-mono"
            onChange={(event) => {
              setRaw(event.target.value);
              setRawError("");
            }}
          />
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                try {
                  setRaw(pretty(JSON.parse(raw || "{}") as Json));
                  setRawError("");
                } catch {
                  setRawError("JSON 无法解析。");
                }
              }}
            >
              格式化
            </Button>
          </div>
        </>
      ) : (
        <div id={id} className="min-w-0 overflow-x-hidden rounded-md border">
          {Object.entries(tree).map(([key, value]) => (
            <div key={key} className="min-w-0 px-3">
              <MetadataNode
                value={value}
                path={[key]}
                open={open}
                editing={editing}
                draft={draft}
                draftError={draftError}
                onToggle={toggle}
                onEdit={startEdit}
                onDraft={setDraft}
                onApply={applyEdit}
                onCancel={() => {
                  setEditing(null);
                  setDraftError("");
                }}
                onDelete={(path) => setTree(deleteAt(tree, path) as Record<string, Json>)}
                onAddKey={(path) => {
                  setAdding(path);
                  setNewKey("");
                  setOpen((keys) => new Set(keys).add(pathKey(path)));
                }}
                onAddItem={(path) => {
                  const current = getAt(tree, path);
                  if (!Array.isArray(current)) return;
                  setTree(setAt(tree, path, [...current, {}]) as Record<string, Json>);
                  setOpen((keys) => new Set(keys).add(pathKey(path)));
                }}
                adding={adding}
                newKey={newKey}
                onNewKey={setNewKey}
                onConfirmKey={confirmKey}
                onCancelKey={() => {
                  setAdding(null);
                  setNewKey("");
                }}
              />
            </div>
          ))}
          <div className="flex flex-col gap-2 border-t px-3 py-3">
            {adding && adding.length === 0 ? (
              <div className="flex gap-2">
                <Input
                  aria-label="新键名"
                  value={newKey}
                  className="font-mono"
                  placeholder="键名"
                  onChange={(event) => setNewKey(event.target.value)}
                />
                <Button type="button" size="sm" disabled={!newKey.trim() || newKey.trim() in tree} onClick={confirmKey}>
                  添加
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => { setAdding(null); setNewKey(""); }}>取消</Button>
              </div>
            ) : (
              <Button type="button" variant="outline" size="sm" onClick={() => { setAdding([]); setNewKey(""); }}>
                添加键
              </Button>
            )}
          </div>
        </div>
      )}
    </Field>
  );
}
