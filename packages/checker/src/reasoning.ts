const SUFFIX_TOKENS = ["none", "mini", "minimal", "low", "medium", "high", "xhigh", "max", "ultra"] as const;

export type ReasoningEffort = "low" | "medium" | "high" | "xhigh" | "max" | "ultra";

const SUFFIX = new RegExp(`^(.*?)[@#](${SUFFIX_TOKENS.join("|")})$`, "i");

/** Codex 目录里的 default_reasoning_level。none 表示请求里不带推理档位。 */
export function reasoningSuffix(effort: unknown): ReasoningEffort | null {
  if (typeof effort !== "string") return null;
  const key = effort.trim().toLowerCase();
  if (key === "mini" || key === "minimal" || key === "low") return "low";
  if (key === "medium" || key === "high" || key === "xhigh" || key === "max" || key === "ultra") return key;
  return null;
}

export function parseReasoningSuffix(model: string): { modelId: string; reasoningEffort?: ReasoningEffort } | null {
  const trimmed = model.trim();
  const match = trimmed.match(SUFFIX);
  if (!match) return null;
  const modelId = match[1].trim() || trimmed;
  if (match[2].toLowerCase() === "none") return { modelId };
  const reasoningEffort = reasoningSuffix(match[2]);
  if (!reasoningEffort) return null;
  return { modelId, reasoningEffort };
}
