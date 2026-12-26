import { AdminScreen } from "@/components/admin/screen";
import { readNotice } from "@/components/admin/meta";
import { getAuth, resolveActor } from "@check-cx/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
function avatarSrc(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}
export default async function AdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const requestHeaders = new Headers(await headers());
  const actor = await resolveActor(requestHeaders);
  if (!actor) redirect("/admin/login");
  const image = avatarSrc((await getAuth().api.getSession({ headers: requestHeaders }))?.user.image);
  const { section } = await params;
  const search = await searchParams;
  const notice = readNotice(search);
  const visitPeriod = Array.isArray(search.visitPeriod) ? search.visitPeriod[0] : search.visitPeriod;
  return (
    <AdminScreen
      actor={actor}
      image={image}
      section={section}
      saved={notice.saved}
      error={notice.error}
      keep={notice.keep}
      visitPeriod={visitPeriod}
    />
  );
}
