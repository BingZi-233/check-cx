"use client";
import { useState } from "react";
import { defaultApiStyle, isApiStyleFor, isProviderType, type ProviderType } from "@check-cx/domain";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { SubmitButton } from "@/components/admin/submit-button";
const PROVIDERS = [["openai", "openai"], ["anthropic", "anthropic"], ["gemini", "gemini"]] as const;
function apiStyleOptions(type: ProviderType): readonly (readonly [string, string])[] {
  if (type === "openai") return [["openai-completions", "openai-completions"], ["openai-responses", "openai-responses"]];
  if (type === "gemini") return [["native", "原生"], ["chat", "openai-completions"]];
  return [["native", "messages"]];
}

export function ApplyForm({ draft }: { draft: {
  groupName: string; subgroup: string; websiteUrl: string; type: string; apiStyle: string; endpoint: string; requestQuery: string; model: string; maskedKey: string;
} | null }) {
  const [type, setType] = useState<ProviderType>(isProviderType(draft?.type ?? "") ? draft!.type as ProviderType : "openai");
  const [apiStyle, setApiStyle] = useState(draft?.apiStyle || defaultApiStyle(type));
  const [endpoint, setEndpoint] = useState(draft?.endpoint ?? "");
  const [requestQuery, setRequestQuery] = useState(draft?.requestQuery ?? "");
  const [apiKey, setApiKey] = useState("");
  const [models, setModels] = useState<string[]>(draft?.model ? [draft.model] : []);
  const [model, setModel] = useState(draft?.model ?? "");
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState("");
  async function pull() {
    setFetching(true);
    setFetchError("");
    try {
      const response = await fetch("/api/apply/models", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type, apiStyle, baseURL: endpoint, requestQuery, apiKey }),
      });
      const payload = (await response.json().catch(() => null)) as { models?: unknown; error?: unknown } | null;
      if (!response.ok || !payload || !Array.isArray(payload.models) || payload.models.some((item) => typeof item !== "string")) {
        throw new Error(payload && typeof payload.error === "string" ? payload.error : "拉取模型失败");
      }
      const names = payload.models as string[];
      setModels(names);
      if (!model && names[0]) setModel(names[0]);
    } catch (error) {
      setFetchError(error instanceof Error ? error.message : "拉取模型失败");
    } finally {
      setFetching(false);
    }
  }
  return (
    <form action="/api/apply" method="post" className="flex flex-col gap-6">
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="apply-name">名称</FieldLabel>
          <Input id="apply-name" name="groupName" required defaultValue={draft?.groupName ?? ""} />
          <FieldDescription>通过后会出现在首页分组里。</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="apply-subgroup">分组</FieldLabel>
          <Input id="apply-subgroup" name="subgroup" defaultValue={draft?.subgroup ?? ""} />
          <FieldDescription>跟着这个 key，例如 官方、中转</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="apply-site">官网</FieldLabel>
          <Input id="apply-site" name="websiteUrl" className="font-mono" defaultValue={draft?.websiteUrl ?? ""} placeholder="https://" />
        </Field>
        <Field>
          <FieldLabel htmlFor="apply-type">类型</FieldLabel>
          <NativeSelect id="apply-type" name="type" value={type} className="w-full" onChange={(event) => {
            const next = event.target.value;
            if (!isProviderType(next)) return;
            setType(next);
            setApiStyle(defaultApiStyle(next));
            setModels([]);
          }}>
            {PROVIDERS.map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="apply-style">接口</FieldLabel>
          <NativeSelect id="apply-style" name="apiStyle" value={apiStyle} className="w-full" onChange={(event) => { if (isApiStyleFor(type, event.target.value)) setApiStyle(event.target.value); }}>
            {apiStyleOptions(type).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="apply-endpoint">Base URL</FieldLabel>
          <Input id="apply-endpoint" name="endpoint" required className="font-mono" value={endpoint} onChange={(event) => setEndpoint(event.target.value)} placeholder="https://api.example.com/v1" />
        </Field>
        <Field>
          <FieldLabel htmlFor="apply-query">附加查询参数</FieldLabel>
          <Input id="apply-query" name="requestQuery" className="font-mono" value={requestQuery} onChange={(event) => setRequestQuery(event.target.value)} placeholder="bate=true" />
        </Field>
        <Field>
          <FieldLabel htmlFor="apply-key">API key</FieldLabel>
          <Input id="apply-key" name="apiKey" type="password" autoComplete="new-password" className="font-mono" value={apiKey} onChange={(event) => setApiKey(event.target.value)} required={!draft} />
          <FieldDescription>{draft ? `当前 ${draft.maskedKey}，留空则继续使用已保存的密钥。` : "只保存在服务器，提交时会用来发送真实请求。"}</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="apply-model">探测模型</FieldLabel>
          <div className="flex flex-wrap gap-2">
            <Input id="apply-model" name="model" required className="font-mono" value={model} onChange={(event) => setModel(event.target.value)} />
            <Button type="button" variant="outline" onClick={() => void pull()} disabled={fetching} aria-busy={fetching}>{fetching ? <Spinner data-icon="inline-start" /> : null}{fetching ? "正在拉取…" : "拉取模型"}</Button>
          </div>
          {models.length > 0 ? <NativeSelect aria-label="选择已拉取的模型" value={models.includes(model) ? model : ""} className="w-full" onChange={(event) => { if (event.target.value) setModel(event.target.value); }}>
            <NativeSelectOption value="">选择已拉取的模型</NativeSelectOption>
            {models.map((name) => <NativeSelectOption key={name} value={name}>{name}</NativeSelectOption>)}
          </NativeSelect> : null}
          <FieldDescription>提交时会向这个模型发送一次真实请求。请求失败的申请不会进入审核。</FieldDescription>
        </Field>
      </FieldGroup>
      {fetchError ? <Alert variant="destructive"><AlertDescription>{fetchError}</AlertDescription></Alert> : null}
      <SubmitButton>{draft ? "提交修改" : "提交申请"}</SubmitButton>
    </form>
  );
}
