import { exportTemplateBundle } from "@check-cx/admin";
import { resolveActor } from "@check-cx/auth";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const actor = await resolveActor(new Headers(await headers()));
  if (!actor) return NextResponse.redirect(new URL("/admin/login", request.url));
  if (actor.role !== "admin") {
    return NextResponse.redirect(new URL("/admin/configs?error=需要管理员权限", request.url));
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
