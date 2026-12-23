"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/admin/submit-button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

function TemplateImportForm({
  id,
  op,
  title,
  description,
  hint,
}: {
  id: string;
  op: string;
  title: string;
  description: string;
  hint: string;
}) {
  return (
    <form action="/api/admin" method="post" encType="multipart/form-data" className="flex min-w-0 flex-col gap-3">
      <input type="hidden" name="op" value={op} />
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <Field>
        <FieldLabel htmlFor={id} className="sr-only">JSON 文件</FieldLabel>
        <div className="flex gap-2">
          <Input id={id} name="file" type="file" accept="application/json,.json" required className="min-w-0 flex-1" />
          <SubmitButton variant="outline" className="shrink-0">导入</SubmitButton>
        </div>
        <FieldDescription className="text-xs">{hint}</FieldDescription>
      </Field>
    </form>
  );
}

export function TemplateHeaderActions() {
  const [exportOpen, setExportOpen] = useState(false);
  return (
    <>
      <AlertDialog open={exportOpen} onOpenChange={setExportOpen}>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="outline">导出</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>导出全部模板？</AlertDialogTitle>
            <AlertDialogDescription>确认后会下载当前全部模板的 JSON 文件。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <Button asChild>
              <a href="/api/admin/templates" onClick={() => setExportOpen(false)}>导出</a>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Sheet>
        <SheetTrigger asChild>
          <Button type="button" variant="outline">导入</Button>
        </SheetTrigger>
        <SheetContent className="gap-0 overflow-hidden p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
          <SheetHeader className="shrink-0 border-b pr-12">
            <SheetTitle>导入模板</SheetTitle>
            <SheetDescription>JSON 文件，单文件最大 8MB。</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="flex flex-col gap-6 px-6 pt-4 pb-6">
              <TemplateImportForm
                id="template-bundle"
                op="import-template-bundle"
                title="整包导入"
                description="按 id、模型名，或名称加类型匹配，覆盖请求头和 metadata。会挂到连接里已勾选、且还没选用其他模板的同名模型。文件里没有的模板会保留。"
                hint="先导出，改完 JSON 再导入。"
              />
              <div className="border-t pt-6">
                <TemplateImportForm
                  id="template-import"
                  op="import-templates"
                  title="导入模型目录"
                  description="Codex 导出的 JSON。可调用的模型写成模板，并挂到连接里已勾选的同名模型。请求与 Codex 相同，探活只在后面追加用户对话；模型说明用目录里的 instructions_template。隐藏和不可调用的模型会跳过。"
                  hint="带推理档位的模型，连接接口请设为 openai-responses。"
                />
              </div>
              <div className="border-t pt-6">
                <form action="/api/admin" method="post" className="flex min-w-0 flex-col gap-3">
                  <input type="hidden" name="op" value="import-claude-templates" />
                  <div className="flex flex-col gap-1">
                    <h3 className="text-sm font-medium">导入 Claude 模板</h3>
                    <p className="text-xs leading-relaxed text-muted-foreground">写入 Claude Code 的系统提示和工具。会生成 claude-opus-5-5、claude-opus-5-6、claude-sonnet-5-5、claude-sonnet-5-6，并挂到连接里已勾选的同名模型。名称里带 fable 的模型不写。</p>
                  </div>
                  <div>
                    <SubmitButton variant="outline">导入 Claude 模板</SubmitButton>
                  </div>
                </form>
              </div>
            </div>
          </div>
          <SheetFooter className="mt-0 shrink-0 border-t bg-popover px-6 py-3 sm:flex-row sm:justify-end">
            <SheetClose asChild>
              <Button type="button" variant="outline">关闭</Button>
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}
