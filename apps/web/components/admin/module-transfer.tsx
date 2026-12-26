"use client";
import { useState } from "react";
import { transferModuleLabel, type TransferModule } from "@check-cx/domain";
import { SubmitButton } from "@/components/admin/submit-button";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const SECRET_MODULES = new Set<TransferModule>(["connections", "settings"]);

export function ModuleHeaderActions({ module, visitPeriod }: { module: TransferModule; visitPeriod?: string }) {
  const [exportOpen, setExportOpen] = useState(false);
  const label = transferModuleLabel(module);
  const href = module === "visits" && visitPeriod ? `/api/admin/export/visits?visitPeriod=${visitPeriod}` : `/api/admin/export/${module}`;
  const secret = SECRET_MODULES.has(module);
  return (
    <>
      <AlertDialog open={exportOpen} onOpenChange={setExportOpen}>
        <AlertDialogTrigger asChild><Button type="button" variant="outline">导出</Button></AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>导出全部{label}？</AlertDialogTitle>
            <AlertDialogDescription>{secret ? `确认后会下载当前全部${label}的 JSON 文件。文件里有密钥，请妥善保存。` : `确认后会下载当前全部${label}的 JSON 文件。`}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <Button asChild><a href={href} onClick={() => setExportOpen(false)}>导出</a></Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {module === "visits" ? null : (
        <Sheet>
          <SheetTrigger asChild><Button type="button" variant="outline">导入</Button></SheetTrigger>
          <SheetContent className="gap-0 overflow-hidden p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
            <SheetHeader className="shrink-0 border-b pr-12"><SheetTitle>导入{label}</SheetTitle><SheetDescription>JSON 文件，单文件最大 8MB。</SheetDescription></SheetHeader>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <form action="/api/admin" method="post" encType="multipart/form-data" className="flex min-w-0 flex-col gap-3 px-6 pt-4 pb-6">
                <input type="hidden" name="op" value="import-module" />
                <input type="hidden" name="module" value={module} />
                <p className="text-xs leading-relaxed text-muted-foreground">按 id 或该模块的标识匹配并覆盖。文件里没有的记录会保留。</p>
                <Field>
                  <FieldLabel htmlFor={`import-${module}`} className="sr-only">JSON 文件</FieldLabel>
                  <div className="flex gap-2">
                    <Input id={`import-${module}`} name="file" type="file" accept="application/json,.json" required className="min-w-0 flex-1" />
                    <SubmitButton variant="outline" className="shrink-0">导入</SubmitButton>
                  </div>
                  <FieldDescription className="text-xs">先导出，改完 JSON 再导入。</FieldDescription>
                </Field>
              </form>
            </div>
            <SheetFooter className="mt-0 shrink-0 border-t bg-popover px-6 py-3 sm:flex-row sm:justify-end">
              <SheetClose asChild><Button type="button" variant="outline">关闭</Button></SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}
