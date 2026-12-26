import { exportModuleBundle } from "@check-cx/admin";
import { resolveActor } from "@check-cx/auth";
import { isImportModule, isTransferModule, moduleBundleFilename, parseVisitPeriod, visitsBundle } from "@check-cx/domain";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { loadVisitReport } from "@/lib/umami-analytics";
import { isSameOriginRequest, requestOrigin } from "@/lib/request-origin";
export const dynamic = "force-dynamic";
export async function GET(request: Request, context: { params: Promise<{ module: string }> }) {
  if (!isSameOriginRequest(request)) return new Response("请求来源无效", { status: 403 });
  const origin = requestOrigin(request);
  const actor = await resolveActor(new Headers(await headers()));
  if (!actor) return NextResponse.redirect(new URL("/admin/login", origin));
  if (actor.role !== "admin") return NextResponse.redirect(new URL("/admin/configs?error=需要管理员权限", origin));
  const transfer = (await context.params).module;
  if (!isTransferModule(transfer)) return new Response("不能导出这个模块", { status: 404 });
  const file = transfer === "visits"
    ? { filename: moduleBundleFilename("visits"), body: `${JSON.stringify(visitsBundle(await loadVisitReport(parseVisitPeriod(new URL(request.url).searchParams.get("visitPeriod") ?? undefined))), null, 2)}\n` }
    : isImportModule(transfer) ? await exportModuleBundle(transfer) : null;
  if (!file) return new Response("不能导出这个模块", { status: 404 });
  return new NextResponse(file.body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
