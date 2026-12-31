import Link from "next/link";
import { findApplicationByUserId } from "@check-cx/db";
import { resolveApplicant } from "@check-cx/auth";
import { applicationStatusLabel } from "@check-cx/domain";
import { headers } from "next/headers";
import { ApplyForm } from "@/components/apply/form";
import { maskKey } from "@/components/admin/meta";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/status/wordmark";
import { readSite } from "@/lib/site";
export const dynamic = "force-dynamic";
export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const [site, applicant, params] = await Promise.all([readSite(), resolveApplicant(new Headers(await headers())), searchParams]);
  const application = applicant ? await findApplicationByUserId(applicant.id) : null;
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <Wordmark title={site.title} logoSrc={site.logoSrc} />
        <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">返回面板</Link>
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">申请收录</h1>
        <p className="text-sm text-muted-foreground">{applicant ? "提交时会发送真实请求，确认接口可用后才会进入审核。" : "先登录 GitHub。提交时会发送真实请求，确认接口可用后才会进入审核。"}</p>
      </div>
      {params.error ? <Alert variant="destructive"><AlertTitle>没有提交</AlertTitle><AlertDescription>{params.error}</AlertDescription></Alert> : null}
      {params.saved ? <Alert><AlertTitle>已提交</AlertTitle><AlertDescription>申请正在等待管理员审核。</AlertDescription></Alert> : null}
      {!applicant ? (
        <div className="flex flex-col gap-3">
          <Button size="lg" asChild><Link href="/apply/login/github" prefetch={false}>使用 GitHub 登录</Link></Button>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p>已登录 {applicant.name}，{applicant.email}</p>
            <form action="/apply/sign-out" method="post"><Button type="submit" variant="outline" size="sm">退出</Button></form>
          </div>
          {application ? <p className="text-sm text-muted-foreground">当前状态：{applicationStatusLabel(application.status)}{application.probeMessage ? `。${application.probeMessage}` : ""}</p> : null}
          <ApplyForm draft={application ? {
            groupName: application.groupName, subgroup: application.subgroup ?? "", websiteUrl: application.websiteUrl ?? "", type: application.type, apiStyle: application.apiStyle,
            endpoint: application.endpoint, requestQuery: application.requestQuery ?? "", model: application.model, maskedKey: maskKey(application.apiKey),
          } : null} />
        </div>
      )}
    </main>
  );
}
