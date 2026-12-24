"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

const LiveContext = createContext(false);

export function useLiveConnected(): boolean {
  return useContext(LiveContext);
}

export function LiveRefresh({ children }: { children?: ReactNode }) {
  const router = useRouter();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const source = new EventSource("/api/live");
    const markOpen = () => setConnected(true);
    const markClosed = () => setConnected(false);
    source.addEventListener("open", markOpen);
    source.addEventListener("error", markClosed);
    let refresh: ReturnType<typeof setTimeout> | undefined;
    source.onmessage = () => {
      clearTimeout(refresh);
      refresh = setTimeout(() => router.refresh(), Math.random() * 1500);
    };
    return () => {
      clearTimeout(refresh);
      source.removeEventListener("open", markOpen);
      source.removeEventListener("error", markClosed);
      source.close();
    };
  }, [router]);

  return <LiveContext.Provider value={connected}>{children}</LiveContext.Provider>;
}
