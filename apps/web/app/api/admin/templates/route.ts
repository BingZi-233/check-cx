import { exportTemplateBundle } from "@check-cx/admin";
import { resolveActor } from "@check-cx/auth";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { isSameOriginRequest, requestOrigin } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isSameOriginRequest(request)) return new Response("请求来源无效", { status: 403 });
  const origin = requestOrigin(request);
  const actor = await resolveActor(new Headers(await headers()));
  if (!actor) return NextResponse.redirect(new URL("/admin/login", origin));
  if (actor.role !== "admin") {
    return NextResponse.redirect(new URL("/admin/configs?error=需要管理员权限", origin));
  }
  const file = await exportTemplateBundle();
  return new NextResponse(file.body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
