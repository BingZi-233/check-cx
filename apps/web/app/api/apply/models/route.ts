import { listApplicantModels } from "@check-cx/admin";
import { resolveApplicant } from "@check-cx/auth";
import { siteMaintenanceMessage } from "@check-cx/domain";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { readSite } from "@/lib/site";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
  const site = await readSite();
  if (site.maintenanceEnabled) return NextResponse.json({ error: siteMaintenanceMessage(site.maintenanceMessage) }, { status: 503 });
  const applicant = await resolveApplicant(new Headers(await headers()));
  if (!applicant) return NextResponse.json({ error: "请先登录 GitHub" }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "请求格式无效" }, { status: 400 }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "请求格式无效" }, { status: 400 });
  try {
    const models = await listApplicantModels(applicant, body as Record<string, unknown>);
    return NextResponse.json({ models });
  } catch (error) {
    const message = (error instanceof Error ? error.message : "拉取模型失败").slice(0, 300);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
