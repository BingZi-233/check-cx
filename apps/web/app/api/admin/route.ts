import { handleAdminAction } from "@check-cx/admin";
import { resolveActor } from "@check-cx/auth";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const actor = await resolveActor(new Headers(await headers()));
  if (!actor) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const form = await request.formData();
  try {
    await handleAdminAction(actor, form);
  } catch (error) {
    const message = error instanceof Error ? error.message : "保存失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
  const back = request.headers.get("referer") ?? "/admin/configs";
  return NextResponse.redirect(back, 303);
}
