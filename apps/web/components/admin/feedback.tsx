"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
function savedText(saved: string): string {
  if (saved.startsWith("delete-") || saved === "batch-delete-connections") return "已删除";
  if (saved === "batch-update-connections" || saved === "batch-set-enabled") return "已批量更新连接";
  if (saved === "import-templates" || saved === "import-template-bundle" || saved === "import-claude-templates") return "已导入模板";
  if (saved === "import-module") return "已导入";
  if (saved === "approve-application") return "已通过";
  if (saved === "reject-application") return "已拒绝";
  return "已保存";
}
export function AdminFeedback({
  saved,
  error,
  keep = "",
}: {
  saved?: string;
  error?: string;
  keep?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current || (!saved && !error)) return;
    const stamp = JSON.stringify({ saved: saved ?? "", error: error ?? "" });
    const raw = sessionStorage.getItem("check-cx-admin-toast");
    if (raw) {
      try {
        const prev = JSON.parse(raw) as { stamp?: string; at?: number };
        if (prev.stamp === stamp && Date.now() - Number(prev.at) < 800) return;
      } catch {
        sessionStorage.removeItem("check-cx-admin-toast");
      }
    }
    sessionStorage.setItem("check-cx-admin-toast", JSON.stringify({ stamp, at: Date.now() }));
    sent.current = true;
    if (error) toast.error("操作失败", { description: error, duration: 8000 });
    else if (saved) toast.success(savedText(saved));
    router.replace(keep ? `${pathname}?${keep}` : pathname, { scroll: false });
  }, [error, keep, pathname, router, saved]);
  return <Toaster position="top-center" closeButton />;
}
