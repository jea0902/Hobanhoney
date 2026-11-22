import type { Metadata } from "next";
import Navbar from "@/components/home/Navbar";
import MarketCalendar from "@/components/home/MarketCalendar";
import KeyIndicators from "@/components/home/KeyIndicators";
import Footer from "@/components/home/Footer";

// 요청마다 서버에서 새로 만들면 Vercel 무료 한도를 넘겨서(2026-11 사이트 정지) 1분에 한 번만 새로 만든다.
// force-static이어야 Supabase 등의 no-store fetch가 있어도 요청마다 렌더링하는 방식으로 바뀌지 않는다.
export const dynamic = "force-static";
export const revalidate = 60;

export const metadata: Metadata = {
  title: "이벤트 | 호반꿀",
  description: "이번 주·다음 주 증시 일정과 주요 경제 지표(금리·물가·고용·시장 분위기).",
};

export default function EventsPage() {
  return (
    <div className="min-h-screen bg-white pb-14 dark:bg-gray-950 lg:pb-0 lg:pl-56">
      <Navbar active="events" />
      <main className="grid gap-8 px-6 py-6 xl:grid-cols-2">
        <MarketCalendar />
        <KeyIndicators />
      </main>
      <Footer />
    </div>
  );
}
