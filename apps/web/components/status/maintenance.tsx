import { siteMaintenanceMessage } from "@check-cx/domain";
import { Wordmark } from "@/components/status/wordmark";

export function MaintenanceScreen({
  title,
  logoSrc,
  message,
}: {
  title: string;
  logoSrc: string | null;
  message: string;
}) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex min-h-14 w-full max-w-6xl items-center px-4 py-2">
          <Wordmark title={title} logoSrc={logoSrc} href="/" />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-16">
        <p className="scale-label text-muted-foreground">维护</p>
        <h1 className="hero-title mt-3">网站维护中</h1>
        <p className="mt-4 max-w-prose whitespace-pre-wrap text-muted-foreground">{siteMaintenanceMessage(message)}</p>
      </main>
    </div>
  );
}
