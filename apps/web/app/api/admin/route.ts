import { handleAdminAction } from "@check-cx/admin";
import { resolveActor } from "@check-cx/auth";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function redirectTo(request: Request, key: "saved" | "error", value: string) {
  const current = new URL(request.url);
  let target = new URL("/admin/configs", current);
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const parsed = new URL(referer);
      if (parsed.origin === current.origin) target = parsed;
    } catch {
      target = new URL("/admin/configs", current);
    }
  }
  target.searchParams.delete("saved");
  target.searchParams.delete("error");
  target.searchParams.set(key, value);
  target.hash = "";
  return NextResponse.redirect(target, 303);
}

export async function POST(request: Request) {
  const actor = await resolveActor(new Headers(await headers()));
  if (!actor) return NextResponse.redirect(new URL("/admin/login", request.url), 303);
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
