import { AdminScreen } from "@/components/admin/screen";
import { readNotice } from "@/components/admin/meta";
import { resolveActor } from "@check-cx/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await resolveActor(new Headers(await headers()));
  if (!actor) redirect("/admin/login");
  const { section } = await params;
  const search = await searchParams;
  const notice = readNotice(search);
  const visitPeriod = Array.isArray(search.visitPeriod) ? search.visitPeriod[0] : search.visitPeriod;
  return (
    <AdminScreen
      actor={actor}
      section={section}
      saved={notice.saved}
      error={notice.error}
      keep={notice.keep}
      visitPeriod={visitPeriod}
    />
  );
}
