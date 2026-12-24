import { handleAdminAction } from "@check-cx/admin";
import { resolveActor } from "@check-cx/auth";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { isSameOriginRequest, requestOrigin } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

function redirectTo(request: Request, key: "saved" | "error", value: string) {
  const origin = requestOrigin(request);
  let target = new URL("/admin/configs", origin);
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const parsed = new URL(referer);
      if (parsed.origin === origin) target = parsed;
    } catch {
      target = new URL("/admin/configs", origin);
    }
  }
  target.searchParams.delete("saved");
  target.searchParams.delete("error");
  target.searchParams.set(key, value);
  target.hash = "";
  return NextResponse.redirect(target, 303);
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return new Response("请求来源无效", { status: 403 });
  const actor = await resolveActor(new Headers(await headers()));
  if (!actor) return NextResponse.redirect(new URL("/admin/login", requestOrigin(request)), 303);
  const form = await request.formData();
  const op = String(form.get("op") ?? "");
  try {
    await handleAdminAction(actor, form);
  } catch (error) {
    const message = (error instanceof Error ? error.message : "保存失败").slice(0, 300);
    return redirectTo(request, "error", message);
  }
  return redirectTo(request, "saved", op || "save");
}
