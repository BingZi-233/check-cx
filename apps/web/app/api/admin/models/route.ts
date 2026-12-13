import { fetchModelList } from "@check-cx/admin";
import { resolveActor } from "@check-cx/auth";
import { headers } from "next/headers";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const actor = await resolveActor(new Headers(await headers()));
  if (!actor) return NextResponse.json({ error: "未登录" }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式无效" }, { status: 400 });
  }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "请求格式无效" }, { status: 400 });
  try {
    const models = await fetchModelList(actor, body);
    return NextResponse.json({ models });
  } catch (error) {
    const message = (error instanceof Error ? error.message : "拉取模型失败").slice(0, 300);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
