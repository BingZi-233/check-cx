import { AdminScreen } from "@check-cx/admin";
import { resolveActor } from "@check-cx/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AdminPage({ params }: { params: Promise<{ section: string }> }) {
  const actor = await resolveActor(new Headers(await headers()));
  if (!actor) redirect("/admin/login");
  const { section } = await params;
  return <AdminScreen actor={actor} section={section} />;
}
