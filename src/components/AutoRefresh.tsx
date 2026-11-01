"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// 화면에 보이는 탭만 서버를 다시 불러온다. 백그라운드 탭까지 계속 새로고침하면 서버 CPU를 낭비해서
// Vercel 무료 한도(Fluid Active CPU 4시간)를 넘겨 사이트가 멈췄었다 (2026-10-31).
export default function AutoRefresh({ intervalMs = 30000 }: { intervalMs?: number }) {
  const router = useRouter();

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const id = setInterval(refresh, intervalMs);
    // 다른 탭에 있다가 돌아오면 다음 주기를 기다리지 않고 바로 최신으로 맞춘다.
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, intervalMs]);

  return null;
}
