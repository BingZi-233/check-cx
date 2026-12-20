"use client";

import { useLayoutEffect, useState, type ReactNode } from "react";
import { cn } from "cn";
import { SubmitButton } from "@/components/admin/submit-button";
import { Button } from "@/components/ui/button";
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

const openings = new Map<string, (open: boolean) => void>();

export function openRecordSheet(id: string) {
  openings.get(id)?.(true);
}

export function CreateTrigger({
  children,
  variant = "default",
  size = "default",
}: {
  children: ReactNode;
  variant?: "default" | "outline";
  size?: "default" | "sm";
}) {
  return (
    <Button type="button" variant={variant} size={size} onClick={() => openRecordSheet("create")}>
      {children}
    </Button>
  );
}

export function RecordSheet({
  sheetId,
  trigger,
  title,
  description,
  op,
  recordId,
  submitLabel = "保存",
  deleteOp,
  deleteTitle,
  deleteDescription,
  wide = false,
  children,
}: {
  sheetId?: string;
  trigger?: ReactNode;
  title: string;
  description: string;
  op: string;
  recordId?: string;
  submitLabel?: string;
  deleteOp?: string;
  deleteTitle?: string;
  deleteDescription?: string;
  wide?: boolean | "json";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    if (!sheetId) return;
    openings.set(sheetId, setOpen);
    return () => {
      if (openings.get(sheetId) === setOpen) openings.delete(sheetId);
    };
  }, [sheetId]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {trigger ? <SheetTrigger asChild>{trigger}</SheetTrigger> : null}
      <SheetContent className={cn(
        "gap-0 overflow-hidden p-0 data-[side=right]:w-full",
        wide === "json"
          ? "min-w-0 data-[side=right]:sm:inset-y-4 data-[side=right]:sm:right-4 data-[side=right]:sm:h-auto data-[side=right]:sm:max-h-[calc(100svh-2rem)] data-[side=right]:sm:w-[min(42rem,calc(100vw-2rem))] data-[side=right]:sm:max-w-[min(42rem,calc(100vw-2rem))] data-[side=right]:sm:rounded-lg data-[side=right]:sm:border"
          : wide ? "data-[side=right]:sm:max-w-xl" : "data-[side=right]:sm:max-w-lg",
      )}>
        <form action="/api/admin" method="post" className="flex min-h-0 min-w-0 flex-1 flex-col">
          <input type="hidden" name="op" value={op} />
          {recordId ? <input type="hidden" name="id" value={recordId} /> : null}
          <SheetHeader className="shrink-0 border-b pr-12">
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <div className="flex min-w-0 flex-col gap-6 px-6 pt-4 pb-6">
              {children}
              {deleteOp && recordId && deleteTitle && deleteDescription ? (
                <div className="flex flex-col gap-3 border-t pt-4">
                  <p className="font-mono text-[0.6875rem] tracking-[0.08em] text-muted-foreground uppercase">危险操作</p>
                  <div className="flex items-start justify-between gap-4">
                    <p className="text-[0.8125rem] text-muted-foreground">{deleteDescription}</p>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          删除…
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{deleteTitle}</AlertDialogTitle>
                          <AlertDialogDescription>{deleteDescription}</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>取消</AlertDialogCancel>
                          <form action="/api/admin" method="post">
                            <input type="hidden" name="op" value={deleteOp} />
                            <input type="hidden" name="id" value={recordId} />
                            <SubmitButton variant="destructive">删除</SubmitButton>
                          </form>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
          <SheetFooter className="mt-0 shrink-0 border-t bg-popover px-6 py-3 sm:flex-row sm:justify-end">
            <SheetClose asChild>
              <Button type="button" variant="outline">取消</Button>
            </SheetClose>
            <SubmitButton>{submitLabel}</SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
