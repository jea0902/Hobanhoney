"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// 페이지가 열릴 때(주소가 바뀔 때)마다 방문 신호를 서버로 보낸다. 화면에는 아무것도 그리지 않는다.
// 개발 서버에서는 보내지 않는다(내 테스트가 운영 DB에 쌓이지 않게).
export default function PageViewTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (pathname.startsWith("/admin")) return;
    navigator.sendBeacon(
      "/api/visit",
      new Blob([JSON.stringify({ path: pathname })], { type: "application/json" }),
    );
  }, [pathname]);

  return null;
}
