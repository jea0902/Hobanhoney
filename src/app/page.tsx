import Navbar from "@/components/home/Navbar";
import Hero from "@/components/home/Hero";
import MarketOverview from "@/components/home/MarketOverview";
import MarketMood from "@/components/home/MarketMood";
import UpcomingEvents from "@/components/home/UpcomingEvents";
import PositionsSection from "@/components/home/PositionsSection";
import AiTradersSection from "@/components/home/AiTradersSection";
import Footer from "@/components/home/Footer";
import AutoRefresh from "@/components/AutoRefresh";

// 요청마다 서버에서 새로 만들면 Vercel 무료 한도를 넘겨서(2026-11 사이트 정지) 1분에 한 번만 새로 만든다.
// force-static이어야 Supabase 등의 no-store fetch가 있어도 요청마다 렌더링하는 방식으로 바뀌지 않는다.
export const dynamic = "force-static";
export const revalidate = 60;

// 위에서 아래로: 자산 가격 → 시장 분위기·이벤트 전(한 줄씩) → 실시간 포지션 → AI 트레이더.
// 증시 캘린더·경제 지표는 이벤트 메뉴로, 역발상 신호등은 커뮤니티 메뉴로, BTC 실시간 가격은 실시간 포지션 제목 오른쪽으로 옮김.
export default function Home() {
  return (
    <div className="min-h-screen bg-white pb-14 dark:bg-gray-950 lg:pb-0 lg:pl-56">
      <AutoRefresh intervalMs={60000} />
      <Navbar active="home" />
      <main className="min-w-0">
        <Hero />
        <MarketOverview />
        <MarketMood />
        <UpcomingEvents />
        <PositionsSection />
        <AiTradersSection />
      </main>
      <Footer />
    </div>
  );
}
