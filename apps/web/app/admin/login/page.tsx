import { LoginForm } from "@/components/admin/login-form";
import { readSite } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const site = await readSite();
  return <LoginForm title={site.title} logoSrc={site.logoSrc} />;
}
