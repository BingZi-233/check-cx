"use client";

import { useLiveConnected } from "@check-cx/board";

export function LiveDot() {
  const connected = useLiveConnected();
  const label = connected ? "实时已连接" : "实时未连接";
  return (
    <span className="inline-flex" role="status" aria-label={label}>
      <span data-live={connected ? "on" : "off"} className="live-dot" aria-hidden />
    </span>
  );
}
