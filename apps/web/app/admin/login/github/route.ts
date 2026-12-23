import { getAuth } from "@check-cx/auth";
import { NextResponse } from "next/server";
import { requestOrigin } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const origin = requestOrigin(request);
  const incoming = new URL(origin);
  const authResponse = await getAuth().handler(
    new Request(new URL("/api/auth/sign-in/social", origin), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin,
        host: incoming.host,
        cookie: request.headers.get("cookie") ?? "",
      },
      body: JSON.stringify({ provider: "github", callbackURL: "/admin/configs" }),
    }),
  );
  const data = (await authResponse.json()) as { url?: string; message?: string };
  if (!data.url) {
    const login = new URL("/admin/login", origin);
    login.searchParams.set("error", data.message || "没有拿到 GitHub 登录地址");
    return NextResponse.redirect(login);
  }
  const redirect = NextResponse.redirect(data.url);
  for (const cookie of authResponse.headers.getSetCookie()) {
    redirect.headers.append("set-cookie", cookie);
  }
  return redirect;
}
