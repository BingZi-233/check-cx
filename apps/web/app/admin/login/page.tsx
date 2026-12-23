import { LoginForm } from "@/components/admin/login-form";
import { readSite } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [site, params] = await Promise.all([readSite(), searchParams]);
  return <LoginForm title={site.title} logoSrc={site.logoSrc} error={params.error} />;
}

