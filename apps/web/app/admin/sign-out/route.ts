import { getAuth } from "@check-cx/auth";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { requestOrigin } from "@/lib/request-origin";

export async function POST(request: Request) {
  await getAuth().api.signOut({ headers: new Headers(await headers()) });
  return NextResponse.redirect(new URL("/admin/login", requestOrigin(request)), 303);
}
