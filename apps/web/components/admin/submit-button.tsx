"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function SubmitButton({ children, disabled, ...props }: ComponentProps<typeof Button>) {
  const ref = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    function restore() {
      setPending(false);
    }
    window.addEventListener("pageshow", restore);
    function onSubmit(event: SubmitEvent) {
      if (event.target === form && !event.defaultPrevented) setPending(true);
    }
    window.addEventListener("submit", onSubmit);
    return () => {
      window.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  return (
    <Button {...props} ref={ref} type="submit" disabled={disabled || pending} aria-busy={pending}>
      {pending ? <Spinner data-icon="inline-start" aria-label="正在提交" /> : null}
      {children}
    </Button>
  );
}
