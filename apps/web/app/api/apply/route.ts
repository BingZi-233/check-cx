import { submitListingApplication } from "@check-cx/admin";
import { resolveApplicant } from "@check-cx/auth";
import { siteMaintenanceMessage } from "@check-cx/domain";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { isSameOriginRequest, requestOrigin } from "@/lib/request-origin";
import { readSite } from "@/lib/site";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
function redirectTo(request: Request, key: "saved" | "error", value: string) {
  const target = new URL("/apply", requestOrigin(request));
  target.searchParams.set(key, value);
  return NextResponse.redirect(target, 303);
}
export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return new Response("请求来源无效", { status: 403 });
  const site = await readSite();
  if (site.maintenanceEnabled) return redirectTo(request, "error", siteMaintenanceMessage(site.maintenanceMessage));
  const applicant = await resolveApplicant(new Headers(await headers()));
  if (!applicant) return NextResponse.redirect(new URL("/apply", requestOrigin(request)), 303);
  const form = await request.formData();
  try {
    await submitListingApplication(applicant, form);
  } catch (error) {
    const message = (error instanceof Error ? error.message : "提交失败").slice(0, 300);
    return redirectTo(request, "error", message);
  }
  return redirectTo(request, "saved", "1");
}
